import tempfile
import unittest
from pathlib import Path

import tables
from fixtures import write_tables
from tables import MissingColumn, MissingRow, MissingTable


class TablesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data = Path(self.tmp.name) / "data"
        write_tables(self.data, {
            "cards": [{"Name": "First", "Value": "10"},
                      {"Name": "Second", "Value": ""},
                      {"Name": "Third", "Value": "30"}],
            "buddies": [{"Name": "Pal", "Buddies": ["A", "B"], "Traits": ["", "T2"], "Value": "5"},
                        {"Name": "Mate", "Buddies": "C", "Traits": "T3"}],
            "components_logic": [{"Name": "Tracker", "Traits": ["T1", "", "T3"], "Value": "A",
                                  "Projectiles": ["P1", "", "", ""], "Skills": ["", "", ""]}],
            "characters": [{"Name": "Hero"}, {"Name": "Villain"}],
            "client_globals": [{"Name": "Speed", "NumberValue": "720"}],
        }, {})
        self.tables = tables.load(self.data)

    def test_rows_without_a_name_continue_the_array_columns_of_the_row_above(self):
        """이름이 빈 행은 앞 행의 배열 칸을 잇는다"""
        buddies = self.tables.table("buddies")
        self.assertEqual([row.name for row in buddies.rows], ["Pal", "Mate"])
        pal = buddies.row("Pal")
        self.assertEqual(pal.values("Buddies"), ["A", "B"])
        self.assertEqual(pal.values("Traits"), ["", "T2"])
        self.assertEqual(pal.values("Value"), ["5"])
        self.assertEqual(pal.get("Buddies", 1), "B")
        self.assertEqual(buddies.row("Mate").values("Buddies"), ["C"])
        self.assertEqual(buddies.row("Mate").index, 1)

    def test_an_empty_cell_in_the_middle_keeps_its_place(self):
        """가운데 빈 칸은 자리를 지킨다"""
        tracker = self.tables.table("components_logic").row("Tracker")
        self.assertEqual(tracker.values("Traits"), ["T1", "", "T3"])
        self.assertEqual(tracker.get("Traits", 1), "")
        self.assertEqual(tracker.get("Traits", 2), "T3")

    def test_empty_cells_at_the_end_are_cut(self):
        """끝의 빈 칸은 잘린다"""
        tracker = self.tables.table("components_logic").row("Tracker")
        self.assertEqual(tracker.values("Value"), ["A"])
        self.assertEqual(tracker.values("Projectiles"), ["P1"])
        self.assertEqual(tracker.get("Value", 2), "")

    def test_a_column_with_only_empty_cells_is_an_empty_list(self):
        """전부 빈 열은 빈 목록이다"""
        tracker = self.tables.table("components_logic").row("Tracker")
        self.assertEqual(tracker.values("Skills"), [])
        self.assertEqual(tracker.get("Skills"), "")
        self.assertEqual(self.tables.table("cards").row("Second").values("Value"), [])

    def test_the_second_line_is_the_types_and_not_a_row(self):
        """둘째 줄(타입 줄)은 행이 아니다"""
        cards = self.tables.table("cards")
        self.assertEqual(cards.columns, ["Name", "Value"])
        self.assertEqual([row.name for row in cards.rows], ["First", "Second", "Third"])
        self.assertEqual([row.index for row in cards.rows], [0, 1, 2])
        self.assertIsNone(cards.row("string"))
        self.assertEqual(cards.row("First").table, "cards")

    def test_a_card_id_is_23000000_plus_the_row_index(self):
        """카드 id 는 23000000 에 행 순번을 더한 값이다"""
        cards = self.tables.table("cards")
        self.assertEqual(tables.card_id(cards.row("First")), 23000000)
        self.assertEqual(tables.card_id(cards.row("Third")), 23000002)
        self.assertEqual(tables.brawler_id(self.tables.table("characters").row("Villain")), 16000001)
        with self.assertRaises(ValueError):
            tables.card_id(self.tables.table("characters").row("Hero"))
        with self.assertRaises(ValueError):
            tables.brawler_id(cards.row("First"))

    def test_reading_a_column_missing_from_the_header_is_missing_column(self):
        """머리글에 없는 열을 읽으면 MissingColumn 이다"""
        row = self.tables.table("cards").row("First")
        with self.assertRaises(MissingColumn) as caught:
            row.values("Damage")
        self.assertEqual((caught.exception.table, caught.exception.column), ("cards", "Damage"))
        with self.assertRaises(MissingColumn):
            row.get("Damage")

    def test_an_empty_cell_is_an_empty_string(self):
        """빈 칸은 빈 문자열이다"""
        cards = self.tables.table("cards")
        self.assertEqual(cards.row("Second").get("Value"), "")
        self.assertEqual(cards.row("First").get("Value"), "10")
        self.assertEqual(cards.row("First").get("Value", 1), "")

    def test_a_table_is_found_by_name_in_either_folder(self):
        self.assertTrue((self.data / "csv_client/client_globals.csv").is_file())
        self.assertEqual(self.tables.table("client_globals").row("Speed").get("NumberValue"), "720")
        self.assertIsNone(self.tables.table("cards").row("Nobody"))

    def test_a_missing_table_is_missing_table(self):
        with self.assertRaises(MissingTable) as caught:
            self.tables.table("skills")
        self.assertEqual(caught.exception.name, "skills")

    def test_missing_row_names_its_table_and_row(self):
        """MissingRow 는 표와 행의 이름을 지닌다"""
        missing = MissingRow("client_globals", "RANGE_CLASSES")
        self.assertEqual((missing.table, missing.name), ("client_globals", "RANGE_CLASSES"))
        self.assertIn("client_globals", str(missing))
        self.assertIn("RANGE_CLASSES", str(missing))


if __name__ == "__main__":
    unittest.main()
