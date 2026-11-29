import copy
import tempfile
import unittest
from pathlib import Path

import figures
import tables
import texts
from fixtures import write_tables
from tables import MissingColumn, MissingRow, MissingTable

FIGURES_PATH = Path(__file__).resolve().parent.parent / "references" / "figures.json"
Value = figures.Value
NO_EVIDENCE = {"evidence": {"base": [], "buffy": []}}


def class_evidence(baseline=(), between=()):
    return {"baseline": {"evidence": {"base": list(baseline), "buffy": []}},
            "between": {"evidence": {"base": list(between), "buffy": []}}}


# The figure rules of these tests, made here so that adding evidence to references/figures.json changes none of them.
RULES = {"health": {"evidence": {"base": ["s"], "buffy": []}},
         "figure:attack:TID_STAT_DAMAGE": {"evidence": {"base": ["s"], "buffy": []}},
         "figure:attack:TID_STAT_SHIELD": NO_EVIDENCE,
         "figure:super:TID_STAT_DAMAGE": NO_EVIDENCE,
         "figure:super:TID_STAT_SHIELD": {"evidence": {"base": ["s"], "buffy": []}},
         "cooldown:accessory": {"evidence": {"base": ["s"], "buffy": []}},
         "cooldown:skill": {"evidence": {"base": [], "buffy": ["s"]}},
         "speedPercent": {"evidence": {"base": ["s"], "buffy": ["s"]}},
         "damagePercent": {"evidence": {"base": ["s"], "buffy": ["s"]}},
         "shieldPercent": {"evidence": {"base": ["s"], "buffy": ["s"]}},
         "class:movementSpeed": {"classes": {"2": class_evidence(baseline=["s"])}},
         "class:recharge": {"classes": {"2": class_evidence(baseline=["s"])}},
         "class:castingRange": {"classes": {"3": class_evidence(between=["s"])}}}

CLASSES = {"MOVEMENT_SPEED_CLASSES": ["600", "665", "750", "800", "855"],
           "RELOAD_SPEED_CLASSES": ["2200", "2000", "1500", "1400", "1000"],
           "RANGE_CLASSES": ["11", "20", "27", "30"]}
TEXTS = {
    "kr": {"TID_STAT_DAMAGE": "피해량", "TID_STAT_HEAL": "치유량", "TID_STAT_SHIELD": "보호막",
           "TID_HERO_INFO_ATTACK_SPEED": "재장전 속도", "TID_HERO_INFO_ATTACK_RANGE": "사정거리",
           "TID_HERO_INFO_SPEED_1": "느림", "TID_HERO_INFO_SPEED_2": "보통", "TID_HERO_INFO_SPEED_3": "빠름",
           "TID_HERO_INFO_RANGE_3": "초장거리"},
    "texts": {"TID_STAT_DAMAGE": "Damage", "TID_STAT_SHIELD": "Shield",
              "TID_HERO_INFO_ATTACK_SPEED": "Reload speed", "TID_HERO_INFO_ATTACK_RANGE": "Range",
              "TID_HERO_INFO_SPEED_1": "SLOW", "TID_HERO_INFO_SPEED_2": "NORMAL", "TID_HERO_INFO_SPEED_3": "FAST",
              "TID_HERO_INFO_RANGE_3": "VERY LONG"},
}


def write_data(folder, client_globals=None):
    """A brawler (Hero) with an attack, a super, two gadgets and buddy rows, a faster brawler (Fast), and a brawler
    (Zero) whose cells are 0 or less and whose classes stand on or between other baselines than those of Hero."""
    tables_ = {
        "characters": [{"Name": "Hero", "Hitpoints": "3300", "Speed": "750", "OverchargeSpeedPercent": "20",
                        "OverchargeDamagePercent": "5", "OverchargeShieldPercent": "5"},
                       {"Name": "Fast", "Hitpoints": "", "Speed": "800", "OverchargeSpeedPercent": "",
                        "OverchargeDamagePercent": "", "OverchargeShieldPercent": ""},
                       {"Name": "Zero", "Hitpoints": "0", "Speed": "700", "OverchargeSpeedPercent": "0",
                        "OverchargeDamagePercent": "-5", "OverchargeShieldPercent": "0"}],
        "cards": [{"Name": "Hero_abi", "MetaType": "2", "Skill": "HeroWeapon", "PowerNumberTID": "TID_STAT_DAMAGE",
                   "PowerNumber2TID": "TID_STAT_HEAL", "PowerNumber3TID": "", "PowerNumber4TID": ""},
                  {"Name": "Hero_ulti", "MetaType": "3", "Skill": "HeroUlti", "PowerNumberTID": "TID_STAT_SHIELD",
                   "PowerNumber2TID": "", "PowerNumber3TID": "", "PowerNumber4TID": ""},
                  {"Name": "Fast_abi", "MetaType": "2", "Skill": "FastWeapon", "PowerNumberTID": "TID_STAT_DAMAGE",
                   "PowerNumber2TID": "", "PowerNumber3TID": "", "PowerNumber4TID": ""},
                  {"Name": "Burst_abi", "MetaType": "2", "Skill": "BurstWeapon", "PowerNumberTID": "TID_STAT_DAMAGE"},
                  {"Name": "Untimed_abi", "MetaType": "2", "Skill": "UntimedWeapon",
                   "PowerNumberTID": "TID_STAT_DAMAGE"},
                  {"Name": "Shield_abi", "MetaType": "2", "Skill": "ShieldWeapon", "PowerNumberTID": "TID_STAT_SHIELD"},
                  {"Name": "Strike_ulti", "MetaType": "3", "Skill": "StrikeUlti", "PowerNumberTID": "TID_STAT_DAMAGE"},
                  {"Name": "Hero_Cover", "MetaType": "5", "Skill": "Cover"},
                  {"Name": "Hero_Knockback", "MetaType": "5", "Skill": "Knockback"},
                  {"Name": "Hero_Blank", "MetaType": "5", "Skill": "Blank"},
                  {"Name": "Zero_abi", "MetaType": "2", "Skill": "ZeroWeapon", "PowerNumberTID": "TID_STAT_DAMAGE"},
                  {"Name": "Blank_abi", "MetaType": "2", "Skill": "BlankWeapon", "PowerNumberTID": "TID_STAT_DAMAGE"},
                  {"Name": "Pattern_abi", "MetaType": "2", "Skill": "PatternWeapon",
                   "PowerNumberTID": "TID_STAT_DAMAGE"},
                  {"Name": "Percent_abi", "MetaType": "2", "Skill": "PercentWeapon",
                   "PowerNumberTID": "TID_STAT_DAMAGE"},
                  {"Name": "Zero_ulti", "MetaType": "3", "Skill": "ZeroUlti", "PowerNumberTID": "TID_STAT_SHIELD"},
                  {"Name": "Zero_Cover", "MetaType": "5", "Skill": "ZeroCover"},
                  {"Name": "Zero_Knockback", "MetaType": "5", "Skill": "ZeroKnockback"}],
        "skills": [{"Name": "HeroWeapon", "Damage": "1080", "NumBulletsInOneAttack": "1", "ActiveTime": "150",
                    "MsBetweenAttacks": "100", "RechargeTime": "1500",
                    "CastingRange": "28", "Projectiles": "HeroProjectile", "BonusSkillCooldown": ""},
                   {"Name": "HeroUlti", "Damage": "", "NumBulletsInOneAttack": "1", "RechargeTime": "",
                    "CastingRange": "28", "Projectiles": "HeroUltiProjectile", "BonusSkillCooldown": ""},
                   {"Name": "FastWeapon", "Damage": "600", "NumBulletsInOneAttack": "3", "RechargeTime": "2100",
                    "CastingRange": "28", "Projectiles": "", "BonusSkillCooldown": ""},
                   {"Name": "BurstWeapon", "Damage": "500", "NumBulletsInOneAttack": "1", "ActiveTime": "650",
                    "MsBetweenAttacks": "100"},
                   {"Name": "UntimedWeapon", "Damage": "300", "NumBulletsInOneAttack": "1", "ActiveTime": "",
                    "MsBetweenAttacks": "100"},
                   {"Name": "ShieldWeapon", "NumBulletsInOneAttack": "1", "Projectiles": "HeroUltiProjectile"},
                   {"Name": "StrikeUlti", "Damage": "1000", "NumBulletsInOneAttack": "1", "ActiveTime": "150",
                    "MsBetweenAttacks": "100"},
                   {"Name": "KnockbackSkill", "Damage": "260", "NumBulletsInOneAttack": "1", "RechargeTime": "",
                    "CastingRange": "", "Projectiles": "", "BonusSkillCooldown": "26000"},
                   {"Name": "ZeroWeapon", "Damage": "0", "NumBulletsInOneAttack": "1", "ActiveTime": "150",
                    "MsBetweenAttacks": "100", "RechargeTime": "1600", "CastingRange": "30"},
                   {"Name": "BlankWeapon", "Damage": "", "NumBulletsInOneAttack": "1", "ActiveTime": "150",
                    "MsBetweenAttacks": "100"},
                   {"Name": "PatternWeapon", "Damage": "2000", "NumBulletsInOneAttack": "1", "ActiveTime": "150",
                    "MsBetweenAttacks": "100", "AttackPattern": "HoldToBuildUpDamage"},
                   {"Name": "PercentWeapon", "Damage": "1100", "NumBulletsInOneAttack": "1", "ActiveTime": "150",
                    "MsBetweenAttacks": "100", "PercentDamage": "39"},
                   {"Name": "ZeroUlti", "Projectiles": "ZeroProjectile"},
                   {"Name": "ZeroSkill", "BonusSkillCooldown": "0"}],
        "projectiles_logic": [{"Name": "HeroProjectile", "ConsumableShield": ""},
                              {"Name": "HeroUltiProjectile", "ConsumableShield": "2600"},
                              {"Name": "ZeroProjectile", "ConsumableShield": "0"}],
        "accessories": [{"Name": "Cover", "Cooldown": "320", "Skill": ""},
                        {"Name": "Knockback", "Cooldown": "", "Skill": "KnockbackSkill"},
                        {"Name": "KnockbackBuddy", "Cooldown": "", "Skill": "KnockbackSkill"},
                        {"Name": "Blank", "Cooldown": "", "Skill": ""},
                        {"Name": "ZeroCover", "Cooldown": "0", "Skill": ""},
                        {"Name": "ZeroKnockback", "Cooldown": "", "Skill": "ZeroSkill"}],
        "buddies": [{"Name": "Hero_Gadget_1", "Accessory": "KnockbackBuddy"},
                    {"Name": "Hero_Gadget_2", "Accessory": ""},
                    {"Name": "Hero_Overcharge", "Accessory": ""},
                    {"Name": "Zero_Gadget", "Accessory": "ZeroKnockback"}],
    }
    if client_globals is not None:
        tables_["client_globals"] = client_globals
    write_tables(folder, tables_, TEXTS)


def class_rows(column="NumberArray"):
    return [{"Name": name, column: values} for name, values in CLASSES.items()]


class FiguresTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        data = Path(self.tmp.name) / "data"
        write_data(data, class_rows())
        self.tables = tables.load(data)
        self.texts = texts.load(data)
        self.rules = figures.FigureRules(copy.deepcopy(RULES))
        self.brawlers = self.tables.table("characters")
        self.cards = self.tables.table("cards")
        self.buddies = self.tables.table("buddies")

    def test_health_is_twice_the_hitpoints(self):
        """체력은 Hitpoints 의 두 배다"""
        value = figures.health(self.brawlers.row("Hero"), self.rules)
        self.assertEqual(value, Value(6600, "computed", "health"))
        self.assertIsInstance(value.value, int)
        self.assertEqual(figures.health(self.brawlers.row("Fast"), self.rules), Value(None, "unknown", "health"))

    def test_a_rule_without_evidence_for_the_state_gives_a_value_that_is_unknown(self):
        """상태의 근거가 없으면 같은 규칙이라도 unknown 이다"""
        card = self.cards.row("Hero_Knockback")
        buddy = self.buddies.row("Hero_Gadget_1")
        self.assertEqual(figures.cooldown(card, buddy, self.tables, self.rules),
                         Value(26, "computed", "cooldown:skill"))
        value = figures.cooldown(card, None, self.tables, self.rules)
        self.assertEqual(value, Value(26, "unknown", "cooldown:skill"))
        self.assertIsInstance(value.value, int)

    def test_an_accessory_cooldown_is_seconds_of_twenty_ticks(self):
        """액세서리에 Cooldown 이 있으면 20으로 나눈 초다"""
        value = figures.cooldown(self.cards.row("Hero_Cover"), None, self.tables, self.rules)
        self.assertEqual(value, Value(16, "computed", "cooldown:accessory"))
        self.assertIsInstance(value.value, int)

    def test_the_buffy_cooldown_is_unknown_when_the_buddy_row_names_no_accessory(self):
        """버피 행의 Accessory 가 비면 버피 상태의 재사용 대기는 unknown 이다"""
        card = self.cards.row("Hero_Cover")
        self.assertEqual(figures.cooldown(card, self.buddies.row("Hero_Gadget_2"), self.tables, self.rules),
                         figures.NO_RULE)

    def test_an_accessory_without_either_cooldown_has_no_value(self):
        """액세서리에 Cooldown 도 스킬의 BonusSkillCooldown 도 없으면 값 없이 unknown 이다"""
        self.assertEqual(figures.cooldown(self.cards.row("Hero_Blank"), None, self.tables, self.rules),
                         figures.NO_RULE)

    def test_figure_lines_follow_the_power_number_tids_and_a_line_without_a_rule_is_unknown(self):
        """수치 줄은 PowerNumberTID 의 순서대로 나오고 규칙이 없는 줄은 값이 unknown 이다"""
        lines = figures.skill_figures(self.cards.row("Hero_abi"), self.tables, self.texts, self.rules)
        self.assertEqual(lines, [
            ({"ko": "피해량", "en": "Damage"}, Value(2160, "computed", "figure:attack:TID_STAT_DAMAGE")),
            ({"ko": "치유량"}, figures.NO_RULE),
            ({"ko": "재장전 속도", "en": "Reload speed"},
             Value({"ko": "보통", "en": "NORMAL"}, "computed", "class:recharge", 2, "baseline")),
            ({"ko": "사정거리", "en": "Range"},
             Value({"ko": "초장거리", "en": "VERY LONG"}, "computed", "class:castingRange", 3, "between")),
        ])
        lines = figures.skill_figures(self.cards.row("Hero_ulti"), self.tables, self.texts, self.rules)
        self.assertEqual(lines, [({"ko": "보호막", "en": "Shield"},
                                  Value(5200, "computed", "figure:super:TID_STAT_SHIELD"))])

    def test_the_damage_of_a_skill_that_fires_many_bullets_at_once_is_unknown(self):
        """한 번에 여러 발을 쏘는 스킬의 피해량은 unknown 이다"""
        name, value = figures.skill_figures(self.cards.row("Fast_abi"), self.tables, self.texts, self.rules)[0]
        self.assertEqual(name, {"ko": "피해량", "en": "Damage"})
        self.assertEqual(value, Value(1200, "unknown", "figure:attack:TID_STAT_DAMAGE"))
        self.assertIsInstance(value.value, int)

    def first_figure(self, card):
        return figures.skill_figures(self.cards.row(card), self.tables, self.texts, self.rules)[0][1]

    def test_the_damage_of_a_super_card_is_unknown_even_with_a_value(self):
        """특수 공격 카드의 피해량은 값이 나와도 unknown 이다"""
        self.assertEqual(self.first_figure("Strike_ulti"), Value(2000, "unknown", "figure:super:TID_STAT_DAMAGE"))

    def test_the_shield_of_an_attack_card_is_unknown_even_with_a_value(self):
        """일반 공격 카드의 보호막은 값이 나와도 unknown 이다"""
        self.assertEqual(self.first_figure("Shield_abi"), Value(5200, "unknown", "figure:attack:TID_STAT_SHIELD"))

    def test_the_damage_of_a_one_bullet_skill_that_keeps_firing_is_unknown(self):
        """연사 구간이 있는 한 발 스킬의 피해량은 unknown 이다"""
        self.assertEqual(self.first_figure("Burst_abi"), Value(1000, "unknown", "figure:attack:TID_STAT_DAMAGE"))

    def test_the_damage_is_unknown_when_active_time_or_ms_between_attacks_is_empty(self):
        """ActiveTime 이나 MsBetweenAttacks 가 비면 피해량은 unknown 이다"""
        self.assertEqual(self.first_figure("Untimed_abi"), Value(600, "unknown", "figure:attack:TID_STAT_DAMAGE"))

    def test_the_movement_speed_of_a_brawler_in_a_class_without_evidence_is_unknown(self):
        """단계의 근거가 없는 브롤러의 이동 속도는 unknown 이다"""
        value = figures.movement_speed(self.brawlers.row("Fast"), self.tables, self.texts, self.rules)
        self.assertEqual(value, Value({"ko": "빠름", "en": "FAST"}, "unknown", "class:movementSpeed", 3, "baseline"))

    def test_a_class_with_evidence_is_its_word_in_each_language(self):
        """근거가 있는 단계는 언어별 낱말이다"""
        value = figures.movement_speed(self.brawlers.row("Hero"), self.tables, self.texts, self.rules)
        self.assertEqual(value, Value({"ko": "보통", "en": "NORMAL"}, "computed", "class:movementSpeed", 2, "baseline"))

    def test_the_recharge_class_is_the_number_of_baselines_above_the_value(self):
        """재장전은 값보다 큰 기준의 수가 단계다"""
        hero = figures.skill_figures(self.cards.row("Hero_abi"), self.tables, self.texts, self.rules)[2][1]
        self.assertEqual(hero, Value({"ko": "보통", "en": "NORMAL"}, "computed", "class:recharge", 2, "baseline"))
        fast = figures.skill_figures(self.cards.row("Fast_abi"), self.tables, self.texts, self.rules)[1][1]
        self.assertEqual(fast, Value({"ko": "느림", "en": "SLOW"}, "unknown", "class:recharge", 1, "between"))

    def test_hyper_charge_percents_are_the_overcharge_columns_and_the_duration_is_unknown(self):
        """하이퍼차지의 증가 수치는 Overcharge 열 그대로이고 지속 시간은 unknown 이다"""
        hero = self.brawlers.row("Hero")
        expected = {"duration": figures.NO_RULE, "speedPercent": Value(20, "computed", "speedPercent"),
                    "damagePercent": Value(5, "computed", "damagePercent"),
                    "shieldPercent": Value(5, "computed", "shieldPercent")}
        self.assertEqual(figures.hyper_charge(hero, None, self.rules), expected)
        self.assertEqual(figures.hyper_charge(hero, self.buddies.row("Hero_Overcharge"), self.rules), expected)
        self.assertEqual(figures.hyper_charge(self.brawlers.row("Fast"), None, self.rules)["speedPercent"],
                         Value(None, "unknown", "speedPercent"))

    def test_a_rule_without_a_place_to_read_or_evidence_of_another_shape_stops_the_load(self):
        """읽는 자리를 모르는 규칙이나 꼴이 다른 근거는 받지 않는다"""
        for rules in [{"figure:attack:TID_STAT_HEAL": {"evidence": {"base": ["a"], "buffy": []}}},
                      {"figure:TID_STAT_DAMAGE": {"evidence": {"base": ["a"], "buffy": []}}},
                      {"health": {"evidence": ["gus-health"]}},
                      {"health": {"evidence": {"base": ["gus-health"]}}},
                      {"class:recharge": {"evidence": {"base": ["a"], "buffy": []}}},
                      {"class:recharge": {"classes": {"two": class_evidence(baseline=["a"])}}},
                      {"class:recharge": {"classes": {"02": class_evidence(baseline=["a"])}}},
                      {"class:recharge": {"classes": {" 2": class_evidence(baseline=["a"])}}},
                      {"class:recharge": {"classes": {"2": {"evidence": {"base": ["a"], "buffy": []}}}}},
                      {"class:recharge": {"classes": {"2": {"baseline": {"evidence": {"base": ["a"], "buffy": []}}}}}},
                      {"class:recharge": {"classes": {"2": {**class_evidence(), "near": NO_EVIDENCE}}}}]:
            with self.subTest(rules):
                with self.assertRaises(ValueError):
                    figures.FigureRules(rules)

    def test_missing_class_baselines_raise_missing_column_or_missing_table(self):
        """기준 배열이 없으면 MissingColumn 이나 MissingTable 이 올라온다"""
        for name, client_globals, error in [("no table", None, MissingTable),
                                            ("no column", class_rows("Values"), MissingColumn)]:
            with self.subTest(name):
                data = Path(self.tmp.name) / name
                write_data(data, client_globals)
                tables_ = tables.load(data)
                texts_ = texts.load(data)
                with self.assertRaises(error):
                    figures.movement_speed(tables_.table("characters").row("Hero"), tables_, texts_, self.rules)
                with self.assertRaises(error):
                    figures.skill_figures(tables_.table("cards").row("Hero_abi"), tables_, texts_, self.rules)

    def test_a_missing_baseline_row_raises_missing_row(self):
        """기준 배열의 행이 없으면 MissingRow 가 올라온다"""
        for row_name, read in [
                ("MOVEMENT_SPEED_CLASSES",
                 lambda tables_, texts_: figures.movement_speed(tables_.table("characters").row("Hero"), tables_,
                                                                texts_, self.rules)),
                ("RELOAD_SPEED_CLASSES",
                 lambda tables_, texts_: figures.skill_figures(tables_.table("cards").row("Hero_abi"), tables_,
                                                               texts_, self.rules)),
                ("RANGE_CLASSES",
                 lambda tables_, texts_: figures.skill_figures(tables_.table("cards").row("Hero_abi"), tables_,
                                                               texts_, self.rules))]:
            with self.subTest(row_name):
                data = Path(self.tmp.name) / row_name
                write_data(data, [row for row in class_rows() if row["Name"] != row_name])
                tables_ = tables.load(data)
                with self.assertRaises(MissingRow) as caught:
                    read(tables_, texts.load(data))
                self.assertEqual((caught.exception.table, caught.exception.name), ("client_globals", row_name))

    def test_the_committed_figure_rules_load(self):
        """커밋된 figures.json 이 읽힌다"""
        rules = figures.load(FIGURES_PATH)
        self.assertIn("health", rules)

    def test_a_figure_read_as_zero_or_less_is_unknown_like_an_empty_cell(self):
        """수치 판독기가 읽은 값이 0 이하이면 빈 칸과 같이 값 없이 unknown 이다"""
        damage = "figure:attack:TID_STAT_DAMAGE"
        self.assertEqual(self.first_figure("Zero_abi"), Value(None, "unknown", damage))
        self.assertEqual(self.first_figure("Blank_abi"), Value(None, "unknown", damage))
        self.assertEqual(self.first_figure("Zero_ulti"), Value(None, "unknown", "figure:super:TID_STAT_SHIELD"))
        zero = self.brawlers.row("Zero")
        self.assertEqual(figures.health(zero, self.rules), Value(None, "unknown", "health"))
        self.assertEqual(figures.hyper_charge(zero, None, self.rules), {
            "duration": figures.NO_RULE, "speedPercent": Value(None, "unknown", "speedPercent"),
            "damagePercent": Value(None, "unknown", "damagePercent"),
            "shieldPercent": Value(None, "unknown", "shieldPercent")})
        self.assertEqual(figures.cooldown(self.cards.row("Zero_Cover"), None, self.tables, self.rules),
                         Value(None, "unknown", "cooldown:accessory"))
        self.assertEqual(figures.cooldown(self.cards.row("Zero_Knockback"), self.buddies.row("Zero_Gadget"),
                                          self.tables, self.rules), Value(None, "unknown", "cooldown:skill"))

    def test_the_damage_of_an_attack_with_an_attack_pattern_or_a_percent_damage_is_unknown(self):
        """AttackPattern 이나 PercentDamage 가 채워진 스킬의 피해량은 값이 나와도 unknown 이다"""
        damage = "figure:attack:TID_STAT_DAMAGE"
        self.assertEqual(self.first_figure("Pattern_abi"), Value(4000, "unknown", damage))
        self.assertEqual(self.first_figure("Percent_abi"), Value(2200, "unknown", damage))

    def test_a_value_on_a_baseline_and_a_value_between_baselines_do_not_share_evidence(self):
        """기준과 같은 값과 기준 사이의 값은 서로의 근거로 채워지지 않는다"""
        hero, zero = self.brawlers.row("Hero"), self.brawlers.row("Zero")
        normal = {"ko": "보통", "en": "NORMAL"}
        self.assertEqual(figures.movement_speed(hero, self.tables, self.texts, self.rules),
                         Value(normal, "computed", "class:movementSpeed", 2, "baseline"))
        self.assertEqual(figures.movement_speed(zero, self.tables, self.texts, self.rules),
                         Value(normal, "unknown", "class:movementSpeed", 2, "between"))
        between = figures.FigureRules({"class:movementSpeed": {"classes": {"2": class_evidence(between=["s"])}}})
        self.assertEqual(figures.movement_speed(hero, self.tables, self.texts, between),
                         Value(normal, "unknown", "class:movementSpeed", 2, "baseline"))
        self.assertEqual(figures.movement_speed(zero, self.tables, self.texts, between),
                         Value(normal, "computed", "class:movementSpeed", 2, "between"))
        recharge, casting_range = figures.skill_figures(self.cards.row("Zero_abi"), self.tables, self.texts,
                                                        self.rules)[1:]
        self.assertEqual(recharge[1], Value(normal, "unknown", "class:recharge", 2, "between"))
        self.assertEqual(casting_range[1], Value({"ko": "초장거리", "en": "VERY LONG"}, "unknown",
                                                 "class:castingRange", 3, "baseline"))

    def test_the_words_of_a_class_are_in_korean_then_english(self):
        """단계 낱말과 줄 이름의 언어는 ko, en 순서다"""
        value = figures.movement_speed(self.brawlers.row("Hero"), self.tables, self.texts, self.rules)
        self.assertEqual(list(value.value), ["ko", "en"])
        name, _ = figures.skill_figures(self.cards.row("Hero_abi"), self.tables, self.texts, self.rules)[0]
        self.assertEqual(list(name), ["ko", "en"])


if __name__ == "__main__":
    unittest.main()
