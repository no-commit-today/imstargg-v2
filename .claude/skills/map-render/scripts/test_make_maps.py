import json
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

from upload_maps import plan_uploads

import make_maps
from make_maps import build, check_evidence, compare_screenshot, make_layout, publish, review_screenshot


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




class ThemeTest(unittest.TestCase):
    def build_items(self, layout_extra, issues=()):
        class Data:
            def layout(self, event):
                return {"id": 1, "modeId": 0, "mode": "Showdown", "map": "M", "environment": "Rink",
                        "rows": ["."], "legend": {}, "objects": [], "issues": [], "metadata": {},
                        "source": "screen.png", **layout_extra}

        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            inventory = root / "inventory.json"
            inventory.write_text(json.dumps([{"id": 1, "modeId": 0, "mapName": "A"}]))
            args = types.SimpleNamespace(inventory=inventory, id=None, checks=None, data=root, provenance=root,
                                         screenshots=None)
            stage, work = root / "stage", root / "work"
            stage.mkdir()
            work.mkdir()
            reply = {"width": 1, "height": 1, "crop": {"left": 0, "top": 0, "width": 1, "height": 1}, "theme": "t", "appearance": "a", "issues": list(issues)}

            def fake_renderer(jobs, directory):
                for job in jobs:
                    Path(job["output"]).write_bytes(b"webp")
                return {job["output"]: reply for job in jobs}

            with mock.patch.object(make_maps, "checked_data", return_value=(Data(), {"gameVersion": "70.648"})), \
                    mock.patch.object(make_maps, "run_renderer", fake_renderer):
                build(args, stage, work)
            return json.loads((stage / "manifest.json").read_text())["items"][0]

    def build_three(self, fail, error):
        class Data:
            def layout(self, event):
                if event["id"] == fail:
                    raise error
                return {"id": event["id"], "modeId": 0, "mode": "Showdown", "map": "M", "environment": "Rink",
                        "rows": ["."], "legend": {}, "objects": [], "issues": [], "metadata": {}}

        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            inventory = root / "inventory.json"
            inventory.write_text(json.dumps([{"id": i, "modeId": 0, "mapName": name} for i, name in ((1, "A"), (2, "B"), (3, "C"))]))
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
            return {item["id"]: item for item in json.loads((stage / "manifest.json").read_text())["items"]}

    def test_a_screenshot_only_layout_always_goes_to_review(self):
        item = self.build_items({"imageSha256": "0" * 64, "version": "70.648"})
        self.assertEqual(item["status"], "review")
        self.assertIn({"kind": "screenshot-only", "reason": "Layout read from a screenshot alone"}, item["issues"])

    def test_a_csv_layout_has_no_such_issue_and_records_its_tile_set(self):
        item = self.build_items({"themeArt": {"tileSet": "hub_", "floor": [158, 85, 113]}})
        self.assertNotIn("screenshot-only", [issue["kind"] for issue in item["issues"]])
        self.assertEqual(item["tileSet"], "hub_")

    def test_a_theme_missing_from_the_table_is_an_input_error_and_the_run_continues(self):
        # event 2's layout() raises ValueError("Theme Ghost is missing from location_themes.csv"); events 1 and 3 render
        items = self.build_three(fail=2, error=ValueError("Theme Ghost is missing from location_themes.csv"))
        self.assertEqual([item["status"] for item in items.values()], ["ready", "error", "ready"])
        self.assertEqual(items[2]["issues"], [{"kind": "input-error",
                                               "reason": "Theme Ghost is missing from location_themes.csv"}])


    def screenshot_only_layout(self, environment):
        class Data:
            theme_art = {"Hub": {"tileSet": "hub_", "floor": [158, 85, 113], "ball": "classic", "goal": "classic",
                                 "gemSpawn": "spawn_hole"}}

            def layout(self, event):
                raise KeyError("no game map")

        screen = {"id": 7, "modeId": 0, "environment": environment, "rows": ["."], "issues": []}
        done = types.SimpleNamespace(returncode=0, stdout=json.dumps(screen), stderr="")
        with tempfile.TemporaryDirectory() as folder:
            (Path(folder) / "7.json").write_text("{}")
            with mock.patch.object(make_maps.subprocess, "run", return_value=done):
                layout, missing = make_layout({"id": 7, "modeId": 0}, Data(), Path(folder))
        self.assertIsNone(missing)
        return layout

    def test_a_screenshot_only_layout_takes_the_theme_art_of_a_known_environment(self):
        layout = self.screenshot_only_layout("Hub")
        self.assertEqual(layout["themeArt"]["tileSet"], "hub_")
        self.assertEqual(layout["themeArt"]["floor"], [158, 85, 113])

    def test_a_screenshot_only_layout_of_an_unknown_environment_has_no_theme_art(self):
        self.assertNotIn("themeArt", self.screenshot_only_layout("unknown"))

    def test_a_renderer_issue_without_tile_art_makes_the_map_a_review_that_the_uploader_refuses(self):
        issue = {"kind": "missing-tile-art", "reason": "No art for tile set puzzleworld_"}
        item = self.build_items({"themeArt": {"tileSet": "puzzleworld_", "floor": [68, 70, 154]}}, issues=[issue])
        self.assertEqual(item["status"], "review")
        self.assertTrue(item["file"].startswith("review/"))
        self.assertIn(issue, item["issues"])
        with self.assertRaisesRegex(ValueError, r"Ids without tile art: \[1\]"):
            plan_uploads({"items": [item]}, [1])

if __name__ == "__main__":
    unittest.main()
