"""Upload approved maps through the admin API, or put the images of an earlier production copy back.

upload refuses the whole run unless every id the user approved is a ready map of the run, both checks passed and the run
used the committed approvals. It saves what is in production before it changes anything. Every sent image is compared
with the CDN and logged.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import time
import urllib.request
import uuid
from collections import Counter
from datetime import datetime
from pathlib import Path

from environment import assets_root
from registered import busted, snapshot
from rules import REFERENCES

APPROVALS = REFERENCES / "approvals.json"
CDN = "https://cdn.imstargg.com/event/map/{id}.webp"
CHECKS = ("liveData", "screenRegression")
MIN_FREE = 1024 ** 3  # bytes that must be free before production is copied


def id_list(ids):
    return ", ".join(map(str, ids))


def now():
    return datetime.now().astimezone()


def upload_folder():
    """The folder of the log and of the production copies."""
    folder = assets_root() / "map-upload"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def git_output(path, run, *args):
    """What git prints in the folder of path; ValueError when it fails, as it does for a file that is not committed."""
    try:
        return run(["git", "-C", str(path.parent), *args], capture_output=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError) as error:
        detail = getattr(error, "stderr", None) or b""
        raise ValueError(f"git has no committed {path}: {error} {detail.decode(errors='replace').strip()}") from error


def committed_sha(path: Path, run=subprocess.run) -> str:
    """The sha256 of the file's bytes at HEAD, whatever the worktree holds."""
    return hashlib.sha256(git_output(path, run, "show", f"HEAD:./{path.name}")).hexdigest()


def approvals_commit(path: Path, run=subprocess.run) -> str:
    """The last commit that changed the file."""
    commit = git_output(path, run, "log", "-1", "--format=%H", "--", path.name).decode().strip()
    if not commit:
        raise ValueError(f"git has no committed {path}")
    return commit


def plan_uploads(manifest: dict, approved: list[int], committed_approvals_sha: str) -> list[tuple[int, Path]]:
    """[(id, relative file)] sorted by id; ValueError with every reason when anything stops the run."""
    refused = [] if approved else ["No approved ids."]
    items = {item["id"]: item for item in manifest["items"]}
    listed = Counter(item["id"] for item in manifest["items"])
    for event_id, count in sorted(Counter(approved).items()):
        item = items.get(event_id)
        if count > 1:
            refused.append(f"{event_id}: approved {count} times")
        if item is None:
            refused.append(f"{event_id}: not in the manifest")
            continue
        if listed[event_id] > 1:
            refused.append(f"{event_id}: {listed[event_id]} times in the manifest")
        if item.get("status") != "ready":
            refused.append(f"{event_id}: status is {item.get('status')}, not ready")
        if not item.get("file"):
            refused.append(f"{event_id}: no image in the run")
    if (manifest.get("approvals") or {}).get("sha256") != committed_approvals_sha:
        refused.append("approvals: the run did not use the committed approvals; commit them and make the maps again")
    checks = manifest.get("checks") or {}
    for name in CHECKS:
        if (checks.get(name) or {}).get("passed") is not True:
            refused.append(f"checks.{name}: did not run or did not pass")
    if refused:
        raise ValueError("Refused, nothing was uploaded:\n" + "\n".join(refused))
    return [(event_id, Path(items[event_id]["file"])) for event_id in sorted(approved)]


def read_ids(path):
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
    # A URL of its own for every fetch: an image that is put back may still be cached under an earlier URL.
    url = busted(CDN.format(id=event_id), f"{sha[:12]}-{time.time_ns()}")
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


def replace_image(admin, event_id, file, sha):
    """Send the file as the event's image; it must still be the file sha was recorded for."""
    data = file.read_bytes()
    if hashlib.sha256(data).hexdigest() != sha:
        raise ValueError(f"{file} differs from its recorded sha256; not sent")
    put_image(admin, event_id, data)
    ok, got = verify_cdn(event_id, sha)
    if not ok:
        raise RuntimeError(f"CDN sha256 {got} differs from the sent {sha}")


def record(log, entry):
    """Append one line to the open log. ASCII JSON, so no error text can break the line or its encoding."""
    try:
        print(json.dumps(entry), file=log, flush=True)
    except OSError as error:
        raise OSError(f"Stopped: {entry['id']} ({entry['result']}) is not in the log: {error}") from error


def replace_images(action, admin, changes, source):
    """Send, verify and log each (id, file, sha256) in turn; returns the ids that failed.

    The log is open before the first image goes out, and a change that cannot be logged stops the run.
    """
    failed = []
    with (upload_folder() / "log.jsonl").open("a", encoding="utf-8") as log:
        for event_id, file, sha in changes:
            result = "failed: interrupted"
            try:
                replace_image(admin, event_id, file, sha)
                result = "ok"
            except Exception as error:
                result = f"failed: {type(error).__name__}: {error}"
            finally:
                record(log, {"action": action, "id": event_id, "sha256": sha, **source,
                             "at": now().isoformat(timespec="seconds"), "result": result})
            if result == "ok":
                print(f"{event_id}\tok")
            else:
                failed.append(event_id)
                print(f"{event_id}\t{result}", file=sys.stderr)
    if failed:
        print(f"failed ids: {id_list(failed)}", file=sys.stderr)
    return failed


def copy_production(admin):
    """(folder, snapshot) of a new copy of what is in production; ValueError unless it is whole."""
    base = upload_folder()
    free = shutil.disk_usage(base).free
    if free < MIN_FREE:
        raise ValueError(f"Less than 1 GB is free ({free} bytes) at {base}; nothing was uploaded")
    folder = base / now().strftime("%Y%m%d-%H%M%S")
    folder.mkdir()  # never into an earlier copy
    try:
        copy = snapshot(admin, folder)
    except Exception as error:
        raise ValueError(f"Copy of production failed, nothing was uploaded: {type(error).__name__}: {error}") from error
    if copy["failed"]:
        raise ValueError(f"Copy of production failed, nothing was uploaded; images not saved: {id_list(copy['failed'])}")
    return folder, copy


def upload(args):
    """Upload the approved maps of a run; whether all of them went out."""
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    plan = plan_uploads(manifest, read_ids(args.approved), committed_sha(APPROVALS))
    root = args.manifest.resolve().parent
    if missing := missing_files(plan, root):
        raise ValueError(f"missing or unreadable files for ids: {id_list(missing)}")
    if changed := changed_files(plan, manifest, root):
        raise ValueError(f"files differ from the manifest sha256 for ids: {id_list(changed)}")
    if args.dry_run:
        for event_id, file in plan:
            print(f"{event_id}\t{root / file}")
        print(f"dry run: {len(plan)} maps, nothing sent; not checked whether the events are registered")
        return True
    source = {"run": str(root), "gameVersion": manifest["provenance"]["gameVersion"],
              "approvalsCommit": approvals_commit(APPROVALS)}
    admin = args.admin.rstrip("/")
    folder, copy = copy_production(admin)
    print(f"production copy: {folder}")
    unregistered = sorted({event_id for event_id, _ in plan} - {item["id"] for item in copy["items"]})
    if unregistered:
        raise ValueError(f"등록되지 않은 이벤트, nothing was uploaded: {id_list(unregistered)}")
    hashes = {item["id"]: item["sha256"] for item in manifest["items"]}
    changes = [(event_id, root / file, hashes[event_id]) for event_id, file in plan]
    return not replace_images("upload", admin, changes, source | {"snapshot": str(folder)})


def rollback(args):
    """Put back the images a production copy saved for the ids; whether all of them are back."""
    ids, folder = read_ids(args.ids), args.snapshot.resolve()
    if not ids:
        raise ValueError("No ids to put back.")
    if duplicates := sorted(event_id for event_id, count in Counter(ids).items() if count > 1):
        raise ValueError(f"Duplicate ids: {id_list(duplicates)}")
    images = json.loads((folder / "registered.json").read_text(encoding="utf-8"))
    changes, unavailable = [], []
    for event_id in sorted(ids):
        saved = images.get(str(event_id))
        if saved and "sha256" in saved:
            changes.append((event_id, folder / "event" / "map" / f"{event_id}.webp", saved["sha256"]))
        elif saved:
            unavailable.append(f"{event_id}\tthe copy could not save the image: {saved.get('error')}")
        else:
            absent = "" if str(event_id) in images else " (the event is not in the copy)"
            unavailable.append(f"{event_id}\t이전 이미지 없음{absent}")
    # What was drawn is not known here: the copy holds production as it was.
    source = {"run": None, "gameVersion": None, "approvalsCommit": None, "snapshot": str(folder)}
    failed = replace_images("rollback", args.admin.rstrip("/"), changes, source)
    for line in unavailable:
        print(line, file=sys.stderr)
    return not failed and not unavailable


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    command = commands.add_parser("upload", help="Copy production, then upload the approved maps of a run")
    command.add_argument("--manifest", required=True, type=Path, help="manifest.json of the run")
    command.add_argument("--approved", required=True, type=Path, help="one event id per line")
    command.add_argument("--dry-run", action="store_true", help="check everything local and print the plan")
    command.set_defaults(command=upload)
    command = commands.add_parser("rollback", help="Put back the images an upload's production copy saved")
    command.add_argument("--snapshot", required=True, type=Path, help="the copy's folder; the log names it")
    command.add_argument("--ids", required=True, type=Path, help="one event id per line")
    command.set_defaults(command=rollback)
    for command in commands.choices.values():
        command.add_argument("--admin", default="http://localhost:8080")
    args = parser.parse_args(argv)
    try:
        done = args.command(args)
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        sys.exit(2)
    if not done:
        sys.exit(2)


if __name__ == "__main__":
    main()
