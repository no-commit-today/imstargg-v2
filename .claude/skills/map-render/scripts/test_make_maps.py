import hashlib
import io
import json
import subprocess
import tempfile
import types
import unittest
from contextlib import ExitStack, chdir, redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

import fixtures
import get_data
import make_maps
from approvals import decision_fingerprint, hit_key
from layout import GameData
from make_maps import (checked_data, compare_previous, live_checks, load_screens, publish, render_hits, run_renderer,
                       run_screens, screen_regression)
from rules import REFERENCES, load_rules
from sc2 import DecodeError
from scene import build_scene

FIRST = 15000000
RULE_NAMES = {name for rule in load_rules().values() for name in rule["names"]}
OVERFLOW = "Item 3 (wall1_mid_1) overflows the 21x33 format margin on left by 2 px"
ORDER = "order_same_row"
# The grades the tests' rules table gives these causes: a screen that settles one must not change what is tested.
GRADES = {ORDER: "unknown", "clip_bottom": "inferred", "order_obj_tile": "inferred", "clip_right": "unknown",
          "ct_clamp": "unknown", "blend8": "inferred-no-screen", "water_edge_lr": "unknown", "fence_edge_tb": "unknown",
          "fallback_regressed": "unknown", "fallback:other": "inferred", "checker_pm1": "unknown"}
FACTS = {"beyondRight": [], "beyondBottom": [], "blend8": [], "ctOverflow": [], "textFields": []}
COMMIT = "c" * 40
REGRESSED = {"passed": True, "screens": {}, "held": [], "skipped": False}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def theme_row(name, prefix, *, hole=""):
    return {"Name": name, "TileSetPrefix": prefix, "MapPreviewBGColorRed": "100", "MapPreviewBGColorGreen": "150",
            "MapPreviewBGColorBlue": "200", "MapPreviewGemGrabSpawnHoleExportName": hole}


def location(name="A", *, map_key="MapA", mode="Knockout", theme="Plain", disabled=""):
    return {"Name": name, "Disabled": disabled, "TID": f"TID_{name}", "LocationTheme": theme,
            "GameModeVariation": mode, "Map": map_key}


def write_data(folder, locations, maps, *, themes=None, **provenance):
    """A data folder as get_data.py leaves it: the tables, level.sc, the texts and provenance.json."""
    folder = Path(folder)
    themes = [theme_row("Plain", "")] if themes is None else themes
    texts = {row["TID"]: f"Map {row['Name']}" for row in locations}
    variations = [{"Name": "Knockout", "Variation": "20", "TeamCount": "2", "TeamSize": "3"},
                  {"Name": "GemGrab", "Variation": "0", "TeamCount": "2", "TeamSize": "3"}]
    fixtures.write_tables(folder, maps=maps, locations=locations, themes=themes, texts=texts, texts_patch={},
                          variations=variations)
    (folder / "level.sc").write_bytes(b"level")
    write_provenance(folder, **provenance)
    return folder


def write_provenance(folder, *, fingerprints=None, **change):
    entries = [{"path": name, "sha256": sha((folder / name).read_bytes()),
                "fingerprint": (fingerprints or {}).get(name, "raw")} for name, _ in get_data.FILES]
    document = {"commit": "c" * 40, "gameVersion": "70.648", "fingerprintVersion": "70.647.1", "files": entries}
    (folder / "provenance.json").write_text(json.dumps(document | change), encoding="utf-8")


def registered(event_id, name="A", mode_id=20):
    return {"id": event_id, "modeId": mode_id, "mapName": f"Map {name}"}


def reply(job, **change):
    """The renderer's answer to a job that drew."""
    event_id = int(Path(job["scene"]).stem)
    return {"id": event_id, "output": job["output"], "width": 60, "height": 70, "field": [10, 10, 40, 20],
            "overflow": {"left": 0, "top": 0, "right": 0, "bottom": 0}, **FACTS,
            "maxCellDiff": 0.0 if "previous" in job else None} | change


def failure(job, error, kind=None):
    return {"id": int(Path(job["scene"]).stem), "output": job["output"], "error": error} | ({"kind": kind} if kind else {})


def overflow(job):
    """The renderer's answer to a job whose art reaches past the format's margin."""
    return failure(job, OVERFLOW, "overflow-beyond-format")


class MakeMapsCase(unittest.TestCase):
    """Runs build() on fixture data with the decoder and the renderer replaced."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.names = RULE_NAMES | {"wall1_mid_1", "icon_hud_spawn_team", "water_tile_right_1",
                                   "water_tile_leftright_1"}
        self.approved = []
        self.grades = dict(GRADES)
        self.jobs = []
        self.answer = lambda job: reply(job)
        self.regression = REGRESSED

    def data(self, locations=None, maps=None, name="data", **kw):
        return write_data(self.root / name, [location()] if locations is None else locations,
                          {"MapA": ["M.M", "..."]} if maps is None else maps, **kw)

    def arguments(self, data, inventory, **change):
        path = self.root / "inventory.json"
        path.write_text(json.dumps(inventory), encoding="utf-8")
        return types.SimpleNamespace(**{"inventory": path, "data": data, "out": self.root / "out", "id": None,
                                        "previous": None, "diff_threshold": None, "rebase": None,
                                        "skip_regression": False} | change)

    def screens_file(self, entries=()):
        path = self.root / "screens.json"
        path.write_text(json.dumps({"version": 1, "screens": list(entries)}), encoding="utf-8")
        return path

    def patched(self):
        """A context in which make_maps has fake tools and this test's library names, grades and approvals."""
        approvals = self.root / "approvals.json"
        approvals.write_text(json.dumps({"version": 1, "approvals": self.approved}), encoding="utf-8")
        library = self.root / "library.json"
        library.write_text("{}", encoding="utf-8")

        def rules(path):
            return {cause: rule | {"grade": self.grades.get(cause, rule["grade"])}
                    for cause, rule in load_rules(path).items()}

        def decode(level_sc, cache, expected):
            self.decoded = (level_sc, cache, expected)
            return {"sha256": sha(level_sc.read_bytes()), "dir": self.root, "library": library,
                    "atlas": self.root / "atlas.png", "report": {"atlas": {"rgbaSha256": "atlas-hash"}}}

        def renderer(jobs, work, **resources):
            self.jobs, self.resources = jobs, resources
            replies = {}
            for job in jobs:
                answer = self.answer(job)
                if "error" not in answer:
                    Path(job["output"]).write_bytes(b"webp " + Path(job["scene"]).read_bytes()[:40])
                replies[job["output"]] = answer
            return dict(reversed(replies.items()))  # the replies are keyed by output, in no particular order

        fakes = {"check_environment": lambda: {"python": "3.14.0", "sips": "1"}, "decode": decode,
                 "cache_dir": lambda: self.root / "cache", "run_renderer": renderer, "APPROVALS": approvals,
                 "load_rules": rules,
                 "library_index": lambda library: fixtures.library_index(self.names),
                 "SCREENS": self.screens_file(), "code_state": lambda: {"tree": "f" * 40, "dirty": False},
                 "screen_regression": lambda stage, screens, skip: {"passed": None, "skipped": True} if skip else self.regression}
        stack = ExitStack()
        for name, fake in fakes.items():
            stack.enter_context(mock.patch.object(make_maps, name, fake))
        return stack

    def build(self, data, inventory, name="run", **change):
        """(summary, manifest, stage) of one build."""
        stage, work = self.root / name, self.root / f"{name}-work"
        stage.mkdir()
        work.mkdir()
        with self.patched():
            summary = make_maps.build(self.arguments(data, inventory, **change), stage, work)
        return summary, json.loads((stage / "manifest.json").read_text(encoding="utf-8")), stage

    def item(self, manifest, event_id=FIRST):
        found, = [item for item in manifest["items"] if item["id"] == event_id]
        return found

    def approve(self, hits):
        self.approved = [{"cause": hit["cause"], "group": hit["group"], "fingerprint": hit["fingerprint"],
                          "decision": hit["decision"], "approvedOn": "2026-11-26"} for hit in hits]


class StatusTest(MakeMapsCase):
    def test_statuses_follow_approvals(self):
        data = self.data(maps={"MapA": ["W..", "W..", "W.."]})
        summary, manifest, stage = self.build(data, [registered(FIRST)])
        item = self.item(manifest)
        self.assertEqual(summary, {"ready": 0, "review": 1, "blocked": 0, "waiting-data": 0, "kept": 0,
                                   "missingFromInventory": None})
        self.assertEqual((item["status"], item["file"]), ("review", f"review/event/map/{FIRST}.webp"))
        self.assertEqual({key.split("|")[0] for key in item["blockingHits"]}, {ORDER, "water_edge_lr"})
        self.assertTrue((stage / item["file"]).is_file())
        self.assertFalse((stage / "event").exists())

        self.approve([hit for hit in item["hits"] if hit["cause"] == ORDER])
        _, manifest, _ = self.build(data, [registered(FIRST)], "half")
        self.assertEqual(self.item(manifest)["status"], "review")
        self.assertEqual([key.split("|")[:2] for key in self.item(manifest)["blockingHits"]],
                         [["water_edge_lr", "left"]])

        self.approve([hit for hit in item["hits"] if hit["cause"] in (ORDER, "water_edge_lr")])
        summary, manifest, stage = self.build(data, [registered(FIRST)], "approved")
        item = self.item(manifest)
        self.assertEqual((summary["ready"], summary["review"]), (1, 0))
        self.assertEqual((item["status"], item["file"], item["blockingHits"]),
                         ("ready", f"event/map/{FIRST}.webp", []))
        self.assertTrue((stage / item["file"]).is_file())
        self.assertFalse((stage / "review").exists())

    def test_a_confirmed_cause_does_not_hold_a_map_back(self):
        data = self.data()
        blocking, = self.item(self.build(data, [registered(FIRST)])[1])["blockingHits"]
        self.assertEqual(blocking.split("|")[0], ORDER)
        self.grades[ORDER] = "confirmed"
        summary, manifest, _ = self.build(data, [registered(FIRST)], "confirmed")
        item = self.item(manifest)
        self.assertEqual((summary["ready"], item["status"], item["blockingHits"]), (1, "ready", []))
        order = manifest["causes"][blocking]
        self.assertEqual((order["maps"], order["approved"], order["blocks"]), ([FIRST], False, False))

    def test_an_id_outside_the_inventory_is_refused(self):
        data = self.data()
        with self.assertRaisesRegex(ValueError, "IDs present in the inventory"):
            self.build(data, [registered(FIRST)], id=[FIRST, FIRST + 1])
        with self.assertRaisesRegex(ValueError, "IDs present in the inventory"):
            self.build(data, [], "empty")

    def test_only_the_selected_ids_are_made(self):
        data = self.data([location("A"), location("B")])
        _, manifest, _ = self.build(data, [registered(FIRST), registered(FIRST + 1, "B")], id=[FIRST + 1, FIRST + 1])
        self.assertEqual([item["id"] for item in manifest["items"]], [FIRST + 1])

    def test_a_rendered_item_describes_its_map_and_image(self):
        data = self.data([location("A", theme="Pink", map_key="MapA")], themes=[theme_row("Pink", "p_")])
        self.names |= {"p_wall1_mid_1"}
        _, manifest, stage = self.build(data, [registered(FIRST)])
        item = self.item(manifest)
        content = (stage / item["file"]).read_bytes()
        expected = {"id": FIRST, "name": "Map A", "modeId": 20, "mode": "Knockout", "map": "MapA", "theme": "Pink",
                    "prefix": "p_", "w": 3, "h": 2, "disabled": False, "status": "review",
                    "file": f"review/event/map/{FIRST}.webp", "scene": f"scenes/{FIRST}.json", "sha256": sha(content),
                    "bytes": len(content), "width": 60, "height": 70, "field": [10, 10, 40, 20], "blocked": [],
                    "change": None, "kept": None, "baseline": f"scenes/{FIRST}.json", "rebased": False}
        self.assertEqual({key: item[key] for key in expected}, expected)
        self.assertEqual(item.keys(), expected.keys() | {"hits", "blockingHits"})
        scene_text = (stage / item["scene"]).read_text(encoding="utf-8")
        scene = json.loads(scene_text)
        self.assertEqual((scene["id"], scene["rows"]), (FIRST, ["M.M", "..."]))
        self.assertEqual(scene_text, json.dumps(scene, ensure_ascii=False, separators=(",", ":")) + "\n")

    def test_missing_event_row_is_waiting_data(self):
        data = self.data()
        summary, manifest, stage = self.build(data, [registered(FIRST), registered(FIRST + 7, "Z")])
        item = self.item(manifest, FIRST + 7)
        self.assertEqual(summary, {"ready": 0, "review": 1, "blocked": 0, "waiting-data": 1, "kept": 0,
                                   "missingFromInventory": None})
        self.assertEqual((item["status"], item["file"], item["scene"], item["hits"], item["blocked"], item["kept"]),
                         ("waiting-data", None, None, [], [], None))
        self.assertEqual((item["name"], item["modeId"], item["disabled"]), ("Map Z", 20, None))
        self.assertEqual([job["scene"] for job in self.jobs], [str(stage / f"scenes/{FIRST}.json")])
        self.assertTrue(manifest["checks"]["liveData"]["passed"])

    def test_missing_map_key_blocks_only_that_map(self):
        data = self.data([location("A"), location("B", map_key="Gone")])
        summary, manifest, stage = self.build(data, [registered(FIRST), registered(FIRST + 1, "B")])
        item = self.item(manifest, FIRST + 1)
        self.assertEqual((summary["review"], summary["blocked"]), (1, 1))
        self.assertEqual((item["status"], item["file"], item["scene"], item["map"], item["theme"], item["mode"]),
                         ("blocked", None, None, "Gone", "Plain", "Knockout"))
        self.assertEqual([entry["kind"] for entry in item["blocked"]], ["input-error"])
        self.assertIn("Gone", item["blocked"][0]["reason"])
        self.assertEqual(self.item(manifest)["status"], "review")
        self.assertTrue((stage / self.item(manifest)["file"]).is_file())
        self.assertEqual(len(self.jobs), 1)
        self.assertTrue(manifest["checks"]["liveData"]["passed"])

    def test_a_vanished_theme_or_a_broken_grid_is_an_input_error(self):
        data = self.data([location("A", theme="Ghost"), location("B", map_key="Ragged")],
                         {"MapA": ["M"], "Ragged": ["..", "."]})
        _, manifest, _ = self.build(data, [registered(FIRST), registered(FIRST + 1, "B")])
        reasons = {item["id"]: item["blocked"] for item in manifest["items"]}
        self.assertEqual([entry["kind"] for entries in reasons.values() for entry in entries], ["input-error"] * 2)
        self.assertIn("Theme Ghost", reasons[FIRST][0]["reason"])
        self.assertIn("Ragged", reasons[FIRST + 1][0]["reason"])
        self.assertEqual(self.jobs, [])

    def test_mode_mismatch_is_blocked_without_an_image(self):
        self.approve([])
        data = self.data()
        summary, manifest, stage = self.build(data, [registered(FIRST, mode_id=3)])
        item = self.item(manifest)
        self.assertEqual(summary["blocked"], 1)
        self.assertEqual((item["status"], item["file"], item["scene"], item["sha256"]), ("blocked", None, None, None))
        self.assertEqual([entry["kind"] for entry in item["blocked"]], ["mode-mismatch"])
        self.assertEqual((item["w"], item["h"], item["prefix"]), (3, 2, ""))
        self.assertTrue(item["hits"])
        self.assertEqual(self.jobs, [])
        self.assertEqual(sorted(path.name for path in stage.iterdir()), ["active-scenes", "manifest.json"])
        self.assertEqual(manifest["causes"], {})

    def test_a_renderer_error_blocks_only_that_map(self):
        data = self.data([location("A"), location("B")])
        self.answer = lambda job: failure(job, "Output format v1 has no 3x2") if f"{FIRST}.json" in job["scene"] \
            else reply(job)
        summary, manifest, stage = self.build(data, [registered(FIRST), registered(FIRST + 1, "B")])
        item = self.item(manifest)
        self.assertEqual((summary["blocked"], summary["review"]), (1, 1))
        self.assertEqual((item["status"], item["file"], item["scene"]), ("blocked", None, f"scenes/{FIRST}.json"))
        self.assertEqual(item["blocked"], [{"kind": "render-error", "reason": "Output format v1 has no 3x2"}])
        self.assertTrue(manifest["checks"]["liveData"]["passed"])
        self.assertEqual({path.name for path in (stage / "review/event/map").iterdir()}, {f"{FIRST + 1}.webp"})
        self.assertEqual({tuple(entry["maps"]) for entry in manifest["causes"].values()}, {(FIRST + 1,)})

    def test_text_fields_block_the_map(self):
        data = self.data()
        self.answer = lambda job: reply(job, textFields=[1])
        summary, manifest, stage = self.build(data, [registered(FIRST)])
        item = self.item(manifest)
        self.assertEqual((summary["blocked"], item["status"], item["file"]), (1, "blocked", None))
        self.assertEqual([(entry["kind"], entry["cells"]) for entry in item["blocked"]], [("text-field", [[2, 0]])])
        self.assertIn("wall1_mid_1", item["blocked"][0]["reason"])
        self.assertFalse((stage / "review").exists())

    def test_render_facts_become_causes(self):
        data = self.data(maps={"MapA": ["M.M", "1.."]})
        self.answer = lambda job: reply(job, beyondRight=[1], beyondBottom=[0, 2], blend8=[0], ctOverflow=[2])
        _, manifest, _ = self.build(data, [registered(FIRST)])
        item = self.item(manifest)
        found = {hit["cause"]: hit for hit in item["hits"]}
        expected = {"clip_right": ("*", {"clip": "none"}, [[2, 0]]),
                    "clip_bottom": ("*", {"clip": "none"}, [[0, 0], [0, 1]]),
                    "ct_clamp": ("*", {"fragmentClamp": "none"}, [[0, 1]]),
                    "blend8": ("default", {"blend8": "additive"}, [[0, 0]])}
        for cause, (group, decision, cells) in expected.items():
            with self.subTest(cause=cause):
                hit = found[cause]
                self.assertEqual((hit["group"], hit["decision"], hit["cells"]), (group, decision, cells))
                self.assertEqual(hit["fingerprint"], decision_fingerprint(cause, group, decision))
                self.assertIn(hit_key(hit), item["blockingHits"])
                self.assertEqual(manifest["causes"][hit_key(hit)]["maps"], [FIRST])
        # The render causes alone keep the map in review.
        scene_hits = [hit for hit in item["hits"] if hit["cause"] not in expected]
        self.approve(scene_hits)
        _, manifest, _ = self.build(data, [registered(FIRST)], "again")
        self.assertEqual((self.item(manifest)["status"], {key.split("|")[0] for key in self.item(manifest)["blockingHits"]}),
                         ("review", set(expected)))

    def test_causes_summary_counts_maps_per_key(self):
        maps = {"MapA": ["W..", "W..", "W.."], "MapB": ["..M", "W..", "..."], "MapC": ["M"]}
        data = self.data([location("A"), location("B", map_key="MapB"), location("C", map_key="MapC")], maps)
        self.names |= {"water_tile_topbotleft_1", "water_tile_leftend_1", "water_tile_rightend_1",
                       "water_tile_topbot_1", "water_tile_single_1"}
        self.approve([{"cause": ORDER, "group": "*", "decision": {"order": "west-to-east"},
                       "fingerprint": decision_fingerprint(ORDER, "*", {"order": "west-to-east"})}])
        _, manifest, _ = self.build(data, [registered(FIRST + n, name) for n, name in enumerate("ABC")])
        key = f"{ORDER}|*|{decision_fingerprint(ORDER, '*', {'order': 'west-to-east'})}"
        order = manifest["causes"][key]
        self.assertEqual({k: order[k] for k in order if not k.startswith("alternatives")},
                         {"cause": ORDER, "group": "*", "fingerprint": key.split("|")[2],
                          "decision": {"order": "west-to-east"}, "maps": [FIRST, FIRST + 1, FIRST + 2], "cells": 0,
                          "approved": True, "blocks": True})
        edge = {"outside": "same"}
        left = manifest["causes"][f"water_edge_lr|left|{decision_fingerprint('water_edge_lr', 'left', edge)}"]
        self.assertEqual((left["maps"], left["cells"], left["approved"], left["blocks"]),
                         ([FIRST, FIRST + 1], 4, False, True))
        checker, = [entry for entry in manifest["causes"].values() if entry["cause"] == "checker_pm1"]
        self.assertEqual((len(checker["maps"]), checker["blocks"], checker["approved"], checker["alternatives"]),
                         (3, False, False, {}))
        self.assertEqual(set(manifest["causes"]), {hit_key(hit) for item in manifest["items"] for hit in item["hits"]})


class AlternativesTest(MakeMapsCase):
    def test_scene_alternatives_are_written_for_hit_causes(self):
        data = self.data([location("A"), location("B", map_key="MapB"), location("C")],
                         {"MapA": ["W.M", "W..", "W.."], "MapB": ["M.M", "1.."]})
        self.answer = lambda job: reply(job, beyondBottom=[0])
        inventory = [registered(FIRST), registered(FIRST + 1, "B"), registered(FIRST + 2, "C", mode_id=3)]
        _, manifest, stage = self.build(data, inventory)
        written = sorted(str(path.relative_to(stage)) for path in (stage / "alternatives").rglob("*.json"))
        self.assertEqual(written, sorted([f"alternatives/{ORDER}/{FIRST}.json", f"alternatives/{ORDER}/{FIRST + 1}.json",
                                          f"alternatives/order_obj_tile/{FIRST + 1}.json",
                                          f"alternatives/water_edge_lr/{FIRST}.json"]))
        by_cause = {entry["cause"]: entry["alternatives"] for entry in manifest["causes"].values()}
        self.assertEqual({cause: found for cause, found in by_cause.items() if found}, {
            ORDER: {str(FIRST): f"alternatives/{ORDER}/{FIRST}.json",
                    str(FIRST + 1): f"alternatives/{ORDER}/{FIRST + 1}.json"},
            "order_obj_tile": {str(FIRST + 1): f"alternatives/order_obj_tile/{FIRST + 1}.json"},
            "water_edge_lr": {str(FIRST): f"alternatives/water_edge_lr/{FIRST}.json"}})
        self.assertEqual(by_cause["clip_bottom"], {})  # a render alternative has no scene of its own

        def names(path):
            return [(item["name"], item["x"], item["y"]) for item in json.loads((stage / path).read_text())["items"]]

        candidate = names(f"scenes/{FIRST}.json")
        self.assertEqual(candidate[0], ("water_tile_right_1", 0, 0))
        self.assertEqual(names(f"alternatives/water_edge_lr/{FIRST}.json")[0], ("water_tile_leftright_1", 0, 0))
        self.assertEqual(names(f"alternatives/{ORDER}/{FIRST}.json")[:2], candidate[1::-1])
        keys = [sorted(map(hit_key, json.loads((stage / path).read_text())["hits"]))
                for path in (f"scenes/{FIRST}.json", f"alternatives/water_edge_lr/{FIRST}.json")]
        self.assertEqual(keys[0], keys[1])

    def scenes_after(self, rows, names, gone=()):
        """The stage of a second run on the same data, after the names gone have left the library."""
        data = self.data([location("A", theme="Pink")], {"MapA": rows}, themes=[theme_row("Pink", "p_")])
        self.names |= {"p_own_mark", *names}
        _, _, before = self.build(data, [registered(FIRST)], "before")
        self.names -= set(gone)
        return self.build(data, [registered(FIRST)], "after", previous=before / "manifest.json", diff_threshold=1.0)[2]

    def hits(self, stage, folder):
        return json.loads((stage / folder / f"{FIRST}.json").read_text(encoding="utf-8"))["hits"]

    def test_a_regressed_fallback_is_in_every_scene_of_its_map(self):
        stage = self.scenes_after(["M.M"], {"p_wall1_mid_1"}, gone={"p_wall1_mid_1"})
        hits = self.hits(stage, "scenes")
        self.assertIn("fallback_regressed", {hit["cause"] for hit in hits})
        self.assertEqual(self.hits(stage, f"alternatives/{ORDER}"), hits)
        self.assertEqual(self.hits(stage, "active-scenes"), hits)

    def test_art_only_an_alternative_falls_back_to_is_not_a_regression(self):
        stage = self.scenes_after(["NNN", "..."], {"p_fence_tile_bot_1", "p_fence_tile_mid_1"})
        scene = json.loads((stage / f"alternatives/fence_edge_tb/{FIRST}.json").read_text(encoding="utf-8"))
        self.assertEqual({(item["name"], item["how"]) for item in scene["items"]}, {("p_fence_tile_mid_1", "set-mid")})
        self.assertNotIn("fallback_regressed", {hit["cause"] for hit in scene["hits"]})
        self.assertEqual(scene["hits"], self.hits(stage, "scenes"))


    def test_a_blocked_alternative_is_recorded_instead_of_written(self):
        locations = [location("A", theme="Pink"), location("B", theme="Blue"), location("C", theme="Pink")]
        data = self.data(locations, {"MapA": ["NNN", "..."]}, themes=[theme_row("Pink", "p_"), theme_row("Blue", "q_")])
        # The alternative draws the set's middle piece, which p_ does not have.
        self.names |= {"p_fence_tile_bot_1", "q_fence_tile_bot_1", "q_fence_tile_mid_1"}
        _, manifest, stage = self.build(data, [registered(FIRST), registered(FIRST + 1, "B"),
                                               registered(FIRST + 2, "C", mode_id=3)])
        self.assertEqual([item["status"] for item in manifest["items"]], ["review", "review", "blocked"])
        self.assertEqual([path.name for path in (stage / "alternatives/fence_edge_tb").iterdir()], [f"{FIRST + 1}.json"])
        edge, = [entry for entry in manifest["causes"].values() if entry["cause"] == "fence_edge_tb"]
        self.assertEqual(edge["maps"], [FIRST, FIRST + 1])
        self.assertEqual(edge["alternatives"], {str(FIRST + 1): f"alternatives/fence_edge_tb/{FIRST + 1}.json"})
        (event_id, reasons), = edge["alternativesBlocked"].items()
        self.assertEqual((event_id, len(reasons)), (str(FIRST), 1))
        self.assertIn("p_fence_tile_mid_1", reasons[0])
        order, = [entry for entry in manifest["causes"].values() if entry["cause"] == ORDER]
        self.assertEqual((set(order["alternatives"]), order["alternativesBlocked"]), ({str(FIRST), str(FIRST + 1)}, {}))
        self.assertEqual({str(entry["alternativesBlocked"]) for entry in manifest["causes"].values()
                          if entry["cause"] != "fence_edge_tb"}, {"{}"})


class ActiveScenesTest(MakeMapsCase):
    def test_active_scenes_cover_every_active_event_and_skip_disabled(self):
        locations = [location("A"), location("B"), location("C", disabled="TRUE"), location("D", disabled="true"),
                     location("E", mode="GemGrab", map_key="MapE")]
        data = self.data(locations, {"MapA": ["M.M"], "MapE": ["1.."]})
        self.names |= {"spawn_hole"}
        inventory = [registered(FIRST), registered(FIRST + 2, "C")]
        _, manifest, stage = self.build(data, inventory)
        names = sorted(path.name for path in (stage / "active-scenes").iterdir())
        self.assertEqual(names, [f"{FIRST + n}.json" for n in (0, 1, 4)])
        self.assertEqual(manifest["activeScenes"], {"count": 3, "failures": []})
        scene = json.loads((stage / f"active-scenes/{FIRST + 4}.json").read_text(encoding="utf-8"))
        self.assertEqual((scene["id"], scene["name"], scene["mode"], scene["blocked"]),
                         (FIRST + 4, "Map E", "GemGrab", []))
        self.assertIn("no8:GemGrab", {hit["cause"] for hit in scene["hits"]})
        self.assertEqual([Path(job["scene"]).parent.name for job in self.jobs], ["scenes", "scenes"])
        self.assertEqual([item["id"] for item in manifest["items"]], [FIRST, FIRST + 2])
        self.assertEqual([item["disabled"] for item in manifest["items"]], [False, True])
        self.assertEqual(self.item(manifest, FIRST + 2)["status"], "review")  # a disabled map is drawn all the same

        _, manifest, stage = self.build(data, inventory, "one", id=[FIRST])
        self.assertFalse((stage / "active-scenes").exists())
        self.assertIsNone(manifest["activeScenes"])

    def test_an_active_event_without_a_scene_is_reported(self):
        data = self.data([location("A"), location("B", map_key="Gone")])
        _, manifest, stage = self.build(data, [registered(FIRST)])
        self.assertEqual([path.name for path in (stage / "active-scenes").iterdir()], [f"{FIRST}.json"])
        self.assertEqual(manifest["activeScenes"]["count"], 1)
        failed, = manifest["activeScenes"]["failures"]
        self.assertEqual(failed["id"], FIRST + 1)
        self.assertIn("Gone", failed["reason"])


class LiveChecksTest(MakeMapsCase):
    def check(self, scenes=None, replies=None, blocked=None, rules=None, names=(), **kept):
        return live_checks({} if scenes is None else scenes, replies or {}, blocked or {},
                           {} if rules is None else rules, fixtures.library_index(names), **kept)

    def test_missing_art_fails_live_checks(self):
        data = self.data([location("A", mode="GemGrab"), location("B")], {"MapA": ["8.."]},
                         themes=[theme_row("Plain", "", hole="lost_hole")])
        _, manifest, _ = self.build(data, [registered(FIRST, mode_id=0), registered(FIRST + 1, "B")])
        item = self.item(manifest)
        self.assertEqual((item["status"], item["scene"]), ("blocked", None))
        live = manifest["checks"]["liveData"]
        self.assertFalse(live["passed"])
        failed, = [line for line in live["failures"] if str(FIRST) in line]
        for part in ("missing-art", "MapPreviewGemGrabSpawnHoleExportName", "lost_hole"):
            self.assertIn(part, failed)

    def test_missing_terrain_art_names_the_tile(self):
        self.names -= {"wall1_mid_1"}
        _, manifest, _ = self.build(self.data(), [registered(FIRST)])
        failed, = manifest["checks"]["liveData"]["failures"]
        self.assertIn(str(FIRST), failed)
        self.assertIn("wall1_mid_1", failed)

    def test_render_overflow_fails_live_checks(self):
        data = self.data()
        self.answer = overflow
        summary, manifest, _ = self.build(data, [registered(FIRST)])
        item = self.item(manifest)
        self.assertEqual((summary["blocked"], item["status"], item["file"]), (1, "blocked", None))
        self.assertEqual(item["blocked"], [{"kind": "overflow-beyond-format", "reason": OVERFLOW}])
        live = manifest["checks"]["liveData"]
        self.assertFalse(live["passed"])
        self.assertEqual(live["failures"], [f"{FIRST}: {OVERFLOW}"])

    def test_a_scene_name_outside_the_library_fails(self):
        scenes = {1: {"names": ["a", "b"], "items": [{"name": "__ocean__", "fill": [31, 151, 223]}, {"name": "a"}]}}
        self.assertEqual(self.check(scenes, names={"a", "b"}), {"passed": True, "failures": []})
        result = self.check(scenes, names={"a"})
        self.assertFalse(result["passed"])
        failed, = result["failures"]
        self.assertIn("1", failed)
        self.assertIn("b", failed)

    def test_a_rules_table_name_outside_the_library_fails(self):
        rules = {"pads": {"names": ["pad_1", "pad_2"]}, "none": {"names": []}}
        self.assertTrue(self.check(rules=rules, names={"pad_1", "pad_2"})["passed"])
        result = self.check(rules=rules, names={"pad_1"})
        self.assertFalse(result["passed"])
        self.assertIn("pads", result["failures"][0])
        self.assertIn("pad_2", result["failures"][0])

    def test_other_errors_and_blocks_are_not_live_check_failures(self):
        result = self.check(replies={1: {"error": "Output format v1 has no 9x9"}, 2: {"width": 1}},
                            blocked={3: [{"kind": "mode-mismatch", "reason": "x"}]})
        self.assertEqual(result, {"passed": True, "failures": []})

    def test_only_a_reply_the_renderer_marks_as_overflow_is_one(self):
        for reply, kind in (({"error": OVERFLOW}, "render-error"), ({"error": "x", "kind": "overflow-beyond-format"},
                                                                     "overflow-beyond-format")):
            with self.subTest(kind):
                self.assertEqual(make_maps.render_failure(reply), {"kind": kind, "reason": reply["error"]})
                self.assertEqual(self.check(replies={1: reply})["passed"], kind == "render-error")

    def test_a_vanished_tile_set_is_named_in_the_failure(self):
        entry = {"kind": "missing-art", "reason": "No art for tile set 'p_' of theme Pink", "code": None, "name": None,
                 "cells": [], "tileSet": "p_"}
        failed, = self.check(blocked={5: [entry]})["failures"]
        self.assertEqual(failed, "5: missing-art, tile set 'p_': No art for tile set 'p_' of theme Pink")

    def test_a_missing_art_failure_names_the_id_the_column_and_the_value(self):
        for extra, where in (({"column": "MapPreviewBallExportName"}, "MapPreviewBallExportName"), ({}, "'M'")):
            entry = {"kind": "missing-art", "reason": "r", "code": "M", "name": "lost", "cells": []} | extra
            failed, = self.check(blocked={77: [entry]})["failures"]
            for part in ("77", where, "lost"):
                self.assertIn(part, failed)

    def test_missing_art_of_a_map_that_kept_its_image_is_not_a_failure(self):
        blocked = {n: [{"kind": "missing-art", "reason": "r", "code": "M", "name": "n"}] for n in (3, 4)}
        failed, = self.check(blocked=blocked, kept={3})["failures"]
        self.assertIn("4", failed)
        self.assertEqual(self.check(blocked=blocked, kept={3, 4}), {"passed": True, "failures": []})
        others = self.check({3: {"names": ["x"]}}, {3: {"error": OVERFLOW, "kind": "overflow-beyond-format"}}, {},
                            {"c": {"names": ["y"]}}, kept={3})
        self.assertEqual(len(others["failures"]), 3)  # only missing art is released

    def test_every_failure_is_listed(self):
        result = self.check({1: {"names": ["x"]}}, {2: {"error": OVERFLOW, "kind": "overflow-beyond-format"}},
                            {3: [{"kind": "missing-art", "reason": "r", "code": "M", "name": "n"}]},
                            {"c": {"names": ["y"]}})
        self.assertEqual(len(result["failures"]), 4)


class ManifestTest(MakeMapsCase):
    def test_missing_level_sc_fails_the_run(self):
        data = self.data()
        (data / "level.sc").unlink()
        with self.assertRaises(ValueError) as caught:
            self.build(data, [registered(FIRST)])
        self.assertIn(str(data / "level.sc"), str(caught.exception))

    def test_manifest_records_versions_and_hashes(self):
        data = self.data()
        _, before, folder = self.build(data, [registered(FIRST)], "before")
        self.approve([self.item(before)["hits"][0]])
        _, manifest, _ = self.build(data, [registered(FIRST)], previous=folder / "manifest.json", diff_threshold=1.5)
        self.assertEqual(manifest["provenance"], json.loads((data / "provenance.json").read_text()))
        self.assertEqual(manifest["environment"], {"python": "3.14.0", "sips": "1"})
        self.assertEqual(manifest["library"], {"sha256": sha(b"level"), "atlasRgbaSha256": "atlas-hash"})
        output_format = (REFERENCES / "output-format.json").read_bytes()
        self.assertEqual(manifest["outputFormat"],
                         {"version": json.loads(output_format)["version"], "sha256": sha(output_format)})
        self.assertEqual(manifest["rules"], {"sha256": sha((REFERENCES / "rules.json").read_bytes())})
        approvals = sha((self.root / "approvals.json").read_bytes())
        self.assertEqual(manifest["approvals"], {"sha256": approvals})
        self.assertNotEqual(approvals, before["approvals"]["sha256"])
        self.assertEqual(manifest["previous"],
                         {"manifest": str(folder / "manifest.json"), "diffThreshold": 1.5})
        self.assertIsNone(before["previous"])
        self.assertEqual(manifest["checks"],
                         {"liveData": {"passed": True, "failures": []}, "screenRegression": REGRESSED})
        self.assertEqual(manifest["code"], {"tree": "f" * 40, "dirty": False})
        self.assertEqual(list(manifest)[:11],
                         ["summary", "provenance", "environment", "library", "outputFormat", "rules", "approvals", "code",
                          "previous", "checks", "causes"])

    def test_the_decoder_and_renderer_get_the_run_s_inputs(self):
        data = self.data()
        self.build(data, [registered(FIRST)])
        self.assertEqual(self.decoded[:2], (data / "level.sc", self.root / "cache/level"))
        self.assertIn("2204078833ee9f1fb80e0f4dfb846824d4ce8bafe716620bbc4444cb487ea2da", self.decoded[2])
        format_path = self.resources.pop("format_path")
        self.assertEqual(self.resources, {"library": self.root / "library.json", "atlas": self.root / "atlas.png",
                                          "atlas_sha256": "atlas-hash"})
        # the renderer is given the bytes the run hashed, in a file of its own
        self.assertEqual((format_path.parent, format_path.read_bytes()),
                         (self.root / "run-work", (REFERENCES / "output-format.json").read_bytes()))

    def test_the_run_records_the_code_rules_and_format_it_started_with(self):
        data = self.data()
        rules, output_format = self.root / "rules.json", self.root / "output-format.json"
        start_rules, start_format = (REFERENCES / "rules.json").read_bytes(), (REFERENCES / "output-format.json").read_bytes()
        rules.write_bytes(start_rules)
        output_format.write_bytes(start_format)
        states = iter([{"tree": "a" * 40, "dirty": False}, {"tree": "b" * 40, "dirty": False}])
        calls = []
        renderer = None

        def state():
            calls.append("code_state")
            return next(states)

        def rendering(jobs, work, **resources):  # the skill folder changes while the maps are drawn
            calls.append("render")
            rules.write_text(start_rules.decode().replace('"grade": "inferred"', '"grade": "unknown"'), encoding="utf-8")
            output_format.write_text("{}", encoding="utf-8")
            self.given_format = Path(resources["format_path"]).read_bytes()
            return renderer(jobs, work, **resources)

        load_by_id = make_maps.load_by_id

        def inventory(path):
            calls.append("inventory")
            rules.write_text("{", encoding="utf-8")  # broken from here on: the run reads the bytes it started with
            return load_by_id(path)

        with self.patched(), mock.patch.object(make_maps, "RULES", rules), mock.patch.object(make_maps, "load_by_id", inventory), \
                mock.patch.object(make_maps, "OUTPUT_FORMAT", output_format), mock.patch.object(make_maps, "code_state", state):
            renderer = make_maps.run_renderer
            with mock.patch.object(make_maps, "run_renderer", rendering):
                stage, work = self.root / "run", self.root / "run-work"
                stage.mkdir()
                work.mkdir()
                make_maps.build(self.arguments(data, [registered(FIRST)]), stage, work)
        manifest = json.loads((stage / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(calls, ["code_state", "inventory", "render", "code_state"])  # the state comes first
        self.assertEqual(manifest["code"], {"tree": "a" * 40, "dirty": True})
        self.assertEqual(manifest["rules"], {"sha256": sha(start_rules)})
        self.assertEqual(manifest["outputFormat"], {"version": 1, "sha256": sha(start_format)})
        self.assertEqual(self.given_format, start_format)

    def test_a_commit_to_the_skill_folder_while_drawing_refuses_the_upload(self):
        import upload_maps
        repo, code_state = self.root / "repo", make_maps.code_state
        skill = repo / "skill"
        (skill / "scripts").mkdir(parents=True)
        (skill / "references").mkdir()
        for name in ("rules.json", "output-format.json"):
            (skill / "references" / name).write_bytes((REFERENCES / name).read_bytes())
        (skill / "scripts/render.cjs").write_text("// v1")

        def git(*args):
            subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=repo, check=True,
                           capture_output=True)
        git("init", "-q")
        git("add", ".")
        git("commit", "-q", "-m", "x")
        for name, commit in (("still", False), ("moved", True)):
            with self.subTest(name), self.patched():
                renderer = make_maps.run_renderer

                def rendering(jobs, work, **resources):
                    if commit:  # another session commits a script while the maps are drawn
                        (skill / "scripts/render.cjs").write_text("// v2")
                        git("commit", "-q", "-am", "y")
                    return renderer(jobs, work, **resources)
                with mock.patch.object(make_maps, "RULES", skill / "references/rules.json"), \
                        mock.patch.object(make_maps, "OUTPUT_FORMAT", skill / "references/output-format.json"), \
                        mock.patch.object(make_maps, "code_state", lambda: code_state(skill)), \
                        mock.patch.object(make_maps, "run_renderer", rendering):
                    stage, work = self.root / f"{name}", self.root / f"{name}-work"
                    stage.mkdir()
                    work.mkdir()
                    make_maps.build(self.arguments(self.data(name=f"{name}-data"), [registered(FIRST)]), stage, work)
                manifest = json.loads((stage / "manifest.json").read_text(encoding="utf-8"))
                committed = {"approvals": manifest["approvals"]["sha256"],
                             "rules": upload_maps.committed_sha(skill / "references/rules.json"),
                             "outputFormat": upload_maps.committed_sha(skill / "references/output-format.json"),
                             "tree": upload_maps.committed_tree(skill)}
                problems = upload_maps.run_problems(manifest, committed)
                self.assertEqual(bool(problems), commit, problems)
                if commit:
                    self.assertTrue(any(problem.startswith("code:") for problem in problems), problems)

    def test_an_unchanged_skill_folder_keeps_its_state(self):
        _, manifest, _ = self.build(self.data(), [registered(FIRST)])
        self.assertEqual(manifest["code"], {"tree": "f" * 40, "dirty": False})
        stage, work = self.root / "dirty", self.root / "dirty-work"  # dirty from the start, and still the same
        stage.mkdir()
        work.mkdir()
        with self.patched(), mock.patch.object(make_maps, "code_state", lambda: {"tree": "f" * 40, "dirty": True}):
            make_maps.build(self.arguments(self.data(name="dirty-data"), [registered(FIRST)]), stage, work)
        self.assertEqual(json.loads((stage / "manifest.json").read_text())["code"], {"tree": "f" * 40, "dirty": True})

    def test_a_failed_decode_fails_the_run(self):
        data = self.data()
        with self.patched(), mock.patch.object(make_maps, "decode", side_effect=ValueError("level.sc differs")):
            with self.assertRaisesRegex(ValueError, "level.sc differs"):
                make_maps.build(self.arguments(data, [registered(FIRST)]), self.root, self.root)


class ScreenRegressionTest(MakeMapsCase):
    """build() and screen_regression() with fixture screens, their data folders and a fake screens.cjs."""

    def setUp(self):
        super().setUp()
        self.entries = []
        self.measured = {}  # screen number -> what screens.cjs says; a pass without an entry
        self.undecodable = None
        self.runs, self.decodes, self.libraries = [], [], []

    def result(self, passed=True, *reasons):
        return {"mapMean": 0.1, "worst": [], "passed": passed, "reasons": list(reasons), "cells": [[0.1]]}

    def screen(self, number, event=FIRST, *, version="70.648", commit=COMMIT, **change):
        path = self.root / f"assets/screens/{number}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(f"screen {number}".encode())
        entry = {"screen": number, "file": f"screens/{number}.png", "sha256": sha(path.read_bytes()),
                 "data": {"version": version, "commit": commit}, "event": event,
                 "calib": {"ox": 1, "oy": 2, "px": 3, "py": 4}, "baseline": {"mapMean": 0.1, "objective": {}}} | change
        self.entries.append(entry)
        return path

    def screen_data(self, version="70.648", commit=COMMIT, *, maps=None, locations=None, provenance=()):
        data = self.data(locations, maps, name=f"data-{version}-{commit[:7]}")
        (data / "level.sc").write_bytes(f"level {version}".encode())
        write_provenance(data, **{"gameVersion": version, "commit": commit, **dict(provenance)})
        return data

    def screens_file(self, entries=()):
        return super().screens_file(self.entries)

    def patched(self):
        def decode(level_sc, cache, expected):
            if level_sc == self.undecodable:
                raise DecodeError("level.sc differs")
            self.decodes.append((level_sc, cache))
            folder = self.root / f"level-{sha(level_sc.read_bytes())[:8]}"
            folder.mkdir(exist_ok=True)
            (folder / "library.json").write_text(json.dumps({"of": level_sc.read_text()}), encoding="utf-8")
            return {"sha256": sha(level_sc.read_bytes()), "dir": folder, "library": folder / "library.json",
                    "atlas": folder / "atlas.png", "report": {"atlas": {"rgbaSha256": "atlas-hash"}}}

        def index(library):
            self.libraries.append(library["of"])
            return fixtures.library_index(self.names)

        def run(version, scenes, numbers, *, library, atlas):
            self.runs.append((version, scenes, numbers, library, atlas))
            return {str(number): self.measured.get(number, self.result()) for number in numbers}

        stack = super().patched()
        for name, fake in {"assets_root": lambda: self.root / "assets", "decode": decode,
                           "library_index": index, "run_screens": run, "screen_regression": screen_regression,
                           "data_dir": lambda version, commit: self.root / f"data-{version}-{commit[:7]}"}.items():
            stack.enter_context(mock.patch.object(make_maps, name, fake))
        return stack

    def regress(self, name="run", **change):
        data = self.data(name="run-data")
        _, manifest, stage = self.build(data, [registered(FIRST)], name, **change)
        return manifest["checks"]["screenRegression"], stage

    def test_regression_result_is_recorded(self):
        data = self.screen_data(maps={"MapA": [".M."]})
        self.screen(15)
        self.screen(16)
        found, stage = self.regress()
        self.assertEqual(found, {"passed": True, "screens": {"15": self.result(), "16": self.result()}, "held": [],
                                 "skipped": False})
        scenes = stage / "screen-scenes/70.648"
        level = self.root / f"level-{sha(b'level 70.648')[:8]}"
        self.assertEqual(self.runs, [("70.648", scenes, [15, 16], level / "library.json", level / "atlas.png")])
        self.assertEqual([path.name for path in scenes.iterdir()], [f"{FIRST}.json"])
        scene = json.loads((scenes / f"{FIRST}.json").read_text(encoding="utf-8"))
        self.assertEqual((scene["id"], scene["rows"], scene["name"], scene["blocked"]), (FIRST, [".M."], "Map A", []))
        self.assertEqual(self.decodes[-1], (data / "level.sc", self.root / "cache/level"))

        self.measured = {16: self.result(False, "map mean 1 is more")}
        found, _ = self.regress("worse")
        self.assertEqual((found["passed"], found["screens"]["15"]["passed"], found["screens"]["16"]["reasons"]),
                         (False, True, ["map mean 1 is more"]))

    def test_the_screens_are_compared_even_when_only_some_maps_are_made(self):
        self.screen_data()
        self.screen(15)
        found, _ = self.regress(id=[FIRST])
        self.assertEqual((found["passed"], list(found["screens"])), (True, ["15"]))

    def test_missing_screen_fails_not_skips(self):
        self.screen_data()
        paths = {number: self.screen(number) for number in (15, 16, 17, 18)}
        self.entries[3]["data"], self.entries[3]["baseline"] = None, None
        paths[16].unlink()
        paths[17].write_bytes(b"another screen")
        paths[18].unlink()
        # Whatever screens.cjs says about it, a file that is not the recorded one fails.
        found, _ = self.regress()
        self.assertEqual((found["passed"], found["skipped"], found["held"]), (False, False, []))
        self.assertEqual({number: result["passed"] for number, result in found["screens"].items()},
                         {"15": True, "16": False, "17": False, "18": False})
        self.assertEqual(found["screens"]["16"],
                         {"mapMean": None, "worst": None, "passed": False, "cells": None,
                          "reasons": [f"Screen file is missing: {paths[16]}"]})
        self.assertEqual(found["screens"]["17"]["reasons"],
                         [f"Screen file differs from its recorded sha256: {paths[17]}"])
        self.assertEqual(found["screens"]["18"]["reasons"], [f"Screen file is missing: {paths[18]}"])

    def test_screens_without_their_data_fail_and_the_others_are_compared(self):
        self.screen_data()
        self.screen(15)
        self.screen(16, version="69.1", commit="d" * 40)  # no such folder
        self.screen(17, version="71.1", commit="e" * 40)
        self.screen_data("71.1", "e" * 40)
        (self.root / "data-71.1-eeeeeee/maps.csv").write_text("other")
        self.screen(18, version="72.1", commit="f" * 40)  # another commit's data in its folder
        self.screen_data("72.1", "f" * 40, provenance={"commit": "f" * 39 + "0"})
        self.screen(19, version="73.1", commit="a" * 40)  # another version's data in its folder
        self.screen_data("73.1", "a" * 40, provenance={"gameVersion": "73.2"})
        found, stage = self.regress()
        self.assertFalse(found["passed"])
        self.assertTrue(found["screens"]["15"]["passed"])
        for number, folder in (("16", "data-69.1-ddddddd"), ("17", "data-71.1-eeeeeee"), ("18", "data-72.1-fffffff"),
                               ("19", "data-73.1-aaaaaaa")):
            self.assertFalse(found["screens"][number]["passed"])
            self.assertIn(str(self.root / folder), found["screens"][number]["reasons"][0])
        self.assertIn("checksum", found["screens"]["17"]["reasons"][0])
        self.assertIn("f" * 39 + "0", found["screens"]["18"]["reasons"][0])
        self.assertIn("73.2", found["screens"]["19"]["reasons"][0])
        self.assertEqual([version for version, *_ in self.runs], ["70.648"])
        self.assertEqual([path.name for path in (stage / "screen-scenes").iterdir()], ["70.648"])

    def test_a_level_sc_that_cannot_be_decoded_fails_its_screens(self):
        self.undecodable = self.screen_data() / "level.sc"
        self.screen(15)
        found, _ = self.regress()
        self.assertEqual((found["passed"], found["screens"]["15"]["passed"]), (False, False))
        self.assertEqual(found["screens"]["15"]["reasons"], [f"{self.undecodable.parent}: level.sc differs"])

    def test_an_event_that_is_not_in_the_data_fails_its_screen_only(self):
        self.screen_data(locations=[location("A"), location("B", map_key="Gone")])
        self.screen(15)
        self.screen(16, FIRST + 1)
        self.screen(17, FIRST + 9)
        found, _ = self.regress()
        self.assertEqual([result["passed"] for result in found["screens"].values()], [True, False, False])
        self.assertIn("Gone", found["screens"]["16"]["reasons"][0])
        self.assertIn(str(FIRST + 9), found["screens"]["17"]["reasons"][0])
        self.assertFalse(found["passed"])

    def test_skip_flag_is_recorded(self):
        self.screen_data()
        path = self.screen(15)
        path.unlink()
        found, stage = self.regress(skip_regression=True)
        self.assertEqual(found, {"passed": None, "skipped": True})
        self.assertEqual(self.runs, [])
        self.assertTrue((stage / f"screen-scenes/70.648/{FIRST}.json").is_file())

    def test_a_skipped_regression_still_reports_the_scenes_it_could_not_make(self):
        self.screen(15)
        found, _ = self.regress(skip_regression=True)
        self.assertEqual((found["passed"], found["skipped"], list(found["screens"])), (None, True, ["15"]))
        self.assertIn("data-70.648-ccccccc", found["screens"]["15"]["reasons"][0])

    def test_all_screens_held_is_not_a_pass(self):
        self.screen_data()
        self.screen(15, baseline=None)
        self.screen(16, data=None, baseline=None)
        self.measured = {15: self.result(None)}
        found, _ = self.regress()
        self.assertEqual((found["passed"], found["skipped"]), (False, False))
        self.assertEqual([entry["screen"] for entry in found["held"]], [15, 16])
        self.assertEqual([entry["reason"] for entry in found["held"]],
                         ["it has no baseline and no cell baseline", "its game version has no public data yet"])
        self.assertEqual(found["screens"], {"15": self.result(None)})
        self.assertEqual([numbers for _, _, numbers, *_ in self.runs], [[15]])
        self.entries.clear()
        self.assertEqual(self.regress("none")[0], {"passed": False, "screens": {}, "held": [], "skipped": False})

    def test_a_screen_without_data_is_held_even_with_a_baseline(self):
        self.screen_data()
        self.screen(15)
        self.screen(16, data=None)
        found, _ = self.regress()
        self.assertTrue(found["passed"])
        self.assertEqual(found["held"], [{"screen": 16, "reason": "its game version has no public data yet"}])
        self.assertEqual(list(found["screens"]), ["15"])

    def test_a_screen_with_only_a_map_mean_is_held(self):
        self.screen_data()
        self.screen(15)
        self.measured = {15: self.result(None)}  # screens.cjs found no cell baseline
        found, _ = self.regress()
        self.assertEqual((found["passed"], found["held"]), (False, [{"screen": 15, "reason": "it has no cell baseline"}]))

    def test_a_screen_with_only_cell_baselines_is_held_for_its_baseline(self):
        self.screen_data()
        self.screen(15, baseline=None)
        (self.root / "screens-cells.json").write_text(json.dumps({"version": 1, "screens": {"15": [[0.1]]}}))
        self.measured = {15: self.result(None)}
        found, _ = self.regress()
        self.assertEqual(found["held"], [{"screen": 15, "reason": "it has no baseline"}])

    def test_broken_screens_stop_the_run_before_anything_is_drawn(self):
        self.screen_data()
        self.screen(15)
        self.screen(15)
        data = self.data(name="run-data")
        with self.assertRaisesRegex(ValueError, "Screen 15 is listed twice"):
            self.build(data, [registered(FIRST)])
        self.assertEqual((self.jobs, self.decodes, list((self.root / "run").iterdir())), ([], [], []))

    def test_a_held_screen_neither_fails_nor_passes_the_others(self):
        self.screen_data()
        self.screen(15)
        self.screen(16, baseline=None)
        self.measured = {16: self.result(None)}
        found, _ = self.regress()
        self.assertEqual((found["passed"], [entry["screen"] for entry in found["held"]]), (True, [16]))
        # A screen that could not be measured is a failure even without a baseline.
        self.measured = {16: self.result(False, "The field does not fit")}
        found, _ = self.regress("broken")
        self.assertEqual((found["passed"], found["held"]), (False, []))

    def test_older_screen_uses_its_own_data_version(self):
        self.screen_data(maps={"MapA": ["M.."]})
        self.screen_data("71.1", "d" * 40, maps={"MapA": ["..M"]})
        self.screen(15)
        self.screen(16, version="71.1", commit="d" * 40)
        data = self.data(name="run-data", maps={"MapA": [".M."]}, gameVersion="72.1", commit="e" * 40)
        _, manifest, stage = self.build(data, [registered(FIRST)])

        def rows(path):
            return json.loads((stage / path).read_text(encoding="utf-8"))["rows"]

        self.assertEqual(rows(f"scenes/{FIRST}.json"), [".M."])
        self.assertEqual(rows(f"screen-scenes/70.648/{FIRST}.json"), ["M.."])
        self.assertEqual(rows(f"screen-scenes/71.1/{FIRST}.json"), ["..M"])
        self.assertEqual(self.libraries, ["level", "level 70.648", "level 71.1"])
        self.assertEqual([(version, numbers, library.parent.name) for version, _, numbers, library, _ in self.runs],
                         [("70.648", [15], f"level-{sha(b'level 70.648')[:8]}"),
                          ("71.1", [16], f"level-{sha(b'level 71.1')[:8]}")])
        self.assertTrue(manifest["checks"]["screenRegression"]["passed"])

    def test_the_manifest_is_the_same_in_every_stage(self):
        self.screen_data()
        self.screen(15)
        self.screen(16, FIRST + 9)
        self.screen(17).unlink()
        self.assertEqual(self.regress("one")[0], self.regress("two")[0])


class LoadScreensTest(unittest.TestCase):
    def load(self, *entries):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "screens.json"
            path.write_text(json.dumps({"version": 1, "screens": list(entries)}))
            return load_screens(path)

    @staticmethod
    def entry(number, version="70.648", commit=COMMIT, **change):
        return {"screen": number, "file": f"{number}.png", "sha256": "0" * 64, "event": FIRST, "calib": {}, "baseline": None,
                "data": {"version": version, "commit": commit}} | change

    def test_numbers_are_unique_and_a_version_has_one_commit(self):
        entries = [self.entry(1), self.entry(2), self.entry(3, "71.1", "d" * 40), self.entry(4, data=None)]
        self.assertEqual(self.load(*entries), entries)
        with self.assertRaisesRegex(ValueError, "Screen 2 is listed twice"):
            self.load(self.entry(1), self.entry(2), self.entry(2, "71.1", "d" * 40))
        with self.assertRaisesRegex(ValueError, "70.648"):
            self.load(self.entry(1), self.entry(2, commit="d" * 40))

    def test_every_field_is_there(self):
        for field in self.entry(1):
            broken = {key: value for key, value in self.entry(2).items() if key != field}
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, f"screens.json: .*{field}"):
                self.load(self.entry(1), broken)
        for data in ({"version": "70.648"}, {"commit": COMMIT}):
            with self.subTest(data=data), self.assertRaisesRegex(ValueError, "Screen 2 .*data"):
                self.load(self.entry(1), self.entry(2, data=data))

    def test_the_committed_screens_are_the_thirteen_lossless_ones(self):
        screens = load_screens(REFERENCES / "screens.json")
        self.assertEqual({entry["screen"]: entry["event"] for entry in screens},
                         {15: 15000953, 16: 15000950, 17: 15000947, 18: 15000944, 19: 15000971, 20: 15000919,
                          21: 15001389, 22: 15001332, 23: 15001275, 24: 15001274, 25: 15001246, 26: 15001209,
                          27: 15001171})
        for entry in screens:
            note = {"calibNote"} if entry["screen"] == 15 else set()  # the only one that has a placement of its own
            self.assertEqual(entry.keys(), {"screen", "file", "sha256", "capturedOn", "gameVersion", "resolution",
                                            "lossless", "data", "event", "calib", "baseline"} | note)
            self.assertEqual((entry["gameVersion"], entry["resolution"], entry["lossless"], entry["data"]),
                             ("70.648", [2556, 1179], True,
                              {"version": "70.648", "commit": "437af4bf141583719a77f4fc83d8763154191484"}))
            self.assertEqual(entry["calib"].keys(), {"ox", "oy", "px", "py"})
            self.assertEqual(entry["baseline"].keys(), {"mapMean", "objective"})
            self.assertTrue(entry["baseline"]["objective"])
            self.assertLessEqual(entry["baseline"]["mapMean"], 0.35)
        cells = json.loads((REFERENCES / "screens-cells.json").read_text(encoding="utf-8"))
        self.assertEqual((cells["version"], list(cells["screens"])), (1, [str(entry["screen"]) for entry in screens]))
        for number, rows in cells["screens"].items():
            size = (60, 60) if int(number) <= 20 else (21, 33)
            self.assertEqual(({len(row) for row in rows}, len(rows)), ({size[0]}, size[1]))
            values = [value for row in rows for value in row]
            self.assertTrue(all(type(value) is int and 0 <= value < 100 for value in values))
            self.assertTrue(any(values))
        placements = {json.dumps(entry["calib"], sort_keys=True) for entry in screens if entry["screen"] != 15}
        self.assertEqual(len(placements), 2)  # one per grid size
        self.assertIn("묶음", screens[0]["calibNote"])


class RunScreensTest(unittest.TestCase):
    def run_with(self, stdout, code=0, stderr="", numbers=(15, 16), version="70.648"):
        done = subprocess.CompletedProcess([], code, stdout, stderr)
        with (mock.patch.object(make_maps.subprocess, "run", return_value=done) as run,
              mock.patch.object(make_maps, "assets_root", lambda: Path("/a/.assets"))):
            self.called = run
            return run_screens(version, Path(f"/s/{version}"), list(numbers), library=Path("/l/library.json"),
                               atlas=Path("/l/atlas.png"))

    def test_the_screens_of_the_version_are_compared(self):
        screens = {"15": {"passed": True}, "16": {"passed": False, "reasons": ["맵"]}}
        for code, version in ((0, "70.648"), (1, "71.12")):
            self.assertEqual(self.run_with(json.dumps({"passed": False, "screens": screens}) + "\n", code, version=version),
                             screens)
            self.assertEqual(self.called.call_args.args[0],
                             ["node", str(make_maps.SCRIPTS / "screens.cjs"), "regress", "--screens",
                              str(make_maps.SCREENS), "--scenes", f"/s/{version}", "--library", "/l/library.json",
                              "--atlas", "/l/atlas.png", "--version", version, "--assets", "/a/.assets"])
        self.assertEqual(self.called.call_args.kwargs["encoding"], "utf-8")

    def test_anything_else_fails_the_whole_run(self):
        good = json.dumps({"passed": True, "screens": {"15": {}, "16": {}}})
        for name, stdout, code in (("crash", "", 2), ("exit 2", good, 2), ("killed", good, -9), ("noise", "{oops", 1),
                                   ("a screen is missing", json.dumps({"passed": True, "screens": {"15": {}}}), 0),
                                   ("another screen", json.dumps({"screens": {"15": {}, "16": {}, "17": {}}}), 0),
                                   ("no screens", "{}", 0), ("not an object", "[]", 0)):
            with self.subTest(name=name), self.assertRaisesRegex(RuntimeError, "node is broken"):
                self.run_with(stdout, code, "node is broken\n")


class CheckedDataTest(MakeMapsCase):
    def test_a_complete_folder_gives_the_tables_and_their_provenance(self):
        data, provenance = checked_data(self.data())
        self.assertIsInstance(data, GameData)
        self.assertEqual(data.locations[FIRST]["Map"], "MapA")
        self.assertEqual(provenance["gameVersion"], "70.648")

    def test_every_downloaded_file_must_be_present(self):
        for name in [name for name, _ in get_data.FILES] + ["provenance.json"]:
            with self.subTest(name=name):
                folder = self.data(name=f"without-{name}")
                (folder / name).unlink()
                with self.assertRaises(ValueError) as caught:
                    checked_data(folder)
                self.assertIn(str(folder / name), str(caught.exception))

    def test_every_downloaded_file_must_match_its_checksum(self):
        for name, _ in get_data.FILES:
            with self.subTest(name=name):
                folder = self.data(name=f"edited-{name}")
                with (folder / name).open("ab") as stream:
                    stream.write(b"\n")
                with self.assertRaisesRegex(ValueError, f"checksum.*{name}"):
                    checked_data(folder)

    def test_a_file_that_differs_from_its_fingerprint_is_refused(self):
        folder = self.data(name="forged", fingerprints={"maps.csv": "none"})
        with self.assertRaisesRegex(ValueError, "fingerprint.*maps.csv"):
            checked_data(folder)
        for match in ("raw", "crlf", "absent"):
            checked_data(self.data(name=match, fingerprints={"maps.csv": match}))

    def test_provenance_must_list_every_file_and_the_game_version(self):
        folder = self.data()
        document = json.loads((folder / "provenance.json").read_text())
        document["files"] = [entry for entry in document["files"] if entry["path"] != "tiles.csv"]
        (folder / "provenance.json").write_text(json.dumps(document))
        with self.assertRaisesRegex(ValueError, "tiles.csv"):
            checked_data(folder)
        with self.assertRaisesRegex(ValueError, "gameVersion"):
            checked_data(self.data(name="unversioned", gameVersion=""))


class PreviousTest(MakeMapsCase):
    def scene(self, *items, theme="Plain", hits=()):
        return {"theme": theme, "items": [{"name": name, "x": x, "y": y} for name, x, y in items], "hits": list(hits)}

    def hit(self, cause="Q", decision=None, cells=()):
        decision = decision or {"draw": "none"}
        return {"cause": cause, "group": "g", "decision": decision, "cells": list(cells),
                "fingerprint": decision_fingerprint(cause, "g", decision)}

    def compare(self, scene, before, diff=0.0, threshold=1.0, **item):
        previous_item = {"theme": before["theme"], "hits": before["hits"], "file": "event/map/1.webp"} | item
        return compare_previous(scene, before, {"maxCellDiff": diff}, previous_item, threshold)

    def test_previous_requires_a_diff_threshold(self):
        data = self.data()
        _, _, before = self.build(data, [registered(FIRST)], "before")
        manifest = before / "manifest.json"
        for name, change in (("no threshold", {"previous": manifest}), ("no manifest", {"diff_threshold": 1.0}),
                             ("nan", {"previous": manifest, "diff_threshold": float("nan")}),
                             ("negative", {"previous": manifest, "diff_threshold": -1.0}),
                             ("255", {"previous": manifest, "diff_threshold": 255.0})):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "diff-threshold"):
                self.build(data, [registered(FIRST)], name, **change)
        self.build(data, [registered(FIRST)], "zero", previous=manifest, diff_threshold=0.0)
        self.build(data, [registered(FIRST)], "below 255", previous=manifest, diff_threshold=254.9)

    def test_same_names_with_pixel_change_is_changed(self):
        scene = self.scene(("wall", 0, 0), hits=[self.hit()])
        for diff, changed in ((None, False), (0.0, False), (1.0, False), (1.0001, True), (255, True)):
            with self.subTest(diff=diff):
                self.assertEqual(self.compare(scene, scene, diff),
                                 {"names": False, "theme": False, "hits": False, "maxCellDiff": diff,
                                  "changed": changed})

    def test_names_theme_and_causes_are_compared_one_by_one(self):
        before = self.scene(("wall", 0, 0), ("wall", 1, 0), hits=[self.hit(cells=[[0, 0]])])
        cases = {"names": self.scene(("wall", 0, 0), ("wall", 2, 0), hits=before["hits"]),
                 "theme": self.scene(("wall", 0, 0), ("wall", 1, 0), theme="Pink", hits=before["hits"]),
                 "hits": self.scene(("wall", 0, 0), ("wall", 1, 0), hits=[self.hit(decision={"draw": "x"})])}
        for field, scene in cases.items():
            with self.subTest(field=field):
                result = self.compare(scene, before)
                self.assertEqual({key: result[key] for key in ("names", "theme", "hits")},
                                 {key: key == field for key in ("names", "theme", "hits")})
                self.assertTrue(result["changed"])
        stacked = self.scene(("rug", 0, 0), ("wall", 0, 0))
        self.assertTrue(self.compare(self.scene(("wall", 0, 0), ("rug", 0, 0)), stacked)["names"])
        moved_order = self.scene(("wall", 1, 0), ("wall", 0, 0), hits=before["hits"])
        self.assertFalse(self.compare(moved_order, before)["names"])  # each cell draws the same names

    def test_a_map_without_a_previous_item_has_no_change_and_a_newly_drawn_one_is_changed(self):
        scene = self.scene(("wall", 0, 0))
        self.assertIsNone(compare_previous(scene, None, {"maxCellDiff": None}, None, 1.0))
        result = compare_previous(scene, None, {"maxCellDiff": None}, {"theme": "Plain", "hits": []}, 1.0)
        self.assertEqual(result, {"names": True, "theme": False, "hits": False, "maxCellDiff": None, "changed": True})

    def test_previous_run_marks_changes_and_regressed_fallbacks(self):
        locations = [location("A", theme="Pink"), location("B"), location("C"), location("D")]
        data = self.data(locations, {"MapA": ["M.M"]}, themes=[theme_row("Pink", "p_"), theme_row("Plain", "")])
        self.names |= {"p_wall1_mid_1", "p_own_mark"}
        inventory = [registered(FIRST + n, name) for n, name in enumerate("ABC")]
        self.answer = lambda job: overflow(job) if f"{FIRST + 2}.json" in job["scene"] \
            else reply(job, beyondBottom=[0])
        _, first, before = self.build(data, inventory, "before")
        self.assertEqual([item["change"] for item in first["items"]], [None, None, None])
        self.assertTrue(all("previous" not in job for job in self.jobs))

        self.names -= {"p_wall1_mid_1"}
        self.answer = lambda job: reply(job, beyondBottom=[] if f"{FIRST + 2}.json" in job["scene"] else [0])
        inventory.append(registered(FIRST + 3, "D"))
        _, manifest, _ = self.build(data, inventory, "after", previous=before / "manifest.json", diff_threshold=1.0)
        regressed, same, drawn_now, new = manifest["items"]
        self.assertEqual(regressed["change"],
                         {"names": True, "theme": False, "hits": True, "maxCellDiff": 0.0, "changed": True})
        hit, = [hit for hit in regressed["hits"] if hit["cause"] == "fallback_regressed"]
        self.assertEqual((hit["decision"]["from"], hit["decision"]["to"], hit["cells"]),
                         ("p_wall1_mid_1", "wall1_mid_1", [[0, 0], [2, 0]]))
        self.assertIn(hit_key(hit), regressed["blockingHits"])
        self.assertEqual(same["change"],
                         {"names": False, "theme": False, "hits": False, "maxCellDiff": 0.0, "changed": False})
        self.assertEqual(drawn_now["change"],
                         {"names": True, "theme": False, "hits": False, "maxCellDiff": None, "changed": True})
        self.assertIsNone(new["change"])
        self.assertEqual([job.get("previous") for job in self.jobs],
                         [str(before / f"review/event/map/{FIRST}.webp"),
                          str(before / f"review/event/map/{FIRST + 1}.webp"), None, None])
        self.assertEqual(len(manifest["items"]), 4)

    def test_a_pixel_difference_above_the_threshold_marks_the_item(self):
        data = self.data()
        _, _, before = self.build(data, [registered(FIRST)], "before")
        self.answer = lambda job: reply(job, maxCellDiff=1.5)
        for threshold, changed in ((1.5, False), (1.4, True)):
            _, manifest, _ = self.build(data, [registered(FIRST)], f"at-{threshold}",
                                        previous=before / "manifest.json", diff_threshold=threshold)
            self.assertEqual((self.item(manifest)["change"]["maxCellDiff"], self.item(manifest)["change"]["changed"]),
                             (1.5, changed))

    def test_a_manifest_of_the_old_flow_is_refused(self):
        path = self.root / "old.json"
        path.write_text(json.dumps({"summary": {}, "items": [{"id": FIRST, "layout": "layouts/1.json"}]}))
        with self.assertRaisesRegex(ValueError, "old.json is not the manifest"):
            self.build(self.data(), [registered(FIRST)], previous=path, diff_threshold=1.0)

    def test_a_changed_map_key_blocks_the_map(self):
        _, _, before = self.build(self.data(), [registered(FIRST)], "before")
        data = self.data([location("A", map_key="MapZ")], {"MapZ": ["M.M", "..."]}, name="next")
        _, manifest, _ = self.build(data, [registered(FIRST)], "after", previous=before / "manifest.json",
                                    diff_threshold=1.0)
        self.assertEqual([entry["kind"] for entry in self.item(manifest)["blocked"]], ["map-key-changed"])
        self.assertEqual(self.jobs, [])

    def vanished(self, folder, **kw):
        """Data whose first row and disabled row B are gone or lost their map; row A keeps its own."""
        return self.data([location("A"), location("B", disabled="TRUE", **kw)], name=folder)

    def test_a_vanished_inactive_map_keeps_its_previous_image(self):
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        _, _, before = self.build(self.vanished("data"), inventory, "before")
        image = (before / f"review/event/map/{FIRST + 1}.webp").read_bytes()
        cases = {"row": (self.data([location("A")], name="no-row"), "waiting-data"),
                 "map": (self.vanished("no-map", map_key="Gone"), "blocked"),
                 "theme": (self.vanished("no-theme", theme="Ghost"), "blocked")}
        for name, (data, status) in cases.items():
            with self.subTest(vanished=name):
                summary, manifest, stage = self.build(data, inventory, name, previous=before / "manifest.json",
                                                      diff_threshold=1.0)
                item = self.item(manifest, FIRST + 1)
                self.assertEqual((item["status"], item["kept"], item["file"], item["change"]),
                                 (status, f"kept/event/map/{FIRST + 1}.webp", None, None))
                self.assertEqual((stage / item["kept"]).read_bytes(), image)
                self.assertEqual((summary["kept"], summary[status]), (1, 1))
                self.assertEqual(manifest["summary"], summary)
                self.assertIsNone(self.item(manifest)["kept"])
                self.assertEqual([path.name for path in (stage / "kept/event/map").iterdir()], [f"{FIRST + 1}.webp"])
                self.assertEqual(len(self.jobs), 1)

                again, manifest, stage = self.build(data, inventory, f"{name}-again",
                                                    previous=self.root / name / "manifest.json", diff_threshold=1.0)
                kept = self.item(manifest, FIRST + 1)["kept"]
                self.assertEqual((again["kept"], (stage / kept).read_bytes()), (1, image))

    def test_a_vanished_zone_theme_or_zone_grid_keeps_the_previous_image(self):
        zoned = location("B", map_key="MapB", disabled="TRUE") | {"TileTheme1": "Pink"}
        plain, pink = theme_row("Plain", ""), theme_row("Pink", "")
        maps = {"MapA": ["M.M", "..."], "MapB": ["M."]}
        with_grid = maps | {"MapB_TileThemeData": ["01"]}
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        _, _, before = self.build(self.data([location("A"), zoned], with_grid, themes=[plain, pink]), inventory, "before")
        cases = {"theme": (with_grid, [plain], "Theme Pink"), "grid": (maps, [plain, pink], "MapB_TileThemeData")}
        for name, (tables, themes, reason) in cases.items():
            with self.subTest(vanished=name):
                data = self.data([location("A"), zoned], tables, name=f"no-zone-{name}", themes=themes)
                summary, manifest, _ = self.build(data, inventory, name, previous=before / "manifest.json",
                                                  diff_threshold=1.0)
                item = self.item(manifest, FIRST + 1)
                self.assertEqual((item["status"], item["kept"], summary["kept"]),
                                 ("blocked", f"kept/event/map/{FIRST + 1}.webp", 1))
                self.assertIn(reason, item["blocked"][0]["reason"])

    def test_a_broken_zone_grid_keeps_nothing(self):
        zoned = location("B", map_key="MapB", disabled="TRUE") | {"TileTheme1": "Pink"}
        themes = [theme_row("Plain", ""), theme_row("Pink", "")]
        maps = {"MapA": ["M.M", "..."], "MapB": ["M."], "MapB_TileThemeData": ["01"]}
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        _, _, before = self.build(self.data([location("A"), zoned], maps, themes=themes), inventory, "before")
        data = self.data([location("A"), zoned], maps | {"MapB_TileThemeData": ["019"]}, name="broken", themes=themes)
        _, manifest, _ = self.build(data, inventory, "after", previous=before / "manifest.json", diff_threshold=1.0)
        self.assertEqual((self.item(manifest, FIRST + 1)["status"], self.item(manifest, FIRST + 1)["kept"]),
                         ("blocked", None))

    def lost_art(self, *, disabled="TRUE"):
        """Data whose map B draws a tile and a set of its own that the library can lose."""
        locations = [location("A"), location("B", map_key="MapB", theme="Pink", disabled=disabled)]
        return self.data(locations, {"MapA": ["M.M", "..."], "MapB": ["X.M"]}, name=f"lost-art-{disabled}",
                         themes=[theme_row("Plain", ""), theme_row("Pink", "p_")])

    LOSSES = {"tile": {"wall2_mid_1"}, "set": {"p_own_mark"}, "both": {"wall2_mid_1", "p_own_mark"}}

    def without_art(self, lost, name, data, *, previous=None, events=None):
        """(summary, manifest, stage) of a run whose library lacks the names lost."""
        inventory = events or [registered(FIRST), registered(FIRST + 1, "B")]
        self.names -= lost
        try:
            threshold = None if previous is None else 1.0
            return self.build(data, inventory, name, previous=previous, diff_threshold=threshold)
        finally:
            self.names |= lost

    def before_the_loss(self, data):
        self.names |= {"wall2_mid_1", "p_own_mark"}
        _, manifest, folder = self.build(data, [registered(FIRST), registered(FIRST + 1, "B")], "before")
        self.assertEqual(self.item(manifest, FIRST + 1)["status"], "review")
        return folder

    def test_an_inactive_map_whose_art_is_gone_keeps_its_previous_image(self):
        data = self.lost_art()
        before = self.before_the_loss(data)
        image = (before / f"review/event/map/{FIRST + 1}.webp").read_bytes()
        for name, lost in self.LOSSES.items():
            with self.subTest(lost=name):
                summary, manifest, stage = self.without_art(lost, name, data, previous=before / "manifest.json")
                item = self.item(manifest, FIRST + 1)
                self.assertEqual((item["status"], item["kept"], item["file"], item["scene"]),
                                 ("blocked", f"kept/event/map/{FIRST + 1}.webp", None, None))
                self.assertEqual({entry["kind"] for entry in item["blocked"]}, {"missing-art"})
                self.assertEqual((stage / item["kept"]).read_bytes(), image)
                self.assertEqual((summary["kept"], summary["blocked"], summary["review"]), (1, 1, 1))
                self.assertEqual(manifest["checks"]["liveData"], {"passed": True, "failures": []})
                self.assertEqual(len(self.jobs), 1)

    def test_missing_art_without_an_image_to_keep_fails_live_checks(self):
        data = self.lost_art()
        before = self.before_the_loss(data)
        _, _, never = self.build(data, [registered(FIRST)], "never-drew-it")
        for name, previous, kinds in (("no previous run", None, ["missing-art"]),
                                      ("never drawn", never / "manifest.json", ["missing-art"])):
            with self.subTest(name=name):
                summary, manifest, stage = self.without_art({"wall2_mid_1"}, name, data, previous=previous)
                self.assert_not_kept(summary, manifest, stage, kinds)
        (before / f"review/event/map/{FIRST + 1}.webp").unlink()
        summary, manifest, stage = self.without_art({"wall2_mid_1"}, "lost image", data,
                                                    previous=before / "manifest.json")
        self.assert_not_kept(summary, manifest, stage, ["missing-art", "kept-image-missing"])

    def assert_not_kept(self, summary, manifest, stage, kinds):
        item = self.item(manifest, FIRST + 1)
        self.assertEqual((item["status"], item["kept"], summary["kept"]), ("blocked", None, 0))
        self.assertEqual([entry["kind"] for entry in item["blocked"]], kinds)
        self.assertFalse((stage / "kept").exists())
        live = manifest["checks"]["liveData"]
        self.assertFalse(live["passed"])
        self.assertEqual([line.split(":")[0] for line in live["failures"]], [str(FIRST + 1)])

    def test_missing_art_of_an_active_map_keeps_nothing_and_fails_live_checks(self):
        data = self.lost_art(disabled="")
        before = self.before_the_loss(data)
        self.assert_not_kept(*self.without_art({"wall2_mid_1"}, "after", data, previous=before / "manifest.json"),
                             ["missing-art"])

    def test_missing_art_mixed_with_another_block_keeps_nothing_and_fails_live_checks(self):
        data = self.lost_art()
        before = self.before_the_loss(data)
        events = [registered(FIRST), registered(FIRST + 1, "B", mode_id=3)]
        self.assert_not_kept(*self.without_art({"wall2_mid_1"}, "after", data, previous=before / "manifest.json",
                                               events=events), ["mode-mismatch", "missing-art"])

        def other_order(*args, **kw):
            scene = build_scene(*args, **kw)
            return scene | {"blocked": scene["blocked"][::-1]}

        with mock.patch.object(make_maps, "build_scene", other_order):
            self.assert_not_kept(*self.without_art({"wall2_mid_1"}, "other-order", data, events=events,
                                                   previous=before / "manifest.json"), ["missing-art", "mode-mismatch"])

    def test_a_kept_image_releases_only_its_own_missing_art(self):
        locations = [location("A", map_key="MapB"), location("B", map_key="MapB", disabled="TRUE")]
        data = self.data(locations, {"MapB": ["X"]})
        before = self.before_the_loss(data)
        _, manifest, _ = self.without_art({"wall2_mid_1"}, "after", data, previous=before / "manifest.json")
        self.assertEqual([item["kept"] is not None for item in manifest["items"]], [False, True])
        live = manifest["checks"]["liveData"]
        self.assertEqual([line.split(":")[0] for line in live["failures"]], [str(FIRST)])

    def test_an_active_map_or_one_blocked_for_another_reason_keeps_nothing(self):
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        _, _, before = self.build(self.vanished("data"), inventory, "before")
        cases = {"active": (self.data([location("A"), location("B", map_key="Gone")], name="active-gone"), inventory),
                 "ragged": (self.data([location("A"), location("B", map_key="Ragged", disabled="TRUE")],
                                      {"MapA": ["M.M", "..."], "Ragged": ["..", "."]}, name="ragged-data"), inventory),
                 "mode": (self.vanished("same"), [inventory[0], registered(FIRST + 1, "B", mode_id=3)])}
        for name, (data, events) in cases.items():
            with self.subTest(name=name):
                summary, manifest, stage = self.build(data, events, name, previous=before / "manifest.json",
                                                      diff_threshold=1.0)
                self.assertEqual((self.item(manifest, FIRST + 1)["status"], self.item(manifest, FIRST + 1)["kept"]),
                                 ("blocked", None))
                self.assertEqual(summary["kept"], 0)
                self.assertFalse((stage / "kept").exists())

    def test_a_missing_kept_image_is_reported_in_the_item(self):
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        _, _, before = self.build(self.vanished("data"), inventory, "before")
        lost = before / f"review/event/map/{FIRST + 1}.webp"
        lost.unlink()
        for name, data, kinds in (("row", self.data([location("A")], name="no-row"), ["kept-image-missing"]),
                                  ("map", self.vanished("no-map", map_key="Gone"),
                                   ["input-error", "kept-image-missing"])):
            with self.subTest(vanished=name):
                summary, manifest, stage = self.build(data, inventory, name, previous=before / "manifest.json",
                                                      diff_threshold=1.0)
                item = self.item(manifest, FIRST + 1)
                self.assertEqual((item["kept"], summary["kept"]), (None, 0))
                self.assertEqual([entry["kind"] for entry in item["blocked"]], kinds)
                self.assertIn(str(lost), item["blocked"][-1]["reason"])
                self.assertFalse((stage / "kept").exists())

    def test_nothing_is_kept_for_an_id_the_previous_run_never_drew(self):
        data = self.data()
        _, _, before = self.build(data, [registered(FIRST)], "before")
        _, manifest, _ = self.build(data, [registered(FIRST), registered(FIRST + 5, "Z")], "after",
                                    previous=before / "manifest.json", diff_threshold=1.0)
        item = self.item(manifest, FIRST + 5)
        self.assertEqual((item["status"], item["kept"], item["blocked"]), ("waiting-data", None, []))


class BaselineTest(MakeMapsCase):
    """A chain of runs on one map of a set with its own wall; a run is ready once order_same_row is approved."""

    OWN = {"p_wall1_mid_1", "p_own_mark"}
    THEMES = [theme_row("Pink", "p_")]

    def setUp(self):
        super().setUp()
        self.names |= self.OWN
        decision = {"order": "west-to-east"}
        self.approve([{"cause": ORDER, "group": "*", "decision": decision,
                       "fingerprint": decision_fingerprint(ORDER, "*", decision)}])
        self.here = self.table("here")
        self.before = None

    def table(self, name, *, map_key="MapA", disabled="", rows=True):
        locations = [location("A", theme="Pink", map_key=map_key, disabled=disabled)] if rows else []
        return self.data([location("Z", theme="Pink")] + locations, {"MapA": ["M.M"], "MapZ": ["M.M"]}, name=name,
                         themes=self.THEMES)

    ID = FIRST + 1  # row 0 is a map that is not registered

    def step(self, name, data=None, *, lost=(), answer=None, mode_id=20, **change):
        """One run after the last one; its item. lost: names the library does not have in this run."""
        if self.before is not None:
            change = {"previous": self.before / "manifest.json", "diff_threshold": 1.0} | change
        self.answer = answer or (lambda job: reply(job))
        self.names -= set(lost)
        try:
            _, self.manifest, self.before = self.build(data or self.here, [registered(self.ID, mode_id=mode_id)], name,
                                                       **change)
        finally:
            self.names |= set(lost)
        return self.item(self.manifest, self.ID)

    def causes(self, item):
        return {hit["cause"] for hit in item["hits"]}

    def baseline(self, item):
        return (self.before / item["baseline"]).read_bytes()

    def scene(self):
        return (self.before / f"scenes/{self.ID}.json").read_bytes()

    def test_the_baseline_of_a_first_run_is_its_own_scene(self):
        item = self.step("ready")
        self.assertEqual((item["status"], item["baseline"], item["rebased"]), ("ready", f"scenes/{self.ID}.json", False))
        self.approved, self.before = [], None
        item = self.step("review")
        self.assertEqual((item["status"], item["baseline"]), ("review", f"scenes/{self.ID}.json"))
        self.before = None
        item = self.step("render error", answer=lambda job: failure(job, "Output format v1 has no 3x1"))
        self.assertEqual((item["status"], item["baseline"]), ("blocked", f"scenes/{self.ID}.json"))
        for name, change in (("mode", {"mode_id": 3}), ("row", {"data": self.table("no-row", rows=False)}),
                             ("map", {"data": self.table("no-map", map_key="Gone")})):
            self.before = None
            self.assertIsNone(self.step(name, **change)["baseline"])
            self.assertFalse((self.before / "baseline").exists())

    def test_a_ready_run_moves_the_baseline_to_its_own_scene(self):
        self.step("first")
        item = self.step("second")
        self.assertEqual((item["status"], item["baseline"]), ("ready", f"scenes/{self.ID}.json"))
        self.assertFalse((self.before / "baseline").exists())

    def test_a_run_without_a_ready_map_hands_its_baseline_on(self):
        inactive = self.table("inactive", disabled="TRUE")
        # What the second run does to the map -> its status there.
        cases = {
            "(a) lost set": ({"data": inactive, "lost": self.OWN}, "blocked"),
            "(b) mode mismatch": ({"mode_id": 3}, "blocked"),
            "row gone": ({"data": self.table("no-row", rows=False)}, "waiting-data"),
            "map gone": ({"data": self.table("no-map", map_key="Gone")}, "blocked"),
            "map of an inactive row gone": ({"data": self.table("no-map-off", map_key="Gone", disabled="TRUE")},
                                            "blocked"),
            "render error": ({"answer": overflow}, "blocked"),
            "text field": ({"answer": lambda job: reply(job, textFields=[0])}, "blocked"),
            "(c) unapproved regression": ({"lost": {"p_wall1_mid_1"}}, "review"),
            "(d) map key changed": ({"data": self.table("new-key", map_key="MapZ")}, "blocked"),
        }
        for number, (name, (change, status)) in enumerate(cases.items()):
            with self.subTest(second=name):
                self.before = None
                data = inactive if change.get("data") is inactive else self.here
                self.assertEqual(self.step(f"{number}-a", data)["status"], "ready")
                accepted = self.scene()
                for step in "bc":  # the same again hands it on again
                    item = self.step(f"{number}-{step}", **change)
                    self.assertEqual((item["status"], item["baseline"], item["rebased"]),
                                     (status, f"baseline/{self.ID}.json", False))
                    self.assertEqual(self.baseline(item), accepted)
                item = self.step(f"{number}-d", data, lost={"p_wall1_mid_1"})
                self.assertEqual(item["status"], "review")
                self.assertIn("fallback_regressed", self.causes(item))
                self.assertEqual(self.baseline(item), accepted)
                active = self.before / f"active-scenes/{self.ID}.json"
                if data is self.here:
                    self.assertIn("fallback_regressed",
                                  {hit["cause"] for hit in json.loads(active.read_text(encoding="utf-8"))["hits"]})

    def test_an_approved_regression_becomes_the_new_baseline(self):
        self.step("a")
        regressed = self.step("b", lost={"p_wall1_mid_1"})
        self.assertEqual(regressed["status"], "review")
        approved = list(self.approved)
        self.approve([hit for hit in regressed["hits"] if hit["cause"] == "fallback_regressed"])
        self.approved += approved
        item = self.step("c", lost={"p_wall1_mid_1"})
        self.assertEqual((item["status"], item["baseline"], item["rebased"]), ("ready", f"scenes/{self.ID}.json", False))
        self.assertIn("fallback_regressed", self.causes(item))
        self.approved = approved
        item = self.step("d", lost={"p_wall1_mid_1"})
        self.assertEqual(item["status"], "ready")
        self.assertNotIn("fallback_regressed", self.causes(item))

    def test_rebase_accepts_a_regression_or_a_new_map_key(self):
        cases = {"(c)": {"lost": {"p_wall1_mid_1"}}, "(d)": {"data": self.table("new-key", map_key="MapZ")}}
        for name, change in cases.items():
            with self.subTest(case=name):
                self.before = None
                self.step(f"{name}-a")
                self.assertIn(self.step(f"{name}-b", **change)["status"], ("review", "blocked"))
                item = self.step(f"{name}-c", rebase=[self.ID], **change)
                self.assertEqual((item["status"], item["rebased"], item["baseline"], item["blocked"]),
                                 ("ready", True, f"scenes/{self.ID}.json", []))
                self.assertNotIn("fallback_regressed", self.causes(item))
                active = json.loads((self.before / f"active-scenes/{self.ID}.json").read_text(encoding="utf-8"))
                self.assertEqual((active["hits"], active["blocked"]),
                                 (json.loads(self.scene())["hits"], []))
                self.assertTrue(item["change"]["changed"])
                item = self.step(f"{name}-d", **change)
                self.assertEqual((item["status"], item["rebased"]), ("ready", False))

    def test_a_rebased_map_that_ends_without_a_scene_hands_the_baseline_on(self):
        cases = {"blocked": ({"mode_id": 3}, "blocked"), "waiting-data": ({"data": self.table("no-row", rows=False)}, "waiting-data")}
        for name, (change, status) in cases.items():
            with self.subTest(name):
                self.before = None
                self.step(f"{name}-a")
                accepted = self.scene()
                item = self.step(f"{name}-b", rebase=[self.ID], **change)
                self.assertEqual((item["status"], item["rebased"], item["scene"], item["baseline"]),
                                 (status, True, None, f"baseline/{self.ID}.json"))
                self.assertEqual(self.baseline(item), accepted)

    def test_rebase_of_a_map_in_review_makes_its_own_scene_the_baseline(self):
        self.step("a")
        self.approved = []
        item = self.step("b", lost={"p_wall1_mid_1"}, rebase=[self.ID])
        self.assertEqual((item["status"], item["baseline"]), ("review", f"scenes/{self.ID}.json"))
        self.assertFalse((self.before / "baseline").exists())

    def test_rebase_reaches_only_the_named_map(self):
        data = self.data([location("A", theme="Pink"), location("B", theme="Pink")], {"MapA": ["M.M"]}, name="two",
                         themes=self.THEMES)
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        _, _, before = self.build(data, inventory, "before")
        self.names -= {"p_wall1_mid_1"}
        _, manifest, _ = self.build(data, inventory, "after", previous=before / "manifest.json", diff_threshold=1.0,
                                    rebase=[FIRST + 1])
        self.assertEqual([(item["status"], item["rebased"]) for item in manifest["items"]],
                         [("review", False), ("ready", True)])

    def test_rebase_needs_a_previous_run_and_an_id_of_this_run(self):
        data = self.data([location("A", theme="Pink"), location("B", theme="Pink")], {"MapA": ["M.M"]}, name="two",
                         themes=self.THEMES)
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        _, _, before = self.build(data, inventory, "before")
        after = {"previous": before / "manifest.json", "diff_threshold": 1.0}
        for name, change in (("no previous", {"rebase": [FIRST]}), ("not registered", after | {"rebase": [FIRST + 9]}),
                             ("not selected", after | {"rebase": [FIRST + 1], "id": [FIRST]})):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "rebase"):
                self.build(data, inventory, name, **change)

    def test_a_missing_or_broken_baseline_fails_the_run(self):
        self.step("a")
        self.step("b", mode_id=3)
        first, stored = self.before, self.before / f"baseline/{self.ID}.json"
        content = stored.read_bytes()
        for name, change in (("here", {}), ("row", {"data": self.table("no-row", rows=False)})):
            for state in ("broken", "missing"):
                with self.subTest(run=name, baseline=state):
                    stored.write_bytes(b"{") if state == "broken" else stored.unlink()
                    with self.assertRaises((ValueError, FileNotFoundError)):
                        self.step(f"{name}-{state}", **change)
                    self.assertEqual(self.before, first)
            stored.write_bytes(content)
        self.assertEqual(self.step("whole")["status"], "ready")

    def test_a_missing_previous_image_stops_the_run_before_anything_is_drawn(self):
        self.step("a")
        (self.before / f"event/map/{self.ID}.webp").unlink()
        first, self.jobs = self.before, []
        with self.assertRaisesRegex(ValueError, rf"previous run's image of {self.ID} is missing: .*{self.ID}\.webp"):
            self.step("b")
        self.assertEqual((self.before, self.jobs), (first, []))

    def test_a_full_run_names_the_ids_of_the_previous_run_it_does_not_list(self):
        data = self.data([location("A", theme="Pink"), location("B", theme="Pink")], {"MapA": ["M.M"]}, name="two",
                         themes=self.THEMES)
        both = [registered(FIRST), registered(FIRST + 1, "B")]
        summary, _, before = self.build(data, both, "before")
        self.assertIsNone(summary["missingFromInventory"])
        after = {"previous": before / "manifest.json", "diff_threshold": 1.0}
        summary, manifest, _ = self.build(data, both[:1], "after", **after)
        self.assertEqual((summary["missingFromInventory"], manifest["summary"]["missingFromInventory"]), ([FIRST + 1], [FIRST + 1]))
        self.assertEqual(self.build(data, both, "all", **after)[0]["missingFromInventory"], [])
        self.assertIsNone(self.build(data, both, "one", id=[FIRST], **after)[0]["missingFromInventory"])

    def test_a_previous_manifest_without_baselines_is_refused(self):
        self.step("a")
        path = self.before / "manifest.json"
        manifest = json.loads(path.read_text(encoding="utf-8"))
        del manifest["items"][0]["baseline"]
        path.write_text(json.dumps(manifest), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "manifest.json is not .* baselines"):
            self.step("b")


class CodeStateTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name).resolve()
        self.skill = self.repo / "skills/map-render"
        (self.skill / "scripts").mkdir(parents=True)
        (self.skill / "scripts/a.py").write_text("a")
        (self.repo / "other.txt").write_text("o")
        self.git("init", "-q")
        self.git("add", ".")
        self.git("commit", "-q", "-m", "x")

    def git(self, *args):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=self.repo, check=True,
                              capture_output=True, text=True).stdout.strip()

    def test_the_tree_is_the_skill_folder_at_head_and_dirty_says_whether_the_folder_differs(self):
        tree = self.git("rev-parse", "HEAD:skills/map-render")
        self.assertEqual(make_maps.code_state(self.skill), {"tree": tree, "dirty": False})
        (self.repo / "other.txt").write_text("changed")  # outside the skill folder
        self.assertEqual(make_maps.code_state(self.skill), {"tree": tree, "dirty": False})
        for change in (lambda: (self.skill / "scripts/a.py").write_text("b"), lambda: (self.skill / "new.py").write_text("n")):
            with self.subTest(change):
                change()
                self.assertEqual(make_maps.code_state(self.skill), {"tree": tree, "dirty": True})
                self.git("checkout", "--", ".")
                self.git("clean", "-fdq")

    def test_a_folder_git_cannot_read_cannot_be_uploaded(self):
        with tempfile.TemporaryDirectory() as plain:
            self.assertEqual(make_maps.code_state(Path(plain)), {"tree": None, "dirty": True})

    def test_the_skill_folder_is_this_one(self):
        self.assertEqual(make_maps.SKILL, Path(make_maps.__file__).resolve().parent.parent)


class RenderHitsTest(unittest.TestCase):
    def scene(self, prefix="p_"):
        items = [{"name": "a", "x": 1, "y": 0}, {"name": "b", "x": 0, "y": 1}, {"name": "c", "x": 0, "y": 1},
                 {"name": "d", "x": 1, "y": 0}]
        return {"id": 1, "prefix": prefix, "items": items, "hits": [], "blocked": []}

    def test_hits_take_the_cells_of_their_items_once_row_by_row(self):
        scene = self.scene()
        hits = render_hits(scene, FACTS | {"beyondBottom": [0, 1, 2, 3], "blend8": [3]})
        self.assertEqual([(hit["cause"], hit["group"], hit["cells"]) for hit in hits],
                         [("clip_bottom", "*", [[1, 0], [0, 1]]), ("blend8", "p_", [[1, 0]])])
        self.assertEqual((scene["hits"], scene["blocked"]), ([], []))

    def test_nothing_to_report_gives_no_hits(self):
        self.assertEqual(render_hits(self.scene(), dict(FACTS)), [])

    def test_a_default_set_groups_blend8_as_default(self):
        hit, = render_hits(self.scene(""), FACTS | {"blend8": [0]})
        self.assertEqual((hit["group"], hit["fingerprint"]),
                         ("default", decision_fingerprint("blend8", "default", {"blend8": "additive"})))

    def test_text_fields_are_a_block_not_a_hit(self):
        scene = self.scene()
        self.assertEqual(render_hits(scene, FACTS | {"textFields": [1, 2]}), [])
        entry, = scene["blocked"]
        self.assertEqual((entry["kind"], entry["cells"]), ("text-field", [[0, 1]]))
        self.assertIn("b, c", entry["reason"])


class RunRendererTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        self.jobs = [{"scene": f"/s/{n}.json", "output": f"/w/{n}.webp"} for n in (1, 2)]
        self.lines = [json.dumps({"id": n, "output": f"/w/{n}.webp", "width": n}) for n in (1, 2)]

    def run_with(self, lines, code=0, stderr="", jobs=None):
        done = subprocess.CompletedProcess([], code, "".join(line + "\n" for line in lines), stderr)
        with mock.patch.object(make_maps.subprocess, "run", return_value=done) as run:
            self.called = run
            return run_renderer(self.jobs if jobs is None else jobs, self.work, library=Path("/l/library.json"),
                                atlas=Path("/l/atlas.png"), atlas_sha256="hash", format_path=Path("/f.json"))

    def test_the_jobs_and_resources_are_passed_to_the_renderer(self):
        replies = self.run_with(self.lines)
        self.assertEqual({output: reply["width"] for output, reply in replies.items()}, {"/w/1.webp": 1, "/w/2.webp": 2})
        self.assertEqual(self.called.call_args.args[0],
                         ["node", str(make_maps.SCRIPTS / "render.cjs"), "--library", "/l/library.json",
                          "--atlas", "/l/atlas.png", "--atlas-sha256", "hash", "--format", "/f.json",
                          str(self.work / "jobs.json")])
        self.assertEqual(json.loads((self.work / "jobs.json").read_text()), self.jobs)

    def test_replies_are_matched_by_output_not_by_order(self):
        replies = self.run_with(self.lines[::-1])
        self.assertEqual({output: reply["id"] for output, reply in replies.items()}, {"/w/1.webp": 1, "/w/2.webp": 2})

    def test_exit_one_with_every_reply_is_accepted(self):
        error = json.dumps({"id": 1, "output": "/w/1.webp", "error": OVERFLOW})
        replies = self.run_with([error, self.lines[1]], code=1)
        self.assertEqual((replies["/w/1.webp"]["error"], replies["/w/2.webp"]["width"]), (OVERFLOW, 2))

    def test_replies_are_utf_8_lines_split_at_newlines_only(self):
        reason = "bad name \u2028 \x85 맵"
        error = json.dumps({"id": 1, "output": "/w/1.webp", "error": reason}, ensure_ascii=False)
        replies = self.run_with([error, self.lines[1]], code=1)
        self.assertEqual(replies["/w/1.webp"]["error"], reason)
        self.assertEqual(self.called.call_args.kwargs["encoding"], "utf-8")

    def test_anything_else_fails_the_whole_run(self):
        other = json.dumps({"id": 9, "output": "/w/9.webp"})
        cases = {"missing": (self.lines[:1], 0), "missing after a crash": (self.lines[:1], 1), "none": ([], 1),
                 "extra": (self.lines + [other], 0), "wrong output": ([self.lines[0], other], 0),
                 "duplicate": (self.lines + self.lines[:1], 0), "duplicate in place": (self.lines[:1] * 2, 0),
                 "unparsable": (self.lines[:1] + ["{oops"], 0), "noise": (self.lines + ["{oops"], 0), "not an object": (self.lines[:1] + ["[]"], 0),
                 "without output": (self.lines[:1] + ["{}"], 0), "exit 2": (self.lines, 2), "killed": (self.lines, -9)}
        for name, (lines, code) in cases.items():
            with self.subTest(name=name), self.assertRaisesRegex(RuntimeError, "atlas is broken"):
                self.run_with(lines, code, "atlas is broken\n")

    def test_no_jobs_run_no_renderer(self):
        self.assertEqual(self.run_with([], jobs=[]), {})
        self.called.assert_not_called()


class MainTest(MakeMapsCase):
    def main(self, data, inventory, out="out", *extra):
        self.arguments(data, inventory)
        self.stdout, self.stderr = io.StringIO(), io.StringIO()
        with self.patched(), redirect_stdout(self.stdout), redirect_stderr(self.stderr):
            return make_maps.main(["--inventory", str(self.root / "inventory.json"), "--data", str(data),
                                   "--out", str(self.root / out), *extra])

    def test_a_run_is_published_and_exits_zero_even_with_blocked_maps(self):
        data = self.data([location("A"), location("B", map_key="Gone", disabled="TRUE")])
        code = self.main(data, [registered(FIRST), registered(FIRST + 1, "B"), registered(FIRST + 9, "Z")])
        self.assertEqual(code, 0)
        manifest = json.loads((self.root / "out/manifest.json").read_text())
        self.assertEqual(manifest["summary"], {"ready": 0, "review": 1, "blocked": 1, "waiting-data": 1, "kept": 0,
                                               "missingFromInventory": None})
        printed = json.loads(self.stdout.getvalue())
        self.assertEqual(printed, {"out": str((self.root / "out").resolve()), **manifest["summary"], "liveData": True,
                                   "screenRegression": True})
        self.assertEqual(self.stderr.getvalue(), "")
        self.assertEqual([path.name for path in self.root.iterdir() if path.name.startswith(".map-render")], [])

    def test_failed_live_checks_exit_one_and_are_printed(self):
        self.answer = overflow
        self.assertEqual(self.main(self.data(), [registered(FIRST)]), 1)
        self.assertIn(f"{FIRST}: {OVERFLOW}", self.stderr.getvalue())
        self.assertFalse(json.loads(self.stdout.getvalue())["liveData"])
        self.assertTrue((self.root / "out/manifest.json").is_file())

    def test_active_scene_failures_and_missing_kept_images_are_counted_on_stderr(self):
        data = self.data([location("A"), location("B"), location("C", map_key="Gone"), location("D", map_key="Gone")],
                         name="first-data")
        inventory = [registered(FIRST + n, name) for n, name in ((0, "A"), (1, "B"), (9, "Z"))]
        self.main(data, inventory, "first")
        self.assertEqual(self.stderr.getvalue(), "Active events without a scene: 2\n")
        (self.root / f"first/review/event/map/{FIRST + 1}.webp").unlink()  # B is gone from the second data
        self.main(self.data([location("A")], name="second-data"), inventory, "second", "--previous",
                  str(self.root / "first/manifest.json"), "--diff-threshold", "1")
        self.assertEqual(self.stderr.getvalue(), "Previous images that are missing: 1\n")

    def test_ids_the_inventory_no_longer_lists_are_printed(self):
        data = self.data([location("A"), location("B")])
        self.main(data, [registered(FIRST), registered(FIRST + 1, "B")], "first")
        self.stderr.seek(0)
        self.stderr.truncate()
        self.main(data, [registered(FIRST)], "second", "--previous", str(self.root / "first/manifest.json"),
                  "--diff-threshold", "1")
        self.assertIn(f"Ids of the previous run that this inventory does not list: {FIRST + 1}\n", self.stderr.getvalue())

    def test_the_help_gives_the_threshold_s_range(self):
        out = io.StringIO()
        with redirect_stdout(out), self.assertRaises(SystemExit):
            make_maps.main(["--help"])
        self.assertIn("(0 up to below 255)", " ".join(out.getvalue().split()))

    def test_a_failed_regression_exits_one_and_prints_its_reasons(self):
        bad = {"mapMean": 1, "worst": [], "passed": False, "reasons": ["too bad", "too late"], "cells": []}
        good = bad | {"passed": True, "reasons": []}
        self.regression = {"passed": False, "screens": {"15": good, "16": bad}, "held": [], "skipped": False}
        self.assertEqual(self.main(self.data(), [registered(FIRST)]), 1)
        self.assertEqual(self.stderr.getvalue(), "Screen 16: too bad\nScreen 16: too late\n")
        printed = json.loads(self.stdout.getvalue())
        self.assertEqual((printed["liveData"], printed["screenRegression"]), (True, False))
        self.assertTrue((self.root / "out/manifest.json").is_file())

    def test_a_run_that_compared_no_screen_exits_one(self):
        held = [{"screen": 15, "reason": "no baseline"}, {"screen": 17, "reason": "no baseline"}]
        self.regression = {"passed": False, "screens": {}, "held": held, "skipped": False}
        self.assertEqual(self.main(self.data(), [registered(FIRST)]), 1)
        self.assertEqual(self.stderr.getvalue(), "Screens held back: 15, 17\nNo screen was compared with its baseline\n")
        self.regression = {"passed": None, "skipped": True}
        self.assertEqual(self.main(self.data(name="again"), [registered(FIRST)], "skipped"), 0)
        self.assertEqual(self.stderr.getvalue(), "")

    def test_every_option_reaches_the_build(self):
        data = self.data([location("A"), location("B")])
        inventory = [registered(FIRST), registered(FIRST + 1, "B")]
        self.main(data, inventory, "first")
        code = self.main(data, inventory, "second", "--id", str(FIRST), "--previous", str(self.root / "first/manifest.json"),
                         "--diff-threshold", "0.5", "--rebase", str(FIRST), "--skip-regression")
        self.assertEqual(code, 0)
        manifest = json.loads((self.root / "second/manifest.json").read_text())
        self.assertEqual([(item["id"], item["rebased"]) for item in manifest["items"]], [(FIRST, True)])
        self.assertEqual(manifest["previous"],
                         {"manifest": str((self.root / "first/manifest.json").resolve()), "diffThreshold": 0.5})
        self.assertEqual(manifest["checks"]["screenRegression"], {"passed": None, "skipped": True})
        first = json.loads((self.root / "first/manifest.json").read_text())
        self.assertEqual(first["checks"]["screenRegression"], REGRESSED)

    def test_a_relative_previous_manifest_gives_the_renderer_absolute_paths(self):
        data = self.data()
        self.main(data, [registered(FIRST)], "first")
        with chdir(self.root):
            self.main(data, [registered(FIRST)], "second", "--previous", "first/manifest.json", "--diff-threshold", "1")
        job, = self.jobs
        self.assertTrue(Path(job["previous"]).is_absolute())
        self.assertEqual(Path(job["previous"]).resolve(),
                         self.root / f"first/review/event/map/{FIRST}.webp")
        self.assertEqual(json.loads((self.root / "second/manifest.json").read_text())["previous"]["manifest"],
                         str(self.root / "first/manifest.json"))

    def test_an_existing_output_is_never_overwritten(self):
        data = self.data()
        self.main(data, [registered(FIRST)])
        before = (self.root / "out/manifest.json").read_bytes()
        self.assertEqual(self.main(data, [registered(FIRST)]), 0)  # the same result again
        self.approve(self.item(json.loads(before))["hits"][:1])
        with self.assertRaises(FileExistsError):
            self.main(data, [registered(FIRST)])
        self.assertEqual((self.root / "out/manifest.json").read_bytes(), before)


class PublishTest(unittest.TestCase):
    def test_publish_refuses_a_different_existing_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            out = base / "result"
            out.mkdir()
            for content in (b"first", b"first", b"changed"):
                stage = base / content.decode()
                stage.mkdir()
                (stage / "manifest.json").write_bytes(content)
                if content == b"changed":
                    with self.assertRaises(FileExistsError):
                        publish(stage, out)
                else:
                    publish(stage, out)
            self.assertEqual((out / "manifest.json").read_bytes(), b"first")

    def test_publish_refuses_an_output_with_other_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            for name, extra in (("out", "stale.webp"), ("stage", "new.webp")):
                (base / name).mkdir()
                (base / name / "manifest.json").write_bytes(b"same")
                (base / name / extra).write_bytes(b"x")
            with self.assertRaises(FileExistsError):
                publish(base / "stage", base / "out")
            self.assertEqual(sorted(path.name for path in (base / "out").iterdir()), ["manifest.json", "stale.webp"])


class InventoryTest(unittest.TestCase):
    def test_a_file_that_is_not_an_inventory_or_a_run_manifest_says_so(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "inventory.json"
            cases = [({"15000007": {"id": 15000007}}, "is not an inventory"), (5, "is not an inventory .*: it holds a int"),
                     ([1], "is not an inventory"),
                     ([{"id": 15000007, "mapName": "x"}], "is not an inventory"),
                     ([registered(15000007, mode_id=None)], "modeId of 15000007 is null")]
            for rows, message in cases:
                path.write_text(json.dumps(rows))
                with self.subTest(rows=rows), self.assertRaisesRegex(ValueError, rf"^{path}.*{message}"):
                    make_maps.load_by_id(path)
            for document in ([], {"summary": {}}, {"items": None}, {"items": [1]}):
                path.write_text(json.dumps(document))
                with self.subTest(document=document), self.assertRaisesRegex(ValueError, rf"^{path} is not the manifest of a run"):
                    make_maps.Previous(path)

    def test_duplicate_or_malformed_inventory_rows_are_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "inventory.json"
            for rows in ([registered(1), registered(1)], [registered(0)], [registered("1")],
                         [registered(1, mode_id="20")]):
                path.write_text(json.dumps(rows))
                with self.subTest(rows=rows), self.assertRaisesRegex(ValueError, "Invalid or duplicate"):
                    make_maps.load_by_id(path)


if __name__ == "__main__":
    unittest.main()
