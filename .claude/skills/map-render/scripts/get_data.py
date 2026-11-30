"""Download a pinned public snapshot of Brawl Stars game data and record where it came from."""
import argparse
import hashlib
import json
import re
import sys
import tempfile
from pathlib import Path
from urllib.request import urlopen

import environment

REPO = "https://raw.githubusercontent.com/tailsjs/brawl-stars-assets"
TABLES = ("locations", "maps", "tiles", "location_themes", "game_mode_variations", "map_spawn_points")
# (saved name, path under the version folder)
FILES = (
    *((f"{table}.csv", f"csv_logic/{table}.csv") for table in TABLES),
    ("level.sc", "sc/level.sc"),
    ("texts.csv", "localization/texts.csv"),
    ("texts_patch.csv", "localization/texts_patch.csv"),
)


def fetch_bytes(url):
    with urlopen(url, timeout=120) as response:
        return response.read()


def git_blob(data):
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def fingerprint_match(data, sha1):
    """Compare bytes with a fingerprint sha: raw, crlf (bare LF turned into CRLF), none, or absent."""
    if sha1 is None:
        return "absent"
    if hashlib.sha1(data).hexdigest() == sha1:
        return "raw"
    if hashlib.sha1(re.sub(rb"(?<!\r)\n", b"\r\n", data)).hexdigest() == sha1:
        return "crlf"
    return "none"


def download(commit, version, out, fetch=fetch_bytes):
    if not re.fullmatch(r"[0-9a-f]{40}", commit) or not re.fullmatch(r"\d+(\.\d+)+", version):
        raise ValueError("Supply a full Git commit and a numeric game version, for example 70.648")
    if out.exists():
        raise FileExistsError(f"Choose a new directory for the data snapshot: {out}")
    base = f"{REPO}/{commit}/{version}"
    fingerprint_bytes = fetch(f"{base}/fingerprint.json")
    fingerprint = json.loads(fingerprint_bytes)
    try:
        shas = {entry["file"]: entry["sha"] for entry in fingerprint["files"]}
    except (KeyError, TypeError) as error:
        raise ValueError(f"fingerprint.json of {version} at {commit[:7]} is not a list of files with their sha "
                         f"({type(error).__name__}: {error})") from error
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        root = Path(tmp) / "snapshot"
        root.mkdir()
        entries = []
        mismatched = []
        for name, source in (*FILES, ("fingerprint.json", "fingerprint.json")):
            url = f"{base}/{source}"
            data = fingerprint_bytes if name == "fingerprint.json" else fetch(url)
            match = "self" if name == "fingerprint.json" else fingerprint_match(data, shas.get(source))
            if match == "none":
                mismatched.append(name)
            (root / name).write_bytes(data)
            entries.append({
                "path": name,
                "source": f"{version}/{source}",
                "url": url,
                "blob": git_blob(data),
                "sha256": hashlib.sha256(data).hexdigest(),
                "bytes": len(data),
                "fingerprint": match,
            })
        if mismatched:
            raise ValueError("Files differ from fingerprint.json: " + ", ".join(mismatched))
        provenance = {
            "commit": commit,
            "gameVersion": version,
            "fingerprintVersion": fingerprint.get("version"),
            "files": entries,
        }
        (root / "provenance.json").write_text(json.dumps(provenance, indent=2) + "\n")
        root.rename(out)
    return provenance


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    try:
        out = args.out or environment.data_dir(args.version, args.commit)
        download(args.commit, args.version, out)
        print(out)
    except (OSError, ValueError) as error:
        sys.exit(str(error))
