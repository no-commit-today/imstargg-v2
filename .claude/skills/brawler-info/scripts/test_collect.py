import contextlib
import copy
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from urllib.error import URLError

import collect
import validation
from fixtures import write_tables
from registered import OWN_API

VERSION, OLD_VERSION = "70.1", "70.0"
COMMIT = "a" * 40
DOG, CAT, BIRD = 16000000, 16000001, 16000002
DOG_COVER, DOG_UNIQUE = 23000002, 23000003
STAR_SENTENCE = "Adds <c00cc00><VALUE1>%</c> damage."
LIST = f"{OWN_API}/v1/brawlers"


def base_tables():
    """Dog with an attack, a super, a gadget with a buddy row and a star power; Cat with an attack and a super;
    Bird, a hero no one registered; Fish, a disabled hero."""
    return {
        "characters": [{"Name": "Dog", "TID": "TID_DOG", "Type": "Hero", "Disabled": "", "Hitpoints": "3000",
                        "Speed": "720"},
                       {"Name": "Cat", "TID": "TID_CAT", "Type": "Hero", "Disabled": "", "Hitpoints": "2800",
                        "Speed": "720"},
                       {"Name": "Bird", "TID": "TID_BIRD", "Type": "Hero", "Disabled": "", "Hitpoints": "2000"},
                       {"Name": "Fish", "TID": "TID_FISH", "Type": "Hero", "Disabled": "true", "Hitpoints": "1"}],
        "cards": [{"Name": "Dog_abi", "Target": "Dog", "MetaType": "2", "Skill": "Dog_Attack", "TID": "TID_DOG_ABI",
                   "PowerNumberTID": "", "PowerNumber2TID": "", "PowerNumber3TID": "", "PowerNumber4TID": "",
                   "Buddies": "", "Value": ""},
                  {"Name": "Dog_ulti", "Target": "Dog", "MetaType": "3", "Skill": "Dog_Super", "TID": "TID_DOG_ULTI"},
                  {"Name": "Dog_Cover", "Target": "Dog", "MetaType": "5", "Skill": "Dog_Cover", "Value": "3",
                   "TID": "TID_DOG_COVER", "Buddies": "Dog_Gadget"},
                  {"Name": "Dog_unique", "Target": "Dog", "MetaType": "4", "Value": "30", "TID": "TID_DOG_UNIQUE"},
                  {"Name": "Cat_abi", "Target": "Cat", "MetaType": "2", "Skill": "Cat_Attack", "TID": "TID_CAT_ABI"},
                  {"Name": "Cat_ulti", "Target": "Cat", "MetaType": "3", "Skill": "Cat_Super", "TID": "TID_CAT_ULTI"}],
        "skills": [{"Name": "Dog_Attack", "Damage": "1000", "NumBulletsInOneAttack": "1", "ActiveTime": "100",
                    "MsBetweenAttacks": "500", "RechargeTime": "1600", "CastingRange": "27", "Projectiles": "",
                    "AttackPattern": "", "PercentDamage": ""},
                   {"Name": "Dog_Super", "Damage": ""}, {"Name": "Cat_Attack", "Damage": "800"},
                   {"Name": "Cat_Super", "Damage": ""}],
        "accessories": [{"Name": "Dog_Cover", "Cooldown": "320"}, {"Name": "Dog_Cover_Buffy", "Cooldown": "400"}],
        "buddies": [{"Name": "Dog_Gadget", "Accessory": "Dog_Cover_Buffy", "Value": "4",
                     "DescriptionTID": "TID_DOG_GADGET_BUFFY_DESC", "DifferenceTID": "TID_DOG_GADGET_BUFFY_DIFF"}],
        "projectiles_logic": [], "area_effects_logic": [], "status_effects_logic": [], "traits": [], "items_logic": [],
        "components_logic": [],
    }


def base_texts():
    english = {"TID_DOG_DESC": "Dog is a good dog.", "TID_DOG_ABI": "BARK", "TID_DOG_ABI_DESC": "Barks.",
               "TID_DOG_ULTI": "HUG", "TID_DOG_ULTI_DESC": "Hugs.", "TID_DOG_COVER": "TAKE COVER",
               "TID_DOG_COVER_DESC": "Throws <c00cc00><!card.value1></c> bags.",
               "TID_DOG_GADGET_BUFFY_DESC": "Throws <c00cc00><!buddy.value></c> bags.",
               "TID_DOG_GADGET_BUFFY_DIFF": "Throws more bags.", "TID_DOG_UNIQUE": "BITE",
               "TID_DOG_UNIQUE_DESC": STAR_SENTENCE, "TID_CAT_DESC": "Cat is a cat.", "TID_CAT_ABI": "SCRATCH",
               "TID_CAT_ABI_DESC": "Scratches.", "TID_CAT_ULTI": "NAP", "TID_CAT_ULTI_DESC": "Naps."}
    return {"texts": english, "kr": {tid: f"{text} (ko)" for tid, text in english.items()}}


def screen(id, target, part, value, version=VERSION, buffy=False):
    return {"id": id, "date": "2026-11-28", "gameVersion": version, "target": target, "buffy": buffy, "part": part,
            "value": value, "note": "시험용 기록"}


def base_references():
    return {
        "words.json": {"roots": [{"word": "card", "row": "card", "evidence": ["dog-cover"]}],
                       "aliases": [{"table": "cards", "word": "value1", "column": "Value", "evidence": ["dog-cover"]}]},
        "figures.json": {"health": {"evidence": {"base": ["dog-health"], "buffy": []}},
                         "cooldown:accessory": {"evidence": {"base": ["dog-cover-cooldown"], "buffy": []}}},
        "meanings.json": [],
        "manual-values.json": [],
        "screens.json": [screen("dog-health", DOG, "health", 6000),
                         screen("dog-cover", DOG_COVER, "description.card.value1", 3),
                         screen("dog-cover-cooldown", DOG_COVER, "cooldown", 16),
                         screen("dog-bite", DOG_UNIQUE, "description.VALUE1", 30, OLD_VERSION)],
    }


def detail(brawler_id, name, gadgets=(), star_powers=(), buffies=None):
    return {"brawler": {"id": brawler_id, "name": name},
            "items": {"gadgets": [{"id": id, "name": {"en": en}} for id, en in gadgets],
                      "starPowers": [{"id": id, "name": {"en": en}} for id, en in star_powers],
                      "hyperCharge": None, "buffies": buffies or {}}}


def responses():
    return {LIST: {"content": [{"id": DOG}, {"id": CAT}]},
            f"{LIST}/{DOG}": detail(DOG, {"en": "DOG", "ko": "개"}, [(DOG_COVER, "TAKE COVER")],
                                    [(DOG_UNIQUE, "BITE")], {"gadget": {"type": "GADGET"}}),
            f"{LIST}/{CAT}": detail(CAT, {"en": "CAT", "ko": "고양이"})}


def make_fetch(answers):
    def fetch(url):
        answer = answers[url]
        if isinstance(answer, BaseException):
            raise answer
        return copy.deepcopy(answer)
    return fetch


class CollectTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.data = self.root / "brawler-info-data" / f"{VERSION}-{COMMIT[:7]}"
        self.references = self.root / "references"
        self.out = self.root / "out"
        self.write_data(self.data)
        self.write_references()

    def write_data(self, folder, edit=None):
        rows = copy.deepcopy(base_tables())
        if edit is not None:
            edit(rows)
        write_tables(folder, rows, base_texts())

    def write_references(self, edit=None):
        files = copy.deepcopy(base_references())
        if edit is not None:
            edit(files)
        self.references.mkdir(exist_ok=True)
        for name, content in files.items():
            (self.references / name).write_text(json.dumps(content, ensure_ascii=False), encoding="utf-8")

    def patch(self, owner, name, value):
        original = getattr(owner, name)
        setattr(owner, name, value)
        self.addCleanup(setattr, owner, name, original)

    def run_collect(self, brawler_ids=None, fetch=None, data=None):
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            code = collect.run(VERSION, COMMIT, self.out, brawler_ids=brawler_ids,
                               fetch=fetch or make_fetch(responses()), data=data or self.data,
                               references=self.references)
        return code, stdout.getvalue(), stderr.getvalue()

    def read(self, name):
        return json.loads((self.out / name).read_text(encoding="utf-8"))

    def test_the_documents_the_report_and_the_manifest_are_left_in_the_folder(self):
        """문서와 보고서와 manifest 가 폴더에 남는다"""
        (self.out / "documents").mkdir(parents=True)
        (self.out / "documents" / "16000099.json").write_text("{}", encoding="utf-8")
        code, stdout, stderr = self.run_collect()
        self.assertEqual((code, stderr), (0, ""))
        self.assertEqual(sorted(path.name for path in (self.out / "documents").iterdir()),
                         ["16000000.json", "16000001.json"])
        self.assertEqual(sorted(path.name for path in self.out.iterdir()),
                         ["documents", "manifest.json", "report.json", "report.md"])
        dog = self.read("documents/16000000.json")
        self.assertEqual(validation.validate(dog), [])
        self.assertEqual((dog["health"], dog["gadgets"][0]["cooldown"]), (6000, 16))
        self.assertEqual(dog["gadgets"][0]["description"]["values"], {"card.value1": 3})
        raw = (self.out / "documents" / "16000000.json").read_bytes()
        self.assertEqual(raw.decode("utf-8"), json.dumps(dog, ensure_ascii=False, indent=2) + "\n")
        manifest = self.read("manifest.json")
        self.assertEqual(manifest, {"gameVersion": VERSION, "commit": COMMIT, "documents": [
            {"brawlStarsId": DOG, "file": "documents/16000000.json", "sha256": hashlib.sha256(raw).hexdigest()},
            {"brawlStarsId": CAT, "file": "documents/16000001.json",
             "sha256": hashlib.sha256((self.out / "documents" / "16000001.json").read_bytes()).hexdigest()}]})
        built = self.read("report.json")
        self.assertEqual(built["scope"], {"registered": 2, "built": 2})
        self.assertEqual(built["unregisteredRows"], [{"name": "Bird", "brawlStarsId": BIRD}])
        self.assertTrue((self.out / "report.md").read_text(encoding="utf-8").startswith("# "))
        lines = stdout.splitlines()
        self.assertEqual(lines[0], str(self.out))
        seen = sum(by_basis["seen"] for by_type in built["counts"].values() for by_basis in by_type.values())
        computed = sum(by_basis["computed"] for by_type in built["counts"].values() for by_basis in by_type.values())
        self.assertIn(f"computed {computed}", lines[1])
        self.assertIn(f"seen {seen}", lines[1])

    def test_a_brawler_option_builds_that_brawler_only(self):
        """--brawler 를 주면 그 브롤러만 만든다"""
        code, _, stderr = self.run_collect(brawler_ids=[CAT])
        self.assertEqual((code, stderr), (0, ""))
        self.assertEqual([path.name for path in (self.out / "documents").iterdir()], ["16000001.json"])
        self.assertEqual(self.read("report.json")["scope"], {"registered": 2, "built": 1})
        self.assertEqual([entry["brawlStarsId"] for entry in self.read("manifest.json")["documents"]], [CAT])

    def test_a_brawler_option_with_an_id_no_one_registered_ends_with_2(self):
        """--brawler 에 등록되지 않은 id 를 주면 2 로 끝난다"""
        code, stdout, stderr = self.run_collect(brawler_ids=[CAT, BIRD])
        self.assertEqual((code, stdout), (2, ""))
        self.assertEqual(len(stderr.splitlines()), 1)
        self.assertIn(str(BIRD), stderr)
        self.assertFalse(self.out.exists())

    def test_a_missing_column_ends_with_2_and_leaves_no_folder(self):
        """읽는 열이 없으면 2 로 끝나고 폴더를 남기지 않는다"""
        def edit(rows):
            for row in rows["characters"]:
                del row["Hitpoints"]
        self.write_data(self.data, edit)
        code, stdout, stderr = self.run_collect()
        self.assertEqual((code, stdout), (2, ""))
        self.assertEqual(len(stderr.splitlines()), 1)
        self.assertIn("Hitpoints", stderr)
        self.assertNotIn("Traceback", stderr)
        self.assertFalse(self.out.exists())

    def test_a_failing_public_api_ends_with_2_and_builds_no_document(self):
        """공개 API 가 실패하면 2 로 끝나고 문서를 만들지 않는다"""
        code, stdout, stderr = self.run_collect(fetch=make_fetch({LIST: URLError("down")}))
        self.assertEqual((code, stdout), (2, ""))
        self.assertEqual(len(stderr.splitlines()), 1)
        self.assertIn(LIST, stderr)
        self.assertFalse(self.out.exists())

    def test_a_value_that_differs_from_a_screen_record_ends_with_1_and_leaves_no_documents_folder(self):
        """화면 기록과 어긋나면 1 로 끝나고 documents 폴더를 남기지 않는다"""
        self.assertEqual(self.run_collect()[0], 0)
        self.write_references(lambda files: files["screens.json"][0].update(value=6600))
        code, stdout, stderr = self.run_collect()
        self.assertEqual(code, 1)
        self.assertEqual(sorted(path.name for path in self.out.iterdir()), ["report.json", "report.md"])
        self.assertEqual(len(stderr.splitlines()), 1)
        self.assertIn("dog-health", stderr)
        self.assertNotIn("Traceback", stderr)
        self.assertEqual(stdout.splitlines()[0], str(self.out))
        self.assertEqual(self.read("report.json")["screens"]["mismatched"], [
            {"screen": "dog-health", "target": DOG, "part": "health", "seen": 6600, "document": 6000}])

    def test_a_screen_record_of_an_empty_place_is_not_a_mismatch(self):
        """화면 기록의 자리가 null 인 것은 어긋난 것이 아니므로 0 으로 끝난다"""
        self.write_references(lambda files: files["screens.json"].append(
            screen("dog-cover-buffy", DOG_COVER, "buffy.description.buddy.value", 4, buffy=True)))
        code, _, stderr = self.run_collect()
        self.assertEqual((code, stderr), (0, ""))
        self.assertIn({"screen": "dog-cover-buffy", "target": DOG_COVER, "part": "buffy.description.buddy.value",
                       "seen": 4, "computed": None, "gameVersion": VERSION, "of": "placeholder", "rule": None,
                       "class": None,
                       "position": None, "words": [], "expression": "buddy.value",
                       "reason": "No root rule for word buddy"},
                      self.read("report.json")["screens"]["unfilled"])

    def test_a_document_that_validate_points_at_ends_with_1_and_leaves_no_documents_folder(self):
        """validate 가 지적한 문서가 있으면 1 로 끝나고 documents 폴더를 남기지 않는다"""
        built = collect.build

        def broken(brawler, source):
            document, notes = built(brawler, source)
            return {**document, "level": "11"}, notes
        self.patch(collect, "build", broken)
        code, _, stderr = self.run_collect(brawler_ids=[CAT])
        self.assertEqual(code, 1)
        self.assertEqual(sorted(path.name for path in self.out.iterdir()), ["report.json", "report.md"])
        self.assertEqual(len(stderr.splitlines()), 1)
        self.assertIn(str(CAT), stderr)
        self.assertEqual([entry["brawlStarsId"] for entry in self.read("report.json")["invalidDocuments"]], [CAT])

    def test_a_registered_brawler_the_game_data_lacks_has_no_document_and_is_in_the_report(self):
        """게임 데이터에 없는 등록된 브롤러는 문서 없이 보고서에 나온다"""
        answers = responses()
        answers[LIST]["content"].append({"id": 16000010})
        answers[f"{LIST}/16000010"] = detail(16000010, {"en": "GHOST"})
        code, _, stderr = self.run_collect(fetch=make_fetch(answers))
        self.assertEqual((code, stderr), (0, ""))
        self.assertEqual(sorted(path.name for path in (self.out / "documents").iterdir()),
                         ["16000000.json", "16000001.json"])
        built = self.read("report.json")
        self.assertEqual(built["scope"], {"registered": 3, "built": 2})
        self.assertEqual([entry["target"] for entry in built["missing"]["brawlers"]], [16000010])

    def outputs(self):
        return {str(path.relative_to(self.out)): path.read_bytes() for path in sorted(self.out.rglob("*"))
                if path.is_file()}

    def test_an_exit_with_2_leaves_the_outputs_of_the_run_before_as_they_were(self):
        """2 로 끝나면 앞선 실행의 결과물을 그대로 둔다"""
        self.assertEqual(self.run_collect()[0], 0)
        before = self.outputs()
        self.assertEqual(sorted(before), ["documents/16000000.json", "documents/16000001.json", "manifest.json",
                                          "report.json", "report.md"])
        self.write_references(lambda files: files["words.json"]["roots"][0]["evidence"].append("gone"))
        self.assertEqual(self.run_collect()[0], 2)
        self.assertEqual(self.outputs(), before)

    def test_the_outputs_are_all_made_before_the_run_before_is_cleared(self):
        """쓸 것을 다 만든 뒤에 앞선 결과물을 지운다: 보고서 글을 만들다 멈추면 앞선 결과물이 그대로다"""
        self.assertEqual(self.run_collect()[0], 0)
        before = self.outputs()

        def broken(built_report):
            raise RuntimeError("markdown broke")
        self.patch(collect.report, "markdown", broken)
        with self.assertRaises(RuntimeError):
            self.run_collect()
        self.assertEqual(self.outputs(), before)

    def test_a_missing_data_folder_ends_with_2_and_names_the_command_that_downloads_it(self):
        """데이터 폴더가 없으면 2 로 끝나고 받는 명령을 알려 준다"""
        code, stdout, stderr = self.run_collect(data=self.root / "nothing")
        self.assertEqual((code, stdout), (2, ""))
        self.assertEqual(len(stderr.splitlines()), 1)
        self.assertIn(f"get_data.py --version {VERSION} --commit {COMMIT}", stderr)
        self.assertFalse(self.out.exists())

    def test_an_evidence_id_that_no_screen_record_has_ends_with_2(self):
        """규칙 파일의 근거 id 가 screens.json 에 없으면 2 로 끝난다"""
        line = {"target": DOG_UNIQUE, "buffy": False, "placeholder": "VALUE1", "part": "description.VALUE1",
                "expression": "card.value", "template": STAR_SENTENCE, "gameVersion": VERSION, "value": 30,
                "column": None, "evidence": ["gone"]}
        edits = [("words.json", lambda files: files["words.json"]["roots"][0]["evidence"].append("gone")),
                 ("figures.json", lambda files: files["figures.json"]["health"]["evidence"]["buffy"].append("gone")),
                 ("figures.json", lambda files: files["figures.json"].update(
                     {"class:movementSpeed": {"classes": {"2": {"baseline": {"evidence": {"base": ["gone"], "buffy": []}},
                                                                "between": {"evidence": {"base": [], "buffy": []}}}}}})),
                 ("meanings.json", lambda files: files["meanings.json"].append(line)),
                 ("manual-values.json", lambda files: files["manual-values.json"].append(line))]
        for number, (name, edit) in enumerate(edits):
            with self.subTest(name, number=number):
                self.write_references(edit)
                code, stdout, stderr = self.run_collect()
                self.assertEqual((code, stdout), (2, ""))
                self.assertEqual(len(stderr.splitlines()), 1)
                self.assertIn(name, stderr)
                self.assertIn("gone", stderr)
                self.assertFalse(self.out.exists())

    def test_evidence_of_another_shape_state_or_place_ends_with_2(self):
        """근거의 꼴이 틀렸거나, 근거 화면의 상태(기본·버피)나 대상·자리가 그 규칙·줄과 다르면 2 로 끝난다"""
        meaning = {"target": DOG_UNIQUE, "buffy": False, "placeholder": "VALUE1", "expression": "card.value",
                   "template": STAR_SENTENCE, "gameVersion": VERSION, "value": 30, "evidence": ["dog-bite-now"]}
        manual = {"target": DOG_UNIQUE, "buffy": False, "part": "description.VALUE1", "value": 30,
                  "gameVersion": VERSION, "template": STAR_SENTENCE, "column": None, "evidence": ["dog-bite-now"]}

        def with_records(edit):
            def edited(files):
                files["screens.json"] += [screen("dog-bite-now", DOG_UNIQUE, "description.VALUE1", 30),
                                          screen("dog-cover-buffy", DOG_COVER, "buffy.cooldown", 20, buffy=True),
                                          screen("dog-bite-buffy", DOG_UNIQUE, "buffy.description.VALUE1", 30,
                                                 buffy=True)]
                edit(files)
            return edited
        cases = [
            ("shape", "words.json", "card", lambda files: files["words.json"]["roots"][0].update(
                evidence={"base": [], "buffy": []})),
            ("state", "figures.json", "dog-cover-buffy",
             lambda files: files["figures.json"]["health"]["evidence"]["base"].append("dog-cover-buffy")),
            ("state", "meanings.json", "dog-bite-buffy",
             lambda files: files["meanings.json"].append({**meaning, "evidence": ["dog-bite-buffy"]})),
            ("state", "manual-values.json", "dog-bite-buffy",
             lambda files: files["manual-values.json"].append({**manual, "evidence": ["dog-bite-buffy"]})),
            ("place", "words.json", "dog-health",
             lambda files: files["words.json"]["roots"][0]["evidence"].append("dog-health")),
            ("place", "words.json", "dog-cover-cooldown",
             lambda files: files["words.json"]["aliases"][0]["evidence"].append("dog-cover-cooldown")),
            ("place", "figures.json", "dog-cover",
             lambda files: files["figures.json"]["health"]["evidence"]["base"].append("dog-cover")),
            ("place", "meanings.json", "dog-health",
             lambda files: files["meanings.json"].append({**meaning, "evidence": ["dog-health"]})),
            ("place", "manual-values.json", "dog-cover-cooldown",
             lambda files: files["manual-values.json"].append({**manual, "evidence": ["dog-cover-cooldown"]})),
        ]
        for number, (case, name, named, edit) in enumerate(cases):
            with self.subTest(case, name=name, number=number):
                self.write_references(with_records(edit))
                code, stdout, stderr = self.run_collect()
                self.assertEqual((code, stdout), (2, ""))
                self.assertEqual(len(stderr.splitlines()), 1)
                self.assertIn(name, stderr)
                self.assertIn(named, stderr)
                self.assertNotIn("Traceback", stderr)
                self.assertFalse(self.out.exists())

    def test_evidence_whose_target_is_in_no_document_of_the_run_is_not_compared_with_a_place(self):
        """근거 화면의 대상이 이번에 만든 문서에 없으면 그 근거는 자리와 견주지 않는다"""
        self.write_references(lambda files: files["words.json"]["roots"][0]["evidence"].append("dog-health"))
        code, _, stderr = self.run_collect(brawler_ids=[CAT])
        self.assertEqual((code, stderr), (0, ""))
        self.assertEqual(self.run_collect()[0], 2)

    def test_on_a_full_run_evidence_whose_record_targets_no_document_ends_with_2(self):
        """전체를 돌렸을 때 규칙이 든 화면의 대상이 어느 문서에도 없으면 2 로 끝나고, 좁혀서 돌리면 건너뛴다"""
        def edit(files):
            files["screens.json"].append(screen("typo", 16000099, "health", 6000))
            files["figures.json"]["health"]["evidence"]["base"].append("typo")
        self.write_references(edit)
        code, stdout, stderr = self.run_collect()
        self.assertEqual((code, stdout), (2, ""))
        self.assertEqual(stderr, "figures.json: 규칙 health 의 근거 typo 는 그 화면의 대상(16000099)이 만든 문서에 없다. "
                                 "대상 id 를 잘못 적었거나, 등록됐지만 게임 데이터에 없어 문서에서 빠졌다\n")
        self.assertFalse(self.out.exists())
        self.assertEqual(self.run_collect(brawler_ids=[DOG])[0], 0)

    def test_evidence_whose_target_the_game_data_lacks_says_so_in_the_reason(self):
        """근거 화면의 대상이 게임 데이터에 없어 문서에서 빠졌으면 이유에 그렇게 적는다"""
        gone = 23000099
        answers = responses()
        answers[f"{LIST}/{DOG}"]["items"]["gadgets"].append({"id": gone, "name": {"en": "GONE"}})

        def edit(files):
            files["screens.json"].append(screen("dog-gone-cooldown", gone, "cooldown", 12))
            files["figures.json"]["cooldown:accessory"]["evidence"]["base"].append("dog-gone-cooldown")
        self.write_references(edit)
        code, stdout, stderr = self.run_collect(fetch=make_fetch(answers))
        self.assertEqual((code, stdout), (2, ""))
        self.assertEqual(stderr, "figures.json: 규칙 cooldown:accessory 의 근거 dog-gone-cooldown 는 그 화면의 "
                                 "대상(23000099)이 만든 문서에 없다. 등록됐지만 게임 데이터에 없어 문서에서 빠졌다\n")
        self.assertFalse(self.out.exists())

    def test_a_meaning_line_of_an_attack_card_cites_a_record_of_the_attack_description_of_the_brawler(self):
        """일반 공격 카드의 뜻 줄은 브롤러의 attack.description 자리의 화면 기록을 든다"""
        line = {"target": 23000000, "buffy": False, "placeholder": "VALUE1", "expression": "card.value",
                "template": "Barks <VALUE1> times.", "gameVersion": VERSION, "value": 2, "evidence": ["dog-bark"]}
        for part, target, code in [("attack.description.VALUE1", DOG, 0), ("description.VALUE1", 23000000, 2)]:
            with self.subTest(part):
                self.write_references(lambda files: (files["screens.json"].append(
                    screen("dog-bark", target, part, 2)), files["meanings.json"].append(line)))
                self.assertEqual(self.run_collect()[0], code)

    def test_a_meaning_line_that_cites_a_record_of_its_state_and_place_passes(self):
        """화면 기록의 상태·대상·자리가 맞는 줄은 통과한다"""
        meaning = {"target": DOG_UNIQUE, "buffy": False, "placeholder": "VALUE1", "expression": "card.value",
                   "template": STAR_SENTENCE, "gameVersion": VERSION, "value": 30, "evidence": ["dog-bite-now"]}
        self.write_references(lambda files: (files["screens.json"].append(
            screen("dog-bite-now", DOG_UNIQUE, "description.VALUE1", 30)), files["meanings.json"].append(meaning)))
        code, _, stderr = self.run_collect()
        self.assertEqual((code, stderr), (0, ""))
        self.assertEqual(self.read("documents/16000000.json")["starPowers"][0]["description"]["values"]["VALUE1"], 30)

    def test_a_broken_rule_file_ends_with_2(self):
        """규칙 파일이 깨져 읽지 못하면 2 로 끝난다"""
        self.write_references()
        (self.references / "meanings.json").write_text("[", encoding="utf-8")
        code, stdout, stderr = self.run_collect()
        self.assertEqual((code, stdout), (2, ""))
        self.assertEqual(len(stderr.splitlines()), 1)
        self.assertIn("meanings.json", stderr)
        self.assertFalse(self.out.exists())

    def test_a_rule_file_that_lacks_a_key_has_another_shape_or_is_missing_ends_with_2(self):
        """규칙 줄에 키가 빠졌거나, 꼴이 다르거나, 파일이 없으면 2 로 끝나고 이유가 한 줄 나온다"""
        def missing(name):
            def edit(files):
                del files[name]
            return edit
        cases = [("words.json", lambda files: files["words.json"]["roots"][0].pop("row")),
                 ("words.json", lambda files: files["words.json"].update(hops=[1])),
                 ("figures.json", lambda files: files["figures.json"].update(health=[])),
                 ("meanings.json", lambda files: files["meanings.json"].append({"target": DOG_UNIQUE})),
                 ("manual-values.json", lambda files: files["manual-values.json"].append(["not", "a", "line"])),
                 ("screens.json", lambda files: files["screens.json"].append({"date": "2026-11-28"})),
                 ("words.json", lambda files: files.update({"words.json": []})),
                 ("words.json", lambda files: files["words.json"]["aliases"][0].pop("column")),
                 ("screens.json", lambda files: files["screens.json"][0].pop("part")),
                 ("screens.json", lambda files: files["screens.json"][0].update(part="buffy.health")),
                 ("screens.json", lambda files: files["screens.json"][1].update(buffy=True)),
                 ("figures.json", missing("figures.json"))]
        for number, (name, edit) in enumerate(cases):
            with self.subTest(name, number=number):
                for path in self.references.iterdir():
                    path.unlink()
                self.write_references(edit)
                code, stdout, stderr = self.run_collect()
                self.assertEqual((code, stdout), (2, ""))
                self.assertEqual(len(stderr.splitlines()), 1)
                self.assertTrue(stderr.startswith(f"{name}: "), stderr)
                self.assertNotIn("Traceback", stderr)
                self.assertFalse(self.out.exists())

    def test_a_manual_value_of_another_version_is_compared_with_the_data_of_that_version(self):
        """다른 버전에 적은 수동 값은 그 버전의 데이터 폴더로 보고(지금 커밋의 것이 먼저다), 없으면 풀린다"""
        line = {"target": DOG_UNIQUE, "buffy": False, "part": "description.VALUE1", "value": 30,
                "gameVersion": OLD_VERSION, "template": STAR_SENTENCE, "column": None, "evidence": ["dog-bite"]}
        self.write_references(lambda files: files["manual-values.json"].append(line))

        def star_power_value():
            self.assertEqual(self.run_collect()[0], 0)
            return self.read("documents/16000000.json")["starPowers"][0]["description"]["values"]["VALUE1"]

        self.assertIsNone(star_power_value())
        self.write_data(self.root / "brawler-info-data" / f"{OLD_VERSION}-0000000",
                        lambda rows: rows["cards"][3].update(Value="20"))
        self.assertIsNone(star_power_value())
        self.write_data(self.root / "brawler-info-data" / f"{OLD_VERSION}-{COMMIT[:7]}")
        self.assertEqual(star_power_value(), 30)


if __name__ == "__main__":
    unittest.main()
