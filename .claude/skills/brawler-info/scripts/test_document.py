import copy
import tempfile
import unittest
from pathlib import Path

import document
import tables
import texts
import validation
from expression import Words
from figures import FigureRules
from fixtures import write_tables
from registered import Registered

VERSION = "70.1"
DOG = 16000000
ATTACK, SUPER, GADGET, STAR_POWER, HYPER_CHARGE, CAT_GADGET = range(23000000, 23000006)
STAR_SENTENCE = "Adds <c00cc00><VALUE1>%</c> damage."
WORDS = Words({
    "roots": [{"word": "card", "row": "card", "evidence": ["s"]}, {"word": "buddy", "row": "buddy", "evidence": ["s"]}],
    "hops": [{"table": "cards", "word": "accessory", "column": "Skill", "to": "accessories", "evidence": []}],
    "aliases": [{"table": "cards", "word": "value1", "column": "Value", "evidence": ["s"]}],
})
RULES = {"health": {"evidence": {"base": ["s"], "buffy": []}},
         "figure:attack:TID_STAT_DAMAGE": {"evidence": {"base": ["s"], "buffy": []}},
         "cooldown:accessory": {"evidence": {"base": ["s"], "buffy": ["s"]}},
         "speedPercent": {"evidence": {"base": ["s"], "buffy": []}}}


def base_tables():
    """A brawler (Dog) with an attack, a super, a gadget, a star power and a hyper charge, each item with a buddy
    row, and another brawler (Cat) with a gadget of its own."""
    return {
        "characters": [{"Name": "Dog", "TID": "TID_DOG", "Hitpoints": "3000", "Speed": "720",
                        "OverchargeSpeedPercent": "20", "OverchargeDamagePercent": "5",
                        "OverchargeShieldPercent": "5"},
                       {"Name": "Cat", "TID": "TID_CAT", "Hitpoints": "2800", "Speed": "720"}],
        "cards": [{"Name": "Dog_abi", "Target": "Dog", "MetaType": "2", "Skill": "Dog_Attack", "TID": "TID_DOG_ABI",
                   "PowerNumberTID": "TID_STAT_DAMAGE", "PowerNumber2TID": "", "PowerNumber3TID": "",
                   "PowerNumber4TID": "", "Buddies": ""},
                  {"Name": "Dog_ulti", "Target": "Dog", "MetaType": "3", "Skill": "Dog_Super", "TID": "TID_DOG_ULTI",
                   "PowerNumberTID": "TID_STAT_SHIELD"},
                  {"Name": "Dog_Cover", "Target": "Dog", "MetaType": "5", "Skill": "Dog_Cover", "Value": "3",
                   "TID": "TID_DOG_COVER", "Buddies": "Dog_Gadget"},
                  {"Name": "Dog_unique", "Target": "Dog", "MetaType": "4", "Value": "30", "TID": "TID_DOG_UNIQUE",
                   "Buddies": "Dog_Star"},
                  {"Name": "Dog_overcharge", "Target": "Dog", "MetaType": "6", "TID": "TID_DOG_OVERCHARGE",
                   "Buddies": "Dog_Overcharge"},
                  {"Name": "Cat_Cover", "Target": "Cat", "MetaType": "5", "Skill": "Dog_Cover",
                   "TID": "TID_CAT_COVER"}],
        "skills": [{"Name": "Dog_Attack", "Damage": "1000", "NumBulletsInOneAttack": "1", "ActiveTime": "100",
                    "MsBetweenAttacks": "500", "RechargeTime": "1600", "CastingRange": "27", "Projectiles": "",
                    "AttackPattern": "", "PercentDamage": ""},
                   {"Name": "Dog_Super", "Damage": "", "Projectiles": "Dog_Bubble"}],
        "projectiles_logic": [{"Name": "Dog_Bubble", "ConsumableShield": "2600"}],
        "accessories": [{"Name": "Dog_Cover", "Cooldown": "320"}, {"Name": "Dog_Cover_Buffy", "Cooldown": "400"}],
        "area_effects_logic": [], "status_effects_logic": [], "traits": [], "items_logic": [], "components_logic": [],
        "buddies": [{"Name": "Dog_Gadget", "Accessory": "Dog_Cover_Buffy", "Value": "45",
                     "DescriptionTID": "TID_DOG_GADGET_BUFFY_DESC", "DifferenceTID": "TID_DOG_GADGET_BUFFY_DIFF"},
                    {"Name": "Dog_Star", "DescriptionTID": "TID_DOG_STAR_BUFFY_DESC",
                     "DifferenceTID": "TID_DOG_STAR_BUFFY_DIFF"},
                    {"Name": "Dog_Overcharge", "DescriptionTID": "TID_DOG_OVERCHARGE_BUFFY_DESC",
                     "DifferenceTID": "TID_DOG_OVERCHARGE_BUFFY_DIFF"}],
    }


def base_texts():
    return {
        "texts": {"TID_DOG_DESC": "Dog is a good dog.", "TID_DOG_ABI": "BARK", "TID_DOG_ABI_DESC": "Barks at foes.",
                  "TID_DOG_ULTI": "HUG", "TID_DOG_ULTI_DESC": "Hugs a friend.", "TID_DOG_COVER": "TAKE COVER",
                  "TID_DOG_COVER_DESC": "Throws <c00cc00><!card.value1></c> bags.",
                  "TID_DOG_GADGET_BUFFY_DESC": "Throws <c00cc00><!buddy.value></c> bags.",
                  "TID_DOG_GADGET_BUFFY_DIFF": "Throws more bags.", "TID_DOG_UNIQUE": "BITE",
                  "TID_DOG_UNIQUE_DESC": STAR_SENTENCE,
                  "TID_DOG_STAR_BUFFY_DESC": "Adds <c00cc00><!card.value1>%</c> damage and speed.",
                  "TID_DOG_STAR_BUFFY_DIFF": "Adds speed.", "TID_DOG_OVERCHARGE": "ZOOM",
                  "TID_DOG_OVERCHARGE_DESC": "Runs fast.", "TID_DOG_OVERCHARGE_BUFFY_DESC": "Runs faster.",
                  "TID_DOG_OVERCHARGE_BUFFY_DIFF": "Faster.", "TID_STAT_DAMAGE": "Damage", "TID_STAT_SHIELD": "Shield",
                  "TID_STAT_HEAL": "Heal", "TID_HERO_INFO_ATTACK_SPEED": "Reload speed",
                  "TID_HERO_INFO_ATTACK_RANGE": "Range"},
        "kr": {"TID_DOG_DESC": "착한 개입니다.", "TID_DOG_ABI": "멍멍", "TID_DOG_ABI_DESC": "적에게 짖습니다.",
               "TID_DOG_ULTI": "포옹", "TID_DOG_ULTI_DESC": "친구를 안아 줍니다.",
               "TID_DOG_COVER_DESC": "자루 <c00cc00><!card.value1></c>개를 던집니다.",
               "TID_DOG_GADGET_BUFFY_DESC": "자루 <c00cc00><!buddy.value></c>개를 던집니다.",
               "TID_DOG_GADGET_BUFFY_DIFF": "자루를 더 던집니다.",
               "TID_DOG_UNIQUE_DESC": "피해량이 <c00cc00><VALUE1>%</c> 늘어납니다.",
               "TID_DOG_STAR_BUFFY_DESC": "피해량과 속도가 <c00cc00><!card.value1>%</c> 늘어납니다.",
               "TID_DOG_STAR_BUFFY_DIFF": "속도가 늘어납니다.", "TID_DOG_OVERCHARGE_DESC": "빨리 달립니다.",
               "TID_DOG_OVERCHARGE_BUFFY_DESC": "더 빨리 달립니다.", "TID_DOG_OVERCHARGE_BUFFY_DIFF": "더 빠릅니다.",
               "TID_STAT_DAMAGE": "피해량", "TID_STAT_SHIELD": "보호막", "TID_STAT_HEAL": "치유량",
               "TID_HERO_INFO_ATTACK_SPEED": "재장전 속도", "TID_HERO_INFO_ATTACK_RANGE": "사정거리"},
    }


def registered(**changes):
    values = {"brawler_id": DOG, "name": {"en": "Dog", "ko": "개"}, "gadget_ids": [GADGET],
              "star_power_ids": [STAR_POWER], "hyper_charge_id": HYPER_CHARGE,
              "buffy_types": {"GADGET", "STAR_POWER", "HYPER_CHARGE"},
              "item_names": {GADGET: {"en": "Hide Away", "ko": "숨기"}, STAR_POWER: {"en": "Bite"}}}
    return Registered(**{**values, **changes})


def manual(**changes):
    return {"target": STAR_POWER, "buffy": False, "part": "description.VALUE1", "value": 30, "gameVersion": VERSION,
            "template": STAR_SENTENCE, "column": None, "evidence": ["s"], **changes}


def meaning(**changes):
    return {"target": STAR_POWER, "buffy": False, "placeholder": "VALUE1", "expression": "card.value",
            "template": STAR_SENTENCE, "gameVersion": VERSION, "value": 30, "evidence": ["s"], **changes}


def screen(**changes):
    return {"id": "r", "date": "2026-11-28", "gameVersion": VERSION, "target": GADGET, "buffy": False,
            "part": "cooldown", "value": 16, "note": "", **changes}


def notes_of(notes, type_):
    return [note for note in notes if note.type == type_]


def placeholders_of(sentence):
    return [segment["placeholder"] for segments in sentence["segments"].values() for segment in segments
            if "placeholder" in segment]


class BuildTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def build(self, who=None, edit=None, edit_texts=None, **changes):
        """The document and notes of the base data after edit(table rows) and edit_texts(texts) change a copy."""
        rows, sentences = copy.deepcopy(base_tables()), copy.deepcopy(base_texts())
        if edit is not None:
            edit(rows)
        if edit_texts is not None:
            edit_texts(sentences)
        folder = Path(self.tmp.name) / f"data{len(list(Path(self.tmp.name).iterdir()))}"
        write_tables(folder, rows, sentences)
        values = {"tables": tables.load(folder), "texts": texts.load(folder), "words": WORDS,
                  "figure_rules": FigureRules(RULES), "meanings": [], "manual_values": [], "screens": {},
                  "game_version": VERSION, "entry_data": lambda version: None}
        source = document.Source(**{**values, **changes})
        return document.build(who or registered(), source)

    def test_a_document_has_the_four_outer_keys_and_passes_validate(self):
        """겉의 네 키가 있고 validate 가 빈 목록을 돌려준다"""
        built, notes = self.build()
        self.assertEqual(list(built), ["brawlStarsId", "documentVersion", "gameVersion", "level", "description",
                                       "health", "movementSpeed", "attack", "super", "gadgets", "starPowers",
                                       "hyperCharge"])
        self.assertEqual([built[key] for key in ("brawlStarsId", "documentVersion", "gameVersion", "level")],
                         [DOG, 1, VERSION, 11])
        self.assertEqual(validation.validate(built), [])
        self.assertEqual(built["description"], {"segments": {"ko": [{"text": "착한 개입니다."}],
                                                             "en": [{"text": "Dog is a good dog."}]}, "values": {}})
        self.assertEqual((built["health"], built["movementSpeed"]), (6000, None))
        self.assertEqual(built["attack"]["name"], {"ko": "멍멍", "en": "BARK"})
        self.assertEqual(built["attack"]["figures"], [
            {"name": {"ko": "피해량", "en": "Damage"}, "value": 2000},
            {"name": {"ko": "재장전 속도", "en": "Reload speed"}, "value": None},
            {"name": {"ko": "사정거리", "en": "Range"}, "value": None}])
        self.assertEqual(built["super"]["figures"], [{"name": {"ko": "보호막", "en": "Shield"}, "value": None}])
        hyper_charge = built["hyperCharge"]
        self.assertEqual([hyper_charge[key] for key in ("brawlStarsId", "duration", "speedPercent", "damagePercent",
                                                         "shieldPercent")], [HYPER_CHARGE, None, 20, None, None])
        self.assertEqual(hyper_charge["buffy"]["duration"], None)
        self.assertEqual(notes_of(notes, "renamedItem"), [
            document.Note("renamedItem", GADGET, "name", {"registered": "Hide Away", "game": "TAKE COVER"})])
        self.assertIn(document.Note("basis", DOG, "attack.figures.TID_STAT_DAMAGE",
                                    {"of": "figure", "type": "attack", "basis": "computed",
                                     "rule": "figure:attack:TID_STAT_DAMAGE", "class": None, "position": None,
                                     "computed": 2000}), notes)
        self.assertIn(document.Note("basis", GADGET, "description.card.value1", {
            "of": "placeholder", "type": "gadget", "basis": "computed", "rule": None,
            "words": [{"table": None, "word": "card", "type": "root", "evidence": True},
                      {"table": "cards", "word": "value1", "type": "alias", "evidence": True}], "computed": 3}), notes)
        self.assertIn(document.Note("basis", STAR_POWER, "description.VALUE1", {
            "of": "placeholder", "type": "starPower", "basis": "unknown", "rule": None, "words": [],
            "computed": None}), notes)

    def test_names_that_differ_only_in_apostrophes_or_spaces_are_the_same_name(self):
        """아포스트로피(' 와 ’)와 앞뒤·겹친 공백만 다른 이름은 같은 이름으로 본다"""
        def edit_texts(sentences):
            sentences["texts"]["TID_DOG_COVER"] = " Dog’s  Cover "
        same = registered(item_names={GADGET: {"en": "DOG'S COVER"}})
        _, notes = self.build(who=same, edit_texts=edit_texts)
        self.assertEqual(notes_of(notes, "renamedItem"), [])
        other = registered(item_names={GADGET: {"en": "DOGS COVER"}})
        _, notes = self.build(who=other, edit_texts=edit_texts)
        self.assertEqual(notes_of(notes, "renamedItem"), [
            document.Note("renamedItem", GADGET, "name", {"registered": "DOGS COVER", "game": " Dog’s  Cover "})])

    def test_a_placeholder_is_one_value_whatever_order_the_languages_write_it_in(self):
        """빈칸은 언어가 달라도 같은 표기의 값 하나를 본다"""
        def edit_texts(sentences):
            sentences["texts"]["TID_DOG_UNIQUE_DESC"] = "Adds <VALUE1>% for <VALUE2> sec."
            sentences["kr"]["TID_DOG_UNIQUE_DESC"] = "<VALUE2>초 동안 <VALUE1>% 늘어납니다."
        built, notes = self.build(edit_texts=edit_texts)
        description = built["starPowers"][0]["description"]
        self.assertEqual(sorted(description["values"]), ["VALUE1", "VALUE2"])
        self.assertEqual(placeholders_of(description), ["VALUE2", "VALUE1", "VALUE1", "VALUE2"])
        self.assertEqual(notes_of(notes, "placeholderMismatch"), [])
        self.assertEqual([note.part for note in notes_of(notes, "basis")
                          if note.target == STAR_POWER and note.part.startswith("description.")],
                         ["description.VALUE2", "description.VALUE1"])

    def test_a_placeholder_in_one_language_only_is_in_values_with_a_note(self):
        """한 언어의 문장에만 있는 빈칸도 values 에 있고 Note 가 남는다"""
        built, notes = self.build(edit_texts=lambda sentences: sentences["texts"].update(
            TID_DOG_UNIQUE_DESC="Adds <VALUE1>% for <VALUE2> sec."))
        self.assertEqual(built["starPowers"][0]["description"]["values"], {"VALUE1": None, "VALUE2": None})
        self.assertEqual(notes_of(notes, "placeholderMismatch"), [document.Note(
            "placeholderMismatch", STAR_POWER, "description", {"ko": ["VALUE1"], "en": ["VALUE1", "VALUE2"]})])

    def test_an_expression_with_a_word_without_evidence_is_null_and_its_value_is_in_a_note(self):
        """근거 없는 낱말이 든 식의 값은 null 이고 계산값이 Note 에 남는다"""
        built, notes = self.build(edit_texts=lambda sentences: sentences["texts"].update(
            TID_DOG_COVER_DESC="Waits <!card.accessory.cooldown> ticks."))
        values = built["gadgets"][0]["description"]["values"]
        self.assertEqual(values, {"card.value1": 3, "card.accessory.cooldown": None})
        [unknown] = [note for note in notes_of(notes, "unknownPlaceholder") if note.target == GADGET]
        self.assertEqual(unknown[:3], ("unknownPlaceholder", GADGET, "description.card.accessory.cooldown"))
        self.assertEqual((unknown.detail["expression"], unknown.detail["computed"]), ("card.accessory.cooldown", 320))
        self.assertEqual(unknown.detail["words"], [
            {"table": None, "word": "card", "type": "root", "evidence": True},
            {"table": "cards", "word": "accessory", "type": "hop", "evidence": False},
            {"table": "accessories", "word": "cooldown", "type": "column", "evidence": False}])
        self.assertEqual([note for note in notes_of(notes, "columnWord") if note.part.startswith("description.")], [])

    def test_an_item_without_its_buffy_type_registered_has_no_buffy(self):
        """버피 유형이 등록되지 않은 아이템에는 buffy 가 없다"""
        built, _ = self.build(registered(buffy_types={"GADGET"}))
        self.assertIn("buffy", built["gadgets"][0])
        self.assertNotIn("buffy", built["starPowers"][0])
        self.assertNotIn("buffy", built["hyperCharge"])
        self.assertEqual(validation.validate(built), [])
        unregistered, _ = self.build(registered(buffy_types=set()))
        self.assertNotIn("buffy", unregistered["gadgets"][0])

    def test_an_item_whose_buddy_row_is_missing_has_no_buffy_and_a_note(self):
        built, notes = self.build(edit=lambda rows: rows["buddies"].pop(1))
        self.assertNotIn("buffy", built["starPowers"][0])
        self.assertEqual([note[:3] for note in notes_of(notes, "missingBuffy")],
                         [("missingBuffy", STAR_POWER, "buffy")])

    def test_the_base_sentence_and_the_buffy_sentence_keep_their_values_apart(self):
        """기본 문장의 값과 버피 문장의 값은 따로 담긴다"""
        built, notes = self.build()
        gadget = built["gadgets"][0]
        self.assertEqual(gadget["description"]["values"], {"card.value1": 3})
        self.assertEqual(gadget["buffy"]["description"]["values"], {"buddy.value": 45})
        self.assertEqual((gadget["cooldown"], gadget["buffy"]["cooldown"]), (16, 20))
        self.assertEqual(gadget["buffy"]["difference"]["segments"]["en"], [{"text": "Throws more bags."}])
        self.assertIn(document.Note("columnWord", GADGET, "buffy.description.buddy.value",
                                    {"table": "buddies", "word": "value"}), notes)

    def test_a_registered_item_not_in_the_game_data_is_left_out_with_a_note(self):
        """등록됐지만 게임 데이터에 없는 아이템은 빠지고 Note 가 남는다"""
        built, notes = self.build(registered(gadget_ids=[23000099, CAT_GADGET, GADGET], star_power_ids=[GADGET],
                                             hyper_charge_id=STAR_POWER))
        self.assertEqual([item["brawlStarsId"] for item in built["gadgets"]], [GADGET])
        self.assertEqual((built["starPowers"], built["hyperCharge"]), ([], None))
        self.assertEqual([note[:3] for note in notes_of(notes, "missingItem")],
                         [("missingItem", 23000099, "gadgets"), ("missingItem", CAT_GADGET, "gadgets"),
                          ("missingItem", GADGET, "starPowers"), ("missingItem", STAR_POWER, "hyperCharge")])

    def test_a_document_is_none_without_the_brawler_row(self):
        """브롤러 행이 없으면 문서가 None 이고 Note 가 남는다"""
        built, notes = self.build(registered(brawler_id=16000009))
        self.assertIsNone(built)
        self.assertEqual([note[:3] for note in notes], [("missingBrawler", 16000009, "")])

    def test_an_attack_card_that_is_not_in_the_data_is_null_with_a_note(self):
        built, notes = self.build(edit=lambda rows: rows["cards"][0].update(MetaType="7"))
        self.assertIsNone(built["attack"])
        self.assertEqual([note[:3] for note in notes_of(notes, "missingSkill")], [("missingSkill", DOG, "attack")])
        self.assertEqual(validation.validate(built), [])

    def test_a_sentence_with_an_unknown_tag_left_as_text_has_a_note(self):
        """모르는 태그가 글로 남은 문장은 Note 가 남는다"""
        built, notes = self.build(edit_texts=lambda sentences: sentences["kr"].update(
            TID_DOG_DESC="착한 <c<COLOR>>개</c>입니다."))
        self.assertEqual(built["description"]["segments"]["ko"], [{"text": "착한 <c<COLOR>>개입니다."}])
        self.assertEqual(notes_of(notes, "unknownTag"), [document.Note(
            "unknownTag", DOG, "description", {"language": "ko", "text": "착한 <c<COLOR>>개입니다."})])

    def test_chester_prefers_combined_text_and_never_publishes_a_partial_list(self):
        def card(rows):
            rows["cards"][1]["TID"] = "TID_JESTER_ULTI"

        def localized(sentences):
            sentences["texts"]["TID_JESTER_ULTI_DESC"] = "Combined"
            for suffix in ("EXPLOSION", "STUN", "POISON", "AREA", "HEAL"):
                tid = f"TID_JESTER_ULTI_{suffix}"
                for language in ("texts", "kr"):
                    sentences[language][tid] = suffix
                    sentences[language][tid + "_DESC"] = "Effect"
            del sentences["kr"]["TID_JESTER_ULTI_HEAL_DESC"]

        built, notes = self.build(edit=card, edit_texts=localized)
        self.assertEqual(built["super"]["description"]["segments"], {"en": [{"text": "Combined"}]})
        self.assertEqual([n.detail["language"] for n in notes_of(notes, "missingSentence")], ["ko"])

    def test_a_sentence_without_korean_has_no_ko_segments_and_a_note(self):
        """한국어 문장이 없으면 segments 에 ko 가 없고 Note 가 남는다"""
        built, notes = self.build(edit_texts=lambda sentences: sentences["kr"].pop("TID_DOG_UNIQUE_DESC"))
        self.assertEqual(list(built["starPowers"][0]["description"]["segments"]), ["en"])
        self.assertEqual(notes_of(notes, "missingSentence"), [document.Note(
            "missingSentence", STAR_POWER, "description", {"tid": "TID_DOG_UNIQUE_DESC", "language": "ko"})])

    def test_a_sentence_without_english_either_is_empty_segments(self):
        """영어 문장도 없으면 그 항목의 description 은 빈 segments 다"""
        def edit_texts(sentences):
            sentences["kr"].pop("TID_DOG_UNIQUE_DESC")
            sentences["texts"].pop("TID_DOG_UNIQUE_DESC")
        built, notes = self.build(edit_texts=edit_texts)
        self.assertEqual(built["starPowers"][0]["description"], {"segments": {}, "values": {}})
        self.assertEqual(len(notes_of(notes, "missingSentence")), 2)
        self.assertEqual(validation.validate(built), [])

    def test_a_screen_record_of_the_same_version_with_another_value_is_a_mismatch(self):
        """화면 기록과 같은 버전인데 문서의 값이 다르면 Note 가 남는다"""
        screens = {"same": screen(id="same"), "other": screen(id="other", value=15),
                   "cat": screen(id="cat", target=CAT_GADGET, value=1)}
        _, notes = self.build(screens=screens)
        self.assertEqual([note for note in notes if note.type.startswith("screen")], [document.Note(
            "screenMismatch", GADGET, "cooldown", {"screen": "other", "seen": 15, "document": 16})])

    def test_a_screen_record_whose_place_is_null_is_to_be_filled_not_a_mismatch(self):
        """화면 기록이 있는데 문서의 그 자리가 null 이면 어긋난 것이 아니라 채울 것으로 남는다"""
        screens = {"star": screen(id="star", target=STAR_POWER, part="description.VALUE1", value=30),
                   "speed": screen(id="speed", target=DOG, part="movementSpeed", value="보통")}
        _, notes = self.build(screens=screens)
        self.assertEqual([note for note in notes if note.type.startswith("screen")], [
            document.Note("screenUnfilled", STAR_POWER, "description.VALUE1",
                          {"screen": "star", "seen": 30, "document": None}),
            document.Note("screenUnfilled", DOG, "movementSpeed", {"screen": "speed", "seen": "보통",
                                                                   "document": None})])

    def test_a_screen_record_older_than_the_data_is_to_be_seen_again(self):
        """화면 기록의 버전이 데이터보다 옛것이면 다시 볼 것으로 남는다"""
        screens = {"old": screen(id="old", gameVersion="69.0", value=15),
                   "kept": screen(id="kept", gameVersion="69.0", target=DOG, part="health", value=6000)}
        _, notes = self.build(screens=screens)
        self.assertEqual([note for note in notes if note.type.startswith("screen")], [document.Note(
            "screenStale", GADGET, "cooldown", {"screen": "old", "seen": 15, "document": 16})])

    def test_a_word_record_is_compared_with_the_korean_word_of_the_document(self):
        rules = {**RULES, "class:movementSpeed": {"classes": {"2": {
            "baseline": {"evidence": {"base": [], "buffy": []}}, "between": {"evidence": {"base": ["s"], "buffy": []}}}}}}

        def edit(rows):
            rows["client_globals"] = [{"Name": "MOVEMENT_SPEED_CLASSES", "NumberArray": ["600", "665", "750"]}]

        def edit_texts(sentences):
            sentences["kr"]["TID_HERO_INFO_SPEED_2"] = "보통"
            sentences["texts"]["TID_HERO_INFO_SPEED_2"] = "NORMAL"
        screens = {"speed": screen(id="speed", target=DOG, part="movementSpeed", value="보통")}
        built, notes = self.build(edit=edit, edit_texts=edit_texts, figure_rules=FigureRules(rules), screens=screens)
        self.assertEqual(built["movementSpeed"], {"ko": "보통", "en": "NORMAL"})
        self.assertEqual([note for note in notes if note.type.startswith("screen")], [])
        self.assertIn(document.Note("basis", DOG, "movementSpeed", {
            "of": "figure", "type": "brawler", "basis": "computed", "rule": "class:movementSpeed", "class": 2,
            "position": "between", "computed": {"ko": "보통", "en": "NORMAL"}}), notes)

    def test_a_manual_figure_line_the_card_lacks_comes_after_its_lines_and_before_recharge(self):
        """카드에 없는 수치 줄의 수동 값은 카드의 줄 뒤, 재장전 속도 줄 앞에 들어간다"""
        heal = manual(target=DOG, part="attack.figures.TID_STAT_HEAL", value=1600, template=None)
        built, notes = self.build(manual_values=[heal])
        self.assertEqual([(line["name"]["en"], line["value"]) for line in built["attack"]["figures"]],
                         [("Damage", 2000), ("Heal", 1600), ("Reload speed", None), ("Range", None)])
        [used] = notes_of(notes, "manualValue")
        self.assertEqual((used.target, used.part, used.detail["status"], used.detail["redundant"]),
                         (DOG, "attack.figures.TID_STAT_HEAL", "used", False))

    def test_server_patch_overrides_only_the_matching_expression_and_state(self):
        patch = manual(target=STAR_POWER, part="buffy.description.card.value1", buffy=True, value=40,
                       evidence=[], source="patch")
        built, notes = self.build(manual_values=[patch])
        buffy = built["starPowers"][0]["buffy"]["description"]
        self.assertEqual(buffy["values"], {"card.value1": 40})
        self.assertEqual([n.detail["status"] for n in notes_of(notes, "manualValue")], ["used"])
        original, _ = self.build()
        stale, notes = self.build(manual_values=[{**patch, "template": "Old text"}])
        self.assertEqual(stale, original)
        self.assertEqual([n.detail["status"] for n in notes_of(notes, "manualValue")], ["unbound"])

    def test_a_manual_value_comes_before_the_rule_and_says_when_the_rule_gives_the_same(self):
        same = manual(target=GADGET, part="cooldown", value=16, template="Throws <c00cc00><!card.value1></c> bags.")
        built, notes = self.build(manual_values=[same, {**same, "part": "buffy.cooldown", "value": 21}])
        self.assertEqual((built["gadgets"][0]["cooldown"], built["gadgets"][0]["buffy"]["cooldown"]), (16, 21))
        self.assertEqual([(note.part, note.detail["redundant"]) for note in notes_of(notes, "manualValue")],
                         [("cooldown", True), ("buffy.cooldown", False)])

    def test_a_manual_value_of_another_version_without_its_data_is_not_used(self):
        """수동 값을 적을 때의 버전의 데이터가 없으면 그 값을 쓰지 않는다"""
        asked = []
        built, notes = self.build(manual_values=[manual(gameVersion="69.0")],
                                  entry_data=lambda version: asked.append(version))
        self.assertEqual(asked, ["69.0"])
        self.assertEqual(built["starPowers"][0]["description"]["values"], {"VALUE1": None})
        [unbound] = notes_of(notes, "manualValue")
        self.assertEqual(unbound.detail["status"], "unbound")
        self.assertIn("69.0", unbound.detail["unbound"])

    def test_a_value_placeholder_takes_its_meaning_before_its_manual_value(self):
        """VALUE 빈칸은 뜻 줄을 먼저 보고, 뜻 줄이 풀리면 수동 값을 본다"""
        built, notes = self.build(meanings=[meaning()], manual_values=[manual(value=31)])
        self.assertEqual(built["starPowers"][0]["description"]["values"], {"VALUE1": 30})
        self.assertEqual([note.detail["status"] for note in notes_of(notes, "meaning")], ["seen"])
        self.assertEqual([(note.detail["status"], note.detail["unbound"]) for note in notes_of(notes, "manualValue")],
                         [("unbound", document.FILLED_BY_MEANING)])
        unbound, notes = self.build(meanings=[meaning(template="Adds <VALUE1>.")],
                                    manual_values=[manual(value=31)])
        self.assertEqual(unbound["starPowers"][0]["description"]["values"], {"VALUE1": 31})
        self.assertEqual([note.detail["status"] for note in notes_of(notes, "meaning")], ["unbound"])
        self.assertEqual([note.detail["status"] for note in notes_of(notes, "manualValue")], ["used"])

    def test_a_figure_whose_rule_lacks_evidence_is_null_though_it_has_a_value(self):
        """근거 없는 규칙이 낸 수치는 값이 있어도 null 이다"""
        rules = FigureRules({**RULES, "damagePercent": {"evidence": {"base": [], "buffy": []}}})
        built, notes = self.build(figure_rules=rules)
        self.assertIsNone(built["hyperCharge"]["damagePercent"])
        self.assertIn(document.Note("basis", HYPER_CHARGE, "damagePercent", {
            "of": "figure", "type": "hyperCharge", "basis": "unknown", "rule": "damagePercent", "class": None,
            "position": None, "computed": 5}), notes)

    def test_a_meaning_with_a_word_without_evidence_is_null_and_a_changed_value_is_followed(self):
        """근거 없는 낱말이 든 뜻 줄의 값은 null 이고, 식의 값이 바뀐 뜻 줄은 새 값을 따른다"""
        written = meaning(expression="card.value1")
        words = Words({"roots": [{"word": "card", "row": "card", "evidence": ["s"]}],
                       "aliases": [{"table": "cards", "word": "value1", "column": "Value", "evidence": []}]})
        built, notes = self.build(meanings=[written], words=words)
        self.assertEqual(built["starPowers"][0]["description"]["values"], {"VALUE1": None})
        self.assertEqual([note.detail for note in notes_of(notes, "meaning")],
                         [{"entry": 0, "status": "unknown", "before": 30, "after": 30, "unbound": None}])
        changed, notes = self.build(meanings=[{**written, "value": 29}])
        self.assertEqual(changed["starPowers"][0]["description"]["values"], {"VALUE1": 30})
        self.assertEqual([note.detail for note in notes_of(notes, "meaning")],
                         [{"entry": 0, "status": "changed", "before": 29, "after": 30, "unbound": None}])

    def test_the_lines_of_a_sentence_whose_value_became_an_expression_are_unbound_with_the_new_value(self):
        """VALUE 가 식으로 바뀐 문장의 뜻 줄은 풀린 것으로 남고 새 식의 계산값이 함께 적힌다"""
        def edit_texts(sentences):
            sentences["texts"]["TID_DOG_UNIQUE_DESC"] = "Adds <c00cc00><!card.value1>%</c> damage."
            sentences["kr"]["TID_DOG_UNIQUE_DESC"] = "피해량이 <c00cc00><!card.value1>%</c> 늘어납니다."
        built, notes = self.build(edit_texts=edit_texts, meanings=[meaning()], manual_values=[manual()])
        self.assertEqual(built["starPowers"][0]["description"]["values"], {"card.value1": 30})
        moved = [{"expression": "card.value1", "computed": 30, "basis": "computed"}]
        [unbound] = notes_of(notes, "meaning")
        self.assertEqual((unbound.target, unbound.part), (STAR_POWER, "description.VALUE1"))
        self.assertEqual({key: unbound.detail[key] for key in ("entry", "status", "before", "expressions")},
                         {"entry": 0, "status": "unbound", "before": 30, "expressions": moved})
        self.assertIn("TID_DOG_UNIQUE_DESC", unbound.detail["unbound"])
        [manual_note] = notes_of(notes, "manualValue")
        self.assertEqual((manual_note.part, manual_note.detail["status"], manual_note.detail["expressions"]),
                         ("description.VALUE1", "unbound", moved))
        self.assertIn("TID_DOG_UNIQUE_DESC", manual_note.detail["unbound"])

    def test_the_lines_of_an_item_not_in_the_game_data_are_unbound(self):
        """게임 데이터에 없는 아이템의 뜻 줄과 수동 값은 풀린 것으로 남는다"""
        _, notes = self.build(registered(star_power_ids=[23000099, CAT_GADGET]),
                              meanings=[meaning(target=23000099), meaning(target=CAT_GADGET)],
                              manual_values=[manual(target=23000099)])
        self.assertEqual([(note.type, note.target, note.part, note.detail["entry"], note.detail["status"],
                           note.detail["unbound"]) for note in notes if note.type in ("meaning", "manualValue")], [
            ("meaning", 23000099, "description.VALUE1", 0, "unbound", document.MISSING_TARGET),
            ("meaning", CAT_GADGET, "description.VALUE1", 1, "unbound", document.MISSING_TARGET),
            ("manualValue", 23000099, "description.VALUE1", 0, "unbound", document.MISSING_TARGET)])

    def test_a_manual_value_without_its_place_in_the_document_is_unbound(self):
        """문서에 자리가 없는 수동 값은 풀린 것으로 남는다"""
        bark = meaning(target=ATTACK, placeholder="time", template="Barks at foes.")
        _, notes = self.build(meanings=[bark], manual_values=[manual(part="description.VALUE9"),
                                                               manual(part="cooldown")])
        self.assertEqual([(note.type, note.target, note.part, note.detail["unbound"]) for note in notes
                          if note.type in ("meaning", "manualValue")], [
            ("meaning", DOG, "attack.description.time", document.NOT_IN_SENTENCE),
            ("manualValue", STAR_POWER, "description.VALUE9", document.NO_PLACE),
            ("manualValue", STAR_POWER, "cooldown", document.NO_PLACE)])
        self.assertNotIn("expressions", notes_of(notes, "meaning")[0].detail)

    def test_the_note_of_a_used_line_has_its_position_too(self):
        """쓰인 줄의 Note 에도 순번이 있다"""
        heal = manual(target=DOG, part="attack.figures.TID_STAT_HEAL", value=1600, template=None)
        _, notes = self.build(meanings=[meaning(target=CAT_GADGET), meaning()],
                              manual_values=[manual(target=16000001, part="health"), heal])
        self.assertEqual([(note.type, note.detail["entry"], note.detail["status"]) for note in notes
                          if note.type in ("meaning", "manualValue")],
                         [("manualValue", 1, "used"), ("meaning", 1, "seen")])

    def test_lines_written_for_a_target_of_another_brawler_leave_no_note(self):
        """다른 브롤러의 대상에 적은 줄은 Note 를 남기지 않는다"""
        _, notes = self.build(meanings=[meaning(target=CAT_GADGET)],
                              manual_values=[manual(target=16000001, part="health"), manual(target=CAT_GADGET)])
        self.assertEqual([note for note in notes if note.type in ("meaning", "manualValue")], [])

    def test_a_screen_record_of_an_item_with_no_place_left_is_to_be_filled(self):
        """자리가 하나도 남지 않은 아이템의 화면 기록도 채울 것으로 남는다"""
        def edit_texts(sentences):
            sentences["texts"]["TID_DOG_UNIQUE_DESC"] = "Adds damage."
            sentences["kr"]["TID_DOG_UNIQUE_DESC"] = "피해량이 늘어납니다."
        screens = {"star": screen(id="star", target=STAR_POWER, part="description.VALUE1", value=30),
                   "cat": screen(id="cat", target=CAT_GADGET, value=1)}
        built, notes = self.build(registered(buffy_types={"GADGET"}), edit_texts=edit_texts, screens=screens)
        self.assertEqual(built["starPowers"][0]["description"]["values"], {})
        self.assertEqual([note for note in notes if note.type.startswith("screen")], [document.Note(
            "screenUnfilled", STAR_POWER, "description.VALUE1", {"screen": "star", "seen": 30, "document": None})])

    def test_a_line_whose_target_has_no_such_place_is_unbound(self):
        """브롤러에 적은 뜻 줄과 공격 카드에 적은 수동 값도 풀린 것으로 남는다"""
        _, notes = self.build(meanings=[meaning(target=DOG)],
                              manual_values=[manual(target=ATTACK, part="attack.figures.TID_STAT_HEAL")])
        self.assertEqual([(note.type, note.target, note.part, note.detail["status"], note.detail["unbound"])
                          for note in notes if note.type in ("meaning", "manualValue")], [
            ("meaning", DOG, "description.VALUE1", "unbound", document.NOT_IN_SENTENCE),
            ("manualValue", ATTACK, "attack.figures.TID_STAT_HEAL", "unbound", document.NO_PLACE)])

    def test_the_same_value_placeholder_of_the_base_and_buffy_sentences_sees_its_own_meaning_line(self):
        """기본 문장과 버피 문장의 같은 VALUE 빈칸은 제 뜻 줄만 본다"""
        buffy_sentence = "Adds <c00cc00><VALUE1>%</c> damage and speed."

        def edit(rows):
            rows["buddies"][1]["Value"] = "40"

        def edit_texts(sentences):
            sentences["texts"]["TID_DOG_STAR_BUFFY_DESC"] = buffy_sentence
            sentences["kr"]["TID_DOG_STAR_BUFFY_DESC"] = "피해량과 속도가 <c00cc00><VALUE1>%</c> 늘어납니다."
        base = meaning()
        buffy = meaning(buffy=True, expression="buddy.value", template=buffy_sentence, value=40)
        for lines, expected in [([base], (30, None)), ([buffy], (None, 40)), ([base, buffy], (30, 40))]:
            built, _ = self.build(edit=edit, edit_texts=edit_texts, meanings=lines)
            star_power = built["starPowers"][0]
            self.assertEqual((star_power["description"]["values"]["VALUE1"],
                              star_power["buffy"]["description"]["values"]["VALUE1"]), expected, lines)

    def test_a_base_value_placeholder_beside_a_buffy_expression_is_a_value_pair_and_stays_null(self):
        """기본 문장의 VALUE 와 같은 자리에 버피 문장의 식이 있으면 쌍이 Note 로 남고 VALUE 는 비어 있다"""
        built, notes = self.build()
        star_power = built["starPowers"][0]
        self.assertEqual(star_power["description"]["values"], {"VALUE1": None})
        self.assertEqual(star_power["buffy"]["description"]["values"], {"card.value1": 30})
        self.assertEqual(notes_of(notes, "valuePair"), [document.Note(
            "valuePair", STAR_POWER, "description.VALUE1",
            {"placeholder": "VALUE1", "expression": "card.value1", "computed": 30})])


if __name__ == "__main__":
    unittest.main()
