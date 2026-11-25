import copy
import hashlib
import io
import json
import subprocess
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest import mock

import decode_level
import sc2
from decode_level import decode
from fixtures import ktx, level_sc
from sc2 import DecodeError

SQUARE = {"tex": 0, "points": [(0, 0, 0, 0), (20, 0, 65535, 0), (0, 20, 0, 65535), (20, 20, 65535, 65535)]}
ATLAS = {"width": 1024, "height": 1774, "rgbaSha256": "ab" * 32}


def make_level(**change):
    base = {
        "shapes": [{"id": 0, "commands": [SQUARE]}],
        "movies": [{"id": 1, "children": [0], "counts": [1]}],
        "exports": {"tile": 1},
        "banks": [{"half": [], "colors": []}],
        "ktx_files": [ktx(512, 887), ktx(1024, 1774)],
    }
    return level_sc(**(base | change))


def library_bytes(library):
    return json.dumps(library, separators=(",", ":")).encode()


def library_sha(raw):
    """The sha256 of the library.json the decoder makes of raw."""
    return hashlib.sha256(library_bytes(sc2.read_level(raw)[0])).hexdigest()


def expectation(raw=None, **change):
    entry = {
        "gameVersion": "test",
        "counts": {"shapes": 1, "movies": 1, "exports": 1, "blend": {"0": 1}, "vertices": {"4": 1},
                   "banks": [{"full": 0, "half": 0, "colors": 0}], "trailingBytes": 0},
        "emptyNames": [],
        "librarySha256": library_sha(make_level() if raw is None else raw),
        "atlas": dict(ATLAS),
    }
    return entry | change


class FakeSips:
    def __init__(self):
        self.calls = 0

    def __call__(self, ktx_path, png_path):
        self.calls += 1
        Path(png_path).write_bytes(b"png")


def atlas_info(png):
    return dict(ATLAS)


class DecodeLevelTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.cache = self.root / "cache"
        self.sips = FakeSips()

    def write(self, **change):
        raw = make_level(**change)
        path = self.root / "level.sc"
        path.write_bytes(raw)
        return path, hashlib.sha256(raw).hexdigest()

    def run_decode(self, path, expected, info=atlas_info):
        return decode(path, self.cache, expected, sips=self.sips, atlas_info=info, sips_version=lambda: "sips-test")

    def test_matching_expectations_fill_the_cache_folder(self):
        path, sha = self.write()
        result = self.run_decode(path, {sha: expectation()})
        self.assertEqual(result["dir"], self.cache / sha)
        for name in ("library.json", "atlas.ktx", "atlas.png", "report.json"):
            self.assertTrue((self.cache / sha / name).is_file(), name)
        self.assertEqual(result["library"], self.cache / sha / "library.json")
        self.assertEqual(result["atlas"], self.cache / sha / "atlas.png")
        self.assertEqual(result["report"]["sips"], "sips-test")
        self.assertEqual(result["report"]["textFields"], [])
        self.assertEqual(result["report"]["librarySha256"], expectation()["librarySha256"])
        self.assertEqual(json.loads((self.cache / sha / "library.json").read_text())["sha256"], sha)
        self.assertEqual((self.cache / sha / "atlas.ktx").read_bytes(), ktx(1024, 1774))

    def test_an_unknown_level_stops_with_its_report_and_leaves_the_cache_alone(self):
        path, sha = self.write()
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, {})
        self.assertIn(f"No decode expectations for level.sc {sha}", str(caught.exception))
        self.assertIn("--print-report", str(caught.exception))
        report = caught.exception.report
        self.assertEqual((report["sha256"], report["counts"]["shapes"]), (sha, 1))
        self.assertEqual(self.cached_files(), {})

    def cached_files(self):
        """Every file under the cache root (temporary folders included) -> its bytes."""
        return {str(file.relative_to(self.cache)): file.read_bytes() for file in sorted(self.cache.rglob("*")) if file.is_file()}

    def test_a_refused_decode_leaves_the_cache_as_it_was(self):
        path, sha, expected = self.hit()
        before = self.cached_files()
        self.assertEqual(set(before), {f"{sha}/{name}" for name in ("library.json", "atlas.ktx", "atlas.png", "report.json")})
        read_level = sc2.read_level

        def changed(raw):
            library, files = read_level(raw)
            library["shapes"]["0"][0]["v"][0][0] = 1.0
            return library, files[:1] + [ktx(1024, 1774) + b"other"]  # another library and another KTX
        cases = {"library and KTX": dict(patch=changed), "atlas": dict(expected={sha: expected[sha] | {
            "atlas": ATLAS | {"rgbaSha256": "cd" * 32}}}), "size": dict(info=lambda png: ATLAS | {"width": 512})}
        for name, case in cases.items():
            with self.subTest(name), mock.patch.object(sc2, "read_level", case.get("patch", read_level)):
                with self.assertRaises(DecodeError):
                    self.run_decode(path, case.get("expected", expected), info=case.get("info", lambda png: (
                        ATLAS | {"rgbaSha256": "ee" * 32} if name != "library and KTX" else dict(ATLAS))))
                self.assertEqual(self.cached_files(), before)
        self.assertEqual(self.run_decode(path, expected)["report"]["librarySha256"], expected[sha]["librarySha256"])

    def test_print_report_shows_the_report_of_a_refused_decode(self):
        error = DecodeError("No decode expectations")
        error.report = {"sha256": "x", "counts": {"shapes": 1}}
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(decode_level, "decode", side_effect=error), redirect_stderr(err), redirect_stdout(out):
            self.assertEqual(decode_level.main([str(self.root / "level.sc"), "--print-report"]), 1)
        self.assertEqual(json.loads(out.getvalue()), error.report)
        self.assertIn("No decode expectations", err.getvalue())

    def test_counts_mismatch_names_each_key(self):
        path, sha = self.write()
        expected = expectation()
        expected["counts"]["shapes"] = 2
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, {sha: expected})
        message = str(caught.exception)
        self.assertIn("counts.shapes: expected 2, actual 1", message)
        self.assertNotIn("movies", message)

    def test_new_empty_name_stops(self):
        path, sha = self.write(exports={"tile": 1, "ghost": 7})
        expected = expectation(path.read_bytes())
        expected["counts"]["exports"] = 2
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, {sha: expected})
        self.assertIn("emptyNames", str(caught.exception))
        self.assertIn("ghost", str(caught.exception))

    def test_atlas_hash_mismatch_stops(self):
        path, sha = self.write()
        expected = expectation()
        expected["atlas"]["rgbaSha256"] = "cd" * 32
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, {sha: expected})
        self.assertIn("rgbaSha256", str(caught.exception))
        self.assertIn("cd" * 32, str(caught.exception))
        self.assertIn("ab" * 32, str(caught.exception))

    def test_a_library_other_than_the_expected_one_stops(self):
        path, sha = self.write()
        made = expectation()["librarySha256"]
        for entry, before in ((expectation(librarySha256="0" * 64), "'" + "0" * 64 + "'"),
                              ({k: v for k, v in expectation().items() if k != "librarySha256"}, "None")):
            with self.subTest(before), self.assertRaises(DecodeError) as caught:
                self.run_decode(path, {sha: entry})
            self.assertIn(f"librarySha256: expected {before}, actual '{made}'", str(caught.exception))

    def test_atlas_size_must_match_the_ktx(self):
        path, sha = self.write()
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, {sha: expectation()}, info=lambda png: ATLAS | {"width": 512})
        self.assertIn("KTX", str(caught.exception))

    def hit(self):
        path, sha = self.write()
        expected = {sha: expectation()}
        self.run_decode(path, expected)
        return path, sha, expected

    def test_cache_hit_does_not_call_sips(self):
        path, sha, expected = self.hit()
        self.assertEqual(self.sips.calls, 1)
        seen = []

        def counting(png):
            seen.append(png)
            return dict(ATLAS)

        result = self.run_decode(path, expected, info=counting)
        self.assertEqual(self.sips.calls, 1)
        self.assertEqual(len(seen), 1)
        self.assertEqual(result["report"]["sha256"], sha)

    def test_an_atlas_that_is_missing_or_not_the_expected_one_is_made_again(self):
        path, sha, expected = self.hit()
        png = self.cache / sha / "atlas.png"
        png.unlink()
        self.run_decode(path, expected)
        self.assertEqual((self.sips.calls, png.is_file()), (2, True))
        answers = iter([ATLAS | {"rgbaSha256": "ee" * 32}, dict(ATLAS)])  # a damaged picture, then the new one
        self.run_decode(path, expected, info=lambda png: next(answers))
        self.assertEqual(self.sips.calls, 3)
        with self.assertRaises(DecodeError) as caught:  # sips makes the same wrong picture again
            self.run_decode(path, expected, info=lambda png: ATLAS | {"rgbaSha256": "ee" * 32})
        self.assertIn(f"atlas.rgbaSha256: expected '{'ab' * 32}', actual '{'ee' * 32}'", str(caught.exception))
        self.assertEqual(self.sips.calls, 4)

    def test_a_changed_ktx_is_written_and_made_again(self):
        path, sha, expected = self.hit()
        (self.cache / sha / "atlas.ktx").write_bytes(b"old")
        self.run_decode(path, expected)
        self.assertEqual(((self.cache / sha / "atlas.ktx").read_bytes(), self.sips.calls), (ktx(1024, 1774), 2))

    def test_a_damaged_or_other_library_on_a_hit_is_written_again(self):
        path, sha, expected = self.hit()
        library = self.cache / sha / "library.json"
        made = library.read_bytes()
        data = json.loads(made)
        data["stats"]["shapes"] = 99
        for damaged in (made[:40], json.dumps(data).encode()):
            with self.subTest(damaged[:20]):
                library.write_bytes(damaged)
                result = self.run_decode(path, expected)
                self.assertEqual((library.read_bytes(), self.sips.calls), (made, 1))
                self.assertEqual(json.loads((self.cache / sha / "report.json").read_text()), result["report"])

    def test_a_hit_decodes_again_so_the_cache_follows_the_decoder(self):
        path, sha, expected = self.hit()
        read_level = sc2.read_level

        def changed(raw):  # a decoder fix that keeps every count
            library, files = read_level(raw)
            library["shapes"]["0"][0]["v"][0][0] = 1.0
            return library, files

        with mock.patch.object(sc2, "read_level", changed):
            new = hashlib.sha256(library_bytes(changed(path.read_bytes())[0])).hexdigest()
            with self.assertRaises(DecodeError) as caught:
                self.run_decode(path, expected)
            self.assertIn(f"librarySha256: expected '{expected[sha]['librarySha256']}', actual '{new}'", str(caught.exception))
            library = json.loads((self.cache / sha / "library.json").read_text())
            self.assertNotEqual(library["shapes"]["0"][0]["v"][0][0], 1.0)  # refused: the cache keeps what it had
            result = self.run_decode(path, {sha: expected[sha] | {"librarySha256": new}})
            self.assertEqual(result["report"]["librarySha256"], new)
            library = json.loads((self.cache / sha / "library.json").read_text())
            self.assertEqual(library["shapes"]["0"][0]["v"][0][0], 1.0)
        self.run_decode(path, expected)  # the decoder as it was writes its own library back
        self.assertEqual(self.sips.calls, 1)

    def test_a_decoder_that_fails_fails_however_full_the_cache_is(self):
        path, sha, expected = self.hit()
        with mock.patch.object(sc2, "read_level", side_effect=DecodeError("broken")), self.assertRaisesRegex(DecodeError, "broken"):
            self.run_decode(path, expected)

    def test_the_command_names_a_missing_file_or_a_failed_tool_in_one_line(self):
        for error, part in ((FileNotFoundError(2, "No such file or directory", "/nowhere/level.sc"), "/nowhere/level.sc"),
                            (subprocess.CalledProcessError(1, ["sips"], stderr="Error 13: bad KTX\n"), "bad KTX")):
            with self.subTest(part), mock.patch.object(decode_level, "decode", side_effect=error):
                err = io.StringIO()
                with redirect_stderr(err):
                    self.assertEqual(decode_level.main([str(self.root / "level.sc")]), 1)
                self.assertIn(part, err.getvalue())
                self.assertEqual(len(err.getvalue().strip().splitlines()), 1)

    def test_stale_cache_is_decoded_again(self):
        path, sha = self.write()
        self.run_decode(path, {sha: expectation()})
        changed = copy.deepcopy(expectation())
        changed["atlas"]["rgbaSha256"] = "cd" * 32
        with self.assertRaises(DecodeError):
            self.run_decode(path, {sha: changed})
        self.assertEqual(self.sips.calls, 2)


if __name__ == "__main__":
    unittest.main()
