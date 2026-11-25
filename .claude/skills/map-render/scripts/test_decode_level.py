import copy
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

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


def expectation(**change):
    entry = {
        "gameVersion": "test",
        "counts": {"shapes": 1, "movies": 1, "exports": 1, "blend": {"0": 1}, "vertices": {"4": 1},
                   "banks": [{"full": 0, "half": 0, "colors": 0}], "trailingBytes": 0},
        "emptyNames": [],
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
        self.assertEqual(json.loads((self.cache / sha / "library.json").read_text())["sha256"], sha)
        self.assertEqual((self.cache / sha / "atlas.ktx").read_bytes(), ktx(1024, 1774))

    def test_unknown_level_writes_the_report_and_stops(self):
        path, sha = self.write()
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, {})
        self.assertIn(f"No decode expectations for level.sc {sha}", str(caught.exception))
        self.assertIn("review", str(caught.exception))
        report = json.loads((self.cache / sha / "report.json").read_text())
        self.assertEqual(report["sha256"], sha)
        self.assertEqual(report["counts"]["shapes"], 1)

    def test_counts_mismatch_names_each_key(self):
        path, sha = self.write()
        expected = expectation()
        expected["counts"]["shapes"] = 2
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, {sha: expected})
        message = str(caught.exception)
        self.assertIn("shapes", message)
        self.assertIn("2", message)
        self.assertIn("1", message)
        self.assertNotIn("movies", message)

    def test_new_empty_name_stops(self):
        path, sha = self.write(exports={"tile": 1, "ghost": 7})
        expected = expectation()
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

    def test_tampered_atlas_on_a_hit_is_rejected(self):
        path, sha, expected = self.hit()
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, expected, info=lambda png: ATLAS | {"rgbaSha256": "ee" * 32})
        self.assertIn("atlas.png rgbaSha256", str(caught.exception))
        self.assertFalse((self.cache / sha / "report.json").exists())
        self.run_decode(path, expected)
        self.assertEqual(self.sips.calls, 2)

    def test_truncated_library_on_a_hit_is_rejected(self):
        path, sha, expected = self.hit()
        library = self.cache / sha / "library.json"
        library.write_text(library.read_text()[:40])
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, expected)
        self.assertIn("library.json", str(caught.exception))
        self.assertFalse((self.cache / sha / "report.json").exists())

    def test_library_with_other_counts_on_a_hit_is_rejected(self):
        path, sha, expected = self.hit()
        library = self.cache / sha / "library.json"
        data = json.loads(library.read_text())
        data["stats"]["shapes"] = 99
        library.write_text(json.dumps(data))
        with self.assertRaises(DecodeError) as caught:
            self.run_decode(path, expected)
        self.assertIn("library.json stats.shapes", str(caught.exception))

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
