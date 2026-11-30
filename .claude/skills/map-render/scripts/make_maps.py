"""Build an immutable run folder: every registered map's WebP, its scene, the causes that hit it and the manifest.

The run also draws the maps of the committed game screens and compares them with the screens (references/screens.json).
"""
import argparse
import filecmp
import hashlib
import json
import math
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

from approvals import hit_key, load_approvals, map_status
from decode_level import decode, load_expected
from environment import assets_root, cache_dir, check_environment, data_dir
from get_data import FILES
from layout import GameData
from rules import REFERENCES, blocks, load_rules
from scene import add_hit, build_scene, event_from_data, library_index

SCRIPTS = Path(__file__).resolve().parent
SKILL = SCRIPTS.parent
RULES, APPROVALS = REFERENCES / "rules.json", REFERENCES / "approvals.json"
OUTPUT_FORMAT, SCREENS = REFERENCES / "output-format.json", REFERENCES / "screens.json"
STATUSES = ("ready", "review", "blocked", "waiting-data")
SCREEN_FIELDS = frozenset({"screen", "file", "sha256", "data", "event", "calib", "baseline"})
INPUT_ERRORS = (LookupError, ValueError, TypeError)  # what one map's broken rows raise; they stop only that map
OVERFLOW = "overflow-beyond-format"  # the kind render.cjs gives an error of art past the format's margin
INVENTORY_KEYS = ("id", "modeId", "mapName")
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


def code_state(folder: Path = SKILL) -> dict:
    """{"tree", "dirty"} of the skill folder: its git tree at HEAD and whether the folder differs from it.

    A folder git cannot read is recorded as {"tree": None, "dirty": True}, which no upload accepts.
    """
    def git(*args):
        return subprocess.run(["git", "-C", str(folder), *args], capture_output=True, text=True, check=True).stdout
    try:
        tree, status = git("rev-parse", "HEAD:./").strip(), git("status", "--porcelain", "--", ".")
    except (OSError, subprocess.CalledProcessError):
        return {"tree": None, "dirty": True}
    return {"tree": tree, "dirty": bool(status.strip())}


def load_by_id(path):
    """Event id -> row of an inventory: a list of {id, modeId, mapName}; ValueError naming the file otherwise."""
    rows = read_json(path)
    shape = f"{path} is not an inventory (a list of {{id, modeId, mapName}})"
    if not isinstance(rows, list):
        raise ValueError(f"{shape}: it holds a {type(rows).__name__}")
    result = {}
    for number, row in enumerate(rows):
        if not isinstance(row, dict) or set(INVENTORY_KEYS) - row.keys():
            raise ValueError(f"{shape}: row {number} is {json.dumps(row)[:80]}")
        event_id = row["id"]
        if row["modeId"] is None and type(event_id) is int:
            raise ValueError(f"{path}: modeId of {event_id} is null; its mode is not known")
        if type(event_id) is not int or event_id <= 0 or event_id in result or type(row["modeId"]) is not int:
            raise ValueError(f"{path}: Invalid or duplicate event ID/mode: {event_id}")
        result[event_id] = row
    return result


class Previous:
    """The run to compare with, or no run (path None)."""

    def __init__(self, path: Path | None):
        document = read_json(path) if path else {"items": []}
        items = document.get("items") if isinstance(document, dict) else None
        if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
            raise ValueError(f"{path} is not the manifest of a run: it has no list of items")
        if any("baseline" not in item for item in items):
            raise ValueError(f"{path} is not the manifest of a run with baselines")
        self.root = path.resolve().parent if path else None
        self.items = {item["id"]: item for item in items}

    def item(self, event_id):
        return self.items.get(event_id)

    def scene(self, event_id):
        item = self.item(event_id)
        return read_json(self.root / item["scene"]) if item and item.get("scene") else None

    def baseline(self, event_id):
        """The path of the scene the next run of the id is checked against, or None."""
        item = self.item(event_id)
        return self.root / item["baseline"] if item and item["baseline"] else None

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
                            capture_output=True, encoding="utf-8", check=False)

    def fail(reason):
        return RuntimeError(f"Renderer failed (exit {result.returncode}): {reason}\n{result.stderr.strip()}".strip())

    if result.returncode not in (0, 1):  # 1 also means that a job failed; its reply says so
        raise fail("unexpected exit code")
    outputs, replies = {job["output"] for job in jobs}, {}
    for line in filter(None, result.stdout.split("\n")):  # splitlines() would also split inside a reply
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


def render_failure(reply: dict) -> dict:
    """The blocked entry of a renderer reply with an error: the kind it carries, or render-error."""
    return {"kind": OVERFLOW if reply.get("kind") == OVERFLOW else "render-error", "reason": reply["error"]}


def render_hits(scene: dict, reply: dict) -> list[dict]:
    """The causes only the renderer can see, as hits on the cells of their items (the scene keeps its own hits).

    An item with a text field is nothing an approval can release, so it blocks the scene instead.
    """
    items = scene["items"]

    def cells(indices):
        return sorted({(items[i]["x"], items[i]["y"]) for i in indices}, key=lambda cell: cell[::-1])

    found = {"hits": []}
    for key, (cause, decision) in RENDER_CAUSES.items():
        group = (scene["prefix"] or "default") if cause == "blend8" else "*"
        for cell in cells(reply[key]):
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
                if entry.get("tileSet"):  # the whole set is gone: no code or name to give
                    failures.append(f"{event_id}: missing-art, tile set {entry['tileSet']!r}: {entry['reason']}")
                    continue
                where = entry.get("column") or f"code {entry['code']!r}"
                failures.append(f"{event_id}: missing-art, {where}, {entry['name']!r}: {entry['reason']}")
    for cause, rule in rules.items():
        missing = sorted(set(rule["names"]) - index["names"])
        if missing:
            failures.append(f"rules.json {cause}: names not in the library: {', '.join(missing)}")
    for event_id, reply in replies.items():
        if "error" in reply and render_failure(reply)["kind"] == OVERFLOW:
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


@dataclass
class Run:
    """What every map of one run needs, and what preparing the maps collects by event id."""
    data: GameData
    index: dict
    rules: dict
    approved: set
    previous: Previous
    rebase: set
    threshold: float | None
    stage: Path
    work: Path
    scenes: dict = field(default_factory=dict)  # the names each scene draws
    jobs: dict = field(default_factory=dict)  # the renderer's jobs
    refused: dict = field(default_factory=dict)  # (event id, cause) -> why its alternative scene is blocked

    def baseline(self, event_id):
        """The path of the last accepted scene of the id, or None; a rebased id is not checked against it."""
        return None if event_id in self.rebase else self.previous.baseline(event_id)

    def baseline_scene(self, event_id):
        path = self.baseline(event_id)
        return read_json(path) if path else None


def write_scenes(run, event, scene):
    """scenes/{id}.json and one alternatives/{cause}/{id}.json per hit cause with a scene alternative.

    An alternative changes what is drawn, not what is decided, so it carries the candidate's hits. Built on the
    baseline it would report the art it falls back to as fallback_regressed. A blocked alternative has no art to show.
    """
    name = f"{event['id']}.json"
    write_json(run.stage / "scenes" / name, scene)
    for cause in sorted({hit["cause"] for hit in scene["hits"]}):
        alternative = scene_alternative(run.rules[cause])
        if not alternative:
            continue
        other = build_scene(event, run.data, run.index, alternative=alternative)
        if other["blocked"]:
            run.refused[event["id"], cause] = [entry["reason"] for entry in other["blocked"]]
        else:
            write_json(run.stage / "alternatives" / cause / name, other | {"hits": scene["hits"]})


def write_active_scenes(run):
    """active-scenes/{id}.json of every active event row, registered or not; {"count", "failures"}."""
    count, failures = 0, []
    for event_id in run.data.locations:
        if run.data.disabled(event_id):
            continue
        baseline = run.baseline_scene(event_id)
        try:
            scene = build_scene(event_from_data(run.data, event_id), run.data, run.index, previous=baseline)
        except INPUT_ERRORS as error:
            failures.append({"id": event_id, "reason": error_text(error)})
            continue
        write_json(run.stage / f"active-scenes/{event_id}.json", scene)
        count += 1
    return {"count": count, "failures": failures}


def copy_file(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def error_text(error):
    return f"Missing from the game data: {error.args[0]}" if isinstance(error, KeyError) else str(error)


def vanished(data, event_id):
    """Whether the map, a theme or the zone grid of the event row is gone from the tables."""
    row = data.locations[event_id]
    zones = [theme for theme in (row.get(f"TileTheme{k}") for k in range(1, 5)) if theme]
    return (row["Map"] not in data.maps or bool(zones) and data.zone_grid(row["Map"]) is None
            or any(theme not in data.themes for theme in (row["LocationTheme"], *zones)))


def keep_image(run, item):
    """Copy the previous run's image of a map that can no longer be drawn; a lost image is reported in the item."""
    source = run.previous.image(item["id"])
    if source is None:
        return
    if not source.is_file():
        item["blocked"].append({"kind": "kept-image-missing", "reason": f"Previous image is missing: {source}"})
        return
    item["kept"] = f"kept/event/map/{item['id']}.webp"
    copy_file(source, run.stage / item["kept"])


def new_item(event):
    """A manifest item before its map is drawn; waiting-data and blocked items keep the nulls."""
    return {"id": event["id"], "name": event.get("mapName"), "modeId": event["modeId"], "mode": None, "map": None,
            "theme": None, "prefix": None, "w": None, "h": None, "disabled": None, "status": None, "file": None,
            "scene": None, "sha256": None, "bytes": None, "width": None, "height": None, "field": None, "hits": [],
            "blockingHits": [], "blocked": [], "change": None, "kept": None, "baseline": None, "rebased": False}


def describe(item, scene):
    item.update(mode=scene["mode"], map=scene["map"], theme=scene["theme"], prefix=scene["prefix"], w=scene["w"],
                h=scene["h"], hits=scene["hits"], blocked=scene["blocked"])


def prepare(run, event):
    """The item of a registered event. A scene that can be drawn is written and its job queued."""
    event_id, item = event["id"], new_item(event)
    item["rebased"] = event_id in run.rebase
    baseline = run.baseline_scene(event_id)  # a broken previous run is not this map's input error
    if event_id not in run.data.locations:
        item["status"] = "waiting-data"
        keep_image(run, item)
        return item
    row = run.data.locations[event_id]
    item.update(mode=row["GameModeVariation"], map=row["Map"], theme=row["LocationTheme"],
                disabled=run.data.disabled(event_id))
    try:
        scene = build_scene(event, run.data, run.index, previous=baseline)
    except INPUT_ERRORS as error:
        item["blocked"].append({"kind": "input-error", "reason": error_text(error)})
        if item["disabled"] and vanished(run.data, event_id):
            keep_image(run, item)
        return item
    describe(item, scene)
    if scene["blocked"]:
        if item["disabled"] and all(entry["kind"] == "missing-art" for entry in scene["blocked"]):
            keep_image(run, item)
        return item
    write_scenes(run, event, scene)
    item["scene"] = f"scenes/{event_id}.json"
    run.scenes[event_id] = {"names": scene["names"]}
    job = run.jobs[event_id] = {"scene": str(run.stage / item["scene"]), "output": str(run.work / f"{event_id}.webp")}
    if drawn := run.previous.drawn(event_id):
        if not drawn.is_file():  # the previous run is broken, not this map
            raise ValueError(f"The previous run's image of {event_id} is missing: {drawn}")
        job["previous"] = str(drawn)
    return item


def settle(run, item, reply):
    """Add what the renderer found, give the item its status and move a drawn image into place."""
    if reply is not None:
        scene = read_json(run.stage / item["scene"])
        if "error" in reply:
            scene["blocked"].append(render_failure(reply))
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
    Path(run.jobs[event_id]["output"]).rename(output)
    before = previous.scene(event_id) if previous.drawn(event_id) else None
    item.update(sha256=file_hash(output), bytes=output.stat().st_size, width=reply["width"], height=reply["height"],
                field=reply["field"],
                change=compare_previous(scene, before, reply, previous.item(event_id), run.threshold))


def set_baseline(run, item):
    """Choose the scene the next run checks the map against: the last one that was ready.

    A map that is not ready hands the previous baseline on, however it was stopped; without one it starts from its own
    scene. A rebased map accepts its own scene, so one that ends without a scene hands the previous baseline on too.
    """
    source = run.baseline(item["id"])
    if source is None and item["scene"] is None:
        source = run.previous.baseline(item["id"])
    if item["status"] == "ready" or source is None:
        item["baseline"] = item["scene"]
        return
    item["baseline"] = f"baseline/{item['id']}.json"
    copy_file(source, run.stage / item["baseline"])


def load_screens(path: Path) -> list[dict]:
    """The committed game screens; ValueError for a missing field, a repeated number or a game version with two commits."""
    screens, commits = read_json(path)["screens"], {}
    for entry in screens:
        missing = sorted(SCREEN_FIELDS - entry.keys())
        if missing:
            raise ValueError(f"{path}: Screen {entry.get('screen')} has no {', '.join(missing)}")
        data = entry["data"]
        if data is None:
            continue
        if not {"version", "commit"} <= data.keys():
            raise ValueError(f"{path}: Screen {entry['screen']} needs the version and commit of its data")
        if commits.setdefault(data["version"], data["commit"]) != data["commit"]:
            raise ValueError(f"{path}: the screens of {data['version']} name two commits")
    for number, count in Counter(entry["screen"] for entry in screens).items():
        if count > 1:
            raise ValueError(f"{path}: Screen {number} is listed twice")
    return screens


def screen_file_problem(entry):
    path = assets_root() / entry["file"]
    if not path.is_file():
        return f"Screen file is missing: {path}"
    return None if file_hash(path) == entry["sha256"] else f"Screen file differs from its recorded sha256: {path}"


def screen_inputs(version, commit):
    """(tables, decoded level.sc) of the data the screens of a game version are drawn from."""
    directory = data_dir(version, commit)
    try:
        data, provenance = checked_data(directory)
        found = provenance["gameVersion"], provenance.get("commit")
        if found != (version, commit):
            raise ValueError(f"holds {found[0]} of commit {found[1]}, not {version} of {commit}")
        return data, decode(directory / "level.sc", cache_dir() / "level", load_expected())
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError) as error:
        raise ValueError(f"{directory}: {error_text(error)}") from error


def write_screen_scenes(stage, screens):
    """screen-scenes/{version}/{event}.json of every screen, from the data of the screen's own game version.

    (what run_screens needs of each version, {screen number: why it has no scene}).
    """
    groups, runs, problems = defaultdict(list), [], {}
    for entry in screens:
        if entry["data"] is not None:
            groups[entry["data"]["version"], entry["data"]["commit"]].append(entry)
    for (version, commit), group in groups.items():
        folder = stage / "screen-scenes" / version
        try:
            data, decoded = screen_inputs(version, commit)
        except ValueError as error:
            problems.update({entry["screen"]: str(error) for entry in group})
            continue
        index = library_index(read_json(decoded["library"]))
        for entry in group:
            try:
                scene = build_scene(event_from_data(data, entry["event"]), data, index)
            except INPUT_ERRORS as error:
                problems[entry["screen"]] = error_text(error)
                continue
            write_json(folder / f"{entry['event']}.json", scene)
        runs.append((version, folder, [entry["screen"] for entry in group], decoded))
    return runs, problems


def run_screens(version: str, scenes: Path, numbers: list[int], *, library: Path, atlas: Path) -> dict[str, dict]:
    """Screen number -> what screens.cjs measured; RuntimeError unless it answered for exactly these screens."""
    result = subprocess.run(["node", str(SCRIPTS / "screens.cjs"), "regress", "--screens", str(SCREENS), "--scenes",
                             str(scenes), "--library", str(library), "--atlas", str(atlas), "--version", version,
                             "--assets", str(assets_root())], capture_output=True, encoding="utf-8", check=False)
    try:
        screens = json.loads(result.stdout)["screens"]
    except (ValueError, KeyError, TypeError):
        screens = None
    if result.returncode not in (0, 1) or screens is None or set(screens) != set(map(str, numbers)):
        raise RuntimeError(f"Screen regression of {version} failed (exit {result.returncode}): {result.stderr.strip()}")
    return screens


def held_reason(entry: dict, cells: dict) -> str:
    """Why a screen was not compared: no public data, or which of its two baselines it lacks."""
    if entry["data"] is None:
        return "its game version has no public data yet"
    missing = [name for name, gone in (("baseline", entry["baseline"] is None),
                                       ("cell baseline", str(entry["screen"]) not in cells)) if gone]
    return f"it has no {' and no '.join(missing)}" if missing else "it was not compared"


def cell_baselines(screens: Path) -> dict:
    """Screen number -> cell baseline of the cells file beside a screens file (as screens.cjs reads it)."""
    path = screens.with_name(f"{screens.stem}-cells.json")
    return read_json(path)["screens"] if path.is_file() else {}


def screen_regression(stage: Path, entries: list[dict], skip: bool) -> dict:
    """checks.screenRegression. The screens are drawn even when the comparison is skipped: the review page shows them.

    passed needs at least one screen that was compared with its baselines, and none that failed. A screen that cannot
    be compared because an input is missing or changed fails; one without data or without both baselines is held.
    """
    runs, problems = write_screen_scenes(stage, entries)
    if not skip:
        problems |= {entry["screen"]: problem for entry in entries if (problem := screen_file_problem(entry))}
    failed = {str(number): {"mapMean": None, "worst": None, "passed": False, "reasons": [reason], "cells": None}
              for number, reason in problems.items()}
    if skip:
        return {"passed": None, "skipped": True} | ({"screens": failed} if failed else {})
    found = {}
    for version, scenes, numbers, decoded in runs:
        found |= run_screens(version, scenes, numbers, library=decoded["library"], atlas=decoded["atlas"])
    found |= failed
    screens = {number: found[number] for entry in entries if (number := str(entry["screen"])) in found}
    results = {number: result["passed"] for number, result in screens.items()}
    cells = cell_baselines(SCREENS)
    held = [{"screen": entry["screen"], "reason": held_reason(entry, cells)}
            for entry in entries if results.get(str(entry["screen"])) is None]
    return {"passed": True in results.values() and False not in results.values(), "screens": screens, "held": held,
            "skipped": False}


def summarize_causes(run, items):
    """Hit key -> what the key decides and the drawn maps it hits."""
    causes = {}
    for item in items:
        if item["file"] is None:
            continue
        for hit in item["hits"]:
            cause, key = hit["cause"], hit_key(hit)
            entry = causes.setdefault(key, {
                "cause": cause, "group": hit["group"], "fingerprint": hit["fingerprint"], "decision": hit["decision"],
                "maps": [], "cells": 0, "approved": key in run.approved, "blocks": blocks(run.rules[cause]),
                "alternatives": {}, "alternativesBlocked": {}})
            entry["maps"].append(item["id"])
            entry["cells"] += len(hit["cells"])
            if (item["id"], cause) in run.refused:
                entry["alternativesBlocked"][str(item["id"])] = run.refused[item["id"], cause]
            elif scene_alternative(run.rules[cause]):
                entry["alternatives"][str(item["id"])] = f"alternatives/{cause}/{item['id']}.json"
    return dict(sorted(causes.items()))


def check_arguments(args, ids, inventory):
    if not ids or set(ids) - set(inventory):
        raise ValueError("Select one or more IDs present in the inventory")
    threshold = args.diff_threshold
    if (args.previous is None) != (threshold is None):
        raise ValueError("--previous and --diff-threshold go together")
    if threshold is not None and not (math.isfinite(threshold) and 0 <= threshold < 255):
        raise ValueError(f"--diff-threshold must be a number from 0 up to below 255 (a changed image size is 255), "
                         f"not {threshold}")
    if args.rebase and args.previous is None:
        raise ValueError("--rebase needs --previous")
    unknown = sorted(set(args.rebase or ()) - set(ids))
    if unknown:
        raise ValueError(f"--rebase IDs that are not in this run: {unknown}")


def frozen(path: Path, work: Path) -> tuple[Path, str]:
    """(a copy of the file in work, the sha256 of its bytes): what the run reads is what it records."""
    data = path.read_bytes()
    copy = work / path.name
    copy.write_bytes(data)
    return copy, hashlib.sha256(data).hexdigest()


def build(args, stage: Path, work: Path) -> dict:
    """Fill stage with the run and return the manifest's summary.

    The skill folder's state is read before anything else and again at the end: a change in between (a commit, an
    edit) marks the run dirty, so no upload takes it. The rules and the output format are read once, from copies.
    """
    code = code_state()
    rules_path, rules_sha256 = frozen(RULES, work)
    format_path, format_sha256 = frozen(OUTPUT_FORMAT, work)
    inventory = load_by_id(args.inventory)
    ids = sorted(set(args.id or inventory))
    check_arguments(args, ids, inventory)
    screens = load_screens(SCREENS)
    environment = check_environment()
    data, provenance = checked_data(args.data)
    decoded = decode(args.data / "level.sc", cache_dir() / "level", load_expected())
    rules, (approved, approvals_sha256) = load_rules(rules_path), load_approvals(APPROVALS)
    index = library_index(read_json(decoded["library"]))
    run = Run(data, index, rules, approved, Previous(args.previous), set(args.rebase or ()), args.diff_threshold,
              stage, work)

    items = [prepare(run, inventory[event_id]) for event_id in ids]
    active = None if args.id else write_active_scenes(run)

    atlas_sha256 = decoded["report"]["atlas"]["rgbaSha256"]
    rendered = run_renderer(list(run.jobs.values()), work, library=decoded["library"], atlas=decoded["atlas"],
                            atlas_sha256=atlas_sha256, format_path=format_path)
    replies = {event_id: rendered[job["output"]] for event_id, job in run.jobs.items()}
    for item in items:
        if item["status"] != "waiting-data":
            settle(run, item, replies.get(item["id"]))
        set_baseline(run, item)

    regression = screen_regression(stage, screens, args.skip_regression)

    counts = Counter(item["status"] for item in items)
    kept = {item["id"] for item in items if item["kept"] is not None}
    # A full run after a previous one: the ids it no longer lists lose their baseline and image in the next run.
    missing = sorted(set(run.previous.items) - set(inventory)) if args.previous and not args.id else None
    summary = {**{status: counts[status] for status in STATUSES}, "kept": len(kept), "missingFromInventory": missing}
    blocked = {item["id"]: item["blocked"] for item in items if item["blocked"]}
    write_json(stage / "manifest.json", {
        "summary": summary, "provenance": provenance, "environment": environment,
        "library": {"sha256": decoded["sha256"], "atlasRgbaSha256": atlas_sha256},
        "outputFormat": {"version": read_json(format_path)["version"], "sha256": format_sha256},
        "rules": {"sha256": rules_sha256}, "approvals": {"sha256": approvals_sha256},
        "code": {"tree": code["tree"], "dirty": code["dirty"] or code_state() != code},
        "previous": args.previous and {"manifest": str(args.previous.resolve()), "diffThreshold": args.diff_threshold},
        "checks": {"liveData": live_checks(run.scenes, replies, blocked, rules, index, kept),
                   "screenRegression": regression},
        "causes": summarize_causes(run, items), "activeScenes": active, "items": items})
    return summary


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", type=Path, required=True)
    parser.add_argument("--data", type=Path, required=True, help="Folder written by get_data.py")
    parser.add_argument("--id", type=int, action="append", help="Make only this registered event (repeatable)")
    parser.add_argument("--previous", type=Path, help="manifest.json of the run to compare with")
    parser.add_argument("--diff-threshold", type=float,
                        help="Largest cell difference (0 up to below 255) that still counts as the same image; "
                             "needed by --previous")
    parser.add_argument("--rebase", type=int, action="append", metavar="ID",
                        help="Accept this map as it is now: do not check it against the previous baseline (repeatable)")
    parser.add_argument("--skip-regression", action="store_true",
                        help="Draw the game screens' maps but do not compare them with the screens")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    out = args.out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".map-render-", dir=out.parent) as tmp:
        work = Path(tmp)
        stage = work / "result"
        stage.mkdir()
        summary = build(args, stage, work)
        manifest = read_json(stage / "manifest.json")
        publish(stage, out)
    live, regression = manifest["checks"]["liveData"], manifest["checks"]["screenRegression"]
    print(json.dumps({"out": str(out), **summary, "liveData": live["passed"],
                      "screenRegression": regression["passed"]}))
    for failure in live["failures"]:
        print(failure, file=sys.stderr)
    screens = regression.get("screens", {})
    for number, result in screens.items():
        for reason in result["reasons"]:
            print(f"Screen {number}: {reason}", file=sys.stderr)
    if regression.get("held"):
        print(f"Screens held back: {', '.join(str(entry['screen']) for entry in regression['held'])}", file=sys.stderr)
    if regression["passed"] is False and not any(result["passed"] is not None for result in screens.values()):
        print("No screen was compared with its baseline", file=sys.stderr)
    failed = len(manifest["activeScenes"]["failures"]) if manifest["activeScenes"] else 0
    if failed:
        print(f"Active events without a scene: {failed}", file=sys.stderr)
    if summary["missingFromInventory"]:
        print(f"Ids of the previous run that this inventory does not list: {', '.join(map(str, summary['missingFromInventory']))}",
              file=sys.stderr)
    lost = sum(entry["kind"] == "kept-image-missing" for item in manifest["items"] for entry in item["blocked"])
    if lost:
        print(f"Previous images that are missing: {lost}", file=sys.stderr)
    return 0 if live["passed"] and regression["passed"] is not False else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
