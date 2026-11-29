"""Tests against the downloaded 70.648 game files. A missing data folder fails (never skips) with the command
that downloads it."""
import json
import unittest
from pathlib import Path

import cards
import environment
import sc
import scene

VERSION, COMMIT = "70.648", "437af4bf141583719a77f4fc83d8763154191484"
DATA = environment.data_dir(VERSION, COMMIT)
REFERENCES = Path(__file__).resolve().parent.parent / "references"


class LiveDataTest(unittest.TestCase):
    _libraries = None

    def setUp(self):
        if not DATA.exists():
            self.fail(f"python3 -B get_data.py --version {VERSION} --commit {COMMIT} 로 {DATA} 를 받는다")

    def libraries(self) -> tuple[sc.Library, sc.Library]:
        """(ui.sc, buddy.sc), decoded once for the whole test class."""
        if LiveDataTest._libraries is None:
            LiveDataTest._libraries = tuple(sc.read_sc((DATA / "sc" / name).read_bytes())
                                            for name in ("ui.sc", "buddy.sc"))
        return LiveDataTest._libraries

    def test_decode_matches_spec_4_3(self):
        expected = json.loads((REFERENCES / "decode-expected.json").read_text())
        for library, sha in zip(self.libraries(),
                                ("5d84a93ecfd3b61710cb1f44a198dd0544a8839e98e03523c91d3140138fc812",
                                 "9f54d2067fe07aa6e724b8e8f3c7821b32b24bf4f730b505be48e2094297a9da")):
            self.assertEqual(library.sha256, sha)
            self.assertEqual(sc.check_expected(library, expected), [])
        ui = self.libraries()[0]
        self.assertEqual((ui.counts["banks"], ui.counts["matrices"], ui.counts["colors"]), (38, 2448338, 97249))

    def test_placeholder_matrices(self):
        ui, buddy = self.libraries()
        expected = {(ui, "item_icon_no_states"): (1, 0, 0, 1, 0, 0),
                    (ui, "star_power_icon_no_states"): (0.6992, 0, 0, 0.6992, 0, -3.0),
                    (ui, "overcharge_icon_no_states"): (1, 0, 0, 1, 0.4, 6.65),
                    (buddy, "buddy_gadget_icon"): (0.9824, 0, 0, 0.9824, -0.5, 0.5),
                    (buddy, "buddy_starpower_icon"): (0.7051, 0, 0, 0.7051, -0.65, -1.7),
                    (buddy, "buddy_hypercharge_icon"): (0.6367, 0, 0, 0.6367, -0.95, -0.95)}
        for (library, export), matrix in expected.items():
            for got, want in zip(scene.placeholder_matrix(library, export), matrix):
                self.assertAlmostEqual(got, want, delta=1e-3)

    def test_pictures_of_gus_and_brock(self):
        cards_ = cards.read_cards(DATA / "csv_logic" / "cards.csv")
        exports = self.libraries()[0].exports
        cases = {("gadget", 23000513): "icon_item_gus_1", ("gadget", 23000514): "icon_item_gus_2",
                 ("starPower", 23000511): "icon_sp_gus_1", ("starPower", 23000512): "icon_sp_gus_2",
                 ("hyperCharge", 23000919): "icon_overcharge_gus_1"}
        for (item_type, item_id), name in cases.items():
            self.assertEqual(
                cards.find_picture(item_type, item_id, [23000513, 23000514], [23000511, 23000512], cards_,
                                   exports).export,
                name)
        for item_id, name in ((23000079, "icon_sp_brock_1"), (23000150, "icon_sp_brock_2")):
            self.assertEqual(
                cards.find_picture("starPower", item_id, [23000245, 23000316], [23000079, 23000150], cards_,
                                   exports).export, name)


if __name__ == "__main__":
    unittest.main()
