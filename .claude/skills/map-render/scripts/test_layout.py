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
    def fixture(self, rows, modes, metadata=None, tiles=None, omit_tile_column=None,
                themes=None, theme="Rink", location_columns=(), **extra):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        locations = [{"Name": str(i), "LocationTheme": theme, "GameModeVariation": mode, "Map": "Shared",
                      **(location_columns[i] if i < len(location_columns) else {})}
                     for i, mode in enumerate(modes)]
        maps = {"Shared": rows, **extra.pop("maps", {})}
        directory = fixtures.write_tables(folder.name, maps=maps, locations=locations, themes=themes, tiles=tiles,
                                          metadata={"Shared": metadata}, **extra)
        if omit_tile_column:
            lines = (directory / "tiles.csv").read_text().splitlines()
            index = lines[0].split(",").index(omit_tile_column)
            (directory / "tiles.csv").write_text("\n".join(
                ",".join(cell for i, cell in enumerate(line.split(",")) if i != index) for line in lines))
        return GameData(directory)

    def event(self, data, index=0):
        return data.layout({"id": 15000000 + index, "modeId": index})

    def test_layout_hands_over_the_rows_the_theme_and_only_what_the_rows_cannot_say(self):
        layout = self.event(self.fixture(["1234", "8g.c"], ["Showdown"], theme="Rink"))
        self.assertEqual((layout["environment"], layout["rows"], layout["objects"], layout["issues"]),
                         ("Rink", ["1234", "8g.c"], [], []))
        self.assertEqual(set(layout), {"id", "modeId", "mode", "map", "environment", "location", "rows", "objects",
                                       "issues", "metadata"})

    def test_the_floor_is_the_theme_s_background_colour(self):
        def floor(red, green, blue):
            themes = [{"Name": "Rink", "MapPreviewBGColorRed": red, "MapPreviewBGColorGreen": green,
                       "MapPreviewBGColorBlue": blue}]
            return self.fixture(["1234"], ["Showdown"], themes=themes).theme_art["Rink"]["floor"]

        self.assertEqual(floor("255", "0", "17"), [255, 0, 17])
        self.assertEqual(floor(" 158", "85 ", "113"), [158, 85, 113])
        self.assertIsNone(floor("256", "0", "17"))
        self.assertIsNone(floor("17", "0", "1000"))
        self.assertIsNone(floor("131", "", "235"))
        self.assertEqual(self.fixture(["1"], ["Showdown"]).theme_art, {"Rink": {"floor": None}})

    def test_theme_missing_from_the_theme_table_is_an_error(self):
        data = self.fixture(["1234"], ["Showdown"], themes=[{"Name": "Other"}])
        with self.assertRaisesRegex(ValueError, "Theme Rink is missing from location_themes.csv"):
            self.event(data)
        with self.assertRaises(KeyError):
            self.event(data, -1)

    def test_out_of_bounds_cells_and_metadata_survive_on_separate_layers(self):
        metadata = {"data": [{"x": 3, "y": 1, "ob": True}, {"x": 0, "y": 0, "ob": False},
                             {"x": 1, "y": 0, "new": 4}, {"x": 9, "y": 0, "ob": True}]}
        layout = self.event(self.fixture(["<>+-", "98?I"], ["Arena"], metadata))
        self.assertEqual(layout["metadata"], metadata)
        self.assertEqual(layout["objects"], [{"x": 3, "y": 1, "kind": "out-of-bounds"}])
        self.assertEqual([(i["kind"], i.get("x"), i.get("y")) for i in layout["issues"]],
                         [("unknown-metadata", 1, 0), ("unknown-metadata", None, None)])
        self.assertIn("Invalid metadata coordinates (9, 0)", layout["issues"][1]["reason"])

    def test_the_markers_of_invasion_and_bomb_heist_take_their_metadata_id(self):
        metadata = {"data": [{"x": 1, "y": 0, "id": 7}]}
        for mode in ("Invasion", "BombHeist", "SuperHockey", "BrawlBallV2", "MegaBoss"):
            with self.subTest(mode):
                layout = self.event(self.fixture(["1g2"], [mode], metadata))
                self.assertEqual(layout["objects"], [{"x": 1, "y": 0, "code": "g", "kind": "marker", "markerId": 7}])
                self.assertEqual(layout["issues"], [])
        for mode in ("Cooking", "CoopCooking"):  # their '8' is the marker: the id picks the wok
            with self.subTest(mode):
                layout = self.event(self.fixture(["18g"], [mode], metadata))
                self.assertEqual(layout["objects"], [{"x": 1, "y": 0, "code": "8", "kind": "marker", "markerId": 7}])
                self.assertEqual(layout["issues"], [])
        layout = self.event(self.fixture(["1g8"], ["Cooking"], metadata))
        self.assertEqual([(i["kind"], i["x"], i["y"]) for i in layout["issues"]], [("unknown-metadata", 1, 0)])
        # elsewhere a 'g' is the scene rules' business and its id is metadata nobody reviewed
        layout = self.event(self.fixture(["1g2"], ["Extraction"], metadata))
        self.assertEqual(layout["objects"], [])
        self.assertEqual([(i["kind"], i["x"], i["y"]) for i in layout["issues"]], [("unknown-metadata", 1, 0)])

    def test_unverified_paint_regions_remain_in_metadata_without_coloring_the_ground(self):
        metadata = {"data": [{"x": 0, "y": 0, "c": 0}, {"x": 1, "y": 0, "c": 1}, {"x": 2, "y": 0, "c": 2}]}
        layout = self.event(self.fixture(["1I8", "2.."], ["PaintBall"], metadata))
        self.assertEqual(layout["metadata"], metadata)
        self.assertEqual(layout["objects"], [])
        self.assertEqual([(i["x"], i["y"]) for i in layout["issues"] if i["kind"] == "unknown-metadata"], [(2, 0)])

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
