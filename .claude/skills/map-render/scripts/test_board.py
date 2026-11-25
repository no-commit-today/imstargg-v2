import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from unittest import mock

import board
import fixtures
from make_maps import OUTPUT_FORMAT
from rules import REFERENCES
from scene import build_from_layout

ELEMENTS = [
    ".....................",
    ".M.X.T.Y.C.F.B.D.I.N.",
    ".....................",
    ".....................",
    ".a.E.W.o.v.w.z.b.....",
    ".....................",
    ".....................",
    ".....................",
    ".F.M.F.Y.W.M.N.F.F.C.",
    ".M.F.Y.F.M.W.F.N.C.F.",
    ".....................",
    ".....................",
    ".MMM.FFF.WWW.YYY.XXX.",
    ".MMM.FFF.WWW.YYY.XXX.",
    ".MMM.FFF.WWW.YYY.XXX.",
    ".....................",
    ".....................",
    ".FFFFFFF.MMMMMMM.....",
    "..MMMMM...FFFFF......",
    ".....................",
]
# What each element that stands alone draws in the hub_ set of the test; D draws nothing.
ALONE = {
    (1, 1): "hub_wall1_mid_1", (3, 1): "hub_wall2_mid_1", (5, 1): "hub_themed_mid_1", (7, 1): "hub_crate_mid_1",
    (9, 1): "hub_barrel_mid_1", (11, 1): "hub_bush_mid_1", (13, 1): "hub_fragile_mid_1",
    (17, 1): "hub_indestructible_mid_1", (19, 1): "hub_fence_tile_single_1", (1, 4): "hub_rope_fence_pole",
    (3, 4): "hub_indestructible_fence_tile_single_1", (5, 4): "hub_water_tile_single_1",
    (7, 4): "hub_bouncer_tile_mid_1", (9, 4): "damage_tile", (11, 4): "speedup_tile", (13, 4): "slowdown_tile",
    (15, 4): "default_track_corner",
}
WATER = ("top", "bot", "left", "right", "topleft", "topright", "botleft", "botright", "mid")
NAMES = set(ALONE.values()) | {f"hub_water_tile_{suffix}_1" for suffix in WATER}


def theme(name, prefix, red):
    return {"Name": name, "TileSetPrefix": prefix, "MapPreviewBGColorRed": str(red), "MapPreviewBGColorGreen": "85",
            "MapPreviewBGColorBlue": "113"}


THEMES = [theme("Other", "", 1), theme("Hub", "hub_", 158), theme("Bare", "bare_", 2)]


def write_tables(folder, tiles=None):
    return fixtures.write_tables(
        folder, maps={"Test": ["."]}, themes=THEMES, tiles=tiles,
        locations=[{"Name": "Test", "LocationTheme": "Other", "GameModeVariation": "Knockout", "Map": "Test"}])


class BoardTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.data = fixtures.GameData(write_tables(self.folder / "data"))

    def test_board_isolates_each_element_and_keeps_the_theme(self):
        layout = board.board("Hub", self.data)
        rows = layout["rows"]
        self.assertEqual((len(rows), {len(row) for row in rows}), (33, {21}))
        self.assertEqual(rows[:20], ELEMENTS)
        self.assertEqual(rows[20:], ["." * 21] * 13)
        sizes = json.loads((REFERENCES / "output-format.json").read_text(encoding="utf-8"))["sizes"]
        self.assertIn("21x33", sizes)  # the renderer draws only the sizes of the format

        index = fixtures.library_index(NAMES)
        scene = build_from_layout(layout, self.data, index)
        self.assertEqual((scene["theme"], scene["prefix"], scene["palette"][0]["bg"]), ("Hub", "hub_", [158, 85, 113]))
        self.assertLessEqual({item["name"] for item in scene["items"]}, index["names"])
        self.assertEqual(scene["blocked"], [])
        cells = {(x, y): code for y, row in enumerate(ELEMENTS) for x, code in enumerate(row) if code not in ".D"}
        drawn = {(item["x"], item["y"]): item["name"] for item in scene["items"]}
        self.assertEqual(drawn.keys(), cells.keys())  # every element and nothing else
        self.assertEqual({cell: drawn[cell] for cell in ALONE}, ALONE)

    def test_the_mode_adds_no_objective_to_the_board(self):
        scene = build_from_layout(board.board("Hub", self.data), self.data, fixtures.library_index(NAMES))
        self.assertEqual({item["kind"] for item in scene["items"]} & {"object", "goal"}, set())
        self.assertEqual([hit["cause"] for hit in scene["hits"] if hit["cause"].startswith("no8:")], [])

    def test_the_layout_holds_what_a_scene_is_built_from(self):
        self.assertEqual(board.board("Hub", self.data), {
            "id": 0, "modeId": 0, "mode": "Knockout", "map": "board", "environment": "Hub",
            "rows": ELEMENTS + ["." * 21] * 13, "objects": [], "issues": [], "metadata": {}})

    def test_a_theme_that_is_not_in_the_data_is_refused(self):
        with self.assertRaisesRegex(ValueError, "^Theme Gone is missing from location_themes.csv$"):
            board.board("Gone", self.data)

    def test_a_changed_tile_of_the_board_blocks_the_scene(self):
        tiles = [(name, code, "true" if code in "ID" else None, None) for code, (name, _) in fixtures.TERRAIN.items()]
        tiles.append(("Other", "J", None, None))  # J is changed too, but the board has none
        data = fixtures.GameData(write_tables(self.folder / "changed", tiles))
        self.assertEqual(set(data.changed_terrain), {"D", "I", "J"})
        layout = board.board("Hub", data)
        self.assertEqual(layout["issues"], [{"kind": "changed-tile", "reason": data.changed_terrain[code], "code": code}
                                            for code in "DI"])
        scene = build_from_layout(layout, data, fixtures.library_index(NAMES))
        self.assertEqual([entry["kind"] for entry in scene["blocked"]], ["changed-tile"] * 2)


class CommandTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.level = self.root / "level"
        self.level.mkdir()
        self.data = write_tables(self.root / "data")
        shape = [{"tex": 0, "v": [[0, 0, 0, 0]] * 3}]
        library = {"exports": dict.fromkeys(sorted(NAMES), 1), "shapes": {"1": shape}, "movies": {}, "banks": [], "fe": [],
                   "textFields": []}
        (self.level / "library.json").write_text(json.dumps(library), encoding="utf-8")
        (self.level / "report.json").write_text(json.dumps({"atlas": {"rgbaSha256": "atlas-hash"}}), encoding="utf-8")
        self.out, self.webp = self.root / "new" / "scene.json", self.root / "new" / "board.webp"

    def run_board(self, *extra, theme="Hub", reply=None):
        """(exit code, stderr) of a run whose renderer answers with reply; self.renderer holds its calls."""
        replies = {str(self.webp): {"id": 0, "output": str(self.webp), "width": 541} if reply is None else reply}
        with mock.patch.object(board, "run_renderer", return_value=replies) as self.renderer, \
                redirect_stderr(io.StringIO()) as message:
            code = board.main(["--data", str(self.data), "--level", str(self.level), "--theme", theme, "--out", str(self.out),
                               *extra])
        return code, message.getvalue()

    def test_the_scene_is_written_and_nothing_drawn_without_webp(self):
        self.assertEqual(self.run_board(), (0, ""))
        scene = json.loads(self.out.read_text(encoding="utf-8"))
        data = fixtures.GameData(self.data)
        self.assertEqual(scene, build_from_layout(board.board("Hub", data), data, fixtures.library_index(
            NAMES, same=[NAMES])))  # the test library has one shape for every name
        self.renderer.assert_not_called()

    def test_webp_is_drawn_from_the_decoded_level_at_the_committed_format(self):
        self.assertEqual(self.run_board("--webp", str(self.webp)), (0, ""))
        self.renderer.assert_called_once_with(
            [{"scene": str(self.out), "output": str(self.webp)}], mock.ANY, library=self.level / "library.json",
            atlas=self.level / "atlas.png", atlas_sha256="atlas-hash", format_path=OUTPUT_FORMAT)

    def test_a_failed_drawing_is_reported(self):
        reply = {"id": 0, "output": str(self.webp), "error": "Item 3 (x) overflows"}
        self.assertEqual(self.run_board("--webp", str(self.webp), reply=reply), (1, "Item 3 (x) overflows\n"))

    def test_a_failed_drawing_leaves_no_earlier_board_behind(self):
        self.webp.parent.mkdir(parents=True)
        self.webp.write_bytes(b"an earlier board")
        reply = {"id": 0, "output": str(self.webp), "error": "Item 3 (x) overflows"}
        self.assertEqual(self.run_board("--webp", str(self.webp), reply=reply)[0], 1)
        self.assertFalse(self.webp.exists())

    def test_what_blocks_the_scene_is_reported_and_the_rest_drawn(self):
        code, message = self.run_board("--webp", str(self.webp), theme="Bare")
        self.assertEqual(code, 1)
        self.assertIn("missing-art: No art for tile set 'bare_' of theme Bare: no name in the library starts with it\n",
                      message)
        self.assertEqual(len(message.splitlines()), len(json.loads(self.out.read_text(encoding="utf-8"))["blocked"]))
        self.renderer.assert_called_once()


if __name__ == "__main__":
    unittest.main()
