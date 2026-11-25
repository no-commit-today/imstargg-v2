import contextlib
import hashlib
import http.client
import io
import json
import subprocess
import tempfile
import unittest
import urllib.error
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import registered
import upload_maps
from upload_maps import (approvals_commit, cdn_hash, changed_files, committed_sha, main, missing_files, plan_uploads,
                         put_image, verify_cdn)

APPROVED_SHA = "a" * 64  # the committed approvals file
COMMIT = "c" * 40
NOW = datetime(2026, 11, 28, 20, 30, 5, tzinfo=timezone(timedelta(hours=9)))
LOG_FIELDS = ["action", "id", "sha256", "run", "gameVersion", "approvalsCommit", "snapshot", "at", "result"]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def item(event_id, status="ready", **change):
    file = {"ready": f"event/map/{event_id}.webp", "review": f"review/event/map/{event_id}.webp"}.get(status)
    return {"id": event_id, "status": status, "file": file, "sha256": sha(image(event_id))} | change


def image(event_id):
    return f"new {event_id}".encode()


def manifest(*items, **change):
    return {"items": list(items), "provenance": {"gameVersion": "70.648"}, "approvals": {"sha256": APPROVED_SHA},
            "checks": {"liveData": {"passed": True, "failures": []},
                       "screenRegression": {"passed": True, "screens": {}, "held": [{"screen": 15}], "skipped": False}}
            } | change


def checks(**change):
    return {"checks": manifest()["checks"] | change}


class PlanTest(unittest.TestCase):
    def refusal(self, approved, *items, committed=APPROVED_SHA, **change):
        with self.assertRaises(ValueError) as raised:
            plan_uploads(manifest(*items, **change), approved, committed)
        return str(raised.exception)

    def test_only_ready_maps_with_checks_and_committed_approvals_are_planned(self):
        items = [item(1), item(2), item(3), item(4, "review"), item(5, "blocked"), item(6, "waiting-data")]
        self.assertEqual(plan_uploads(manifest(*items), [2, 1], APPROVED_SHA),
                         [(1, Path("event/map/1.webp")), (2, Path("event/map/2.webp"))])
        for event_id, status in ((4, "review"), (5, "blocked"), (6, "waiting-data")):
            with self.subTest(status):
                self.assertRegex(self.refusal([1, event_id], *items), rf"(?m)^{event_id}: .*{status}")

    def test_duplicate_unknown_and_imageless_ids_refuse_the_whole_run(self):
        for approved, reason in (([1, 1], r"^1: .*2 times"), ([1, 9], r"^9: not in the manifest"), ([2], r"^2: .*no image"),
                                 ([3], r"^3: .*no image"), ([], "No approved ids")):
            with self.subTest(approved):
                message = self.refusal(approved, item(1), item(2, file=None), {"id": 3, "status": "ready"})
                self.assertRegex(message, rf"(?m){reason}")

    def test_an_id_the_manifest_lists_twice_is_refused(self):
        self.assertRegex(self.refusal([1], item(1), item(1, sha256="0" * 64)), r"(?m)^1: .*manifest")

    def test_uncommitted_approvals_refuse_the_upload(self):
        self.assertIn("approvals", self.refusal([1], item(1), committed="b" * 64))
        for change in ({"approvals": {}}, {"approvals": None}):
            with self.subTest(change):
                self.assertIn("approvals", self.refusal([1], item(1), **change))
        with self.assertRaisesRegex(ValueError, "approvals"):
            plan_uploads({"items": [item(1)], "checks": manifest()["checks"]}, [1], APPROVED_SHA)

    def test_checks_not_run_refuse(self):
        for check in ("liveData", "screenRegression"):
            for result in ({"passed": None, "skipped": True}, {"passed": False}, {"passed": 1}, {"passed": "true"}, {}, None):
                with self.subTest(check, result=result):
                    self.assertIn(f"checks.{check}", self.refusal([1], item(1), **checks(**{check: result})))
        for table in ({}, None):
            with self.subTest(table):
                message = self.refusal([1], item(1), checks=table)
                self.assertIn("checks.liveData", message)
                self.assertIn("checks.screenRegression", message)

    def test_every_refusal_is_reported_at_once(self):
        message = self.refusal([1, 4, 9], item(1), item(4, "review"), committed="b" * 64,
                               **checks(liveData={"passed": False}, screenRegression={"passed": None}))
        for reason in (r"^4: ", r"^9: ", "approvals", r"checks\.liveData", r"checks\.screenRegression"):
            self.assertRegex(message, rf"(?m){reason}")
        self.assertNotRegex(message, r"(?m)^1: ")


class CommittedApprovalsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name).resolve()
        self.path = self.repo / "skill/references/approvals.json"
        self.path.parent.mkdir(parents=True)
        self.git("init", "-q")

    def git(self, *args):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", *args],
                              cwd=self.repo, check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, path, data):
        path.write_bytes(data)
        self.git("add", str(path))
        self.git("commit", "-q", "-m", "x")
        return self.git("rev-parse", "HEAD")

    def test_the_sha_is_of_the_committed_bytes_not_of_the_worktree(self):
        self.commit(self.path, b'{"version": 1}\r\n')
        self.path.write_bytes(b"edited")
        self.assertEqual(committed_sha(self.path), sha(b'{"version": 1}\r\n'))
        self.git("add", str(self.path))  # staged is not committed either
        self.assertEqual(committed_sha(self.path), sha(b'{"version": 1}\r\n'))
        self.path.unlink()
        self.assertEqual(committed_sha(self.path), sha(b'{"version": 1}\r\n'))

    def test_a_file_that_was_never_committed_is_refused(self):
        self.commit(self.repo / "other.txt", b"x")
        self.path.write_bytes(b"{}")
        with self.assertRaisesRegex(ValueError, r"approvals\.json"):
            committed_sha(self.path)
        with self.assertRaisesRegex(ValueError, r"approvals\.json"):
            approvals_commit(self.path)

    def test_the_commit_is_the_last_one_that_changed_the_file(self):
        first = self.commit(self.path, b"1")
        self.commit(self.repo / "other.txt", b"x")
        self.assertEqual(approvals_commit(self.path), first)
        second = self.commit(self.path, b"2")
        self.assertEqual(approvals_commit(self.path), second)

    def test_git_runs_through_the_given_function(self):
        calls = []

        def run(argv, **kwargs):
            calls.append(argv)
            return subprocess.CompletedProcess(argv, 0, stdout=b"bytes", stderr=b"")
        self.assertEqual(committed_sha(self.path, run=run), sha(b"bytes"))
        self.assertEqual(calls, [["git", "-C", str(self.path.parent), "show", "HEAD:./approvals.json"]])

    def test_the_approvals_file_of_the_skill_is_the_one_that_is_compared(self):
        self.assertEqual(upload_maps.APPROVALS.parts[-2:], ("references", "approvals.json"))
        self.assertTrue(upload_maps.APPROVALS.is_file())


class FilesTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_missing_files_are_reported_by_id(self):
        (self.root / "a.webp").write_bytes(b"x")
        (self.root / "c.webp").mkdir()
        plan = [(1, Path("a.webp")), (2, Path("b.webp")), (3, Path("c.webp"))]
        self.assertEqual(missing_files(plan, self.root), [2, 3])

    def test_matching_hash_passes_and_others_are_reported(self):
        table = {"items": [{"id": 1, "sha256": sha(b"reviewed")}, {"id": 2, "sha256": "0" * 64}, {"id": 3}]}
        for name in ("a.webp", "b.webp", "c.webp"):
            (self.root / name).write_bytes(b"reviewed")
        plan = [(1, Path("a.webp")), (2, Path("b.webp")), (3, Path("c.webp"))]
        self.assertEqual(changed_files(plan, table, self.root), [2, 3])


class PutImageTest(unittest.TestCase):
    def test_the_image_is_put_as_the_events_webp(self):
        sent = []

        def urlopen(request, timeout):
            sent.append(request)
            return io.BytesIO()
        with mock.patch("urllib.request.urlopen", urlopen):
            put_image("http://localhost:8080", 7, b"\x00image\xff")
        request, = sent
        self.assertEqual((request.get_method(), request.full_url), ("PUT", "http://localhost:8080/events/7/image"))
        head, _, rest = request.data.partition(b"\r\n\r\n")
        self.assertIn(b'name="file"; filename="7.webp"', head)
        self.assertIn(b"Content-Type: image/webp", head)
        self.assertTrue(rest.startswith(b"\x00image\xff\r\n--"))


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

    def test_every_fetch_has_its_own_url(self):
        # A URL that was verified before (the image a rollback puts back) may still be cached with the right bytes.
        urls = []

        def urlopen(request, timeout):
            urls.append(request.full_url)
            return io.BytesIO(b"image")
        with mock.patch("urllib.request.urlopen", urlopen):
            self.assertEqual([cdn_hash(7, "f" * 64) for _ in range(3)], [sha(b"image")] * 3)
        self.assertEqual(len(set(urls)), 3)
        self.assertEqual({url.partition("?")[0] for url in urls}, {"https://cdn.imstargg.com/event/map/7.webp"})


class RecordTest(unittest.TestCase):
    def test_a_line_that_cannot_be_written_names_the_change(self):
        log = mock.Mock()
        log.write.side_effect = OSError("No space left on device")
        with self.assertRaisesRegex(OSError, r"7 \(ok\) is not in the log: No space left"):
            upload_maps.record(log, {"id": 7, "result": "ok"})

    def test_a_line_is_on_disk_at_once(self):
        with tempfile.TemporaryDirectory() as tmp, (Path(tmp) / "log.jsonl").open("a", encoding="utf-8") as log:
            upload_maps.record(log, {"id": 7, "result": "ok"})
            self.assertEqual(Path(log.name).read_text(), '{"id": 7, "result": "ok"}\n')


class CommandCase(unittest.TestCase):
    """main() with a fake production; calls holds what it did, in order. Nothing leaves the temporary folder."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.run_dir, self.assets = self.root / "run", self.root / ".assets"
        self.log = self.assets / "map-upload/log.jsonl"
        self.calls, self.logged_at_put = [], []
        self.registered, self.copied, self.copy_failed = [1, 2, 3], None, []
        self.put_errors, self.cdn = {}, {}
        self.free = 12 * 1024 ** 3
        for name, fake in {"assets_root": lambda: self.assets, "committed_sha": lambda path: APPROVED_SHA,
                           "approvals_commit": lambda path: COMMIT, "now": lambda: NOW, "snapshot": self.fake_snapshot,
                           "put_image": self.fake_put, "verify_cdn": self.fake_verify}.items():
            self.patch(f"upload_maps.{name}", fake)
        self.patch("upload_maps.shutil.disk_usage", self.fake_disk_usage)
        self.patch("urllib.request.urlopen", self.no_network)

    def patch(self, target, fake):
        patcher = mock.patch(target, fake)
        patcher.start()
        self.addCleanup(patcher.stop)

    def no_network(self, *args, **kwargs):
        raise AssertionError(f"network call: {args}")

    def fake_disk_usage(self, path):
        self.assertTrue(Path(path).is_relative_to(self.assets))
        return SimpleNamespace(free=self.free)

    def fake_snapshot(self, admin, out):
        self.calls.append(("snapshot", admin, out))
        if self.copied is not None:
            raise self.copied
        return {"items": [{"id": i, "modeId": None, "mapName": "x"} for i in self.registered], "images": {},
                "failed": self.copy_failed, "ambiguousModes": self.registered}

    def fake_put(self, admin, event_id, data):
        self.calls.append(("put", admin, event_id, data))
        self.logged_at_put.append(len(self.log_lines()))
        if event_id in self.put_errors:
            raise self.put_errors[event_id]

    def fake_verify(self, event_id, expected):
        self.calls.append(("verify", event_id, expected))
        got = self.cdn.get(event_id, expected)
        return got == expected, got

    def log_lines(self):
        return [json.loads(line) for line in self.log.read_text(encoding="utf-8").splitlines()] if self.log.is_file() else []

    def write_ids(self, *ids):
        path = self.root / "ids.txt"
        path.write_text("".join(f"{event_id}\n" for event_id in ids))
        return str(path)

    def main(self, *argv):
        out, err, code = io.StringIO(), io.StringIO(), 0
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            try:
                main([str(arg) for arg in argv])
            except SystemExit as raised:
                code = raised.code
        self.assertNotIn("Traceback", err.getvalue())
        return code, out.getvalue(), err.getvalue()

    def puts(self):
        return [call[2] for call in self.calls if call[0] == "put"]


class UploadTest(CommandCase):
    def setUp(self):
        super().setUp()
        for event_id in (1, 2, 3):
            path = self.run_dir / f"event/map/{event_id}.webp"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(image(event_id))
        self.copy_dir = self.assets / "map-upload/20261128-203005"

    def upload(self, *ids, table=None, extra=()):
        (self.run_dir / "manifest.json").write_text(json.dumps(table or manifest(item(1), item(2), item(3))))
        return self.main("upload", "--manifest", self.run_dir / "manifest.json", "--approved", self.write_ids(*ids), *extra)

    def assert_refused(self, result, *reasons):
        code, _, err = result
        self.assertEqual(code, 2)
        for reason in reasons:
            self.assertRegex(err, reason)
        self.assertEqual((self.puts(), self.log_lines()), ([], []))

    def test_production_is_copied_before_the_first_image_and_every_image_is_verified(self):
        code, out, _ = self.upload(2, 1, extra=("--admin", "http://localhost:9999/"))
        admin = "http://localhost:9999"
        self.assertEqual(code, 0)
        self.assertEqual(self.calls, [
            ("snapshot", admin, self.copy_dir),
            ("put", admin, 1, image(1)), ("verify", 1, sha(image(1))),
            ("put", admin, 2, image(2)), ("verify", 2, sha(image(2)))])
        self.assertRegex(out, r"(?m)^1\tok$")
        self.assertIn(str(self.copy_dir), out)

    def test_the_default_admin_is_the_local_one(self):
        self.upload(1)
        self.assertEqual(self.calls[0][1], "http://localhost:8080")

    def test_each_upload_is_logged(self):
        self.upload(1, 2)
        self.upload_more()
        lines = self.log_lines()
        self.assertEqual([list(line) for line in lines], [LOG_FIELDS] * 3)
        self.assertEqual(lines[0], {
            "action": "upload", "id": 1, "sha256": sha(image(1)), "run": str(self.run_dir), "gameVersion": "70.648",
            "approvalsCommit": COMMIT, "snapshot": str(self.copy_dir), "at": "2026-11-28T20:30:05+09:00", "result": "ok"})
        self.assertEqual([line["id"] for line in lines], [1, 2, 3])
        self.assertEqual(self.logged_at_put, [0, 1, 2])  # each line is written before the next image goes out

    def upload_more(self):
        with mock.patch("upload_maps.now", lambda: NOW + timedelta(seconds=1)):
            self.assertEqual(self.upload(3)[0], 0)

    def test_the_run_folder_is_logged_as_an_absolute_path(self):
        (self.run_dir / "manifest.json").write_text(json.dumps(manifest(item(1))))
        with contextlib.chdir(self.run_dir):
            self.main("upload", "--manifest", "manifest.json", "--approved", self.write_ids(1))
        self.assertEqual(self.log_lines()[0]["run"], str(self.run_dir))

    def test_a_failure_is_logged_and_the_others_still_go_out(self):
        self.put_errors = {1: urllib.error.URLError("refused")}
        self.cdn = {2: "0" * 64}
        code, out, err = self.upload(1, 2, 3)
        self.assertEqual((code, self.puts()), (2, [1, 2, 3]))
        results = [line["result"] for line in self.log_lines()]
        self.assertRegex(results[0], r"^failed: .*refused")
        self.assertRegex(results[1], rf"^failed: .*CDN.*{'0' * 64}")
        self.assertEqual(results[2], "ok")
        self.assertEqual([line["sha256"] for line in self.log_lines()], [sha(image(i)) for i in (1, 2, 3)])
        self.assertRegex(out, r"^(.*\n)?3\tok\n")
        self.assertNotRegex(out, r"(?m)^[12]\tok")
        self.assertRegex(err, r"(?m)^failed ids: 1, 2$")

    def test_an_error_with_line_breaks_stays_one_log_line(self):
        self.put_errors = {1: RuntimeError("a\nb c\udcff")}
        self.upload(1, 2)
        self.assertEqual([line["id"] for line in self.log_lines()], [1, 2])

    def test_an_interrupted_image_is_logged(self):
        self.put_errors = {1: KeyboardInterrupt()}
        with self.assertRaises(KeyboardInterrupt):
            self.upload(1, 2)
        line, = self.log_lines()
        self.assertRegex(line["result"], "^failed: ")
        self.assertEqual(self.puts(), [1])

    def test_an_unwritable_log_uploads_nothing(self):
        self.log.mkdir(parents=True)
        code, _, err = self.upload(1)
        self.assertEqual((code, self.puts()), (2, []))
        self.assertIn("log.jsonl", err)

    def test_a_change_that_cannot_be_logged_stops_the_run(self):
        with mock.patch("upload_maps.record", side_effect=OSError("No space left on device")):
            code, _, err = self.upload(1, 2)
        self.assertEqual((code, self.puts()), (2, [1]))
        self.assertIn("No space left", err)

    def test_an_event_without_an_image_yet_is_uploaded(self):
        # fake_snapshot has no previous image of any event
        self.assertEqual((self.upload(1)[0], self.puts()), (0, [1]))

    def test_an_unregistered_event_uploads_nothing(self):
        self.registered = [1]
        self.assert_refused(self.upload(1, 2, 3), r"등록되지 않은 이벤트", r"\b2, 3\b")

    def test_snapshot_failure_uploads_nothing(self):
        for error in (urllib.error.URLError("refused"), http.client.IncompleteRead(b""), KeyError("brawlStarsId"),
                      ValueError("Event 5 has unknown mode: X")):
            with self.subTest(error=error):
                self.copied = error
                with mock.patch("upload_maps.now", lambda: NOW + timedelta(seconds=len(self.calls))):
                    self.assert_refused(self.upload(1), "[Cc]opy", "nothing was uploaded")

    def test_an_image_missing_from_the_copy_uploads_nothing(self):
        for failed in ([1], [700]):  # an approved event, and another one
            with self.subTest(failed=failed):
                self.copy_failed = failed
                with mock.patch("upload_maps.now", lambda: NOW + timedelta(seconds=failed[0])):
                    self.assert_refused(self.upload(1), "[Cc]opy", rf"\b{failed[0]}\b", "nothing was uploaded")

    def test_an_earlier_copy_is_never_written_over(self):
        self.copy_dir.mkdir(parents=True)
        self.assert_refused(self.upload(1), "20261128-203005")
        self.assertEqual(self.calls, [])

    def test_a_nearly_full_disk_uploads_nothing(self):
        self.free = 1024 ** 3 - 1
        self.assert_refused(self.upload(1), "free")
        self.assertEqual(self.calls, [])
        self.assertFalse(self.copy_dir.exists())
        self.free += 1
        self.assertEqual((self.upload(1)[0], self.puts()), (0, [1]))

    def test_a_refused_plan_exits_2_with_the_reasons_before_anything_else(self):
        refusals = {
            "not in the manifest": dict(ids=(1, 9)), "review": dict(table=manifest(item(1, "review"))),
            "No approved ids": dict(ids=()), "approvals": dict(table=manifest(item(1), approvals={"sha256": "b" * 64})),
            "checks.screenRegression": dict(table=manifest(item(1), **checks(screenRegression={"passed": None}))),
            "checks.liveData": dict(table=manifest(item(1), **checks(liveData={"passed": False})))}
        for reason, case in refusals.items():
            with self.subTest(reason):
                self.assert_refused(self.upload(*case.get("ids", (1,)), table=case.get("table")), reason)
        self.assertEqual(self.calls, [])

    def test_the_committed_approvals_are_compared(self):
        with mock.patch("upload_maps.committed_sha", lambda path: {upload_maps.APPROVALS: "b" * 64}[path]):
            self.assert_refused(self.upload(1), "approvals")
        with mock.patch("upload_maps.committed_sha", side_effect=ValueError("approvals.json is not committed")):
            self.assert_refused(self.upload(1), "not committed")

    def test_an_unreadable_approved_file_exits_2_with_the_reason(self):
        self.assert_refused(self.upload(1, "abc"), "abc")
        path = self.run_dir / "manifest.json"
        self.assert_refused(self.main("upload", "--manifest", path, "--approved", self.root / "none.txt"), "none.txt")
        path = self.root / "none.json"
        self.assert_refused(self.main("upload", "--manifest", path, "--approved", self.write_ids(1)), "none.json")

    def test_a_missing_file_uploads_nothing(self):
        (self.run_dir / "event/map/2.webp").unlink()
        for extra in ((), ("--dry-run",)):
            with self.subTest(extra=extra):
                self.assert_refused(self.upload(1, 2, extra=extra), r"missing.*: 2$")
        self.assertEqual(self.calls, [])

    def test_a_changed_file_uploads_nothing(self):
        (self.run_dir / "event/map/2.webp").write_bytes(b"edited")
        for extra in ((), ("--dry-run",)):
            with self.subTest(extra=extra):
                self.assert_refused(self.upload(1, 2, extra=extra), r"sha256.*: 2$")
        self.assertEqual(self.calls, [])

    def test_a_file_that_changes_after_the_check_is_not_sent(self):
        def snapshot(admin, out):
            (self.run_dir / "event/map/1.webp").write_bytes(b"edited")
            return self.fake_snapshot(admin, out)
        with mock.patch("upload_maps.snapshot", snapshot):
            code, _, _ = self.upload(1, 2)
        self.assertEqual((code, self.puts()), (2, [2]))
        self.assertEqual([line["result"][:7] for line in self.log_lines()], ["failed:", "ok"])

    def test_a_dry_run_only_prints_the_plan(self):
        code, out, _ = self.upload(1, 2, extra=("--dry-run",))
        self.assertEqual((code, self.calls), (0, []))
        self.assertIn(f"1\t{self.run_dir / 'event/map/1.webp'}", out)
        self.assertRegex(out, "dry run: 2 maps")
        self.assertFalse(self.assets.exists())


class RollbackTest(CommandCase):
    def setUp(self):
        super().setUp()
        self.copy_dir = self.assets / "map-upload/20261128-200000"
        (self.copy_dir / "event/map").mkdir(parents=True)
        saved = {"3": None, "4": {"error": "HTTP Error 403"}}
        for event_id in (1, 2):
            (self.copy_dir / f"event/map/{event_id}.webp").write_bytes(self.old(event_id))
            saved[str(event_id)] = {"imageUrl": "x", "sha256": sha(self.old(event_id)), "bytes": 5}
        (self.copy_dir / "registered.json").write_text(json.dumps(saved))

    @staticmethod
    def old(event_id):
        return f"old {event_id}".encode()

    def rollback(self, *ids, extra=()):
        return self.main("rollback", "--snapshot", self.copy_dir, "--ids", self.write_ids(*ids), *extra)

    def test_rollback_puts_back_the_saved_image_and_reports_missing_ones(self):
        code, out, err = self.rollback(3, 2, 1, extra=("--admin", "http://localhost:9999/"))
        admin = "http://localhost:9999"
        self.assertEqual(code, 2)
        self.assertEqual(self.calls, [
            ("put", admin, 1, self.old(1)), ("verify", 1, sha(self.old(1))),
            ("put", admin, 2, self.old(2)), ("verify", 2, sha(self.old(2)))])
        self.assertRegex(out, r"(?m)^1\tok$")
        self.assertRegex(err, r"(?m)^3\t이전 이미지 없음$")

    def test_a_whole_rollback_exits_0_and_is_logged(self):
        self.assertEqual(self.rollback(1, 2)[0], 0)
        lines = self.log_lines()
        self.assertEqual([list(line) for line in lines], [LOG_FIELDS] * 2)
        self.assertEqual(lines[0], {
            "action": "rollback", "id": 1, "sha256": sha(self.old(1)), "run": None, "gameVersion": None,
            "approvalsCommit": None, "snapshot": str(self.copy_dir), "at": "2026-11-28T20:30:05+09:00", "result": "ok"})

    def test_an_event_outside_the_copy_is_reported_as_such(self):
        code, _, err = self.rollback(1, 9)
        self.assertEqual((code, self.puts()), (2, [1]))
        self.assertRegex(err, r"(?m)^9\t이전 이미지 없음 \(.*not in the copy.*\)$")

    def test_an_image_the_copy_could_not_save_is_not_called_absent(self):
        code, _, err = self.rollback(1, 4)
        self.assertEqual((code, self.puts()), (2, [1]))
        self.assertRegex(err, r"(?m)^4\t.*HTTP Error 403")
        self.assertNotIn("이전 이미지 없음", err)

    def test_a_damaged_copy_is_not_put_back(self):
        (self.copy_dir / "event/map/1.webp").write_bytes(b"cut")
        (self.copy_dir / "event/map/2.webp").unlink()
        code, out, err = self.rollback(1, 2)
        self.assertEqual((code, self.puts(), out), (2, [], ""))
        self.assertRegex(err, r"(?m)^failed ids: 1, 2$")
        self.assertEqual([line["result"][:7] for line in self.log_lines()], ["failed:"] * 2)

    def test_a_failed_rollback_is_logged_and_exits_2(self):
        self.put_errors = {1: urllib.error.URLError("refused")}
        self.cdn = {2: "0" * 64}
        self.assertEqual((self.rollback(1, 2)[0], self.puts()), (2, [1, 2]))
        self.assertRegex(self.log_lines()[0]["result"], "^failed: .*refused")
        self.assertRegex(self.log_lines()[1]["result"], "^failed: .*CDN")

    def test_nothing_to_put_back_exits_2(self):
        self.assertEqual(self.rollback(3), (2, "", "3\t이전 이미지 없음\n"))
        self.assertEqual((self.calls, self.log_lines()), ([], []))

    def test_bad_ids_or_a_folder_that_is_no_copy_exit_2(self):
        for ids, reason in ((("abc",), "abc"), ((1, 1), "Duplicate ids: 1"), ((), "No ids")):
            with self.subTest(ids):
                code, _, err = self.rollback(*ids)
                self.assertEqual(code, 2)
                self.assertRegex(err, reason)
        (self.copy_dir / "registered.json").unlink()
        code, _, err = self.rollback(1)
        self.assertEqual(code, 2)
        self.assertIn("registered.json", err)
        self.assertEqual(self.calls, [])

    def test_the_copy_folder_is_logged_as_an_absolute_path(self):
        ids = self.write_ids(1)
        with contextlib.chdir(self.copy_dir.parent):
            self.main("rollback", "--snapshot", self.copy_dir.name, "--ids", ids)
        self.assertEqual(self.log_lines()[0]["snapshot"], str(self.copy_dir))


class NowTest(unittest.TestCase):
    def test_the_logged_time_says_its_offset(self):
        self.assertIsNotNone(upload_maps.now().utcoffset())


class RealSnapshotTest(CommandCase):
    def test_the_copy_the_upload_takes_is_the_one_a_rollback_reads(self):
        old, cdn = b"old 1", "https://cdn.imstargg.com/event/map/1.webp"
        bodies = {"http://localhost:8080/events": [
                      {"brawlStarsId": 1, "modeBrawlStarsName": "KNOCKOUT", "mapName": "x", "mapImageUrl": cdn},
                      {"brawlStarsId": 2, "modeBrawlStarsName": "KNOCKOUT", "mapName": "new", "mapImageUrl": None}],
                  "http://localhost:8080/event-modes": [{"brawlStarsId": 20, "brawlStarsName": "KNOCKOUT"}]}
        bodies = {url: json.dumps(body).encode() for url, body in bodies.items()} | {cdn: old}
        (self.run_dir / "event/map").mkdir(parents=True)
        for event_id in (1, 2):
            (self.run_dir / f"event/map/{event_id}.webp").write_bytes(image(event_id))
        (self.run_dir / "manifest.json").write_text(json.dumps(manifest(item(1), item(2))))
        ids = self.write_ids(1, 2)

        def urlopen(request, timeout):
            return io.BytesIO(bodies[request.full_url.partition("?")[0]])
        with mock.patch("upload_maps.snapshot", registered.snapshot), mock.patch("urllib.request.urlopen", urlopen):
            self.assertEqual(self.main("upload", "--manifest", self.run_dir / "manifest.json", "--approved", ids)[0], 0)
        code, out, err = self.main("rollback", "--snapshot", self.log_lines()[0]["snapshot"], "--ids", ids)
        self.assertEqual((code, out, err), (2, "1\tok\n", "2\t이전 이미지 없음\n"))
        self.assertEqual([call[2:] for call in self.calls if call[0] == "put"], [(1, image(1)), (2, image(2)), (1, old)])
