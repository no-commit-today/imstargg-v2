import tempfile
import unittest
from pathlib import Path

import cards

GADGETS = [23000513, 23000514]
STAR_POWERS = [23000511, 23000512]


def card(icon=""):
    return {"IconExportName": icon}


class ReadCardsTest(unittest.TestCase):
    def test_continuation_lines_do_not_count_toward_the_id(self):
        text = ('"Name","IconExportName","Tags"\r\n"string","string","string"\r\n'
                '"a","icon_a","x"\r\n"","","y"\r\n"b","icon_b","x"\r\n"","","y"\r\n"c","icon_c","x"\r\n')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "cards.csv"
            path.write_bytes(text.encode())
            result = cards.read_cards(path)
        self.assertEqual(list(result), [23000000, 23000001, 23000002])
        self.assertEqual(result[23000002]["Name"], "c")
        self.assertEqual(result[23000002]["IconExportName"], "icon_c")
        self.assertEqual(result[23000000]["Tags"], "x")


class FindPictureTest(unittest.TestCase):
    def test_gadget_and_hyper_charge_use_the_icon_export_name(self):
        cards_ = {23000513: card("icon_item_gus_1"), 23000919: card("icon_overcharge_gus_1")}
        exports = {"icon_item_gus_1", "icon_overcharge_gus_1"}
        for item_type, item_id, name in (("gadget", 23000513, "icon_item_gus_1"),
                                    ("hyperCharge", 23000919, "icon_overcharge_gus_1")):
            finding = cards.find_picture(item_type, item_id, GADGETS, STAR_POWERS, cards_, exports)
            self.assertEqual((finding.export, finding.reason), (name, None))

    def test_missing_export_is_not_found(self):
        cards_ = {23000513: card("icon_item_gus_1")}
        finding = cards.find_picture("gadget", 23000513, GADGETS, STAR_POWERS, cards_, set())
        self.assertEqual((finding.export, finding.reason), (None, "not_found"))

    def test_star_power_without_icon_uses_the_gadget_word_and_its_order(self):
        cards_ = {23000511: card(), 23000512: card(), 23000513: card("icon_item_gus_1"),
                  23000514: card("icon_item_gus_2")}
        exports = {"icon_sp_gus_1", "icon_sp_gus_2"}
        finding = cards.find_picture("starPower", 23000512, GADGETS, STAR_POWERS, cards_, exports)
        self.assertEqual((finding.export, finding.reason), ("icon_sp_gus_2", None))

    def test_star_power_with_icon_skips_the_rule(self):
        cards_ = {23000511: card("icon_own"), 23000513: card("icon_item_gus_1")}
        exports = {"icon_own", "icon_sp_gus_1"}
        finding = cards.find_picture("starPower", 23000511, GADGETS, STAR_POWERS, cards_, exports)
        self.assertEqual(finding.export, "icon_own")

    def test_no_candidate_is_not_found(self):
        cards_ = {23000511: card(), 23000513: card("icon_item_gus_1")}
        finding = cards.find_picture("starPower", 23000511, GADGETS, STAR_POWERS, cards_, set())
        self.assertEqual((finding.export, finding.reason, finding.candidates), (None, "not_found", ()))

    def test_two_words_with_pictures_are_ambiguous(self):
        cards_ = {23000511: card(), 23000513: card("icon_item_a_1"), 23000514: card("icon_item_b_1")}
        exports = {"icon_sp_a_1", "icon_sp_b_1"}
        finding = cards.find_picture("starPower", 23000511, GADGETS, STAR_POWERS, cards_, exports)
        self.assertEqual(finding.export, None)
        self.assertEqual(finding.reason, "ambiguous")
        self.assertEqual(sorted(finding.candidates), ["icon_sp_a_1", "icon_sp_b_1"])


if __name__ == "__main__":
    unittest.main()
