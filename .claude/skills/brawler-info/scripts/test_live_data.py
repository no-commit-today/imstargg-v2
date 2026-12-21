"""The collect run on the downloaded game data (70.648, with 69.230 for the manual values written at it): the values
the screens showed, the values computed without a screen, and the values that must stay unknown."""
import contextlib
import csv
import io
import shutil
import tempfile
import unittest
from pathlib import Path

import collect
import environment
import figures
import validation
from binding import target_row
from document import SENTENCE_PARTS, build
from registered import OWN_API, Registered
from tables import brawler_id

VERSION, OLD_VERSION = "70.648", "69.230"
COMMIT = "437af4bf141583719a77f4fc83d8763154191484"
GUS, RUFFS, LOU, COSMO = 16000061, 16000044, 16000041, 16000109
BUFFY_TYPES = {"GADGET", "STAR_POWER", "HYPER_CHARGE"}
GADGET_DAMAGE = "card.accessory.skill.damage.scaletolevel"
# Gadgets whose description computes the damage of the gadget skill without a screen, in the base state.
COMPUTED = {23000514: 520, 23000265: 2000, 23000247: 1000, 23000274: 500, 23000319: 1200, 23000272: 1600,
            23001298: 800}
LIST = f"{OWN_API}/v1/brawlers"
EXAMPLES = Path(__file__).resolve().parent.parent / "references" / "examples"
# What the public API registered when the example documents were made (2026-12-21).
EXAMPLE_REGISTERED = [
    Registered(GUS, {"en": "GUS", "ko": "거스"}, [23000513, 23000514], [23000511, 23000512], 23000919, BUFFY_TYPES,
               {23000513: {"en": "KOOKY POPPER", "ko": "유령 팡팡"}, 23000514: {"en": "KNOCKBACK SPIRIT", "ko": "넉백 유령"},
                23000511: {"en": "HEALTH BONANZA", "ko": "회복 뿜뿜"},
                23000512: {"en": "SPIRIT ANIMAL", "ko": "든든한 내 친구"}, 23000919: {"en": "SPOOKY POP", "ko": "스푸키 팝"}}),
    Registered(RUFFS, {"en": "RUFFS", "ko": "러프스"}, [23000347, 23000402], [23000345, 23000346], 23000860, set(),
               {23000347: {"en": "TAKE COVER", "ko": "엄폐물"}, 23000402: {"en": "AIR SUPPORT", "ko": "공중 지원"},
                23000345: {"en": "AIR SUPERIORITY", "ko": "제공권"}, 23000346: {"en": "FIELD PROMOTION", "ko": "전장 진급"},
                23000860: {"en": "THE GOODEST BOY", "ko": "천사견"}}),
]

data = {}


def setUpModule():
    """Read each version once; a missing data folder fails with the command that downloads it."""
    for version in (VERSION, OLD_VERSION):
        folder = environment.data_dir(version, COMMIT)
        if not folder.is_dir():
            raise AssertionError(f"데이터 폴더가 없다: {folder}. 받는 명령: (cd .claude/skills/brawler-info/scripts "
                                 f"&& python3 -B get_data.py --version {version} --commit {COMMIT})")
    data["folder"] = environment.data_dir(VERSION, COMMIT)
    data["source"] = source = collect.read_source(VERSION, COMMIT, data["folder"],
                                                  collect.read_rules(collect.REFERENCES))
    data["registered"] = registered = [
        Registered(GUS, {"ko": "거스", "en": "GUS"}, [23000513, 23000514], [23000511, 23000512], 23000919,
                   BUFFY_TYPES, {}),
        Registered(RUFFS, {"ko": "러프스", "en": "RUFFS"}, [23000347, 23000402], [23000345, 23000346], 23000860, set(),
                   {}),
        # The attack skill of Cosmo writes Damage 0; its damage is in a component of the projectile.
        Registered(COSMO, {}, [], [], None, set(), {}),
        *(Registered(brawler_id(source.tables.table("characters").row(target_row(item_id, source.tables)
                                                                          .get("Target"))),
                     {}, [item_id], [], None, set(), {}) for item_id in COMPUTED if item_id != 23000514)]
    data["built"] = {brawler.brawler_id: build(brawler, source) for brawler in registered}


def document_of(brawler):
    return data["built"][brawler][0]


def notes_of(brawler):
    return data["built"][brawler][1]


def items_of(document):
    hyper_charge = document["hyperCharge"]
    return [*document["gadgets"], *document["starPowers"], *([hyper_charge] if hyper_charge else [])]


def item(document, item_id):
    for entry in items_of(document):
        if entry["brawlStarsId"] == item_id:
            return entry
    raise AssertionError(f"Item {item_id} is not in document {document['brawlStarsId']}")


def value_at(document, target, part):
    """The value at a place of the document (the part notation of references/rules.md); a word is its Korean word."""
    node = document if target == document["brawlStarsId"] else item(document, target)
    for skill in ("attack", "super"):
        if part.startswith(f"{skill}.figures."):
            name = figures.name(part.removeprefix(f"{skill}.figures."), data["source"].texts)
            value = next(line["value"] for line in node[skill]["figures"] if line["name"] == name)
            return value["ko"] if isinstance(value, dict) else value
    sentence_part = next((prefix for prefix in SENTENCE_PARTS if part.startswith(f"{prefix}.")), None)
    if sentence_part is not None:
        for key in sentence_part.split("."):
            node = node[key]
        return node["values"][part.removeprefix(f"{sentence_part}.")]
    for key in part.split("."):
        node = node[key]
    return node["ko"] if isinstance(node, dict) else node


def numbers(node, path=""):
    """(path, number) of every number in a document, the outer keys left out."""
    if isinstance(node, dict):
        for key, value in node.items():
            if path or key not in ("brawlStarsId", "documentVersion", "level"):
                yield from numbers(value, f"{path}.{key}" if path else key)
    elif isinstance(node, list):
        for index, value in enumerate(node):
            yield from numbers(value, f"{path}[{index}]")
    elif isinstance(node, (int, float)) and not isinstance(node, bool) and not path.endswith("brawlStarsId"):
        yield path, node


def detail_of(registered):
    def entries(ids):
        return [{"id": id, "name": registered.item_names.get(id, {})} for id in ids]
    hyper_charge = entries([registered.hyper_charge_id])[0] if registered.hyper_charge_id is not None else None
    return {"brawler": {"id": registered.brawler_id, "name": registered.name},
            "items": {"gadgets": entries(registered.gadget_ids), "starPowers": entries(registered.star_power_ids),
                      "hyperCharge": hyper_charge,
                      "buffies": {type_.lower(): {"type": type_} for type_ in sorted(registered.buffy_types)}}}


def fetch_of(brawlers):
    """A fetch that answers the public API with these registered brawlers."""
    answers = {LIST: {"content": [{"id": brawler.brawler_id} for brawler in brawlers]},
               **{f"{LIST}/{brawler.brawler_id}": detail_of(brawler) for brawler in brawlers}}
    return answers.__getitem__


class LiveDataTest(unittest.TestCase):
    def test_every_screen_record_of_this_version_comes_out_as_it_is(self):
        """이 버전의 화면 기록의 값이 모두 그대로 나온다. 다른 버전의 기록은 다시 볼 것이라 견주지 않는다"""
        documents = {brawler: document_of(brawler) for brawler in data["built"]}
        records = [record for record in data["source"].screens.values() if record["gameVersion"] == VERSION]
        self.assertTrue(records)
        for record in records:
            with self.subTest(screen=record["id"]):
                owner = next((document for document in documents.values()
                              if record["target"] == document["brawlStarsId"]
                              or any(entry["brawlStarsId"] == record["target"] for entry in items_of(document))), None)
                self.assertIsNotNone(owner, f"{record['target']} 의 문서가 대역에 없다")
                self.assertEqual(value_at(owner, record["target"], record["part"]), record["value"])
        ids = {record["id"] for record in records}
        screen_notes = [note for brawler in data["built"] for note in notes_of(brawler)
                        if note.type.startswith("screen") and note.detail["screen"] in ids]
        self.assertEqual(screen_notes, [])

    def test_the_gadget_damage_is_computed_without_a_screen(self):
        """화면으로 보지 않은 기본 상태의 식 빈칸이 계산값으로 나온다"""
        for item_id, expected in COMPUTED.items():
            with self.subTest(item=item_id):
                brawler = next(brawler for brawler in data["registered"] if item_id in brawler.gadget_ids)
                gadget = item(document_of(brawler.brawler_id), item_id)
                self.assertEqual(gadget["description"]["values"][GADGET_DAMAGE], expected)
                bases = [note.detail["basis"] for note in notes_of(brawler.brawler_id)
                         if note.type == "basis" and note.target == item_id
                         and note.part == f"description.{GADGET_DAMAGE}"]
                self.assertEqual(bases, ["computed"])

    def test_the_values_without_evidence_stay_null(self):
        """근거가 없는 값은 null 이다"""
        gus, ruffs = document_of(GUS), document_of(RUFFS)
        nulls = {
            "23000511 기본 VALUE1": item(gus, 23000511)["description"]["values"]["VALUE1"],
            "23000513 기본 VALUE1": item(gus, 23000513)["description"]["values"]["VALUE1"],
            "23000346 VALUE1": item(ruffs, 23000346)["description"]["values"]["VALUE1"],
            "23000402 VALUE1": item(ruffs, 23000402)["description"]["values"]["VALUE1"],
            "23000514 기본 cooldown": item(gus, 23000514)["cooldown"],
            "23000513 버피 cooldown": item(gus, 23000513)["buffy"]["cooldown"],
            "23000919 기본 duration": item(gus, 23000919)["duration"],
        }
        star_power = item(gus, 23000512)
        for sentence in ("description",), ("buffy", "description"), ("buffy", "difference"):
            node = star_power
            for key in sentence:
                node = node[key]
            nulls.update({f"23000512 {'.'.join(sentence)} {name}": value for name, value in node["values"].items()})
        self.assertTrue(any(name.startswith("23000512 description ") for name in nulls))
        self.assertTrue(any(name.startswith("23000512 buffy.description ") for name in nulls))
        self.assertEqual({name: value for name, value in nulls.items() if value is not None}, {})

    def test_the_other_values(self):
        """그 밖의 값이 나온다"""
        gus, ruffs = document_of(GUS), document_of(RUFFS)
        self.assertEqual(ruffs["health"], 6000)
        self.assertEqual([note.detail["basis"] for note in notes_of(RUFFS)
                          if note.type == "basis" and note.part == "health"], ["computed"])
        self.assertEqual(item(gus, 23000513)["cooldown"], 16)
        lines = gus["attack"]["figures"]
        self.assertEqual([line["name"]["ko"] for line in lines], ["피해량", "치유량", "재장전 속도", "사정거리"])
        self.assertEqual([line["value"]["ko"] if isinstance(line["value"], dict) else line["value"] for line in lines],
                         [2160, 1600, "보통", "초장거리"])

    def test_a_figure_the_game_writes_as_0_stays_null_and_no_document_has_a_number_of_0_or_less(self):
        """게임 데이터가 0 으로 적은 수치는 null 이고, 어느 문서에도 0 이하인 수가 없다"""
        damage = next(line for line in document_of(COSMO)["attack"]["figures"] if line["name"]["en"] == "Damage")
        self.assertIsNone(damage["value"])
        found = {brawler: [(path, value) for path, value in numbers(document_of(brawler)) if value <= 0]
                 for brawler in data["built"]}
        self.assertEqual({brawler: entries for brawler, entries in found.items() if entries}, {})

    def test_the_document_of_ruffs_has_no_buffy(self):
        """러프스 문서에는 buffy 가 없다"""
        ruffs = document_of(RUFFS)
        items = items_of(ruffs)
        self.assertEqual(len(items), 5)
        self.assertEqual([entry["brawlStarsId"] for entry in items if "buffy" in entry], [])

    def test_the_two_documents_pass_validate(self):
        """두 문서가 validate 를 통과한다"""
        self.assertEqual(validation.validate(document_of(GUS)), [])
        self.assertEqual(validation.validate(document_of(RUFFS)), [])

    def test_chester_super_uses_all_five_localized_variants(self):
        chester = Registered(16000063, {}, [], [], None, set(), {})
        document, notes = build(chester, data["source"])
        segments = document["super"]["description"]["segments"]
        for language, expected in (("ko", ["캔디 팝", "왕사탕", "살미아키", "팝핑 캔디", "박하 사탕"]),
                                   ("en", ["CANDY POPPER", "JAWBREAKER", "SALMIAKKI", "POP ROCKS", "STRONG MINT"])):
            self.assertEqual([s["text"] for s in segments[language] if s.get("emphasis")], expected)
            self.assertEqual("".join(s["text"] for s in segments[language]).count("\n"), 4)
        self.assertFalse([n for n in notes if n.type == "missingSentence"])
        self.assertEqual(validation.validate(document), [])

    def test_november_patch_cooldowns_and_freeze_meter(self):
        for brawler, gadget, seconds in [(16000112, 23001507, 18), (16000035, 23000277, 26),
                                           (16000031, 23000349, 26), (LOU, 23000400, 24)]:
            with self.subTest(gadget=gadget):
                buffies = set() if brawler == 16000112 else {"GADGET"}
                document, _ = build(Registered(brawler, {}, [gadget], [], None, buffies, {}), data["source"])
                base = item(document, gadget)
                self.assertEqual(base["cooldown"], seconds)
                if buffies:
                    self.assertEqual(base["buffy"]["cooldown"], seconds)
                if brawler == LOU:
                    for state in (base, base["buffy"]):
                        self.assertEqual(state["description"]["values"]["card.value1"], 40)

    def test_november_patch_uses_level_11_values_and_only_overrides_matching_parts(self):
        cases = [
            (16000040, [], [], "attack.figures.TID_STAT_DAMAGE_PER_SECOND", 3600),
            (16000108, [], [], "attack.figures.TID_STAT_DAMAGE", 1600),
            (16000108, [], [], "attack.description.DAMAGE", 1600),
            (16000111, [23001499], [], "description.card.accessory.areaeffect.damage.scalestattolevel.negate", 3000),
            (16000111, [], [23001496], "description.card.component.value", 50),
            (16000065, [23000546], [], "buffy.description.card.character.component[0].value[6]", 30),
            (16000065, [23000546], [], "buffy.difference.card.character.component[0].value[6]", 30),
        ]
        for brawler, gadgets, stars, part, expected in cases:
            with self.subTest(brawler=brawler, part=part):
                registered = Registered(brawler, {}, gadgets, stars, None, {"GADGET"} if brawler == 16000065 else set(), {})
                document, _ = build(registered, data["source"])
                target = (gadgets or stars or [brawler])[0]
                self.assertEqual(value_at(document, target, part), expected)

    def test_a_manual_value_of_23000400_written_at_69_230_is_unbound_at_70_648(self):
        """69.230 에 적은 23000400 의 수동 값은 70.648 에서 풀린다. 70.648 의 문장에는 그 빈칸(VALUE1)이 없다"""
        entry = {"target": 23000400, "buffy": False, "part": "description.VALUE1", "value": 50,
                 "gameVersion": OLD_VERSION,
                 "template": "Instantly adds <c00cc00><VALUE1>%</c> freeze meter to opponents inside Lou's Super.",
                 "column": None, "evidence": [], "source": "시험"}
        lou = Registered(LOU, {}, [23000400], [], None, set(), {})
        document, notes = build(lou, data["source"]._replace(manual_values=[entry]))
        found = [note for note in notes if note.type == "manualValue"]
        self.assertEqual([(note.target, note.detail["status"]) for note in found], [(23000400, "unbound")])
        self.assertIn("is not the one the value of description.VALUE1 was written for", found[0].detail["unbound"])
        self.assertNotIn("VALUE1", item(document, 23000400)["description"]["values"])

    def test_a_manual_value_of_23000345_written_at_69_230_is_used_at_70_648(self):
        """69.230 에 적은 23000345 의 수동 값은 70.648 에서도 쓰인다"""
        entry = {"target": 23000345, "buffy": False, "part": "description.VALUE1", "value": 72,
                 "gameVersion": OLD_VERSION,
                 "template": "Supply Drop now includes a bomb that adds <c00cc00><VALUE1>%</c> more damage to the drop "
                             "and also allows it to destroy walls.",
                 "column": None, "evidence": [], "source": "시험"}
        ruffs = next(brawler for brawler in data["registered"] if brawler.brawler_id == RUFFS)
        document, notes = build(ruffs, data["source"]._replace(meanings=[], manual_values=[entry]))
        self.assertEqual([(note.target, note.detail["status"]) for note in notes if note.type == "manualValue"],
                         [(23000345, "used")])
        self.assertEqual(item(document, 23000345)["description"]["values"]["VALUE1"], 72)

    def test_collecting_a_copy_without_the_value_column_of_cards_is_missing_column(self):
        """cards 에서 Value 열을 지운 사본으로 수집하면 MissingColumn 이다"""
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / "brawler-info-data" / data["folder"].name
            shutil.copytree(data["folder"], copy)
            path = copy / "csv_logic" / "cards.csv"
            with open(path, newline="", encoding="utf-8") as file:
                lines = list(csv.reader(file))
            position = lines[0].index("Value")
            with open(path, "w", newline="", encoding="utf-8") as file:
                csv.writer(file, lineterminator="\n").writerows(
                    [cell for index, cell in enumerate(line) if index != position] for line in lines)
            stdout, stderr = io.StringIO(), io.StringIO()
            with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
                code = collect.run(VERSION, COMMIT, Path(tmp) / "out", fetch=fetch_of(data["registered"][:1]),
                                   data=copy)
            self.assertEqual((code, stdout.getvalue()), (2, ""))
            self.assertEqual(stderr.getvalue(), "Column Value is not in the header of cards\n")
            self.assertFalse((Path(tmp) / "out").exists())

    def test_the_example_documents_are_what_collect_makes_now(self):
        """예시 문서가 지금의 수집 결과와 같다"""
        for registered in EXAMPLE_REGISTERED:
            with self.subTest(brawler=registered.brawler_id):
                document, _ = build(registered, data["source"])
                self.assertEqual(collect.dumped(document),
                                 (EXAMPLES / f"{registered.brawler_id}.json").read_bytes())


if __name__ == "__main__":
    unittest.main()
