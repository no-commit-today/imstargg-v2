"""The cause rules table: evidence grade, tier, grouping unit, candidate and alternative of every cause."""
import json
from pathlib import Path

REFERENCES = Path(__file__).resolve().parent.parent / "references"

GRADES = ("confirmed", "inferred", "inferred-no-screen", "unknown")
TIERS = ("element", "global", "minor")
UNITS = ("tileSet", "mode", "side", "element", "map", "rule", "symbol", "design")
ALTERNATIVE_KINDS = ("scene", "render")
TEXT_FIELDS = ("label", "candidate", "basis", "resolveBy")
FIELDS = {*TEXT_FIELDS, "grade", "tier", "unit", "names", "alternative"}
OPTIONAL_FIELDS = {"alternativeDescription"}
TABLE_FIELDS = {"version", "about", "confirmed", "causes"}


def _text(value):
    return isinstance(value, str) and value.strip() != ""


def _check_rule(cause, rule, causes):
    if not isinstance(rule, dict):
        raise ValueError(f"{cause}: rule must be an object")
    missing, extra = sorted(FIELDS - rule.keys()), sorted(rule.keys() - FIELDS - OPTIONAL_FIELDS)
    if missing:
        raise ValueError(f"{cause}: {missing[0]} is missing")
    if extra:
        raise ValueError(f"{cause}: {extra[0]} is not a rules table field")
    for field in TEXT_FIELDS:
        if not _text(rule[field]):
            raise ValueError(f"{cause}: {field} must be a non-empty string")
    if "alternativeDescription" in rule and not _text(rule["alternativeDescription"]):
        raise ValueError(f"{cause}: alternativeDescription must be a non-empty string")
    for field, allowed in (("grade", GRADES), ("tier", TIERS), ("unit", UNITS)):
        if rule[field] not in allowed:
            raise ValueError(f"{cause}: {field} {rule[field]!r} is not one of {', '.join(allowed)}")
    names = rule["names"]
    if not isinstance(names, list) or not all(_text(name) for name in names) or len(set(names)) != len(names):
        raise ValueError(f"{cause}: names must be a list of distinct export names")
    alternative = rule["alternative"]
    if alternative is not None:
        if not (isinstance(alternative, dict) and len(alternative) == 1
                and next(iter(alternative)) in ALTERNATIVE_KINDS):
            raise ValueError(f"{cause}: alternative must be null, {{\"scene\": cause}} or {{\"render\": cause}}")
        target = next(iter(alternative.values()))
        if not isinstance(target, str) or target not in causes:
            raise ValueError(f"{cause}: alternative {target!r} is not a cause in the table")


def load_rules(path=REFERENCES / "rules.json") -> dict[str, dict]:
    """Cause id -> rule. Raises ValueError("<cause>: <field> …") when the table is malformed."""
    path = Path(path)
    table = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(table, dict) or table.keys() != TABLE_FIELDS:
        raise ValueError(f"{path.name}: the table must have exactly {', '.join(sorted(TABLE_FIELDS))}")
    if table["version"] != 1:
        raise ValueError(f"{path.name}: version {table['version']!r} is not 1")
    if not _text(table["about"]):
        raise ValueError(f"{path.name}: about must be a non-empty string")
    confirmed = table["confirmed"]
    if not isinstance(confirmed, dict) or not all(_text(text) for text in confirmed.values()):
        raise ValueError(f"{path.name}: confirmed must map rule ids to non-empty strings")
    causes = table["causes"]
    if not isinstance(causes, dict) or not causes:
        raise ValueError(f"{path.name}: causes must be a non-empty object")
    for cause, rule in causes.items():
        _check_rule(cause, rule, causes)
    return causes


def blocks(rule: dict) -> bool:
    """Whether a hit of this rule keeps a map from uploading until it is approved. A confirmed rule never does."""
    if rule["grade"] == "confirmed":
        return False
    return rule["tier"] == "global" or (rule["tier"] == "element" and rule["grade"] in ("unknown", "inferred-no-screen"))
