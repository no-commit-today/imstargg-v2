"""Download a pinned public snapshot of Brawl Stars game tables and texts and record where it came from."""
import argparse
import hashlib
import json
import re
import sys
import tempfile
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

import environment

REPO = "https://raw.githubusercontent.com/tailsjs/brawl-stars-assets"
LOGIC_TABLES = ("characters", "cards", "skills", "accessories", "buddies", "traits", "projectiles_logic",
                "area_effects_logic", "status_effects_logic", "items_logic", "components_logic")
CLIENT_TABLES = ("client_globals", "skill_info_stats")
TEXTS = ("texts", "texts_patch", "kr")
# Paths under the version folder; each file is saved under the same path.
FILES = (
    *(f"csv_logic/{table}.csv" for table in LOGIC_TABLES),
    *(f"csv_client/{table}.csv" for table in CLIENT_TABLES),
    *(f"localization/{name}.csv" for name in TEXTS),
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
    """Save FILES and fingerprint.json of one version into out; a file the version lacks (404) goes to absent."""
    if not re.fullmatch(r"[0-9a-f]{40}", commit) or not re.fullmatch(r"\d+(\.\d+)+", version):
        raise ValueError("Supply a full 40-character Git commit and a numeric game version, for example 70.648")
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
        absent = []
        mismatched = []
        for path in (*FILES, "fingerprint.json"):
            url = f"{base}/{path}"
            if path == "fingerprint.json":
                data, match = fingerprint_bytes, "self"
            else:
                try:
                    data = fetch(url)
                except HTTPError as error:
                    if error.code != 404:
                        raise
                    error.close()
                    absent.append(path)
                    continue
                match = fingerprint_match(data, shas.get(path))
            if match == "none":
                mismatched.append(path)
            (root / path).parent.mkdir(parents=True, exist_ok=True)
            (root / path).write_bytes(data)
            entries.append({
                "path": path,
                "source": f"{version}/{path}",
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
            "absent": absent,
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
    except (OSError, ValueError, RuntimeError) as error:
        sys.exit(str(error))
