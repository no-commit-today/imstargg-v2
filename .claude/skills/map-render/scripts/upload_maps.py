"""Upload approved maps through the admin API, or put the images of an earlier production copy back.

upload refuses the whole run unless every id the user approved is a ready map of the run, both checks passed and the run
was drawn with the committed approvals, rules, output format and scripts (the skill folder at HEAD, with nothing
uncommitted). It saves what is in production before it changes anything, and sends nothing when that copy is not whole
or not of production.

Every change is two lines of log.jsonl: "started" before the image is sent, and then its result. Started without a result
means the run was cut off: the image may or may not be in production. A failed result says what is known of the image
("new" is the one that was sent, "old" the one it replaces): "failed: not sent", "failed: sent, CDN has new image",
"failed: sent, CDN has old image" or "failed: sent, CDN unknown". With --no-cdn-check the admin's answer is the result: "ok: CDN
not checked" or "failed: sent, CDN unknown".
"""
import argparse
import contextlib
import hashlib
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from environment import assets_root
from registered import busted, error_text, snapshot
from rules import REFERENCES

SKILL = REFERENCES.parent
APPROVALS, RULES, OUTPUT_FORMAT = (REFERENCES / name for name in ("approvals.json", "rules.json", "output-format.json"))
PRODUCTION = "https://cdn.imstargg.com/"
CDN = PRODUCTION + "event/map/{id}.webp"
CHECKS = ("liveData", "screenRegression")
MIN_FREE = 1024 ** 3  # bytes that must be free before production is copied
ITEM_KEYS = ("status", "file", "sha256", "blocked", "blockingHits")  # of every approved item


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


def committed_tree(folder: Path, run=subprocess.run) -> str:
    """The git tree hash of the folder at HEAD; ValueError when git has none."""
    try:
        result = run(["git", "-C", str(folder), "rev-parse", "HEAD:./"], capture_output=True, check=True)
    except (OSError, subprocess.CalledProcessError) as error:
        detail = getattr(error, "stderr", None) or b""
        raise ValueError(f"git has no committed {folder}: {error} {detail.decode(errors='replace').strip()}") from error
    return result.stdout.decode().strip()


def committed_state() -> dict:
    """What a run must have been drawn with: the HEAD sha256 of approvals, rules and output format, and the skill tree."""
    return {"approvals": committed_sha(APPROVALS), "rules": committed_sha(RULES),
            "outputFormat": committed_sha(OUTPUT_FORMAT), "tree": committed_tree(SKILL)}


def approvals_commit(path: Path, run=subprocess.run) -> str:
    """The last commit that changed the file."""
    commit = git_output(path, run, "log", "-1", "--format=%H", "--", path.name).decode().strip()
    if not commit:
        raise ValueError(f"git has no committed {path}")
    return commit


def item_problems(event_id, item):
    """Why a manifest item must not be uploaded."""
    missing = [f"{event_id}: {key} is not in the manifest" for key in ITEM_KEYS if key not in item]
    if missing:
        return missing
    problems, file = [], item["file"]
    if item["status"] != "ready":
        problems.append(f"{event_id}: status is {item['status']}, not ready")
    if not file:
        problems.append(f"{event_id}: no image in the run")
    elif item["status"] == "ready" and file != f"event/map/{event_id}.webp":
        problems.append(f"{event_id}: file is {file}, not event/map/{event_id}.webp")
    problems += [f"{event_id}: {key} is not empty" for key in ("blocked", "blockingHits") if item[key] != []]
    return problems


def run_problems(manifest, committed):
    """Why no map of the run may be uploaded; committed is committed_state()."""
    problems = []
    if not (manifest.get("provenance") or {}).get("gameVersion"):
        problems.append("provenance.gameVersion is not in the manifest")
    for key, what in (("approvals", "approvals"), ("rules", "rules"), ("outputFormat", "output format")):
        found = (manifest.get(key) or {}).get("sha256")
        if not found:
            problems.append(f"{key}.sha256 is not in the manifest")
        elif found != committed[key]:
            problems.append(f"{key}: the run did not use the committed {what}; commit them and make the maps again")
    code = manifest.get("code") or {}
    if "tree" not in code:
        problems.append("code.tree is not in the manifest")
    elif code["tree"] != committed["tree"]:
        problems.append("code: the run was drawn by other scripts than the committed ones; make the maps again")
    if "tree" in code and code.get("dirty") is not False:
        problems.append("code: the skill folder had uncommitted changes when the run was made; commit and make the maps again")
    checks = manifest.get("checks") or {}
    for name in CHECKS:
        if not checks.get(name):
            problems.append(f"checks.{name} is not in the manifest")
        elif checks[name].get("passed") is not True:
            problems.append(f"checks.{name}: did not run or did not pass")
    return problems


def plan_uploads(manifest: dict, approved: list[int], committed: dict) -> list[tuple[int, Path]]:
    """[(id, relative file)] sorted by id; ValueError with every reason when anything stops the run."""
    if not isinstance(manifest, dict) or not isinstance(manifest.get("items"), list):
        raise ValueError("items is not in the manifest")
    refused = [] if approved else ["No approved ids."]
    refused += [f"items[{i}].id is not in the manifest" for i, item in enumerate(manifest["items"]) if "id" not in item]
    items = {item["id"]: item for item in manifest["items"] if "id" in item}
    listed = Counter(item.get("id") for item in manifest["items"])
    for event_id, count in sorted(Counter(approved).items()):
        if count > 1:
            refused.append(f"{event_id}: approved {count} times")
        if event_id not in items:
            refused.append(f"{event_id}: not in the manifest")
            continue
        if listed[event_id] > 1:
            refused.append(f"{event_id}: {listed[event_id]} times in the manifest")
        refused += item_problems(event_id, items[event_id])
    refused += run_problems(manifest, committed)
    if refused:
        raise ValueError("Refused, nothing was uploaded:\n" + "\n".join(refused))
    return [(event_id, Path(items[event_id]["file"])) for event_id in sorted(approved)]


def read_ids(path):
    """The ids of a file with one id per line."""
    ids = []
    for number, line in enumerate(path.read_bytes().decode("utf-8").split("\n"), 1):
        line = line.strip(" \t\r")
        if line and not re.fullmatch("[0-9]+", line):
            raise ValueError(f"{path} line {number} is not an id: {line!r}")
        if line:
            ids.append(int(line))
    return ids


def put_image(admin, event_id, data):
    boundary = uuid.uuid4().hex
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{event_id}.webp\"\r\n"
            f"Content-Type: image/webp\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
    request = urllib.request.Request(f"{admin}/events/{event_id}/image", data=body, method="PUT",
                                     headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(request, timeout=60):
        pass


def linked_files(plan, root):
    """Ids whose planned file is not really under root, because of a symbolic link on the way."""
    return [event_id for event_id, file in plan if (root / file).resolve() != root / file]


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
    """(whether the CDN has sha, the last fetched hash), retrying for cache lag and for requests that fail.

    Raises the last request's error when that one failed too.
    """
    for attempt in range(attempts):
        if attempt:
            sleep(wait)
        error = None
        try:
            got = fetch(event_id, sha)
        except Exception as failure:
            error = failure
            continue
        if got == sha:
            return True, got
    if error:
        raise error
    return False, got


@dataclass
class Change:
    """An image to send: its file with the recorded sha256, and the sha256s that production may have instead of it."""
    id: int
    file: Path
    sha256: str
    before: set
    sent: bool = False  # whether the request was made


def never_sent(error):
    """Whether the request certainly reached no server: nothing listens there, or the name is unknown."""
    return isinstance(error, urllib.error.URLError) and isinstance(error.reason, (ConnectionRefusedError, socket.gaierror))


def replace_image(admin, change, check_cdn=True):
    """Send the image if its file is still the recorded one, and return the result to log."""
    try:
        data = change.file.read_bytes()
        if hashlib.sha256(data).hexdigest() != change.sha256:
            raise ValueError(f"{change.file} differs from its recorded sha256")
    except (OSError, ValueError) as error:
        return f"failed: not sent: {error_text(error)}"
    reasons = []
    change.sent = True
    try:
        put_image(admin, change.id, data)
    except Exception as error:
        reasons.append(error_text(error))
        if never_sent(error):
            return f"failed: not sent: {reasons[0]}"
    if not check_cdn:
        return f"failed: sent, CDN unknown: {reasons[0]}" if reasons else "ok: CDN not checked"
    # The request may have been carried out without an answer, so the CDN decides what is known.
    state = "unknown"
    try:
        ok, got = verify_cdn(change.id, change.sha256)
    except Exception as error:
        reasons.append(f"CDN {error_text(error)}")
    else:
        if ok and not reasons:
            return "ok"
        state = "has new image" if ok else "has old image" if got in change.before else "unknown"
        reasons += [] if ok else [f"CDN sha256 {got}"]
    return f"failed: sent, CDN {state}: {'; '.join(reasons)}"


def check_log(log):
    """Raise OSError unless the log can be opened and synced."""
    descriptor = os.open(log, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o644)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def record(log, entry):
    """Append one line to the log file and sync it; an OSError names the change and what became of it.

    ASCII JSON, so no error text can break the line or its encoding. A cut line of an earlier run is ended first.
    """
    data = json.dumps(entry).encode("ascii") + b"\n"
    try:
        descriptor = os.open(log, os.O_RDWR | os.O_APPEND | os.O_CREAT, 0o644)
        try:
            size = os.lseek(descriptor, 0, os.SEEK_END)
            if size and os.pread(descriptor, 1, size - 1) != b"\n":
                data = b"\n" + data
            while data:
                data = data[os.write(descriptor, data):]
            os.fsync(descriptor)
        finally:
            os.close(descriptor)
    except OSError as error:
        state = "not sent" if entry["result"] == "started" else entry["result"]
        raise OSError(f"{entry['id']}: {state}; stopped, because this is not in the log: {error}") from error


def replace_images(action, admin, changes, source, check_cdn=True):
    """Send, verify and log each change in turn; returns the ids that failed.

    A change that cannot be logged stops the run, before the image is sent or right after it. So does an interrupt.
    """
    log, counts, failed = upload_folder() / "log.jsonl", Counter(), []
    check_log(log)

    def write(change, result):
        record(log, {"action": action, "id": change.id, "sha256": change.sha256, **source,
                     "at": now().isoformat(timespec="seconds"), "result": result})

    for change in changes:
        interrupt = None
        if change.sha256 in change.before:
            result = "skipped: already in production"
        else:
            write(change, "started")
            try:
                result = replace_image(admin, change, check_cdn)
            except KeyboardInterrupt as error:
                interrupt = error
                result = f"failed: {'sent, CDN unknown' if change.sent else 'not sent'}: interrupted"
        write(change, result)
        counts[result.partition(":")[0]] += 1
        if result.startswith("failed"):
            failed.append(change.id)
        print(f"{change.id}\t{result}", file=sys.stderr if result.startswith("failed") else sys.stdout, flush=True)
        if interrupt:
            raise interrupt
    print(f"{action}: ok {counts['ok']}, skipped {counts['skipped']}, failed {counts['failed']}", flush=True)
    if failed:
        print(f"failed ids: {id_list(failed)}", file=sys.stderr)
    return failed


@dataclass
class Out:
    """One image that went out or may have: an upload, a skipped upload (production held it) or a confirmed rollback."""
    action: str
    sha256: str
    sent: bool = True  # whether upload sent or may have sent it
    open: bool = False  # a started line without its result yet


@dataclass
class History:
    """What the log says of the images of one event.

    last is the (action, sha256) that went out last: an upload that was or may have been sent, an upload that found the
    image in production already, or a confirmed rollback. A "not sent" result takes back the open start of its own
    image only, so lines of two runs that cross keep each other's starts.
    """
    out: list = field(default_factory=list)  # Out in log order

    @property
    def last(self):
        return (self.out[-1].action, self.out[-1].sha256) if self.out else ("", "")

    @property
    def sent(self):
        """The sha256s upload sent or may have sent."""
        return {entry.sha256 for entry in self.out if entry.action == "upload" and entry.sent}

    def take_start(self, sha):
        """Remove the last open start of sha; whether there was one."""
        for index in range(len(self.out) - 1, -1, -1):
            if self.out[index].open and self.out[index].sha256 == sha:
                del self.out[index]
                return True
        return False

    def add_upload(self, sha, result):
        if result.startswith("failed: not sent"):
            self.take_start(sha)
        elif result.startswith("skipped"):  # it was in the production copy: production holds it
            self.out.append(Out("upload", sha, sent=False))
        elif result == "started":  # without a result the image may have gone out
            self.out.append(Out("upload", sha, open=True))
        else:
            self.take_start(sha)
            self.out.append(Out("upload", sha))

    def add_rollback(self, sha):
        self.out.append(Out("rollback", sha, sent=False))

    def refusal(self, sha):
        """Why the image must not be put back, or None.

        The image comes from a production copy, so production held it when it was copied, however its upload ended.
        """
        if sha == self.last[1]:  # nothing would change, and the rollback would call it ok
            return "사본이 새 그림과 같음" if self.last[0] == "upload" else "이미 그 그림"
        return None


def read_history(log):
    """id -> History of the event."""
    events = defaultdict(History)
    lines = log.read_text(encoding="utf-8").split("\n") if log.is_file() else []
    for number, line in enumerate(lines, 1):
        if not line:
            continue
        try:
            entry = json.loads(line)
            action, event_id, sha, result = (entry[key] for key in ("action", "id", "sha256", "result"))
        except (ValueError, KeyError, TypeError):
            print(f"{log} line {number} is cut off and was skipped", file=sys.stderr)  # its started line is whole
            continue
        if action == "upload":
            events[event_id].add_upload(sha, result)
        elif result == "ok":
            events[event_id].add_rollback(sha)
    return events


def check_production(images):
    """ValueError unless the copied images come from the production CDN: the default admin profile is a local one."""
    urls = [image["imageUrl"] for image in images if image and "imageUrl" in image]
    other = [url for url in urls if not url.startswith(PRODUCTION)]
    if other:
        raise ValueError(f"Not a copy of production, nothing was sent: the image address is {other[0]}")
    if not urls:
        raise ValueError("Not a copy of production, nothing was sent: no event has an image address")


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
        raise ValueError(f"Copy of production failed, nothing was uploaded: {error_text(error)}") from error
    check_production(copy["images"].values())
    if copy["failed"]:
        raise ValueError(f"Copy of production failed, nothing was uploaded; images not saved: {id_list(copy['failed'])}")
    return folder, copy


def upload(args):
    """Upload the approved maps of a run; whether all of them are in production."""
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    plan = plan_uploads(manifest, read_ids(args.approved), committed_state())
    root = args.manifest.resolve().parent
    if linked := linked_files(plan, root):
        raise ValueError(f"files behind a symbolic link for ids: {id_list(linked)}")
    if missing := missing_files(plan, root):
        raise ValueError(f"missing or unreadable files for ids: {id_list(missing)}")
    if changed := changed_files(plan, manifest, root):
        raise ValueError(f"files differ from the manifest sha256 for ids: {id_list(changed)}")
    if args.dry_run:
        for event_id, file in plan:
            print(f"{event_id}\t{root / file}")
        print(f"dry run: {len(plan)} maps, nothing sent; not checked whether the events are registered")
        return True
    admin = args.admin.rstrip("/")
    folder, copy = copy_production(admin)
    print(f"production copy: {folder}", flush=True)
    unregistered = sorted({event_id for event_id, _ in plan} - {item["id"] for item in copy["items"]})
    if unregistered:
        raise ValueError(f"등록되지 않은 이벤트, nothing was uploaded: {id_list(unregistered)}")
    if changed := run_problems(manifest, committed_state()):
        raise ValueError("The skill was committed while production was copied; nothing was uploaded:\n" + "\n".join(changed))
    source = {"run": str(root), "gameVersion": manifest["provenance"]["gameVersion"],
              "approvalsCommit": approvals_commit(APPROVALS), "snapshot": str(folder)}
    items = {item["id"]: item for item in manifest["items"]}
    changes = []
    for event_id, file in plan:
        live = copy["images"].get(event_id)
        changes.append(Change(event_id, root / file, items[event_id]["sha256"], {live["sha256"]} if live else set()))
    return not replace_images("upload", admin, changes, source, check_cdn=not args.no_cdn_check)


def copy_file_refusal(folder, event_id, sha):
    """Why the copy's image file cannot be put back (a dry run says what the real run would refuse), or None."""
    try:
        data = (folder / "event" / "map" / f"{event_id}.webp").read_bytes()
    except OSError:
        return "사본 파일 없음"
    return None if hashlib.sha256(data).hexdigest() == sha else "사본 파일이 기록과 다름"


def rollback(args):
    """Put back the images a production copy saved for the ids; whether all of them are back."""
    ids, folder = read_ids(args.ids), args.snapshot.resolve()
    if not ids:
        raise ValueError("No ids to put back.")
    if duplicates := sorted(event_id for event_id, count in Counter(ids).items() if count > 1):
        raise ValueError(f"Duplicate ids: {id_list(duplicates)}")
    images = json.loads((folder / "registered.json").read_text(encoding="utf-8"))
    check_production(images.values())
    events = read_history(assets_root() / "map-upload" / "log.jsonl")  # a dry run makes no folder either
    changes, unavailable = [], []
    for event_id in sorted(ids):
        saved = images.get(str(event_id))
        if saved and "sha256" not in saved:
            unavailable.append(f"{event_id}\tthe copy could not save the image: {saved.get('error')}")
        elif not saved:
            absent = "" if str(event_id) in images else " (the event is not in the copy)"
            unavailable.append(f"{event_id}\t이전 이미지 없음{absent}")
        elif refusal := events[event_id].refusal(saved["sha256"]) or copy_file_refusal(folder, event_id, saved["sha256"]):
            unavailable.append(f"{event_id}\t{refusal}")
        else:
            file, history = folder / "event" / "map" / f"{event_id}.webp", events[event_id]
            # never the image itself: production has another one last, so it is sent even if it was sent before
            before = (history.sent | {history.last[1]}) - {saved["sha256"]}
            changes.append(Change(event_id, file, saved["sha256"], before))
    for line in unavailable:
        print(line, file=sys.stderr)
    if args.dry_run:
        for change in changes:
            print(f"{change.id}\t{change.sha256}")
        print(f"dry run: {len(changes)} to put back, {len(unavailable)} refused, nothing sent")
        return not unavailable
    # What was drawn is not known here: the copy holds production as it was.
    source = {"run": None, "gameVersion": None, "approvalsCommit": None, "snapshot": str(folder)}
    failed = replace_images("rollback", args.admin.rstrip("/"), changes, source)
    return not failed and not unavailable


@contextlib.contextmanager
def stop_signals():
    """SIGTERM and SIGHUP stop the run as Ctrl-C does, so the change that is going on still gets its result logged.

    A signal the caller ignores (nohup) stays ignored.
    """
    def interrupt(number, frame):
        raise KeyboardInterrupt
    before = {number: signal.getsignal(number) for number in (signal.SIGTERM, signal.SIGHUP)}
    for number, handler in before.items():
        if handler is not signal.SIG_IGN:
            signal.signal(number, interrupt)
    try:
        yield
    finally:
        for number, handler in before.items():
            signal.signal(number, handler)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    command = commands.add_parser("upload", help="Copy production, then upload the approved maps of a run")
    command.add_argument("--manifest", required=True, type=Path, help="manifest.json of the run")
    command.add_argument("--approved", required=True, type=Path, help="one event id per line")
    command.add_argument("--dry-run", action="store_true", help="check everything local and print the plan")
    command.add_argument("--no-cdn-check", action="store_true",
                         help="take the admin's answer as the result and do not fetch the image from the CDN, which may "
                              "serve a cached old image for a while")
    command.set_defaults(command=upload)
    command = commands.add_parser("rollback", help="Put back the images an upload's production copy saved")
    command.add_argument("--snapshot", required=True, type=Path,
                         help="folder of the copy to go back to: the snapshot of the first upload line in log.jsonl of "
                              "the image to undo")
    command.add_argument("--ids", required=True, type=Path, help="one event id per line: only the ids to put back")
    command.add_argument("--dry-run", action="store_true",
                         help="check the ids against the copy and the log and print what would be put back")
    command.set_defaults(command=rollback)
    for command in commands.choices.values():
        command.add_argument("--admin", default="http://localhost:8080")
    args = parser.parse_args(argv)
    try:
        with stop_signals():
            done = args.command(args)
    except KeyboardInterrupt:
        print("Interrupted; the log says what was sent", file=sys.stderr)
        sys.exit(2)
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        sys.exit(2)
    if not done:
        sys.exit(2)


if __name__ == "__main__":
    main()
