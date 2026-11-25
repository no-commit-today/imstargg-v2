"""Build an immutable run folder: every registered map's WebP, its scene, the causes that hit it and the manifest."""
import argparse
import filecmp
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path
from typing import NamedTuple

from approvals import hit_key, load_approvals, map_status
from decode_level import decode, load_expected
from environment import cache_dir, check_environment
from get_data import FILES
from layout import GameData
from rules import REFERENCES, blocks, load_rules
from scene import add_hit, build_scene, event_from_data, library_index

SCRIPTS = Path(__file__).resolve().parent
RULES, APPROVALS = REFERENCES / "rules.json", REFERENCES / "approvals.json"
OUTPUT_FORMAT = REFERENCES / "output-format.json"
STATUSES = ("ready", "review", "blocked", "waiting-data")
INPUT_ERRORS = (LookupError, ValueError, TypeError)  # what one map's broken rows raise; they stop only that map
OVERFLOW = re.compile(r"Item \d+ \(.*\) overflows the \d+x\d+ format margin on ")  # render.cjs's error
# Reply field -> the cause its items hit and the decision the renderer took.
RENDER_CAUSES = {"beyondRight": ("clip_right", {"clip": "none"}), "beyondBottom": ("clip_bottom", {"clip": "none"}),
                 "ctOverflow": ("ct_clamp", {"fragmentClamp": "none"}), "blend8": ("blend8", {"blend8": "additive"})}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, value):
    """Compact: the scenes of one run are thousands of files, and a manifest lists every cell of every cause."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def file_hash(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def checked_data(directory: Path) -> tuple[GameData, dict]:
    """The game tables of a get_data.py folder and its provenance; ValueError unless every file is the recorded one."""
    for name in ("provenance.json", *(name for name, _ in FILES)):
        if not (directory / name).is_file():
            raise ValueError(f"Game data file is missing: {directory / name}")
    provenance = read_json(directory / "provenance.json")
    entries = {entry["path"]: entry for entry in provenance["files"]}
    if not provenance.get("gameVersion"):
        raise ValueError(f"{directory / 'provenance.json'} has no gameVersion")
    for name, _ in FILES:
        if name not in entries:
            raise ValueError(f"{directory / 'provenance.json'} does not list {name}")
        if entries[name]["fingerprint"] == "none":
            raise ValueError(f"Input differs from the game's fingerprint: {name}")
        if file_hash(directory / name) != entries[name]["sha256"]:
            raise ValueError(f"Input checksum mismatch: {name}")
    return GameData(directory), provenance


def publish(stage, out):
    """Never overlay a current reference/production directory or leave stale WebPs."""
    try:
        stage.rename(out)  # POSIX atomically installs over a missing or empty directory.
        return
    except OSError:
        if not out.is_dir():
            raise
    def files(folder):
        return {f.relative_to(folder) for f in folder.rglob("*") if f.is_file()}
    if (not out.is_dir() or not (out / "manifest.json").is_file() or files(stage) != files(out)
            or any(not filecmp.cmp(stage / path, out / path, shallow=False) for path in files(stage))):
        raise FileExistsError(f"Output already exists with different content. Choose a new --out directory: {out}")


def load_by_id(path):
    result = {}
    for row in read_json(path):
        event_id = row["id"]
        if type(event_id) is not int or event_id <= 0 or event_id in result or type(row["modeId"]) is not int:
            raise ValueError(f"Invalid or duplicate event ID/mode: {event_id}")
        result[event_id] = row
    return result


class Previous:
    """The run to compare with, or no run (path None)."""

    def __init__(self, path: Path | None):
        manifest = read_json(path) if path else {"causes": {}, "items": []}
        if "causes" not in manifest:
            raise ValueError(f"{path} is not the manifest of a run made from scenes")
        self.root = path.resolve().parent if path else None
        self.items = {item["id"]: item for item in manifest["items"]}

    def item(self, event_id):
        return self.items.get(event_id)

    def scene(self, event_id):
        item = self.item(event_id)
        return read_json(self.root / item["scene"]) if item and item.get("scene") else None

    def drawn(self, event_id):
        """The path of the image the run drew, or None."""
        item = self.item(event_id)
        return self.root / item["file"] if item and item.get("file") else None

    def image(self, event_id):
        """The path of the image the run left for the id, drawn or itself kept, or None."""
        item = self.item(event_id)
        return self.drawn(event_id) or (self.root / item["kept"] if item and item.get("kept") else None)


def run_renderer(jobs: list[dict], work: Path, *, library: Path, atlas: Path, atlas_sha256: str,
                 format_path: Path) -> dict[str, dict]:
    """Output path -> the renderer's reply. RuntimeError unless every job has exactly one reply."""
    if not jobs:
        return {}
    path = work / "jobs.json"
    write_json(path, jobs)
    result = subprocess.run(["node", str(SCRIPTS / "render.cjs"), "--library", str(library), "--atlas", str(atlas),
                             "--atlas-sha256", atlas_sha256, "--format", str(format_path), str(path)],
                            capture_output=True, text=True, check=False)

    def fail(reason):
        return RuntimeError(f"Renderer failed (exit {result.returncode}): {reason}\n{result.stderr.strip()}".strip())

    if result.returncode not in (0, 1):  # 1 also means that a job failed; its reply says so
        raise fail("unexpected exit code")
    outputs, replies = {job["output"] for job in jobs}, {}
    for line in result.stdout.splitlines():
        try:
            reply = json.loads(line)
            output = reply["output"]
        except (ValueError, KeyError, TypeError) as error:
            raise fail(f"unreadable reply {line!r}") from error
        if output not in outputs or output in replies:
            raise fail(f"unexpected reply for {output}")
        replies[output] = reply
    if len(replies) != len(outputs):
        raise fail(f"{len(replies)} replies for {len(outputs)} jobs")
    return replies


def render_failure(error: str) -> dict:
    """The blocked entry of a renderer error."""
    return {"kind": "overflow-beyond-format" if OVERFLOW.match(error) else "render-error", "reason": error}


def render_hits(scene: dict, reply: dict) -> list[dict]:
    """The causes only the renderer can see, as hits on the cells of their items (the scene keeps its own hits).

    An item with a text field is nothing an approval can release, so it blocks the scene instead.
    """
    items = scene["items"]

    def cells(indices):
        return sorted({(items[i]["x"], items[i]["y"]) for i in indices}, key=lambda cell: cell[::-1])

    found = {"hits": []}
    for field, (cause, decision) in RENDER_CAUSES.items():
        group = (scene["prefix"] or "default") if cause == "blend8" else "*"
        for cell in cells(reply[field]):
            add_hit(found, cause, group, decision, cell)
    if reply["textFields"]:
        names = sorted({items[i]["name"] for i in reply["textFields"]})
        scene["blocked"].append({"kind": "text-field", "reason": f"Text fields are not drawn: {', '.join(names)}",
                                 "cells": [list(cell) for cell in cells(reply["textFields"])]})
    return found["hits"]


def live_checks(scenes: dict, replies: dict, blocked: dict, rules: dict, index: dict,
                kept: set[int] = frozenset()) -> dict:
    """{"passed", "failures"} of the run against the real data.

    scenes, replies and blocked are by event id. A map that missing art blocked has no scene, so blocked is read too.
    kept holds the ids that keep their previous image: their missing art is only listed, in the manifest items.
    """
    failures = []
    for event_id, scene in scenes.items():
        missing = sorted(set(scene["names"]) - index["names"])
        if missing:
            failures.append(f"{event_id}: names not in the library: {', '.join(missing)}")
    for event_id, entries in blocked.items():
        for entry in entries:
            if entry["kind"] == "missing-art" and event_id not in kept:
                where = entry.get("column") or f"code {entry['code']!r}"
                failures.append(f"{event_id}: missing-art, {where}, {entry['name']!r}: {entry['reason']}")
    for cause, rule in rules.items():
        missing = sorted(set(rule["names"]) - index["names"])
        if missing:
            failures.append(f"rules.json {cause}: names not in the library: {', '.join(missing)}")
    for event_id, reply in replies.items():
        if "error" in reply and render_failure(reply["error"])["kind"] == "overflow-beyond-format":
            failures.append(f"{event_id}: {reply['error']}")
    return {"passed": not failures, "failures": failures}


def cell_names(scene):
    names = defaultdict(list)
    for item in scene["items"]:
        names[item["x"], item["y"]].append(item["name"])
    return names


def compare_previous(scene: dict, previous_scene: dict | None, reply: dict, previous_item: dict | None,
                     threshold: float) -> dict | None:
    """How a drawn map differs from the previous run; None for an id the previous run did not have.

    scene["hits"] must hold the render hits too. previous_scene is None when the previous run drew no image: the map
    is then changed, because its names are all new.
    """
    if previous_item is None:
        return None
    names = previous_scene is None or cell_names(scene) != cell_names(previous_scene)
    theme = scene["theme"] != previous_item["theme"]
    hits = set(map(hit_key, scene["hits"])) != set(map(hit_key, previous_item["hits"]))
    diff = reply["maxCellDiff"]
    return {"names": names, "theme": theme, "hits": hits, "maxCellDiff": diff,
            "changed": names or theme or hits or (diff is not None and diff > threshold)}


def scene_alternative(rule):
    return (rule["alternative"] or {}).get("scene")


class Run(NamedTuple):
    """What every map of one run needs."""
    data: GameData
    index: dict
    rules: dict
    approved: set
    previous: Previous
    threshold: float | None
    stage: Path
    work: Path


def write_scenes(run, event, scene):
    """scenes/{id}.json and one alternatives/{cause}/{id}.json per hit cause with a scene alternative.

    An alternative changes what is drawn, not what is decided, so it carries the candidate's hits. Built on the
    previous scene it would report the art it falls back to as fallback_regressed.
    """
    name = f"{event['id']}.json"
    write_json(run.stage / "scenes" / name, scene)
    for cause in sorted({hit["cause"] for hit in scene["hits"]}):
        alternative = scene_alternative(run.rules[cause])
        if alternative:
            other = build_scene(event, run.data, run.index, alternative=alternative)
            write_json(run.stage / "alternatives" / cause / name, other | {"hits": scene["hits"]})


def write_active_scenes(run):
    """active-scenes/{id}.json of every active event row, registered or not; {"count", "failures"}."""
    count, failures = 0, []
    for event_id in run.data.locations:
        if run.data.disabled(event_id):
            continue
        try:
            scene = build_scene(event_from_data(run.data, event_id), run.data, run.index,
                                previous=run.previous.scene(event_id))
        except INPUT_ERRORS as error:
            failures.append({"id": event_id, "reason": error_text(error)})
            continue
        write_json(run.stage / f"active-scenes/{event_id}.json", scene)
        count += 1
    return {"count": count, "failures": failures}


def error_text(error):
    return f"Missing from the game data: {error.args[0]}" if isinstance(error, KeyError) else str(error)


def vanished(data, event_id):
    """Whether the map or a theme of the event row is gone from the tables."""
    row = data.locations[event_id]
    themes = [row["LocationTheme"], *(row.get(f"TileTheme{k}") for k in range(1, 5))]
    return row["Map"] not in data.maps or any(theme and theme not in data.themes for theme in themes)


def keep_image(run, item):
    """Copy the previous run's image of a map that can no longer be drawn; a lost image is reported in the item."""
    source = run.previous.image(item["id"])
    if source is None:
        return
    if not source.is_file():
        item["blocked"].append({"kind": "kept-image-missing", "reason": f"Previous image is missing: {source}"})
        return
    item["kept"] = f"kept/event/map/{item['id']}.webp"
    target = run.stage / item["kept"]
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def new_item(event):
    """A manifest item before its map is drawn; waiting-data and blocked items keep the nulls."""
    return {"id": event["id"], "name": event.get("mapName"), "modeId": event["modeId"], "mode": None, "map": None,
            "theme": None, "prefix": None, "w": None, "h": None, "disabled": None, "status": None, "file": None,
            "scene": None, "sha256": None, "bytes": None, "width": None, "height": None, "field": None, "hits": [],
            "blockingHits": [], "blocked": [], "change": None, "kept": None}


def describe(item, scene):
    item.update(mode=scene["mode"], map=scene["map"], theme=scene["theme"], prefix=scene["prefix"], w=scene["w"],
                h=scene["h"], hits=scene["hits"], blocked=scene["blocked"])


def prepare(run, event):
    """(item, scene, job) of a registered event; scene and job are None when there is nothing to draw."""
    event_id, item = event["id"], new_item(event)
    if event_id not in run.data.locations:
        item["status"] = "waiting-data"
        keep_image(run, item)
        return item, None, None
    row = run.data.locations[event_id]
    item.update(mode=row["GameModeVariation"], map=row["Map"], theme=row["LocationTheme"],
                disabled=run.data.disabled(event_id))
    previous_scene = run.previous.scene(event_id)  # a broken previous run is not this map's input error
    try:
        scene = build_scene(event, run.data, run.index, previous=previous_scene)
    except INPUT_ERRORS as error:
        item["blocked"].append({"kind": "input-error", "reason": error_text(error)})
        if item["disabled"] and vanished(run.data, event_id):
            keep_image(run, item)
        return item, None, None
    describe(item, scene)
    if scene["blocked"]:
        if item["disabled"] and all(entry["kind"] == "missing-art" for entry in scene["blocked"]):
            keep_image(run, item)
        return item, None, None
    write_scenes(run, event, scene)
    item["scene"] = f"scenes/{event_id}.json"
    job = {"scene": str(run.stage / item["scene"]), "output": str(run.work / f"{event_id}.webp")}
    if run.previous.drawn(event_id):
        job["previous"] = str(run.previous.drawn(event_id))
    return item, scene, job


def settle(run, item, job, reply):
    """Add what the renderer found, give the item its status and move a drawn image into place."""
    if reply is not None:
        scene = read_json(run.stage / item["scene"])
        if "error" in reply:
            scene["blocked"].append(render_failure(reply["error"]))
        else:
            scene["hits"] += render_hits(scene, reply)
        describe(item, scene)
    item["status"], item["blockingHits"] = map_status(item["blocked"], item["hits"], run.rules, run.approved)
    if item["status"] == "blocked":
        return
    event_id, previous = item["id"], run.previous
    item["file"] = ("review/" if item["status"] == "review" else "") + f"event/map/{event_id}.webp"
    output = run.stage / item["file"]
    output.parent.mkdir(parents=True, exist_ok=True)
    Path(job["output"]).rename(output)
    before = previous.scene(event_id) if previous.drawn(event_id) else None
    item.update(sha256=file_hash(output), bytes=output.stat().st_size, width=reply["width"], height=reply["height"],
                field=reply["field"],
                change=compare_previous(scene, before, reply, previous.item(event_id), run.threshold))


def summarize_causes(items, rules, approved):
    """Hit key -> what the key decides and the drawn maps it hits."""
    causes = {}
    for item in items:
        if item["file"] is None:
            continue
        for hit in item["hits"]:
            cause, key = hit["cause"], hit_key(hit)
            entry = causes.setdefault(key, {
                "cause": cause, "group": hit["group"], "fingerprint": hit["fingerprint"], "decision": hit["decision"],
                "maps": [], "cells": 0, "approved": key in approved, "blocks": blocks(rules[cause]),
                "alternatives": {}})
            entry["maps"].append(item["id"])
            entry["cells"] += len(hit["cells"])
            if scene_alternative(rules[cause]):
                entry["alternatives"][str(item["id"])] = f"alternatives/{cause}/{item['id']}.json"
    return dict(sorted(causes.items()))


def check_arguments(args, ids, inventory):
    if not ids or set(ids) - set(inventory):
        raise ValueError("Select one or more IDs present in the inventory")
    threshold = args.diff_threshold
    if (args.previous is None) != (threshold is None):
        raise ValueError("--previous and --diff-threshold go together")
    if threshold is not None and not (math.isfinite(threshold) and threshold >= 0):
        raise ValueError(f"--diff-threshold must be a number from 0 up, not {threshold}")


def build(args, stage: Path, work: Path) -> dict:
    """Fill stage with the run and return the manifest's summary."""
    inventory = load_by_id(args.inventory)
    ids = sorted(set(args.id or inventory))
    check_arguments(args, ids, inventory)
    environment = check_environment()
    data, provenance = checked_data(args.data)
    decoded = decode(args.data / "level.sc", cache_dir() / "level", load_expected())
    rules, (approved, approvals_sha256) = load_rules(RULES), load_approvals(APPROVALS)
    index = library_index(read_json(decoded["library"]))
    run = Run(data, index, rules, approved, Previous(args.previous), args.diff_threshold, stage, work)

    items, names, jobs = [], {}, {}
    for event_id in ids:
        item, scene, job = prepare(run, inventory[event_id])
        items.append(item)
        if job:
            names[event_id], jobs[event_id] = {"names": scene["names"]}, job
    active = None if args.id else write_active_scenes(run)

    atlas_sha256 = decoded["report"]["atlas"]["rgbaSha256"]
    rendered = run_renderer(list(jobs.values()), work, library=decoded["library"], atlas=decoded["atlas"],
                            atlas_sha256=atlas_sha256, format_path=OUTPUT_FORMAT)
    replies = {event_id: rendered[job["output"]] for event_id, job in jobs.items()}
    for item in items:
        if item["status"] != "waiting-data":
            settle(run, item, jobs.get(item["id"]), replies.get(item["id"]))

    counts = Counter(item["status"] for item in items)
    kept = {item["id"] for item in items if item["kept"] is not None}
    summary = {**{status: counts[status] for status in STATUSES}, "kept": len(kept)}
    blocked = {item["id"]: item["blocked"] for item in items if item["blocked"]}
    write_json(stage / "manifest.json", {
        "summary": summary, "provenance": provenance, "environment": environment,
        "library": {"sha256": decoded["sha256"], "atlasRgbaSha256": atlas_sha256},
        "outputFormat": {"version": read_json(OUTPUT_FORMAT)["version"], "sha256": file_hash(OUTPUT_FORMAT)},
        "rules": {"sha256": file_hash(RULES)}, "approvals": {"sha256": approvals_sha256},
        "previous": args.previous and {"manifest": str(args.previous.resolve()), "diffThreshold": args.diff_threshold},
        "checks": {"liveData": live_checks(names, replies, blocked, rules, index, kept),
                   "screenRegression": {"passed": None, "skipped": True, "reason": "not run"}},
        "causes": summarize_causes(items, rules, approved), "activeScenes": active, "items": items})
    return summary


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", type=Path, required=True)
    parser.add_argument("--data", type=Path, required=True, help="Folder written by get_data.py")
    parser.add_argument("--id", type=int, action="append", help="Make only this registered event (repeatable)")
    parser.add_argument("--previous", type=Path, help="manifest.json of the run to compare with")
    parser.add_argument("--diff-threshold", type=float,
                        help="Largest cell difference (0-255) that still counts as the same image; needed by --previous")
    parser.add_argument("--skip-regression", action="store_true")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    out = args.out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".map-render-", dir=out.parent) as tmp:
        work = Path(tmp)
        stage = work / "result"
        stage.mkdir()
        summary = build(args, stage, work)
        live = read_json(stage / "manifest.json")["checks"]["liveData"]
        publish(stage, out)
    print(json.dumps({"out": str(out), **summary, "liveData": live["passed"]}))
    for failure in live["failures"]:
        print(failure, file=sys.stderr)
    return 0 if live["passed"] else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
