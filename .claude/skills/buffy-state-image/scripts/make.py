"""Compose buffy state images (the buffy border with the item's picture in its slot) for the gadgets, star powers and
hyper charges of the brawlers whose buffies are registered, and write them with the review sheets, manifest.json and
the report into a new output folder.

    python3 -B make.py --version 70.648 --commit <40 characters> [--brawler <id> ...] [--out <folder>]

Exit code: 0 every target made, 1 something held or not made, 2 cannot run (the output folder is not made).
"""
import argparse
import datetime
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
import traceback
from http.client import HTTPException
from pathlib import Path
from typing import NamedTuple
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import environment
import registered
from cards import find_picture, read_cards
from sc import DecodeError, check_expected, read_sc
from scene import Source, flatten

SCRIPTS = Path(__file__).resolve().parent
REFERENCES = SCRIPTS.parent / "references"
DECODE_EXPECTED = REFERENCES / "decode-expected.json"
SAME_PICTURE = REFERENCES / "same-picture.json"
RENDER = SCRIPTS / "render.cjs"
SHEET = SCRIPTS / "sheet.cjs"
REQUIRED = ("sc/ui.sc", "sc/buddy.sc", "csv_logic/cards.csv")
SHEET_ROWS = 30
MADE, HELD, NOT_MADE = "made", "held", "notMade"
# 사용자 판정 2026-11-30 (70.648, 165 items): b = 13.9212 (Brock 23000079 base compose vs the icon before its replacement),
# d = 13.00 (smallest "different", CROW 23000286), s = 29.66 (largest "same", NITA 23000686). s >= d, so the threshold is
# d - 0.5 and the 59 "same" items above it are in references/same-picture.json.
DIFF_THRESHOLD = 12.5


class ItemType(NamedTuple):
    manifest_item_type: str  # the value of the manifest's "kind"
    image_type: str
    folder: str  # the output path is {folder}/buffy/{item id}.webp
    buffy_border: str  # in buddy.sc
    base_border: str  # in ui.sc, composed for the review only


ITEM_TYPES = {
    "gadget": ItemType("gadgetBuffyState", "GADGET_BUFFY_STATE", "gadget", "buddy_gadget_icon", "item_icon_no_states"),
    "starPower": ItemType("starPowerBuffyState", "STAR_POWER_BUFFY_STATE", "starpower", "buddy_starpower_icon",
                          "star_power_icon_no_states"),
    "hyperCharge": ItemType("hyperChargeBuffyState", "HYPER_CHARGE_BUFFY_STATE", "hypercharge",
                            "buddy_hypercharge_icon", "overcharge_icon_no_states"),
}


class CannotRun(Exception):
    """The run stops before anything is written to the output folder."""


class RenderUnavailable(CannotRun):
    """render.cjs did not run, or its answer does not cover the jobs it was given."""


def file_sha256(path):
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---- compose ----------------------------------------------------------------------------------------------------


def compose(targets, ui: Source, buddy: Source, cards, render, current_icons, same_picture, out, *, game_version,
            commit, checks=None) -> dict:
    """Compose every target into `out` and write manifest.json, report.json and report.md there; return the report.

    render(job) receives {"jobs", "compare"} of render.cjs (without atlases) and answers as render.cjs does. Its jobs
    are drawn before its compares, so a compare can read a base compose of the same call.
    """
    out = Path(out)
    entries, jobs, compares = [], [], []
    for index, target in enumerate(targets):
        entry = {"itemId": target.item_id, "brawlerId": target.brawler_id, "brawlerName": target.brawler_name,
                 "itemType": target.item_type, "picture": None, "status": None}
        entries.append(entry)
        finding = find_picture(target.item_type, target.item_id, target.gadget_ids, target.star_power_ids, cards,
                               ui.library.exports)
        if finding.reason is not None:
            entry.update(status=NOT_MADE, reason=finding.reason, candidates=list(finding.candidates))
            continue
        item_type = ITEM_TYPES[target.item_type]
        entry["picture"] = finding.export
        try:
            buffy_items = flatten(buddy, item_type.buffy_border, (ui, finding.export))
            base_items = flatten(ui, item_type.base_border, (ui, finding.export))
        except DecodeError as error:
            entry.update(status=NOT_MADE, reason="draw_error", error=str(error))
            continue
        entry["buffy"] = f"{item_type.folder}/buffy/{target.item_id}.webp"
        entry["base"] = f"review/base/{target.item_type}/{target.item_id}.webp"
        for path in (entry["buffy"], entry["base"]):
            (out / path).parent.mkdir(parents=True, exist_ok=True)
        jobs.append({"id": f"buffy:{index}", "items": buffy_items, "out": str(out / entry["buffy"])})
        jobs.append({"id": f"base:{index}", "items": base_items, "out": str(out / entry["base"])})
        icon = current_icons.get(target.item_id)
        if icon is not None:
            entry["current"] = f"review/current/{target.item_type}/{target.item_id}{Path(icon).suffix}"
            (out / entry["current"]).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(icon, out / entry["current"])
            entry["currentSha256"] = file_sha256(out / entry["current"])
            compares.append({"id": str(index), "a": str(out / entry["base"]), "b": str(out / entry["current"])})

    reply = render({"jobs": jobs, "compare": compares}) if jobs else {"jobs": [], "compare": []}
    drawn = _replies(reply, "jobs", [job["id"] for job in jobs])
    compared = _replies(reply, "compare", [entry["id"] for entry in compares])
    for index, entry in enumerate(entries):
        if entry["status"] is None:
            _settle(entry, drawn[f"buffy:{index}"], drawn[f"base:{index}"], compared.get(str(index)), same_picture,
                    out)

    report = _report(entries, game_version, commit, checks or {})
    write_json(out / "manifest.json", _manifest(entries, game_version, commit))
    write_json(out / "report.json", report)
    (out / "report.md").write_text(report_markdown(report), encoding="utf-8")
    return report


def _replies(reply, key, ids):
    """id -> reply entry; RenderUnavailable unless every id has exactly one entry."""
    entries = reply.get(key) if isinstance(reply, dict) else None
    if not isinstance(entries, list) or not all(isinstance(entry, dict) and "id" in entry for entry in entries):
        raise RenderUnavailable(f"render answered without a list of {key}")
    by_id = {entry["id"]: entry for entry in entries}
    if len(by_id) != len(entries) or set(by_id) != set(ids):
        raise RenderUnavailable(f"render answered {len(entries)} {key} for {len(ids)}: "
                                f"missing {sorted(set(ids) - set(by_id))}, unexpected {sorted(set(by_id) - set(ids))}")
    return by_id


def _settle(entry, buffy, base, compared, same_picture, out):
    error = buffy.get("error") or base.get("error")
    if error:
        for key in ("buffy", "base", "current"):
            if key in entry:
                (out / entry.pop(key)).unlink(missing_ok=True)
        entry.pop("currentSha256", None)
        entry.update(status=NOT_MADE, reason="draw_error", error=error)
        return
    entry["image"] = {key: buffy[key] for key in ("width", "height", "bytes", "sha256")}
    reason = _hold_reason(entry, compared, same_picture)
    if reason is None:
        entry["status"] = MADE
        return
    held = f"held/{entry['buffy']}"
    (out / held).parent.mkdir(parents=True, exist_ok=True)
    (out / entry["buffy"]).replace(out / held)
    entry.update(status=HELD, reason=reason, buffy=held)


def _hold_reason(entry, compared, same_picture):
    """None when the buffy state image can go up; otherwise why it is held."""
    if "current" not in entry:
        return "no_current_icon"
    diff = compared.get("diff")
    if compared.get("error") or isinstance(diff, bool) or not isinstance(diff, (int, float)) \
            or not math.isfinite(diff):
        entry["error"] = compared.get("error") or f"diff is {diff!r}"
        return "compare_error"
    entry["diff"] = diff
    if diff <= DIFF_THRESHOLD:
        return None
    for same in same_picture:
        if (same.get("itemId"), same.get("picture"), same.get("currentSha256")) == \
                (entry["itemId"], entry["picture"], entry["currentSha256"]):
            entry["samePicture"] = {"date": same.get("date"), "note": same.get("note"),
                                    "recordedDiff": same.get("diff")}
            return None
    return "differs"


def _manifest(entries, game_version, commit):
    items = []
    for entry in entries:
        if entry["status"] != MADE:
            continue
        item_type = ITEM_TYPES[entry["itemType"]]
        items.append({
            "kind": item_type.manifest_item_type, "brawlStarsId": entry["itemId"], "brawlerId": entry["brawlerId"],
            "image": {"imageType": item_type.image_type, "storedName": entry["buffy"], "format": "webp",
                      **entry["image"],
                      "source": {"border": item_type.buffy_border, "picture": entry["picture"],
                                 "gameVersion": game_version, "commit": commit}},
            "review": []})
    return {"gameVersion": game_version, "commit": commit, "items": items, "notes": []}


def _who(entry):
    return {key: entry[key] for key in ("itemId", "brawlerId", "brawlerName", "itemType")}


def _report(entries, game_version, commit, checks):
    held = [{**_who(entry), "picture": entry["picture"], "reason": entry["reason"],
             **{key: entry[key] for key in ("diff", "error") if key in entry}, "buffy": entry["buffy"]}
            for entry in entries if entry["status"] == HELD]
    not_made = [{**_who(entry), "reason": entry["reason"],
                 **({"candidates": entry["candidates"]} if "candidates" in entry
                    else {"picture": entry["picture"], "error": entry["error"]})}
                for entry in entries if entry["status"] == NOT_MADE]
    same = [{**_who(entry), "picture": entry["picture"], "diff": entry["diff"], **entry["samePicture"]}
            for entry in entries if "samePicture" in entry]
    rows = [{"label": ("[보류] " if entry["status"] == HELD else "")
             + f"{entry['brawlerName']} {entry['itemType']} {entry['itemId']} {entry['picture']}",
             "cells": [entry.get("current"), entry["base"], entry["buffy"]]}
            for entry in entries if entry["status"] != NOT_MADE]
    sheets = [{"file": f"review-sheet-{number:02d}.png", "rows": rows[start:start + SHEET_ROWS]}
              for number, start in enumerate(range(0, len(rows), SHEET_ROWS), start=1)]
    made = {item_type: sum(entry["status"] == MADE and entry["itemType"] == item_type for entry in entries)
            for item_type in ITEM_TYPES}
    return {"gameVersion": game_version, "commit": commit, "diffThreshold": DIFF_THRESHOLD, "made": made,
            "held": held, "samePicture": same, "notMade": not_made, "items": entries, "sheets": sheets, **checks}


def _number(value):
    return "-" if value is None else f"{value:.2f}"


def report_markdown(report) -> str:
    """The report for a person: counts, holds, what was not made, every item's diff, decode and file hashes."""
    items = report["items"]
    lines = ["# 버피 상태 이미지 합성 보고서", "",
             f"- 게임 버전 {report['gameVersion']}, 커밋 `{report['commit']}`",
             f"- 차이 문턱 {report['diffThreshold']}: 기본 테두리 합성과 지금 아이콘의 차이가 이보다 크면 보류한다", "",
             "## 만든 수", "", "| 종류 | 대상 | 만듦 | 보류 | 못 만듦 |", "|---|---|---|---|---|"]
    for item_type in ITEM_TYPES:
        of_type = [entry for entry in items if entry["itemType"] == item_type]
        lines.append(f"| {item_type} | {len(of_type)} | {report['made'][item_type]} | "
                     f"{sum(entry['status'] == HELD for entry in of_type)} | "
                     f"{sum(entry['status'] == NOT_MADE for entry in of_type)} |")
    lines += ["", "## 보류", ""]
    lines += [f"- {entry['brawlerName']} {entry['itemType']} {entry['itemId']} {entry['picture']}: {entry['reason']}"
              + (f" (차이 {_number(entry['diff'])})" if "diff" in entry else "")
              + (f" ({entry['error']})" if "error" in entry else "") for entry in report["held"]] or ["- 없음"]
    lines += ["", "## 사람이 같다고 본 것", ""]
    lines += [f"- {entry['brawlerName']} {entry['itemType']} {entry['itemId']} {entry['picture']}: 이번 차이 "
              f"{_number(entry['diff'])}, 판정 {entry['date']} (그때 차이 {entry['recordedDiff']}) "
              f"{entry['note'] or ''}".rstrip() for entry in report["samePicture"]] or ["- 없음"]
    lines += ["", "## 못 만든 것", ""]
    lines += [f"- {entry['brawlerName']} {entry['itemType']} {entry['itemId']}: {entry['reason']}"
              + (f" (후보: {', '.join(entry['candidates']) or '없음'})" if "candidates" in entry
                 else f" ({entry['picture']}: {entry['error']})") for entry in report["notMade"]] or ["- 없음"]
    failures = report.get("currentIconFailures") or []
    if failures:
        lines += ["", "## 받지 못한 지금 아이콘", ""]
        lines += [f"- {failure['itemId']} {failure['url']}: {failure['reason']}" for failure in failures]
    lines += ["", "## 아이템마다 잰 차이", "", "| 아이템 | 브롤러 | 종류 | 가운데 그림 | 차이 | 상태 |",
              "|---|---|---|---|---|---|"]
    lines += [f"| {entry['itemId']} | {entry['brawlerName']} | {entry['itemType']} | {entry['picture'] or '-'} | "
              f"{_number(entry.get('diff'))} | {entry['status']}"
              + (f" ({entry['reason']})" if "reason" in entry else "") + " |" for entry in items]
    lines += ["", "## 대조표", ""]
    lines += [f"- {sheet['file']}: {len(sheet['rows'])}줄" for sheet in report["sheets"]] or ["- 없음"]
    if report.get("decode"):
        lines += ["", "## 해독 대조", "", "| 파일 | sha256 | 판 | 결과 |", "|---|---|---|---|"]
        lines += [f"| {entry['file']} | `{entry['sha256']}` | {entry['version']} | "
                  f"{'; '.join(entry['problems']) or '기대값과 같다'} |" for entry in report["decode"]]
    if report.get("files"):
        lines += ["", "## 받은 파일 (provenance.json)", "", "| 경로 | sha256 | 바이트 | fingerprint |",
                  "|---|---|---|---|"]
        lines += [f"| {entry['path']} | `{entry['sha256']}` | {entry.get('bytes', '-')} | "
                  f"{entry.get('fingerprint', '-')} |" for entry in report["files"]]
    if report.get("environment"):
        lines += ["", "## 환경", ""]
        lines += [f"- {name}: {value}" for name, value in report["environment"].items()]
    return "\n".join(lines) + "\n"


# ---- running the tools ----------------------------------------------------------------------------------------------


def _leaves(items):
    for item in items:
        if "mask" in item:
            yield from item["mask"]
            yield from item["content"]
        else:
            yield item


def run_render(job, atlases, work, run=subprocess.run) -> dict:
    """Run render.cjs on the job with only the atlases its items use; RenderUnavailable if it fails as a whole."""
    keys = sorted({f"{leaf['atlas']}:{leaf['texture']}" for entry in job["jobs"] for leaf in _leaves(entry["items"])})
    path = Path(work) / "render.json"
    path.write_text(json.dumps({"atlases": {key: str(atlases[key]) for key in keys if key in atlases}, **job}),
                    encoding="utf-8")
    result = run(["node", str(RENDER), str(path)], capture_output=True, text=True, encoding="utf-8", check=False)
    if result.returncode != 0:
        raise RenderUnavailable(f"render.cjs exited with {result.returncode}: {result.stderr.strip()}")
    try:
        return json.loads(result.stdout)
    except ValueError as error:
        raise RenderUnavailable(f"render.cjs did not answer with JSON ({error}): {result.stdout[:200]!r} "
                                f"{result.stderr.strip()}") from error


def draw_sheets(sheets, out, work, run=subprocess.run):
    for sheet in sheets:
        rows = [{"label": row["label"], "cells": [None if cell is None else str(out / cell) for cell in row["cells"]]}
                for row in sheet["rows"]]
        path = Path(work) / f"{Path(sheet['file']).stem}.json"
        path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
        result = run(["node", str(SHEET), str(path), str(out / sheet["file"])], capture_output=True, text=True,
                     encoding="utf-8", check=False)
        if result.returncode != 0:
            raise CannotRun(f"sheet.cjs could not draw {sheet['file']}: {result.stderr.strip()}")


def texture_pngs(library, atlas, cache, run=subprocess.run) -> dict[str, Path]:
    """"{atlas}:{n}" -> cache/<file sha256>/tex{n}.png, made with sips from the texture's KTX once."""
    folder = Path(cache) / library.sha256
    pngs = {}
    for number, ktx in enumerate(library.textures):
        png = folder / f"tex{number}.png"
        if not png.is_file():
            folder.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=folder) as tmp:
                source, made = Path(tmp) / f"tex{number}.ktx", Path(tmp) / f"tex{number}.png"
                source.write_bytes(ktx)
                result = run(["sips", "-s", "format", "png", str(source), "--out", str(made)], capture_output=True,
                             text=True, check=False)
                if result.returncode != 0 or not made.is_file() or made.stat().st_size == 0:
                    raise CannotRun(f"sips could not turn texture {number} of {atlas} ({library.sha256}) into a PNG: "
                                    f"{result.stderr.strip() or result.stdout.strip()}")
                made.replace(png)
        pngs[f"{atlas}:{number}"] = png
    return pngs


def fetch_bytes(url):
    with urlopen(Request(url, headers={"Accept": "image/*"}), timeout=40) as response:  # GET only
        return response.read()


def image_suffix(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    return None


def download_current_icons(targets, folder, fetch=fetch_bytes):
    """(item id -> the downloaded current icon or None, the failures). Each run downloads again: the icon behind a
    URL can be replaced, and a same-picture judgement holds only for the icon it was made with."""
    icons, failures = {}, []
    for target in targets:
        icons[target.item_id] = None
        url = target.image_url
        try:
            if not url or not url.startswith("https://"):
                raise ValueError("no https imageUrl")
            data = fetch(url)
            suffix = image_suffix(data)
            if suffix is None:
                raise ValueError("not a PNG, WebP or JPEG")
        except HTTPError as error:
            error.close()
            failures.append({"itemId": target.item_id, "url": url, "reason": f"HTTP {error.code}"})
            continue
        except (OSError, HTTPException, ValueError) as error:
            failures.append({"itemId": target.item_id, "url": url, "reason": f"{type(error).__name__}: {error}"})
            continue
        path = Path(folder) / f"{hashlib.sha256(data).hexdigest()}{suffix}"
        if not path.is_file():
            path.parent.mkdir(parents=True, exist_ok=True)
            part = path.with_name(path.name + ".part")
            part.write_bytes(data)
            part.replace(path)
        icons[target.item_id] = path
    return icons, failures


# ---- main -----------------------------------------------------------------------------------------------------------


def checked_data(data, version, commit) -> dict:
    """provenance.json of the data folder; CannotRun unless the required files are there and are the recorded ones."""
    missing = [name for name in (*REQUIRED, "provenance.json") if not (data / name).is_file()]
    if missing:
        hint = " (move the incomplete folder away first)" if data.exists() else ""
        raise CannotRun(f"{data} lacks {', '.join(missing)}. Download the data{hint}: "
                        f"python3 -B {SCRIPTS / 'get_data.py'} --version {version} --commit {commit}")
    provenance = json.loads((data / "provenance.json").read_text(encoding="utf-8"))
    if (provenance.get("gameVersion"), provenance.get("commit")) != (version, commit):
        raise CannotRun(f"{data / 'provenance.json'} records {provenance.get('gameVersion')} at "
                        f"{provenance.get('commit')}, not {version} at {commit}")
    recorded = {entry.get("path"): entry.get("sha256") for entry in provenance.get("files", [])}
    for name in REQUIRED:
        if recorded.get(name) != file_sha256(data / name):
            raise CannotRun(f"{data / name} is not the file provenance.json records; download the data again")
    return provenance


def decoded(data, version):
    """(ui library, buddy library, decode check per file); CannotRun with the decoded values when they differ from
    decode-expected.json."""
    expected = json.loads(DECODE_EXPECTED.read_text(encoding="utf-8"))
    libraries, checks = [], []
    for name in ("sc/ui.sc", "sc/buddy.sc"):
        library = read_sc((data / name).read_bytes())
        libraries.append(library)
        checks.append({"file": name, "sha256": library.sha256, "version": library.version, "counts": library.counts,
                       "problems": check_expected(library, expected)})
    failing = [(library, check) for library, check in zip(libraries, checks) if check["problems"]]
    if failing:
        values = {check["sha256"]: {"gameVersion": version, "file": check["file"], "version": check["version"],
                                    "counts": check["counts"],
                                    "modifiers": {str(oid): modifier_type
                                                  for oid, modifier_type in sorted(library.modifiers.items())}}
                  for library, check in failing}
        raise CannotRun(f"The decoded files differ from {DECODE_EXPECTED}:\n"
                        + "\n".join(f"{check['file']}: {problem}" for _, check in failing for problem in check["problems"])
                        + "\nThe decoded values (compare them with the previous version before adding an entry):\n"
                        + json.dumps(values, indent=2))
    return libraries[0], libraries[1], checks


def read_same_picture():
    entries = json.loads(SAME_PICTURE.read_text(encoding="utf-8"))
    if not isinstance(entries, list) or not all(isinstance(entry, dict) for entry in entries):
        raise CannotRun(f"{SAME_PICTURE} is not a list of judgements")
    return entries


def run(args) -> int:
    if not re.fullmatch(r"[0-9a-f]{40}", args.commit) or not re.fullmatch(r"\d+(\.\d+)+", args.version):
        raise CannotRun("Give a full 40-character Git commit and a numeric game version, for example 70.648")
    out = (args.out or environment.out_dir(datetime.date.today().isoformat(), args.version)).absolute()
    if out.exists():
        raise CannotRun(f"The output folder already exists; choose a new --out: {out}")
    tools = environment.check_environment()
    data = environment.data_dir(args.version, args.commit)
    provenance = checked_data(data, args.version, args.commit)
    ui, buddy, decode = decoded(data, args.version)
    same_picture = read_same_picture()
    cache = environment.cache_dir()
    atlases = {**texture_pngs(ui, "ui", cache), **texture_pngs(buddy, "buddy", cache)}
    targets = registered.load(brawler_ids=set(args.brawler) if args.brawler else None)
    without = sorted(set(args.brawler or ()) - {target.brawler_id for target in targets})
    if without or not targets:
        raise CannotRun(f"No registered buffies for brawlers {without}" if without
                        else "No brawler has registered buffies")
    icons, failures = download_current_icons(targets, cache / "current")
    cards = read_cards(data / "csv_logic" / "cards.csv")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f".{out.name}-", dir=out.parent) as tmp:
        stage, work = Path(tmp) / "out", Path(tmp) / "work"
        stage.mkdir()
        work.mkdir()
        report = compose(targets, Source(ui, "ui"), Source(buddy, "buddy"), cards,
                         lambda job: run_render(job, atlases, work), icons, same_picture, stage,
                         game_version=args.version, commit=args.commit,
                         checks={"decode": decode, "files": provenance["files"], "environment": tools,
                                 "currentIconFailures": failures})
        draw_sheets(report["sheets"], stage, work)
        if out.exists():
            raise CannotRun(f"The output folder appeared during the run; choose a new --out: {out}")
        stage.rename(out)
    print(json.dumps({"out": str(out), "made": report["made"], "held": len(report["held"]),
                      "notMade": len(report["notMade"]), "sheets": [sheet["file"] for sheet in report["sheets"]]},
                     ensure_ascii=False))
    for entry in report["held"]:
        print(f"held: {entry['brawlerName']} {entry['itemType']} {entry['itemId']} {entry['reason']}", file=sys.stderr)
    for entry in report["notMade"]:
        print(f"not made: {entry['brawlerName']} {entry['itemType']} {entry['itemId']} {entry['reason']}", file=sys.stderr)
    return 1 if report["held"] or report["notMade"] else 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--version", required=True, help="game version, for example 70.648")
    parser.add_argument("--commit", required=True, help="40-character commit of the public game file repository")
    parser.add_argument("--brawler", type=int, nargs="+", action="extend", metavar="ID",
                        help="compose only these brawlers (repeatable)")
    parser.add_argument("--out", type=Path, help="new output folder (default .assets/{date}-buffy-state-{version})")
    args = parser.parse_args(argv)
    try:
        return run(args)
    except (CannotRun, registered.RegisteredUnavailable, DecodeError, OSError, ValueError,
            subprocess.SubprocessError) as error:
        print(f"Cannot run: {error}", file=sys.stderr)
        return 2
    except Exception:  # an unexpected failure is not "output written, some items held" (exit code 1)
        traceback.print_exc()
        return 2


if __name__ == "__main__":
    sys.exit(main())
