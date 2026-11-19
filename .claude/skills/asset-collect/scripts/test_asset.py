"""asset.py 의 규칙 가운데 네트워크 없이 확인할 수 있는 것.

실행: python3 -m unittest discover -s .claude/skills/asset-collect/scripts
"""

import argparse
import json
import os
import struct
import tempfile
import unittest

import asset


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
        }
        for (kind, brawl_stars_id, extension), expected in cases.items():
            self.assertEqual(asset.stored_name(kind, brawl_stars_id, extension), expected)

    def test_name_only_kind_has_no_image(self):
        with self.assertRaises(asset.Failure):
            asset.stored_name("event", 15001048, "png")

    def test_unknown_kind_is_rejected(self):
        with self.assertRaises(asset.Failure):
            asset.stored_name("skin", 1, "png")


class DownloadUrlTest(unittest.TestCase):
    def test_fankit_is_fetched_as_webp_at_original_size(self):
        url, extension = asset.download_url({"url": "https://media.ffycdn.net/eu/supercell/abc.png?width=800"})
        self.assertEqual(url, "https://media.ffycdn.net/eu/supercell/abc.png?format=webp")
        self.assertEqual(extension, "webp")

    def test_brawlify_is_fetched_as_is(self):
        source = "https://cdn.brawlify.com/maps/regular/15001048.png"
        self.assertEqual(asset.download_url({"url": source}), (source, None))

    def test_other_host_needs_explicit_consent(self):
        with self.assertRaises(asset.Failure):
            asset.download_url({"url": "https://example.org/a.png"})
        url, _ = asset.download_url({"url": "https://example.org/a.png", "allowOtherHost": True})
        self.assertEqual(url, "https://example.org/a.png")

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
