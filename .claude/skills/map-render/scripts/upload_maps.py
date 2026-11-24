"""Upload only approved, rendered maps through the admin API, then verify them on the CDN."""
import argparse
import hashlib
import json
import sys
import time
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
    no_art = sorted(i for i in approved if any(issue.get("kind") == "missing-tile-art" for issue in items[i].get("issues", [])))
    if no_art:
        raise ValueError(f"Ids without tile art: {no_art}")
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


def missing_files(plan, root):
    """Ids whose planned file is missing or unreadable."""
    bad = []
    for event_id, file in plan:
        try:
            with (root / file).open("rb") as handle:
                handle.read(1)
        except OSError:
            bad.append(event_id)
    return bad


def changed_files(plan, manifest, root):
    """Ids whose file on disk does not hash to the manifest item's sha256 (a missing sha256 counts as changed)."""
    items = {item["id"]: item for item in manifest["items"]}
    bad = []
    for event_id, file in plan:
        if hashlib.sha256((root / file).read_bytes()).hexdigest() != items[event_id].get("sha256"):
            bad.append(event_id)
    return bad


def cdn_hash(event_id, sha):
    url = CDN.format(id=event_id) + f"?v={sha[:12]}"
    request = urllib.request.Request(url, headers={"User-Agent": "map-render", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return hashlib.sha256(response.read()).hexdigest()


def verify_cdn(event_id, sha, fetch=cdn_hash, sleep=time.sleep, attempts=3, wait=5):
    """Compare the CDN copy with sha, retrying for cache lag; returns (matched, last fetched hash)."""
    got = None
    for attempt in range(attempts):
        got = fetch(event_id, sha)
        if got == sha:
            return True, got
        if attempt < attempts - 1:
            sleep(wait)
    return False, got


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--approved", required=True, type=Path, help="one event id per line")
    parser.add_argument("--admin", default="http://localhost:8080")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    try:
        plan = plan_uploads(manifest, read_approved(args.approved))
    except ValueError as error:
        print(error, file=sys.stderr)
        sys.exit(2)
    root = args.manifest.parent
    missing = missing_files(plan, root)
    if missing:
        print("missing or unreadable files for ids: " + ", ".join(map(str, missing)), file=sys.stderr)
        sys.exit(2)
    changed = changed_files(plan, manifest, root)
    if changed:
        print("files differ from the manifest sha256 for ids: " + ", ".join(map(str, changed)), file=sys.stderr)
        sys.exit(2)
    if args.dry_run:
        for event_id, file in plan:
            print(f"{event_id}\t{root / file}")
        print(f"dry run: {len(plan)} maps, nothing sent")
        return
    admin = args.admin.rstrip("/")
    failed = []
    for event_id, file in plan:
        try:
            data = (root / file).read_bytes()
            sha = hashlib.sha256(data).hexdigest()
            put_image(admin, event_id, data)
            ok, got = verify_cdn(event_id, sha)
            if not ok:
                raise RuntimeError(f"CDN sha256 {got} differs from local {sha}")
            print(f"{event_id}\tok")
        except Exception as error:
            failed.append(event_id)
            print(f"{event_id}\tFAILED {error}", file=sys.stderr)
    if failed:
        print("failed ids: " + ", ".join(map(str, failed)), file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
