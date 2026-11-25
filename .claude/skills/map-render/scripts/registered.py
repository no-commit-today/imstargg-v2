"""Fetch the registered map list and live map images from the admin API (GET only)."""
import argparse
import hashlib
import json
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

from layout import GameData


def mode_id(event_id, candidates, data):
    """The only mode id of the event's mode name, else the one of them the game data gives, else None."""
    if len(candidates) == 1:
        return min(candidates)
    row = data.locations.get(event_id, {}) if data else {}
    variation = data.variants.get(row["GameModeVariation"], {}).get("Variation") if row else None
    return next((candidate for candidate in candidates if str(candidate) == variation), None)


def inventory(events, modes, data=None):
    """Turn GET /events and GET /event-modes into [{id, modeId, mapName}]; events without a map name are skipped.

    GET /events only names the mode. modeId is None when several modes have the name and the game data does not tell
    which one the event plays.
    """
    mode_ids = defaultdict(set)
    for mode in modes:
        mode_ids[mode["brawlStarsName"]].add(mode["brawlStarsId"])
    result = []
    for event in events:
        if not event.get("mapName"):
            continue
        event_id, name = event["brawlStarsId"], event.get("modeBrawlStarsName")
        if name not in mode_ids:
            raise ValueError(f"Event {event_id} has unknown mode: {name}")
        result.append({"id": event_id, "modeId": mode_id(event_id, mode_ids[name], data), "mapName": event["mapName"]})
    return result


def busted(url, version):
    """Append a cache-busting query so a CDN cannot answer with a stale object."""
    return f"{url}{'&' if '?' in url else '?'}v={version}"


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "map-render"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def snapshot(admin: str, out: Path, fetch=fetch, data: GameData | None = None) -> dict:
    """Write inventory.json, registered.json and event/map/*.webp of what is registered now.

    {"items": the inventory, "images": id -> the saved image, {"error"} or None for an event without an image,
    "failed": the ids with an error, "ambiguousModes": the ids whose modeId is None}
    """
    admin = admin.rstrip("/")
    events = json.loads(fetch(f"{admin}/events"))
    modes = json.loads(fetch(f"{admin}/event-modes"))
    items = inventory(events, modes, data)
    write_json(out / "inventory.json", items)

    images = {item["id"]: None for item in items}
    failed = []
    for event in events:
        url = event.get("mapImageUrl")
        if not url:
            continue
        event_id = event["brawlStarsId"]
        try:
            image = fetch(busted(url, int(time.time())))
            target = out / "event" / "map" / f"{event_id}.webp"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(image)
            images[event_id] = {"imageUrl": url, "sha256": hashlib.sha256(image).hexdigest(), "bytes": len(image)}
        except Exception as error:  # record every failure and keep going
            images[event_id] = {"error": str(error)}
            failed.append(event_id)
    write_json(out / "registered.json", {str(key): value for key, value in images.items()})
    return {"items": items, "images": images, "failed": failed,
            "ambiguousModes": [item["id"] for item in items if item["modeId"] is None]}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--admin", default="http://localhost:8080")
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--data", type=Path, help="Folder written by get_data.py; settles mode names of several modes")
    args = parser.parse_args(argv)
    result = snapshot(args.admin, args.out, data=GameData(args.data) if args.data else None)
    items, images, failed = result["items"], result["images"], result["failed"]
    print(f"inventory {len(items)}, images {sum(1 for v in images.values() if v and 'error' not in v)}, failed {len(failed)}")
    if result["ambiguousModes"]:
        print("modeId is null because several modes have the name (--data may settle it): "
              + ", ".join(map(str, result["ambiguousModes"])), file=sys.stderr)
    if failed:
        print("failed ids: " + ", ".join(map(str, failed)), file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
