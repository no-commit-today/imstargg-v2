"""Decode level.sc once into a cache folder and check it against the committed expectations."""
import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

import environment
import sc2
from sc2 import DecodeError

SCRIPTS = Path(__file__).resolve().parent
REFERENCES = SCRIPTS.parent / "references"
COUNT_KEYS = ("shapes", "movies", "exports", "blend", "vertices", "banks", "trailingBytes")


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
    for key in ("width", "height", "rgbaSha256"):
        if expected["atlas"].get(key) != report["atlas"].get(key):
            lines.append(f"atlas.{key}: expected {expected['atlas'].get(key)!r}, actual {report['atlas'].get(key)!r}")
    return lines


def _paths(folder):
    return {"dir": folder, "library": folder / "library.json", "atlas": folder / "atlas.png"}


def _cached(folder, sha, entry):
    report_path = folder / "report.json"
    if entry is None or not all((folder / name).is_file() for name in ("report.json", "library.json", "atlas.png")):
        return None
    try:
        report = json.loads(report_path.read_text(encoding="utf-8"))
    except ValueError:
        return None
    if report.get("sha256") != sha or _differences(entry, report):
        return None
    return report


def _verify_files(folder, entry, atlas_info):
    """On a cache hit, check the cached files themselves, not only report.json; a bad cache is made stale."""
    problems = []
    try:
        library_stats = json.loads((folder / "library.json").read_text(encoding="utf-8"))["stats"]
    except (ValueError, KeyError, TypeError) as error:
        problems.append(f"library.json: unreadable ({error})")
    else:
        for key in COUNT_KEYS:
            if library_stats.get(key) != entry["counts"].get(key):
                problems.append(f"library.json stats.{key}: expected {entry['counts'].get(key)!r}, "
                                f"actual {library_stats.get(key)!r}")
    try:
        info = atlas_info(folder / "atlas.png")
    except Exception as error:
        problems.append(f"atlas.png: unreadable ({error})")
    else:
        for key in ("width", "height", "rgbaSha256"):
            if info.get(key) != entry["atlas"].get(key):
                problems.append(f"atlas.png {key}: expected {entry['atlas'].get(key)!r}, actual {info.get(key)!r}")
    if problems:
        (folder / "report.json").unlink(missing_ok=True)
        raise DecodeError(f"cached files in {folder} do not match references/decode-expected.json; "
                          "the cache is stale and will be decoded again on the next run:\n" + "\n".join(problems))


def decode(level_sc: Path, cache: Path, expected: dict, sips=run_sips, atlas_info=node_atlas_info,
           sips_version=sips_version) -> dict:
    raw = Path(level_sc).read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    folder = Path(cache) / sha
    entry = expected.get(sha)

    report = _cached(folder, sha, entry)
    if report is not None:
        _verify_files(folder, entry, atlas_info)
        return {"sha256": sha, **_paths(folder), "report": report}

    library, ktx_files = sc2.read_level(raw)
    atlas_ktx = sc2.pick_atlas(ktx_files)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "report.json").unlink(missing_ok=True)
    (folder / "library.json").write_text(json.dumps(library, separators=(",", ":")), encoding="utf-8")
    (folder / "atlas.ktx").write_bytes(atlas_ktx)
    sips(folder / "atlas.ktx", folder / "atlas.png")
    info = atlas_info(folder / "atlas.png")
    ktx_width, ktx_height = sc2.ktx_size(atlas_ktx)
    if (info["width"], info["height"]) != (ktx_width, ktx_height):
        raise DecodeError(f"atlas.png is {info['width']}x{info['height']} but the KTX is {ktx_width}x{ktx_height}")

    stats = library["stats"]
    report = {
        "sha256": sha,
        "counts": {key: stats[key] for key in COUNT_KEYS},
        "emptyNames": sc2.empty_exports(library),
        "textFields": library["textFields"],
        "atlas": {"width": info["width"], "height": info["height"], "rgbaSha256": info["rgbaSha256"]},
        "sips": sips_version(),
    }
    (folder / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    if entry is None:
        raise DecodeError(f"No decode expectations for level.sc {sha}; review {folder / 'report.json'} "
                          "and add it to references/decode-expected.json")
    problems = _differences(entry, report)
    if problems:
        raise DecodeError(f"level.sc {sha} differs from references/decode-expected.json:\n" + "\n".join(problems))
    return {"sha256": sha, **_paths(folder), "report": report}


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
        if args.print_report:
            sha = hashlib.sha256(args.level_sc.read_bytes()).hexdigest()
            report = cache / sha / "report.json"
            if report.is_file():
                print(report.read_text(encoding="utf-8"), end="")
        print(error, file=sys.stderr)
        return 1
    if args.print_report:
        print(json.dumps(result["report"], indent=2))
    print(result["dir"], file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
