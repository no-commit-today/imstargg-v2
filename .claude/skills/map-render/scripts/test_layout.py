import csv
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import fixtures
from layout import GameData, event_rows

SCRIPT = Path(__file__).with_name("layout.py")


class LayoutTest(unittest.TestCase):
    def fixture(self, rows, modes, metadata=None, spawn_rows=(), tiles=None, omit_tile_column=None,
                themes=None, theme="Rink", location_columns=(), **extra):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        locations = [{"Name": str(i), "LocationTheme": theme, "GameModeVariation": mode, "Map": "Shared",
                      **(location_columns[i] if i < len(location_columns) else {})}
                     for i, mode in enumerate(modes)]
        maps = {"Shared": rows, **extra.pop("maps", {})}
        directory = fixtures.write_tables(folder.name, maps=maps, locations=locations, themes=themes, tiles=tiles,
                                          spawns=spawn_rows, metadata={"Shared": metadata}, **extra)
        if omit_tile_column:
            lines = (directory / "tiles.csv").read_text().splitlines()
            index = lines[0].split(",").index(omit_tile_column)
            (directory / "tiles.csv").write_text("\n".join(
                ",".join(cell for i, cell in enumerate(line.split(",")) if i != index) for line in lines))
        return GameData(directory)

    def event(self, data, index=0):
        return data.layout({"id": 15000000 + index, "modeId": index})

    def test_layout_carries_the_current_theme_and_its_tile_set(self):
        themes = [{"Name": "Hub", "TileSetPrefix": "hub_", "MapPreviewBGColorRed": "158", "MapPreviewBGColorGreen": "85",
                   "MapPreviewBGColorBlue": "113", "MapPreviewBallExportName": "icon_hud_brawl_ball",
                   "MapPreviewGoal1ExportName": "brawl_ball_goal_red",
                   "MapPreviewGemGrabSpawnHoleExportName": "hub_spawn_hole"}]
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
        themes = [{"Name": "Rink", "TileSetPrefix": "airhockey_", "MapPreviewBGColorRed": "131",
                   "MapPreviewBGColorBlue": "235", "MapPreviewBallExportName": "icon_hud_brawl_ball_airhockey",
                   "MapPreviewGoal1ExportName": "brawl_ball_goal_football_red",
                   "MapPreviewGemGrabSpawnHoleExportName": "airhockey_spawn_hole"}]
        art = self.event(self.fixture(["1234"], ["Showdown"], themes=themes))["themeArt"]
        self.assertEqual((art["floor"], art["ball"], art["goal"]), (None, "airhockey", "football"))

    def test_a_colour_value_beyond_255_leaves_the_floor_empty(self):
        def floor(red, green, blue):
            themes = [{"Name": "Rink", "MapPreviewBGColorRed": red, "MapPreviewBGColorGreen": green,
                       "MapPreviewBGColorBlue": blue}]
            return self.event(self.fixture(["1234"], ["Showdown"], themes=themes))["themeArt"]["floor"]

        self.assertEqual(floor("255", "0", "17"), [255, 0, 17])
        self.assertIsNone(floor("256", "0", "17"))
        self.assertIsNone(floor("17", "0", "1000"))

    def test_theme_missing_from_the_theme_table_is_an_error(self):
        data = self.fixture(["1234"], ["Showdown"], themes=[{"Name": "Other"}])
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
        self.assertTrue(any(i["kind"] == "unknown-mode" for i in self.event(data, 2)["issues"]))

    def test_unverified_paint_regions_remain_in_metadata_without_coloring_the_ground(self):
        metadata = {"data": [{"x": 0, "y": 0, "c": 0}, {"x": 1, "y": 0, "c": 1}, {"x": 2, "y": 0, "c": 2}]}
        layout = self.event(self.fixture(["1I8", "2.."], ["PaintBall"], metadata))
        self.assertEqual(layout["metadata"], metadata)
        self.assertFalse(any(o["kind"] == "paint" for o in layout["objects"]))
        self.assertEqual([(i["x"], i["y"]) for i in layout["issues"] if i["kind"] == "unknown-metadata"], [(2, 0)])

    def test_trophy_escape_exits_keep_unknown_spawn_markers_separate(self):
        layout = self.event(self.fixture(["18g", ".8."], ["Extraction"]))
        self.assertEqual([(o["x"], o["y"]) for o in layout["objects"] if o["kind"] == "exit"], [(1, 0), (1, 1)])
        self.assertTrue(any(i["kind"] == "unknown-tile" and i["code"] == "g" for i in layout["issues"]))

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

    @staticmethod
    def edit_table(directory, table, edit):
        """Rewrite one written table: edit(rows) gets and returns the rows, header first."""
        path = directory / f"{table}.csv"
        with path.open(encoding="utf-8", newline="") as stream:
            rows = list(csv.reader(stream))
        with path.open("w", encoding="utf-8", newline="") as stream:
            csv.writer(stream).writerows(edit(rows))

    def test_every_column_the_scenes_read_is_required(self):
        columns = {
            "locations": ["Name", "Map", "LocationTheme", "GameModeVariation", "Disabled", "TID",
                          "TileTheme1", "TileTheme2", "TileTheme3", "TileTheme4"],
            "game_mode_variations": ["Name", "Variation", "TeamCount", "TeamSize"],
            "location_themes": ["Name", "TileSetPrefix", "Island", "MapPreviewBGColorRed", "MapPreviewBGColorGreen",
                                "MapPreviewBGColorBlue", "MapPreviewGemGrabSpawnHoleExportName", "MapPreviewBallExportName",
                                "MapPreviewGoal1ExportName", "MapPreviewGoal2ExportName", "MapPreviewSafeExportName"],
            "maps": ["Map", "Data", "MetaData"],
        }
        location = {"Name": "a", "LocationTheme": "Rink", "GameModeVariation": "Knockout", "Map": "M"}
        for table, names in columns.items():
            for column in names:
                with self.subTest(table=table, column=column), tempfile.TemporaryDirectory() as folder:
                    directory = fixtures.write_tables(folder, maps={"M": ["."]}, locations=[location])
                    GameData(directory)
                    self.edit_table(directory, table, lambda rows: [
                        [cell for name, cell in zip(rows[0], row) if name != column] for row in rows])
                    with self.assertRaisesRegex(ValueError, rf"^{table}\.csv is missing required columns: {column}$"):
                        GameData(directory)

    def test_a_changed_tile_value_is_held_at_its_cell(self):
        names = {"S": "Snow", "x": "Damage", "M": "Wall1", "F": "Forest", "W": "Water"}
        for column, code, value in (("StatusEffect", "S", ""), ("Damage", "x", "200"), ("Health", "M", "100"),
                                    ("RespawnSeconds", "F", "5"), ("CollisionMargin", "W", "0.5")):
            with self.subTest(column), tempfile.TemporaryDirectory() as folder:
                directory = fixtures.write_tables(folder, maps={"M": [f".{code}"]}, locations=[
                    {"Name": "a", "LocationTheme": "Rink", "GameModeVariation": "Knockout", "Map": "M"}])

                def change(rows):
                    at = rows[0].index(column)
                    return [row[:at] + [value] + row[at + 1:] if row[:2] == [names[code], code] else row for row in rows]
                self.edit_table(directory, "tiles", change)
                issues = GameData(directory).layout({"id": 15000000, "modeId": 0})["issues"]
                self.assertEqual([(i["kind"], i["code"], i["x"], i["y"]) for i in issues], [("changed-tile", code, 1, 0)])
                self.assertIn(column, issues[0]["reason"])

    def test_mode_mismatch_and_new_mode_hold_even_on_familiar_ground(self):
        data = self.fixture(["1.2"], ["BrandNew", "TagTeam"])
        self.assertTrue(any(i["kind"] == "unknown-mode" for i in self.event(data)["issues"]))
        wrong_id = data.layout({"id": 15000001, "modeId": 999})
        self.assertTrue(any(i["kind"] == "mode-mismatch" for i in wrong_id["issues"]))

    def test_event_rows_skip_blank_names(self):
        with tempfile.TemporaryDirectory() as folder:
            locations = [{"Name": name, "Map": name} for name in ("A", "", "B")]
            fixtures.write_tables(folder, maps={"A": ["."]}, locations=locations)
            rows = event_rows(Path(folder))
        self.assertEqual({id: row["Name"] for id, row in rows.items()}, {15000000: "A", 15000001: "B"})

    def test_zone_grid_reads_the_tile_theme_data_entry(self):
        data = self.fixture(["1.2"], ["Showdown"], maps={"Shared_TileThemeData": ["010"]})
        self.assertEqual(data.zone_grid("Shared"), ["010"])
        self.assertIsNone(data.zone_grid("Missing"))

    def test_display_name_prefers_the_patch(self):
        data = self.fixture(["1.2"], ["Showdown"] * 3, texts={"TID_A": "Old", "TID_B": "Kept"},
                            texts_patch={"TID_A": "New"},
                            location_columns=[{"TID": "TID_A"}, {"TID": "TID_B"}, {"TID": "TID_MISSING"}])
        self.assertEqual(data.texts, {"TID_A": "New", "TID_B": "Kept"})
        names = [data.display_name(15000000 + i) for i in range(3)]
        self.assertEqual(names, ["New", "Kept", None])

    def test_texts_are_empty_when_the_files_are_absent(self):
        self.assertEqual(self.fixture(["1.2"], ["Showdown"]).texts, {})

    def test_disabled_ignores_case(self):
        data = self.fixture(["1.2"], ["Showdown"] * 3,
                            location_columns=[{"Disabled": "true"}, {"Disabled": "TRUE"}, {"Disabled": ""}])
        self.assertEqual([data.disabled(15000000 + i) for i in range(3)], [True, True, False])

    def test_layout_carries_the_whole_location_row(self):
        layout = self.event(self.fixture(["1.2"], ["Showdown"]))
        self.assertEqual(layout["location"]["Map"], "Shared")
        self.assertTrue({"TileTheme1", "TileTheme2", "TileTheme3", "TileTheme4"} <= layout["location"].keys())

    def test_themes_and_tile_models_come_from_their_tables(self):
        theme = {"Name": "Hub", "TileSetPrefix": "hub_", "MapPreviewBGColorRed": "9", "MapPreviewSkyColorRed": "7"}
        data = self.fixture(["1.2"], ["Showdown"], themes=[theme, {"Name": "Rink"}], theme="Hub")
        self.assertEqual(data.themes["Hub"]["MapPreviewSkyColorRed"], "7")
        self.assertEqual(set(data.themes), {"Hub", "Rink"})
        self.assertEqual((data.tile_models["M"], data.tile_models["q"], data.tile_models["."]), ("wall1", "ice_tile", ""))
        self.assertEqual(set(data.tile_models), set(fixtures.TERRAIN))

    def test_grids_dump_lists_events_per_map(self):
        theme = {"Name": "Hub", "MapPreviewBGColorRed": "158", "MapPreviewBGColorGreen": "85",
                 "MapPreviewBGColorBlue": "113"}
        with tempfile.TemporaryDirectory() as folder:
            locations = [{"Name": "a", "Disabled": "TRUE", "LocationTheme": "Hub", "GameModeVariation": "Showdown",
                          "Map": "One"},
                         {"Name": "", "LocationTheme": "Hub", "Map": "Skipped"},
                         {"Name": "b", "LocationTheme": "Hub", "GameModeVariation": "GemGrab", "Map": "One"}]
            fixtures.write_tables(folder, maps={"One": ["1.2"], "One_TileThemeData": ["000"], "Lonely": ["."]},
                                  locations=locations, themes=[theme])
            out = Path(folder) / "grids.json"
            subprocess.run([sys.executable, "-I", "-B", str(SCRIPT), "grids", "--data", folder, "--out", str(out)],
                           check=True)
            dump = json.loads(out.read_text())
        self.assertEqual(set(dump), {"One", "Lonely"})
        self.assertEqual(dump["One"]["rows"], ["1.2"])
        self.assertEqual(dump["One"]["events"], [
            {"id": 15000000, "theme": "Hub", "mode": "Showdown", "disabled": True, "bg": [158, 85, 113]},
            {"id": 15000001, "theme": "Hub", "mode": "GemGrab", "disabled": False, "bg": [158, 85, 113]}])
        self.assertEqual(dump["Lonely"]["events"], [])

    def test_center_anchor_file_is_not_read(self):
        reference = SCRIPT.parent.parent / "references" / "center-anchors.json"
        self.assertFalse(reference.exists())
        self.assertEqual(self.event(self.fixture(["1.2"], ["GemGrab"]))["rows"], ["1.2"])


if __name__ == "__main__":
    unittest.main()
