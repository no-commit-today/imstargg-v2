import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError

from get_data import FILES, download

COMMIT = "437af4bf141583719a77f4fc83d8763154191484"
VERSION = "70.648"
BASE = f"https://raw.githubusercontent.com/tailsjs/brawl-stars-assets/{COMMIT}/{VERSION}/"


def crlf(data):
    return data.replace(b"\n", b"\r\n")


def make_contents(wrong=()):
    """URL -> bytes of every file; the fingerprint records CSVs with CRLF and the rest raw."""
    contents = {}
    entries = []
    for source in FILES:
        data = f"{source}\nrow\n".encode()
        contents[BASE + source] = data
        stamped = crlf(data) if source.endswith(".csv") else data
        sha = "0" * 40 if source in wrong else hashlib.sha1(stamped).hexdigest()
        entries.append({"file": source, "size": len(data), "sha": sha})
    contents[BASE + "fingerprint.json"] = json.dumps(
        {"files": entries, "sha": "x", "version": "70.647.1"}).encode()
    return contents


def make_fetch(contents, errors=None):
    """A fetch that answers from contents; errors maps a URL to the HTTP status it fails with."""
    errors = errors or {}

    def fetch(url):
        if url in errors:
            raise HTTPError(url, errors[url], "error", None, None)
        return contents[url]
    return fetch


class GetDataTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = Path(self.tmp.name) / "data"

    def test_files_and_provenance_stay_in_the_folder(self):
        """받은 파일과 출처 기록이 폴더에 남는다"""
        provenance = download(COMMIT, VERSION, self.out, fetch=make_fetch(make_contents()))
        self.assertEqual(set(provenance),
                         {"commit", "gameVersion", "fingerprintVersion", "files", "absent"})
        self.assertEqual((provenance["commit"], provenance["gameVersion"], provenance["fingerprintVersion"]),
                         (COMMIT, VERSION, "70.647.1"))
        self.assertEqual(provenance["absent"], [])
        self.assertEqual([entry["path"] for entry in provenance["files"]], [*FILES, "fingerprint.json"])
        for entry in provenance["files"]:
            self.assertEqual(set(entry),
                             {"path", "source", "url", "blob", "sha256", "bytes", "fingerprint"})
        cards = next(entry for entry in provenance["files"] if entry["path"] == "csv_logic/cards.csv")
        data = b"csv_logic/cards.csv\nrow\n"
        self.assertEqual(cards, {
            "path": "csv_logic/cards.csv",
            "source": "70.648/csv_logic/cards.csv",
            "url": BASE + "csv_logic/cards.csv",
            "blob": hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest(),
            "sha256": hashlib.sha256(data).hexdigest(),
            "bytes": len(data),
            "fingerprint": "crlf",
        })
        own = next(entry for entry in provenance["files"] if entry["path"] == "fingerprint.json")
        self.assertEqual(own["fingerprint"], "self")
        self.assertEqual((self.out / "csv_logic/cards.csv").read_bytes(), data)
        self.assertTrue((self.out / "localization/kr.csv").is_file())
        self.assertTrue((self.out / "fingerprint.json").is_file())
        self.assertEqual(json.loads((self.out / "provenance.json").read_text()), provenance)

    def test_files_cover_the_tables_and_texts(self):
        self.assertEqual(len(FILES), 16)
        self.assertIn("csv_logic/components_logic.csv", FILES)
        self.assertIn("csv_client/skill_info_stats.csv", FILES)
        self.assertIn("localization/texts_patch.csv", FILES)

    def test_a_file_missing_from_the_version_is_absent_and_the_rest_continues(self):
        """목록의 파일이 그 버전에 없으면 absent 에 적고 계속한다"""
        contents = make_contents()
        fetch = make_fetch(contents, errors={BASE + "csv_client/skill_info_stats.csv": 404})
        provenance = download(COMMIT, VERSION, self.out, fetch=fetch)
        self.assertEqual(provenance["absent"], ["csv_client/skill_info_stats.csv"])
        self.assertNotIn("csv_client/skill_info_stats.csv", [entry["path"] for entry in provenance["files"]])
        self.assertFalse((self.out / "csv_client/skill_info_stats.csv").exists())
        self.assertTrue((self.out / "csv_client/client_globals.csv").is_file())
        self.assertEqual(json.loads((self.out / "provenance.json").read_text())["absent"],
                         ["csv_client/skill_info_stats.csv"])

    def test_other_http_errors_fail_and_leave_no_folder(self):
        fetch = make_fetch(make_contents(), errors={BASE + "csv_logic/cards.csv": 500})
        with self.assertRaises(HTTPError) as caught:
            download(COMMIT, VERSION, self.out, fetch=fetch)
        caught.exception.close()
        self.assertEqual(caught.exception.code, 500)
        self.assertEqual(list(self.out.parent.iterdir()), [])

    def test_a_missing_fingerprint_fails(self):
        fetch = make_fetch(make_contents(), errors={BASE + "fingerprint.json": 404})
        with self.assertRaises(HTTPError) as caught:
            download(COMMIT, VERSION, self.out, fetch=fetch)
        caught.exception.close()
        self.assertFalse(self.out.exists())

    def test_a_file_that_differs_from_the_fingerprint_stops_and_leaves_no_folder(self):
        """fingerprint 와 다른 파일이 있으면 멈추고 폴더를 남기지 않는다"""
        contents = make_contents(wrong=("csv_logic/cards.csv", "localization/kr.csv"))
        with self.assertRaises(ValueError) as caught:
            download(COMMIT, VERSION, self.out, fetch=make_fetch(contents))
        self.assertIn("csv_logic/cards.csv", str(caught.exception))
        self.assertIn("localization/kr.csv", str(caught.exception))
        self.assertEqual(list(self.out.parent.iterdir()), [])

    def test_a_file_missing_from_the_fingerprint_is_recorded_as_absent(self):
        contents = make_contents()
        fingerprint = json.loads(contents[BASE + "fingerprint.json"])
        fingerprint["files"] = [entry for entry in fingerprint["files"] if entry["file"] != "localization/kr.csv"]
        contents[BASE + "fingerprint.json"] = json.dumps(fingerprint).encode()
        provenance = download(COMMIT, VERSION, self.out, fetch=make_fetch(contents))
        kr = next(entry for entry in provenance["files"] if entry["path"] == "localization/kr.csv")
        self.assertEqual(kr["fingerprint"], "absent")
        self.assertEqual(provenance["absent"], [])

    def test_existing_folder_is_refused(self):
        """이미 있는 폴더에는 받지 않는다"""
        self.out.mkdir()
        with self.assertRaises(FileExistsError):
            download(COMMIT, VERSION, self.out, fetch=make_fetch(make_contents()))
        self.assertEqual(list(self.out.iterdir()), [])

    def test_a_commit_that_is_not_40_characters_is_refused(self):
        """커밋이 40자가 아니면 거절한다"""
        for commit in ("main", COMMIT[:7], COMMIT + "0"):
            with self.subTest(commit), self.assertRaises(ValueError):
                download(commit, VERSION, self.out, fetch=make_fetch(make_contents()))
        with self.assertRaises(ValueError):
            download(COMMIT, "latest", self.out, fetch=make_fetch(make_contents()))
        self.assertFalse(self.out.exists())


if __name__ == "__main__":
    unittest.main()
