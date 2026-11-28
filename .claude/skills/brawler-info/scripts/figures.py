"""Figures read from fixed places of the game tables: health, the figure lines of the attack and the super, the
class words of movement speed, recharge and casting range, gadget cooldowns and the hyper charge percents.
The places are in this code, chosen by rule id. The evidence of each rule is in references/figures.json, kept apart
for the base state and the buffy state, and a value is computed only when the rule has evidence for its state."""
import json
from typing import NamedTuple

from expression import LEVEL_FACTOR, number, whole
from tables import MissingRow
from texts import LANGUAGES

STATES = ("base", "buffy")
ATTACK_META_TYPE = "2"
CARD_KINDS = {ATTACK_META_TYPE: "attack", "3": "super"}
POWER_NUMBER_COLUMNS = ("PowerNumberTID", "PowerNumber2TID", "PowerNumber3TID", "PowerNumber4TID")
RECHARGE_TID = "TID_HERO_INFO_ATTACK_SPEED"
CASTING_RANGE_TID = "TID_HERO_INFO_ATTACK_RANGE"
TICKS_PER_SECOND = 20
MILLISECONDS_PER_SECOND = 1000
HYPER_CHARGE_COLUMNS = {"speedPercent": "OverchargeSpeedPercent", "damagePercent": "OverchargeDamagePercent",
                        "shieldPercent": "OverchargeShieldPercent"}
# Class rule -> the client_globals row of its baselines, the TID of its words without the class number, and
# whether the class counts the baselines above the value (a shorter recharge is faster) rather than below it.
CLASS_RULES = {"class:movementSpeed": ("MOVEMENT_SPEED_CLASSES", "TID_HERO_INFO_SPEED_", False),
               "class:recharge": ("RELOAD_SPEED_CLASSES", "TID_HERO_INFO_SPEED_", True),
               "class:castingRange": ("RANGE_CLASSES", "TID_HERO_INFO_RANGE_", False)}


class Value(NamedTuple):
    value: object
    basis: str
    rule: str | None


NO_RULE = Value(None, "unknown", None)


def linked(row, column, tables, table):
    """The row of the table named by the cell, or None when the cell is empty or names no row."""
    rows = tables.table(table)
    name = row.get(column)
    return rows.row(name) if name != "" else None


# A figure reader gives the level 1 number it reads, or None, and whether the evidence of its rule covers it.


def damage(skill, tables):
    return number(skill.get("Damage")), True


def single_shot_damage(skill, tables):
    """Damage of an attack; the evidence covers one bullet per attack with no stretch of repeated fire only. The game
    writes many bullets as <AMMO> x <DAMAGE>, and a skill active for two attack intervals or more keeps firing."""
    active_time = number(skill.get("ActiveTime"))
    interval = number(skill.get("MsBetweenAttacks"))
    single = skill.get("NumBulletsInOneAttack") == "1" and active_time is not None and interval is not None \
        and active_time < 2 * interval
    return number(skill.get("Damage")), single


def shield(skill, tables):
    projectile = linked(skill, "Projectiles", tables, "projectiles_logic")
    return (number(projectile.get("ConsumableShield")) if projectile is not None else None), True


# (card kind, TID of the line) -> reader; the rule of a line is figure:<kind>:<TID>.
FIGURE_READERS = {("attack", "TID_STAT_DAMAGE"): single_shot_damage, ("super", "TID_STAT_DAMAGE"): damage,
                  ("attack", "TID_STAT_SHIELD"): shield, ("super", "TID_STAT_SHIELD"): shield}
RULE_IDS = {"health", "cooldown:accessory", "cooldown:skill", *HYPER_CHARGE_COLUMNS, *CLASS_RULES,
            *(f"figure:{kind}:{tid}" for kind, tid in FIGURE_READERS)}


def states(rule, evidence):
    if not isinstance(evidence, dict) or set(evidence) != set(STATES) \
            or not all(isinstance(ids, list) and all(isinstance(item, str) for item in ids)
                       for ids in evidence.values()):
        raise ValueError(f"The evidence of rule {rule} is not {{\"base\": [id…], \"buffy\": [id…]}}")
    return evidence


class FigureRules:
    """Evidence by rule id and state; a class rule has it by class number."""

    def __init__(self, rules):
        unknown = sorted(set(rules) - RULE_IDS)
        if unknown:
            raise ValueError(f"No place to read is known for rule {', '.join(unknown)}")
        self._rules = {}
        for rule, entry in rules.items():
            if rule in CLASS_RULES:
                if not isinstance(entry.get("classes"), dict):
                    raise ValueError(f"Class rule {rule} lacks its classes")
                if not all(key.isdecimal() for key in entry["classes"]):
                    raise ValueError(f"A class of rule {rule} is not a number")
                self._rules[rule] = {int(key): states(rule, value.get("evidence"))
                                     for key, value in entry["classes"].items()}
            else:
                self._rules[rule] = states(rule, entry.get("evidence"))

    def __contains__(self, rule):
        return rule in self._rules

    def evidence(self, rule, buffy, class_=None):
        evidence = self._rules[rule] if class_ is None else self._rules[rule].get(class_)
        return evidence["buffy" if buffy else "base"] if evidence is not None else []


def load(path):
    with open(path, encoding="utf-8") as file:
        return FigureRules(json.load(file))


def judged(value, rule, evidence):
    if value is None:
        return Value(None, "unknown", rule)
    return Value(value, "computed" if evidence else "unknown", rule)


def level(value):
    return whole(value * LEVEL_FACTOR) if value is not None else None


def per(value, unit):
    return whole(value / unit) if value is not None else None


def name(tid, texts):
    """The text of the TID in each language; a language without it is left out."""
    return {language: text for language in LANGUAGES if (text := texts.get(language, tid)) is not None}


def health(brawler, rules):
    if "health" not in rules:
        return NO_RULE
    return judged(level(number(brawler.get("Hitpoints"))), "health", rules.evidence("health", buffy=False))


def class_word(rule, value, tables, texts, rules):
    """The word of the class the value falls in: the number of baselines the value passes."""
    if rule not in rules:
        return NO_RULE
    row_name, prefix, above = CLASS_RULES[rule]
    row = tables.table("client_globals").row(row_name)
    if row is None:
        raise MissingRow("client_globals", row_name)
    baselines = [number(cell) for cell in row.values("NumberArray")]
    if value is None or not baselines or None in baselines:
        return Value(None, "unknown", rule)
    class_ = sum(baseline > value if above else baseline < value for baseline in baselines)
    return judged(name(f"{prefix}{class_}", texts) or None, rule, rules.evidence(rule, buffy=False, class_=class_))


def movement_speed(brawler, tables, texts, rules):
    return class_word("class:movementSpeed", number(brawler.get("Speed")), tables, texts, rules)


def figure(kind, tid, skill, tables, rules):
    rule = f"figure:{kind}:{tid}"
    if kind is None or rule not in rules:
        return NO_RULE
    if skill is None:
        return Value(None, "unknown", rule)
    value, covered = FIGURE_READERS[(kind, tid)](skill, tables)
    return judged(level(value), rule, rules.evidence(rule, buffy=False) if covered else [])


def skill_figures(card, tables, texts, rules):
    """The figure lines of an attack or super card, (name in each language, value), in the order of its
    PowerNumberTIDs; an attack card adds the recharge and casting range lines after them."""
    skill = linked(card, "Skill", tables, "skills")
    kind = CARD_KINDS.get(card.get("MetaType"))
    lines = [(name(tid, texts), figure(kind, tid, skill, tables, rules))
             for tid in (card.get(column) for column in POWER_NUMBER_COLUMNS) if tid != ""]
    if card.get("MetaType") == ATTACK_META_TYPE:
        for tid, rule, column in [(RECHARGE_TID, "class:recharge", "RechargeTime"),
                                  (CASTING_RANGE_TID, "class:castingRange", "CastingRange")]:
            value = number(skill.get(column)) if skill is not None else None
            lines.append((name(tid, texts), class_word(rule, value, tables, texts, rules)))
    return lines


def cooldown(card, buddy, tables, rules):
    """Cooldown of a gadget in seconds, from the accessory of the card, or of the buddy row in the buffy state:
    its Cooldown in ticks when it has one, else the BonusSkillCooldown of its skill in milliseconds."""
    buffy = buddy is not None
    accessory = linked(buddy if buffy else card, "Accessory" if buffy else "Skill", tables, "accessories")
    if accessory is None:
        return NO_RULE
    if accessory.get("Cooldown") != "":
        rule, value = "cooldown:accessory", per(number(accessory.get("Cooldown")), TICKS_PER_SECOND)
    else:
        skill = linked(accessory, "Skill", tables, "skills")
        if skill is None or skill.get("BonusSkillCooldown") == "":
            return NO_RULE
        rule, value = "cooldown:skill", per(number(skill.get("BonusSkillCooldown")), MILLISECONDS_PER_SECOND)
    if rule not in rules:
        return NO_RULE
    return judged(value, rule, rules.evidence(rule, buffy))


def hyper_charge(brawler, buddy, rules):
    """The hyper charge figures of the brawler, in the buffy state when the buddy row is given. No rule reads the
    duration."""
    figures = {"duration": NO_RULE}
    for rule, column in HYPER_CHARGE_COLUMNS.items():
        if rule not in rules:
            figures[rule] = NO_RULE
            continue
        figures[rule] = judged(number(brawler.get(column)), rule, rules.evidence(rule, buffy=buddy is not None))
    return figures
