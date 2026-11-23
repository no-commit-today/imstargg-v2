"""Build an immutable directory of original map WebPs, their layouts and review records."""
import argparse
import filecmp
import hashlib
import json
import posixpath
import re
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import unquote, urlsplit

from layout import MissingBaseTheme


SCRIPTS = Path(__file__).resolve().parent
STANDARD_MODES = {0, 2, 3, 5, 6, 9, 17, 20}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def file_hash(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def checked_data(directory, provenance_path):
    from layout import GameData

    provenance = read_json(provenance_path)
    files = {entry["path"]: entry for entry in provenance["files"]}
    required = {"locations.csv", "maps.csv", "tiles.csv", "location_themes.csv",
                "game_mode_variations.csv", "map_spawn_points.csv"}
    if not provenance["gameVersion"] or not required.issubset(files):
        raise ValueError("Provenance must identify the game version and all six input CSVs.")
    for name in sorted(required):
        if file_hash(directory / name) != files[name]["sha256"]:
            raise ValueError(f"Input checksum mismatch: {name}")
    return GameData(directory), provenance


def source_origin(source):
    reference = source.get("reference")
    origin = source.get("origin")
    if not isinstance(reference, str) or not reference.strip() or not isinstance(origin, str):
        return ""
    origin = origin.strip().casefold()
    host = (urlsplit(reference).hostname or "").casefold().rstrip(".")
    mirrors = ("brawlify.com", "brawlapi.com")
    if origin in {"brawlapi", "brawlify", *mirrors} or any(
            host == domain or host.endswith("." + domain) for domain in mirrors):
        return "brawlify"
    return origin


def check_evidence(layout, version, grid_hash, check):
    needs_check = layout["modeId"] not in STANDARD_MODES
    if not check:
        return [{"kind": "independent-check-needed"}] if needs_check else []
    if (check["gridHash"], check["version"], check["modeId"]) != (grid_hash, version, layout["modeId"]):
        return [{"kind": "evidence-version-mismatch"}]
    origins = {source_origin(s) for s in check["sources"]}
    if needs_check and (not (origins - {"", "brawlify", "game-csv"}) or not check.get("scope")):
        return [{"kind": "independent-check-needed"}]
    return [{"kind": "reference-conflict", "reason": issue} for issue in check["unresolved"]]


def compare_screenshot(layout, screenshot):
    if (screenshot["id"], screenshot["modeId"]) != (layout["id"], layout["modeId"]):
        return [{"kind": "screenshot-identity-mismatch"}]
    rows, other = layout["rows"], screenshot["rows"]
    if len(rows) != len(other) or any(len(a) != len(b) for a, b in zip(rows, other)):
        return [{"kind": "screenshot-grid-mismatch"}]
    differences = []
    for y, (csv_row, shot_row) in enumerate(zip(rows, other)):
        for x, (symbol, observed) in enumerate(zip(csv_row, shot_row)):
            observed_style = screenshot["legend"][observed]
            if observed_style != "unknown" and observed_style != layout["legend"][symbol]:
                differences.append([x, y])
    issues = [{"kind": "screenshot-terrain-disagreement", "cells": differences}] if differences else []
    for obj in screenshot["objects"]:
        fields = [key for key in ("x", "y", "kind", "team", "channel", "direction") if key in obj]
        if not any(all(other.get(key) == obj[key] for key in fields) for other in layout["objects"]):
            issues.append({"kind": "screenshot-object-disagreement", "cells": [[obj["x"], obj["y"]]],
                           "reason": obj["kind"]})
    present = {(o["x"], o["y"], o["kind"]) for o in screenshot["objects"]}
    absent = defaultdict(list)
    for obj in layout["objects"]:
        if obj.get("placement") in {"preview-anchor", "court-marking"}:
            continue
        if (obj["x"], obj["y"], obj["kind"]) not in present:
            absent[obj["kind"]].append([obj["x"], obj["y"]])
    issue_kind = ("screenshot-object-disagreement" if screenshot.get("metadata", {}).get("objectsComplete")
                  else "screenshot-object-unconfirmed")
    issues.extend({"kind": issue_kind, "cells": cells, "reason": f"Only in game data: {kind}"}
                  for kind, cells in absent.items())
    return issues


def review_screenshot(screen, check, evidence_issues):
    # The same screenshot and grid can have different goal, team or terrain annotations.
    content = {k: screen[k] for k in ("id", "modeId", "version", "imageSha256", "rows", "legend", "objects")}
    fingerprint = hashlib.sha256(json.dumps(content, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    screen["screenshotLayoutHash"] = fingerprint
    def identity(reference):
        uri = urlsplit(reference.strip())
        return ((uri.hostname or "").casefold(), posixpath.normpath(unquote(uri.path)))

    originals = {identity(screen["source"]), identity(screen.get("metadata", {}).get("image", ""))}
    def independent(source):
        digest = source.get("sha256", "")
        return (source_origin(source) not in {"", "brawlify", "game-csv"}
                and isinstance(digest, str) and re.fullmatch(r"[0-9a-fA-F]{64}", digest)
                and digest.lower() != screen["imageSha256"].lower()
                and identity(source["reference"]) not in originals)

    if (not check or evidence_issues or check.get("confirmedScreenshot") != fingerprint
            or not screen.get("metadata", {}).get("objectsComplete") or screen["version"] == "unknown"
            or not check.get("scope") or not any(independent(s) for s in check["sources"])):
        return
    screen["issues"] = [issue for issue in screen["issues"] if issue["kind"] != "screenshot-review"]
    if not screen["issues"]:
        screen["verification"] = "checked"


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


def make_layout(event, data, screenshots):
    layout = None
    if data is not None:
        try:
            layout = data.layout(event)
        except KeyError as error:
            # Only an absent event/map may fall back; a corrupt table is a per-ID error.
            if screenshots is None or not (screenshots / f"{event['id']}.json").is_file():
                return None, f"Game data missing: {error}"
    calibration = screenshots / f"{event['id']}.json" if screenshots else None
    if calibration and calibration.is_file():
        result = subprocess.run(["node", str(SCRIPTS / "screenshot.cjs"), str(calibration)],
                                capture_output=True, text=True, check=False)
        if result.returncode:
            if layout is None:
                raise ValueError(result.stderr.strip())
            layout["issues"].append({"kind": "screenshot-error", "reason": result.stderr.strip()})
            return layout, None
        screen = json.loads(result.stdout)
        if (screen["id"], screen["modeId"]) != (event["id"], event["modeId"]):
            raise ValueError("Screenshot event ID/mode does not match inventory")
        if layout is None:
            return screen, None
        layout["screenshot"] = screen
        layout["issues"] += compare_screenshot(layout, screen)
    return layout, None if layout else "No game layout or calibrated screenshot"


def run_renderer(jobs, work):
    if not jobs:
        return {}
    path = work / "jobs.json"
    write_json(path, jobs)
    result = subprocess.run(["node", str(SCRIPTS / "render.cjs"), str(path)],
                            capture_output=True, text=True, check=False)
    replies = {}
    for line in result.stdout.splitlines():
        reply = json.loads(line)
        output = reply["output"]
        if output in replies:
            raise RuntimeError(f"Duplicate renderer response for {output}")
        replies[output] = reply
    if set(replies) != {job["output"] for job in jobs}:
        raise RuntimeError(result.stderr.strip() or "Renderer did not return a result for each job")
    if result.returncode and not any(reply.get("error") for reply in replies.values()):
        raise RuntimeError(result.stderr.strip() or f"Renderer exited with {result.returncode}")
    return replies


def build(args, stage, work):
    inventory = load_by_id(args.inventory)
    ids = sorted(set(args.id or inventory))
    if not ids or set(ids) - set(inventory):
        raise ValueError("Select one or more IDs present in the inventory")
    checks = load_by_id(args.checks) if args.checks else {}
    data, provenance = checked_data(args.data, args.provenance) if args.data else (None, None)
    records, jobs = [], []
    for event_id in ids:
        event = inventory[event_id]
        record = {"id": event_id, "name": event.get("mapName"), "modeId": event["modeId"]}
        records.append(record)
        try:
            try:
                layout, missing = make_layout(event, data, args.screenshots)
            except MissingBaseTheme:
                record.update(status="missing", issues=[{"kind": "missing-base-theme",
                                                         "reason": f"No base theme for event {event_id}. Run base_theme.py"}])
                continue
            if layout is None:
                record.update(status="missing", issues=[{"kind": "missing-input", "reason": missing}])
                continue
            rows = layout["rows"]
            digest = hashlib.sha256("\n".join(rows).encode()).hexdigest()
            source = "screenshot" if "imageSha256" in layout else "game-csv"
            version = layout["version"] if source == "screenshot" else provenance["gameVersion"]
            check = checks.get(event_id)
            evidence_issues = check_evidence(layout, version, digest, check)
            screen = layout if source == "screenshot" else layout.get("screenshot")
            if screen is not None:
                review_screenshot(screen, check, evidence_issues)
            issues = layout["issues"]
            if "screenshot" in layout:
                issues.extend(screen["issues"])
            if "screenshot" in layout and layout["screenshot"]["version"] != version:
                issues.append({"kind": "screenshot-version-mismatch", "reason": layout["screenshot"]["version"]})
            issues.extend(evidence_issues)
            if check:
                layout["referenceCheck"] = check
            layout.update(gridHash=digest, sourceType=source, gameVersion=version)
            relative = f"layouts/{event_id}.json"
            write_json(stage / relative, layout)
            record.update(layout=relative, width=len(rows[0]), height=len(rows), mode=layout["mode"],
                          environment=layout["environment"], gridHash=digest, source=source,
                          version=version, issues=issues)
            job = {"layout": str(stage / relative), "output": str(work / f"{event_id}.webp")}
            if args.references:
                reference = args.references / "event" / "map" / f"{event_id}.png"
                if reference.is_file():
                    job["reference"] = str(reference.resolve())
            jobs.append(job)
        except (ValueError, IndexError, KeyError, TypeError, OSError) as error:
            record.update(status="error", issues=[{"kind": "input-error", "reason": str(error)}])

    rendered = run_renderer(jobs, work)
    for record in records:
        if "status" in record:
            continue
        temp = work / f"{record['id']}.webp"
        reply = rendered[str(temp)]
        if reply.get("error"):
            record.update(status="error")
            record["issues"].append({"kind": "render-error", "reason": reply["error"]})
            continue
        record["issues"].extend(reply["issues"])
        status = "review" if record["issues"] else "ready"
        relative = ("review/" if status == "review" else "") + f"event/map/{record['id']}.webp"
        output = stage / relative
        output.parent.mkdir(parents=True, exist_ok=True)
        temp.rename(output)
        record.update(status=status, file=relative, sha256=file_hash(output), bytes=output.stat().st_size,
                      pixelWidth=reply["width"], pixelHeight=reply["height"], theme=reply["theme"],
                      appearance=reply["appearance"])

    counts = Counter(record["status"] for record in records)
    summary = {state: counts[state] for state in ("ready", "review", "missing", "error")}
    write_json(stage / "manifest.json", {"summary": summary, "provenance": provenance, "items": records})
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", type=Path, required=True)
    parser.add_argument("--data", type=Path)
    parser.add_argument("--provenance", type=Path)
    parser.add_argument("--checks", type=Path)
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--references", type=Path, help="Local asset-collect directory of Brawlify PNGs for visual palette selection")
    parser.add_argument("--id", type=int, action="append")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.references and not (args.references / "event" / "map").is_dir():
        parser.error("--references must contain event/map/")
    if bool(args.data) != bool(args.provenance) or not (args.data or args.screenshots):
        parser.error("Supply --data and --provenance together, or --screenshots")
    out = args.out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".map-render-", dir=out.parent) as tmp:
        work = Path(tmp)
        stage = work / "result"
        stage.mkdir()
        summary = build(args, stage, work)
        publish(stage, out)
    print(json.dumps({"out": str(out), **summary}))
    return 1 if summary["error"] or summary["missing"] else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, RuntimeError, ValueError, KeyError) as error:
        sys.exit(str(error))
