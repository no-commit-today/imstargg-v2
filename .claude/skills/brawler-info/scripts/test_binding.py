import copy
import json
import tempfile
import unittest
from pathlib import Path

import binding
import tables
import texts
from expression import Words
from fixtures import write_tables

REFERENCES = Path(__file__).resolve().parent.parent / "references"

UNIQUE_SENTENCE = "Adds <c00cc00><VALUE1>%</c> more damage.\\nAlso breaks walls."
COVER_SENTENCE = "Throws <c00cc00><VALUE1></c> bags. Each has <c00cc00><VALUE2>%</c> health."
BUFFY_SENTENCE = "Throws <c00cc00><VALUE1></c> bags that heal."
UNIQUE_ID = 23000000
COVER_ID = 23000001
DOG_ID = 16000000
WORDS = Words({
    "roots": [{"word": "card", "row": "card", "evidence": ["s"]}],
    "hops": [{"table": "cards", "word": "accessory", "column": "Skill", "to": "accessories", "evidence": ["s"]}],
    "conversions": [{"word": "ticksasseconds", "operation": "divide", "by": 20, "evidence": []}],
})


def base_tables():
    """A brawler (Dog) with a star power, a gadget whose accessory has a buddy row, an attack whose skill names two
    projectiles in one cell and spawns an item, and a super; another brawler (Cat) has a card of its own."""
    return {
        "characters": [{"Name": "Dog", "Hitpoints": "3000"}, {"Name": "Cat", "Hitpoints": "2800"}],
        "cards": [{"Name": "Dog_unique", "Target": "Dog", "MetaType": "4", "Value": "72", "TID": "TID_DOG_UNIQUE"},
                  {"Name": "Dog_Cover", "Target": "Dog", "MetaType": "5", "Skill": "Dog_Cover", "Value": "1",
                   "TID": "TID_DOG_COVER", "Buddies": "Dog_Gadget"},
                  {"Name": "Dog_abi", "Target": "Dog", "MetaType": "2", "Skill": "Dog_Attack", "TID": "TID_DOG_ABI"},
                  {"Name": "Dog_ulti", "Target": "Dog", "MetaType": "3", "Skill": "Dog_Super", "TID": "TID_DOG_ULTI"},
                  {"Name": "Cat_abi", "Target": "Cat", "MetaType": "2", "Skill": "Cat_Attack", "TID": "TID_CAT_ABI"}],
        "accessories": [{"Name": "Dog_Cover", "Cooldown": "320", "CustomValue1": "3", "CustomValue4": "40"},
                        {"Name": "Other", "Cooldown": "200", "CustomValue1": "1", "CustomValue4": "1"}],
        "skills": [{"Name": "Dog_Attack", "Projectiles": "Dog_Bullet;Dog_Bomb", "Damage": "", "SpawnedItem": "Dog_Soul"},
                   {"Name": "Dog_Super", "Projectiles": "", "Damage": "1000"},
                   {"Name": "Cat_Attack", "Projectiles": "", "Damage": "700"}],
        "projectiles_logic": [{"Name": "Dog_Bullet", "Damage": "500"}, {"Name": "Dog_Bomb", "Damage": "800"}],
        "area_effects_logic": [],
        "status_effects_logic": [],
        "traits": [],
        "items_logic": [{"Name": "Dog_Soul", "Value": "800"}],
        "components_logic": [],
        "buddies": [{"Name": "Dog_Gadget", "Cooldown": "300", "DescriptionTID": "TID_DOG_GADGET_BUFFY"}],
    }


def base_texts():
    return {"texts": {"TID_DOG_UNIQUE_DESC": UNIQUE_SENTENCE, "TID_DOG_COVER_DESC": COVER_SENTENCE,
                      "TID_DOG_GADGET_BUFFY": BUFFY_SENTENCE}}


def row(rows, table, name):
    return next(item for item in rows[table] if item["Name"] == name)


def meaning(**changes):
    return {"target": UNIQUE_ID, "buffy": False, "placeholder": "VALUE1", "expression": "card.value",
            "template": UNIQUE_SENTENCE, "gameVersion": "70.1", "value": 72, "evidence": ["s"], **changes}


def manual(**changes):
    return {"target": COVER_ID, "buffy": False, "part": "description.VALUE1", "value": 3, "gameVersion": "70.1",
            "template": COVER_SENTENCE, "column": None, "evidence": ["s"], **changes}


class BindingTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.folders = 0
        self.before = self.data()

    def data(self, edit=None, edit_texts=None):
        """Tables and texts of the base data, after edit(table rows) and edit_texts(texts) change a copy of it."""
        rows, sentences = copy.deepcopy(base_tables()), copy.deepcopy(base_texts())
        if edit is not None:
            edit(rows)
        if edit_texts is not None:
            edit_texts(sentences)
        self.folders += 1
        folder = Path(self.tmp.name) / f"data{self.folders}"
        write_tables(folder, rows, sentences)
        return tables.load(folder), texts.load(folder)

    def card(self, data, name):
        return data[0].table("cards").row(name)

    def resolve_meaning(self, entry, data, card="Dog_unique"):
        return binding.resolve_meaning(entry, self.card(data, card), None, data[0], data[1], WORDS)

    def resolve_manual(self, entry, now, then):
        return binding.resolve_manual(entry, now[0], now[1], then[0], then[1])

    def test_a_meaning_whose_template_and_value_stay_is_seen(self):
        """틀이 같고 식의 값이 그대로면 seen 이다"""
        self.assertEqual(self.resolve_meaning(meaning(), self.before), (72, "seen", None, []))
        self.assertEqual(binding.template(self.before[1], "TID_DOG_UNIQUE_DESC"), UNIQUE_SENTENCE)
        self.assertIsNone(binding.template(self.before[1], "TID_NOWHERE"))

    def test_a_meaning_whose_value_changes_gives_the_new_value_as_computed_with_the_change(self):
        """틀이 같고 식의 값이 바뀌면 새 값이 computed 로 나오고 전 → 후가 적힌다"""
        after = self.data(lambda rows: row(rows, "cards", "Dog_unique").update(Value="75"))
        self.assertEqual(self.resolve_meaning(meaning(), after), (75, "computed", None, ["card.value 72 → 75"]))

    def test_a_meaning_is_not_used_when_the_template_differs(self):
        """틀이 다르면 뜻 줄을 쓰지 않는다"""
        after = self.data(edit_texts=lambda sentences: sentences["texts"].update(
            TID_DOG_UNIQUE_DESC="Adds <c00cc00><VALUE1>%</c> more damage."))
        value, basis, unbound, changes = self.resolve_meaning(meaning(), after)
        self.assertEqual((value, basis, changes), (None, "unknown", []))
        self.assertIn("TID_DOG_UNIQUE_DESC", unbound)
        gone = self.data(edit_texts=lambda sentences: sentences["texts"].pop("TID_DOG_UNIQUE_DESC"))
        self.assertEqual(self.resolve_meaning(meaning(), gone)[:2], (None, "unknown"))

    def test_a_meaning_whose_expression_has_a_word_without_evidence_is_unknown(self):
        """뜻 줄의 식에 근거 없는 낱말이 있으면 unknown 이다"""
        entry = meaning(target=COVER_ID, template=COVER_SENTENCE, expression="card.accessory.cooldown.ticksAsSeconds",
                        value=16)
        self.assertEqual(self.resolve_meaning(entry, self.before, "Dog_Cover"), (16, "unknown", None, []))
        entry = meaning(expression="card.nowhere")
        self.assertEqual(self.resolve_meaning(entry, self.before), (None, "unknown", None, []))
        entry = meaning(target=COVER_ID, template=COVER_SENTENCE, expression="card.accessory.customValue1", value=3)
        self.assertEqual(self.resolve_meaning(entry, self.before, "Dog_Cover"), (3, "seen", None, []))

    def test_a_manual_value_whose_linked_rows_stay_is_used(self):
        """이어진 행이 그대로면 수동 값을 쓴다"""
        now = self.data(lambda rows: (row(rows, "cards", "Dog_unique").update(Value="75"),
                                      row(rows, "accessories", "Other").update(Cooldown="999"),
                                      row(rows, "skills", "Cat_Attack").update(Damage="1")))
        self.assertEqual(self.resolve_manual(manual(), now, self.before), (3, "seen", None, []))
        self.assertEqual(self.resolve_manual(manual(), self.before, self.before), (3, "seen", None, []))
        self.assertEqual([(item.table, item.name) for item in binding.linked_rows(self.card(now, "Dog_Cover"), now[0])],
                         [("cards", "Dog_Cover"), ("accessories", "Dog_Cover"), ("buddies", "Dog_Gadget")])

    def test_a_meaning_of_the_buffy_sentence_is_compared_with_the_template_of_the_whole_buffy_sentence(self):
        """버피 문장의 뜻 줄은 버피 전체 문장의 틀과 견준다"""
        card, buddy = self.card(self.before, "Dog_Cover"), self.before[0].table("buddies").row("Dog_Gadget")
        entry = meaning(target=COVER_ID, buffy=True, template=BUFFY_SENTENCE, expression="card.accessory.customValue1",
                        value=3)
        self.assertEqual(binding.resolve_meaning(entry, card, buddy, *self.before, WORDS), (3, "seen", None, []))
        value, basis, unbound, changes = binding.resolve_meaning(dict(entry, template=COVER_SENTENCE), card, buddy,
                                                                 *self.before, WORDS)
        self.assertEqual((value, basis, changes), (None, "unknown", []))
        self.assertIn("TID_DOG_GADGET_BUFFY", unbound)
        value, basis, unbound, changes = binding.resolve_meaning(entry, card, None, *self.before, WORDS)
        self.assertEqual((value, basis, changes), (None, "unknown", []))
        self.assertIsNotNone(unbound)

    def test_a_manual_value_is_not_used_when_the_template_differs(self):
        """틀이 다르면 수동 값을 쓰지 않는다"""
        now = self.data(edit_texts=lambda sentences: sentences["texts"].update(
            TID_DOG_COVER_DESC="Throws <c00cc00><!card.accessory.customValue1></c> bags."))
        value, basis, unbound, changes = self.resolve_manual(manual(), now, self.before)
        self.assertEqual((value, basis, changes), (None, "unknown", []))
        self.assertIn("TID_DOG_COVER_DESC", unbound)

    def test_a_change_in_a_cell_of_a_linked_row_unbinds_the_value_and_names_the_column_and_both_values(self):
        """이어진 행의 칸 하나가 바뀌면 풀리고 그 열과 전·후 값이 적힌다"""
        now = self.data(lambda rows: row(rows, "accessories", "Dog_Cover").update(Cooldown="340"))
        value, basis, unbound, changes = self.resolve_manual(manual(), now, self.before)
        self.assertEqual((value, basis, changes), (None, "unknown", ["accessories[Dog_Cover].Cooldown 320 → 340"]))
        self.assertIsNotNone(unbound)
        now = self.data(lambda rows: row(rows, "projectiles_logic", "Dog_Bomb").update(Damage="900"))
        entry = manual(target=DOG_ID, template=None, part="attack.figures.TID_STAT_DAMAGE", value=500)
        value, basis, unbound, changes = self.resolve_manual(entry, now, self.before)
        self.assertEqual((value, basis, changes), (None, "unknown", ["projectiles_logic[Dog_Bomb].Damage 800 → 900"]))
        self.assertIsNotNone(unbound)
        now = self.data(lambda rows: rows["buddies"].clear())
        self.assertEqual(self.resolve_manual(manual(), now, self.before)[3], ["buddies[Dog_Gadget] 없어짐"])
        now = self.data(lambda rows: rows["traits"].append({"Name": "Dog_Bomb_Trait"}))
        self.assertEqual(self.resolve_manual(entry, now, self.before), (500, "seen", None, []))
        now = self.data(lambda rows: (rows["traits"].append({"Name": "Dog_Bomb_Trait"}),
                                      row(rows, "projectiles_logic", "Dog_Bomb").update(Trait="Dog_Bomb_Trait")))
        self.assertEqual(self.resolve_manual(entry, now, self.before)[3],
                         ["projectiles_logic[Dog_Bomb].Trait 없음 → Dog_Bomb_Trait", "traits[Dog_Bomb_Trait] 생김"])
        now = self.data(lambda rows: row(rows, "skills", "Dog_Super").update(Projectiles="Dog_Bullet"))
        self.assertEqual(self.resolve_manual(entry, now, self.before)[3], ["skills[Dog_Super].Projectiles 빈칸 → Dog_Bullet"])

    def test_a_change_in_the_brawler_row_only_does_not_unbind(self):
        """브롤러 행만 바뀌면 풀리지 않는다"""
        now = self.data(lambda rows: row(rows, "characters", "Dog").update(Hitpoints="3300"))
        entry = manual(target=DOG_ID, template=None, part="attack.figures.TID_STAT_DAMAGE", value=500)
        self.assertEqual(self.resolve_manual(entry, now, self.before), (500, "seen", None, []))
        self.assertEqual(self.resolve_manual(manual(), now, self.before), (3, "seen", None, []))

    def test_a_column_added_empty_does_not_count_as_a_difference(self):
        """빈 채로 더해진 열은 다른 것으로 치지 않는다"""
        now = self.data(lambda rows: row(rows, "accessories", "Other").update(Range="9"))
        self.assertEqual(self.resolve_manual(manual(), now, self.before), (3, "seen", None, []))
        now = self.data(lambda rows: row(rows, "accessories", "Dog_Cover").update(Range="9"))
        self.assertEqual(self.resolve_manual(manual(), now, self.before)[3], ["accessories[Dog_Cover].Range 없음 → 9"])

        def drop(rows):
            for item in rows["accessories"]:
                del item["CustomValue4"]
        now = self.data(drop)
        self.assertEqual(self.resolve_manual(manual(), now, self.before)[3], ["accessories[Dog_Cover].CustomValue4 40 → 없음"])

    def test_a_value_that_names_its_column_is_unbound_only_when_that_cell_changes(self):
        """읽는 열을 적은 값은 그 칸이 바뀔 때만 풀린다"""
        entry = manual(column="accessories.Cooldown", part="cooldown", value=16)
        now = self.data(lambda rows: row(rows, "accessories", "Dog_Cover").update(CustomValue1="4"))
        self.assertEqual(self.resolve_manual(entry, now, self.before), (16, "seen", None, []))
        now = self.data(lambda rows: row(rows, "accessories", "Dog_Cover").update(Cooldown="340"))
        value, basis, unbound, changes = self.resolve_manual(entry, now, self.before)
        self.assertEqual((value, basis, changes), (None, "unknown", ["accessories[Dog_Cover].Cooldown 320 → 340"]))
        self.assertIsNotNone(unbound)
        value, basis, unbound, changes = self.resolve_manual(manual(column="traits.Value"), self.before, self.before)
        self.assertEqual((value, basis, changes), (None, "unknown", []))
        self.assertIn("traits", unbound)

    def test_a_value_without_the_data_of_its_version_is_unbound_with_the_reason(self):
        """적을 때의 데이터가 없으면 풀리고 이유가 적힌다"""
        value, basis, unbound, changes = binding.resolve_manual(manual(), *self.before, None, None)
        self.assertEqual((value, basis, changes), (None, "unknown", []))
        self.assertIn("70.1", unbound)


    def test_a_manual_value_line_without_screen_evidence_or_a_source_stops_the_load(self):
        """화면 근거도 출처도 없는 수동 값 줄은 읽을 때 막는다"""
        path = Path(self.tmp.name) / "manual-values.json"
        official = manual(evidence=[], source={"description": "공식 패치 노트", "date": "2026-11-28"})
        path.write_text(json.dumps([manual(), official]), encoding="utf-8")
        self.assertEqual(binding.load_manual_values(path), [manual(), official])
        for line in (manual(evidence=[]), manual(evidence={"source": "게임 화면"}), manual(evidence=["s", 1])):
            with self.subTest(line["evidence"]):
                path.write_text(json.dumps([manual(), line]), encoding="utf-8")
                with self.assertRaises(ValueError):
                    binding.load_manual_values(path)


    def test_a_manual_value_line_whose_buffy_is_not_that_of_its_part_stops_the_load(self):
        """수동 값 줄의 buffy 가 자리(buffy. 로 시작하는지)와 맞지 않으면 읽을 때 막는다"""
        path = Path(self.tmp.name) / "manual-values.json"
        buffy = manual(buffy=True, part="buffy.cooldown")
        path.write_text(json.dumps([manual(), buffy]), encoding="utf-8")
        self.assertEqual(binding.load_manual_values(path), [manual(), buffy])
        for line in (manual(buffy=True), manual(part="buffy.cooldown"), {**manual(), "buffy": None}):
            with self.subTest(line):
                path.write_text(json.dumps([manual(), line]), encoding="utf-8")
                with self.assertRaises(ValueError) as caught:
                    binding.load_manual_values(path)
                self.assertIn("buffy", str(caught.exception))

    def test_a_meaning_line_or_manual_value_line_without_a_key_it_needs_stops_the_load(self):
        """뜻 줄과 수동 값 줄에 있어야 할 키가 빠지면 어느 줄의 어느 키인지 적고 읽을 때 막는다"""
        for name, load, line, keys in [
                ("meanings.json", binding.load_meanings, meaning(),
                 ("target", "buffy", "placeholder", "expression", "template", "gameVersion", "value", "evidence")),
                ("manual-values.json", binding.load_manual_values, manual(),
                 ("target", "buffy", "part", "value", "gameVersion", "template", "column", "evidence"))]:
            path = Path(self.tmp.name) / name
            for key in keys:
                with self.subTest(name, key=key):
                    path.write_text(json.dumps([line, {k: v for k, v in line.items() if k != key}]),
                                    encoding="utf-8")
                    with self.assertRaises(ValueError) as caught:
                        load(path)
                    self.assertIn(f"line 2", str(caught.exception))
                    self.assertIn(key, str(caught.exception))
            for wrong in (["not", "a", "line"], {**line, "target": str(line["target"])}, {**line, "target": True},
                          {**line, "buffy": None}, {**line, "buffy": "false"}):
                with self.subTest(name, line=wrong):
                    path.write_text(json.dumps([line, wrong]), encoding="utf-8")
                    with self.assertRaises(ValueError) as caught:
                        load(path)
                    self.assertIn("line 2", str(caught.exception))

    def test_a_row_of_the_item_table_is_a_linked_row(self):
        """아이템 표의 행도 이어진 행이다"""
        rows = binding.linked_rows(self.card(self.before, "Dog_abi"), self.before[0])
        self.assertEqual([(item.table, item.name) for item in rows],
                         [("cards", "Dog_abi"), ("skills", "Dog_Attack"), ("projectiles_logic", "Dog_Bullet"),
                          ("projectiles_logic", "Dog_Bomb"), ("items_logic", "Dog_Soul")])

    def test_a_change_in_the_item_table_unbinds_a_manual_value_of_the_brawler(self):
        """아이템 표의 값이 바뀌면 브롤러의 수동 값이 풀린다"""
        now = self.data(lambda rows: row(rows, "items_logic", "Dog_Soul").update(Value="900"))
        for column in (None, "items_logic.Value"):
            with self.subTest(column):
                entry = manual(target=DOG_ID, template=None, part="attack.figures.TID_STAT_HEAL", value=1600,
                               column=column)
                self.assertEqual(self.resolve_manual(entry, self.before, self.before), (1600, "seen", None, []))
                value, basis, unbound, changes = self.resolve_manual(entry, now, self.before)
                self.assertEqual((value, basis, changes), (None, "unknown", ["items_logic[Dog_Soul].Value 800 → 900"]))
                self.assertIsNotNone(unbound)

    def test_a_meaning_line_with_empty_evidence_is_refused_on_load(self):
        """근거가 빈 뜻 줄은 읽을 때 거절된다"""
        path = Path(self.tmp.name) / "meanings.json"
        path.write_text(json.dumps([meaning()]), encoding="utf-8")
        self.assertEqual(binding.load_meanings(path), [meaning()])
        for evidence in ([], {"base": ["s"]}, ["s", 1], "s"):
            with self.subTest(evidence):
                path.write_text(json.dumps([meaning(), meaning(evidence=evidence)]), encoding="utf-8")
                with self.assertRaises(ValueError):
                    binding.load_meanings(path)

    def test_the_committed_meanings_load_with_load_meanings(self):
        """커밋된 meanings.json 은 load_meanings 로 읽힌다"""
        with open(REFERENCES / "meanings.json", encoding="utf-8") as file:
            lines = json.load(file)
        self.assertTrue(lines)
        self.assertEqual(binding.load_meanings(REFERENCES / "meanings.json"), lines)


if __name__ == "__main__":
    unittest.main()
