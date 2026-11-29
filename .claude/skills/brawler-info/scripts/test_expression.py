import copy
import tempfile
import unittest
from pathlib import Path

import tables
from expression import Words, evaluate, load_words
from fixtures import write_tables
from tables import MissingColumn

WORDS_PATH = Path(__file__).resolve().parent.parent / "references" / "words.json"
# The word rules of these tests, made here so that adding a rule to references/words.json changes none of them.
RULES = {
    "roots": [{"word": "card", "row": "card", "evidence": ["s"]}],
    "hops": [{"table": "cards", "word": "accessory", "column": "Skill", "to": "accessories", "evidence": ["s"]},
             {"table": "accessories", "word": "skill", "column": "Skill", "to": "skills", "evidence": ["s"]}],
    "aliases": [{"table": "cards", "word": "value1", "column": "Value", "evidence": ["s"]}],
    "conversions": [{"word": "scaletolevel", "operation": "level", "evidence": ["s"]}],
}


class ExpressionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        data = Path(self.tmp.name) / "data"
        write_tables(data, {
            "cards": [{"Name": "C1", "Skill": "A1", "Value": "50"},
                      {"Name": "Lost", "Skill": "Nowhere", "Value": ""},
                      {"Name": "Blank", "Skill": "", "Value": "many"},
                      {"Name": "B1", "Skill": "A1", "Value": "70"}],
            "accessories": [{"Name": "A1", "Skill": "S1", "Cooldown": "320"}],
            "skills": [{"Name": "S1", "Damage": "260", "Values": ["1", "", "-0.5"]}],
            "area_effects_logic": [{"Name": "FireArea", "Damage": "100"},
                                   {"Name": "Twin", "Damage": "1"},
                                   {"Name": "TWIN", "Damage": "2"}],
        }, {})
        self.tables = tables.load(data)
        self.card = self.tables.table("cards").row("C1")
        self.buddy = self.tables.table("cards").row("B1")
        self.words = Words(copy.deepcopy(RULES))

    def rules_with(self, **additions):
        rules = copy.deepcopy(RULES)
        for key, entries in additions.items():
            rules.setdefault(key, []).extend(entries)
        return Words(rules)

    def test_an_expression_of_words_with_evidence_only_is_computed(self):
        """근거가 있는 낱말만으로 풀리면 computed 다"""
        outcome = evaluate("card.accessory.skill.damage.scaleToLevel", self.card, None, self.tables, self.words)
        self.assertEqual(outcome.value, 520)
        self.assertIsInstance(outcome.value, int)
        self.assertEqual(outcome.basis, "computed")
        self.assertIsNone(outcome.reason)
        self.assertEqual([(use.table, use.word, use.type) for use in outcome.words], [
            (None, "card", "root"), ("cards", "accessory", "hop"), ("accessories", "skill", "hop"),
            ("skills", "damage", "column"), (None, "scaletolevel", "conversion")])

    def test_the_committed_words_load_and_compute_with_their_evidence(self):
        """커밋된 words.json 이 읽히고 근거 있는 규칙으로 계산된다"""
        words = load_words(WORDS_PATH)
        outcome = evaluate("card.accessory.skill.damage.scaleToLevel", self.card, None, self.tables, words)
        self.assertEqual((outcome.value, outcome.basis), (520, "computed"))
        outcome = evaluate("card.value1", self.card, None, self.tables, words)
        self.assertEqual((outcome.value, outcome.basis), (50, "computed"))

    def test_an_alias_reads_its_column(self):
        """다른 이름 규칙은 그 열을 읽는다"""
        outcome = evaluate("card.value1", self.card, None, self.tables, self.words)
        self.assertEqual(outcome.value, 50)
        self.assertEqual(outcome.basis, "computed")
        self.assertEqual(outcome.words[1].type, "alias")

    def test_a_word_named_like_a_number_column_of_the_current_table_is_read_without_a_rule(self):
        """지금 표의 수 열과 이름이 같은 낱말은 규칙 없이 읽는다"""
        outcome = evaluate("card.value", self.card, None, self.tables, self.words)
        self.assertEqual(outcome.value, 50)
        self.assertEqual(outcome.basis, "computed")
        self.assertEqual(outcome.words[1].type, "column")
        self.assertEqual(outcome.words[1].evidence, [])

    def test_a_word_named_like_a_column_of_another_table_is_not_read(self):
        """다른 표의 열과 이름이 같을 뿐이면 읽지 않는다"""
        outcome = evaluate("card.damage", self.card, None, self.tables, self.words)
        self.assertIsNone(outcome.value)
        self.assertEqual(outcome.basis, "unknown")
        self.assertIn("damage", outcome.reason)

    def test_a_rule_without_evidence_gives_a_value_that_is_unknown(self):
        """근거 없는 규칙이 끼면 값은 나오되 unknown 이다"""
        words = self.rules_with(conversions=[{"word": "ticksasseconds", "operation": "divide", "by": 20,
                                              "evidence": []}])
        outcome = evaluate("card.accessory.cooldown.ticksasseconds", self.card, None, self.tables, words)
        self.assertEqual(outcome.value, 16)
        self.assertIsInstance(outcome.value, int)
        self.assertEqual(outcome.basis, "unknown")
        self.assertIn("ticksasseconds", outcome.reason)

    def test_conversions_follow_one_another(self):
        """변환은 이어서 쓸 수 있고 정수가 아닌 결과는 소수로 남는다"""
        words = self.rules_with(conversions=[{"word": "ticksasseconds", "operation": "divide", "by": 20,
                                              "evidence": ["s"]},
                                             {"word": "flip", "operation": "negate", "evidence": ["s"]},
                                             {"word": "size", "operation": "absolute", "evidence": ["s"]},
                                             {"word": "twice", "operation": "multiply", "by": 2,
                                              "evidence": ["s"]}])
        outcome = evaluate("card.accessory.skill.damage.ticksasseconds.flip", self.card, None, self.tables, words)
        self.assertEqual(outcome.value, -13)
        outcome = evaluate("card.accessory.cooldown.ticksasseconds.ticksasseconds.flip.size.twice",
                           self.card, None, self.tables, words)
        self.assertEqual(outcome.value, 1.6)
        self.assertEqual(outcome.basis, "computed")

    def test_an_index_picks_a_value_of_the_cell(self):
        """낱말의 순번은 칸의 몇째 값인지 가리킨다"""
        outcome = evaluate("card.accessory.skill.values[2]", self.card, None, self.tables, self.words)
        self.assertEqual(outcome.value, -0.5)
        outcome = evaluate("card.accessory.skill.values[1]", self.card, None, self.tables, self.words)
        self.assertIsNone(outcome.value)
        self.assertEqual(outcome.basis, "unknown")

    def test_a_word_without_a_rule_leaves_no_value_and_the_reason_names_it(self):
        """규칙이 없는 낱말은 값 없이 unknown 이고 이유에 그 낱말이 적힌다"""
        for expression, word in [("card.accessory.skill.damage.scaleStatToLevel", "scalestattolevel"),
                                 ("card.character.maxHealth", "character"),
                                 ("player.damage", "player")]:
            with self.subTest(expression):
                outcome = evaluate(expression, self.card, None, self.tables, self.words)
                self.assertIsNone(outcome.value)
                self.assertEqual(outcome.basis, "unknown")
                self.assertIn(word, outcome.reason)

    def test_a_missing_row_an_empty_cell_or_a_cell_that_is_not_a_number_leaves_no_value(self):
        """가리키는 행이 없거나 칸이 비었거나 수가 아니면 값 없이 unknown 이다"""
        cards = self.tables.table("cards")
        cases = [("card.accessory.cooldown", cards.row("Lost")),
                 ("card.value1", cards.row("Lost")),
                 ("card.accessory.cooldown", cards.row("Blank")),
                 ("card.value1", cards.row("Blank")),
                 ("card.value", cards.row("Blank")),
                 ("card.accessory", self.card)]
        for expression, card in cases:
            with self.subTest(expression=expression, card=card.name):
                outcome = evaluate(expression, card, None, self.tables, self.words)
                self.assertIsNone(outcome.value)
                self.assertEqual(outcome.basis, "unknown")
                self.assertTrue(outcome.reason)

    def test_a_column_missing_from_the_table_raises_missing_column(self):
        """열이 표에 통째로 없으면 MissingColumn 이 올라온다"""
        words = self.rules_with(aliases=[{"table": "cards", "word": "value7", "column": "Value7",
                                          "evidence": ["s"]}])
        with self.assertRaises(MissingColumn):
            evaluate("card.value7", self.card, None, self.tables, words)

    def test_the_buddy_root_starts_from_the_buddy_row_and_is_unknown_without_one(self):
        """buddy 뿌리는 버피 행에서 출발하고, 버피 행이 없으면 unknown 이다"""
        words = self.rules_with(roots=[{"word": "buddy", "row": "buddy", "evidence": ["s"]}])
        outcome = evaluate("buddy.value", self.card, self.buddy, self.tables, words)
        self.assertEqual(outcome.value, 70)
        self.assertEqual(outcome.basis, "computed")
        outcome = evaluate("buddy.value", self.card, None, self.tables, words)
        self.assertIsNone(outcome.value)
        self.assertEqual(outcome.basis, "unknown")
        self.assertIn("buddy", outcome.reason)

    def test_a_named_root_finds_its_row_by_the_name_written_after_the_word(self):
        """named 뿌리는 낱말 뒤에 적힌 이름으로 행을 찾고, 대소문자만 다른 행이 여럿이면 고르지 않는다"""
        words = self.rules_with(roots=[{"word": "areaeffect", "row": "named", "to": "area_effects_logic",
                                        "evidence": ["s"]}])
        outcome = evaluate("areaeffect[firearea].damage", self.card, None, self.tables, words)
        self.assertEqual(outcome.value, 100)
        self.assertEqual(outcome.basis, "computed")
        self.assertEqual(evaluate("areaEffect[TWIN].damage", self.card, None, self.tables, words).value, 2)
        outcome = evaluate("areaeffect[twin].damage", self.card, None, self.tables, words)
        self.assertIsNone(outcome.value)
        self.assertEqual(outcome.basis, "unknown")
        self.assertIsNone(evaluate("areaeffect[Nothing].damage", self.card, None, self.tables, words).value)

    def test_a_word_rule_without_a_key_it_needs_stops_the_load(self):
        """낱말 규칙 줄에 그 갈래가 읽는 키가 빠지면 갈래·몇째 줄·키를 적고 읽을 때 막는다"""
        needed = {"roots": ("word", "row", "evidence"), "hops": ("table", "word", "column", "to", "evidence"),
                  "aliases": ("table", "word", "column", "evidence"), "conversions": ("word", "operation", "evidence")}
        for group, keys in needed.items():
            for key in keys:
                with self.subTest(group=group, key=key):
                    rules = copy.deepcopy(RULES)
                    rules[group].append({**rules[group][0], "word": "other"})
                    del rules[group][1][key]
                    with self.assertRaises(ValueError) as caught:
                        Words(rules)
                    self.assertIn(f"{group} line 2", str(caught.exception))
                    self.assertIn(key, str(caught.exception))
        for rules in ({"hops": ["x"]}, {"roots": {}}):
            with self.subTest(rules):
                with self.assertRaises(ValueError):
                    Words(rules)

    def test_a_word_rule_written_twice_stops_the_load(self):
        """같은 낱말(뿌리·변환)이나 같은 (표, 낱말)(건너감·다른 이름)을 두 번 적은 규칙은 받지 않는다"""
        for key in RULES:
            with self.subTest(key):
                rules = copy.deepcopy(RULES)
                twice = {**rules[key][0], "word": rules[key][0]["word"].upper(), "evidence": ["t"]}
                rules[key].append(twice)
                with self.assertRaises(ValueError) as caught:
                    Words(rules)
                self.assertIn("twice", str(caught.exception))
        other_table = copy.deepcopy(RULES)
        other_table["hops"].append({**RULES["hops"][0], "table": "buddies"})
        self.assertIn(("buddies", "accessory"), Words(other_table).hops)

    def test_a_conversion_whose_by_is_not_a_number_other_than_zero_stops_the_load(self):
        """변환의 by 가 0 이 아닌 수가 아니면 ValueError 다"""
        for operation in ("divide", "multiply"):
            for by in ("20", 0, True, None):
                with self.subTest(operation=operation, by=by):
                    with self.assertRaises(ValueError) as caught:
                        self.rules_with(conversions=[{"word": "change", "operation": operation, "by": by,
                                                      "evidence": ["s"]}])
                    self.assertIn("change", str(caught.exception))
                    self.assertIn("by", str(caught.exception))
            for by in (20, 0.5, -2):
                with self.subTest(operation=operation, by=by):
                    words = self.rules_with(conversions=[{"word": "change", "operation": operation, "by": by,
                                                          "evidence": ["s"]}])
                    self.assertEqual(words.conversions["change"]["by"], by)

    def test_a_rule_whose_evidence_is_not_a_list_of_ids_stops_the_load(self):
        """낱말 규칙의 근거가 id 의 목록이 아니면 받지 않는다"""
        for key in RULES:
            for evidence in ({"base": [], "buffy": []}, "s", None, [1], [["s"]]):
                with self.subTest(key=key, evidence=evidence):
                    rules = copy.deepcopy(RULES)
                    rules[key][0]["evidence"] = evidence
                    with self.assertRaises(ValueError) as caught:
                        Words(rules)
                    self.assertIn("evidence", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
