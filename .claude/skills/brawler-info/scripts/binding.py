"""Fill a placeholder that is not an expression (<VALUE1>, <time>) in one of two ways, each bound to the English
sentence it was written for and to its source: a meaning says the placeholder of that card equals an expression,
and a manual value is a number a person wrote down with its evidence. A meaning follows a new value of its
expression while the sentence stays; a manual value is unbound once its sentence or its source rows change."""
import json
from typing import NamedTuple

from expression import evaluate
from tables import BRAWLER_ID_BASE, CARD_ID_BASE, brawler_id, card_id

# The tables whose rows a card names in its cells, followed step by step; characters rows are not followed.
LINKED_TABLES = ("accessories", "skills", "projectiles_logic", "area_effects_logic", "status_effects_logic",
                 "traits", "buddies", "items_logic", "components_logic")
SOURCE_META_TYPES = ("2", "3")
# MetaType of an attack or super card -> the sentence part of the brawler its description fills.
SKILL_SENTENCE_PARTS = {"2": "attack.description", "3": "super.description"}
DESCRIPTION_SUFFIX = "_DESC"
# The keys the code reads from every meaning line and manual value line; "source" is read only when evidence is empty.
MEANING_KEYS = ("target", "buffy", "placeholder", "expression", "template", "gameVersion", "value", "evidence")
MANUAL_VALUE_KEYS = ("target", "buffy", "part", "value", "gameVersion", "template", "column", "evidence")


class Resolved(NamedTuple):
    value: object
    basis: str
    unbound: str | None
    changes: list[str]


def template(texts, tid):
    """The English sentence as the game writes it, tags and placeholders included."""
    return texts.get("en", tid)


def linked_rows(card, tables):
    """The card row and every row of the linked tables that a row already found names in a cell, one step at a
    time; a cell of names joined by ; names each of them."""
    linked = [tables.table(name) for name in LINKED_TABLES]
    rows = [card]
    found = {(card.table, card.name)}
    for row in rows:
        for column in tables.table(row.table).columns[1:]:
            for cell in row.values(column):
                for name in cell.split(";"):
                    for table in linked:
                        target = table.row(name) if name != "" else None
                        if target is not None and (table.name, name) not in found:
                            found.add((table.name, name))
                            rows.append(target)
    return rows


def resolve_meaning(entry, card, buddy, tables, texts, words):
    """The value of the placeholder by its meaning: seen while the expression gives the value written down,
    computed with the change when it gives another, unknown when the expression has a word without evidence."""
    if card_id(card) != entry["target"]:
        raise ValueError(f"The meaning of {entry['target']} is resolved with card {card_id(card)}")
    if entry["buffy"]:
        if buddy is None:
            return Resolved(None, "unknown", f"The meaning of {entry['target']} is for the buffy sentence, and "
                                             f"there is no buddy row", [])
        tid = buddy.get("DescriptionTID")
    else:
        tid = card.get("TID") + DESCRIPTION_SUFFIX
    if template(texts, tid) != entry["template"]:
        return Resolved(None, "unknown", f"The English sentence of {tid} is not the one the meaning of "
                                         f"{entry['placeholder']} was written for", [])
    outcome = evaluate(entry["expression"], card, buddy, tables, words)
    if outcome.basis != "computed":
        return Resolved(outcome.value, "unknown", None, [])
    if outcome.value == entry["value"]:
        return Resolved(outcome.value, "seen", None, [])
    return Resolved(outcome.value, "computed", None, [f"{entry['expression']} {entry['value']} → {outcome.value}"])


def with_keys(entries, keys, path):
    """The lines of a file, each a dict with every key the code reads; a line that is not stops the load, naming the
    line (from 1) and the keys it lacks."""
    if not isinstance(entries, list):
        raise ValueError(f"{path} is not a list of lines")
    for number, entry in enumerate(entries, start=1):
        if not isinstance(entry, dict):
            raise ValueError(f"line {number} of {path} is not an object")
        lacking = [key for key in keys if key not in entry]
        if lacking:
            raise ValueError(f"line {number} of {path} lacks {', '.join(lacking)}")
        if not isinstance(entry["target"], int) or isinstance(entry["target"], bool):
            raise ValueError(f"line {number} of {path} has target {json.dumps(entry['target'])}, not a whole number")
        if not isinstance(entry["buffy"], bool):
            raise ValueError(f"line {number} of {path} has buffy {json.dumps(entry['buffy'])}, not true or false")
    return entries


def load_meanings(path):
    """The meaning lines of a file. A meaning is seen on the screen of its card only, so a line whose evidence is
    not a non-empty list of screen record ids stops the load."""
    with open(path, encoding="utf-8") as file:
        entries = with_keys(json.load(file), MEANING_KEYS, path)
    for entry in entries:
        ids = entry["evidence"]
        if not isinstance(ids, list) or not ids or not all(isinstance(id, str) for id in ids):
            raise ValueError(f"The evidence of the meaning of {entry['target']} {entry['placeholder']} in {path} is "
                             f"not a non-empty list of screen record ids")
    return entries


def load_manual_values(path):
    """The manual value lines of a file. The evidence of a line is a list of screen record ids; a line whose evidence
    is empty names its source instead, and a line with neither stops the load. Its buffy says whether its part is
    one of the buffy state (buffy.…)."""
    with open(path, encoding="utf-8") as file:
        entries = with_keys(json.load(file), MANUAL_VALUE_KEYS, path)
    for entry in entries:
        ids = entry["evidence"]
        if not isinstance(ids, list) or not all(isinstance(id, str) for id in ids):
            raise ValueError(f"The evidence of the manual value of {entry['target']} {entry['part']} in {path} is "
                             f"not a list of screen record ids")
        if not ids and not entry.get("source"):
            raise ValueError(f"The manual value of {entry['target']} {entry['part']} in {path} has neither screen "
                             f"evidence nor a source")
        if entry["buffy"] is not entry["part"].startswith("buffy."):
            raise ValueError(f"The manual value of {entry['target']} {entry['part']} in {path} has buffy "
                             f"{json.dumps(entry['buffy'])}, but its part is of the "
                             f"{'buffy' if entry['part'].startswith('buffy.') else 'base'} state")
    return entries


def target_row(target, tables):
    """The cards row of an item id or the characters row of a brawler id, None when the data has no such row."""
    if target >= CARD_ID_BASE:
        table, index = tables.table("cards"), target - CARD_ID_BASE
    elif target >= BRAWLER_ID_BASE:
        table, index = tables.table("characters"), target - BRAWLER_ID_BASE
    else:
        raise ValueError(f"Target {target} is neither an item id nor a brawler id")
    return table.rows[index] if index < len(table.rows) else None


def meaning_place(entry, tables):
    """The target and part a meaning line fills: of the brawler for an attack or super card, else of the item."""
    card = target_row(entry["target"], tables) if entry["target"] >= CARD_ID_BASE else None
    if card is not None and card.get("MetaType") in SKILL_SENTENCE_PARTS:
        brawler = tables.table("characters").row(card.get("Target"))
        if brawler is not None:
            return brawler_id(brawler), f"{SKILL_SENTENCE_PARTS[card.get('MetaType')]}.{entry['placeholder']}"
    sentence_part = "buffy.description" if entry["buffy"] else "description"
    return entry["target"], f"{sentence_part}.{entry['placeholder']}"


def source_rows(target, row, tables):
    """The rows a manual value is bound to: those linked from the item card, or from the attack and super cards of
    the brawler."""
    if target >= CARD_ID_BASE:
        return linked_rows(row, tables)
    rows = {}
    for card in tables.table("cards").rows:
        if card.get("Target") == row.name and card.get("MetaType") in SOURCE_META_TYPES:
            for item in linked_rows(card, tables):
                rows.setdefault((item.table, item.name), item)
    return list(rows.values())


def shown(values):
    if values is None:
        return "없음"
    return ";".join(values) if values else "빈칸"


def cells(row, tables, column):
    """The cells of the column, or None when the table has no such column."""
    return row.values(column) if column in tables.table(row.table).columns else None


def row_changes(before, before_tables, after, after_tables):
    """The columns of one row whose cells differ; a column on one side only differs when its cells are not empty."""
    changes = []
    columns = dict.fromkeys([*before_tables.table(before.table).columns, *after_tables.table(after.table).columns])
    for column in columns:
        old, new = cells(before, before_tables, column), cells(after, after_tables, column)
        if (old or []) != (new or []):
            changes.append(f"{after.table}[{after.name}].{column} {shown(old)} → {shown(new)}")
    return changes


def source_changes(before_rows, before_tables, after_rows, after_tables):
    """Rows gone, rows added, and the changed columns of the rows of the same name in the same table."""
    before = {(row.table, row.name): row for row in before_rows}
    after = {(row.table, row.name): row for row in after_rows}
    changes = [f"{table}[{name}] 없어짐" for table, name in before if (table, name) not in after]
    for key, row in after.items():
        if key not in before:
            changes.append(f"{row.table}[{row.name}] 생김")
        else:
            changes.extend(row_changes(before[key], before_tables, row, after_tables))
    return changes


def column_changes(column, before_rows, before_tables, after_rows, after_tables):
    """The change of the cell the value reads, in the first row of its table among the source rows."""
    table, name = column.split(".", 1)
    before = next((row for row in before_rows if row.table == table), None)
    after = next((row for row in after_rows if row.table == table), None)
    if before is None or after is None:
        return None
    old, new = before.values(name), after.values(name)
    return [] if old == new else [f"{table}[{after.name}].{name} {shown(old)} → {shown(new)}"]


def resolve_manual(entry, tables, texts, entry_tables, entry_texts):
    """The manual value while its sentence and its source rows stay as they were in the data of the version it was
    written at (entry_tables); unbound, with the reason and the changes, otherwise. Passing the current data as
    entry_tables uses the value as it is."""
    target = entry["target"]
    row = target_row(target, tables)
    if row is None:
        return Resolved(None, "unknown", f"Target {target} is not in the data", [])
    if target >= CARD_ID_BASE:
        tid = row.get("TID") + DESCRIPTION_SUFFIX
        if template(texts, tid) != entry["template"]:
            return Resolved(None, "unknown", f"The English sentence of {tid} is not the one the value of "
                                             f"{entry['part']} was written for", [])
    if entry_tables is None:
        return Resolved(None, "unknown", f"There is no data of game version {entry['gameVersion']}, the version the "
                                         f"value of {entry['part']} was written at", [])
    entry_row = target_row(target, entry_tables)
    if entry_row is None:
        return Resolved(None, "unknown", f"Target {target} is not in the data of game version "
                                         f"{entry['gameVersion']}", [])
    before_rows, after_rows = source_rows(target, entry_row, entry_tables), source_rows(target, row, tables)
    if entry["column"] is not None:
        changes = column_changes(entry["column"], before_rows, entry_tables, after_rows, tables)
        if changes is None:
            return Resolved(None, "unknown", f"The source rows of {target} have no {entry['column'].split('.')[0]} "
                                             f"row in game version {entry['gameVersion']} or now", [])
    else:
        changes = source_changes(before_rows, entry_tables, after_rows, tables)
    if changes:
        return Resolved(None, "unknown", f"The source rows of {target} differ from game version "
                                         f"{entry['gameVersion']}", changes)
    return Resolved(entry["value"], "seen", None, [])
