import json
import tempfile
import unittest
from pathlib import Path

import evidence

REFERENCES = Path(__file__).resolve().parent.parent / "references"


def screen(id):
    return {"id": id, "date": "2026-11-28", "gameVersion": "70.648", "target": 16000061, "buffy": False,
            "part": "health", "value": 6600, "note": "시험용 기록"}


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
        self.assertEqual(len(screens), 22)


if __name__ == "__main__":
    unittest.main()
