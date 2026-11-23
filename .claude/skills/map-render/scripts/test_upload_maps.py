import unittest
from pathlib import Path
from upload_maps import plan_uploads

MANIFEST = {"items": [
    {"id": 1, "status": "ready", "file": "event/map/1.webp"},
    {"id": 2, "status": "review", "file": "review/event/map/2.webp"},
    {"id": 3, "status": "error"},
]}

class PlanTest(unittest.TestCase):
    def test_only_approved_rendered_maps_are_planned(self):
        self.assertEqual(plan_uploads(MANIFEST, [2, 1]), [(1, Path("event/map/1.webp")), (2, Path("review/event/map/2.webp"))])

    def test_unknown_duplicate_or_unrendered_ids_stop_the_whole_run(self):
        for bad in ([4], [3], [1, 1], []):
            with self.assertRaises(ValueError):
                plan_uploads(MANIFEST, bad)
