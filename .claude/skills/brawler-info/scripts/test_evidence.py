import json
import tempfile
import unittest
from pathlib import Path

import evidence
from document import Note
from expression import Words
from figures import FigureRules

REFERENCES = Path(__file__).resolve().parent.parent / "references"
GUS, GADGET = 16000061, 23000514


def screen(id, target=GUS, part="health", buffy=False):
    return {"id": id, "date": "2026-11-28", "gameVersion": "70.648", "target": target, "buffy": buffy,
            "part": part, "value": 6600, "note": "시험용 기록"}


def class_rule(class_, position, ids):
    other = "between" if position == "baseline" else "baseline"
    return {"classes": {str(class_): {position: {"evidence": {"base": ids, "buffy": []}},
                                      other: {"evidence": {"base": [], "buffy": []}}}}}


def figure_basis(target, part, rule, class_=None, position=None):
    return Note("basis", target, part, {"of": "figure", "type": "brawler", "basis": "computed", "rule": rule,
                                        "class": class_, "position": position})


def placeholder_basis(target, part, *words):
    return Note("basis", target, part, {"of": "placeholder", "type": "gadget", "basis": "computed", "rule": None,
                                        "words": [{"table": table, "word": word, "type": type_, "evidence": True}
                                                  for table, word, type_ in words]})


class EvidenceTest(unittest.TestCase):
    def test_load_screens_maps_each_id_to_its_record(self):
        """화면 기록을 id 로 찾는다"""
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "screens.json"
            path.write_text(json.dumps([screen("a"), screen("b")]), encoding="utf-8")
            screens = evidence.load_screens(path)
            self.assertEqual(list(screens), ["a", "b"])
            self.assertEqual(screens["a"]["value"], 6600)
            path.write_text(json.dumps([screen("a"), screen("a")]), encoding="utf-8")
            with self.assertRaises(ValueError):
                evidence.load_screens(path)

    def test_a_screen_record_of_another_shape_stops_the_load(self):
        """화면 기록은 읽는 키가 모두 있고, target 은 정수, buffy 는 참·거짓, part 는 글이며, buffy 가 part 의
        buffy. 접두와 같아야 한다. 하이퍼차지의 세 퍼센트 자리만 버피 화면도 그 자리에 적는다"""
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "screens.json"
            good = [screen("a"), screen("b", GADGET, "buffy.cooldown", buffy=True),
                    screen("c", GADGET, "speedPercent", buffy=True), screen("d", GADGET, "damagePercent")]
            path.write_text(json.dumps(good), encoding="utf-8")
            self.assertEqual(list(evidence.load_screens(path)), ["a", "b", "c", "d"])
            record = screen("x")
            bad = [*({key: value for key, value in record.items() if key != dropped}
                     for dropped in ("id", "target", "part", "value", "buffy", "gameVersion")),
                   {**record, "target": "16000061"}, {**record, "target": True}, {**record, "buffy": None},
                   {**record, "buffy": "false"}, {**record, "part": ""}, {**record, "part": 1},
                   {**record, "part": "buffy.cooldown"}, {**record, "part": "cooldown", "buffy": True},
                   ["not", "a", "record"]]
            for number, wrong in enumerate(bad):
                with self.subTest(number=number, record=wrong):
                    path.write_text(json.dumps([screen("a"), wrong]), encoding="utf-8")
                    with self.assertRaises(ValueError) as caught:
                        evidence.load_screens(path)
                    self.assertIn("record 2", str(caught.exception))

    def test_ids_the_rules_point_to_that_are_not_in_the_screens_are_returned(self):
        """규칙이 가리키는 근거가 화면 기록에 없으면 그 id 를 돌려준다"""
        screens = {"a": screen("a"), "b": screen("b")}
        rules = {
            "roots": [{"word": "card", "evidence": ["a", "gone"]}],
            "conversions": [{"word": "x", "evidence": []}, {"word": "y", "evidence": ["gone", "lost"]}],
            "items": {"23000514": {"value": 1, "evidence": {"base": ["b", "far"], "buffy": ["a", "lost", "away"]}}},
        }
        self.assertEqual(evidence.check(rules, screens), ["gone", "lost", "far", "away"])
        self.assertEqual(evidence.check({"roots": [{"evidence": ["a"]}]}, screens), [])

    def test_the_evidence_of_the_committed_rule_files_is_all_in_the_screens(self):
        """커밋된 규칙 파일의 근거는 모두 screens.json 에 있다"""
        screens = evidence.load_screens(REFERENCES / "screens.json")
        for name in ("words.json", "figures.json", "meanings.json", "manual-values.json"):
            with self.subTest(name):
                with open(REFERENCES / name, encoding="utf-8") as file:
                    rules = json.load(file)
                self.assertTrue(list(evidence.evidence_ids(rules)))
                self.assertEqual(evidence.check(rules, screens), [])


    def test_a_cited_record_of_the_other_state_is_a_reason(self):
        """base 에 적힌 기록은 기본 상태, buffy 에 적힌 기록은 버피 상태여야 하고, 줄은 그 줄의 상태의 기록을 든다"""
        screens = {"base": screen("base"), "buffy": screen("buffy", buffy=True),
                   "none": {**screen("none"), "buffy": None}}
        rules = FigureRules({"health": {"evidence": {"base": ["base", "buffy", "none", "gone"], "buffy": ["buffy"]}},
                             "cooldown:skill": {"evidence": {"base": [], "buffy": ["base"]}}})
        line = {"target": GADGET, "buffy": True, "part": "buffy.cooldown", "placeholder": "VALUE1",
                "evidence": ["buffy", "base"]}
        reasons = evidence.state_mismatches(rules, [line], [{**line, "buffy": False}], screens)
        self.assertEqual(len(reasons), 5)
        self.assertEqual([[id for id in ("base", "buffy", "none") if f"근거 {id} " in reason] for reason in reasons],
                         [["buffy"], ["none"], ["base"], ["base"], ["buffy"]])
        self.assertTrue(reasons[0].startswith("figures.json: 규칙 health 의 base 근거 buffy "))
        self.assertTrue(reasons[3].startswith("meanings.json: "))
        self.assertTrue(reasons[4].startswith("manual-values.json: "))

    def test_on_a_full_run_a_rule_whose_record_targets_no_document_is_a_reason(self):
        """전체를 돌렸을 때 규칙이 든 화면의 대상이 어느 문서에도 없으면 이유가 되고, 좁혔을 때는 건너뛴다"""
        screens = {"typo": screen("typo", 16009999)}
        rules = FigureRules({"health": {"evidence": {"base": ["typo"], "buffy": []}}})
        words = Words({"roots": [{"word": "card", "row": "card", "evidence": ["typo"]}]})
        reasons = evidence.unused_evidence(words, rules, [], {GUS}, screens, full=True)
        either = "대상 id 를 잘못 적었거나, 등록됐지만 게임 데이터에 없어 문서에서 빠졌다"
        self.assertEqual(reasons, [f"words.json: 규칙 roots card 의 근거 typo 는 그 화면의 대상(16009999)이 만든 문서에 "
                                   f"없다. {either}", f"figures.json: 규칙 health 의 근거 typo 는 그 화면의 "
                                   f"대상(16009999)이 만든 문서에 없다. {either}"])
        self.assertEqual(evidence.unused_evidence(words, rules, [], {GUS}, screens, full=False), [])
        left_out = "등록됐지만 게임 데이터에 없어 문서에서 빠졌다"
        for type_ in ("missingBrawler", "missingItem"):
            with self.subTest(type_):
                notes = [Note(type_, 16009999, "", {"reason": "No row"})]
                reasons = evidence.unused_evidence(words, rules, notes, {GUS}, screens, full=True)
                self.assertEqual(reasons, [f"words.json: 규칙 roots card 의 근거 typo 는 그 화면의 대상(16009999)이 만든 "
                                           f"문서에 없다. {left_out}", f"figures.json: 규칙 health 의 근거 typo 는 그 "
                                           f"화면의 대상(16009999)이 만든 문서에 없다. {left_out}"])

    def test_a_rule_whose_record_is_of_a_place_that_did_not_use_it_is_a_reason(self):
        """규칙이 든 기록의 자리가 그 규칙(단계 규칙은 단계 번호와 자리까지)을 쓰지 않았으면 이유가 된다"""
        screens = {"speed": screen("speed", part="movementSpeed"), "damage": screen("damage", GADGET, "description.x"),
                   "value": screen("value", GADGET, "description.VALUE1"), "away": screen("away", 16000001)}
        notes = [figure_basis(GUS, "movementSpeed", "class:movementSpeed", 2, "baseline"),
                 placeholder_basis(GADGET, "description.x", (None, "card", "root"), ("cards", "accessory", "hop")),
                 placeholder_basis(GADGET, "description.VALUE1")]
        targets = {GUS, GADGET}
        words = Words({"roots": [{"word": "card", "row": "card", "evidence": ["damage", "value", "away"]}],
                       "hops": [{"table": "cards", "word": "accessory", "column": "Skill", "to": "accessories",
                                 "evidence": ["damage"]},
                                {"table": "buddies", "word": "accessory", "column": "Accessory", "to": "accessories",
                                 "evidence": ["damage"]}],
                       "conversions": [{"word": "ticksasseconds", "operation": "divide", "by": 20,
                                        "evidence": ["speed"]}]})
        for figure_rules, expected in [
                ({"class:movementSpeed": class_rule(2, "baseline", ["speed"])}, []),
                ({"class:movementSpeed": class_rule(2, "between", ["speed"])}, ["class:movementSpeed 2 between"]),
                ({"class:movementSpeed": class_rule(3, "baseline", ["speed"])}, ["class:movementSpeed 3 baseline"]),
                ({"health": {"evidence": {"base": ["speed"], "buffy": []}}}, ["health"])]:
            with self.subTest(figure_rules):
                reasons = evidence.unused_evidence(words, FigureRules(figure_rules), notes, targets, screens,
                                                   full=False)
                self.assertEqual(reasons[:3], [
                    "words.json: 규칙 roots card 의 근거 value 는 그 규칙을 쓴 자리의 화면 기록이 아니다 "
                    "(23000514 description.VALUE1)",
                    "words.json: 규칙 hops buddies.accessory 의 근거 damage 는 그 규칙을 쓴 자리의 화면 기록이 아니다 "
                    "(23000514 description.x)",
                    "words.json: 규칙 conversions ticksasseconds 의 근거 speed 는 그 규칙을 쓴 자리의 화면 기록이 아니다 "
                    "(16000061 movementSpeed)"])
                self.assertEqual([reason.split("규칙 ")[1].split(" 의 근거")[0] for reason in reasons[3:]], expected)


if __name__ == "__main__":
    unittest.main()
