import base64
import contextlib
import http.server
import importlib.machinery
import importlib.util
import io
import json
import os
import socket
import tempfile
import threading
import unittest
import urllib.parse

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bin", "asset-store")


def load_tool():
    loader = importlib.machinery.SourceFileLoader("asset_store", SCRIPT)
    spec = importlib.util.spec_from_loader("asset_store", loader)
    module = importlib.util.module_from_spec(spec)
    loader.exec_module(module)
    return module


class FakeAdmin(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        self.server.gets.append(self.path)
        if url.path == "/brawler-prestige-badges":
            rows = [{"brawlStarsId": brawler, "badgeTier": tier, "imageUrl": f"http://cdn.test/{brawler}/{tier}.png"}
                    for brawler, tier in self.server.prestige_badges]
        elif url.path == "/images":
            image_type = urllib.parse.parse_qs(url.query).get("type", [""])[0]
            rows = [{"brawlStarsId": value, "imageUrl": f"http://cdn.test/{value}"} for value in self.server.registered.get(image_type, [])]
        else:
            self.send_error(404)
            return
        body = json.dumps(rows if self.server.images_response_body is None else self.server.images_response_body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body) + (10 if self.server.cut_short else 0)))
        self.end_headers()
        self.wfile.write(body)
        if self.server.cut_short:
            self.close_connection = True

    def do_PUT(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", "0")))
        self.server.puts.append({"path": self.path, "contentType": self.headers.get("Content-Type", ""), "body": body})
        path = urllib.parse.urlparse(self.path).path
        brawl_stars_id = int(path.rsplit("/", 1)[1])
        status = 500 if brawl_stars_id in self.server.failing else 200
        if path.startswith("/brawler-prestige-badges/"):
            pair = tuple(map(int, path.split("/")[-2:]))
            if pair in self.server.prestige_badges and not self.path.endswith("?overwrite=true"):
                status = 204
            else:
                self.server.prestige_badges.add(pair)
        self.send_response(status)
        self.send_header("Content-Length", "0")
        self.end_headers()


class AssetStoreTest(unittest.TestCase):
    PNG = b"\x89PNG\r\n\x1a\n" + b"sample-bytes"

    BADGE_PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGOoBwAAgQCA05RTSgAAAABJRU5ErkJggg==")

    def setUp(self):
        self.tool = load_tool()
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeAdmin)
        self.server.registered, self.server.failing, self.server.gets, self.server.puts = {}, set(), [], []
        self.server.images_response_body, self.server.cut_short = None, False
        self.server.prestige_badges = set()
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.admin = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.parent = tempfile.TemporaryDirectory()
        self.folder = os.path.join(self.parent.name, "2026-11-19-icons")
        os.makedirs(self.folder)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.parent.cleanup()

    def item(self, image_type, brawl_stars_id, stored_name, write=True):
        if write and stored_name:
            path = os.path.join(self.folder, stored_name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as handle:
                handle.write(self.BADGE_PNG if image_type == "BRAWLER_PRESTIGE_BADGE" else self.PNG + str(brawl_stars_id).encode())
        image = {"imageType": image_type, "storedName": stored_name, "file": "/moved/away/" + (stored_name or "")}
        return {"kind": "playerIcon", "brawlStarsId": brawl_stars_id, "image": image}

    def write_manifest(self, items):
        with open(os.path.join(self.folder, "manifest.json"), "w", encoding="utf-8") as handle:
            json.dump({"slug": "icons", "items": items, "failed": []}, handle)

    def run_tool(self, *extra, folder=None, admin=None):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = self.tool.main([folder or self.folder, "--admin", admin or self.admin, *extra])
        report = json.loads(out.getvalue()) if out.getvalue().strip() else None
        return code, report, err.getvalue()

    def icons(self, *ids):
        return [self.item("PLAYER_ICON", value, f"player/icon/{value}.png") for value in ids]

    def test_prestige_badges_use_pairs_for_dry_run_upload_and_rerun(self):
        image_type = "BRAWLER_PRESTIGE_BADGE"
        pairs = [(16000000, tier) for tier in range(14)] + [(16000001, 0)]
        self.server.prestige_badges.add(pairs[0])
        self.write_manifest([
            {**self.item(image_type, brawler, f"brawler/prestige/{brawler}/{tier}.png"), "badgeTier": tier}
            for brawler, tier in pairs
        ])
        code, report, _ = self.run_tool("--type", image_type, "--dry-run")
        self.assertEqual(code, 0)
        self.assertEqual(self.server.gets, ["/brawler-prestige-badges"])
        self.assertEqual(self.server.puts, [])
        self.assertEqual(report["skippedRegistered"], [{"type": image_type, "brawlStarsId": 16000000, "badgeTier": 0}])
        self.assertEqual([(row["brawlStarsId"], row["badgeTier"]) for row in report["uploaded"]], pairs[1:])

        code, _, _ = self.run_tool("--type", image_type)
        self.assertEqual(code, 0)
        self.assertEqual([put["path"] for put in self.server.puts],
                         [f"/brawler-prestige-badges/{brawler}/{tier}" for brawler, tier in pairs[1:]])
        code, report, _ = self.run_tool("--type", image_type)
        self.assertEqual((code, report["uploaded"], len(report["skippedRegistered"])), (0, [], len(pairs)))
        self.assertEqual(len(self.server.puts), len(pairs) - 1)

        self.run_tool("--type", image_type, "--overwrite")
        self.assertEqual(self.server.puts[-1]["path"], "/brawler-prestige-badges/16000001/0?overwrite=true")

    def test_prestige_badge_validation_prevents_uploads(self):
        image_type = "BRAWLER_PRESTIGE_BADGE"
        png = self.item(image_type, 16000000, "brawler/prestige/16000000/0.png")
        webp = self.item(image_type, 16000000, "brawler/prestige/16000000/1.webp")
        self.write_manifest([png, {**png, "badgeTier": 14}, {**png, "badgeTier": True}, {**webp, "badgeTier": 1}])
        code, report, _ = self.run_tool("--type", image_type)
        self.assertEqual((code, self.server.puts), (1, []))
        self.assertEqual([row["badgeTier"] for row in report["failed"]], [None, 14, True, 1])

        self.server.images_response_body = [{"brawlStarsId": 16000000}]
        code, report, _ = self.run_tool("--type", image_type)
        self.assertEqual((code, report, self.server.puts), (2, None, []))

    def test_corrupt_badge_png_fails_dry_run_and_upload(self):
        image_type = "BRAWLER_PRESTIGE_BADGE"
        name = "brawler/prestige/16000000/0.png"
        self.write_manifest([{**self.item(image_type, 16000000, name), "badgeTier": 0}])
        with open(os.path.join(self.folder, name), "wb") as handle:
            handle.write(self.BADGE_PNG[:-4])
        for extra in (["--dry-run"], []):
            code, report, _ = self.run_tool("--type", image_type, *extra)
            self.assertEqual((code, report["uploaded"], len(report["failed"]), self.server.puts), (1, [], 1, []))

    def test_racing_registration_is_reported_as_skipped(self):
        image_type = "BRAWLER_PRESTIGE_BADGE"
        self.server.images_response_body = []
        self.server.prestige_badges.add((16000000, 1))
        self.write_manifest([{**self.item(image_type, 16000000, "brawler/prestige/16000000/1.png"), "badgeTier": 1}])
        code, report, _ = self.run_tool("--type", image_type)
        self.assertEqual(code, 0)
        self.assertEqual(report["summary"][image_type], {"uploaded": 0, "bytes": 0, "skippedRegistered": 1, "failed": 0})
        self.assertEqual(report["skippedRegistered"], [{"type": image_type, "brawlStarsId": 16000000, "badgeTier": 1}])

    def test_type_is_required(self):
        self.write_manifest(self.icons(28000001))
        code, report, _ = self.run_tool()
        self.assertEqual(code, 2)
        self.assertIsNone(report)
        self.assertEqual(self.server.puts, [])

    def test_only_named_types_are_uploaded_and_the_rest_are_counted(self):
        self.write_manifest(
            self.icons(28000001, 28000002)
            + [
                self.item("BRAWLER_PORTRAIT", 16000111, "brawler/portrait/16000111.webp"),
                self.item(None, 15001048, "event/map/15001048.png"),
                {"kind": "event", "brawlStarsId": 15000026, "names": {"KOREAN": "핀홀 필드"}},
            ]
        )
        code, report, _ = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual(code, 0)
        self.assertEqual([put["path"] for put in self.server.puts], ["/images/PLAYER_ICON/28000001", "/images/PLAYER_ICON/28000002"])
        self.assertEqual(report["skippedOtherTypes"], {"BRAWLER_PORTRAIT": 1, "(없음)": 1})
        self.assertEqual(report["types"], ["PLAYER_ICON"])
        self.assertEqual(
            report["uploaded"][0],
            {"type": "PLAYER_ICON", "brawlStarsId": 28000001, "storedName": "player/icon/28000001.png", "bytes": len(self.PNG) + 8},
        )
        self.assertEqual((report["failed"], report["skippedRegistered"], report["dryRun"]), ([], [], False))

    def test_several_types_can_be_named(self):
        self.write_manifest(self.icons(28000001) + [self.item("CLUB_BADGE", 8000001, "club/badge/8000001.png")])
        code, report, _ = self.run_tool("--type", "PLAYER_ICON", "--type", "CLUB_BADGE")
        self.assertEqual(code, 0)
        self.assertEqual(sorted(put["path"] for put in self.server.puts), ["/images/CLUB_BADGE/8000001", "/images/PLAYER_ICON/28000001"])
        self.assertEqual(report["skippedOtherTypes"], {})

    def test_registered_ids_are_skipped(self):
        self.server.registered["PLAYER_ICON"] = [28000001]
        self.write_manifest(self.icons(28000001, 28000002))
        code, report, _ = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual(code, 0)
        self.assertEqual([put["path"] for put in self.server.puts], ["/images/PLAYER_ICON/28000002"])
        self.assertEqual(report["skippedRegistered"], [{"type": "PLAYER_ICON", "brawlStarsId": 28000001}])

    def test_overwrite_uploads_registered_ids_again(self):
        self.server.registered["PLAYER_ICON"] = [28000001]
        self.write_manifest(self.icons(28000001, 28000002))
        code, report, _ = self.run_tool("--type", "PLAYER_ICON", "--overwrite")
        self.assertEqual(code, 0)
        self.assertEqual(len(self.server.puts), 2)
        self.assertEqual(report["skippedRegistered"], [])

    def test_put_carries_the_file_as_multipart(self):
        self.write_manifest(self.icons(28000001))
        self.run_tool("--type", "PLAYER_ICON")
        put = self.server.puts[0]
        self.assertTrue(put["contentType"].startswith("multipart/form-data; boundary="))
        boundary = put["contentType"].split("boundary=", 1)[1].encode()
        self.assertIn(b"--" + boundary + b"\r\n", put["body"])
        self.assertIn(b'Content-Disposition: form-data; name="file"; filename="28000001.png"\r\n', put["body"])
        self.assertIn(b"Content-Type: image/png\r\n\r\n" + self.PNG + b"28000001\r\n--" + boundary + b"--", put["body"])

    def test_content_type_follows_the_extension(self):
        self.write_manifest([self.item("PLAYER_ICON", 28000001, "player/icon/28000001.webp")])
        self.run_tool("--type", "PLAYER_ICON")
        self.assertIn(b'filename="28000001.webp"\r\nContent-Type: image/webp\r\n', self.server.puts[0]["body"])

    def test_one_failure_does_not_stop_the_rest(self):
        self.server.failing = {28000002}
        self.write_manifest(self.icons(28000001, 28000002, 28000003))
        code, report, _ = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual(code, 1)
        self.assertEqual(len(self.server.puts), 3)
        self.assertEqual([entry["brawlStarsId"] for entry in report["uploaded"]], [28000001, 28000003])
        self.assertEqual(len(report["failed"]), 1)
        self.assertEqual((report["failed"][0]["type"], report["failed"][0]["brawlStarsId"]), ("PLAYER_ICON", 28000002))
        self.assertIn("500", report["failed"][0]["reason"])

    def test_missing_file_fails_only_that_item(self):
        self.write_manifest(self.icons(28000001) + [self.item("PLAYER_ICON", 28000002, "player/icon/28000002.png", write=False)])
        code, report, _ = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual(code, 1)
        self.assertEqual([put["path"] for put in self.server.puts], ["/images/PLAYER_ICON/28000001"])
        self.assertEqual(report["failed"][0]["brawlStarsId"], 28000002)

    def test_stored_name_outside_the_folder_is_refused(self):
        outside = os.path.join(self.parent.name, "secret.png")
        with open(outside, "wb") as handle:
            handle.write(self.PNG)
        self.write_manifest([self.item("PLAYER_ICON", 28000001, "../secret.png", write=False)])
        code, report, _ = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual(code, 1)
        self.assertEqual(self.server.puts, [])
        self.assertEqual(report["failed"][0]["brawlStarsId"], 28000001)

    def test_dry_run_reads_but_does_not_upload(self):
        self.server.registered["PLAYER_ICON"] = [28000001]
        self.write_manifest(self.icons(28000001, 28000002))
        code, report, _ = self.run_tool("--type", "PLAYER_ICON", "--dry-run")
        self.assertEqual(code, 0)
        self.assertEqual(self.server.puts, [])
        self.assertEqual(self.server.gets, ["/images?type=PLAYER_ICON"])
        self.assertTrue(report["dryRun"])
        self.assertEqual([entry["brawlStarsId"] for entry in report["uploaded"]], [28000002])
        self.assertEqual(report["skippedRegistered"], [{"type": "PLAYER_ICON", "brawlStarsId": 28000001}])

    def test_report_carries_counts_and_bytes_per_type(self):
        self.server.registered["PLAYER_ICON"] = [28000001]
        self.write_manifest(
            self.icons(28000001, 28000002, 28000003)
            + [self.item("PLAYER_ICON", 28000004, "player/icon/28000004.png", write=False)]
            + [self.item("BRAWLER_PORTRAIT", 16000111, "brawler/portrait/16000111.webp")]
        )
        code, report, _ = self.run_tool("--type", "PLAYER_ICON", "--type", "CLUB_BADGE", "--dry-run")
        self.assertEqual(code, 1)
        self.assertEqual(
            report["summary"],
            {
                "PLAYER_ICON": {"uploaded": 2, "bytes": 2 * (len(self.PNG) + 8), "skippedRegistered": 1, "failed": 1},
                "CLUB_BADGE": {"uploaded": 0, "bytes": 0, "skippedRegistered": 0, "failed": 0},
            },
        )

    def test_admin_answer_of_another_shape_ends_with_two(self):
        self.write_manifest(self.icons(28000001))
        for body in ({"message": "오류"}, [{"imageUrl": "http://cdn.test/1"}], ["28000001"]):
            self.server.images_response_body = body
            code, report, err = self.run_tool("--type", "PLAYER_ICON")
            self.assertEqual((code, report), (2, None), body)
            self.assertIn("관리자", err)
        self.assertEqual(self.server.puts, [])

    def test_admin_answer_cut_short_ends_with_two(self):
        self.write_manifest(self.icons(28000001))
        self.server.cut_short = True
        code, report, err = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual((code, report), (2, None))
        self.assertIn("관리자", err)
        self.assertEqual(self.server.puts, [])

    def test_id_that_is_not_an_integer_fails_only_that_item(self):
        broken = [self.item("PLAYER_ICON", value, "player/icon/28000009.png") for value in ({"id": 1}, [28000009], "28000009", True)]
        self.write_manifest(broken + self.icons(28000002))
        code, report, _ = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual(code, 1)
        self.assertEqual([put["path"] for put in self.server.puts], ["/images/PLAYER_ICON/28000002"])
        self.assertEqual(len(report["failed"]), 4)
        self.assertTrue(all("정수" in entry["reason"] for entry in report["failed"]))

    def test_target_admin_is_announced_on_stderr(self):
        self.write_manifest(self.icons(28000001))
        _, _, err = self.run_tool("--type", "PLAYER_ICON", "--dry-run")
        self.assertIn(self.admin, err)

    def test_missing_manifest_ends_with_two_and_a_reason(self):
        code, report, err = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual(code, 2)
        self.assertIsNone(report)
        self.assertIn("manifest.json", err)
        self.assertNotIn("Traceback", err)

    def test_broken_manifest_ends_with_two(self):
        with open(os.path.join(self.folder, "manifest.json"), "w", encoding="utf-8") as handle:
            handle.write("{not json")
        code, report, err = self.run_tool("--type", "PLAYER_ICON")
        self.assertEqual((code, report), (2, None))
        self.assertNotIn("Traceback", err)

    def test_unreachable_admin_ends_with_two(self):
        self.write_manifest(self.icons(28000001))
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            closed_port = probe.getsockname()[1]
        code, report, err = self.run_tool("--type", "PLAYER_ICON", admin=f"http://127.0.0.1:{closed_port}")
        self.assertEqual((code, report), (2, None))
        self.assertIn("관리자", err)
        self.assertNotIn("Traceback", err)


if __name__ == "__main__":
    unittest.main()
