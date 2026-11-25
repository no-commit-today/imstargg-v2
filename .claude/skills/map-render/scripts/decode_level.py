"""Decode level.sc once into a cache folder and check it against the committed expectations."""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import environment
import sc2
from sc2 import DecodeError

SCRIPTS = Path(__file__).resolve().parent
REFERENCES = SCRIPTS.parent / "references"
COUNT_KEYS = ("shapes", "movies", "exports", "blend", "vertices", "banks", "trailingBytes")
ATLAS_KEYS = ("width", "height", "rgbaSha256")


def run_sips(ktx_path, png_path):
    subprocess.run(["sips", "-s", "format", "png", str(ktx_path), "--out", str(png_path)],
                   capture_output=True, text=True, check=True)


def node_atlas_info(png_path):
    result = subprocess.run(["node", str(SCRIPTS / "atlas.cjs"), str(png_path)],
                            capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


def sips_version():
    return environment._output(subprocess.run, ["sips", "--version"])


def load_expected(path=REFERENCES / "decode-expected.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _differences(expected, report):
    """One line per differing key, with the expected and the actual value."""
    lines = []
    for key in COUNT_KEYS:
        if expected["counts"].get(key) != report["counts"].get(key):
            lines.append(f"counts.{key}: expected {expected['counts'].get(key)!r}, actual {report['counts'].get(key)!r}")
    for key in sorted(set(expected["counts"]) - set(COUNT_KEYS)):
        lines.append(f"counts.{key}: expected {expected['counts'][key]!r}, actual missing")
    if expected["emptyNames"] != report["emptyNames"]:
        lines.append(f"emptyNames: expected {expected['emptyNames']!r}, actual {report['emptyNames']!r}")
    if expected.get("librarySha256") != report["librarySha256"]:
        lines.append(f"librarySha256: expected {expected.get('librarySha256')!r}, actual {report['librarySha256']!r}")
    for key in ATLAS_KEYS:
        if expected["atlas"].get(key) != report["atlas"].get(key):
            lines.append(f"atlas.{key}: expected {expected['atlas'].get(key)!r}, actual {report['atlas'].get(key)!r}")
    return lines


def _paths(folder):
    return {"dir": folder, "library": folder / "library.json", "atlas": folder / "atlas.png"}


def _read(path):
    """The bytes of a cached file, or None."""
    try:
        return path.read_bytes()
    except OSError:
        return None


def _cached_report(folder, sha):
    try:
        report = json.loads((folder / "report.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return report if isinstance(report, dict) and report.get("sha256") == sha else None


def _expected_atlas(folder, entry, atlas_info):
    """The facts of the cached atlas.png when it is the expected picture, else None (it is made again)."""
    if entry is None or not (folder / "atlas.png").is_file():
        return None
    try:
        info = atlas_info(folder / "atlas.png")
    except (OSError, ValueError, subprocess.CalledProcessError):
        return None
    return info if all(info.get(key) == entry["atlas"].get(key) for key in ATLAS_KEYS) else None


def decode(level_sc: Path, cache: Path, expected: dict, sips=run_sips, atlas_info=node_atlas_info,
           sips_version=sips_version) -> dict:
    """Decode level.sc into cache/{its sha256}/ and check the result against expected[sha256].

    The library is decoded on every call (it takes a fraction of a second), so the cache follows the decoder. What
    differs from the cache is made in a temporary folder beside it (sips runs there only when the KTX or atlas.png is
    not the expected one) and replaces the cached files only once it meets the expectations: a refused decode leaves
    the shared cache as it was, and its DecodeError carries the report.
    """
    raw = Path(level_sc).read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    folder = Path(cache) / sha
    entry = expected.get(sha)

    library, ktx_files = sc2.read_level(raw)
    atlas_ktx = sc2.pick_atlas(ktx_files)
    library_bytes = json.dumps(library, separators=(",", ":")).encode("utf-8")
    cached = _cached_report(folder, sha)
    info = _expected_atlas(folder, entry, atlas_info) if _read(folder / "atlas.ktx") == atlas_ktx else None
    made_by = (cached or {}).get("sips") if info else None
    Path(cache).mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f".{sha[:12]}-", dir=cache) as tmp:
        new = []  # files to move into the cache, in this order: the atlas, library.json, report.json
        if info is None:
            (Path(tmp) / "atlas.ktx").write_bytes(atlas_ktx)
            sips(Path(tmp) / "atlas.ktx", Path(tmp) / "atlas.png")
            info = atlas_info(Path(tmp) / "atlas.png")
            made_by = sips_version()
            new += ["atlas.ktx", "atlas.png"]
        ktx_width, ktx_height = sc2.ktx_size(atlas_ktx)
        if (info["width"], info["height"]) != (ktx_width, ktx_height):
            raise DecodeError(f"atlas.png is {info['width']}x{info['height']} but the KTX is {ktx_width}x{ktx_height}")

        stats = library["stats"]
        report = {
            "sha256": sha,
            "counts": {key: stats[key] for key in COUNT_KEYS},
            "emptyNames": sc2.empty_exports(library),
            "textFields": library["textFields"],
            "librarySha256": hashlib.sha256(library_bytes).hexdigest(),
            "atlas": {key: info[key] for key in ATLAS_KEYS},
            "sips": made_by or sips_version(),
        }
        if entry is None:
            raise _refused(f"No decode expectations for level.sc {sha}; review its report (--print-report) and add it "
                           "to references/decode-expected.json", report)
        problems = _differences(entry, report)
        if problems:
            raise _refused(f"level.sc {sha} differs from references/decode-expected.json:\n" + "\n".join(problems), report)

        if _read(folder / "library.json") != library_bytes:
            (Path(tmp) / "library.json").write_bytes(library_bytes)
            new.append("library.json")
        if new or report != cached:
            (Path(tmp) / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
            new.append("report.json")
        folder.mkdir(exist_ok=True)
        for name in new:
            os.replace(Path(tmp) / name, folder / name)
    return {"sha256": sha, **_paths(folder), "report": report}


def _refused(message, report):
    """A DecodeError that carries the report of the decode it refuses, for --print-report."""
    error = DecodeError(message)
    error.report = report
    return error


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("level_sc", type=Path)
    parser.add_argument("--print-report", action="store_true", help="print the report even when no expectations exist yet")
    args = parser.parse_args(argv)
    cache = environment.cache_dir() / "level"
    expected = load_expected()
    try:
        result = decode(args.level_sc, cache, expected)
    except DecodeError as error:
        if args.print_report and getattr(error, "report", None) is not None:
            print(json.dumps(error.report, indent=2))
        print(error, file=sys.stderr)
        return 1
    except OSError as error:
        print(f"Cannot decode {args.level_sc}: {error}", file=sys.stderr)
        return 1
    except subprocess.CalledProcessError as error:
        detail = " ".join((error.stderr or "").split()) if isinstance(error.stderr, str) else ""
        print(f"Cannot decode {args.level_sc}: {error}{f' {detail}' if detail else ''}", file=sys.stderr)
        return 1
    if args.print_report:
        print(json.dumps(result["report"], indent=2))
    print(result["dir"], file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
