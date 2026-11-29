"""Figures read from fixed places of the game tables: health, the figure lines of the attack and the super, the
class words of movement speed, recharge and casting range, gadget cooldowns and the hyper charge percents.
The places are in this code, chosen by rule id. The evidence of each rule is in references/figures.json, kept apart
for the base state and the buffy state, and a value is computed only when the rule has evidence for its state. A
class rule has its evidence by class number and by position: on a baseline, or between (or beyond) baselines."""
import json
from typing import NamedTuple

from expression import LEVEL_FACTOR, number, whole
from tables import MissingRow
from texts import LANGUAGES

STATES = ("base", "buffy")
POSITIONS = ("baseline", "between")
ATTACK_META_TYPE = "2"
CARD_TYPES = {ATTACK_META_TYPE: "attack", "3": "super"}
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
    """A figure, its basis and its rule; a class word also names its class number and its position."""
    value: object
    basis: str
    rule: str | None
    class_: int | None = None
    position: str | None = None


NO_RULE = Value(None, "unknown", None)


def linked(row, column, tables, table):
    """The row of the table named by the cell, or None when the cell is empty or names no row."""
    rows = tables.table(table)
    name = row.get(column)
    return rows.row(name) if name != "" else None


def positive(cell):
    """The number of a cell; a number of 0 or less says nothing the screen shows, so it is read like an empty cell."""
    value = number(cell)
    return value if value is not None and value > 0 else None


# A figure reader gives the level 1 number it reads, or None, and whether the evidence of its rule covers it.


def damage(skill, tables):
    return positive(skill.get("Damage")), True


def single_shot_damage(skill, tables):
    """Damage of an attack; the evidence covers one bullet per attack with no stretch of repeated fire, no attack
    pattern and no percent damage only. The game writes many bullets as <AMMO> x <DAMAGE>, a skill active for two
    attack intervals or more keeps firing, an attack pattern changes the damage as it goes (it builds up, the
    projectile changes), and a percent damage adds a share of the target's health."""
    active_time = number(skill.get("ActiveTime"))
    interval = number(skill.get("MsBetweenAttacks"))
    plain = skill.get("AttackPattern") == "" and skill.get("PercentDamage") == ""
    single = skill.get("NumBulletsInOneAttack") == "1" and active_time is not None and interval is not None \
        and active_time < 2 * interval and plain
    return positive(skill.get("Damage")), single


def shield(skill, tables):
    projectile = linked(skill, "Projectiles", tables, "projectiles_logic")
    return (positive(projectile.get("ConsumableShield")) if projectile is not None else None), True


# (card type, TID of the line) -> reader; the rule of a line is figure:<type>:<TID>.
FIGURE_READERS = {("attack", "TID_STAT_DAMAGE"): single_shot_damage, ("super", "TID_STAT_DAMAGE"): damage,
                  ("attack", "TID_STAT_SHIELD"): shield, ("super", "TID_STAT_SHIELD"): shield}
RULE_IDS = {"health", "cooldown:accessory", "cooldown:skill", *HYPER_CHARGE_COLUMNS, *CLASS_RULES,
            *(f"figure:{type_}:{tid}" for type_, tid in FIGURE_READERS)}


def states(rule, evidence):
    if not isinstance(evidence, dict) or set(evidence) != set(STATES) \
            or not all(isinstance(ids, list) and all(isinstance(item, str) for item in ids)
                       for ids in evidence.values()):
        raise ValueError(f"The evidence of rule {rule} is not {{\"base\": [id…], \"buffy\": [id…]}}")
    return evidence


def positions(rule, class_, entry):
    if not isinstance(entry, dict) or set(entry) != set(POSITIONS) \
            or not all(isinstance(entry[position], dict) for position in POSITIONS):
        raise ValueError(f"Class {class_} of rule {rule} is not {{\"baseline\": {{\"evidence\": …}}, "
                         f"\"between\": {{\"evidence\": …}}}}")
    return {position: states(f"{rule} {class_} {position}", entry[position].get("evidence"))
            for position in POSITIONS}


class FigureRules:
    """Evidence by rule id and state; a class rule has it by class number and position."""

    def __init__(self, rules):
        unknown = sorted(set(rules) - RULE_IDS)
        if unknown:
            raise ValueError(f"No place to read is known for rule {', '.join(unknown)}")
        self._rules = {}
        for rule, entry in rules.items():
            if rule in CLASS_RULES:
                if not isinstance(entry.get("classes"), dict):
                    raise ValueError(f"Class rule {rule} lacks its classes")
                if not all(key.isdecimal() and str(int(key)) == key for key in entry["classes"]):
                    raise ValueError(f"A class of rule {rule} is not a number written as it is (2, not 02)")
                self._rules[rule] = {int(key): positions(rule, key, value) for key, value in entry["classes"].items()}
            else:
                self._rules[rule] = states(rule, entry.get("evidence"))

    def __contains__(self, rule):
        return rule in self._rules

    def evidence(self, rule, buffy, class_=None, position=None):
        evidence = self._rules[rule] if class_ is None else self._rules[rule].get(class_, {}).get(position)
        return evidence["buffy" if buffy else "base"] if evidence is not None else []

    def citations(self):
        """(label, rule, class number, position, state, evidence ids) of every rule, class and state."""
        for rule, entry in self._rules.items():
            if rule in CLASS_RULES:
                for class_, by_position in entry.items():
                    for position, evidence in by_position.items():
                        for state in STATES:
                            yield f"{rule} {class_} {position}", rule, class_, position, state, evidence[state]
            else:
                for state in STATES:
                    yield rule, rule, None, None, state, entry[state]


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
    return judged(level(positive(brawler.get("Hitpoints"))), "health", rules.evidence("health", buffy=False))


def class_word(rule, value, tables, texts, rules):
    """The word of the class the value falls in: the number of baselines the value passes. Its evidence is that of
    the class at the position of the value, on one of the baselines or between them."""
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
    position = "baseline" if value in baselines else "between"
    evidence = rules.evidence(rule, buffy=False, class_=class_, position=position)
    return judged(name(f"{prefix}{class_}", texts) or None, rule, evidence)._replace(class_=class_, position=position)


def movement_speed(brawler, tables, texts, rules):
    return class_word("class:movementSpeed", number(brawler.get("Speed")), tables, texts, rules)


def figure(type_, tid, skill, tables, rules):
    rule = f"figure:{type_}:{tid}"
    if type_ is None or rule not in rules:
        return NO_RULE
    if skill is None:
        return Value(None, "unknown", rule)
    value, covered = FIGURE_READERS[(type_, tid)](skill, tables)
    return judged(level(value), rule, rules.evidence(rule, buffy=False) if covered else [])


def skill_figures(card, tables, texts, rules):
    """The figure lines of an attack or super card, (name in each language, value), in the order of its
    PowerNumberTIDs; an attack card adds the recharge and casting range lines after them."""
    skill = linked(card, "Skill", tables, "skills")
    type_ = CARD_TYPES.get(card.get("MetaType"))
    lines = [(name(tid, texts), figure(type_, tid, skill, tables, rules))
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
        rule, value = "cooldown:accessory", per(positive(accessory.get("Cooldown")), TICKS_PER_SECOND)
    else:
        skill = linked(accessory, "Skill", tables, "skills")
        if skill is None or skill.get("BonusSkillCooldown") == "":
            return NO_RULE
        rule, value = "cooldown:skill", per(positive(skill.get("BonusSkillCooldown")), MILLISECONDS_PER_SECOND)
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
        figures[rule] = judged(positive(brawler.get(column)), rule, rules.evidence(rule, buffy=buddy is not None))
    return figures
