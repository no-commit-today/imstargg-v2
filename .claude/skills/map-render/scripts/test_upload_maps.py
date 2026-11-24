import contextlib
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from upload_maps import changed_files, main, missing_files, plan_uploads, verify_cdn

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

    def test_an_approved_map_without_tile_art_stops_the_whole_run(self):
        manifest = {"items": [
            {"id": 1, "status": "ready", "file": "event/map/1.webp", "issues": []},
            {"id": 2, "status": "review", "file": "review/event/map/2.webp",
             "issues": [{"kind": "missing-tile-art", "reason": "No art for tile set puzzleworld_"}]}]}
        with self.assertRaisesRegex(ValueError, r"Ids without tile art: \[2\]"):
            plan_uploads(manifest, [1, 2])
        self.assertEqual(plan_uploads(manifest, [1]), [(1, Path("event/map/1.webp"))])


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


class RefusedPlanTest(unittest.TestCase):
    def run_main(self, manifest, approved):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "manifest.json").write_text(json.dumps(manifest))
            (root / "ids.txt").write_text(approved)
            errors = io.StringIO()
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(errors):
                with self.assertRaises(SystemExit) as raised:
                    main(["--manifest", str(root / "manifest.json"), "--approved", str(root / "ids.txt"), "--dry-run"])
        return raised.exception.code, errors.getvalue()

    def test_a_refused_plan_exits_2_with_the_reason_like_the_other_pre_checks(self):
        code, message = self.run_main(MANIFEST, "1\n9\n")
        self.assertEqual(code, 2)
        self.assertIn("Ids not in the manifest: [9]", message)
        self.assertNotIn("Traceback", message)

    def test_an_unreadable_approved_file_exits_2_with_the_reason(self):
        code, message = self.run_main(MANIFEST, "1\nabc\n")
        self.assertEqual(code, 2)
        self.assertIn("abc", message)
        self.assertNotIn("Traceback", message)


class ChangedFilesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "a.webp").write_bytes(b"reviewed")
        self.sha = hashlib.sha256(b"reviewed").hexdigest()

    def tearDown(self):
        self.tmp.cleanup()

    def run_main(self, sha, extra=()):
        item = {"id": 1, "status": "ready", "file": "a.webp"}
        if sha is not None:
            item["sha256"] = sha
        (self.root / "manifest.json").write_text(json.dumps({"items": [item]}))
        (self.root / "ids.txt").write_text("1\n")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            try:
                main(["--manifest", str(self.root / "manifest.json"), "--approved", str(self.root / "ids.txt"), *extra])
            except SystemExit as raised:
                return raised.code, err.getvalue()
        return None, err.getvalue()

    def test_matching_hash_passes_and_others_are_reported(self):
        manifest = {"items": [{"id": 1, "sha256": self.sha}, {"id": 2, "sha256": "0" * 64}, {"id": 3}]}
        for name in ("b.webp", "c.webp"):
            (self.root / name).write_bytes(b"reviewed")
        plan = [(1, Path("a.webp")), (2, Path("b.webp")), (3, Path("c.webp"))]
        self.assertEqual(changed_files(plan, manifest, self.root), [2, 3])

    def test_dry_run_with_a_changed_file_exits_2_naming_the_id(self):
        code, err = self.run_main("0" * 64, ["--dry-run"])
        self.assertEqual(code, 2)
        self.assertIn("1", err)
        self.assertIn("sha256", err)

    def test_real_run_with_a_changed_file_exits_2_before_any_network_call(self):
        # an unreachable admin address: reaching the network would raise a different error than exit 2
        code, _ = self.run_main("0" * 64, ["--admin", "http://127.0.0.1:1"])
        self.assertEqual(code, 2)

    def test_dry_run_with_a_matching_file_succeeds(self):
        code, _ = self.run_main(self.sha, ["--dry-run"])
        self.assertIsNone(code)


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
