import unittest
from registered import inventory

class InventoryTest(unittest.TestCase):
    def test_mode_name_becomes_mode_id_and_events_without_a_mode_are_reported(self):
        modes = [{"brawlStarsId": 20, "brawlStarsName": "KNOCKOUT"}]
        events = [{"brawlStarsId": 15001333, "modeBrawlStarsName": "KNOCKOUT", "mapName": "Stroke of Luck", "mapImageUrl": None},
                  {"brawlStarsId": 15000001, "modeBrawlStarsName": None, "mapName": None, "mapImageUrl": None}]
        self.assertEqual(inventory(events, modes), [{"id": 15001333, "modeId": 20, "mapName": "Stroke of Luck"}])
        with self.assertRaisesRegex(ValueError, "UNKNOWN"):
            inventory([dict(events[0], modeBrawlStarsName="UNKNOWN")], modes)
