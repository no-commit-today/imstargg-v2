"""Computes each map's base theme from the theme history across game versions."""
import argparse
import hashlib
import json
import sys
import tempfile
import urllib.request
from pathlib import Path

from layout import table

VERSIONS = ("44.242", "46.191", "48.326", "50.221", "52.183", "53.176", "54.302", "55.243", "56.250",
            "57.325", "58.279", "59.184", "60.399", "61.249", "62.250", "63.282", "64.226", "65.165",
            "66.262", "67.264", "68.250", "69.230", "70.648")
REPOSITORY = "tailsjs/brawl-stars-assets"
COMMIT = "437af4bf141583719a77f4fc83d8763154191484"
RAW_URL = "https://raw.githubusercontent.com/{repository}/{commit}/{version}/csv_logic/locations.csv"

SHOWDOWN_MODES = {"Showdown", "DuoShowdown", "TrioShowdown", "LoadedShowdown"}
OTHER_MODE_DEFAULTS = {"BrawlBall": "BBArena", "BasketBrawl": "Rooftop", "AirHockey": "AirHockey"}


def permanent_themes(events, versions, minimum=8):
    """Themes used in every one of the latest `minimum`-or-more consecutive versions, ending at the latest."""
    used = [set() for _ in versions]
    position_of = {version: position for position, version in enumerate(versions)}
    for runs in events.values():
        for index, (start, theme) in enumerate(runs):
            end = position_of[runs[index + 1][0]] if index + 1 < len(runs) else len(versions)
            if theme:
                for position in range(position_of[start], end):
                    used[position].add(theme)
    candidates = set().union(*used) if used else set()
    result = set()
    for theme in candidates:
        count = 0
        for themes in reversed(used):
            if theme not in themes:
                break
            count += 1
        if count >= minimum:
            result.add(theme)
    return result


def dedicated_theme(mode):
    if mode.endswith("5v5") or mode == "Arena":
        return "IslandShowdown"
    if mode == "VolleyBrawl":
        return "BBArenaVolley"
    if mode in ("LargeShowdown", "LargeShowdownDuo"):
        return "DefaultLargeShowdown"
    return None


def mode_default(mode):
    dedicated = dedicated_theme(mode)
    if dedicated:
        return dedicated
    if mode in SHOWDOWN_MODES:
        return "DefaultShowdown"
    return OTHER_MODE_DEFAULTS.get(mode, "Default")


def resolve(runs, mode, permanent):
    """Returns (base theme, step 1..4)."""
    if runs and runs[-1][1] and runs[-1][1] in permanent:
        return runs[-1][1], 1
    dedicated = dedicated_theme(mode)
    if dedicated:
        return dedicated, 2
    for _, theme in reversed(runs):
        if theme in permanent:
            return theme, 3
    return mode_default(mode), 4


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_themes(directory):
    """Event id -> LocationTheme, numbered like layout.GameData."""
    rows = (r for r in table(directory, "locations") if r["Name"])
    return {str(15000000 + i): row["LocationTheme"] for i, row in enumerate(rows)}


def build_history(inventory, commit, repository=REPOSITORY):
    wanted = {str(event["id"]) for event in inventory}
    events, files = {}, {}
    # An event missing from a version after it first appeared gets an explicit empty-theme run.
    with tempfile.TemporaryDirectory() as temp:
        for version in VERSIONS:
            directory = Path(temp) / version
            directory.mkdir()
            url = RAW_URL.format(repository=repository, commit=commit, version=version)
            with urllib.request.urlopen(url) as response:
                content = response.read()
            (directory / "locations.csv").write_bytes(content)
            files[version] = hashlib.sha256(content).hexdigest()
            present = {k: v for k, v in read_themes(directory).items() if k in wanted}
            for event_id in present.keys() | events.keys():
                runs = events.setdefault(event_id, [])
                theme = present.get(event_id, "")
                if (not runs and event_id in present) or (runs and runs[-1][1] != theme):
                    runs.append([version, theme])
    return {"versions": list(VERSIONS), "source": {"repository": repository, "commit": commit, "files": files},
            "events": dict(sorted(events.items()))}


def modes(directory):
    rows = (r for r in table(directory, "locations") if r["Name"])
    return {str(15000000 + i): row["GameModeVariation"] for i, row in enumerate(rows)}


def build_base_themes(history, directory, minimum=8):
    versions = history["versions"]
    permanent = permanent_themes(history["events"], versions, minimum)
    mode_by_id = modes(directory)
    events = {}
    for event_id, runs in history["events"].items():
        theme, step = resolve(runs, mode_by_id[event_id], permanent)
        events[event_id] = {"theme": theme, "step": step, "current": next((t for _, t in reversed(runs) if t), "")}
    return {"gameVersion": versions[-1], "minimum": minimum, "permanent": sorted(permanent), "events": events}


def compare(previous, current):
    before, after = previous["events"], current["events"]
    return {"changed": [{"id": k, "from": before[k]["theme"], "to": v["theme"]}
                        for k, v in after.items() if k in before and before[k]["theme"] != v["theme"]],
            "added": [{"id": k, "theme": v["theme"]} for k, v in after.items() if k not in before],
            "removed": [{"id": k, "theme": v["theme"]} for k, v in before.items() if k not in after]}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    history = commands.add_parser("history")
    history.add_argument("--inventory", type=Path, required=True)
    history.add_argument("--out", type=Path, required=True)
    history.add_argument("--commit", default=COMMIT)
    resolving = commands.add_parser("resolve")
    resolving.add_argument("--history", type=Path, required=True)
    resolving.add_argument("--data", type=Path, required=True)
    resolving.add_argument("--out", type=Path, required=True)
    resolving.add_argument("--previous", type=Path)
    args = parser.parse_args(argv)
    if args.command == "history":
        inventory = json.loads(args.inventory.read_text(encoding="utf-8"))
        write_json(args.out, build_history(inventory, args.commit))
        return 0
    # Read the previous file before writing: --out and --previous may be the same path.
    previous = json.loads(args.previous.read_text(encoding="utf-8")) if args.previous else None
    result = build_base_themes(json.loads(args.history.read_text(encoding="utf-8")), args.data)
    write_json(args.out, result)
    if previous is not None:
        print(json.dumps(compare(previous, result), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
