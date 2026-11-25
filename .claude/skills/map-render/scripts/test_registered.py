import contextlib
import hashlib
import io
import json
import struct
import tempfile
import unittest
import urllib.error
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from registered import busted, inventory, main, snapshot

ADMIN = "http://localhost:8080"
CDN = "https://cdn.imstargg.com/event/map"
MODES = [{"brawlStarsId": 20, "brawlStarsName": "KNOCKOUT"},
         {"brawlStarsId": 45, "brawlStarsName": "BRAWL HOCKEY"}, {"brawlStarsId": 50, "brawlStarsName": "BRAWL HOCKEY"}]


def event(event_id, mode="KNOCKOUT", name="Stroke of Luck", url=None):
    return {"brawlStarsId": event_id, "modeBrawlStarsName": mode, "mapName": name, "mapImageUrl": url}


def webp(text):
    body = b"WEBP" + text
    return b"RIFF" + struct.pack("<I", len(body)) + body


def game_data(**modes):
    """Game data of events e1, e2 … by the mode variation they play."""
    return SimpleNamespace(locations={int(key[1:]): {"GameModeVariation": mode} for key, mode in modes.items()},
                           variants={"AirHockey": {"Variation": "45"}, "AirHockey5v5": {"Variation": "50"},
                                     "Knockout": {"Variation": "20"}, "Bounty": {"Variation": "3"}, "Broken": {}})


class FakeServer:
    """What urlopen and fetch answer; a missing URL fails like the network does."""

    def __init__(self, events, images, modes=MODES):
        self.bodies = {f"{ADMIN}/events": json.dumps(events).encode(), f"{ADMIN}/event-modes": json.dumps(modes).encode()}
        self.bodies |= {f"{CDN}/{event_id}.webp": data for event_id, data in images.items()}
        self.urls, self.errors = [], {}

    def fetch(self, url):
        self.urls.append(url)
        url = url.partition("?")[0]
        if url in self.errors:
            raise self.errors[url]
        try:
            return self.bodies[url]
        except KeyError:
            raise urllib.error.URLError(f"no {url}") from None

    def urlopen(self, request, timeout):
        return io.BytesIO(self.fetch(request.full_url))


class InventoryTest(unittest.TestCase):
    def test_mode_name_becomes_mode_id_and_events_without_a_mode_are_reported(self):
        modes = [{"brawlStarsId": 20, "brawlStarsName": "KNOCKOUT"}]
        events = [{"brawlStarsId": 15001333, "modeBrawlStarsName": "KNOCKOUT", "mapName": "Stroke of Luck", "mapImageUrl": None},
                  {"brawlStarsId": 15000001, "modeBrawlStarsName": None, "mapName": None, "mapImageUrl": None}]
        self.assertEqual(inventory(events, modes), [{"id": 15001333, "modeId": 20, "mapName": "Stroke of Luck"}])
        with self.assertRaisesRegex(ValueError, "UNKNOWN"):
            inventory([dict(events[0], modeBrawlStarsName="UNKNOWN")], modes)

    def test_a_mode_name_of_two_modes_is_not_guessed(self):
        events = [event(1, "BRAWL HOCKEY"), event(2, "BRAWL HOCKEY"), event(3)]
        for modes in (MODES, MODES[::-1]):
            self.assertEqual([(item["id"], item["modeId"]) for item in inventory(events, modes)],
                             [(1, None), (2, None), (3, 20)])

    def test_the_game_data_decides_a_mode_name_of_two_modes(self):
        data = game_data(e1="AirHockey", e2="AirHockey5v5")
        items = inventory([event(1, "BRAWL HOCKEY"), event(2, "BRAWL HOCKEY")], MODES, data)
        self.assertEqual([item["modeId"] for item in items], [45, 50])

    def test_game_data_that_does_not_name_one_of_the_two_modes_leaves_the_id_open(self):
        # not in the data, another mode, a mode without Variation, a mode the data does not know
        data = game_data(e2="Bounty", e3="Broken", e4="Vanished")
        items = inventory([event(i, "BRAWL HOCKEY") for i in (1, 2, 3, 4)], MODES, data)
        self.assertEqual([item["modeId"] for item in items], [None] * 4)

    def test_the_game_data_does_not_override_a_mode_name_of_one_mode(self):
        # a different mode in the data must stay visible: make_maps.py blocks it as mode-mismatch
        self.assertEqual(inventory([event(1)], MODES, game_data(e1="Bounty"))[0]["modeId"], 20)

    def test_an_event_without_a_mode_is_listed_without_one(self):
        for data in (None, game_data(e1="AirHockey")):
            self.assertEqual(inventory([event(1, None)], MODES, data), [{"id": 1, "modeId": None, "mapName": "Stroke of Luck"}])

    def test_a_mode_listed_twice_is_still_one_mode(self):
        self.assertEqual(inventory([event(1)], [MODES[0], MODES[0]])[0]["modeId"], 20)


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name) / "copy"

    def read(self, name):
        return json.loads((self.out / name).read_text(encoding="utf-8"))

    def test_snapshot_writes_inventory_and_images(self):
        server = FakeServer([event(1, url=f"{CDN}/1.webp"), event(2, name="이벤트"),
                             event(3, name=None, mode=None, url=f"{CDN}/3.webp")], {1: webp(b"one"), 3: webp(b"three!")})
        result = snapshot(ADMIN + "/", self.out, fetch=server.fetch)
        items = [{"id": 1, "modeId": 20, "mapName": "Stroke of Luck"}, {"id": 2, "modeId": 20, "mapName": "이벤트"}]
        images = {1: {"imageUrl": f"{CDN}/1.webp", "sha256": hashlib.sha256(webp(b"one")).hexdigest(), "bytes": 15},
                  2: None,
                  3: {"imageUrl": f"{CDN}/3.webp", "sha256": hashlib.sha256(webp(b"three!")).hexdigest(), "bytes": 18}}
        self.assertEqual(result, {"items": items, "images": images, "failed": [], "ambiguousModes": [], "withoutMode": []})
        self.assertEqual(self.read("inventory.json"), items)
        self.assertEqual(self.read("registered.json"), {str(key): value for key, value in images.items()})
        saved = {path.relative_to(self.out).as_posix(): path.read_bytes() for path in self.out.rglob("*.webp")}
        self.assertEqual(saved, {"event/map/1.webp": webp(b"one"), "event/map/3.webp": webp(b"three!")})
        self.assertEqual(server.urls[:2], [f"{ADMIN}/events", f"{ADMIN}/event-modes"])
        self.assertRegex(server.urls[2], r"/1\.webp\?v=\d+$")

    def test_a_failed_image_is_recorded_and_the_others_are_still_saved(self):
        server = FakeServer([event(1, url=f"{CDN}/1.webp"), event(2, url=f"{CDN}/2.webp")], {2: webp(b"two")})
        result = snapshot(ADMIN, self.out, fetch=server.fetch)
        self.assertEqual(result["failed"], [1])
        self.assertEqual(result["images"][2]["bytes"], 15)
        self.assertEqual(set(result["images"][1]), {"imageUrl", "error"})
        self.assertEqual(result["images"][1]["imageUrl"], f"{CDN}/1.webp")
        self.assertEqual(self.read("registered.json")["1"], result["images"][1])
        self.assertFalse((self.out / "event/map/1.webp").exists())

    def test_the_answer_of_a_failed_request_is_recorded(self):
        server = FakeServer([event(1, url=f"{CDN}/1.webp")], {})
        body = io.BytesIO(("가" * 300).encode())
        server.errors[f"{CDN}/1.webp"] = urllib.error.HTTPError(CDN, 403, "Forbidden", {}, body)
        error = snapshot(ADMIN, self.out, fetch=server.fetch)["images"][1]["error"]
        self.assertRegex(error, f"HTTP Error 403: Forbidden.*{'가' * 200}$")
        self.assertNotIn("가" * 201, error)

    def test_a_body_that_is_not_a_whole_webp_fails_the_image(self):
        whole = webp(b"one")
        for body in (b"", b"<html>not found</html>", b"\x89PNG\r\n\x1a\n1234567890", whole[:-1], whole + b"x", whole[:11],
                     b"RIFX" + whole[4:], whole[:8] + b"WAVE" + whole[12:]):
            with self.subTest(body):
                result = snapshot(ADMIN, self.out, fetch=FakeServer([event(1, url=f"{CDN}/1.webp")], {1: body}).fetch)
                self.assertEqual(result["failed"], [1])
                self.assertIn("WebP", result["images"][1]["error"])

    def test_a_file_that_was_not_written_whole_fails_the_image(self):
        server = FakeServer([event(1, url=f"{CDN}/1.webp"), event(2, url=f"{CDN}/2.webp")], {1: webp(b"one"), 2: webp(b"two")})
        write = Path.write_bytes

        def cut(path, data):
            return write(path, data[:9] if path.name == "1.webp" else data)
        with mock.patch.object(Path, "write_bytes", cut):
            result = snapshot(ADMIN, self.out, fetch=server.fetch)
        self.assertEqual(result["failed"], [1])
        self.assertIn("1.webp", result["images"][1]["error"])

    def test_progress_is_printed_every_50_images(self):
        ids = range(1, 102)
        server = FakeServer([event(i, url=f"{CDN}/{i}.webp") for i in ids] + [event(200)],
                            {i: webp(b"x") for i in ids if i != 7})
        out = mock.Mock()
        with contextlib.redirect_stdout(out):
            snapshot(ADMIN, self.out, fetch=server.fetch)
        self.assertEqual("".join(call.args[0] for call in out.write.call_args_list), "images 50/101\nimages 100/101\n")
        self.assertEqual(out.flush.call_count, 2)

    def test_events_whose_mode_is_not_known_are_listed(self):
        server = FakeServer([event(1, "BRAWL HOCKEY"), event(2), event(3, "BRAWL HOCKEY")], {})
        result = snapshot(ADMIN, self.out, fetch=server.fetch, data=game_data(e3="AirHockey5v5"))
        self.assertEqual((result["ambiguousModes"], result["withoutMode"]), ([1], []))
        self.assertEqual([item["modeId"] for item in self.read("inventory.json")], [None, 20, 50])

    def test_an_event_without_a_mode_does_not_stop_the_copy(self):
        server = FakeServer([event(1, None, url=f"{CDN}/1.webp"), event(2, None, name=None), event(3, "BRAWL HOCKEY")],
                            {1: webp(b"one")})
        result = snapshot(ADMIN, self.out, fetch=server.fetch)
        self.assertEqual((result["failed"], result["ambiguousModes"], result["withoutMode"]), ([], [3], [1]))
        self.assertEqual([(item["id"], item["modeId"]) for item in self.read("inventory.json")], [(1, None), (3, None)])
        self.assertTrue((self.out / "event/map/1.webp").is_file())

    def test_an_unreachable_admin_raises(self):
        def fetch(url):
            raise urllib.error.URLError("refused")
        with self.assertRaises(urllib.error.URLError):
            snapshot(ADMIN, self.out, fetch=fetch)


class MainTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name) / "copy"

    def run_main(self, server, *extra):
        out, err, code = io.StringIO(), io.StringIO(), None
        with (mock.patch("urllib.request.urlopen", server.urlopen), contextlib.redirect_stdout(out),
              contextlib.redirect_stderr(err)):
            try:
                main(["--out", str(self.out), *extra])
            except SystemExit as raised:
                code = raised.code
        return code, out.getvalue(), err.getvalue()

    def test_the_counts_are_printed(self):
        server = FakeServer([event(1, url=f"{CDN}/1.webp"), event(2)], {1: webp(b"one")})
        self.assertEqual(self.run_main(server), (None, "inventory 2, images 1, failed 0\n", ""))

    def test_failed_images_exit_2(self):
        server = FakeServer([event(1, url=f"{CDN}/1.webp"), event(2, url=f"{CDN}/2.webp")], {1: webp(b"one")})
        self.assertEqual(self.run_main(server), (2, "inventory 2, images 1, failed 1\n", "failed ids: 2\n"))

    def test_open_mode_ids_are_printed_and_the_game_data_settles_them(self):
        server = FakeServer([event(1, "BRAWL HOCKEY"), event(2, "BRAWL HOCKEY")], {})
        code, _, err = self.run_main(server)
        self.assertIsNone(code)
        self.assertRegex(err, r"1, 2")
        self.assertRegex(err, r"--data")
        tables = {Path("tables"): game_data(e1="AirHockey", e2="AirHockey5v5")}
        with mock.patch("registered.GameData", tables.__getitem__):
            self.assertEqual(self.run_main(server, "--data", "tables"), (None, "inventory 2, images 0, failed 0\n", ""))
        self.assertEqual([item["modeId"] for item in json.loads((self.out / "inventory.json").read_text())], [45, 50])

    def test_events_without_a_mode_are_printed(self):
        code, _, err = self.run_main(FakeServer([event(1, None), event(2)], {}))
        self.assertIsNone(code)
        self.assertRegex(err, r"no mode.*: 1\n")


class BustedTest(unittest.TestCase):
    def test_a_cache_busting_query_is_appended(self):
        self.assertEqual(busted("https://c/x.webp", 5), "https://c/x.webp?v=5")
        self.assertEqual(busted("https://c/x.webp?a=1", 5), "https://c/x.webp?a=1&v=5")
