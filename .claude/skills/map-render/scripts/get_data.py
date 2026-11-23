"""Download a pinned public CSV snapshot for make_maps.py."""
import argparse
import hashlib
import json
import re
import sys
import tempfile
from pathlib import Path
from urllib.request import urlopen


TABLES = ("locations", "maps", "tiles", "location_themes", "game_mode_variations", "map_spawn_points")


def download(commit, version, out):
    if not re.fullmatch(r"[0-9a-f]{40}", commit) or not re.fullmatch(r"\d+(\.\d+)+", version):
        raise ValueError("Supply a full Git commit and a numeric game version, for example 70.648")
    if out.exists():
        raise FileExistsError(f"Choose a new directory for the CSV snapshot: {out}")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        root = Path(tmp) / "snapshot"
        root.mkdir()
        files = []
        for table in TABLES:
            name = f"{table}.csv"
            url = f"https://raw.githubusercontent.com/tailsjs/brawl-stars-assets/{commit}/{version}/csv_logic/{name}"
            digest = hashlib.sha256()
            with urlopen(url, timeout=60) as response, (root / name).open("wb") as file:
                while block := response.read(131072):
                    file.write(block)
                    digest.update(block)
            files.append({"path": name, "url": url, "sha256": digest.hexdigest()})
        (root / "provenance.json").write_text(json.dumps(
            {"commit": commit, "gameVersion": version, "files": files}, indent=2) + "\n")
        root.rename(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    try:
        download(args.commit, args.version, args.out)
    except (OSError, ValueError) as error:
        sys.exit(str(error))
