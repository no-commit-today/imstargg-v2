import argparse
import base64
import contextlib
import io
import json
import os
import struct
import tempfile
import unittest
from unittest import mock

import asset


BADGE_PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGOoBwAAgQCA05RTSgAAAABJRU5ErkJggg==")


def webp(chunk: bytes, payload: bytes) -> bytes:
    return b"RIFF" + b"\x00\x00\x00\x00" + b"WEBP" + chunk + b"\x00\x00\x00\x00" + payload


class StoredNameTest(unittest.TestCase):
    def test_follows_storage_key_rule(self):
        cases = {
            ("brawler", 16000111, "webp"): "brawler/portrait/16000111.webp",
            ("gadget", 23001498, "webp"): "gadget/23001498.webp",
            ("starPower", 23001496, "webp"): "starpower/23001496.webp",
            ("hyperCharge", 23001473, "webp"): "hypercharge/23001473.webp",
            ("gear", 62000017, "png"): "gear/62000017.png",
            ("eventMode", 83, "png"): "event/mode/icon/83.png",
            ("buffyStarPower", 16000000, "webp"): "brawler/buffy_starpower/16000000.webp",
            ("eventMap", 15001048, "png"): "event/map/15001048.png",
            ("playerIcon", 28000000, "png"): "player/icon/28000000.png",
            ("clubBadge", 8000000, "png"): "club/badge/8000000.png",
        }
        for (kind, brawl_stars_id, extension), expected in cases.items():
            self.assertEqual(f"{asset.storage_key(kind, brawl_stars_id)}.{extension}", expected)

    def test_name_only_kind_has_no_image(self):
        with self.assertRaises(asset.Failure):
            asset.storage_key("event", 15001048)

    def test_unknown_kind_is_rejected(self):
        with self.assertRaises(asset.Failure):
            asset.storage_key("skin", 1)


class DownloadUrlTest(unittest.TestCase):
    def test_fankit_is_fetched_as_webp_at_original_size(self):
        target = asset.download_url({"url": "https://media.ffycdn.net/eu/supercell/abc.png?width=800"})
        self.assertEqual(target.url, "https://media.ffycdn.net/eu/supercell/abc.png?format=webp")
        self.assertEqual(target.fixed_extension, "webp")

    def test_brawlify_is_fetched_as_is_and_only_as_png(self):
        source = "https://cdn.brawlify.com/maps/regular/15001048.png"
        self.assertEqual(asset.download_url({"url": source}), asset.DownloadTarget(source, "png"))

    def test_other_host_needs_explicit_consent(self):
        with self.assertRaises(asset.Failure):
            asset.download_url({"url": "https://example.org/a.png"})
        target = asset.download_url({"url": "https://example.org/a.png", "allowOtherHost": True})
        self.assertEqual(target.url, "https://example.org/a.png")

    def test_plain_http_is_rejected(self):
        with self.assertRaises(asset.Failure):
            asset.download_url({"url": "http://cdn.brawlify.com/maps/regular/1.png"})


class BrawlifyUrlTest(unittest.TestCase):
    def test_mode_uses_csv_id(self):
        expected = "https://cdn.brawlify.com/game-modes/regular/48000083.png"
        self.assertEqual(asset.brawlify_url("eventMode", 83), expected)
        self.assertEqual(asset.brawlify_url("eventMode", 48000083), expected)

    def test_new_items_use_regular_folder(self):
        self.assertEqual(
            asset.brawlify_url("gadget", 23001498),
            "https://cdn.brawlify.com/gadgets/regular/23001498.png",
        )

    def test_hyper_charge_has_no_folder(self):
        with self.assertRaises(asset.Failure):
            asset.brawlify_url("hyperCharge", 23001473)


class EnsureIgnoredTest(unittest.TestCase):
    def test_output_root_ignores_itself(self):
        with tempfile.TemporaryDirectory() as parent:
            root = os.path.join(parent, ".assets")
            asset.ensure_ignored(root)
            with open(os.path.join(root, ".gitignore"), encoding="utf-8") as handle:
                self.assertEqual(handle.read(), "*\n")

    def test_existing_marker_is_kept(self):
        with tempfile.TemporaryDirectory() as root:
            with open(os.path.join(root, ".gitignore"), "w", encoding="utf-8") as handle:
                handle.write("# mine\n")
            asset.ensure_ignored(root)
            with open(os.path.join(root, ".gitignore"), encoding="utf-8") as handle:
                self.assertEqual(handle.read(), "# mine\n")


class LookupBrawlerTest(unittest.TestCase):
    def game_data(self) -> asset.GameData:
        game = asset.GameData()
        game.tables = {
            "localization/texts_patch": {},
            "localization/texts": {},
            "localization/kr": {},
            "csv_logic/characters": {
                "0": {"id": 16000000, "Name": "Vince", "Type": "Hero", "TID": "TID_VINCE", "IconExportName": "hero_icon_vince"},
            },
            "csv_logic/cards": {
                "0": {"id": 23001452, "Name": "vince_gadget", "MetaType": 5, "Target": "Vince"},
                "1": {"id": 23009001, "Name": "vince_buffy_gadget", "MetaType": 13, "Target": "Vince"},
            },
        }
        return game

    def test_buffy_items_are_keyed_by_brawler_id_and_others_by_card_id(self):
        found = asset.lookup_brawler(self.game_data(), "16000000")
        ids = {item["kind"]: (item["brawlStarsId"], item["cardId"]) for item in found["items"]}
        self.assertEqual(ids["gadget"], (23001452, 23001452))
        self.assertEqual(ids["buffyGadget"], (16000000, 23009001))


class FetchLocalFileTest(unittest.TestCase):
    PNG = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 864, 909)

    def run_fetch(self, parent: str, items: list) -> dict:
        plan = os.path.join(parent, "plan.json")
        with open(plan, "w", encoding="utf-8") as handle:
            json.dump({"slug": "Sample One", "items": items}, handle)
        out = os.path.join(parent, "out")
        return asset.fetch(argparse.Namespace(plan=plan, out=out, dry_run=False))

    def test_local_file_is_placed_under_storage_key_name(self):
        with tempfile.TemporaryDirectory() as parent:
            exported = os.path.join(parent, "icon_item_sample_1.png")
            with open(exported, "wb") as handle:
                handle.write(self.PNG)
            item = {
                "kind": "gadget",
                "brawlStarsId": 23001498,
                "names": {"ENGLISH": "DOUBLE JUMPERS"},
                "image": {"source": "fankit", "file": exported, "title": "icon_item_sample_1"},
            }
            manifest = self.run_fetch(parent, [item])
            image = manifest["items"][0]["image"]
            self.assertTrue(manifest["folder"].endswith("-sample-one"))
            self.assertEqual(image["storedName"], "gadget/23001498.png")
            self.assertEqual((image["width"], image["height"], image["format"]), (864, 909, "png"))
            self.assertEqual(image["importedFrom"], exported)
            with open(image["file"], "rb") as handle:
                self.assertEqual(handle.read(), self.PNG)
            with open(os.path.join(manifest["folder"], "manifest.json"), encoding="utf-8") as handle:
                self.assertEqual(json.load(handle)["items"][0]["messageType"], "GADGET_NAME")
            self.assertTrue(os.path.exists(os.path.join(parent, "out", ".gitignore")))

    def test_notes_are_kept_and_dry_run_reports_existing_folder(self):
        with tempfile.TemporaryDirectory() as parent:
            plan = os.path.join(parent, "plan.json")
            item = {"kind": "event", "brawlStarsId": 15000026, "names": {"KOREAN": "핀홀 필드"}}
            with open(plan, "w", encoding="utf-8") as handle:
                json.dump({"slug": "sample", "notes": ["id 를 모르는 하이퍼차지"], "items": [item]}, handle)
            out = os.path.join(parent, "out")
            first = asset.fetch(argparse.Namespace(plan=plan, out=out, dry_run=True))
            self.assertFalse(first["folderExists"])
            self.assertFalse(os.path.exists(out))
            written = asset.fetch(argparse.Namespace(plan=plan, out=out, dry_run=False))
            self.assertEqual(written["notes"], ["id 를 모르는 하이퍼차지"])
            again = asset.fetch(argparse.Namespace(plan=plan, out=out, dry_run=True))
            self.assertTrue(again["folderExists"])

    def test_names_only_item_writes_no_image(self):
        with tempfile.TemporaryDirectory() as parent:
            item = {"kind": "event", "brawlStarsId": 15001048, "names": {"KOREAN": "공허한 기계"}}
            manifest = self.run_fetch(parent, [item])
            self.assertNotIn("image", manifest["items"][0])
            self.assertEqual(manifest["items"][0]["messageType"], "BATTLE_EVENT_NAME")

    def test_non_image_file_is_rejected(self):
        with tempfile.TemporaryDirectory() as parent:
            broken = os.path.join(parent, "page.html")
            with open(broken, "wb") as handle:
                handle.write(b"<html>")
            item = {"kind": "gadget", "brawlStarsId": 1, "image": {"source": "fankit", "file": broken}}
            with self.assertRaises(asset.Failure):
                self.run_fetch(parent, [item])


class HttpTest(unittest.TestCase):
    def test_timeout_and_broken_connection_become_failure(self):
        import http.client

        for error in (TimeoutError("timed out"), ConnectionResetError("reset"), http.client.IncompleteRead(b"half")):
            with mock.patch.object(asset.urllib.request, "urlopen", side_effect=error):
                with self.assertRaises(asset.Failure):
                    asset.http("https://cdn.brawlify.com/profile-icons/regular/1.png")

    def test_error_while_reading_the_body_becomes_failure(self):
        class Response:
            status = 200
            headers = {}

            def __enter__(self):
                return self

            def __exit__(self, *_):
                return False

            def read(self):
                raise TimeoutError("timed out")

        with mock.patch.object(asset.urllib.request, "urlopen", return_value=Response()):
            with self.assertRaises(asset.Failure):
                asset.http("https://cdn.brawlify.com/profile-icons/regular/1.png")


class KindTest(unittest.TestCase):
    def test_icon_and_badge_have_image_types(self):
        self.assertEqual(asset.KINDS["playerIcon"].image_type, "PLAYER_ICON")
        self.assertEqual(asset.KINDS["clubBadge"].image_type, "CLUB_BADGE")

    def test_club_badge_is_fetched_from_brawlify(self):
        self.assertEqual(
            asset.brawlify_url("clubBadge", 8000000),
            "https://cdn.brawlify.com/club-badges/regular/8000000.png",
        )

    def test_image_and_message_types_are_backend_enum_entries(self):
        image_types = kotlin_enum_entries("BrawlStarsImageType.kt")
        message_types = kotlin_enum_entries("MessageType.kt")
        for name, kind in asset.KINDS.items():
            with self.subTest(kind=name):
                if name == "brawlerPrestigeBadge":
                    self.assertEqual(kind.image_type, "BRAWLER_PRESTIGE_BADGE")  # 전용 등록 API
                elif kind.image_type is not None:
                    self.assertIn(kind.image_type, image_types)
                if kind.message_type is not None:
                    self.assertIn(kind.message_type, message_types)


BACKEND_BRAWLSTARS_PACKAGE = os.path.join(
    "imstargg-backend",
    "infrastructure",
    "db-core",
    "src",
    "main",
    "kotlin",
    "com",
    "imstargg",
    "infrastructure",
    "db",
    "core",
    "brawlstars",
)


def kotlin_enum_entries(file_name: str) -> set:
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
    with open(os.path.join(repo_root, BACKEND_BRAWLSTARS_PACKAGE, file_name), encoding="utf-8") as handle:
        source = handle.read()
    body = source[source.index("{") + 1 : source.index("}")]
    return {entry.strip() for entry in body.split(",") if entry.strip()}


RAISES_FAILURE = "raises-failure"


def fake_brawlify(missing: set, size: int = 100, status_sequences: dict | None = None):
    calls = {}

    def call(kind: str, brawl_stars_id: int, badge_tier: int | None) -> dict:
        sequence = (status_sequences or {}).get(brawl_stars_id)
        status = 404 if brawl_stars_id in missing else 200
        if sequence:
            index = calls.get(brawl_stars_id, 0)
            calls[brawl_stars_id] = index + 1
            status = sequence[min(index, len(sequence) - 1)]
        if status == RAISES_FAILURE:
            raise asset.Failure("요청 실패: 시간 초과")
        exists = status == 200
        return {
            "source": "brawlify",
            "kind": kind,
            "brawlStarsId": brawl_stars_id,
            "url": asset.brawlify_url(kind, brawl_stars_id, badge_tier),
            "exists": exists,
            "status": status,
            "bytes": size + brawl_stars_id if exists else None,
        }

    return call


class PlanTest(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(asset.time, "sleep")
        self.sleep = patcher.start()
        self.addCleanup(patcher.stop)

    def run_plan(self, parent: str, **overrides) -> dict:
        values = {
            "kind": "playerIcon",
            "slug": "icons",
            "brawler_id": None,
            "admin": None,
            "ids": None,
            "first": None,
            "last": None,
            "out": os.path.join(parent, "plan.json"),
        }
        values.update(overrides)
        return asset.plan(argparse.Namespace(**values))

    def test_range_keeps_existing_ids_and_notes_missing_ones(self):
        with tempfile.TemporaryDirectory() as parent:
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify({3})):
                summary = self.run_plan(parent, first=1, last=4)
            self.assertEqual(summary["count"], 3)
            self.assertEqual(summary["missing"], [3])
            self.assertEqual(summary["bytes"], 101 + 102 + 104)
            self.assertEqual((summary["kind"], summary["slug"]), ("playerIcon", "icons"))
            with open(summary["plan"], encoding="utf-8") as handle:
                written = json.load(handle)
            self.assertEqual(written["slug"], "icons")
            self.assertEqual([item["brawlStarsId"] for item in written["items"]], [1, 2, 4])
            self.assertEqual(
                written["items"][0],
                {
                    "kind": "playerIcon",
                    "brawlStarsId": 1,
                    "image": {
                        "source": "brawlify",
                        "url": "https://cdn.brawlify.com/profile-icons/regular/1.png",
                    },
                },
            )
            self.assertEqual(len(written["notes"]), 1)
            self.assertIn("3", written["notes"][0])

    def test_brawler_prestige_plan_and_resume_keep_each_tier(self):
        with tempfile.TemporaryDirectory() as parent:
            pairs = [{"brawlStarsId": 16000000, "badgeTier": tier} for tier in range(14)]
            other = {"brawlStarsId": 16000001, "badgeTier": 3}
            response = {"targetCount": 28, "registeredCount": 13, "missing": [*pairs, other]}
            args = asset.parser().parse_args([
                "plan", "brawlerPrestigeBadge", "--slug", "shelly", "--brawler-id", "16000000",
                "--admin", "http://admin.test/", "--out", os.path.join(parent, "plan.json"),
            ])

            def check_url(url, **kwargs):
                self.assertEqual(kwargs["method"], "HEAD")
                self.assertTrue(url.startswith("https://cdn.brawlify.com/prestiges/brawlers/16000000/"))
                tier = int(url.rsplit("/", 1)[1].split(".")[0])
                return {11: 404, 12: 503}.get(tier, 200), {"Content-Length": "123"}, b""

            with mock.patch.object(asset, "get_json", return_value=response) as admin:
                with mock.patch.object(asset, "http", side_effect=check_url):
                    summary = asset.plan(args)
            admin.assert_called_once_with("http://admin.test/brawler-prestige-badges/unregistered")
            self.assertEqual((summary["count"], summary["bytes"]), (12, 12 * 123))
            self.assertEqual(summary["missing"], [pairs[11]])
            self.assertEqual(summary["unchecked"], [{**pairs[12], "reason": "응답 503"}])

            fetch_args = asset.parser().parse_args(["fetch", summary["plan"], "--out", parent, "--resume"])
            with mock.patch.object(asset, "http", return_value=(200, {}, BADGE_PNG)) as get:
                manifest = asset.fetch(fetch_args)
                self.assertEqual(get.call_count, 12)
                self.assertEqual(asset.fetch(fetch_args)["items"], manifest["items"])
                self.assertEqual(get.call_count, 12)
            tiers = [*range(11), 13]
            self.assertEqual([item["badgeTier"] for item in manifest["items"]], tiers)
            for item in manifest["items"]:
                tier = item["badgeTier"]
                self.assertEqual(item["brawlStarsId"], 16000000)
                self.assertEqual(item["image"]["imageType"], "BRAWLER_PRESTIGE_BADGE")
                self.assertEqual(item["image"]["storedName"], f"brawler/prestige/16000000/{tier}.png")
                self.assertEqual(item["image"]["sourceUrl"], f"https://cdn.brawlify.com/prestiges/brawlers/16000000/{tier}.png")

    def test_ids_are_used_as_given(self):
        with tempfile.TemporaryDirectory() as parent:
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify(set())) as called:
                summary = self.run_plan(parent, kind="clubBadge", ids=[8000002, 8000000])
            self.assertEqual(summary["count"], 2)
            self.assertEqual(summary["missing"], [])
            self.assertEqual([call.args for call in called.call_args_list], [("clubBadge", 8000002, None), ("clubBadge", 8000000, None)])
            with open(summary["plan"], encoding="utf-8") as handle:
                written = json.load(handle)
            self.assertEqual(written["notes"], [])
            self.assertEqual(written["items"][0]["image"]["url"], "https://cdn.brawlify.com/club-badges/regular/8000002.png")

    def test_ids_and_range_cannot_be_combined_or_both_omitted(self):
        with tempfile.TemporaryDirectory() as parent:
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify(set())):
                with self.assertRaises(asset.Failure):
                    self.run_plan(parent, ids=[1], first=1, last=2)
                with self.assertRaises(asset.Failure):
                    self.run_plan(parent)
                with self.assertRaises(asset.Failure):
                    self.run_plan(parent, first=1)
                with self.assertRaises(asset.Failure):
                    self.run_plan(parent, first=5, last=1)

    def test_kind_without_brawlify_folder_is_rejected(self):
        with tempfile.TemporaryDirectory() as parent:
            with self.assertRaises(asset.Failure):
                self.run_plan(parent, kind="hyperCharge", ids=[23000000])

    def test_slug_is_normalized_like_fetch_and_names_the_default_plan_file(self):
        with tempfile.TemporaryDirectory() as parent:
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify(set())):
                with mock.patch.object(asset.tempfile, "gettempdir", return_value=parent):
                    summary = self.run_plan(parent, slug="Player Icons/../x", ids=[1], out=None)
                with self.assertRaises(asset.Failure):
                    self.run_plan(parent, slug="///", ids=[1])
            self.assertEqual(summary["slug"], "player-icons----x")
            self.assertEqual(summary["plan"], os.path.join(parent, "asset-collect-plan-player-icons----x.json"))
            with open(summary["plan"], encoding="utf-8") as handle:
                self.assertEqual(json.load(handle)["slug"], "player-icons----x")

    def test_only_404_counts_as_missing(self):
        with tempfile.TemporaryDirectory() as parent:
            status_sequences = {2: [503], 3: [429], 4: [RAISES_FAILURE]}
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify({5}, status_sequences=status_sequences)):
                summary = self.run_plan(parent, first=1, last=5)
            self.assertEqual(summary["count"], 1)
            self.assertEqual(summary["missing"], [5])
            self.assertEqual([entry["brawlStarsId"] for entry in summary["unchecked"]], [2, 3, 4])
            self.assertIn("503", summary["unchecked"][0]["reason"])
            self.assertIn("시간 초과", summary["unchecked"][2]["reason"])
            with open(summary["plan"], encoding="utf-8") as handle:
                written = json.load(handle)
            self.assertEqual([item["brawlStarsId"] for item in written["items"]], [1])
            self.assertEqual(len(written["notes"]), 2)
            self.assertTrue(any("확인하지 못한 id" in note and "2, 3, 4" in note for note in written["notes"]))
            self.assertTrue(any("없는 id" in note and "5" in note and "2" not in note for note in written["notes"]))

    def test_temporary_error_is_tried_again(self):
        with tempfile.TemporaryDirectory() as parent:
            status_sequences = {1: [503, 200], 2: [RAISES_FAILURE, RAISES_FAILURE, 200]}
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify(set(), status_sequences=status_sequences)) as called:
                summary = self.run_plan(parent, ids=[1, 2])
            self.assertEqual((summary["count"], summary["missing"], summary["unchecked"]), (2, [], []))
            self.assertEqual(called.call_count, 5)
            self.assertEqual(self.sleep.call_count, 3)

    def test_main_returns_two_when_some_ids_could_not_be_checked(self):
        with tempfile.TemporaryDirectory() as parent:
            out = os.path.join(parent, "plan.json")
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify(set(), status_sequences={2: [503]})):
                with contextlib.redirect_stdout(io.StringIO()):
                    code = asset.main(["plan", "playerIcon", "--slug", "icons", "--ids", "1", "2", "--out", out])
            self.assertEqual(code, asset.EXIT_INCOMPLETE)
            self.assertTrue(os.path.exists(out))
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify({2})):
                with contextlib.redirect_stdout(io.StringIO()):
                    again = asset.main(["plan", "playerIcon", "--slug", "icons", "--ids", "1", "2", "--out", out])
            self.assertEqual(again, 0)

    def test_range_wider_than_the_limit_is_rejected_before_any_request(self):
        with tempfile.TemporaryDirectory() as parent:
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify(set())) as called:
                with self.assertRaises(asset.Failure):
                    self.run_plan(parent, first=28000000, last=28000000 + asset.MAX_IDS_PER_PLAN)
                with self.assertRaises(asset.Failure):
                    self.run_plan(parent, ids=list(range(asset.MAX_IDS_PER_PLAN + 1)))
            self.assertEqual(called.call_count, 0)

    def test_map_items_carry_the_review_note(self):
        with tempfile.TemporaryDirectory() as parent:
            with mock.patch.object(asset, "brawlify", side_effect=fake_brawlify(set())):
                summary = self.run_plan(parent, kind="eventMap", ids=[15000026])
            with open(summary["plan"], encoding="utf-8") as handle:
                written = json.load(handle)
            self.assertEqual(written["items"][0]["review"], ["게임 화면과 대조하지 않음"])


class FetchResumeTest(unittest.TestCase):
    PNG = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 200, 200)

    def write_plan(self, parent: str, ids: list) -> str:
        items = [
            {"kind": "playerIcon", "brawlStarsId": brawl_stars_id, "image": {"source": "brawlify", "url": asset.brawlify_url("playerIcon", brawl_stars_id)}}
            for brawl_stars_id in ids
        ]
        plan = os.path.join(parent, "plan.json")
        with open(plan, "w", encoding="utf-8") as handle:
            json.dump({"slug": "icons", "items": items}, handle)
        return plan

    def fake_http(self, failing: set, calls: list):
        def call(url: str, **_):
            calls.append(url)
            if any(url.endswith(f"/{brawl_stars_id}.png") for brawl_stars_id in failing):
                return 500, {}, b""
            return 200, {}, self.PNG

        return call

    def args(self, plan: str, out: str, resume: bool = True):
        return argparse.Namespace(plan=plan, out=out, dry_run=False, resume=resume)

    def test_badge_rejects_truncated_download_and_refetches_damaged_cache(self):
        with tempfile.TemporaryDirectory() as folder:
            source = asset.brawlify_url("brawlerPrestigeBadge", 16000000, 0)
            item = {"kind": "brawlerPrestigeBadge", "brawlStarsId": 16000000, "badgeTier": 0,
                    "image": {"source": "brawlify", "url": source}}
            path = os.path.join(folder, "brawler", "prestige", "16000000", "0.png")
            with mock.patch.object(asset, "http", return_value=(200, {}, BADGE_PNG[:-1])):
                outcome = asset.fetch_item(item, folder, folder, resume=True, dry_run=False)
            self.assertIsNotNone(outcome.failure)
            self.assertEqual(outcome.failure["badgeTier"], 0)
            self.assertFalse(os.path.exists(path))

            os.makedirs(os.path.dirname(path))
            damaged_crc = bytearray(BADGE_PNG)
            damaged_crc[32] ^= 1
            with open(path, "wb") as handle:
                handle.write(damaged_crc)
            with mock.patch.object(asset, "http", return_value=(200, {}, BADGE_PNG)) as download:
                outcome = asset.fetch_item(item, folder, folder, resume=True, dry_run=False)
                self.assertIsNone(outcome.failure)
                self.assertEqual(asset.fetch_item(item, folder, folder, resume=True, dry_run=False), outcome)
                self.assertEqual(download.call_count, 1)
            with open(path, "rb") as handle:
                self.assertEqual(handle.read(), BADGE_PNG)

    def test_registered_badge_guides_to_the_admin_plan(self):
        with self.assertRaisesRegex(asset.Failure, "plan brawlerPrestigeBadge --slug .* --brawler-id 16000000"):
            asset.registered("image", ["brawlerPrestigeBadge", "16000000"])

    def test_existing_file_is_not_fetched_again(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out, calls = self.write_plan(parent, [1, 2]), os.path.join(parent, "out"), []
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), calls)):
                first = asset.fetch(self.args(plan, out))
            self.assertEqual(len(calls), 2)
            os.remove(os.path.join(first["folder"], "player", "icon", "2.png"))
            calls.clear()
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), calls)):
                second = asset.fetch(self.args(plan, out))
            self.assertEqual(calls, ["https://cdn.brawlify.com/profile-icons/regular/2.png"])
            self.assertEqual(second["folder"], first["folder"])
            self.assertEqual(second["failed"], [])
            images = [item["image"] for item in second["items"]]
            self.assertEqual([image["storedName"] for image in images], ["player/icon/1.png", "player/icon/2.png"])
            self.assertTrue(all(image["sha256"] and image["bytes"] == len(self.PNG) for image in images))
            self.assertEqual((images[0]["width"], images[0]["height"], images[0]["format"]), (200, 200, "png"))

    def test_latest_folder_of_the_same_slug_is_continued(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out, calls = self.write_plan(parent, [1, 2]), os.path.join(parent, "out"), []
            for name in ("2026-01-01-icons", "2025-12-31-icons", "2026-06-01-other"):
                os.makedirs(os.path.join(out, name))
            kept = os.path.join(out, "2026-01-01-icons", "player", "icon", "1.png")
            os.makedirs(os.path.dirname(kept))
            with open(kept, "wb") as handle:
                handle.write(self.PNG)
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), calls)):
                manifest = asset.fetch(self.args(plan, out))
            self.assertEqual(manifest["folder"], os.path.join(out, "2026-01-01-icons"))
            self.assertEqual(calls, ["https://cdn.brawlify.com/profile-icons/regular/2.png"])
            self.assertTrue(os.path.exists(os.path.join(out, "2026-01-01-icons", "player", "icon", "2.png")))
            self.assertTrue(os.path.exists(os.path.join(out, "2026-01-01-icons", "manifest.json")))

    def test_new_folder_uses_today_when_no_folder_of_the_slug_exists(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out = self.write_plan(parent, [1]), os.path.join(parent, "out")
            os.makedirs(os.path.join(out, "2026-06-01-other"))
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), [])):
                manifest = asset.fetch(self.args(plan, out))
            self.assertRegex(os.path.basename(manifest["folder"]), r"^\d{4}-\d{2}-\d{2}-icons$")
            self.assertNotEqual(os.path.basename(manifest["folder"]), "2026-06-01-other")

    def test_failed_item_is_recorded_and_the_rest_continue(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out, calls = self.write_plan(parent, [1, 2, 3]), os.path.join(parent, "out"), []
            with mock.patch.object(asset, "http", side_effect=self.fake_http({2}, calls)):
                manifest = asset.fetch(self.args(plan, out))
            self.assertEqual(len(calls), 3)
            self.assertEqual([item["brawlStarsId"] for item in manifest["items"]], [1, 3])
            self.assertEqual(len(manifest["failed"]), 1)
            failed = manifest["failed"][0]
            self.assertEqual((failed["kind"], failed["brawlStarsId"]), ("playerIcon", 2))
            self.assertEqual(failed["url"], "https://cdn.brawlify.com/profile-icons/regular/2.png")
            self.assertIn("500", failed["reason"])
            with open(os.path.join(manifest["folder"], "manifest.json"), encoding="utf-8") as handle:
                self.assertEqual(len(json.load(handle)["failed"]), 1)

    def test_broken_leftover_file_is_fetched_again(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out, calls = self.write_plan(parent, [1, 2]), os.path.join(parent, "out"), []
            folder = os.path.join(out, "2026-01-01-icons", "player", "icon")
            os.makedirs(folder)
            with open(os.path.join(folder, "1.png"), "wb"):
                pass
            with open(os.path.join(folder, "2.png"), "wb") as handle:
                handle.write(b"<html>not an image</html>")
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), calls)):
                manifest = asset.fetch(self.args(plan, out))
            self.assertEqual(len(calls), 2)
            self.assertEqual(manifest["failed"], [])
            self.assertEqual([item["brawlStarsId"] for item in manifest["items"]], [1, 2])
            for name in ("1.png", "2.png"):
                with open(os.path.join(folder, name), "rb") as handle:
                    self.assertEqual(handle.read(), self.PNG)

    def test_file_is_written_under_a_temporary_name_first(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out = self.write_plan(parent, [1]), os.path.join(parent, "out")
            replaced = []
            real_replace = os.replace

            def spy(source, target):
                replaced.append((os.path.basename(source), os.path.basename(target), os.path.exists(target)))
                real_replace(source, target)

            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), [])):
                with mock.patch.object(asset.os, "replace", side_effect=spy):
                    manifest = asset.fetch(self.args(plan, out))
            self.assertEqual(replaced, [("1.png.part", "1.png", False)])
            self.assertEqual(os.listdir(os.path.join(manifest["folder"], "player", "icon")), ["1.png"])

    def test_leftover_temporary_file_is_not_taken_for_a_fetched_one(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out, calls = self.write_plan(parent, [1]), os.path.join(parent, "out"), []
            folder = os.path.join(out, "2026-01-01-icons", "player", "icon")
            os.makedirs(folder)
            with open(os.path.join(folder, "1.png.part"), "wb") as handle:
                handle.write(self.PNG[:10])
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), calls)):
                asset.fetch(self.args(plan, out))
            self.assertEqual(len(calls), 1)
            with open(os.path.join(folder, "1.png"), "rb") as handle:
                self.assertEqual(handle.read(), self.PNG)

    LOSSY_WEBP = webp(b"VP8 ", b"\x00\x00\x00\x9d\x01\x2a" + struct.pack("<HH", 200, 200))

    def test_brawlify_is_not_offered_webp(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out, accepts = self.write_plan(parent, [1]), os.path.join(parent, "out"), []

            def call(url: str, *, accept=None, **_):
                accepts.append(accept)
                return 200, {}, self.PNG

            with mock.patch.object(asset, "http", side_effect=call):
                asset.fetch(self.args(plan, out))
            self.assertEqual(len(accepts), 1)
            self.assertNotIn("webp", accepts[0] or "")

    def test_brawlify_answer_converted_to_webp_is_recorded_as_failed(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out = self.write_plan(parent, [1, 2]), os.path.join(parent, "out")

            def call(url: str, **_):
                return 200, {}, self.LOSSY_WEBP if url.endswith("/2.png") else self.PNG

            with mock.patch.object(asset, "http", side_effect=call):
                manifest = asset.fetch(self.args(plan, out))
            self.assertEqual([item["brawlStarsId"] for item in manifest["items"]], [1])
            self.assertEqual([failed["brawlStarsId"] for failed in manifest["failed"]], [2])
            self.assertIn("webp", manifest["failed"][0]["reason"])
            self.assertEqual(os.listdir(os.path.join(manifest["folder"], "player", "icon")), ["1.png"])

    def test_webp_left_by_an_earlier_fetch_is_not_taken_for_the_png(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out, calls = self.write_plan(parent, [1]), os.path.join(parent, "out"), []
            folder = os.path.join(out, "2026-01-01-icons", "player", "icon")
            os.makedirs(folder)
            with open(os.path.join(folder, "1.webp"), "wb") as handle:
                handle.write(self.LOSSY_WEBP)
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), calls)):
                manifest = asset.fetch(self.args(plan, out))
            self.assertEqual(calls, ["https://cdn.brawlify.com/profile-icons/regular/1.png"])
            self.assertEqual(manifest["failed"], [])
            image = manifest["items"][0]["image"]
            self.assertEqual((image["storedName"], image["format"]), ("player/icon/1.png", "png"))
            with open(os.path.join(folder, "1.png"), "rb") as handle:
                self.assertEqual(handle.read(), self.PNG)

    def test_main_returns_two_when_something_failed(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out = self.write_plan(parent, [1, 2]), os.path.join(parent, "out")
            with mock.patch.object(asset, "http", side_effect=self.fake_http({2}, [])):
                with contextlib.redirect_stdout(io.StringIO()):
                    code = asset.main(["fetch", plan, "--out", out, "--resume"])
            self.assertEqual(code, asset.EXIT_INCOMPLETE)
            with mock.patch.object(asset, "http", side_effect=self.fake_http(set(), [])):
                with contextlib.redirect_stdout(io.StringIO()):
                    again = asset.main(["fetch", plan, "--out", out, "--resume"])
            self.assertEqual(again, 0)

    def test_without_resume_a_failure_stops_as_before(self):
        with tempfile.TemporaryDirectory() as parent:
            plan, out = self.write_plan(parent, [1, 2, 3]), os.path.join(parent, "out")
            with mock.patch.object(asset, "http", side_effect=self.fake_http({2}, [])):
                with self.assertRaises(asset.Failure):
                    asset.fetch(self.args(plan, out, resume=False))
            folders = [name for name in os.listdir(out) if name.endswith("-icons")]
            self.assertEqual(len(folders), 1)
            self.assertFalse(os.path.exists(os.path.join(out, folders[0], "manifest.json")))


class ImageSizeTest(unittest.TestCase):
    def test_png(self):
        data = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 864, 909)
        self.assertEqual(asset.image_format(data), "png")
        self.assertEqual(asset.image_size(data), (864, 909))

    def test_webp_extended(self):
        payload = b"\x00\x00\x00\x00" + (863).to_bytes(3, "little") + (908).to_bytes(3, "little")
        self.assertEqual(asset.image_size(webp(b"VP8X", payload)), (864, 909))

    def test_webp_lossless(self):
        bits = (864 - 1) | ((909 - 1) << 14)
        payload = b"\x2f" + bits.to_bytes(4, "little") + b"\x00" * 5
        self.assertEqual(asset.image_size(webp(b"VP8L", payload)), (864, 909))

    def test_webp_lossy(self):
        payload = b"\x00\x00\x00\x9d\x01\x2a" + struct.pack("<HH", 864, 909)
        self.assertEqual(asset.image_size(webp(b"VP8 ", payload)), (864, 909))

    def test_unknown_bytes(self):
        self.assertIsNone(asset.image_format(b"<html>"))
        self.assertIsNone(asset.image_size(b"<html>"))


if __name__ == "__main__":
    unittest.main()
