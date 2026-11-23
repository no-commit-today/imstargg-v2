"""Fetch the registered map list and live map images from the admin API (GET only)."""
import argparse
import hashlib
import json
import sys
import time
import urllib.request
from pathlib import Path


def inventory(events, modes):
    """Turn GET /events and GET /event-modes into [{id, modeId, mapName}]; events without a map name are skipped."""
    mode_ids = {mode["brawlStarsName"]: mode["brawlStarsId"] for mode in modes}
    result = []
    for event in events:
        if not event.get("mapName"):
            continue
        name = event.get("modeBrawlStarsName")
        if name not in mode_ids:
            raise ValueError(f"Event {event['brawlStarsId']} has unknown mode: {name}")
        result.append({"id": event["brawlStarsId"], "modeId": mode_ids[name], "mapName": event["mapName"]})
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--admin", default="http://localhost:8080")
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    admin = args.admin.rstrip("/")
    events = json.loads(fetch(f"{admin}/events"))
    modes = json.loads(fetch(f"{admin}/event-modes"))
    items = inventory(events, modes)
    write_json(args.out / "inventory.json", items)

    registered = {item["id"]: None for item in items}
    failed = []
    for event in events:
        url = event.get("mapImageUrl")
        if not url:
            continue
        event_id = event["brawlStarsId"]
        try:
            data = fetch(busted(url, int(time.time())))
            target = args.out / "event" / "map" / f"{event_id}.webp"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            registered[event_id] = {"imageUrl": url, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        except Exception as error:  # record every failure and keep going
            registered[event_id] = {"error": str(error)}
            failed.append(event_id)
    write_json(args.out / "registered.json", {str(key): value for key, value in registered.items()})
    print(f"inventory {len(items)}, images {sum(1 for v in registered.values() if v and 'error' not in v)}, failed {len(failed)}")
    if failed:
        print("failed ids: " + ", ".join(map(str, failed)), file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
