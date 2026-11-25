import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from approvals import load_approvals
from rules import GRADES, REFERENCES, TIERS, UNITS, blocks, load_rules
from scene import FRAMES

RULES_PATH = REFERENCES / "rules.json"
TEXT_FIELDS = ("label", "candidate", "alternativeDescription", "basis", "resolveBy")

SCENE_ALTERNATIVES = ("water_edge_lr", "fence_edge_tb", "fence_edge_isolated", "J_enclosed", "order_same_row",
                      "order_obj_tile", "teleport_de", "fence_mid_vs_bot", "no8:GemGrab", "no8:Bounty", "no8:BrawlBall")
RENDER_ALTERNATIVES = ("clip_right", "clip_bottom", "ct_clamp", "blend8")


def rule(**change):
    base = {"label": "x", "grade": "unknown", "tier": "element", "unit": "rule", "candidate": "x",
            "basis": "x", "resolveBy": "x", "names": [], "alternative": None}
    return base | change


def write_table(directory, causes, **change):
    table = {"version": 1, "about": "x", "confirmed": {"a": "x"}, "causes": causes} | change
    path = Path(directory) / "rules.json"
    path.write_text(json.dumps(table, ensure_ascii=False), encoding="utf-8")
    return path


class RulesTest(unittest.TestCase):
    def setUp(self):
        self.rules = load_rules()
        self.table = json.loads(RULES_PATH.read_text(encoding="utf-8"))
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_committed_rules_validate(self):
        self.assertGreaterEqual(len(self.rules), 70)
        self.assertEqual(self.rules, self.table["causes"])
        for cause, entry in self.rules.items():
            with self.subTest(cause=cause):
                self.assertIn(entry["grade"], GRADES)
                self.assertIn(entry["tier"], TIERS)
                self.assertIn(entry["unit"], UNITS)
                self.assertTrue(all(isinstance(name, str) and name for name in entry["names"]))
                alternative = entry["alternative"]
                if alternative is not None:
                    ((kind, target),) = alternative.items()
                    self.assertIn(kind, ("scene", "render"))
                    self.assertIn(target, self.rules)
        self.assertTrue(all(isinstance(text, str) and text for text in self.table["confirmed"].values()))

    def test_spec_changes_are_in_the_table(self):
        r, confirmed = self.rules, self.table["confirmed"]
        # 1. water_edge_tlr became water_edge_lr; the top edge is confirmed by screen 16
        self.assertNotIn("water_edge_tlr", r)
        self.assertEqual({k: r["water_edge_lr"][k] for k in ("label", "grade", "tier", "unit", "candidate", "names", "alternative")},
                         {"label": "물이 맵 좌우 변에 닿는 칸", "grade": "unknown", "tier": "element", "unit": "side",
                          "candidate": "지도 밖 = 같은 칸", "names": [], "alternative": {"scene": "water_edge_lr"}})
        self.assertEqual(confirmed["water_edge_top"], "물 위 변의 지도 밖 = 같은 칸 (화면 16)")
        # 2. 5v5 goals are confirmed by screens 19 and 20, mirrored left and right
        self.assertEqual(r["goal_5v5"]["grade"], "confirmed")
        for part in ("화면 19·20", "Goal2(파랑) 왼쪽 (260,420)", "Goal1(빨강) 오른쪽 (920,420)"):
            self.assertIn(part, r["goal_5v5"]["basis"])
        # 3. objects after tiles is inferred from screen 20 and global; the ob sea row order from screen 19
        self.assertEqual((r["order_obj_tile"]["grade"], r["order_obj_tile"]["tier"]), ("inferred", "global"))
        self.assertIn("화면 20", r["order_obj_tile"]["basis"])
        self.assertIn("화면 24", r["order_obj_tile"]["basis"])
        self.assertEqual(r["order_obj_tile"]["candidate"],
                         "발판(텔레포트·점프대·회복)은 그 칸의 행에, 나머지 목표물·표식은 모든 타일 뒤(위)에")
        self.assertIn("행 순서는 화면 24", r["teleport_cf"]["basis"])
        for cause in ("springboard", "healing"):
            self.assertIn("그리는 층은 텔레포트와 같은 꼴이라 추론", r[cause]["basis"])
        self.assertEqual(r["ob_sea"]["grade"], "inferred")
        self.assertIn("화면 19의 행 순서", r["ob_sea"]["basis"])
        # 4. enclosed J stays transparent
        self.assertEqual(r["J_enclosed"]["candidate"], "투명(가장자리 J와 같음)")
        # 5. track_end folds into payload
        self.assertNotIn("track_end", r)
        self.assertEqual(r["payload"]["candidate"],
                         "선로마다 한 팀의 색(끝의 '8'이 '1' 쪽이면 파랑), 끝 칸은 payload_track_end_cap_red / "
                         "payload_track_end_cap_blue_mortuary, '8' 칸에 payload_track_cart_{blue,red}")
        self.assertEqual(r["payload"]["names"], ["payload_track_straight_blue", "payload_track_straight_red",
                                                 "payload_track_corner_blue", "payload_track_corner_red", "payload_track_end_cap_blue_mortuary",
                                                 "payload_track_end_cap_red", "payload_track_cart_blue", "payload_track_cart_red"])
        # 6. fixed frames per name; frame 0 is marked as a choice without evidence
        for part in ("bouncer_tile_mid_1 은 화면 1의 중간 높이 자세(프레임 6)", "iceisland_fragile_mid_1 은 화면 19에서 맞은 프레임 5",
                     "snowtel_fragile_mid_1 은 화면 17에서 맞은 프레임 3", "프레임 0은 근거 없는 선택"):
            self.assertIn(part, r["multiframe"]["candidate"])
        for name, frame in FRAMES.items():
            self.assertRegex(r["multiframe"]["candidate"], rf"{name} 은 [^,]*프레임 {frame}\b")
        self.assertIn("15000947", r["multiframe"]["basis"])
        self.assertNotIn("재기 전", r["multiframe"]["candidate"] + r["multiframe"]["basis"])
        self.assertEqual((r["multiframe"]["grade"], r["multiframe"]["tier"]), ("inferred", "element"))
        self.assertIn("프레임 0은 근거 없는 선택", r["heist_safe"]["candidate"])
        # 7. the new grade for rules with no screen at all
        self.assertEqual({c for c, e in r.items() if e["grade"] == "inferred-no-screen"},
                         {"tile3d:w", "tile3d:z", "tile3d:x", "tile3d:v", "rope_rule", "healing", "blend8"})
        # 8. colour transform clamping and right clipping are element causes
        self.assertEqual((r["ct_clamp"]["tier"], r["clip_right"]["tier"]), ("element", "element"))
        self.assertEqual({c for c, e in r.items() if e["tier"] == "global"}, {"order_same_row", "order_obj_tile", "clip_bottom"})
        # 9. CTF and mode objects draw nothing
        self.assertEqual((r["ctf"]["candidate"], r["mode_obj"]["candidate"]), ("그리지 않음", "그리지 않음"))
        # 10. the 17x33 frame is minor
        self.assertEqual(r["frame_17x33"]["tier"], "minor")
        # 11. new causes
        new = {"unknown_symbol": ("unknown", "symbol", "그리지 않음"), "unknown_metadata": ("unknown", "map", "무시"),
               "fallback_regressed": ("unknown", "tileSet", None), "edge_unlisted": ("unknown", "side", None),
               "D_prefixed_other": ("inferred", "tileSet", None),
               "conn_missing_suffix": ("unknown", "tileSet", "같은 세트 mid_1")}
        for cause, (grade, unit, candidate) in new.items():
            with self.subTest(cause=cause):
                self.assertEqual((r[cause]["grade"], r[cause]["tier"], r[cause]["unit"]), (grade, "element", unit))
                if candidate is not None:
                    self.assertEqual(r[cause]["candidate"], candidate)
        # 12. no pixel-comparison classes (vclass) or text built on them
        texts = [e.get(field) or "" for e in r.values() for field in TEXT_FIELDS] + list(confirmed.values())
        for word in ("vclass", "hash_classes", "55/617px", "그림이 다른 세트", "nameinfo"):
            self.assertFalse([t for t in texts if word in t], word)
        # 13. candidates match what the plan draws; the old sentence moves to the alternative description
        self.assertEqual(r["ct_clamp"]["candidate"],
                         "프래그먼트를 255·a로 자르지 않고 매 연산 뒤 캔버스 색만 0..255로 자름(화면 19·20의 넘치는 화소 약 4,100개가 이쪽으로 맞음)")
        self.assertEqual(r["ct_clamp"]["alternativeDescription"], "풀기→c·mul+add→자르기→다시 곱하기")
        self.assertEqual(r["water_missing_suffix"]["candidate"],
                         "같은 세트의 가장 가까운 접미어(모서리 숫자를 왼쪽부터 뺌: c24→c4→c2 …, 그다음 변 부분, 그다음 mid)")
        self.assertEqual(r["water_missing_suffix"]["alternativeDescription"], "기본 같은 접미어에 세트 색 변환")
        self.assertEqual((r["Q"]["candidate"], r["Q"]["names"]), ("그리지 않음", []))
        self.assertEqual(r["Q"]["alternativeDescription"], "default_train·default_track_*")
        self.assertEqual(r["spawn_pve"]["candidate"], "'1'은 팀 고리, '2'는 그리지 않음")
        self.assertEqual(r["spawn_pve"]["names"], ["icon_hud_spawn_team"])
        self.assertEqual(r["healing"]["candidate"],
                         "healing_tile을 다음 칸 ((x+1)·20, (y+1)·20)에, 2×2(텔레포트와 같은 꼴, 근거 없는 선택)")
        self.assertEqual(r["healing"]["names"], ["healing_tile"])
        self.assertEqual(r["rope_rule"]["names"], ["rope_fence_pole", "rope_fence_horizontal", "rope_fence_vertical"])
        # beyond the 14 items: plan Task 8 also routes general terrain mid_N variants to fence_variant_bot
        self.assertIn("일반 지형은 mid_1", r["fence_variant_bot"]["candidate"])
        # beyond the 14 items: spec 2 picks the same sea colour for tinted water sets
        self.assertEqual(r["ob_tinted"]["candidate"], "#1f97df 평평한 바다(물색 무관)")
        # 14. basketball court items move here from center-anchors.json
        self.assertEqual(confirmed["basket"],
                         "농구 21×33은 모드가 테마 열을 이긴다. basketball_line_blue (0,330), basketball_hoop_blue (20,330), "
                         "icon_hud_basketball (200,330), basketball_hoop_red (400,330), basketball_line_red (420,330), 화면 5")
        # alternatives
        expected = {c: {"scene": c} for c in SCENE_ALTERNATIVES} | {c: {"render": c} for c in RENDER_ALTERNATIVES}
        self.assertEqual({c: e["alternative"] for c, e in r.items() if e["alternative"] is not None}, expected)

    def test_blocks_truth_table(self):
        blocking = {("unknown", "element"), ("inferred-no-screen", "element")} | {(g, "global") for g in GRADES}
        for grade in GRADES:
            for tier in TIERS:
                with self.subTest(grade=grade, tier=tier):
                    self.assertEqual(blocks({"grade": grade, "tier": tier}), (grade, tier) in blocking)

    def test_invalid_grade_names_the_cause(self):
        path = write_table(self.tmp.name, {"good": rule(), "bad_cause": rule(grade="모름")})
        with self.assertRaises(ValueError) as caught:
            load_rules(path)
        self.assertIn("bad_cause: grade", str(caught.exception))

    def test_malformed_rules_name_the_cause_and_field(self):
        cases = [
            (rule(tier="structural"), "x: tier"),
            (rule(unit="resolveUnit"), "x: unit"),
            (rule(names="speedup_tile"), "x: names"),
            (rule(names=["a", "a"]), "x: names"),
            (rule(alternative={"scene": "missing"}), "x: alternative"),
            (rule(alternative={"paint": "x"}), "x: alternative"),
            (rule(alternative={"scene": "x", "render": "x"}), "x: alternative"),
            (rule(alternativeDescription=""), "x: alternativeDescription"),
            (rule(candidate=""), "x: candidate"),
            (rule(confidence="low"), "x: confidence"),
            ({k: v for k, v in rule().items() if k != "basis"}, "x: basis"),
        ]
        for entry, message in cases:
            with self.subTest(message=message, entry=entry):
                with self.assertRaises(ValueError) as caught:
                    load_rules(write_table(self.tmp.name, {"x": entry}))
                self.assertIn(message, str(caught.exception))

    def test_malformed_table_is_refused(self):
        cases = [({"x": rule()}, {"version": 2}), ({"x": rule()}, {"confirmed": {"a": ""}}), ({}, {}),
                 ({"x": rule()}, {"verified": {}})]
        for causes, change in cases:
            with self.subTest(causes=causes, change=change):
                with self.assertRaises(ValueError):
                    load_rules(write_table(self.tmp.name, causes, **change))

    def test_committed_approvals_validate(self):
        path = REFERENCES / "approvals.json"
        keys, digest = load_approvals()
        self.assertIsInstance(keys, set)
        self.assertEqual(digest, hashlib.sha256(path.read_bytes()).hexdigest())
        table = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(table["version"], 1)
        self.assertEqual(len(keys), len(table["approvals"]))
        for key in keys:
            self.assertIn(key.split("|")[0], self.rules)


if __name__ == "__main__":
    unittest.main()
