import json
import tempfile
import unittest
from pathlib import Path

import report
import tables
from document import Note, Source
from fixtures import write_tables
from registered import Registered

VERSION = "70.1"
DOG, CAT, BIRD, FISH, CRAB = range(16000000, 16000005)
DOG_GADGET, DOG_STAR, CAT_GADGET, CAT_STAR = 23000010, 23000011, 23000020, 23000021
CHARACTERS = [{"Name": "Dog", "Type": "Hero", "Disabled": ""}, {"Name": "Cat", "Type": "Hero", "Disabled": ""},
              {"Name": "Bird", "Type": "Hero", "Disabled": ""}, {"Name": "Fish", "Type": "Hero", "Disabled": "true"},
              {"Name": "Crab", "Type": "Minion_FindEnemies", "Disabled": ""}]
SENTENCE = "Adds <VALUE1>% damage."


def registered():
    return [Registered(DOG, {"ko": "개", "en": "DOG"}, [DOG_GADGET], [DOG_STAR], None, {"GADGET"},
                       {DOG_GADGET: {"ko": "숨기", "en": "HIDE"}, DOG_STAR: {"ko": "물기", "en": "BITE"}}),
            Registered(CAT, {"ko": "고양이", "en": "CAT"}, [CAT_GADGET], [CAT_STAR], None, set(),
                       {CAT_GADGET: {"ko": "할퀴기", "en": "SCRATCH"}, CAT_STAR: {"ko": "울기", "en": "MEOW"}})]


def word(table, word_, type_, evidence):
    return {"table": table, "word": word_, "type": type_, "evidence": evidence}


CARD, ACCESSORY = word(None, "card", "root", True), word("cards", "accessory", "hop", False)
SKILL, COOLDOWN = word("accessories", "skill", "hop", False), word("accessories", "cooldown", "column", False)
TICKS = word(None, "tickstoseconds", "conversion", False)


def unknown(target, part, expression, computed, words):
    return Note("unknownPlaceholder", target, part, {"expression": expression, "computed": computed, "words": words,
                                                     "reason": "No evidence"})


def basis(target, part, of, type_, basis_, rule=None, computed=None, words=None, class_=None, position=None):
    detail = {"of": of, "type": type_, "basis": basis_, "rule": rule, "computed": computed}
    if of == "placeholder":
        detail["words"] = words or []
    else:
        detail.update({"class": class_, "position": position})
    return Note("basis", target, part, detail)


def manual_entry(**changes):
    return {"target": DOG_STAR, "buffy": False, "part": "description.VALUE1", "value": 30, "gameVersion": VERSION,
            "template": SENTENCE, "column": None, "evidence": ["s"], **changes}


def meaning_entry(**changes):
    return {"target": DOG_STAR, "buffy": False, "placeholder": "VALUE1", "expression": "card.value",
            "template": SENTENCE, "gameVersion": VERSION, "value": 30, "evidence": ["s"], **changes}


def manual_note(entry, target, part, status, **changes):
    detail = {"entry": entry, "status": status, "value": 30, "unbound": None, "changes": [], "redundant": False}
    return Note("manualValue", target, part, {**detail, **changes})


def record(id, target, part, value, version=VERSION):
    return {"id": id, "date": "2026-11-28", "gameVersion": version, "target": target, "buffy": False, "part": part,
            "value": value, "note": ""}


def screen_note(type_, screen, target, part, seen, document):
    return Note(type_, target, part, {"screen": screen, "seen": seen, "document": document})


class ReportTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        write_tables(self.folder, {"characters": CHARACTERS}, {})

    def build(self, notes, documents=None, meanings=(), manual_values=(), screens=None, who=None):
        source = Source(tables=tables.load(self.folder), texts=None, words=None, figure_rules=None,
                        meanings=list(meanings), manual_values=list(manual_values), screens=screens or {},
                        game_version=VERSION, entry_data=lambda version: None)
        if documents is None:
            documents = [{"brawlStarsId": DOG}, {"brawlStarsId": CAT}]
        return report.build(notes, documents, source, registered() if who is None else who)

    def test_the_keys_are_filled_from_the_notes(self):
        """Note 몇 개로 보고서의 키가 채워진다"""
        notes = [
            basis(DOG, "health", "figure", "brawler", "computed", "health"),
            basis(CAT, "health", "figure", "brawler", "unknown", "health"),
            basis(DOG, "attack.figures.TID_STAT_HEAL", "figure", "attack", "seen"),
            basis(DOG_GADGET, "description.card.value1", "placeholder", "gadget", "computed"),
            basis(DOG_GADGET, "buffy.description.card.value1", "placeholder", "buffy", "unknown"),
            Note("columnWord", DOG_GADGET, "description.x", {"table": "accessories", "word": "cooldown"}),
            Note("columnWord", CAT_GADGET, "description.x", {"table": "accessories", "word": "cooldown"}),
            Note("valuePair", DOG_STAR, "description.VALUE1",
                 {"placeholder": "VALUE1", "expression": "buddy.value", "computed": 45}),
            Note("renamedItem", DOG_GADGET, "name", {"registered": "HIDE", "game": "TAKE COVER"}),
            Note("placeholderMismatch", DOG_STAR, "description", {"ko": ["VALUE1"], "en": ["VALUE1", "VALUE2"]}),
            Note("unknownTag", DOG_STAR, "description", {"language": "en", "text": "Adds <b> damage."}),
            Note("missingItem", 23000099, "gadgets", {"brawlerId": DOG, "reason": "No cards row for item 23000099"}),
            Note("missingSentence", CAT_STAR, "description", {"tid": "TID_CAT_STAR_DESC", "language": "ko"}),
            Note("meaning", DOG_STAR, "description.VALUE1",
                 {"entry": 0, "status": "changed", "before": 30, "after": 35, "unbound": None}),
            screen_note("screenMismatch", "dog-health", DOG, "health", 6600, 6000),
            screen_note("screenStale", "cat-health", CAT, "health", 5000, 5200),
            unknown(CAT_GADGET, "description.card.accessory.cooldown", "card.accessory.cooldown", 16,
                    [CARD, ACCESSORY, COOLDOWN]),
        ]
        built = self.build(notes, meanings=[meaning_entry()])
        self.assertEqual(list(built), [
            "gameVersion", "scope", "names", "counts", "wordsWithoutEvidence", "screensToTake", "columnWords",
            "unknownPlaceholders", "valuePairs", "meanings", "manualValues", "screens", "figureRules",
            "placeholderMismatches", "renamedItems", "missing", "unregisteredRows", "unknownTags",
            "columnsUnbindingMany", "invalidDocuments"])
        self.assertEqual(built["gameVersion"], VERSION)
        self.assertEqual(built["scope"], {"registered": 2, "built": 2})
        self.assertEqual((built["names"][str(DOG)], built["names"][str(CAT_STAR)]),
                         ({"ko": "개", "en": "DOG"}, {"ko": "울기", "en": "MEOW"}))
        self.assertEqual(len(built["names"]), 6)
        self.assertEqual(built["counts"]["brawler"]["figure"], {"seen": 0, "computed": 1, "unknown": 1})
        self.assertEqual(built["counts"]["attack"]["figure"], {"seen": 1, "computed": 0, "unknown": 0})
        self.assertEqual(built["counts"]["gadget"]["placeholder"], {"seen": 0, "computed": 1, "unknown": 0})
        self.assertEqual(built["counts"]["buffy"]["placeholder"], {"seen": 0, "computed": 0, "unknown": 1})
        self.assertEqual(list(built["counts"]), ["brawler", "attack", "super", "gadget", "starPower", "hyperCharge",
                                                 "buffy"])
        self.assertEqual(built["wordsWithoutEvidence"], [
            {"table": "cards", "word": "accessory", "type": "hop", "placeholderCount": 1, "onlyWordCount": 1,
             "examples": [{"target": CAT_GADGET, "part": "description.card.accessory.cooldown",
                           "expression": "card.accessory.cooldown", "computed": 16}]}])
        self.assertEqual(built["columnWords"], [{"table": "accessories", "word": "cooldown", "count": 2}])
        self.assertEqual(built["unknownPlaceholders"], [
            {"target": CAT_GADGET, "part": "description.card.accessory.cooldown",
             "expression": "card.accessory.cooldown", "computed": 16, "words": [CARD, ACCESSORY, COOLDOWN],
             "reason": "No evidence"}])
        self.assertEqual(built["valuePairs"], [{"target": DOG_STAR, "part": "description.VALUE1",
                                                "placeholder": "VALUE1", "expression": "buddy.value", "computed": 45}])
        self.assertEqual(built["meanings"]["changed"], [
            {"entry": 0, "target": DOG_STAR, "part": "description.VALUE1", "before": 30, "after": 35}])
        self.assertEqual(built["screens"]["mismatched"], [
            {"screen": "dog-health", "target": DOG, "part": "health", "seen": 6600, "document": 6000}])
        self.assertEqual(built["screens"]["stale"], [
            {"screen": "cat-health", "target": CAT, "part": "health", "seen": 5000, "document": 5200}])
        self.assertEqual(built["figureRules"], {"health": {"seen": 0, "computed": 1, "unknown": 1, "minimum": None,
                                                           "maximum": None}})
        self.assertEqual(built["placeholderMismatches"], [
            {"target": DOG_STAR, "part": "description", "placeholders": {"ko": ["VALUE1"], "en": ["VALUE1", "VALUE2"]}}])
        self.assertEqual(built["renamedItems"], [{"target": DOG_GADGET, "registered": "HIDE", "game": "TAKE COVER"}])
        self.assertEqual(built["missing"], {
            "items": [{"target": 23000099, "part": "gadgets", "brawlerId": DOG,
                       "reason": "No cards row for item 23000099"}],
            "sentences": [{"target": CAT_STAR, "part": "description", "tid": "TID_CAT_STAR_DESC", "language": "ko"}]})
        self.assertEqual(built["unregisteredRows"], [{"name": "Bird", "brawlStarsId": BIRD}])
        self.assertEqual(built["unknownTags"], [{"target": DOG_STAR, "part": "description", "language": "en",
                                                 "text": "Adds <b> damage."}])
        self.assertEqual(built["columnsUnbindingMany"], [])
        self.assertEqual([entry["brawlStarsId"] for entry in built["invalidDocuments"]], [DOG, CAT])
        self.assertTrue(all(entry["problems"] for entry in built["invalidDocuments"]))

    def test_an_item_whose_one_screen_settles_more_placeholders_comes_first(self):
        """화면 한 장으로 풀리는 수가 많은 아이템이 앞에 온다"""
        notes = [
            # A gadget screen gives the evidence of accessory, which settles both gadget placeholders.
            unknown(CAT_GADGET, "description.card.accessory.cooldown", "card.accessory.cooldown", 16,
                    [CARD, ACCESSORY, COOLDOWN]),
            unknown(DOG_GADGET, "description.card.accessory.cooldown", "card.accessory.cooldown", 12,
                    [CARD, ACCESSORY, COOLDOWN]),
            # The buffy screen of the dog star power gives skill and tickstoseconds as well: three placeholders.
            unknown(DOG_STAR, "buffy.description.card.accessory.skill.cooldown.tickstoseconds",
                    "card.accessory.skill.cooldown.tickstoseconds", 3, [CARD, ACCESSORY, SKILL, TICKS]),
            # A value placeholder and an expression without a value settle nothing.
            unknown(CAT_STAR, "description.VALUE1", None, None, []),
            unknown(CAT, "attack.description.card.x", "card.x", None, [CARD]),
        ]
        rows = self.build(notes)["screensToTake"]
        self.assertEqual([(row["target"], row["buffy"], row["placeholderCount"]) for row in rows],
                         [(DOG_STAR, True, 3), (DOG_GADGET, False, 2), (CAT_GADGET, False, 2)])
        self.assertEqual(rows[1], {
            "target": DOG_GADGET, "name": {"ko": "숨기", "en": "HIDE"}, "type": "gadget", "buffy": False,
            "words": [{"table": "cards", "word": "accessory", "type": "hop"}], "placeholderCount": 2,
            "values": [{"part": "description.card.accessory.cooldown", "expression": "card.accessory.cooldown",
                        "computed": 12}]})
        self.assertEqual(rows[0]["words"], [{"table": None, "word": "tickstoseconds", "type": "conversion"},
                                            {"table": "accessories", "word": "skill", "type": "hop"},
                                            {"table": "cards", "word": "accessory", "type": "hop"}])
        self.assertEqual((rows[0]["type"], rows[0]["name"]), ("starPower", {"ko": "물기", "en": "BITE"}))
        words = self.build(notes)["wordsWithoutEvidence"]
        self.assertEqual([(entry["word"], entry["placeholderCount"], entry["onlyWordCount"]) for entry in words],
                         [("accessory", 3, 2), ("tickstoseconds", 1, 0), ("skill", 1, 0)])

    def test_a_manual_value_that_a_rule_gives_as_well_is_no_longer_needed(self):
        """수동 값과 규칙의 값이 같으면 필요 없어진 것으로 나온다"""
        notes = [manual_note(0, DOG_GADGET, "cooldown", "used", redundant=True),
                 manual_note(1, DOG_STAR, "description.VALUE1", "used"),
                 manual_note(2, CAT_STAR, "description.VALUE1", "unbound", unbound="The source rows differ",
                             changes=["cards[Cat_unique].Value 30 → 35", "skills[Cat_Attack].Damage 10 → 20"])]
        entries = [manual_entry(target=DOG_GADGET, part="cooldown"), manual_entry(),
                   manual_entry(target=CAT_STAR), manual_entry(target=16000099)]
        values = self.build(notes, manual_values=entries)["manualValues"]
        self.assertEqual(values["redundant"], [{"entry": 0, "target": DOG_GADGET, "part": "cooldown", "value": 30}])
        self.assertEqual(values["used"], [{"entry": 0, "target": DOG_GADGET, "part": "cooldown", "value": 30},
                                          {"entry": 1, "target": DOG_STAR, "part": "description.VALUE1", "value": 30}])
        self.assertEqual(values["unbound"], [
            {"entry": 2, "target": CAT_STAR, "part": "description.VALUE1", "value": 30,
             "reason": "The source rows differ",
             "changes": ["cards[Cat_unique].Value 30 → 35", "skills[Cat_Attack].Damage 10 → 20"]}])
        self.assertEqual(values["unused"], [{"entry": 3, "target": 16000099, "part": "description.VALUE1",
                                             "value": 30}])
        narrowed = self.build(notes, documents=[{"brawlStarsId": DOG}], manual_values=entries)
        self.assertEqual(narrowed["scope"], {"registered": 2, "built": 1})
        self.assertEqual(narrowed["manualValues"]["unused"], [])

    def test_an_item_whose_value_became_an_expression_shows_the_written_value_beside_the_new_one(self):
        """VALUE 가 식으로 바뀐 아이템은 적어 둔 값과 새 계산값이 나란히 나온다"""
        expressions = [{"expression": "card.value1", "computed": 35, "basis": "computed"}]
        notes = [Note("meaning", DOG_STAR, "description.VALUE1",
                      {"entry": 0, "status": "unbound", "before": 30, "after": None,
                       "unbound": "문장에 그 빈칸이 없다", "expressions": expressions}),
                 manual_note(0, CAT_STAR, "description.VALUE1", "unbound", unbound="문장에 그 빈칸이 없다",
                             expressions=expressions)]
        built = self.build(notes, meanings=[meaning_entry()], manual_values=[manual_entry(target=CAT_STAR)])
        self.assertEqual(built["meanings"]["unbound"], [
            {"entry": 0, "target": DOG_STAR, "part": "description.VALUE1", "before": 30,
             "reason": "문장에 그 빈칸이 없다", "expressions": expressions}])
        self.assertEqual(built["manualValues"]["unbound"], [
            {"entry": 0, "target": CAT_STAR, "part": "description.VALUE1", "value": 30,
             "reason": "문장에 그 빈칸이 없다", "changes": [], "expressions": expressions}])
        markdown = report.markdown(built)
        self.assertIn("30", markdown)
        self.assertIn("card.value1 = 35", markdown)

    def test_a_meaning_line_no_note_names_is_unused_only_on_a_full_run(self):
        """한 번도 Note 에 나오지 않은 뜻 줄은 전체를 돌렸을 때만 쓰이지 않은 줄로 나온다"""
        notes = [Note("meaning", DOG_STAR, "description.VALUE1",
                      {"entry": 0, "status": "seen", "before": 30, "after": 30, "unbound": None}),
                 Note("missingBrawler", CAT, "", {"reason": "No characters row for brawler 16000001"})]
        lines = [meaning_entry(), meaning_entry(target=23000099, buffy=True)]
        built = self.build(notes, documents=[{"brawlStarsId": DOG}], meanings=lines)
        self.assertEqual(built["meanings"]["unused"], [
            {"entry": 1, "target": 23000099, "placeholder": "VALUE1", "buffy": True}])
        self.assertEqual(built["missing"]["brawlers"], [
            {"target": CAT, "part": "", "reason": "No characters row for brawler 16000001"}])
        narrowed = self.build(notes[:1], documents=[{"brawlStarsId": DOG}], meanings=lines)
        self.assertEqual(narrowed["meanings"]["unused"], [])

    def test_a_screen_record_is_a_candidate_when_the_computed_value_matches_it(self):
        """채워지지 않은 화면 기록은 계산값이 같으면 후보, 다르면 계산값과 함께 채워지지 않은 것으로 나온다"""
        cooldown = "description.card.accessory.cooldown"
        notes = [screen_note("screenUnfilled", "a", DOG_GADGET, cooldown, 12, None),
                 screen_note("screenUnfilled", "b", CAT_GADGET, cooldown, 15, None),
                 screen_note("screenUnfilled", "c", DOG, "attack.figures.TID_STAT_HEAL", 1600, None),
                 screen_note("screenUnfilled", "d", DOG, "health", 6000, None),
                 screen_note("screenUnfilled", "e", DOG, "movementSpeed", "보통", None),
                 screen_note("screenUnfilled", "f", CAT, "movementSpeed", "보통", None),
                 screen_note("screenUnfilled", "g", DOG, "speedPercent", 20, None),
                 screen_note("screenUnfilled", "h", CAT_GADGET, "description.card.x", 3, None),
                 basis(CAT_GADGET, "description.card.x", "placeholder", "gadget", "unknown", words=[CARD]),
                 Note("unknownPlaceholder", CAT_GADGET, "description.card.x",
                      {"expression": "card.x", "computed": None, "words": [CARD],
                       "reason": "No rule for word x at cards"}),
                 basis(DOG_GADGET, cooldown, "placeholder", "gadget", "unknown", computed=12,
                       words=[CARD, ACCESSORY, COOLDOWN]),
                 unknown(DOG_GADGET, cooldown, "card.accessory.cooldown", 12, [CARD, ACCESSORY, COOLDOWN]),
                 basis(CAT_GADGET, cooldown, "placeholder", "gadget", "unknown", computed=16,
                       words=[CARD, ACCESSORY, COOLDOWN]),
                 unknown(CAT_GADGET, cooldown, "card.accessory.cooldown", 16, [CARD, ACCESSORY, COOLDOWN]),
                 basis(DOG, "attack.figures.TID_STAT_HEAL", "figure", "attack", "unknown"),
                 basis(DOG, "health", "figure", "brawler", "unknown", "health", 6000),
                 basis(DOG, "movementSpeed", "figure", "brawler", "unknown", "class:movementSpeed",
                       {"ko": "보통", "en": "NORMAL"}, class_=2, position="between"),
                 basis(CAT, "movementSpeed", "figure", "brawler", "unknown", "class:movementSpeed",
                       {"ko": "빠름", "en": "FAST"}, class_=3, position="baseline")]
        records = {"a": record("a", DOG_GADGET, cooldown, 12, "69.9"), "b": record("b", CAT_GADGET, cooldown, 15),
                   "c": record("c", DOG, "attack.figures.TID_STAT_HEAL", 1600), "d": record("d", DOG, "health", 6000),
                   "e": record("e", DOG, "movementSpeed", "보통"), "f": record("f", CAT, "movementSpeed", "보통"),
                   "g": record("g", DOG, "speedPercent", 20), "h": record("h", CAT_GADGET, "description.card.x", 3)}
        built = self.build(notes, screens=records)
        screens = built["screens"]
        words = [CARD, ACCESSORY, COOLDOWN]
        no_rule = {"of": None, "rule": None, "class": None, "position": None, "words": [], "expression": None,
                   "reason": None}
        held = {"of": "placeholder", "words": words, "expression": "card.accessory.cooldown", "reason": "No evidence"}
        self.assertEqual(screens["candidates"], [
            {"screen": "a", "target": DOG_GADGET, "part": cooldown, "seen": 12, "computed": 12, "gameVersion": "69.9",
             **no_rule, **held},
            {"screen": "d", "target": DOG, "part": "health", "seen": 6000, "computed": 6000, "gameVersion": VERSION,
             **no_rule, "of": "figure", "rule": "health"},
            {"screen": "e", "target": DOG, "part": "movementSpeed", "seen": "보통", "computed": "보통",
             "gameVersion": VERSION, **no_rule, "of": "figure", "rule": "class:movementSpeed", "class": 2,
             "position": "between"}])
        self.assertEqual(screens["unfilled"], [
            {"screen": "b", "target": CAT_GADGET, "part": cooldown, "seen": 15, "computed": 16, "gameVersion": VERSION,
             **no_rule, **held},
            {"screen": "c", "target": DOG, "part": "attack.figures.TID_STAT_HEAL", "seen": 1600, "computed": None,
             "gameVersion": VERSION, **no_rule, "of": "figure"},
            {"screen": "f", "target": CAT, "part": "movementSpeed", "seen": "보통", "computed": "빠름",
             "gameVersion": VERSION, **no_rule, "of": "figure", "rule": "class:movementSpeed", "class": 3,
             "position": "baseline"},
            {"screen": "g", "target": DOG, "part": "speedPercent", "seen": 20, "computed": None,
             "gameVersion": VERSION, **no_rule},
            {"screen": "h", "target": CAT_GADGET, "part": "description.card.x", "seen": 3, "computed": None,
             "gameVersion": VERSION, **no_rule, "of": "placeholder", "words": [CARD], "expression": "card.x",
             "reason": "No rule for word x at cards"}])
        markdown = report.markdown(built)
        self.assertIn("| 기록 | 대상 | 자리 | 화면 | 계산값 | 버전 | 근거를 적을 곳 |", markdown)
        self.assertIn("| e | 16000000 개 | movementSpeed | 보통 | 보통 | 70.1 | "
                      "figures.json class:movementSpeed classes.2.between |", markdown)
        self.assertIn("| d | 16000000 개 | health | 6000 | 6000 | 70.1 | figures.json health |", markdown)
        self.assertIn("| b | 23000020 할퀴기 | description.card.accessory.cooldown | 15 | 16 | 70.1 | "
                      "words.json cards.accessory (hop) |", markdown)
        self.assertIn("| c | 16000000 개 | attack.figures.TID_STAT_HEAL | 1600 | ? | 70.1 | manual-values.json |",
                      markdown)
        self.assertIn("| g | 16000000 개 | speedPercent | 20 | ? | 70.1 | meanings.json·manual-values.json |",
                      markdown)
        self.assertIn("| h | 23000020 할퀴기 | description.card.x | 3 | ? | 70.1 | "
                      "words.json 에 규칙을 더한다: No rule for word x at cards |", markdown)
        self.assertIn("| a | 23000010 숨기 | description.card.accessory.cooldown | 12 | 12 | 69.9 | "
                      "words.json cards.accessory (hop) |", markdown)

    def test_the_evidence_of_a_figure_place_no_rule_reads_goes_to_manual_values(self):
        """읽는 규칙이 없는 수치 자리의 근거를 적을 곳은 manual-values.json 이다"""
        hyper_charge = 23000012
        notes = [screen_note("screenUnfilled", "heal", DOG, "attack.figures.TID_STAT_HEAL", 1600, None),
                 screen_note("screenUnfilled", "time", hyper_charge, "duration", 5, None),
                 screen_note("screenUnfilled", "value", DOG_STAR, "description.VALUE1", 30, None),
                 screen_note("screenUnfilled", "name", DOG_STAR, "description.time", 3, None),
                 basis(DOG, "attack.figures.TID_STAT_HEAL", "figure", "attack", "unknown"),
                 basis(hyper_charge, "duration", "figure", "hyperCharge", "unknown"),
                 basis(DOG_STAR, "description.VALUE1", "placeholder", "starPower", "unknown"),
                 basis(DOG_STAR, "description.time", "placeholder", "starPower", "unknown")]
        records = {"heal": record("heal", DOG, "attack.figures.TID_STAT_HEAL", 1600),
                   "time": record("time", hyper_charge, "duration", 5),
                   "value": record("value", DOG_STAR, "description.VALUE1", 30),
                   "name": record("name", DOG_STAR, "description.time", 3)}
        built = self.build(notes, screens=records)
        self.assertEqual([(entry["screen"], entry["of"]) for entry in built["screens"]["unfilled"]],
                         [("heal", "figure"), ("time", "figure"), ("value", "placeholder"), ("name", "placeholder")])
        markdown = report.markdown(built)
        self.assertIn("| heal | 16000000 개 | attack.figures.TID_STAT_HEAL | 1600 | ? | 70.1 | manual-values.json |",
                      markdown)
        self.assertIn("| time | 23000012 | duration | 5 | ? | 70.1 | manual-values.json |", markdown)
        self.assertIn("| value | 23000011 물기 | description.VALUE1 | 30 | ? | 70.1 | "
                      "meanings.json·manual-values.json |", markdown)
        self.assertIn("| name | 23000011 물기 | description.time | 3 | ? | 70.1 | "
                      "meanings.json·manual-values.json |", markdown)

    def test_a_screen_record_whose_target_is_in_no_document_is_unused(self):
        """대상이 어느 문서에도 없는 화면 기록은 쓰이지 않은 것으로 나온다"""
        documents = [{"brawlStarsId": DOG, "gadgets": [{"brawlStarsId": DOG_GADGET}], "starPowers": [],
                      "hyperCharge": {"brawlStarsId": 23000012}},
                     {"brawlStarsId": CAT, "gadgets": [], "starPowers": [{"brawlStarsId": CAT_STAR}],
                      "hyperCharge": None}]
        records = {"dog": record("dog", DOG, "health", 6000), "gadget": record("gadget", DOG_GADGET, "cooldown", 16),
                   "hyper": record("hyper", 23000012, "speedPercent", 20),
                   "star": record("star", CAT_STAR, "description.VALUE1", 30),
                   "typo": record("typo", 23000999, "cooldown", 12, "69.9"),
                   "gone": record("gone", CAT_GADGET, "cooldown", 8)}
        built = self.build([screen_note("screenMismatch", "dog", DOG, "health", 6000, 5000)], documents=documents,
                           screens=records)
        self.assertEqual(built["screens"]["unused"], [
            {"screen": "typo", "target": 23000999, "part": "cooldown", "seen": 12, "gameVersion": "69.9"},
            {"screen": "gone", "target": CAT_GADGET, "part": "cooldown", "seen": 8, "gameVersion": VERSION}])
        headings = [line for line in report.markdown(built).splitlines() if line.startswith("## ")]
        self.assertEqual(headings[:3], ["## 어긋난 화면 기록", "## 어느 문서도 견주지 않은 화면 기록",
                                        "## 모양이 틀린 문서"])
        self.assertIn("| gone | 23000020 할퀴기 | cooldown | 8 | 70.1 |", report.markdown(built))

    def test_a_narrowed_run_does_not_list_unused_screen_records(self):
        """좁혀서 돌리면 쓰이지 않은 화면 기록을 싣지 않는다"""
        records = {"cat": record("cat", CAT, "health", 5600), "typo": record("typo", 23000999, "cooldown", 12)}
        built = self.build([], documents=[{"brawlStarsId": DOG}], screens=records)
        self.assertEqual(built["scope"], {"registered": 2, "built": 1})
        self.assertEqual(built["screens"]["unused"], [])

    def test_each_figure_rule_has_the_least_and_the_greatest_number_it_computed(self):
        """수치 규칙마다 계산한 수의 최소·최대가 나오고, 단계 낱말처럼 수가 아닌 값은 빠진다"""
        damage = "figure:attack:TID_STAT_DAMAGE"
        notes = [basis(DOG, "attack.figures.TID_STAT_DAMAGE", "figure", "attack", "computed", damage, 2160),
                 basis(CAT, "attack.figures.TID_STAT_DAMAGE", "figure", "attack", "unknown", damage, 4000),
                 basis(BIRD, "attack.figures.TID_STAT_DAMAGE", "figure", "attack", "unknown", damage, None),
                 basis(DOG, "movementSpeed", "figure", "brawler", "computed", "class:movementSpeed",
                       {"ko": "보통", "en": "NORMAL"}),
                 basis(DOG, "attack.figures.TID_STAT_HEAL", "figure", "attack", "seen", None, 1600)]
        built = self.build(notes)
        self.assertEqual(built["figureRules"], {
            "class:movementSpeed": {"seen": 0, "computed": 1, "unknown": 0, "minimum": None, "maximum": None},
            damage: {"seen": 0, "computed": 1, "unknown": 2, "minimum": 2160, "maximum": 4000}})
        markdown = report.markdown(built)
        self.assertIn("| 규칙 | seen 대상 수 | computed 대상 수 | unknown 대상 수 | 계산한 수의 최소 | 계산한 수의 최대 |",
                      markdown)
        self.assertIn(f"| {damage} | 0 | 1 | 2 | 2160 | 4000 |", markdown)
        self.assertIn("| class:movementSpeed | 0 | 1 | 0 |  |  |", markdown)

    def test_items_whose_names_differ_are_in_the_first_group_of_the_markdown(self):
        """이름이 다른 아이템은 report.md 의 맨 위 묶음에 나온다"""
        notes = [Note("renamedItem", DOG_GADGET, "name", {"registered": "HIDE", "game": "TAKE COVER"}),
                 Note("missingSentence", CAT_STAR, "description", {"tid": "TID_CAT_STAR_DESC", "language": "ko"}),
                 basis(DOG, "health", "figure", "brawler", "computed", "health", 6000)]
        headings = [line for line in report.markdown(self.build(notes)).splitlines() if line.startswith("## ")]
        self.assertLess(headings.index("## 이름이 다른 아이템"), headings.index("## 근거 등급별 수"))
        self.assertLess(headings.index("## 문장을 찾지 못한 항목"), headings.index("## 이름이 다른 아이템"))

    def test_a_column_that_unbinds_more_than_five_manual_values_is_listed(self):
        """수동 값을 다섯 넘게 푼 열이 나온다"""
        notes = [manual_note(index, DOG_STAR, f"description.VALUE{index}", "unbound", unbound="differ",
                             changes=[f"skills[Row{index}].Damage 1 → 2", f"skills[Row{index}].Damage 3 → 4",
                                      f"cards[Card{index}] 없어짐"]
                             + ([f"cards[Card.{index}].Value 5 → 6"] if index < 5 else []))
                 for index in range(6)]
        self.assertEqual(self.build(notes)["columnsUnbindingMany"], [{"column": "skills.Damage", "count": 6}])

    def test_the_markdown_puts_mismatched_screens_first_and_leaves_out_empty_sections(self):
        """report.md 는 어긋난 화면 기록을 맨 위에 두고 빈 갈래는 제목째 뺀다"""
        notes = [screen_note("screenMismatch", "dog-health", DOG, "health", 6600, 6000),
                 basis(DOG, "health", "figure", "brawler", "computed", "health"),
                 unknown(CAT_GADGET, "description.card.accessory.cooldown", "card.accessory.cooldown", 16,
                         [CARD, ACCESSORY, COOLDOWN])]
        markdown = report.markdown(self.build(notes, documents=[{"brawlStarsId": DOG}], who=registered()[:1]))
        headings = [line for line in markdown.splitlines() if line.startswith("## ")]
        self.assertEqual(headings[0], "## 어긋난 화면 기록")
        self.assertIn("## 모양이 틀린 문서", headings)
        self.assertLess(headings.index("## 근거 등급별 수"), headings.index("## 찍을 화면"))
        self.assertNotIn("## 이름이 다른 아이템", headings)
        self.assertIn("| dog-health | 16000000 개 | health | 6600 | 6000 |", markdown)

    def test_the_markdown_names_each_target_and_sums_up_long_lists(self):
        """report.md 는 대상에 등록된 이름을 붙이고, 모르는 빈칸은 요약하고, 긴 표는 앞의 쉰 줄만 싣는다"""
        nameless = registered()[1]._replace(item_names={CAT_GADGET: {"en": "SCRATCH"}})
        notes = [Note("unknownPlaceholder", DOG_GADGET, f"description.card.x{index}",
                      {"expression": f"card.x{index}", "computed": None, "words": [CARD],
                       "reason": f"No rule for word x{index % 25} at cards"}) for index in range(60)]
        notes += [unknown(CAT_STAR, "description.VALUE1", None, None, []),
                  Note("unknownTag", CAT_GADGET, "description", {"language": "en", "text": "<b>"}),
                  Note("unknownTag", 23000099, "description", {"language": "en", "text": "<i>"})]
        notes += [Note("renamedItem", DOG_GADGET, "name", {"registered": f"HIDE {index}", "game": "TAKE COVER"})
                  for index in range(53)]
        built = self.build(notes, who=[registered()[0], nameless])
        self.assertEqual(len(built["unknownPlaceholders"]), 61)
        markdown = report.markdown(json.loads(json.dumps(built, ensure_ascii=False)))
        self.assertIn("| 식 | 60 |\n| VALUE·이름 꼴 | 1 |", markdown)
        reasons = markdown.split("## 식 빈칸을 막는 이유")[1].split("\n\n")[1].splitlines()
        self.assertEqual(len(reasons), 2 + 20)
        self.assertEqual(reasons[2], "| No rule for word x0 at cards | 3 |")
        self.assertIn("그 밖 5줄은 report.json 에 있다", markdown)
        self.assertNotIn("card.x59", markdown)
        self.assertIn("| 23000020 SCRATCH | description | en | <b> |", markdown)
        self.assertIn("| 23000099 | description | en | <i> |", markdown)
        renamed = markdown.split("## 이름이 다른 아이템")[1].split("\n## ")[0]
        self.assertEqual(renamed.count("| 23000010 숨기 |"), 50)
        self.assertIn("그 밖 3줄은 report.json 에 있다", renamed)


if __name__ == "__main__":
    unittest.main()
