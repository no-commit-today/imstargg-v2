import unittest

from board import board


class BoardTest(unittest.TestCase):
    def test_board_isolates_each_element_and_keeps_the_theme(self):
        layout = board("hub_", "Hub", [158, 85, 113])
        rows = layout["rows"]
        self.assertEqual((len(rows), {len(row) for row in rows}), (20, {21}))
        self.assertEqual(rows[1], ".M.X.T.Y.C.F.B.D.I.N.")
        self.assertEqual(rows[4], ".a.E.W.o.v.w.z.b.....")
        self.assertEqual((rows[8][1], rows[9][1], rows[8][3], rows[9][3]), ("F", "M", "M", "F"))
        self.assertEqual([rows[13][x] for x in (2, 6, 10, 14, 18)], list("MFWYX"))
        self.assertEqual((rows[17], rows[18]), (".FFFFFFF.MMMMMMM.....", "..MMMMM...FFFFF......"))
        self.assertEqual((layout["environment"], layout["themeArt"]["tileSet"], layout["themeArt"]["floor"]),
                         ("Hub", "hub_", [158, 85, 113]))
        self.assertEqual((layout["legend"]["M"], layout["legend"]["a"], layout["legend"]["."]), ("wall", "rope-fence", "ground"))
        self.assertEqual((layout["sourceType"], layout["objects"], layout["issues"]), ("game-csv", [], []))


if __name__ == "__main__":
    unittest.main()
