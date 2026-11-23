import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from upload_maps import main, missing_files, plan_uploads, verify_cdn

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


class MissingFilesTest(unittest.TestCase):
    def test_missing_files_are_reported_by_id(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "a.webp").write_bytes(b"x")
            self.assertEqual(missing_files([(1, Path("a.webp")), (2, Path("b.webp"))], root), [2])

    def test_dry_run_with_a_missing_file_exits_2_without_network(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "event/map").mkdir(parents=True)
            (root / "event/map/1.webp").write_bytes(b"x")
            (root / "manifest.json").write_text(json.dumps({"items": [
                {"id": 1, "status": "ready", "file": "event/map/1.webp"},
                {"id": 2, "status": "ready", "file": "event/map/2.webp"}]}))
            (root / "ids.txt").write_text("1\n2\n")
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                with self.assertRaises(SystemExit) as raised:
                    main(["--manifest", str(root / "manifest.json"), "--approved", str(root / "ids.txt"), "--dry-run"])
            self.assertEqual(raised.exception.code, 2)


class VerifyCdnTest(unittest.TestCase):
    def test_stale_cache_then_match_succeeds_after_waiting(self):
        hashes = iter(["old", "new"])
        waits = []
        ok, last = verify_cdn(7, "new", fetch=lambda i, h: next(hashes), sleep=waits.append)
        self.assertEqual((ok, last, waits), (True, "new", [5]))

    def test_persistent_mismatch_fails_with_the_last_hash(self):
        waits = []
        ok, last = verify_cdn(7, "new", fetch=lambda i, h: "old", sleep=waits.append)
        self.assertEqual((ok, last, waits), (False, "old", [5, 5]))
