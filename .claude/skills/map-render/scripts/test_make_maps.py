import json
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

import make_maps
from layout import MissingBaseTheme
from make_maps import build, check_evidence, compare_screenshot, publish, review_screenshot


class BatchTest(unittest.TestCase):
    def setUp(self):
        self.layout = {"id": 10, "modeId": 45, "mode": "AirHockey", "rows": ["IW"],
                       "legend": {"I": "solid-wall", "W": "water"}, "objects": []}
        self.check = {"id": 10, "modeId": 45, "version": "70.648", "gridHash": "abc",
                      "sources": [{"origin": "game-screen", "reference": "in-game screenshot 2026-11-23"}], "scope": "rink and puck",
                      "unresolved": []}

    def test_new_version_and_rare_unchecked_map_require_review(self):
        self.assertEqual(check_evidence(self.layout, "70.648", "abc", self.check), [])
        self.assertTrue(check_evidence(self.layout, "70.649", "abc", self.check))
        self.assertTrue(check_evidence(self.layout, "70.648", "xyz", self.check))
        self.assertTrue(check_evidence(self.layout, "70.648", "abc", None))
        mirror = {"origin": "brawlify", "reference": "BrawlAPI imageUrl"}
        self.assertTrue(check_evidence(self.layout, "70.648", "abc", dict(self.check, sources=[mirror, mirror])))
        for origin in (None, "", "Brawlify", "brawlapi", "unrelated-site"):
            source = {"origin": origin, "reference": "https://cdn.brawlify.com/maps/regular/10.png"}
            self.assertTrue(check_evidence(self.layout, "70.648", "abc", dict(self.check, sources=[source])))
        self.assertTrue(check_evidence(self.layout, "70.648", "abc", dict(self.check, unresolved=["puck"])))

    def test_fandom_and_seemeta_never_count_as_independent(self):
        for source in ({"origin": "fandom", "reference": "Bottom Two-Map.png"},
                       {"origin": "SeeMeta", "reference": "map page"},
                       {"origin": "wiki", "reference": "https://static.wikia.nocookie.net/brawlstars/images/7/79/Bottom_Two-Map.png"},
                       {"origin": "other", "reference": "https://brawlstars.fandom.com/wiki/Bottom_Two"},
                       {"origin": "other", "reference": "https://img.seemeta.com/_/w:600/x.webp"}):
            self.assertTrue(check_evidence(self.layout, "70.648", "abc", dict(self.check, sources=[source])), source)
        screen = {"origin": "game-screen", "reference": ".assets/2026-11-24-map-audit/screens/1.webp"}
        self.assertEqual(check_evidence(self.layout, "70.648", "abc", dict(self.check, sources=[screen])), [])

    def test_screenshot_disagreement_preserves_csv_and_locates_cell(self):
        screen = dict(self.layout, rows=["II"])
        result = compare_screenshot(self.layout, screen)
        self.assertEqual(result[0]["cells"], [[1, 0]])
        self.assertEqual(self.layout["rows"], ["IW"])
        self.assertTrue(compare_screenshot(self.layout, dict(screen, rows=["I"])))

    def test_screen_checks_team_and_leaves_unreadable_terrain_to_screen_issues(self):
        layout = dict(self.layout, objects=[{"x": 0, "y": 0, "kind": "spawn", "team": "red"}])
        screen = dict(layout, rows=["?W"], legend={"?": "unknown", "W": "water"},
                      objects=[{"x": 0, "y": 0, "kind": "spawn", "team": "blue"}])
        self.assertEqual([i["kind"] for i in compare_screenshot(layout, screen)], ["screenshot-object-disagreement"])

    def test_publish_preserves_existing_output_and_allows_identical_repeat(self):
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

    def test_static_diagrams_are_not_counted_as_missing_game_objects(self):
        layout = dict(self.layout, objects=[
            {"x": 0, "y": 0, "kind": "basket-side", "placement": "court-marking"},
            {"x": 0, "y": 0, "kind": "ball", "placement": "preview-anchor"},
            {"x": 1, "y": 0, "kind": "ball", "code": "8"},
        ])
        screen = dict(self.layout, objects=[], metadata={"objectsComplete": True})
        issue, = compare_screenshot(layout, screen)
        self.assertEqual(issue["cells"], [[1, 0]])

    def test_goal_present_only_in_csv_records_its_coordinate(self):
        layout = dict(self.layout, objects=[{"x": 1, "y": 0, "kind": "tower"}])
        partial = dict(self.layout, objects=[], metadata={})
        self.assertEqual(compare_screenshot(layout, partial)[0]["kind"], "screenshot-object-unconfirmed")
        complete = dict(partial, metadata={"objectsComplete": True})
        issue, = compare_screenshot(layout, complete)
        self.assertEqual((issue["kind"], issue["cells"]), ("screenshot-object-disagreement", [[1, 0]]))

    def test_confirmed_screenshot_binds_objects_and_never_clears_unknown_cells(self):
        screen = dict(self.layout, version="70.648", source="first capture", imageSha256="a" * 64,
                      metadata={"objectsComplete": True}, issues=[{"kind": "screenshot-review"}])
        review_screenshot(screen, None, [])
        self.assertTrue(screen["issues"])
        check = dict(self.check, confirmedScreenshot=screen["screenshotLayoutHash"],
                     sources=[{"origin": "game-screen", "reference": "second capture", "sha256": "b" * 64}])
        for ref, digest in (("./first capture", "b" * 64), ("renamed.png", "a" * 64), ("second.png", "")):
            duplicate = {"origin": "game-screen", "reference": ref, "sha256": digest}
            review_screenshot(screen, dict(check, sources=[duplicate]), [])
            self.assertTrue(screen["issues"])
        review_screenshot(screen, check, [])
        self.assertFalse(screen["issues"])
        screen["objects"] = [{"x": 0, "y": 0, "kind": "tower"}]
        screen["issues"] = [{"kind": "screenshot-review"}, {"kind": "unknown-tile"}]
        review_screenshot(screen, check, [])
        self.assertEqual(len(screen["issues"]), 2)
        review_screenshot(screen, dict(check, confirmedScreenshot=screen["screenshotLayoutHash"]), [])
        self.assertEqual(screen["issues"], [{"kind": "unknown-tile"}])




class MissingBaseThemeTest(unittest.TestCase):
    def build_items(self, layout_extra):
        class Data:
            def layout(self, event):
                return {"id": 1, "modeId": 0, "mode": "Showdown", "map": "M", "environment": "Rink",
                        "rows": ["."], "legend": {}, "objects": [], "issues": [], "metadata": {}, **layout_extra}

        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            inventory = root / "inventory.json"
            inventory.write_text(json.dumps([{"id": 1, "modeId": 0, "mapName": "A"}]))
            args = types.SimpleNamespace(inventory=inventory, id=None, checks=None, data=root, provenance=root,
                                         screenshots=None)
            stage, work = root / "stage", root / "work"
            stage.mkdir()
            work.mkdir()
            reply = {"width": 1, "height": 1, "crop": {"left": 0, "top": 0, "width": 1, "height": 1}, "theme": "t", "appearance": "a", "issues": []}

            def fake_renderer(jobs, directory):
                for job in jobs:
                    Path(job["output"]).write_bytes(b"webp")
                return {job["output"]: reply for job in jobs}

            with mock.patch.object(make_maps, "checked_data", return_value=(Data(), {"gameVersion": "70.648"})), \
                    mock.patch.object(make_maps, "run_renderer", fake_renderer):
                build(args, stage, work)
            return json.loads((stage / "manifest.json").read_text())["items"][0]

    def test_a_rendered_layout_without_a_base_theme_goes_to_review(self):
        item = self.build_items({})
        self.assertEqual(item["status"], "review")
        self.assertIn({"kind": "missing-base-theme", "reason": "Screenshot-only layout has no base theme"}, item["issues"])

    def test_a_rendered_layout_with_a_base_theme_has_no_such_issue(self):
        item = self.build_items({"baseTheme": "Default", "baseThemeStep": 4})
        self.assertNotIn("missing-base-theme", [i["kind"] for i in item["issues"]])

    def test_build_records_the_event_as_missing_and_keeps_going(self):
        class Data:
            def layout(self, event):
                if event["id"] == 2:
                    raise MissingBaseTheme("No base theme for event 2")
                return {"id": 1, "modeId": 0, "mode": "Showdown", "map": "M", "environment": "Rink",
                        "rows": ["."], "legend": {}, "objects": [], "issues": [], "metadata": {}}

        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            inventory = root / "inventory.json"
            inventory.write_text(json.dumps([{"id": 1, "modeId": 0, "mapName": "A"},
                                             {"id": 2, "modeId": 0, "mapName": "B"}]))
            args = types.SimpleNamespace(inventory=inventory, id=None, checks=None, data=root, provenance=root,
                                         screenshots=None)
            stage, work = root / "stage", root / "work"
            stage.mkdir()
            work.mkdir()
            reply = {"width": 1, "height": 1, "crop": {"left": 0, "top": 0, "width": 1, "height": 1}, "theme": "t", "appearance": "a", "issues": []}

            def fake_renderer(jobs, directory):
                for job in jobs:
                    Path(job["output"]).write_bytes(b"webp")
                return {job["output"]: reply for job in jobs}

            with mock.patch.object(make_maps, "checked_data", return_value=(Data(), {"gameVersion": "70.648"})), \
                    mock.patch.object(make_maps, "run_renderer", fake_renderer):
                summary = build(args, stage, work)
            items = {item["id"]: item for item in json.loads((stage / "manifest.json").read_text())["items"]}
        self.assertEqual(summary["missing"], 1)
        self.assertEqual(items[2]["status"], "missing")
        self.assertEqual(items[2]["issues"][0]["kind"], "missing-base-theme")
        self.assertEqual(items[2]["issues"][0]["reason"], "No base theme for event 2. Run base_theme.py")
        self.assertIn(items[1]["status"], {"ready", "review"})
        self.assertEqual(items[1]["crop"], {"left": 0, "top": 0, "width": 1, "height": 1})


if __name__ == "__main__":
    unittest.main()
