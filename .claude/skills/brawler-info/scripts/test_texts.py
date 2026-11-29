import tempfile
import unittest
from pathlib import Path

import texts
from fixtures import write_tables
from texts import expressions, parse, placeholders


class ParseTest(unittest.TestCase):
    def test_a_color_tag_marks_its_text_and_placeholder_as_emphasis(self):
        self.assertEqual(parse("Healing gained from spirits is increased by <c00cc00><VALUE1>%</c>."), [
            {"text": "Healing gained from spirits is increased by "},
            {"placeholder": "VALUE1", "emphasis": True},
            {"text": "%", "emphasis": True},
            {"text": "."},
        ])

    def test_an_expression_placeholder_is_written_in_lower_case(self):
        segments = parse("dealing <c00cc00><!card.accessory.skill.damage.scaleToLevel></c> damage")
        self.assertEqual(segments[1], {"placeholder": "card.accessory.skill.damage.scaletolevel", "emphasis": True})
        self.assertEqual(segments, [
            {"text": "dealing "},
            {"placeholder": "card.accessory.skill.damage.scaletolevel", "emphasis": True},
            {"text": " damage"},
        ])
        self.assertEqual(parse("<!card.component[0].values[0]>"), [{"placeholder": "card.component[0].values[0]"}])

    def test_a_value_placeholder_keeps_its_upper_case(self):
        self.assertEqual(parse("<VALUE> and <VALUE2>"),
                         [{"placeholder": "VALUE"}, {"text": " and "}, {"placeholder": "VALUE2"}])

    def test_an_unclosed_color_tag_is_emphasis_to_the_end_of_the_text(self):
        """닫히지 않은 색 태그는 글의 끝까지 강조다"""
        self.assertEqual(parse("Gains <c00cc00><VALUE1> health"), [
            {"text": "Gains "},
            {"placeholder": "VALUE1", "emphasis": True},
            {"text": " health", "emphasis": True},
        ])

    def test_a_name_tag_is_a_placeholder_as_written(self):
        """이름 꼴 태그는 적힌 그대로의 빈칸이다"""
        self.assertEqual(parse("Hi <NAME>!"), [{"text": "Hi "}, {"placeholder": "NAME"}, {"text": "!"}])
        self.assertEqual(parse("Leon becomes invisible for <time> seconds.")[1], {"placeholder": "time"})
        self.assertEqual(parse("<c00cc00><lvl3DamageBuff></c><VALUE_1>"),
                         [{"placeholder": "lvl3DamageBuff", "emphasis": True}, {"placeholder": "VALUE_1"}])

    def test_angle_brackets_that_are_not_a_name_stay_as_text(self):
        """이름 꼴이 아닌 꺾쇠는 글로 남는다"""
        self.assertEqual(parse("a <b c> d"), [{"text": "a <b c> d"}])
        self.assertEqual(parse("<VALUE 1> < 3 <c<COLOR>>x"), [{"text": "<VALUE 1> < 3 <c<COLOR>>x"}])

    def test_a_backslash_n_in_the_text_is_a_newline(self):
        """글 속의 역슬래시 n 은 줄바꿈 문자다"""
        self.assertEqual(parse("a\\nb"), [{"text": "a\nb"}])
        self.assertEqual(parse("<c00cc00>+<VALUE1></c>\\n(max)"),
                         [{"text": "+", "emphasis": True}, {"placeholder": "VALUE1", "emphasis": True},
                          {"text": "\n(max)"}])

    def test_a_closing_tag_without_an_opening_tag_is_dropped(self):
        self.assertEqual(parse("a</c>b"), [{"text": "ab"}])

    def test_emphasis_without_a_placeholder_is_kept(self):
        self.assertEqual(parse("<cff0000>Careful</c> now"),
                         [{"text": "Careful", "emphasis": True}, {"text": " now"}])

    def test_placeholders_lists_each_placeholder_once_in_order(self):
        raw = "<VALUE2> then <c00cc00><!Card.Value1></c> then <VALUE2> and <!card.value1>"
        self.assertEqual(placeholders(raw), ["VALUE2", "card.value1"])
        self.assertEqual(placeholders("Hi <NAME>! <b c>"), ["NAME"])
        self.assertEqual(placeholders("No tags here"), [])

    def test_expressions_are_the_placeholders_written_with_an_exclamation_mark(self):
        """식 빈칸은 <! 로 시작한 빈칸이고 parse 와 같은 소문자 표기다"""
        raw = "<VALUE1> and <c00cc00><!Card.Value1></c>, <time> and <!card.skill.damage> <c<COLOR>>x"
        self.assertEqual(expressions(raw), {"card.value1", "card.skill.damage"})
        self.assertLessEqual(expressions(raw), set(placeholders(raw)))
        self.assertEqual(expressions("<VALUE1> <b c>"), set())


class TextsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data = Path(self.tmp.name) / "data"

    def test_english_prefers_texts_patch(self):
        """영어는 texts_patch 가 앞선다"""
        write_tables(self.data, {}, {
            "texts": {"TID_A": "old", "TID_B": "only in texts"},
            "texts_patch": {"TID_A": "patched"},
            "kr": {"TID_A": "한국어"},
        })
        loaded = texts.load(self.data)
        self.assertEqual(loaded.get("en", "TID_A"), "patched")
        self.assertEqual(loaded.get("en", "TID_B"), "only in texts")
        self.assertEqual(loaded.get("ko", "TID_A"), "한국어")

    def test_a_missing_tid_is_none(self):
        """없는 TID 는 None 이다"""
        write_tables(self.data, {}, {"texts": {"TID_A": "a"}, "kr": {"TID_A": ""}})
        loaded = texts.load(self.data)
        self.assertIsNone(loaded.get("en", "TID_NONE"))
        self.assertIsNone(loaded.get("ko", "TID_NONE"))
        self.assertIsNone(loaded.get("ko", "TID_A"))
        self.assertIsNone(loaded.get("en", "TID"))
        self.assertIsNone(loaded.get("en", "string"))

    def test_an_unknown_language_is_refused(self):
        write_tables(self.data, {}, {})
        with self.assertRaises(ValueError):
            texts.load(self.data).get("jp", "TID_A")


if __name__ == "__main__":
    unittest.main()
