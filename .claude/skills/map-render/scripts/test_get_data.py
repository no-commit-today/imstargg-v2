import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from get_data import FILES, download, fingerprint_match, git_blob

COMMIT = "437af4bf141583719a77f4fc83d8763154191484"
VERSION = "70.648"
BASE = f"https://raw.githubusercontent.com/tailsjs/brawl-stars-assets/{COMMIT}/{VERSION}/"


def crlf(data):
    return data.replace(b"\n", b"\r\n")


def make_fetch(wrong=()):
    contents = {}
    entries = []
    for name, source in FILES:
        data = f"{name}\nrow\n".encode()
        contents[BASE + source] = data
        # CSVs are stored with CRLF in the fingerprint, binary files raw.
        stamped = crlf(data) if name.endswith(".csv") else data
        sha = "0" * 40 if name in wrong else hashlib.sha1(stamped).hexdigest()
        entries.append({"file": source, "size": len(data), "sha": sha})
    contents[BASE + "fingerprint.json"] = json.dumps(
        {"files": entries, "sha": "x", "version": "70.647.1"}).encode()
    return lambda url: contents[url]


class GetDataTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = Path(self.tmp.name) / "data"

    def test_git_blob_matches_git(self):
        self.assertEqual(git_blob(b"hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a")

    def test_lf_files_match_a_crlf_fingerprint(self):
        data = b"a,b\nc,d\n"
        self.assertEqual(fingerprint_match(data, hashlib.sha1(crlf(data)).hexdigest()), "crlf")
        self.assertEqual(fingerprint_match(data, hashlib.sha1(data).hexdigest()), "raw")
        self.assertEqual(fingerprint_match(data, "0" * 40), "none")
        self.assertEqual(fingerprint_match(data, None), "absent")

    def test_existing_cr_is_not_doubled(self):
        data = b"a\r\nb\n"
        self.assertEqual(fingerprint_match(data, hashlib.sha1(b"a\r\nb\r\n").hexdigest()), "crlf")

    def test_files_cover_csvs_level_and_texts(self):
        self.assertEqual(len(FILES), 9)
        self.assertIn(("level.sc", "sc/level.sc"), FILES)
        self.assertIn(("texts_patch.csv", "localization/texts_patch.csv"), FILES)

    def test_download_records_every_file(self):
        provenance = download(COMMIT, VERSION, self.out, fetch=make_fetch())
        self.assertEqual(len(provenance["files"]), 10)
        self.assertEqual(provenance["fingerprintVersion"], "70.647.1")
        level = next(f for f in provenance["files"] if f["path"] == "level.sc")
        self.assertEqual((level["source"], level["fingerprint"]), ("70.648/sc/level.sc", "raw"))
        maps = next(f for f in provenance["files"] if f["path"] == "maps.csv")
        self.assertEqual(maps["fingerprint"], "crlf")
        self.assertEqual(maps["sha256"], hashlib.sha256(b"maps.csv\nrow\n").hexdigest())
        self.assertEqual(maps["blob"], git_blob(b"maps.csv\nrow\n"))
        self.assertEqual(maps["bytes"], len(b"maps.csv\nrow\n"))
        own = next(f for f in provenance["files"] if f["path"] == "fingerprint.json")
        self.assertEqual(own["fingerprint"], "self")
        self.assertEqual(json.loads((self.out / "provenance.json").read_text()), provenance)
        self.assertTrue((self.out / "level.sc").is_file())

    def test_a_file_that_differs_from_the_fingerprint_writes_nothing(self):
        with self.assertRaisesRegex(ValueError, "level.sc"):
            download(COMMIT, VERSION, self.out, fetch=make_fetch(wrong=("level.sc", "texts.csv")))
        self.assertFalse(self.out.exists())
        self.assertEqual(list(self.out.parent.iterdir()), [])

    def test_all_mismatching_names_are_reported(self):
        with self.assertRaises(ValueError) as caught:
            download(COMMIT, VERSION, self.out, fetch=make_fetch(wrong=("level.sc", "texts.csv")))
        self.assertIn("level.sc", str(caught.exception))
        self.assertIn("texts.csv", str(caught.exception))

    def test_a_file_missing_from_the_fingerprint_is_recorded_as_absent(self):
        fetch = make_fetch()
        fp = json.loads(fetch(BASE + "fingerprint.json"))
        fp["files"] = [e for e in fp["files"] if e["file"] != "sc/level.sc"]
        patched = json.dumps(fp).encode()
        provenance = download(COMMIT, VERSION, self.out,
                              fetch=lambda url: patched if url.endswith("fingerprint.json") else fetch(url))
        level = next(f for f in provenance["files"] if f["path"] == "level.sc")
        self.assertEqual(level["fingerprint"], "absent")

    def test_a_fingerprint_that_is_not_a_list_of_files_is_refused_in_one_line(self):
        for document in ({"version": "1"}, {"files": [{"file": "x"}]}, {"files": ["x"]}):
            fetch = make_fetch()
            with self.subTest(document), self.assertRaisesRegex(ValueError, "^fingerprint.json of 70.648 at 437af4b"):
                download(COMMIT, VERSION, self.out,
                         fetch=lambda url: json.dumps(document).encode() if url.endswith("fingerprint.json") else fetch(url))
            self.assertFalse(self.out.exists())

    def test_existing_out_is_refused(self):
        self.out.mkdir()
        with self.assertRaises(FileExistsError):
            download(COMMIT, VERSION, self.out, fetch=make_fetch())

    def test_bad_version_or_commit_is_refused(self):
        with self.assertRaises(ValueError):
            download("main", VERSION, self.out, fetch=make_fetch())
        with self.assertRaises(ValueError):
            download(COMMIT, "latest", self.out, fetch=make_fetch())


if __name__ == "__main__":
    unittest.main()
