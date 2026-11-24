import csv
import json
import tempfile
import unittest
from pathlib import Path

from layout import GameData

THEME_COLUMNS = ("Name TileSetPrefix MapPreviewBGColorRed MapPreviewBGColorGreen MapPreviewBGColorBlue "
                 "MapPreviewBallExportName MapPreviewGoal1ExportName MapPreviewGemGrabSpawnHoleExportName")


class LayoutTest(unittest.TestCase):
    def fixture(self, rows, modes, metadata=None, spawn_rows=(), tiles=None, omit_tile_column=None,
                themes=None, theme="Rink"):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        directory = Path(folder.name)

        def table(name, headers, data):
            with (directory / (name + ".csv")).open("w", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(headers.split())
                writer.writerow(["string"] * len(headers.split()))
                writer.writerows(data)

        table("locations", "Name LocationTheme GameModeVariation Map",
              [(str(i), theme, mode, "Shared") for i, mode in enumerate(modes)])
        table("maps", "Map Data MetaData",
              [("Shared" if y == 0 else "", row, json.dumps(metadata) if y == 0 and metadata else "")
               for y, row in enumerate(rows)])
        columns = ("Name TileCode BlocksMovement BlocksProjectiles IsDestructible IsDestructibleNormalWeapon "
                   "IsDestructibleOvertime IsForest IsBouncer StatusEffect Damage Health RespawnSeconds "
                   "CollisionMargin BaseExportName").split()
        if omit_tile_column:
            columns.remove(omit_tile_column)
        if tiles is None:
            tiles = [("Open", ".", "", ""), ("SpawnPoint1", ".", "", ""), ("Indestructible", "I", "", "")]
        records = []
        for name, code, destructible, model in tiles:
            record = {"Name": name, "TileCode": code, "IsDestructible": destructible, "BaseExportName": model}
            if name in {"Wall1", "Indestructible"}:
                record.update(BlocksMovement="true", BlocksProjectiles="true", IsDestructibleOvertime="true")
            records.append([record.get(col, "") for col in columns])
        table("tiles", " ".join(columns), records)
        table("game_mode_variations", "Name Variation ModeHasSecondaryRespawnPoints",
              [(mode, i, "TRUE" if mode == "AirHockey" else "") for i, mode in enumerate(modes)])
        table("map_spawn_points", "Name Map Code Character InterestPoint CampPool SpawnAllCampPoints",
              spawn_rows)
        table("location_themes", THEME_COLUMNS, [("Rink",) + ("",) * 7] if themes is None else themes)
        return GameData(directory)

    def event(self, data, index=0):
        return data.layout({"id": 15000000 + index, "modeId": index})

    def test_layout_carries_the_current_theme_and_its_tile_set(self):
        themes = [("Hub", "hub_", "158", "85", "113", "icon_hud_brawl_ball", "brawl_ball_goal_red", "hub_spawn_hole")]
        layout = self.event(self.fixture(["1234"], ["Showdown"], themes=themes, theme="Hub"))
        self.assertEqual(layout["environment"], "Hub")
        self.assertEqual(layout["themeArt"], {"tileSet": "hub_", "floor": [158, 85, 113], "ball": "classic",
                                              "goal": "classic", "gemSpawn": "hub_spawn_hole"})
        self.assertNotIn("baseTheme", layout)
        self.assertNotIn("baseThemeStep", layout)

    def test_blank_theme_cells_mean_the_default_tile_set_and_classic_art(self):
        layout = self.event(self.fixture(["1234"], ["Showdown"]))
        self.assertEqual(layout["themeArt"], {"tileSet": "", "floor": None, "ball": "classic",
                                              "goal": "classic", "gemSpawn": "spawn_hole"})

    def test_partial_colour_and_airhockey_ball(self):
        themes = [("Rink", "airhockey_", "131", "", "235", "icon_hud_brawl_ball_airhockey",
                   "brawl_ball_goal_football_red", "airhockey_spawn_hole")]
        art = self.event(self.fixture(["1234"], ["Showdown"], themes=themes))["themeArt"]
        self.assertEqual((art["floor"], art["ball"], art["goal"]), (None, "airhockey", "football"))

    def test_a_colour_value_beyond_255_leaves_the_floor_empty(self):
        def floor(red, green, blue):
            themes = [("Rink", "", red, green, blue, "", "", "")]
            return self.event(self.fixture(["1234"], ["Showdown"], themes=themes))["themeArt"]["floor"]

        self.assertEqual(floor("255", "0", "17"), [255, 0, 17])
        self.assertIsNone(floor("256", "0", "17"))
        self.assertIsNone(floor("17", "0", "1000"))

    def test_theme_missing_from_the_theme_table_is_an_error(self):
        data = self.fixture(["1234"], ["Showdown"], themes=[("Other",) + ("",) * 7])
        with self.assertRaisesRegex(ValueError, "Theme Rink is missing from location_themes.csv"):
            self.event(data)

    def test_one_grid_has_distinct_solo_duo_trio_starts(self):
        data = self.fixture(["1234"], ["Showdown", "DuoShowdown", "TrioShowdown"])
        for index in range(3):
            layout = self.event(data, index)
            self.assertEqual([(o["x"], o["y"]) for o in layout["objects"] if o["kind"] == "spawn"],
                             [(index, 0)])
            self.assertEqual([o["x"] for o in layout["objects"] if o["kind"] == "crate-spawn"], [3])
        with self.assertRaises(KeyError):
            self.event(data, -1)

    def test_arena_cells_and_metadata_survive_on_separate_layers(self):
        metadata = {"data": [{"x": 3, "y": 1, "ob": True}, {"x": 0, "y": 0, "ob": False},
                             {"x": 1, "y": 0, "new": 4}]}
        data = self.fixture(["<>+-", "98?I"], ["Arena"], metadata)
        layout = self.event(data)
        self.assertEqual(layout["metadata"], metadata)
        self.assertEqual(layout["legend"]["I"], "solid-wall")
        objects = [(o["kind"], o["x"], o["y"], o.get("team")) for o in layout["objects"]]
        self.assertIn(("base", 0, 0, "blue"), objects)
        self.assertIn(("tower", 3, 0, "red"), objects)
        self.assertIn(("out-of-bounds", 3, 1, None), objects)
        self.assertNotIn(("out-of-bounds", 0, 0, None), objects)
        issues = {(i["kind"], i.get("x"), i.get("y")) for i in layout["issues"]}
        self.assertIn(("unknown-metadata", 1, 0), issues)
        self.assertIn(("unknown-tile", 2, 1), issues)

    def test_map_specific_spawns_override_the_same_number_in_other_modes(self):
        data = self.fixture(["1267"], ["LargeShowdown"], spawn_rows=[
            ("CreepLarge", "Shared", "6", "LargeShowdownMeleeEnemy", "", "", ""),
            ("Unseen", "Shared", "7", "BrandNewCreature", "", "", ""),
        ])
        layout = self.event(data)
        self.assertTrue(any(o["kind"] == "creep-spawn" and o["x"] == 2 for o in layout["objects"]))
        self.assertTrue(any(i.get("x") == 3 and i.get("y") == 0 for i in layout["issues"]))

    def test_takedown_does_not_turn_random_power_cubes_into_showdown_boxes(self):
        layout = self.event(self.fixture(["148"], ["Takedown"]))
        self.assertFalse(any(o["kind"] == "crate-spawn" for o in layout["objects"]))
        self.assertTrue(any(i.get("x") == 1 and i.get("y") == 0 for i in layout["issues"]))

    def test_goal_anchors_and_one_cell_objects_follow_csv_mode(self):
        data = self.fixture(["1.2", "687", "..."], ["AirHockey", "Heist", "BrandNew"])
        hockey = self.event(data)
        self.assertEqual([(o["kind"], o["x"]) for o in hockey["objects"] if o["kind"] == "puck"],
                         [("puck", 1)])
        self.assertEqual({(o["team"], o["x"]) for o in hockey["objects"] if o["kind"] == "goal"},
                         {("blue", 0), ("red", 2)})
        heist = self.event(data, 1)
        self.assertTrue(any(o["kind"] == "safe" and o["x"] == 1 for o in heist["objects"]))
        self.assertTrue(any(i["kind"] == "missing-objective" for i in heist["issues"]))
        self.assertTrue(any(i["kind"] == "unknown-mode" for i in self.event(data, 2)["issues"]))

    def test_implicit_center_has_evidence_and_unlocated_baskets_need_review(self):
        data = self.fixture(["1.2", "...", "..."], ["GemGrab", "BasketBrawl"])
        gem = self.event(data)
        self.assertTrue(any(o["kind"] == "gem-mine" and (o["x"], o["y"]) == (1, 1)
                            and o.get("source") for o in gem["objects"]))
        self.assertTrue(any(i["kind"] == "missing-objective" for i in self.event(data, 1)["issues"]))

    def test_unverified_paint_regions_remain_in_metadata_without_coloring_the_ground(self):
        metadata = {"data": [{"x": 0, "y": 0, "c": 0}, {"x": 1, "y": 0, "c": 1}, {"x": 2, "y": 0, "c": 2}]}
        layout = self.event(self.fixture(["1I8", "2.."], ["PaintBall"], metadata))
        self.assertEqual(layout["metadata"], metadata)
        self.assertFalse(any(o["kind"] == "paint" for o in layout["objects"]))
        self.assertEqual([(i["x"], i["y"]) for i in layout["issues"] if i["kind"] == "unknown-metadata"], [(2, 0)])
        self.assertEqual(len([i for i in layout["issues"] if i["kind"] == "unverified-objective"]), 1)

    def test_trophy_escape_exits_keep_unknown_spawn_markers_separate(self):
        layout = self.event(self.fixture(["18g", ".8."], ["Extraction"]))
        self.assertEqual([(o["x"], o["y"]) for o in layout["objects"] if o["kind"] == "exit"], [(1, 0), (1, 1)])
        self.assertTrue(any(i["kind"] == "unknown-tile" and i["code"] == "g" for i in layout["issues"]))

    def test_two_team_objectives_use_separate_spawn_sides(self):
        for mode in ("CTF", "Payload"):
            data = self.fixture(["1.8....8.2"], [mode])
            objectives = [o for o in self.event(data)["objects"] if o.get("code") == "8"]
            self.assertEqual([o.get("team") for o in objectives], ["blue", "red"])
            data = self.fixture(["1...", "8..8", "2..."], [mode])
            self.assertTrue(all("team" not in o for o in self.event(data)["objects"] if o.get("code") == "8"))

    def test_5v5_preview_anchor_is_grid_specific_and_never_overrides_a_ball(self):
        rows = ["." * 60] * 60
        data = self.fixture(rows, ["BrawlBall5v5"])
        self.assertFalse(any(o["kind"] == "ball" for o in self.event(data)["objects"]))
        event_id = "15000000"
        data.center_anchors[event_id] = ["BrawlBall5v5", self.event(data)["gridHash"]]
        ball, = [o for o in self.event(data)["objects"] if o["kind"] == "ball"]
        self.assertEqual((ball["x"], ball["y"], ball["drawOffset"]), (29, 29, {"x": .5, "y": -.4}))
        self.assertEqual(ball["placement"], "preview-anchor")
        rows[10] = rows[10][:8] + "8" + rows[10][9:]
        data.maps["Shared"] = rows
        data.center_anchors[event_id] = ["BrawlBall5v5", self.event(data)["gridHash"]]
        explicit, = [o for o in self.event(data)["objects"] if o["kind"] == "ball"]
        self.assertEqual((explicit["x"], explicit["y"], explicit.get("placement")), (8, 10, None))

    def test_reviewed_basket_court_has_markings_and_retains_moving_hoop_uncertainty(self):
        data = self.fixture(["." * 21] * 33, ["BasketBrawl"])
        layout = self.event(data)
        self.assertFalse(any(o["kind"] == "basket-side" for o in layout["objects"]))
        data.center_anchors[str(layout["id"])] = ["BasketBrawl", layout["gridHash"]]
        layout = self.event(data)
        sides = [o for o in layout["objects"] if o["kind"] == "basket-side"]
        self.assertEqual([(o["team"], o["x"], o["y"], o["placement"]) for o in sides],
                         [("blue", 0, 16, "court-marking"), ("red", 20, 16, "court-marking")])
        self.assertTrue(any("moving hoops" in i["reason"] for i in layout["issues"]))

    def test_changed_wall_rules_and_reused_codes_are_held_at_their_cells(self):
        tiles = [("Open", ".", "", ""), ("Wall1", "M", "false", "old-model"),
                 ("Indestructible", "I", "", "old-model"), ("NewTerrain", "I", "", "")]
        data = self.fixture(["1M2I", ".M.."], ["TagTeam"], tiles=tiles)
        self.assertEqual({(i["x"], i["y"]) for i in self.event(data)["issues"] if i["kind"] == "changed-tile"},
                         {(1, 0), (1, 1), (3, 0)})
        cosmetic = [("Open", ".", "", ""), ("Wall1", "M", "true", "fresh-model")]
        data = self.fixture(["1M2"], ["TagTeam"], tiles=cosmetic)
        self.assertEqual(self.event(data)["issues"], [])

    def test_missing_functional_tile_column_is_a_schema_error(self):
        for column in ["IsDestructible", "BlocksProjectiles", "StatusEffect"]:
            with self.subTest(column=column), self.assertRaisesRegex(ValueError, column):
                self.fixture(["1I2"], ["TagTeam"], omit_tile_column=column)

    def test_required_team_anchors_do_not_cancel_each_other_out(self):
        data = self.fixture(["1122", "<<++", "++98"], ["Arena"])
        issues = self.event(data)["issues"]
        self.assertTrue(any("red base" in i["reason"] for i in issues))
        self.assertTrue(any("red tower" in i["reason"] for i in issues))

    def test_mode_mismatch_and_new_mode_hold_even_on_familiar_ground(self):
        data = self.fixture(["1.2"], ["BrandNew", "TagTeam"])
        self.assertTrue(any(i["kind"] == "unknown-mode" for i in self.event(data)["issues"]))
        wrong_id = data.layout({"id": 15000001, "modeId": 999})
        self.assertTrue(any(i["kind"] == "mode-mismatch" for i in wrong_id["issues"]))


if __name__ == "__main__":
    unittest.main()
