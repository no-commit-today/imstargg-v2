"""Upload only approved, rendered maps through the admin API, then verify them on the CDN."""
import argparse
import hashlib
import json
import sys
import urllib.request
import uuid
from pathlib import Path

CDN = "https://cdn.imstargg.com/event/map/{id}.webp"


def plan_uploads(manifest, approved):
    """Return [(id, relative file)] sorted by id; any unknown, duplicate or unrendered id stops the whole run."""
    if not approved:
        raise ValueError("No approved ids.")
    duplicates = sorted({i for i in approved if approved.count(i) > 1})
    if duplicates:
        raise ValueError(f"Duplicate ids: {duplicates}")
    items = {item["id"]: item for item in manifest["items"]}
    unknown = sorted(set(approved) - set(items))
    if unknown:
        raise ValueError(f"Ids not in the manifest: {unknown}")
    unrendered = sorted(i for i in approved if items[i].get("status") not in ("ready", "review") or not items[i].get("file"))
    if unrendered:
        raise ValueError(f"Ids without a rendered image: {unrendered}")
    return [(i, Path(items[i]["file"])) for i in sorted(approved)]


def read_approved(path):
    return [int(line.strip()) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def put_image(admin, event_id, data):
    boundary = uuid.uuid4().hex
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{event_id}.webp\"\r\n"
            f"Content-Type: image/webp\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
    request = urllib.request.Request(f"{admin}/events/{event_id}/image", data=body, method="PUT",
                                     headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(request, timeout=60):
        pass


def cdn_hash(event_id):
    request = urllib.request.Request(CDN.format(id=event_id), headers={"User-Agent": "map-render", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return hashlib.sha256(response.read()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--approved", required=True, type=Path, help="one event id per line")
    parser.add_argument("--admin", default="http://localhost:8080")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    plan = plan_uploads(manifest, read_approved(args.approved))
    root = args.manifest.parent
    if args.dry_run:
        for event_id, file in plan:
            print(f"{event_id}\t{root / file}")
        print(f"dry run: {len(plan)} maps, nothing sent")
        return
    admin = args.admin.rstrip("/")
    failed = []
    for event_id, file in plan:
        data = (root / file).read_bytes()
        try:
            put_image(admin, event_id, data)
            if cdn_hash(event_id) != hashlib.sha256(data).hexdigest():
                raise RuntimeError("CDN sha256 differs from the local file")
            print(f"{event_id}\tok")
        except Exception as error:
            failed.append(event_id)
            print(f"{event_id}\tFAILED {error}", file=sys.stderr)
    if failed:
        print("failed ids: " + ", ".join(map(str, failed)), file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
