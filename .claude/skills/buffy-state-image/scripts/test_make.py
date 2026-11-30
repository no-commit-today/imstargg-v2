import contextlib
import hashlib
import io
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from urllib.error import HTTPError

import environment
import make
import registered
import test_scene
from registered import Target
from sc import Command, Library
from scene import Source

NONE = 0xFFFF
COMMIT = "437af4bf141583719a77f4fc83d8763154191484"
VERSION = "70.648"
ONE = [(0, NONE, NONE)]
TWO = [(0, NONE, NONE), (1, NONE, NONE)]


def square(x):
    return (Command(0, ((x, x, 0, 0), (x + 1, x, 1, 0), (x, x + 1, 0, 1), (x + 1, x + 1, 1, 1))),)


def border():
    """A border movie clip: the icon_ph slot (a shape) and the frame."""
    return ([100, 101], ["icon_ph", "frame"], [0, 0], [], [], TWO)


def picture():
    return ([102], [None], [0], [], [], ONE)


def libraries():
    """(ui, buddy) in the shape of the scene tests: base borders and pictures in ui, buffy borders in buddy."""
    shapes = {100: square(0), 101: square(5), 102: square(2)}
    ui_exports = {"item_icon_no_states": 1, "star_power_icon_no_states": 2, "overcharge_icon_no_states": 3,
                  "icon_item_a_1": 20, "icon_sp_a_1": 21, "icon_overcharge_a_1": 22, "icon_sp_b_1": 23}
    ui = test_scene.make({1: border(), 2: border(), 3: border(), 20: picture(), 21: picture(), 22: picture(),
                          23: picture()}, shapes=shapes, exports=ui_exports)
    buddy = test_scene.make({1: border(), 2: border(), 3: border()}, shapes={100: square(0), 101: square(5)},
                            exports={"buddy_gadget_icon": 1, "buddy_starpower_icon": 2, "buddy_hypercharge_icon": 3})
    return Source(ui, "ui"), Source(buddy, "buddy")


CARDS = {23000001: {"IconExportName": "icon_item_a_1"}, 23000002: {"IconExportName": "icon_sp_a_1"},
         23000003: {"IconExportName": "icon_overcharge_a_1"},
         23000011: {"IconExportName": "icon_item_a_2"}, 23000012: {"IconExportName": "icon_item_b_1"},
         23000013: {"IconExportName": ""}}
GADGET = Target(16000001, "ALPHA", "gadget", 23000001, "https://cdn/g.webp", (23000001,), (23000002,))
STAR_POWER = Target(16000001, "ALPHA", "starPower", 23000002, "https://cdn/s.png", (23000001,), (23000002,))
HYPER_CHARGE = Target(16000001, "ALPHA", "hyperCharge", 23000003, "https://cdn/h.webp", (23000001,), (23000002,))
# Its star power has no picture name and both gadget words name a star power picture: ambiguous.
AMBIGUOUS = Target(16000002, "BRAVO", "starPower", 23000013, "https://cdn/b.webp", (23000011, 23000012), (23000013,))


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class FakeRender:
    """Writes each job's file and answers like render.cjs. Diffs are keyed by the item id of the compared base
    compose; the buffy state image of an item in `failing` gets an error."""

    def __init__(self, diffs=None, failing=()):
        self.diffs = diffs or {}
        self.failing = set(failing)
        self.calls = []

    def __call__(self, job):
        self.calls.append(job)
        jobs = []
        for entry in job["jobs"]:
            out = Path(entry["out"])
            if int(out.stem) in self.failing and "review" not in out.parts:
                jobs.append({"id": entry["id"], "error": "Drew nothing: no shapes"})
                continue
            data = f"webp {entry['id']}".encode()
            out.write_bytes(data)
            jobs.append({"id": entry["id"], "width": 30, "height": 40, "bytes": len(data),
                         "sha256": hashlib.sha256(data).hexdigest()})
        compare = [{"id": entry["id"], "diff": self.diffs.get(int(Path(entry["a"]).stem), 0.0)}
                   for entry in job["compare"]]
        return {"jobs": jobs, "compare": compare}

    def items(self, stored_name):
        """The draw items of the job that writes the file at this path inside the output folder."""
        for entry in self.calls[-1]["jobs"]:
            if Path(entry["out"]).as_posix().endswith("/" + stored_name):
                return entry["items"]
        raise AssertionError(stored_name)


class ComposeTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / "out"
        self.out.mkdir()
        icons = self.root / "icons"
        icons.mkdir()
        self.icons = {}
        for target, suffix in ((GADGET, ".webp"), (STAR_POWER, ".png"), (HYPER_CHARGE, ".webp"), (AMBIGUOUS, ".webp")):
            path = icons / f"{target.item_id}{suffix}"
            path.write_bytes(f"icon {target.item_id}".encode())
            self.icons[target.item_id] = path
        self.ui, self.buddy = libraries()

    def compose(self, targets, render=None, icons=None, same_picture=(), cards=CARDS):
        self.render = render or FakeRender()
        report = make.compose(targets, self.ui, self.buddy, cards, self.render, self.icons if icons is None else icons,
                              list(same_picture), self.out, game_version=VERSION, commit=COMMIT)
        self.manifest = json.loads((self.out / "manifest.json").read_text())
        self.report_file = json.loads((self.out / "report.json").read_text())
        return report

    def stored(self):
        return {item["brawlStarsId"]: item for item in self.manifest["items"]}

    def test_each_item_type_goes_to_its_path_and_into_the_manifest(self):
        report = self.compose([GADGET, STAR_POWER, HYPER_CHARGE])
        expected = {23000001: ("gadgetBuffyState", "GADGET_BUFFY_STATE", "gadget/buffy/23000001.webp",
                               "buddy_gadget_icon", "icon_item_a_1"),
                    23000002: ("starPowerBuffyState", "STAR_POWER_BUFFY_STATE", "starpower/buffy/23000002.webp",
                               "buddy_starpower_icon", "icon_sp_a_1"),
                    23000003: ("hyperChargeBuffyState", "HYPER_CHARGE_BUFFY_STATE", "hypercharge/buffy/23000003.webp",
                               "buddy_hypercharge_icon", "icon_overcharge_a_1")}
        items = self.stored()
        self.assertEqual(set(items), set(expected))
        for item_id, (manifest_item_type, image_type, stored_name, border_name, picture_name) in expected.items():
            item = items[item_id]
            self.assertEqual((item["kind"], item["image"]["imageType"], item["image"]["storedName"]),
                             (manifest_item_type, image_type, stored_name))
            self.assertEqual(item["brawlerId"], 16000001)
            self.assertEqual(item["image"]["source"], {"border": border_name, "picture": picture_name,
                                                       "gameVersion": VERSION, "commit": COMMIT})
            self.assertEqual(item["image"]["format"], "webp")
            self.assertEqual(item["image"]["sha256"], sha256(self.out / stored_name))
            self.assertEqual((item["image"]["width"], item["image"]["height"]), (30, 40))
            self.assertEqual(item["review"], [])
        self.assertEqual((self.manifest["gameVersion"], self.manifest["commit"], self.manifest["notes"]),
                         (VERSION, COMMIT, []))
        self.assertEqual(report["made"], {"gadget": 1, "starPower": 1, "hyperCharge": 1})
        self.assertEqual(report, self.report_file)
        self.assertTrue((self.out / "review/base/starPower/23000002.webp").is_file())
        self.assertEqual((self.out / "review/current/starPower/23000002.png").read_bytes(), b"icon 23000002")
        self.assertTrue((self.out / "report.md").is_file())

    def test_buffy_border_comes_from_buddy_and_the_picture_from_ui(self):
        self.compose([GADGET])
        buffy = self.render.items("gadget/buffy/23000001.webp")
        base = self.render.items("review/base/gadget/23000001.webp")
        # The slot's shape is replaced by the picture (drawn first), and the frame stays.
        self.assertEqual([item["atlas"] for item in buffy], ["ui", "buddy"])
        self.assertEqual([item["atlas"] for item in base], ["ui", "ui"])
        self.assertEqual(buffy[0]["points"][0][:2], [2, 2])
        compare = self.render.calls[0]["compare"]
        self.assertEqual([(Path(entry["a"]).relative_to(self.out).as_posix(),
                           Path(entry["b"]).relative_to(self.out).as_posix()) for entry in compare],
                         [("review/base/gadget/23000001.webp", "review/current/gadget/23000001.webp")])

    def test_diff_over_the_threshold_is_held(self):
        report = self.compose([GADGET, STAR_POWER], FakeRender({23000002: make.DIFF_THRESHOLD + 1}))
        self.assertTrue((self.out / "held/starpower/buffy/23000002.webp").is_file())
        self.assertFalse((self.out / "starpower/buffy/23000002.webp").exists())
        self.assertEqual(set(self.stored()), {23000001})
        held = {entry["itemId"]: entry for entry in report["held"]}
        self.assertEqual(set(held), {23000002})
        self.assertEqual((held[23000002]["reason"], held[23000002]["diff"]),
                         ("differs", make.DIFF_THRESHOLD + 1))
        labels = [row["label"] for sheet in report["sheets"] for row in sheet["rows"]]
        self.assertEqual(labels, ["ALPHA gadget 23000001 icon_item_a_1", "[보류] ALPHA starPower 23000002 icon_sp_a_1"])
        cells = report["sheets"][0]["rows"][1]["cells"]
        self.assertEqual(cells, ["review/current/starPower/23000002.png", "review/base/starPower/23000002.webp",
                                 "held/starpower/buffy/23000002.webp"])
        self.assertEqual(report["made"], {"gadget": 1, "starPower": 0, "hyperCharge": 0})

    def test_diff_at_the_threshold_is_not_held(self):
        self.compose([STAR_POWER], FakeRender({23000002: make.DIFF_THRESHOLD}))
        self.assertEqual(set(self.stored()), {23000002})

    def test_no_current_icon_is_held(self):
        report = self.compose([GADGET, HYPER_CHARGE], icons={**self.icons, 23000003: None})
        self.assertEqual([(entry["itemId"], entry["reason"]) for entry in report["held"]],
                         [(23000003, "no_current_icon")])
        self.assertTrue((self.out / "held/hypercharge/buffy/23000003.webp").is_file())
        self.assertEqual(set(self.stored()), {23000001})
        self.assertEqual(len(self.render.calls[0]["compare"]), 1)
        self.assertEqual(report["sheets"][0]["rows"][1]["cells"][0], None)

    def test_same_picture_entry_releases_the_hold_until_the_current_icon_changes(self):
        entry = {"itemId": 23000002, "picture": "icon_sp_a_1", "currentSha256": sha256(self.icons[23000002]),
                 "diff": 30.5, "date": "2026-11-30", "note": "판형만 다르다"}
        report = self.compose([STAR_POWER], FakeRender({23000002: make.DIFF_THRESHOLD + 1}), same_picture=[entry])
        self.assertEqual(set(self.stored()), {23000002})
        self.assertEqual(report["held"], [])
        self.assertEqual([(same["itemId"], same["diff"], same["date"]) for same in report["samePicture"]],
                         [(23000002, make.DIFF_THRESHOLD + 1, "2026-11-30")])

        self.icons[23000002].write_bytes(b"a new icon")
        self.out = self.root / "out-2"
        self.out.mkdir()
        report = self.compose([STAR_POWER], FakeRender({23000002: make.DIFF_THRESHOLD + 1}), same_picture=[entry])
        self.assertEqual(self.stored(), {})
        self.assertEqual([(held["itemId"], held["reason"]) for held in report["held"]], [(23000002, "differs")])
        self.assertEqual(report["samePicture"], [])

    def test_same_picture_entry_for_another_picture_does_not_release(self):
        entry = {"itemId": 23000002, "picture": "icon_sp_b_1", "currentSha256": sha256(self.icons[23000002]),
                 "diff": 30.5, "date": "2026-11-30", "note": ""}
        report = self.compose([STAR_POWER], FakeRender({23000002: make.DIFF_THRESHOLD + 1}), same_picture=[entry])
        self.assertEqual([held["reason"] for held in report["held"]], ["differs"])

    def test_ambiguous_picture_is_not_made_and_the_others_are(self):
        report = self.compose([GADGET, AMBIGUOUS])
        self.assertEqual(set(self.stored()), {23000001})
        self.assertEqual(report["notMade"], [{"itemId": 23000013, "brawlerId": 16000002, "brawlerName": "BRAVO",
                                              "itemType": "starPower", "reason": "ambiguous",
                                              "candidates": ["icon_sp_a_1", "icon_sp_b_1"]}])
        self.assertEqual(sorted(path.name for path in self.out.rglob("23000013*")), [])
        self.assertEqual([row["label"] for row in report["sheets"][0]["rows"]], ["ALPHA gadget 23000001 icon_item_a_1"])

    def test_a_drawing_error_is_not_made_and_leaves_no_file(self):
        report = self.compose([GADGET, STAR_POWER], FakeRender(failing={23000002}))
        self.assertEqual([(entry["itemId"], entry["reason"], entry["error"]) for entry in report["notMade"]],
                         [(23000002, "draw_error", "Drew nothing: no shapes")])
        self.assertEqual(sorted(path.name for path in self.out.rglob("23000002.webp")), [])
        self.assertEqual(set(self.stored()), {23000001})

    def test_a_missing_reply_cannot_run(self):
        def short(job):
            reply = FakeRender()(job)
            reply["compare"] = []
            return reply
        with self.assertRaises(make.RenderUnavailable):
            self.compose([GADGET], short)

    def test_a_failed_compare_is_held_not_taken_as_the_same(self):
        def failing(job):
            reply = FakeRender()(job)
            reply["compare"] = [{"id": entry["id"], "error": "unsupported image format"} for entry in reply["compare"]]
            return reply
        report = self.compose([GADGET], failing)
        self.assertEqual([(entry["itemId"], entry["reason"], entry["error"]) for entry in report["held"]],
                         [(23000001, "compare_error", "unsupported image format")])
        self.assertEqual(self.stored(), {})
        self.assertTrue((self.out / "held/gadget/buffy/23000001.webp").is_file())

    def test_sheets_hold_thirty_rows(self):
        ids = range(23000100, 23000131)
        targets = [GADGET._replace(item_id=item_id, gadget_ids=(item_id,)) for item_id in ids]
        report = self.compose(targets, icons={}, cards={item_id: {"IconExportName": "icon_item_a_1"} for item_id in ids})
        self.assertEqual([(sheet["file"], len(sheet["rows"])) for sheet in report["sheets"]],
                         [("review-sheet-01.png", 30), ("review-sheet-02.png", 1)])


class DownloadCurrentIconsTest(unittest.TestCase):
    def test_only_images_received_over_https_are_kept(self):
        png, webp = b"\x89PNG\r\n\x1a\nrest", b"RIFF\x00\x00\x00\x00WEBPVP8L"
        answers = {"https://cdn/a.png": png, "https://cdn/b.webp": webp, "https://cdn/page.webp": b"<html>",
                   "https://cdn/gone.webp": HTTPError("https://cdn/gone.webp", 404, "Not Found", {}, None)}
        calls = []

        def fetch(url):
            calls.append(url)
            if isinstance(answers[url], BaseException):
                raise answers[url]
            return answers[url]
        urls = ["https://cdn/a.png", "https://cdn/b.webp", "https://cdn/gone.webp", "https://cdn/page.webp",
                "http://cdn/a.png", None]
        targets = [GADGET._replace(item_id=item_id, image_url=url) for item_id, url in enumerate(urls, start=1)]
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "current"
            icons, failures = make.download_current_icons(targets, folder, fetch=fetch)
            self.assertEqual(icons[1], folder / f"{hashlib.sha256(png).hexdigest()}.png")
            self.assertEqual(icons[1].read_bytes(), png)
            self.assertEqual(icons[2].suffix, ".webp")
        self.assertEqual({item_id: icons[item_id] for item_id in (3, 4, 5, 6)}, dict.fromkeys((3, 4, 5, 6)))
        reasons = {failure["itemId"]: failure["reason"] for failure in failures}
        self.assertEqual(sorted(reasons), [3, 4, 5, 6])
        self.assertEqual(reasons[3], "HTTP 404")
        self.assertEqual(calls, urls[:4])


class RunRenderTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        self.job = {"jobs": [{"id": "a", "out": "/x.webp", "items": [
            {"atlas": "ui", "texture": 2, "points": [], "color": [], "blend": 0},
            {"mask": [{"atlas": "buddy", "texture": 0, "points": [], "color": [], "blend": 0}], "content": []}]}],
                    "compare": []}
        self.atlases = {"ui:0": Path("/t/ui0.png"), "ui:2": Path("/t/ui2.png"), "buddy:0": Path("/t/b0.png")}

    def test_only_the_atlases_the_items_use_are_passed(self):
        seen = {}

        def run(argv, **kwargs):
            seen["job"] = json.loads(Path(argv[-1]).read_text())
            return subprocess.CompletedProcess(argv, 0, stdout='{"jobs": [], "compare": []}\n', stderr="")
        make.run_render(self.job, self.atlases, self.work, run=run)
        self.assertEqual(seen["job"]["atlases"], {"buddy:0": "/t/b0.png", "ui:2": "/t/ui2.png"})
        self.assertEqual(seen["job"]["jobs"], self.job["jobs"])

    def test_a_failed_renderer_cannot_run(self):
        def run(argv, **kwargs):
            return subprocess.CompletedProcess(argv, 1, stdout="", stderr="Error: Input file is missing: tex2.png")
        with self.assertRaisesRegex(make.RenderUnavailable, "tex2.png"):
            make.run_render(self.job, self.atlases, self.work, run=run)

    def test_output_that_is_not_json_cannot_run(self):
        def run(argv, **kwargs):
            return subprocess.CompletedProcess(argv, 0, stdout="half {", stderr="")
        with self.assertRaises(make.RenderUnavailable):
            make.run_render(self.job, self.atlases, self.work, run=run)


class MainTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.assets = self.root / "assets"
        self.assets.mkdir()
        self.never = mock.Mock(side_effect=AssertionError("must not be reached"))
        self.environment = mock.Mock(side_effect=AssertionError("must not be reached"))
        for target, name, value in ((environment, "assets_root", mock.Mock(return_value=self.assets)),
                                    (environment, "check_environment", self.environment),
                                    (registered, "load", self.never)):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def main(self, *extra):
        stderr = io.StringIO()
        with contextlib.redirect_stderr(stderr), contextlib.redirect_stdout(io.StringIO()):
            code = make.main(["--version", VERSION, "--commit", COMMIT, *extra])
        return code, stderr.getvalue()

    def data(self):
        """A data folder with the three files and their provenance."""
        folder = environment.data_dir(VERSION, COMMIT)
        files = []
        for name in make.REQUIRED:
            (folder / name).parent.mkdir(parents=True, exist_ok=True)
            (folder / name).write_bytes(name.encode())
            files.append({"path": name, "sha256": hashlib.sha256(name.encode()).hexdigest(), "fingerprint": "raw"})
        (folder / "provenance.json").write_text(json.dumps({"commit": COMMIT, "gameVersion": VERSION, "files": files}))
        return folder

    def test_an_existing_out_folder_stops_before_anything_is_written(self):
        out = self.root / "out"
        out.mkdir()
        (out / "keep.txt").write_text("x")
        code, stderr = self.main("--out", str(out))
        self.assertEqual(code, 2)
        self.assertIn(str(out), stderr)
        self.assertEqual([path.name for path in out.iterdir()], ["keep.txt"])
        self.assertEqual(list(self.assets.iterdir()), [])
        self.environment.assert_not_called()

    def test_an_unexpected_error_ends_with_exit_code_2_and_no_out_folder(self):
        self.environment.side_effect = RuntimeError("boom")
        code, stderr = self.main("--out", str(self.root / "out"))
        self.assertEqual(code, 2)
        self.assertIn("RuntimeError: boom", stderr)
        self.assertFalse((self.root / "out").exists())

    def test_a_missing_data_file_stops_with_the_download_command(self):
        self.environment.side_effect, self.environment.return_value = None, {}
        folder = self.data()
        (folder / "sc/buddy.sc").unlink()
        code, stderr = self.main("--out", str(self.root / "out"))
        self.assertEqual(code, 2)
        self.assertIn("sc/buddy.sc", stderr)
        self.assertIn(f"get_data.py --version {VERSION} --commit {COMMIT}", stderr)
        self.assertFalse((self.root / "out").exists())

    def test_decoded_values_that_differ_from_the_expected_stop_without_an_out_folder(self):
        self.environment.side_effect, self.environment.return_value = None, {}
        self.data()
        decoded = {b"sc/ui.sc": Library(version=6, sha256="u" * 64, counts={"shapes": 2}),
                   b"sc/buddy.sc": Library(version=5, sha256="b" * 64, counts={"shapes": 1})}
        expected = self.root / "decode-expected.json"
        expected.write_text(json.dumps({"u" * 64: {"version": 6, "counts": {"shapes": 3}},
                                        "b" * 64: {"version": 5, "counts": {"shapes": 1}}}))
        with mock.patch.object(make, "read_sc", lambda raw: decoded[raw]), \
                mock.patch.object(make, "DECODE_EXPECTED", expected):
            code, stderr = self.main("--out", str(self.root / "out"))
        self.assertEqual(code, 2)
        self.assertIn("counts.shapes: expected 3, found 2", stderr)
        self.assertFalse((self.root / "out").exists())
        self.assertFalse(environment.cache_dir().exists())

    def test_a_file_without_expected_values_prints_its_values(self):
        self.environment.side_effect, self.environment.return_value = None, {}
        self.data()
        decoded = {b"sc/ui.sc": Library(version=6, sha256="n" * 64, counts={"shapes": 2}, modifiers={7: 38}),
                   b"sc/buddy.sc": Library(version=5, sha256="b" * 64, counts={"shapes": 1})}
        expected = self.root / "decode-expected.json"
        expected.write_text(json.dumps({"b" * 64: {"version": 5, "counts": {"shapes": 1}}}))
        with mock.patch.object(make, "read_sc", lambda raw: decoded[raw]), \
                mock.patch.object(make, "DECODE_EXPECTED", expected):
            code, stderr = self.main("--out", str(self.root / "out"))
        self.assertEqual(code, 2)
        self.assertIn("no expected values for " + "n" * 64, stderr)
        printed = json.loads(stderr[stderr.index("{"):])
        self.assertEqual(printed["n" * 64], {"gameVersion": VERSION, "file": "sc/ui.sc", "version": 6,
                                             "counts": {"shapes": 2}, "modifiers": {"7": 38}})


if __name__ == "__main__":
    unittest.main()
