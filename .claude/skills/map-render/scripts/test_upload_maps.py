import contextlib
import functools
import hashlib
import http.client
import io
import json
import os
import re
import shutil
import signal
import socket
import struct
import subprocess
import sys
import tempfile
import unittest
import urllib.error
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

import registered
import upload_maps
from upload_maps import (approvals_commit, cdn_hash, changed_files, committed_sha, committed_tree, linked_files, main,
                         missing_files, plan_uploads, put_image, read_history, read_ids, record, verify_cdn)

SCRIPTS = Path(__file__).resolve().parent
APPROVED_SHA = "a" * 64  # the committed approvals file
RULES_SHA, FORMAT_SHA, TREE = "d" * 64, "e" * 64, "f" * 40  # the committed rules, output format and skill folder
COMMITTED = {"approvals": APPROVED_SHA, "rules": RULES_SHA, "outputFormat": FORMAT_SHA, "tree": TREE}
COMMIT = "c" * 40
CDN = "https://cdn.imstargg.com/event/map"
NOW = datetime(2026, 11, 28, 20, 30, 5, tzinfo=timezone(timedelta(hours=9)))
LOG_FIELDS = ["action", "id", "sha256", "run", "gameVersion", "approvalsCommit", "snapshot", "at", "result"]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def webp(text):
    body = b"WEBP" + text.encode()
    return b"RIFF" + struct.pack("<I", len(body)) + body


def image(event_id):
    return webp(f"new {event_id}")


def old(event_id):
    return webp(f"old {event_id}")


def saved(event_id, data=None, url=None):
    """What a production copy records about a saved image."""
    data = old(event_id) if data is None else data
    return {"imageUrl": url or f"{CDN}/{event_id}.webp", "sha256": sha(data), "bytes": len(data)}


def item(event_id, status="ready", **change):
    file = {"ready": f"event/map/{event_id}.webp", "review": f"review/event/map/{event_id}.webp"}.get(status)
    return {"id": event_id, "status": status, "file": file, "sha256": sha(image(event_id)), "blocked": [],
            "blockingHits": []} | change


def manifest(*items, **change):
    return {"items": list(items), "provenance": {"gameVersion": "70.648"}, "approvals": {"sha256": APPROVED_SHA},
            "rules": {"sha256": RULES_SHA}, "outputFormat": {"version": 1, "sha256": FORMAT_SHA},
            "code": {"tree": TREE, "dirty": False},
            "checks": {"liveData": {"passed": True, "failures": []},
                       "screenRegression": {"passed": True, "screens": {}, "held": [{"screen": 15}], "skipped": False}}
            } | change


def without(table, key):
    return {name: value for name, value in table.items() if name != key}


def checks(**change):
    return {"checks": manifest()["checks"] | change}


def http_error(code=500, body=b""):
    return urllib.error.HTTPError("http://localhost:8080", code, "Server Error", {}, io.BytesIO(body))


class PlanTest(unittest.TestCase):
    def refusal(self, approved, *items, committed=COMMITTED, **change):
        with self.assertRaises(ValueError) as raised:
            plan_uploads(manifest(*items, **change), approved, committed)
        return str(raised.exception)

    def test_only_ready_maps_with_checks_and_committed_approvals_are_planned(self):
        items = [item(1), item(2), item(3), item(4, "review"), item(5, "blocked"), item(6, "waiting-data")]
        self.assertEqual(plan_uploads(manifest(*items), [2, 1], COMMITTED),
                         [(1, Path("event/map/1.webp")), (2, Path("event/map/2.webp"))])
        for event_id, status in ((4, "review"), (5, "blocked"), (6, "waiting-data")):
            with self.subTest(status):
                self.assertRegex(self.refusal([1, event_id], *items), rf"(?m)^{event_id}: .*{status}")

    def test_duplicate_unknown_and_imageless_ids_refuse_the_whole_run(self):
        for approved, reason in (([1, 1], r"^1: .*2 times"), ([1, 9], r"^9: not in the manifest"), ([2], r"^2: .*no image"),
                                 ([], "No approved ids")):
            with self.subTest(approved):
                self.assertRegex(self.refusal(approved, item(1), item(2, file=None)), rf"(?m){reason}")

    def test_only_the_maps_own_image_of_the_run_is_planned(self):
        for file in ("event/map/2.webp", "review/event/map/1.webp", "../run/event/map/1.webp", "/tmp/event/map/1.webp",
                     "./event/map/1.webp", "event/map/01.webp"):
            with self.subTest(file):
                self.assertRegex(self.refusal([1], item(1, file=file)), r"(?m)^1: .*" + re.escape(file))

    def test_a_ready_map_with_something_left_that_blocks_it_is_refused(self):
        for change in ({"blocked": [{"kind": "input-error"}]}, {"blockingHits": ["a|b|c"]}, {"blocked": None}):
            with self.subTest(change):
                key, = change
                self.assertRegex(self.refusal([1], item(1, **change)), rf"(?m)^1: .*{key}")

    def test_a_manifest_without_a_key_says_which(self):
        for key in ("items", "provenance", "approvals", "checks"):
            with self.subTest(key), self.assertRaisesRegex(ValueError, rf"\b{key}\b.* not in the manifest"):
                plan_uploads(without(manifest(item(1)), key), [1], COMMITTED)
        for key in ("status", "file", "sha256", "blocked", "blockingHits"):
            with self.subTest(key):
                self.assertRegex(self.refusal([1], without(item(1), key)), rf"(?m)^1: {key} is not in the manifest$")
        self.assertRegex(self.refusal([1], item(1), {"status": "ready"}), r"items\[1\]\.id is not in the manifest")
        for table in ([], None, {"items": None}):
            with self.subTest(table), self.assertRaisesRegex(ValueError, "items"):
                plan_uploads(table, [1], COMMITTED)
        self.assertRegex(self.refusal([1], item(1), provenance={}), r"provenance\.gameVersion is not in the manifest")

    def test_an_id_the_manifest_lists_twice_is_refused(self):
        self.assertRegex(self.refusal([1], item(1), item(1, sha256="0" * 64)), r"(?m)^1: .*manifest")

    def test_uncommitted_approvals_refuse_the_upload(self):
        self.assertIn("approvals", self.refusal([1], item(1), committed=COMMITTED | {"approvals": "b" * 64}))
        for change in ({"approvals": {}}, {"approvals": None}):
            with self.subTest(change):
                self.assertIn("approvals", self.refusal([1], item(1), **change))

    def test_the_run_must_be_drawn_by_the_committed_rules_format_and_code(self):
        # A rules table, an output format or a script that is not the committed one may release or draw what nobody saw.
        cases = {
            "rules: the run did not use the committed rules": [
                {"committed": COMMITTED | {"rules": "0" * 64}}, {"rules": {"sha256": "0" * 64}}],
            "rules.sha256 is not in the manifest": [{"rules": None}, {"rules": {}}],
            "outputFormat: the run did not use the committed output format": [
                {"committed": COMMITTED | {"outputFormat": "0" * 64}}, {"outputFormat": {"version": 1, "sha256": "0"}}],
            "outputFormat.sha256 is not in the manifest": [{"outputFormat": None}, {"outputFormat": {"version": 1}}],
            "code: the run was drawn by other scripts than the committed ones": [
                {"committed": COMMITTED | {"tree": "0" * 40}}, {"code": {"tree": "0" * 40, "dirty": False}},
                {"code": {"tree": None, "dirty": True}}],
            "code: the skill folder had uncommitted changes": [{"code": {"tree": TREE, "dirty": True}},
                                                               {"code": {"tree": TREE, "dirty": None}}],
            "code.tree is not in the manifest": [{"code": None}, {"code": {"dirty": False}}],
        }
        for reason, changes in cases.items():
            for change in changes:
                with self.subTest(reason, change=change):
                    self.assertIn(reason, self.refusal([1], item(1), **change))
        self.assertEqual(plan_uploads(manifest(item(1)), [1], COMMITTED), [(1, Path("event/map/1.webp"))])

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
        message = self.refusal([1, 4, 9], item(1), item(4, "review"), committed=COMMITTED | {"approvals": "b" * 64},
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

    def test_the_tree_is_that_of_the_folder_at_head(self):
        folder = self.repo / "skill"
        self.commit(self.path, b"1")
        self.assertEqual(committed_tree(folder), self.git("rev-parse", "HEAD:skill"))
        (folder / "new.txt").write_text("not committed")
        self.assertEqual(committed_tree(folder), self.git("rev-parse", "HEAD:skill"))
        with tempfile.TemporaryDirectory() as plain, self.assertRaisesRegex(ValueError, "git has no committed"):
            committed_tree(Path(plain))

    def test_the_committed_state_is_of_the_skill_s_files_and_folder(self):
        with mock.patch("upload_maps.committed_sha", lambda path: path.name), \
                mock.patch("upload_maps.committed_tree", lambda folder: str(folder)):
            self.assertEqual(upload_maps.committed_state(), {
                "approvals": "approvals.json", "rules": "rules.json", "outputFormat": "output-format.json",
                "tree": str(upload_maps.SKILL)})
        self.assertEqual(upload_maps.SKILL, Path(upload_maps.__file__).resolve().parent.parent)
        for path in (upload_maps.RULES, upload_maps.OUTPUT_FORMAT):
            self.assertEqual((path.parent, path.is_file()), (upload_maps.REFERENCES, True))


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


    def test_a_file_behind_a_link_is_reported(self):
        for folder in ("real/event/map", "run/event/map", "linked"):
            (self.root / folder).mkdir(parents=True)
        root = self.root.resolve()
        for event_id in (1, 2):
            (root / f"real/event/map/{event_id}.webp").write_bytes(b"x")
        (root / "run/event/map/1.webp").write_bytes(b"x")
        (root / "run/event/map/2.webp").symlink_to(root / "real/event/map/2.webp")
        (root / "run/event/map/3.webp").symlink_to(root / "run/event/map/1.webp")  # another map's image
        (root / "linked/event").symlink_to(root / "real/event")
        plan = [(event_id, Path(f"event/map/{event_id}.webp")) for event_id in (1, 2)]
        self.assertEqual(linked_files([*plan, (3, Path("event/map/3.webp"))], root / "run"), [2, 3])
        self.assertEqual(linked_files(plan, root / "linked"), [1, 2])


class ReadIdsTest(unittest.TestCase):
    def read(self, text):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "ids.txt"
            path.write_bytes(text.encode())
            return read_ids(path)

    def test_one_id_per_line(self):
        self.assertEqual(self.read("15000001\n\n  15000002 \r\n15000003"), [15000001, 15000002, 15000003])

    def test_anything_but_ascii_digits_is_refused(self):
        for line in ("abc", "+1", "-1", "1_5", "\uff11\uff15", "\u0661", "1 2", "1,2", "1.0", "\ufeff1", "1\u20282",
                     "1\x0b2", "0x1"):
            with self.subTest(line), self.assertRaisesRegex(ValueError, "line 2"):
                self.read(f"7\n{line}\n")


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

    def answers(self, *answers):
        waits, rest = [], iter(answers)

        def fetch(event_id, expected):
            answer = next(rest)
            if isinstance(answer, BaseException):
                raise answer
            return answer
        try:
            return verify_cdn(7, "new", fetch=fetch, sleep=waits.append), waits
        except BaseException as error:
            return error, waits

    def test_a_failed_request_is_tried_again(self):
        reset = ConnectionResetError("reset")
        self.assertEqual(self.answers(reset, "new"), ((True, "new"), [5]))
        self.assertEqual(self.answers("old", reset, "new"), ((True, "new"), [5, 5]))
        self.assertEqual(self.answers(reset, "old", "old"), ((False, "old"), [5, 5]))
        self.assertEqual(self.answers(reset, reset, reset), (reset, [5, 5]))
        self.assertEqual(self.answers("old", "old", reset), (reset, [5, 5]))  # the hash from before is not the answer

    def test_an_interrupt_is_not_tried_again(self):
        error, waits = self.answers(KeyboardInterrupt(), "new")
        self.assertIsInstance(error, KeyboardInterrupt)
        self.assertEqual(waits, [])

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
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.log = Path(tmp.name) / "log.jsonl"

    def entry(self, result="ok", event_id=7):
        return {"id": event_id, "result": result}

    def test_a_line_is_appended_and_synced(self):
        synced = []

        def fsync(descriptor):
            synced.append(self.log.read_text())
        with mock.patch("upload_maps.os.fsync", fsync):
            record(self.log, self.entry())
            record(self.log, self.entry("a\nb c\udcff"))
        lines = self.log.read_text().splitlines()
        self.assertEqual([json.loads(line) for line in lines], [self.entry(), self.entry("a\nb c\udcff")])
        self.assertEqual(synced, [lines[0] + "\n", "\n".join(lines) + "\n"])

    def test_a_cut_line_does_not_swallow_the_next_one(self):
        for cut in ('{"id": 1, "resu', "\n", "", '{"id": 1, "result": "ok"}\n'):
            with self.subTest(cut):
                self.log.write_text(cut)
                record(self.log, self.entry())
                self.assertEqual(self.log.read_text(), cut + ("\n" if cut[-1:] not in ("", "\n") else "")
                                 + '{"id": 7, "result": "ok"}\n')

    def test_a_short_write_is_finished(self):
        write = os.write
        with mock.patch("upload_maps.os.write", lambda descriptor, data: write(descriptor, data[:5])):
            record(self.log, self.entry())
        self.assertEqual(json.loads(self.log.read_text()), self.entry())

    def test_a_line_that_cannot_be_written_names_the_change(self):
        for result, state in (("ok", "ok"), ("started", "not sent")):
            for call in ("write", "fsync", "open"):
                with (self.subTest(result, call=call),
                      mock.patch(f"upload_maps.os.{call}", side_effect=OSError("No space left on device")),
                      self.assertRaisesRegex(OSError, rf"^7: {state}\b.* not in the log.*No space left")):
                    record(self.log, self.entry(result))


class HistoryTest(unittest.TestCase):
    """What the log says of the images of event 1."""

    def history(self, *lines):
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / "log.jsonl"
            text = [line if isinstance(line, str) else json.dumps(dict(zip(("action", "id", "sha256", "result"), line)))
                    for line in lines]
            log.write_text("".join(f"{line}\n" for line in text))
            self.err = io.StringIO()
            with contextlib.redirect_stderr(self.err):
                return read_history(log)[1]

    def uploads(self, *pairs):
        found = self.history(*(("upload", 1, sha256, result) for sha256, result in pairs))
        return found.last, found.sent

    def test_what_was_or_may_have_been_uploaded_counts(self):
        for result in ("ok", "failed: sent, CDN has new image: x", "failed: sent, CDN has old image: x",
                       "failed: sent, CDN unknown: x"):
            for lines in ([("n", "started"), ("n", result)], [("n", result)]):
                with self.subTest(lines):
                    self.assertEqual(self.uploads(*lines), (("upload", "n"), {"n"}))
        self.assertEqual(self.uploads(("n", "started")), (("upload", "n"), {"n"}))  # cut off: it may have gone out
        self.assertEqual(self.uploads(("a", "ok"), ("b", "failed: sent, CDN unknown: x")), (("upload", "b"), {"a", "b"}))

    def test_what_did_not_go_out_does_not_count(self):
        nothing = (("", ""), set())
        self.assertEqual(self.uploads(("n", "started"), ("n", "failed: not sent: x")), nothing)
        self.assertEqual(self.uploads(("n", "failed: not sent: x")), nothing)
        self.assertEqual(self.uploads(("a", "ok"), ("n", "started"), ("n", "failed: not sent: x")), (("upload", "a"), {"a"}))
        # production held n when it was copied: n is what is there now, though it was not sent
        self.assertEqual(self.uploads(("a", "ok"), ("n", "skipped: already in production")), (("upload", "n"), {"a"}))

    def test_a_later_attempt_that_did_not_go_out_does_not_clear_an_earlier_one(self):
        for earlier in ("started", "ok", "failed: sent, CDN unknown: x"):
            with self.subTest(earlier):
                self.assertEqual(self.uploads(("n", "started"), ("n", earlier), ("n", "started"), ("n", "failed: not sent: x")),
                                 (("upload", "n"), {"n"}))

    def test_a_result_ends_its_start(self):
        for result in ("ok", "failed: sent, CDN unknown: x"):
            with self.subTest(result):
                self.assertEqual(self.uploads(("n", "started"), ("n", result), ("n", "failed: not sent: x")),
                                 (("upload", "n"), {"n"}))
        self.assertEqual(self.uploads(("n", "started"), ("n", "failed: not sent: x"), ("n", "ok"), ("n", "failed: not sent: x")),
                         (("upload", "n"), {"n"}))

    def test_only_a_rollback_that_is_confirmed_says_what_is_in_production(self):
        upload = ("upload", 1, "n", "ok")
        for result in ("started", "failed: sent, CDN unknown: x", "failed: not sent: x"):
            with self.subTest(result):
                found = self.history(upload, ("rollback", 1, "o", result))
                self.assertEqual((found.last, found.sent), (("upload", "n"), {"n"}))
        found = self.history(upload, ("rollback", 1, "o", "started"), ("rollback", 1, "o", "ok"))
        self.assertEqual((found.last, found.sent), (("rollback", "o"), {"n"}))
        self.assertEqual(self.history(upload, ("rollback", 1, "o", "ok"), upload).last, ("upload", "n"))

    def test_a_skipped_upload_is_what_a_rollback_goes_back_from(self):
        # K: a and b went out, a was put back, b came back outside the tool and the next upload skipped it
        k = self.history(("upload", 1, "a", "started"), ("upload", 1, "a", "ok"), ("upload", 1, "b", "started"),
                         ("upload", 1, "b", "ok"), ("rollback", 1, "a", "ok"), ("upload", 1, "b", "skipped: already in production"))
        self.assertEqual((k.last, k.refusal("a"), k.refusal("b")), (("upload", "b"), None, "사본이 새 그림과 같음"))
        # L: a went out, then production held b when the next upload copied it
        l = self.history(("upload", 1, "a", "ok"), ("upload", 1, "b", "skipped: already in production"))
        self.assertEqual((l.last, l.refusal("a"), l.refusal("b")), (("upload", "b"), None, "사본이 새 그림과 같음"))

    def test_an_image_a_copy_holds_is_not_refused_for_how_it_was_sent(self):
        # the copy came from production (check_production), so production held the image when it was copied
        found = self.history(("upload", 1, "a", "started"), ("upload", 1, "b", "started"), ("upload", 1, "b", "ok"))
        self.assertEqual((found.last, found.refusal("a"), found.refusal("b")), (("upload", "b"), None, "사본이 새 그림과 같음"))
        back = self.history(("upload", 1, "b", "ok"), ("rollback", 1, "a", "ok"))
        self.assertEqual((back.refusal("a"), back.refusal("b")), ("이미 그 그림", None))

    def test_a_result_that_did_not_go_out_takes_back_only_the_start_of_its_own_image(self):
        # G: two runs started two images; the first one's result says it was not sent
        g = self.uploads(("n1", "started"), ("n2", "started"), ("n1", "failed: not sent: x"))
        self.assertEqual(g, (("upload", "n2"), {"n2"}))
        self.assertEqual(self.uploads(("n1", "started"), ("n2", "started"), ("n2", "failed: not sent: x")),
                         (("upload", "n1"), {"n1"}))
        self.assertEqual(self.uploads(("n1", "started"), ("n2", "started"), ("n1", "failed: not sent: x"),
                                      ("n2", "failed: not sent: x")), (("", ""), set()))
        self.assertEqual(self.uploads(("a", "ok"), ("n", "failed: not sent: x")), (("upload", "a"), {"a"}))

    def test_the_lines_of_other_events_do_not_count(self):
        found = self.history(("upload", 1, "a", "ok"), ("upload", 2, "b", "started"), ("rollback", 2, "c", "ok"),
                             ("upload", 2, "a", "failed: not sent: x"))
        self.assertEqual((found.last, found.sent), (("upload", "a"), {"a"}))

    def test_a_cut_line_is_named_and_skipped(self):
        found = self.history(("upload", 1, "a", "ok"), '{"action": "upload", "id": 1, "sha', "", "[]",
                             '{"action": "upload"}', ("upload", 1, "c", "ok"))
        self.assertEqual(found.sent, {"a", "c"})
        self.assertEqual(re.findall(r"line (\d+)", self.err.getvalue()), ["2", "4", "5"])

    def test_no_log_is_no_history(self):
        self.assertEqual(dict(read_history(Path("/nonexistent/log.jsonl"))), {})


class CommandCase(unittest.TestCase):
    """main() with a fake production; calls holds what it did, in order. Nothing leaves the temporary folder."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.run_dir, self.assets = self.root / "run", self.root / ".assets"
        self.log = self.assets / "map-upload/log.jsonl"
        self.calls, self.logged_at_put, self.network = [], [], []
        self.images = {1: saved(1), 2: saved(2), 3: None}  # in production: 3 has no image yet
        self.copied, self.copy_failed = None, []
        self.put_errors, self.cdn = {}, {}
        self.free = 12 * 1024 ** 3
        for name, fake in {"assets_root": lambda: self.assets, "committed_state": lambda: dict(COMMITTED),
                           "approvals_commit": lambda path: COMMIT, "now": lambda: NOW, "snapshot": self.fake_snapshot,
                           "put_image": self.fake_put, "verify_cdn": self.fake_verify}.items():
            self.patch(f"upload_maps.{name}", fake)
        self.patch("upload_maps.shutil.disk_usage", self.fake_disk_usage)
        self.patch("urllib.request.urlopen", self.no_network)
        # what reaches the network inside a change would only become its "failed" line
        self.addCleanup(lambda: self.assertEqual(self.network, []))

    def patch(self, target, fake):
        patcher = mock.patch(target, fake)
        patcher.start()
        self.addCleanup(patcher.stop)

    def no_network(self, *args, **kwargs):
        self.network.append(args)
        raise AssertionError(f"network call: {args}")

    def fake_disk_usage(self, path):
        self.assertTrue(Path(path).is_relative_to(self.assets))
        return SimpleNamespace(free=self.free)

    def fake_snapshot(self, admin, out):
        self.calls.append(("snapshot", admin, out))
        if self.copied is not None:
            raise self.copied
        return {"items": [{"id": i, "modeId": None, "mapName": "x"} for i in self.images], "images": self.images,
                "failed": self.copy_failed, "ambiguousModes": [], "withoutMode": list(self.images)}

    def fake_put(self, admin, event_id, data):
        self.calls.append(("put", admin, event_id, data))
        self.logged_at_put.append([line["result"] for line in self.log_lines()])
        if event_id in self.put_errors:
            raise self.put_errors[event_id]

    def fake_verify(self, event_id, expected):
        self.calls.append(("verify", event_id, expected))
        got = self.cdn.get(event_id, expected)
        if isinstance(got, BaseException):
            raise got
        return got == expected, got

    def log_lines(self):
        return [json.loads(line) for line in self.log.read_text(encoding="utf-8").splitlines()] if self.log.is_file() else []

    def results(self):
        """The last line of each change."""
        return {line["id"]: line["result"] for line in self.log_lines()}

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
            except KeyboardInterrupt:  # would end the whole test run
                code = "interrupted"
        self.assertNotIn("Traceback", err.getvalue())
        return code, out.getvalue(), err.getvalue()

    def puts(self):
        return [call[2] for call in self.calls if call[0] == "put"]


class UploadCase(CommandCase):
    def setUp(self):
        super().setUp()
        for event_id in (1, 2, 3):
            path = self.run_dir / f"event/map/{event_id}.webp"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(image(event_id))
        self.copy_dir = self.assets / "map-upload/20261128-203005"

    def upload(self, *ids, table=None, extra=(), second=0):
        (self.run_dir / "manifest.json").write_text(json.dumps(table or manifest(item(1), item(2), item(3))))
        with mock.patch("upload_maps.now", lambda: NOW + timedelta(seconds=second)):
            return self.main("upload", "--manifest", self.run_dir / "manifest.json", "--approved", self.write_ids(*ids), *extra)

    def assert_refused(self, result, *reasons):
        code, _, err = result
        self.assertEqual(code, 2)
        for reason in reasons:
            self.assertRegex(err, reason)
        self.assertEqual((self.puts(), self.log_lines()), ([], []))


class UploadTest(UploadCase):
    def test_production_is_copied_before_the_first_image_and_every_image_is_verified(self):
        code, out, err = self.upload(2, 1, extra=("--admin", "http://localhost:9999/"))
        admin = "http://localhost:9999"
        self.assertEqual((code, err), (0, ""))
        self.assertEqual(self.calls, [
            ("snapshot", admin, self.copy_dir),
            ("put", admin, 1, image(1)), ("verify", 1, sha(image(1))),
            ("put", admin, 2, image(2)), ("verify", 2, sha(image(2)))])
        self.assertRegex(out, r"(?m)^1\tok$")
        self.assertIn(str(self.copy_dir), out)
        self.assertRegex(out, r"(?m)^upload: ok 2, skipped 0, failed 0$")

    def test_the_default_admin_is_the_local_one(self):
        self.upload(1)
        self.assertEqual(self.calls[0][1], "http://localhost:8080")

    def test_each_upload_is_logged(self):
        self.upload(1, 2)
        self.assertEqual(self.upload(3, second=1)[0], 0)
        lines = self.log_lines()
        self.assertEqual([list(line) for line in lines], [LOG_FIELDS] * 6)
        self.assertEqual(lines[1], {
            "action": "upload", "id": 1, "sha256": sha(image(1)), "run": str(self.run_dir), "gameVersion": "70.648",
            "approvalsCommit": COMMIT, "snapshot": str(self.copy_dir), "at": "2026-11-28T20:30:05+09:00", "result": "ok"})
        self.assertEqual([(line["id"], line["result"]) for line in lines],
                         [(1, "started"), (1, "ok"), (2, "started"), (2, "ok"), (3, "started"), (3, "ok")])

    def test_a_change_is_on_record_before_it_is_sent(self):
        self.upload(1, 2)
        self.assertEqual(self.logged_at_put, [["started"], ["started", "ok", "started"]])

    def test_the_run_folder_is_logged_as_an_absolute_path(self):
        (self.run_dir / "manifest.json").write_text(json.dumps(manifest(item(1))))
        with contextlib.chdir(self.run_dir):
            self.main("upload", "--manifest", "manifest.json", "--approved", self.write_ids(1))
        self.assertEqual(self.log_lines()[0]["run"], str(self.run_dir))

    def test_an_image_that_is_in_production_already_is_not_sent(self):
        self.images[1] = saved(1, image(1))
        code, out, _ = self.upload(1, 2)
        self.assertEqual((code, self.puts()), (0, [2]))
        self.assertEqual([(line["id"], line["result"]) for line in self.log_lines()],
                         [(1, "skipped: already in production"), (2, "started"), (2, "ok")])
        self.assertEqual(list(self.log_lines()[0]), LOG_FIELDS)
        self.assertRegex(out, r"(?m)^1\tskipped: already in production$")
        self.assertRegex(out, r"(?m)^upload: ok 1, skipped 1, failed 0$")

    def test_an_unwritable_log_uploads_nothing(self):
        self.log.mkdir(parents=True)
        code, _, err = self.upload(1)
        self.assertEqual((code, self.puts()), (2, []))
        self.assertIn("log.jsonl", err)

    def test_the_log_is_opened_and_synced_before_anything_is_sent(self):
        seen, fsync = [], os.fsync

        def spy(descriptor):
            seen.append((self.log.stat().st_size, list(self.puts())))
            fsync(descriptor)
        with mock.patch("upload_maps.os.fsync", spy):
            self.upload(1)
        self.assertEqual(seen[0], (0, []))

    def test_a_line_that_cannot_be_written_stops_the_run_and_names_the_id(self):
        for failing, sent in ((1, []), (2, [1]), (3, [1])):  # started 1, ok 1, started 2
            with self.subTest(failing):
                self.calls, lines = [], []

                def write(log, entry):
                    lines.append(entry)
                    if len(lines) == failing:
                        raise OSError(f"{entry['id']}: {entry['result']} is not in the log")
                with mock.patch("upload_maps.record", write):
                    code, _, err = self.upload(1, 2, second=failing)
                self.assertEqual((code, self.puts(), len(lines)), (2, sent, failing))
                self.assertRegex(err, rf"{lines[-1]['id']}: {lines[-1]['result']} is not in the log")

    def test_an_event_without_an_image_yet_is_uploaded(self):
        self.assertEqual((self.upload(3)[0], self.puts()), (0, [3]))

    def test_an_unregistered_event_uploads_nothing(self):
        self.images = {1: saved(1)}
        self.assert_refused(self.upload(1, 2, 3), r"등록되지 않은 이벤트", r"\b2, 3\b")

    def test_a_copy_that_is_not_of_production_uploads_nothing(self):
        local = "http://localhost:4566/imstargg-images-local/event/map/2.webp"
        unsaved = {"imageUrl": local, "error": "Connection refused"}
        for second, images in enumerate(({1: saved(1), 2: saved(2, url=local)}, {1: None, 2: saved(2, url=local)},
                                         {1: saved(1), 2: unsaved},  # the cause, not the download it broke
                                         {1: saved(1, url="https://cdn.imstargg.com.evil.test/event/map/1.webp")},
                                         {1: saved(1, url="http://cdn.imstargg.com/event/map/1.webp")},
                                         {1: None, 2: None}, {1: None, 2: {"error": "x"}})):
            with self.subTest(images=images):
                self.images = images
                self.copy_failed = [i for i, found in images.items() if found and "error" in found]
                self.assert_refused(self.upload(1, second=second), "[Nn]ot a copy of production")

    def test_snapshot_failure_uploads_nothing(self):
        for second, error in enumerate((urllib.error.URLError("refused"), http.client.IncompleteRead(b""),
                                        KeyError("brawlStarsId"), ValueError("Event 5 has unknown mode: X"))):
            with self.subTest(error=error):
                self.copied = error
                self.assert_refused(self.upload(1, second=second), "[Cc]opy", "nothing was uploaded")

    def test_the_admins_answer_is_part_of_a_failed_copy(self):
        self.copied = http_error(body="관리자 DB 연결 실패".encode())
        self.assert_refused(self.upload(1), "관리자 DB 연결 실패")

    def test_an_image_missing_from_the_copy_uploads_nothing(self):
        for failed in ([1], [700]):  # an approved event, and another one
            with self.subTest(failed=failed):
                self.copy_failed = failed
                self.assert_refused(self.upload(1, second=failed[0]), "[Cc]opy", rf"\b{failed[0]}\b", "nothing was uploaded")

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
            "checks.liveData": dict(table=manifest(item(1), **checks(liveData={"passed": False}))),
            "provenance": dict(table=without(manifest(item(1)), "provenance")),
            "items": dict(table=without(manifest(item(1)), "items"))}
        for reason, case in refusals.items():
            with self.subTest(reason):
                self.assert_refused(self.upload(*case.get("ids", (1,)), table=case.get("table")), reason)
        self.assertEqual(self.calls, [])

    def test_the_committed_state_is_compared(self):
        for key, reason in (("approvals", "approvals"), ("rules", "rules"), ("outputFormat", "outputFormat"), ("tree", "code")):
            with self.subTest(key), mock.patch("upload_maps.committed_state", lambda: COMMITTED | {key: "0"}):
                self.assert_refused(self.upload(1), reason)
        with mock.patch("upload_maps.committed_state", side_effect=ValueError("approvals.json is not committed")):
            self.assert_refused(self.upload(1), "not committed")

    def test_a_commit_while_production_was_copied_uploads_nothing(self):
        for second, (key, reason) in enumerate((("approvals", "approvals"), ("rules", "rules"),
                                                ("outputFormat", "outputFormat"), ("tree", "code"))):
            with self.subTest(key):
                self.calls = []  # each run copies production into a folder of its own second
                with mock.patch("upload_maps.committed_state", lambda: COMMITTED | ({key: "0"} if self.calls else {})):
                    self.assert_refused(self.upload(1, second=second), reason, "while production was copied",
                                        "nothing was uploaded")
                self.assertEqual([call[0] for call in self.calls], ["snapshot"])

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

    def test_a_linked_file_uploads_nothing(self):
        path = self.run_dir / "event/map/2.webp"
        path.rename(self.root / "2.webp")
        path.symlink_to(self.root / "2.webp")
        for extra in ((), ("--dry-run",)):
            with self.subTest(extra=extra):
                self.assert_refused(self.upload(1, 2, extra=extra), r"link.*: 2$")
        self.assertEqual(self.calls, [])

    def test_a_dry_run_only_prints_the_plan(self):
        code, out, _ = self.upload(1, 2, extra=("--dry-run",))
        self.assertEqual((code, self.calls), (0, []))
        self.assertIn(f"1\t{self.run_dir / 'event/map/1.webp'}", out)
        self.assertRegex(out, "dry run: 2 maps")
        self.assertFalse(self.assets.exists())


class FailedChangeTest(UploadCase):
    """A failed line says whether the image went out and what the CDN has."""

    def test_a_failure_is_logged_and_the_others_still_go_out(self):
        self.put_errors = {1: http_error()}
        self.cdn = {1: sha(old(1)), 2: "0" * 64}
        code, out, err = self.upload(1, 2, 3)
        self.assertEqual((code, self.puts()), (2, [1, 2, 3]))
        self.assertRegex(self.results()[1], r"^failed: sent, CDN has old image: .*HTTP Error 500")
        self.assertRegex(self.results()[2], rf"^failed: sent, CDN unknown: .*{'0' * 64}")
        self.assertEqual(self.results()[3], "ok")
        self.assertEqual([line["sha256"] for line in self.log_lines()][::2], [sha(image(i)) for i in (1, 2, 3)])
        self.assertRegex(out, r"(?m)^3\tok$")
        self.assertNotRegex(out, r"(?m)^[12]\t")
        self.assertRegex(err, r"(?m)^1\tfailed: sent, CDN has old image: ")
        self.assertRegex(err, r"(?m)^failed ids: 1, 2$")
        self.assertRegex(out, r"(?m)^upload: ok 1, skipped 0, failed 2$")

    def test_a_request_without_an_answer_is_settled_by_the_cdn(self):
        for second, (cdn, result) in enumerate((
                (sha(image(1)), "failed: sent, CDN has new image: .*timed out"),
                (sha(old(1)), "failed: sent, CDN has old image: .*timed out"),
                ("0" * 64, "failed: sent, CDN unknown: .*timed out.*" + "0" * 64),
                (urllib.error.URLError("no CDN"), "failed: sent, CDN unknown: .*timed out.*no CDN"))):
            with self.subTest(cdn=cdn):
                self.put_errors, self.cdn = {1: TimeoutError("timed out")}, {1: cdn}
                self.assertEqual(self.upload(1, second=second)[0], 2)
                self.assertRegex(self.results()[1], f"^{result}")

    def test_an_accepted_image_the_cdn_does_not_serve_is_a_failure(self):
        for second, (cdn, result) in enumerate(((sha(old(1)), "CDN has old image"), ("0" * 64, "CDN unknown: .*" + "0" * 64),
                                                (ConnectionResetError("reset"), "CDN unknown: .*reset"))):
            with self.subTest(cdn=cdn):
                self.cdn = {1: cdn}
                self.assertEqual(self.upload(1, second=second)[0], 2)
                self.assertRegex(self.results()[1], f"^failed: sent, {result}")

    def test_without_the_cdn_check_the_admins_answer_is_the_result(self):
        self.put_errors = {2: http_error()}
        code, out, err = self.upload(1, 2, extra=("--no-cdn-check",))
        self.assertEqual([call[0] for call in self.calls], ["snapshot", "put", "put"])
        self.assertEqual(code, 2)
        self.assertEqual(self.results()[1], "ok: CDN not checked")
        self.assertRegex(self.results()[2], "^failed: sent, CDN unknown: .*HTTP Error 500")
        self.assertRegex(out, r"(?m)^1\tok: CDN not checked$")
        self.assertRegex(out, r"(?m)^upload: ok 1, skipped 0, failed 1$")
        self.assertRegex(err, r"(?m)^failed ids: 2$")

    def test_an_upload_the_cdn_did_not_check_is_what_a_rollback_goes_back_from(self):
        self.upload(1, extra=("--no-cdn-check",))
        self.assertEqual(read_history(self.log)[1].sent, {sha(image(1))})

    def test_the_first_image_of_an_event_has_no_old_image(self):
        self.put_errors, self.cdn = {3: TimeoutError("timed out")}, {3: http_error(403)}
        self.upload(3)
        self.assertRegex(self.results()[3], "^failed: sent, CDN unknown: .*timed out.*403")

    def test_an_admin_that_is_not_there_was_not_sent_anything(self):
        for second, reason in enumerate((ConnectionRefusedError(61, "Connection refused"), socket.gaierror(8, "unknown name"))):
            with self.subTest(reason):
                self.calls, self.put_errors = [], {1: urllib.error.URLError(reason)}
                self.assertEqual(self.upload(1, 2, second=second)[0], 2)
                self.assertRegex(self.results()[1], f"^failed: not sent: .*{reason.strerror}")
                self.assertEqual([call[:2] for call in self.calls if call[0] == "verify"], [("verify", 2)])

    def test_any_other_failure_of_the_request_may_have_been_sent(self):
        for second, error in enumerate((urllib.error.URLError(ConnectionResetError("reset")), urllib.error.URLError("reset"),
                                        ConnectionRefusedError("refused"), http.client.RemoteDisconnected("gone"))):
            with self.subTest(error=error):
                self.put_errors, self.cdn = {1: error}, {1: sha(old(1))}
                self.upload(1, second=second)
                self.assertRegex(self.results()[1], "^failed: sent, CDN has old image")

    def test_the_admins_answer_is_part_of_the_failure(self):
        self.put_errors = {1: http_error(404, ('{"detail":"Event not found"}' + "가" * 300).encode())}
        self.cdn = {1: sha(old(1))}
        _, _, err = self.upload(1)
        for text in (self.results()[1], err):
            self.assertIn('{"detail":"Event not found"}' + "가" * 172, text)
            self.assertNotIn("가" * 173, text)

    def test_a_file_that_changes_after_the_check_is_not_sent(self):
        def snapshot(admin, out):
            (self.run_dir / "event/map/1.webp").write_bytes(b"edited")
            (self.run_dir / "event/map/2.webp").unlink()
            return self.fake_snapshot(admin, out)
        with mock.patch("upload_maps.snapshot", snapshot):
            code, _, _ = self.upload(1, 2, 3)
        self.assertEqual((code, self.puts()), (2, [3]))
        self.assertRegex(self.results()[1], "^failed: not sent: .*sha256")
        self.assertRegex(self.results()[2], "^failed: not sent: .*2.webp")
        self.assertEqual(self.results()[3], "ok")

    def test_an_error_with_line_breaks_stays_one_log_line(self):
        self.put_errors, self.cdn = {1: RuntimeError("a\nb c\udcff")}, {1: sha(old(1))}
        _, _, err = self.upload(1, 2)
        self.assertEqual([line["id"] for line in self.log_lines()], [1, 1, 2, 2])
        self.assertEqual(len(err.splitlines()), 2)  # the failed id and the list of failed ids


class InterruptTest(UploadCase):
    def test_an_interrupted_change_is_logged_and_the_run_stops(self):
        for second, interrupted in enumerate(("put", "verify")):
            with self.subTest(interrupted):
                self.calls, self.put_errors, self.cdn = [], {}, {}
                (self.put_errors if interrupted == "put" else self.cdn)[1] = KeyboardInterrupt()
                code, _, err = self.upload(1, 2, second=second)
                self.assertEqual((code, self.puts()), (2, [1]))
                self.assertEqual(self.log_lines()[-1]["result"], "failed: sent, CDN unknown: interrupted")
                self.assertRegex(err, r"(?m)^1\tfailed: sent, CDN unknown: interrupted$")
                self.assertRegex(err, r"(?m)^[Ii]nterrupted")

    def test_an_interrupt_before_the_request_sent_nothing(self):
        def put(admin, event_id, data):
            raise AssertionError("sent")
        read = Path.read_bytes

        def read_bytes(path):
            if path.suffix == ".webp" and self.calls:  # after the copy
                raise KeyboardInterrupt
            return read(path)
        with mock.patch.object(Path, "read_bytes", read_bytes), mock.patch("upload_maps.put_image", put):
            code, _, _ = self.upload(1, 2)
        self.assertEqual((code, self.puts()), (2, []))
        self.assertEqual(self.results(), {1: "failed: not sent: interrupted"})

    def test_an_interrupt_during_the_copy_uploads_nothing(self):
        self.copied = KeyboardInterrupt()
        self.assert_refused(self.upload(1), "[Ii]nterrupted")

    def test_signals_stop_the_run_and_are_given_back(self):
        for second, number in enumerate((signal.SIGTERM, signal.SIGHUP)):
            with self.subTest(number):
                self.calls, seen = [], []

                def not_handled(*args):  # without the tool's own handler this one answers, not the test run
                    seen.append(args)

                def put(admin, event_id, data):
                    self.fake_put(admin, event_id, data)
                    if event_id == 2:
                        os.kill(os.getpid(), number)
                before = signal.signal(number, not_handled)
                try:
                    with mock.patch("upload_maps.put_image", put):
                        code, _, _ = self.upload(1, 2, 3, second=second)
                    self.assertEqual((seen, signal.getsignal(number)), ([], not_handled))
                finally:
                    signal.signal(number, before)
                self.assertEqual((code, self.puts()), (2, [1, 2]))
                self.assertEqual([line["result"] for line in self.log_lines()][-4:],
                                 ["started", "ok", "started", "failed: sent, CDN unknown: interrupted"])

    def test_a_hangup_the_caller_ignores_does_not_stop_the_run(self):
        def put(admin, event_id, data):
            self.fake_put(admin, event_id, data)
            os.kill(os.getpid(), signal.SIGHUP)
        before = signal.signal(signal.SIGHUP, signal.SIG_IGN)  # nohup
        try:
            with mock.patch("upload_maps.put_image", put):
                self.assertEqual(self.upload(1, 2)[0], 0)
            self.assertEqual(signal.getsignal(signal.SIGHUP), signal.SIG_IGN)
        finally:
            signal.signal(signal.SIGHUP, before)


CHILD = """
import os, resource, signal, sys, types
from pathlib import Path
import upload_maps
event, limit, assets, *argv = sys.argv[1:]
# whatever the test run ignores (nohup, a background job) must not be ignored here
signal.signal(signal.SIGINT, signal.default_int_handler)
signal.signal(signal.SIGTERM, signal.SIG_DFL)
signal.signal(signal.SIGHUP, signal.SIG_DFL)
def put(admin, event_id, data):
    if event_id == 2 and event:
        os.kill(os.getpid(), getattr(signal, event))
def snapshot(admin, out):
    images = {i: {"imageUrl": "https://cdn.imstargg.com/event/map/1.webp", "sha256": "0" * 64} for i in (1, 2, 3)}
    return {"items": [{"id": i} for i in images], "images": images, "failed": []}
upload_maps.assets_root = lambda: Path(assets)
upload_maps.committed_state = lambda: {"approvals": "a" * 64, "rules": "d" * 64, "outputFormat": "e" * 64, "tree": "f" * 40}
upload_maps.approvals_commit = lambda path: "c" * 40
upload_maps.shutil.disk_usage = lambda path: types.SimpleNamespace(free=2 ** 40)
upload_maps.snapshot, upload_maps.put_image = snapshot, put
upload_maps.verify_cdn = lambda event_id, sha: (True, sha)
if limit != "0":
    resource.setrlimit(resource.RLIMIT_FSIZE, (int(limit), resource.getrlimit(resource.RLIMIT_FSIZE)[1]))
upload_maps.main(argv)
"""


class CutOffTest(UploadCase):
    """Real processes with a piped stdout that are stopped, or that cannot write the log any more."""

    def child(self, event="", limit=0):
        if self.log.is_file():
            self.log.unlink()
            for folder in self.log.parent.iterdir():
                folder.rmdir()
        (self.run_dir / "manifest.json").write_text(json.dumps(manifest(item(1), item(2), item(3))))
        return subprocess.run([sys.executable, "-B", "-c", CHILD, event, str(limit), str(self.assets), "upload",
                               "--manifest", str(self.run_dir / "manifest.json"), "--approved", self.write_ids(1, 2, 3)],
                              cwd=SCRIPTS, capture_output=True, text=True, timeout=60)

    def test_a_signal_after_the_request_leaves_a_line_and_the_output(self):
        for name in ("SIGTERM", "SIGHUP", "SIGINT"):
            with self.subTest(name):
                result = self.child(name)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertRegex(result.stdout, r"(?m)^1\tok$")
                self.assertEqual([(line["id"], line["result"]) for line in self.log_lines()],
                                 [(1, "started"), (1, "ok"), (2, "started"), (2, "failed: sent, CDN unknown: interrupted")])

    def test_a_killed_run_leaves_the_started_line_and_the_output(self):
        result = self.child("SIGKILL")
        self.assertEqual(result.returncode, -signal.SIGKILL)
        self.assertRegex(result.stdout, r"(?m)^1\tok$")
        self.assertEqual([(line["id"], line["result"]) for line in self.log_lines()],
                         [(1, "started"), (1, "ok"), (2, "started")])
        found = read_history(self.log)[2]
        self.assertEqual((found.last, found.sent), (("upload", sha(image(2))), {sha(image(2))}))

    def test_a_log_that_cannot_grow_names_the_id_and_its_state(self):
        self.assertEqual(self.child().returncode, 0)
        sizes = [len(line) for line in self.log.read_bytes().splitlines(keepends=True)]
        self.assertEqual(len(sizes), 6)
        for lines, event_id, state in ((0, 1, "not sent"), (1, 1, "ok"), (2, 2, "not sent"), (3, 2, "ok")):
            with self.subTest(lines=lines):
                limit = sum(sizes[:lines]) + sizes[lines] // 2  # in the middle of the next line
                result = self.child(limit=limit)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertRegex(result.stderr, rf"(?m)^{event_id}: {state}\b.* not in the log")
                self.assertEqual(self.log.stat().st_size, limit)
                # the next run starts on a line of its own
                record(self.log, {"id": 9, "result": "ok"})
                self.assertEqual(json.loads(self.log.read_text().splitlines()[-1]), {"id": 9, "result": "ok"})


class RollbackTest(CommandCase):
    def setUp(self):
        super().setUp()
        self.copy_dir = self.assets / "map-upload/20261128-200000"
        (self.copy_dir / "event/map").mkdir(parents=True)
        for event_id in (1, 2):
            (self.copy_dir / f"event/map/{event_id}.webp").write_bytes(old(event_id))
        self.write_copy({"1": saved(1), "2": saved(2), "3": None, "4": {"error": "HTTP Error 403"}})

    def write_copy(self, images):
        (self.copy_dir / "registered.json").write_text(json.dumps(images))

    def write_log(self, *lines):
        self.log.write_text("".join(json.dumps({"action": action, "id": event_id, "sha256": digest, "result": result}) + "\n"
                                    for action, event_id, digest, result in lines))

    def rollback(self, *ids, extra=()):
        return self.main("rollback", "--snapshot", self.copy_dir, "--ids", self.write_ids(*ids), *extra)

    def test_rollback_puts_back_the_saved_image_and_reports_missing_ones(self):
        code, out, err = self.rollback(3, 2, 1, extra=("--admin", "http://localhost:9999/"))
        admin = "http://localhost:9999"
        self.assertEqual(code, 2)
        self.assertEqual(self.calls, [
            ("put", admin, 1, old(1)), ("verify", 1, sha(old(1))),
            ("put", admin, 2, old(2)), ("verify", 2, sha(old(2)))])
        self.assertRegex(out, r"(?m)^1\tok$")
        self.assertRegex(err, r"(?m)^3\t이전 이미지 없음$")

    def test_a_whole_rollback_exits_0_and_is_logged(self):
        code, out, _ = self.rollback(1, 2)
        self.assertEqual(code, 0)
        self.assertRegex(out, r"(?m)^rollback: ok 2, skipped 0, failed 0$")
        lines = self.log_lines()
        self.assertEqual([list(line) for line in lines], [LOG_FIELDS] * 4)
        self.assertEqual([(line["id"], line["result"]) for line in lines],
                         [(1, "started"), (1, "ok"), (2, "started"), (2, "ok")])
        self.assertEqual(lines[1], {
            "action": "rollback", "id": 1, "sha256": sha(old(1)), "run": None, "gameVersion": None,
            "approvalsCommit": None, "snapshot": str(self.copy_dir), "at": "2026-11-28T20:30:05+09:00", "result": "ok"})

    def test_a_copy_that_holds_the_new_image_is_not_put_back(self):
        for result in ("ok", "started", "failed: sent, CDN has new image: x", "failed: sent, CDN has old image: x",
                       "failed: sent, CDN unknown: interrupted"):
            with self.subTest(result):
                self.calls = []
                self.write_log(("upload", 1, sha(old(1)), result))
                code, _, err = self.rollback(1, 2)
                self.assertEqual((code, self.puts()), (2, [2]))
                self.assertRegex(err, r"(?m)^1\t사본이 새 그림과 같음$")
                self.assertNotIn(1, {line["id"] for line in self.log_lines()[1:]})

    def test_the_image_before_an_upload_is_put_back(self):
        self.write_log(("upload", 1, sha(image(1)), "started"), ("upload", 1, sha(image(1)), "ok"),
                       ("upload", 1, sha(old(1)), "failed: not sent: x"), ("upload", 2, sha(old(1)), "ok"),
                       ("rollback", 1, sha(old(1)), "failed: sent, CDN unknown: x"))
        self.assertEqual((self.rollback(1)[0], self.puts()), (0, [1]))

    def test_the_image_of_the_replacement_before_is_put_back(self):
        # old(1) was uploaded, then image(1): the copy of the second upload holds the first one's image
        for last in ("ok", "started", "failed: sent, CDN has old image: x"):
            for first in (["ok"], ["failed: sent, CDN unknown: x", "skipped: already in production"]):
                with self.subTest(last, first=first):
                    self.calls = []
                    self.write_log(*(("upload", 1, sha(old(1)), result) for result in first), ("upload", 1, sha(image(1)), last))
                    self.assertEqual((self.rollback(1)[0], self.puts()), (0, [1]))
                    self.assertEqual(self.results()[1], "ok")

    def test_an_image_the_copy_holds_is_put_back_however_its_upload_ended(self):
        # The copy is of production, so production held the image when it was copied.
        for result in ("started", "failed: sent, CDN has new image: x", "failed: sent, CDN unknown: interrupted"):
            with self.subTest(result):
                self.calls = []
                self.write_log(("upload", 1, sha(old(1)), result), ("upload", 1, sha(image(1)), "ok"))
                code, _, err = self.rollback(1, 2)
                self.assertEqual((code, self.puts(), err), (0, [1, 2], ""))

    def test_a_copy_file_that_is_missing_or_not_the_recorded_one_is_not_put_back(self):
        picture = self.copy_dir / "event/map/1.webp"
        for change, reason in ((picture.unlink, "사본 파일 없음"), (lambda: picture.write_bytes(b"other"), "사본 파일이 기록과 다름")):
            for extra in ((), ("--dry-run",)):
                with self.subTest(reason, extra=extra):
                    picture.write_bytes(old(1))
                    change()
                    self.calls = []
                    self.log.unlink(missing_ok=True)  # each run starts from the same log
                    code, out, err = self.rollback(1, 2, extra=extra)
                    self.assertEqual(code, 2)
                    self.assertRegex(err, rf"(?m)^1\t{reason}$")
                    self.assertEqual(self.puts(), [] if extra else [2])
                    if extra:
                        self.assertEqual(out, f"2\t{sha(old(2))}\ndry run: 1 to put back, 1 refused, nothing sent\n")

    def test_an_image_that_is_back_already_is_not_put_back_again(self):
        self.write_log(("upload", 1, sha(image(1)), "ok"), ("rollback", 1, sha(old(1)), "ok"))
        code, _, err = self.rollback(1, 2)
        self.assertEqual((code, self.puts()), (2, [2]))
        self.assertRegex(err, r"(?m)^1\t이미 그 그림$")

    def test_a_copy_that_is_not_of_production_is_not_put_back(self):
        local = "http://localhost:4566/imstargg-images-local/event/map/9.webp"
        for images in ({"1": saved(1), "9": saved(9, url=local)}, {"1": saved(1, url=local)},
                       {"1": saved(1), "9": {"imageUrl": local, "error": "x"}}, {"1": None, "2": {"error": "x"}}):
            with self.subTest(images=images):
                self.write_copy(images)
                code, _, err = self.rollback(1)
                self.assertEqual((code, self.calls, self.log_lines()), (2, [], []))
                self.assertRegex(err, "[Nn]ot a copy of production")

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
        self.assertEqual((code, self.puts(), self.log_lines()), (2, [], []))  # refused before anything is logged
        self.assertEqual(out, "rollback: ok 0, skipped 0, failed 0\n")
        self.assertRegex(err, r"(?m)^1\t사본 파일이 기록과 다름$")
        self.assertRegex(err, r"(?m)^2\t사본 파일 없음$")

    def test_a_failed_rollback_is_logged_and_exits_2(self):
        self.write_log(("upload", 1, sha(image(1)), "ok"))  # what production has now
        self.put_errors = {1: http_error()}
        self.cdn = {1: sha(image(1)), 2: "0" * 64}
        self.assertEqual((self.rollback(1, 2)[0], self.puts()), (2, [1, 2]))
        self.assertRegex(self.results()[1], "^failed: sent, CDN has old image: .*HTTP Error 500")
        self.assertRegex(self.results()[2], "^failed: sent, CDN unknown: ")

    def test_every_image_the_log_knows_of_is_an_old_one(self):
        other = sha(webp("other"))
        for lines in ([("upload", 1, other, "ok"), ("upload", 1, sha(image(1)), "failed: sent, CDN has old image: x")],
                      [("upload", 1, sha(image(1)), "ok"), ("rollback", 1, other, "ok")]):
            with self.subTest(lines):
                self.write_log(*lines)
                self.put_errors, self.cdn = {1: http_error()}, {1: other}
                self.rollback(1)
                self.assertRegex(self.results()[1], "^failed: sent, CDN has old image: ")

    def test_a_dry_run_says_what_it_would_put_back_and_sends_nothing(self):
        self.write_log(("upload", 1, sha(image(1)), "ok"), ("upload", 2, sha(old(2)), "ok"))
        before = self.log.read_bytes()
        code, out, err = self.rollback(1, 2, 3, 4, extra=("--dry-run",))
        self.assertEqual(code, 2)
        self.assertEqual(out, f"1\t{sha(old(1))}\ndry run: 1 to put back, 3 refused, nothing sent\n")
        self.assertRegex(err, r"(?m)^2\t사본이 새 그림과 같음$")
        self.assertRegex(err, r"(?m)^3\t이전 이미지 없음$")
        self.assertRegex(err, r"(?m)^4\tthe copy could not save the image")
        self.assertEqual((self.calls, self.log.read_bytes()), ([], before))
        code, out, _ = self.rollback(1, extra=("--dry-run",))
        self.assertEqual((code, out, self.calls), (0, f"1\t{sha(old(1))}\ndry run: 1 to put back, 0 refused, nothing sent\n", []))
        self.assertEqual(self.log.read_bytes(), before)

    def test_a_dry_run_makes_no_upload_folder(self):
        shutil.rmtree(self.assets / "map-upload")
        elsewhere = self.root / "copy"
        (elsewhere / "event/map").mkdir(parents=True)
        (elsewhere / "event/map/1.webp").write_bytes(old(1))
        (elsewhere / "registered.json").write_text(json.dumps({"1": saved(1)}))
        code, out, _ = self.main("rollback", "--snapshot", elsewhere, "--ids", self.write_ids(1), "--dry-run")
        self.assertEqual((code, out), (0, f"1\t{sha(old(1))}\ndry run: 1 to put back, 0 refused, nothing sent\n"))
        self.assertFalse((self.assets / "map-upload").exists())

    def test_nothing_to_put_back_exits_2(self):
        code, out, err = self.rollback(3)
        self.assertEqual((code, out, err), (2, "rollback: ok 0, skipped 0, failed 0\n", "3\t이전 이미지 없음\n"))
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

    def test_the_help_says_which_copy_to_use(self):
        _, out, _ = self.main("rollback", "--help")
        self.assertRegex(" ".join(out.split()), "snapshot of the first upload line in log.jsonl of the image to undo")


class NowTest(unittest.TestCase):
    def test_the_logged_time_says_its_offset(self):
        self.assertIsNotNone(upload_maps.now().utcoffset())


class FakeProduction:
    """The admin API and the CDN behind urlopen.

    lost: ids whose PUT is stored but gets no answer. hidden: what the CDN still serves instead of the stored image.
    """

    def __init__(self, stored):
        self.stored, self.base, self.lost, self.hidden, self.sent = dict(stored), CDN, set(), {}, []

    def urlopen(self, request, timeout):
        url = request.full_url.partition("?")[0]
        if request.get_method() == "PUT":
            return self.put(request)
        if url == "http://localhost:8080/events":
            return io.BytesIO(json.dumps([
                {"brawlStarsId": event_id, "modeBrawlStarsName": "KNOCKOUT", "mapName": "x",
                 "mapImageUrl": None if data is None else f"{self.base}/{event_id}.webp"}
                for event_id, data in self.stored.items()]).encode())
        if url == "http://localhost:8080/event-modes":
            return io.BytesIO(b'[{"brawlStarsId": 20, "brawlStarsName": "KNOCKOUT"}]')
        event_id = int(url.removesuffix(".webp").rpartition("/")[2])
        data = self.hidden.get(event_id, self.stored[event_id])
        if url != f"{self.base}/{event_id}.webp" or data is None:
            raise http_error(403)
        return io.BytesIO(data)

    def put(self, request):
        event_id = int(request.full_url.split("/")[-2])
        self.sent.append(event_id)
        self.stored[event_id] = request.data.partition(b"\r\n\r\n")[2].rpartition(b"\r\n--")[0]
        if event_id in self.lost:
            raise TimeoutError("timed out")
        return io.BytesIO()


class EndToEndTest(UploadCase):
    """Upload, retry and rollback against one production, with the real copy, request and CDN check."""

    def setUp(self):
        super().setUp()
        self.production = FakeProduction({1: old(1), 2: old(2), 3: None})
        self.patch("upload_maps.snapshot", registered.snapshot)
        self.patch("upload_maps.put_image", put_image)
        self.patch("upload_maps.verify_cdn", functools.partial(verify_cdn, sleep=lambda seconds: None))
        self.patch("urllib.request.urlopen", self.production.urlopen)

    def copies(self):
        return [line["snapshot"] for line in self.log_lines()]

    def rollback(self, copy, *ids):
        return self.main("rollback", "--snapshot", copy, "--ids", self.write_ids(*ids))

    def test_the_copy_the_upload_takes_is_the_one_a_rollback_reads(self):
        self.assertEqual(self.upload(1, 2, 3)[0], 0)
        self.assertEqual(self.production.stored, {i: image(i) for i in (1, 2, 3)})
        code, out, err = self.rollback(self.copies()[0], 1, 3)
        self.assertEqual((code, out), (2, "1\tok\nrollback: ok 1, skipped 0, failed 0\n"))
        self.assertEqual(err, "3\t이전 이미지 없음\n")
        self.assertEqual(self.production.stored, {1: old(1), 2: image(2), 3: image(3)})

    def test_a_retry_does_not_make_the_new_image_the_one_to_go_back_to(self):
        self.production.lost = {1}
        self.assertEqual(self.upload(1, 2)[0], 2)
        self.assertRegex(self.results()[1], "^failed: sent, CDN has new image: .*timed out")
        self.production.lost = set()
        self.assertEqual(self.upload(1, second=1)[0], 0)  # only the failed id, as the output says
        self.assertEqual(self.results()[1], "skipped: already in production")
        self.assertEqual(self.production.sent, [1, 2])
        first, retry = self.copies()[0], self.copies()[-1]
        self.assertNotEqual(first, retry)
        code, _, err = self.rollback(retry, 1)
        self.assertEqual((code, err), (2, "1\t사본이 새 그림과 같음\n"))
        self.assertEqual(self.production.stored[1], image(1))
        self.assertEqual(self.rollback(first, 1)[0], 0)
        self.assertEqual(self.production.stored[1], old(1))

    def draw(self, event_id, data):
        """A run that drew another image of the event."""
        (self.run_dir / f"event/map/{event_id}.webp").write_bytes(data)
        return manifest(item(event_id, sha256=sha(data)))

    def test_the_second_replacement_goes_back_to_the_first_one_once(self):
        second = webp("second 1")
        self.assertEqual(self.upload(1)[0], 0)
        self.assertEqual(self.upload(1, table=self.draw(1, second), second=1)[0], 0)
        first, last = self.copies()[0], self.copies()[-1]
        self.assertEqual(self.rollback(last, 1), (0, "1\tok\nrollback: ok 1, skipped 0, failed 0\n", ""))
        self.assertEqual(self.production.stored[1], image(1))
        self.assertEqual(self.rollback(last, 1)[::2], (2, "1\t이미 그 그림\n"))
        self.assertEqual(self.production.sent, [1, 1, 1])
        self.assertEqual(self.rollback(first, 1)[0], 0)  # and from there to the image before the first one
        self.assertEqual(self.production.stored[1], old(1))

    def test_an_image_a_failed_upload_left_in_production_is_gone_back_to_from_its_copy(self):
        second = webp("second 1")
        self.production.lost = {1}
        self.assertEqual(self.upload(1)[0], 2)
        self.production.lost = set()
        self.assertEqual(self.upload(1, table=self.draw(1, second), second=1)[0], 0)
        first, last = self.copies()[0], self.copies()[-1]
        # production stored image(1) without an answer, so the second copy holds it: that is where the rollback goes
        self.assertEqual(self.rollback(last, 1)[0], 0)
        self.assertEqual(self.production.stored[1], image(1))
        self.assertEqual(self.rollback(first, 1)[0], 0)
        self.assertEqual(self.production.stored[1], old(1))

    def test_a_failed_rollback_can_be_repeated(self):
        second = webp("second 1")
        self.upload(1)
        self.upload(1, table=self.draw(1, second), second=1)
        last = self.copies()[-1]
        self.production.hidden = {1: second}
        self.assertEqual(self.rollback(last, 1)[0], 2)
        self.assertRegex(self.results()[1], "^failed: sent, CDN has old image")
        self.production.hidden = {}
        self.assertEqual(self.rollback(last, 1)[0], 0)
        self.assertEqual(self.production.stored[1], image(1))

    def test_a_retry_after_a_stale_cdn_does_not_either(self):
        self.production.hidden = {1: old(1)}
        self.assertEqual(self.upload(1)[0], 2)
        self.assertRegex(self.results()[1], "^failed: sent, CDN has old image")
        self.production.hidden = {}
        self.assertEqual(self.upload(1, second=1)[0], 0)
        self.assertEqual(self.production.sent, [1])
        self.assertEqual(self.rollback(self.copies()[-1], 1)[0], 2)
        self.assertEqual(self.rollback(self.copies()[0], 1)[0], 0)
        self.assertEqual(self.production.stored[1], old(1))

    def test_a_local_admin_is_not_changed(self):
        self.production.base = "http://localhost:4566/imstargg-images-local/event/map"
        self.assertRegex(self.upload(1)[2], "localhost:4566")
        self.assertEqual((self.production.sent, self.log_lines()), ([], []))
        copy, = [path for path in self.log.parent.iterdir() if path.is_dir()]
        self.assertEqual(self.rollback(copy, 1)[0], 2)
        self.assertEqual((self.production.sent, self.log_lines()), ([], []))

    def test_an_admin_without_images_is_not_changed(self):
        self.production.stored.update({1: None, 2: None})
        self.assertRegex(self.upload(1)[2], "[Nn]ot a copy of production")
        self.assertEqual((self.production.sent, self.log_lines()), ([], []))
