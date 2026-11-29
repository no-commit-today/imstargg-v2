import contextlib
import copy
import hashlib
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

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bin", "brawler-info-store")

GUS, RUFFS, CAT = 16000061, 16000044, 16000099

# 수집 스킬의 scripts/report.py 가 report.json 에 쓰는 꼴
RENAMED = [
    {"target": 23000514, "registered": "SOUL SWITCHER", "game": "KNOCKBACK SPIRIT"},
    {"target": 23000511, "registered": "HEALTHY SPIRIT", "game": "SPIRIT HEALING"},
]
RENAMED_LINE = "이름이 다른 아이템: 2개 (올리기 전에 등록된 이름을 확인한다)"
UNREAD_REPORT_LINE = "수집 보고서(report.json)를 읽지 못해 이름이 다른 아이템을 확인하지 못했다"


def load_tool():
    loader = importlib.machinery.SourceFileLoader("brawler_info_store", SCRIPT)
    spec = importlib.util.spec_from_loader("brawler_info_store", loader)
    module = importlib.util.module_from_spec(spec)
    loader.exec_module(module)
    return module


def sentence(ko, en, values=None):
    return {"segments": {"ko": ko, "en": en}, "values": values or {}}


def text(value):
    return {"text": value}


def placeholder(name):
    return {"placeholder": name, "emphasis": True}


def item_sentence(name, value):
    return sentence(
        [text(f"{name} "), placeholder("VALUE1"), text("개")],
        [text(f"{name} "), placeholder("VALUE1"), text(" pieces")],
        {"VALUE1": value},
    )


def document(brawl_stars_id, game_version="70.648"):
    return {
        "brawlStarsId": brawl_stars_id,
        "documentVersion": 1,
        "gameVersion": game_version,
        "level": 11,
        "description": sentence([text("설명")], [text("Description")]),
        "health": 6000,
        "movementSpeed": {"ko": "보통", "en": "NORMAL"},
        "attack": {
            "name": {"ko": "트윈 레이저", "en": "DOUBLE-BARREL LASER"},
            "description": sentence([text("튕깁니다")], [text("Bounces")]),
            "figures": [{"name": {"ko": "피해량", "en": "Damage"}, "value": None}],
        },
        "super": {
            "name": {"ko": "보급품 투하", "en": "SUPPLY DROP"},
            "description": sentence([text("투하합니다")], [text("Drops")]),
            "figures": [{"name": {"ko": "사정거리", "en": "Range"}, "value": None}],
        },
        "gadgets": [
            {"brawlStarsId": 23000347, "description": item_sentence("모래 자루", 3), "cooldown": 16},
            {"brawlStarsId": 23000402, "description": item_sentence("폭격", 0.5), "cooldown": 15},
        ],
        "starPowers": [
            {"brawlStarsId": 23000345, "description": item_sentence("폭탄", 72)},
            {"brawlStarsId": 23000346, "description": item_sentence("체력", None)},
        ],
        "hyperCharge": {
            "brawlStarsId": 23000860,
            "description": item_sentence("피해", 25),
            "duration": None,
            "speedPercent": 20,
            "damagePercent": 5,
            "shieldPercent": 5,
        },
    }


def reversed_keys(value):
    if isinstance(value, dict):
        return {key: reversed_keys(value[key]) for key in reversed(list(value))}
    if isinstance(value, list):
        return [reversed_keys(element) for element in value]
    return value


class FakeAdmin(http.server.BaseHTTPRequestHandler):
    """관리자 API 의 세 주소를 흉내 낸다. 저장된 문서는 키 순서를 뒤집고 공백 없이 내려 준다."""

    def log_message(self, *_):
        pass

    def answer(self, status, body=b""):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def brawl_stars_id(self):
        parts = self.path.split("/")
        if len(parts) == 4 and parts[1] == "brawlers" and parts[3] == "info" and parts[2].isdigit():
            return int(parts[2])
        return None

    def do_GET(self):
        self.server.gets.append(self.path)
        if self.path == "/brawler-infos":
            rows = [
                {"brawlStarsId": key, "documentVersion": value["documentVersion"], "gameVersion": value["gameVersion"]}
                for key, value in sorted(self.server.stored.items())
            ]
            self.answer(200, json.dumps(rows).encode())
            return
        brawl_stars_id = self.brawl_stars_id()
        if brawl_stars_id is None or brawl_stars_id not in self.server.stored or brawl_stars_id in self.server.unreadable:
            self.answer(404)
            return
        stored = reversed_keys(self.server.stored[brawl_stars_id])
        self.answer(200, json.dumps(stored, ensure_ascii=False, separators=(",", ":")).encode())

    def do_PUT(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", "0")))
        self.server.puts.append({"path": self.path, "contentType": self.headers.get("Content-Type", ""), "body": body})
        brawl_stars_id = self.brawl_stars_id()
        if brawl_stars_id in self.server.failing:
            self.answer(500)
            return
        if brawl_stars_id is None or brawl_stars_id in self.server.unregistered:
            self.answer(404)
            return
        self.server.stored[brawl_stars_id] = json.loads(body)
        self.answer(200)


class BrawlerInfoStoreTest(unittest.TestCase):
    def setUp(self):
        self.tool = load_tool()
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeAdmin)
        self.server.stored, self.server.gets, self.server.puts = {}, [], []
        self.server.failing, self.server.unregistered, self.server.unreadable = set(), set(), set()
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.admin = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.parent = tempfile.TemporaryDirectory()
        self.folder = os.path.join(self.parent.name, "2026-11-29-70.648")
        os.makedirs(self.folder)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.parent.cleanup()

    def write_folder(self, *documents, game_version="70.648"):
        os.makedirs(os.path.join(self.folder, "documents"), exist_ok=True)
        entries = []
        for value in documents:
            brawl_stars_id = value["brawlStarsId"]
            name = f"documents/{brawl_stars_id}.json"
            data = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()
            with open(os.path.join(self.folder, name), "wb") as handle:
                handle.write(data)
            entries.append({"brawlStarsId": brawl_stars_id, "file": name, "sha256": hashlib.sha256(data).hexdigest()})
        self.write_manifest({"gameVersion": game_version, "commit": "4" * 40, "documents": entries})

    def write_manifest(self, manifest):
        with open(os.path.join(self.folder, "manifest.json"), "w", encoding="utf-8") as handle:
            json.dump(manifest, handle)

    def write_report(self, data: bytes):
        with open(os.path.join(self.folder, "report.json"), "wb") as handle:
            handle.write(data)

    def run_tool(self, *extra, admin=None):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = self.tool.main([self.folder, "--admin", admin or self.admin, *extra])
        report = json.loads(out.getvalue()) if out.getvalue().strip() else None
        return code, report, err.getvalue()

    def store(self, *documents):
        for value in documents:
            self.server.stored[value["brawlStarsId"]] = copy.deepcopy(value)

    def changes_of(self, stored, collected):
        self.store(stored)
        self.write_folder(collected)
        code, report, _ = self.run_tool("--dry-run")
        self.assertEqual(code, 0)
        self.assertEqual([entry["brawlStarsId"] for entry in report["changed"]], [collected["brawlStarsId"]])
        return report["changed"][0]["changes"]

    def test_a_brawler_with_no_stored_document_goes_up_as_new(self):
        """저장된 문서가 없는 브롤러는 new 로 올라간다"""
        self.write_folder(document(GUS))
        code, report, err = self.run_tool()
        self.assertEqual(code, 0)
        self.assertEqual(report["new"], [GUS])
        self.assertEqual(report["summary"], {"new": 1, "changed": 0, "versionOnly": 0, "same": 0, "failed": 0})
        self.assertEqual((report["admin"], report["dryRun"], report["gameVersion"]), (self.admin, False, "70.648"))
        self.assertEqual(len(self.server.puts), 1)
        put = self.server.puts[0]
        self.assertEqual(put["path"], f"/brawlers/{GUS}/info")
        self.assertTrue(put["contentType"].startswith("application/json"))
        with open(os.path.join(self.folder, "documents", f"{GUS}.json"), "rb") as handle:
            self.assertEqual(put["body"], handle.read())
        self.assertIn(self.admin, err)

    def test_the_same_document_is_skipped_without_a_put(self):
        """같은 문서는 건너뛰고 PUT 을 보내지 않는다"""
        self.store(document(GUS), document(RUFFS))
        self.write_folder(document(GUS), document(RUFFS))
        code, report, _ = self.run_tool()
        self.assertEqual(code, 0)
        self.assertEqual(self.server.puts, [])
        self.assertEqual(report["same"], [GUS, RUFFS])
        self.assertEqual(report["summary"], {"new": 0, "changed": 0, "versionOnly": 0, "same": 2, "failed": 0})
        self.assertEqual((report["new"], report["changed"], report["versionOnly"]), ([], [], []))

    def test_a_document_that_differs_only_in_game_version_counts_as_version_only_and_goes_up(self):
        """gameVersion 만 다르면 versionOnly 로 세고 올린다"""
        self.store(document(GUS, game_version="69.230"))
        self.write_folder(document(GUS))
        code, report, _ = self.run_tool()
        self.assertEqual(code, 0)
        self.assertEqual(report["versionOnly"], [GUS])
        self.assertEqual(report["changed"], [])
        self.assertEqual(report["summary"]["versionOnly"], 1)
        self.assertEqual(report["summary"]["changed"], 0)
        self.assertEqual([put["path"] for put in self.server.puts], [f"/brawlers/{GUS}/info"])
        self.assertEqual(self.server.stored[GUS]["gameVersion"], "70.648")

    def test_a_changed_number_shows_before_and_after(self):
        """수가 바뀌면 전과 후가 나온다"""
        collected = document(RUFFS)
        collected["health"] = 6600
        collected["gadgets"][0]["cooldown"] = 17
        collected["gadgets"][1]["description"]["values"]["VALUE1"] = 1.5
        self.assertEqual(
            self.changes_of(document(RUFFS), collected),
            [
                {"type": "value", "path": "health", "before": 6000, "after": 6600},
                {"type": "value", "path": "gadgets[23000347].cooldown", "before": 16, "after": 17},
                {"type": "value", "path": "gadgets[23000402].description.values.VALUE1", "before": 0.5, "after": 1.5},
            ],
        )

    def test_null_to_a_number_is_filled_and_a_number_to_null_is_emptied(self):
        """null 이 수가 되면 filled, 수가 null 이 되면 emptied 다"""
        collected = document(RUFFS)
        collected["starPowers"][0]["description"]["values"]["VALUE1"] = None
        collected["starPowers"][1]["description"]["values"]["VALUE1"] = 40
        self.assertEqual(
            self.changes_of(document(RUFFS), collected),
            [
                {"type": "emptied", "path": "starPowers[23000345].description.values.VALUE1", "before": 72},
                {"type": "filled", "path": "starPowers[23000346].description.values.VALUE1", "after": 40},
            ],
        )

    def test_a_changed_sentence_shows_the_before_and_after_text_of_that_language(self):
        """문장의 글이 바뀌면 그 언어의 전·후 글이 나온다"""
        collected = document(RUFFS)
        collected["gadgets"][0]["description"]["segments"]["ko"][0] = text("모래 주머니 ")
        self.assertEqual(
            self.changes_of(document(RUFFS), collected),
            [
                {
                    "type": "sentence",
                    "path": "gadgets[23000347].description",
                    "language": "ko",
                    "before": "모래 자루 {VALUE1}개",
                    "after": "모래 주머니 {VALUE1}개",
                }
            ],
        )

    def test_a_change_in_item_order_alone_is_no_change(self):
        """아이템의 순서만 바뀌면 달라진 것이 없다"""
        self.store(document(RUFFS))
        collected = document(RUFFS)
        collected["gadgets"].reverse()
        collected["starPowers"].reverse()
        self.write_folder(collected)
        code, report, _ = self.run_tool()
        self.assertEqual(code, 0)
        self.assertEqual(report["same"], [RUFFS])
        self.assertEqual(report["changed"], [])
        self.assertEqual(self.server.puts, [])

    def test_an_added_or_removed_item_is_added_or_removed(self):
        """아이템이 더해지거나 없어지면 added·removed 다"""
        collected = document(RUFFS)
        collected["gadgets"].append({"brawlStarsId": 23000999, "description": item_sentence("새것", 1), "cooldown": 10})
        del collected["starPowers"][1]
        self.assertEqual(
            self.changes_of(document(RUFFS), collected),
            [{"type": "added", "path": "gadgets[23000999]"}, {"type": "removed", "path": "starPowers[23000346]"}],
        )

    def test_any_difference_from_the_stored_document_shows_up_in_changes(self):
        """저장된 문서와 다른 곳이 있으면 changes 가 비지 않는다"""
        edits = {
            "강조만 바뀐 토막": lambda value: value["gadgets"][0]["description"]["segments"]["en"][1].pop("emphasis"),
            "한 언어의 문장이 빠짐": lambda value: value["description"]["segments"].pop("en"),
            "빈칸 값의 키가 생김": lambda value: value["description"]["values"].update({"VALUE9": 1}),
            "하이퍼차지가 없어짐": lambda value: value.update({"hyperCharge": None}),
            "버피가 생김": lambda value: value["gadgets"][0].update({"buffy": {"cooldown": 26}}),
            "수치 줄의 값이 낱말이 됨": lambda value: value["super"]["figures"][0].update({"value": {"ko": "초장거리", "en": "VERY LONG"}}),
            "수치 줄이 더해짐": lambda value: value["attack"]["figures"].append({"name": {"ko": "재장전", "en": "Reload"}, "value": 1}),
            "이동 속도를 모르게 됨": lambda value: value.update({"movementSpeed": None}),
            "모르는 키가 생김": lambda value: value.update({"newKey": [1]}),
            "수가 참거짓이 됨": lambda value: value["gadgets"][0]["description"]["values"].update({"VALUE1": True}),
            "문서 판이 바뀜": lambda value: value.update({"documentVersion": 2}),
        }
        for name, edit in edits.items():
            with self.subTest(name):
                self.server.stored.clear()
                collected = document(RUFFS)
                edit(collected)
                changes = self.changes_of(document(RUFFS), collected)
                self.assertNotEqual(changes, [])

    def test_dry_run_reads_but_does_not_put(self):
        """--dry-run 은 조회만 하고 PUT 을 보내지 않는다"""
        changed = document(RUFFS)
        changed["health"] = 6600
        self.store(document(GUS), document(RUFFS))
        self.write_folder(document(GUS), changed, document(CAT))
        code, report, err = self.run_tool("--dry-run")
        self.assertEqual(code, 0)
        self.assertEqual(self.server.puts, [])
        self.assertEqual(sorted(self.server.gets), sorted(["/brawler-infos", f"/brawlers/{GUS}/info", f"/brawlers/{RUFFS}/info"]))
        self.assertTrue(report["dryRun"])
        self.assertEqual((report["new"], report["same"]), ([CAT], [GUS]))
        self.assertEqual(report["changed"], [{"brawlStarsId": RUFFS, "changes": [{"type": "value", "path": "health", "before": 6000, "after": 6600}]}])
        self.assertIn(self.admin, err)

    def test_a_put_answered_with_500_does_not_stop_the_rest_and_ends_with_1(self):
        """한 브롤러의 PUT 이 500 이어도 나머지를 올리고 1 로 끝난다"""
        self.server.failing = {RUFFS}
        self.write_folder(document(RUFFS), document(GUS), document(CAT))
        code, report, err = self.run_tool()
        self.assertEqual(code, 1)
        self.assertEqual(len(self.server.puts), 3)
        self.assertEqual(report["new"], [GUS, CAT])
        self.assertEqual(len(report["failed"]), 1)
        self.assertEqual(report["failed"][0]["brawlStarsId"], RUFFS)
        self.assertIn("500", report["failed"][0]["reason"])
        self.assertEqual(report["summary"], {"new": 2, "changed": 0, "versionOnly": 0, "same": 0, "failed": 1})
        self.assertNotIn("Traceback", err)

    def test_a_brawler_refused_with_404_is_failed_with_a_reason(self):
        """관리자가 404 로 거절한 브롤러는 failed 에 이유가 남는다"""
        self.server.unregistered = {CAT}
        self.write_folder(document(GUS), document(CAT))
        code, report, _ = self.run_tool()
        self.assertEqual(code, 1)
        self.assertEqual(report["new"], [GUS])
        self.assertEqual(report["failed"][0]["brawlStarsId"], CAT)
        self.assertIn("404", report["failed"][0]["reason"])
        self.assertIn("등록되지 않은", report["failed"][0]["reason"])

    def test_a_listed_brawler_whose_stored_document_cannot_be_read_is_failed(self):
        """목록에 있는데 저장된 문서를 읽지 못한 브롤러는 failed 다"""
        self.store(document(GUS), document(RUFFS))
        self.server.unreadable = {GUS}
        self.write_folder(document(GUS), document(RUFFS))
        code, report, _ = self.run_tool()
        self.assertEqual(code, 1)
        self.assertEqual(report["same"], [RUFFS])
        self.assertEqual(report["failed"][0]["brawlStarsId"], GUS)
        self.assertIn("404", report["failed"][0]["reason"])
        self.assertEqual(self.server.puts, [])

    def test_a_missing_manifest_ends_with_2(self):
        """manifest.json 이 없으면 2 로 끝난다"""
        code, report, err = self.run_tool()
        self.assertEqual((code, report), (2, None))
        self.assertIn("manifest.json", err)
        self.assertNotIn("Traceback", err)
        self.assertEqual(self.server.gets, [])

    def test_a_document_whose_hash_differs_from_the_manifest_is_failed(self):
        """문서 파일의 해시가 manifest 와 다르면 그 브롤러는 failed 다"""
        self.write_folder(document(GUS), document(RUFFS))
        with open(os.path.join(self.folder, "documents", f"{RUFFS}.json"), "a", encoding="utf-8") as handle:
            handle.write(" ")
        code, report, _ = self.run_tool()
        self.assertEqual(code, 1)
        self.assertEqual(report["new"], [GUS])
        self.assertEqual([put["path"] for put in self.server.puts], [f"/brawlers/{GUS}/info"])
        self.assertEqual(report["failed"][0]["brawlStarsId"], RUFFS)
        self.assertIn("해시", report["failed"][0]["reason"])

    def test_an_unreachable_admin_ends_with_2_and_names_the_address(self):
        """관리자에 연결할 수 없으면 2 로 끝나고 주소를 적는다"""
        self.write_folder(document(GUS))
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            closed_port = probe.getsockname()[1]
        closed = f"http://127.0.0.1:{closed_port}"
        code, report, err = self.run_tool(admin=closed + "/")
        self.assertEqual((code, report), (2, None))
        self.assertIn("관리자에 연결할 수 없다", err)
        self.assertIn(closed, err)
        self.assertNotIn(closed + "/", err)
        self.assertNotIn("Traceback", err)

    def test_renamed_items_of_the_collection_report_go_on_top_of_the_result_and_on_stderr(self):
        """수집 보고서의 이름이 다른 아이템은 결과 맨 위와 표준 오류에 나오고, 올리기는 그대로 한다"""
        self.write_folder(document(GUS))
        self.write_report(json.dumps({"gameVersion": "70.648", "renamedItems": RENAMED}).encode())
        code, report, err = self.run_tool()
        self.assertEqual(code, 0)
        self.assertEqual(list(report)[0], "renamedItems")
        self.assertEqual(report["renamedItems"], RENAMED)
        self.assertEqual(report["new"], [GUS])
        self.assertEqual(report["summary"], {"new": 1, "changed": 0, "versionOnly": 0, "same": 0, "failed": 0})
        self.assertEqual([put["path"] for put in self.server.puts], [f"/brawlers/{GUS}/info"])
        self.assertIn(RENAMED_LINE, err)
        self.assertNotIn(UNREAD_REPORT_LINE, err)

    def test_renamed_items_show_in_a_dry_run_too(self):
        """--dry-run 에서도 이름이 다른 아이템이 결과와 표준 오류에 나온다"""
        self.write_folder(document(GUS))
        self.write_report(json.dumps({"renamedItems": RENAMED}).encode())
        code, report, err = self.run_tool("--dry-run")
        self.assertEqual(code, 0)
        self.assertTrue(report["dryRun"])
        self.assertEqual(report["renamedItems"], RENAMED)
        self.assertEqual(self.server.puts, [])
        self.assertIn(RENAMED_LINE, err)

    def test_an_empty_renamed_items_list_is_an_empty_list_without_a_notice(self):
        """이름이 다른 아이템이 없으면 빈 목록이고 표준 오류에 알리지 않는다"""
        self.write_folder(document(GUS))
        self.write_report(json.dumps({"renamedItems": []}).encode())
        code, report, err = self.run_tool()
        self.assertEqual(code, 0)
        self.assertEqual(report["renamedItems"], [])
        self.assertNotIn("이름이 다른 아이템", err)

    def test_without_a_readable_collection_report_renamed_items_is_empty_and_stderr_says_so(self):
        """report.json 이 없거나 깨졌으면 renamedItems 는 빈 목록이고, 표준 오류에 그렇다고 적고, 올리기는 그대로 한다"""
        reports = {
            "없음": None,
            "JSON 이 아님": b"{renamedItems",
            "UTF-8 이 아님": b"\xff\xfe",
            "객체가 아님": json.dumps(RENAMED).encode(),
            "renamedItems 가 없음": json.dumps({"gameVersion": "70.648"}).encode(),
            "renamedItems 가 목록이 아님": json.dumps({"renamedItems": {"23000514": RENAMED[0]}}).encode(),
        }
        for name, data in reports.items():
            with self.subTest(name):
                self.server.stored.clear()
                self.server.puts.clear()
                self.write_folder(document(GUS))
                path = os.path.join(self.folder, "report.json")
                if data is None:
                    if os.path.exists(path):
                        os.remove(path)
                else:
                    self.write_report(data)
                code, report, err = self.run_tool()
                self.assertEqual(code, 0)
                self.assertEqual(report["renamedItems"], [])
                self.assertEqual(report["new"], [GUS])
                self.assertEqual([put["path"] for put in self.server.puts], [f"/brawlers/{GUS}/info"])
                self.assertIn(UNREAD_REPORT_LINE, err)
                self.assertNotIn("Traceback", err)

    def test_a_document_without_brawl_stars_id_or_with_another_is_failed(self):
        """문서의 겉에 brawlStarsId 가 없거나 manifest 와 다르면 failed 다"""
        self.write_folder(document(GUS), document(RUFFS), document(CAT))
        for brawl_stars_id, edit in ((RUFFS, lambda value: value.pop("brawlStarsId")), (CAT, lambda value: value.update({"brawlStarsId": GUS}))):
            value = document(brawl_stars_id)
            edit(value)
            path = os.path.join(self.folder, "documents", f"{brawl_stars_id}.json")
            data = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()
            with open(path, "wb") as handle:
                handle.write(data)
            with open(os.path.join(self.folder, "manifest.json"), encoding="utf-8") as handle:
                manifest = json.load(handle)
            for entry in manifest["documents"]:
                if entry["brawlStarsId"] == brawl_stars_id:
                    entry["sha256"] = hashlib.sha256(data).hexdigest()
            self.write_manifest(manifest)
        code, report, _ = self.run_tool()
        self.assertEqual(code, 1)
        self.assertEqual(report["new"], [GUS])
        self.assertEqual([put["path"] for put in self.server.puts], [f"/brawlers/{GUS}/info"])
        self.assertEqual([entry["brawlStarsId"] for entry in report["failed"]], [RUFFS, CAT])
        self.assertTrue(all("brawlStarsId" in entry["reason"] for entry in report["failed"]))


if __name__ == "__main__":
    unittest.main()
