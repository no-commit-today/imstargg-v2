"""Work out an expression placeholder (<!card.accessory.skill.damage.scaleToLevel>) word by word, with the word
rules of references/words.json. A value counts as computed only when every word but a column read has evidence."""
import json
import re
from dataclasses import dataclass, field
from typing import NamedTuple

ROW_ROOTS = ("card", "buddy", "named")
OPERATIONS = ("level", "divide", "multiply", "absolute", "negate")
LEVEL_FACTOR = 2
NUMBER = re.compile(r"-?\d+(\.\d+)?")
WORD = re.compile(r"(?P<word>[^\[\]]+)(\[(?P<inside>[^\[\]]*)\])?")
# The keys the code reads from a line of each group; "to" of a named root and "by" of a divide or multiply (a number
# other than 0) are checked with the row and the operation.
RULE_KEYS = {"roots": ("word", "row", "evidence"), "hops": ("table", "word", "column", "to", "evidence"),
             "aliases": ("table", "word", "column", "evidence"), "conversions": ("word", "operation", "evidence")}


class WordUse(NamedTuple):
    table: str | None
    word: str
    type: str
    evidence: list[str]


@dataclass
class Outcome:
    value: float | int | None
    basis: str
    words: list[WordUse] = field(default_factory=list)
    reason: str | None = None


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def evidence_of(group, rule):
    """The evidence of a word rule: a list of screen record ids; any other shape stops the load, since an empty dict or
    string would pass for evidence."""
    ids = rule["evidence"]
    if not isinstance(ids, list) or not all(isinstance(id, str) for id in ids):
        name = f"{rule['table']}.{rule['word']}" if "table" in rule else rule["word"]
        raise ValueError(f"The evidence of {group} rule {name} is not a list of screen record ids")
    return ids


class Words:
    """The word rules: roots by word, hops and aliases by (table, word), conversions by word, all in lower case."""

    def __init__(self, rules):
        if not isinstance(rules, dict):
            raise ValueError("The word rules are not an object of roots, hops, aliases and conversions")
        for group, keys in RULE_KEYS.items():
            seen = set()
            if not isinstance(rules.get(group, []), list):
                raise ValueError(f"The {group} rules are not a list")
            for number, rule in enumerate(rules.get(group, []), start=1):
                if not isinstance(rule, dict):
                    raise ValueError(f"The {group} line {number} is not an object")
                lacking = [key for key in keys if key not in rule]
                if lacking:
                    raise ValueError(f"The {group} line {number} lacks {', '.join(lacking)}")
                evidence_of(group, rule)
                key = (rule["table"], rule["word"].lower()) if group in ("hops", "aliases") else rule["word"].lower()
                if key in seen:
                    name = ".".join(key) if isinstance(key, tuple) else key
                    raise ValueError(f"The {group} rule {name} is written twice; the later line would hide the "
                                     f"evidence of the first")
                seen.add(key)
        self.roots = {}
        for root in rules.get("roots", []):
            if root["row"] not in ROW_ROOTS:
                raise ValueError(f"Root {root['word']} starts from {root['row']}, not one of {', '.join(ROW_ROOTS)}")
            if root["row"] == "named" and "to" not in root:
                raise ValueError(f"Named root {root['word']} lacks the table it names a row of")
            self.roots[root["word"].lower()] = root
        self.hops = {(hop["table"], hop["word"].lower()): hop for hop in rules.get("hops", [])}
        self.aliases = {(alias["table"], alias["word"].lower()): alias for alias in rules.get("aliases", [])}
        self.conversions = {}
        for conversion in rules.get("conversions", []):
            if conversion["operation"] not in OPERATIONS:
                raise ValueError(f"Conversion {conversion['word']} has an unknown operation {conversion['operation']}")
            if conversion["operation"] in ("divide", "multiply"):
                if "by" not in conversion:
                    raise ValueError(f"Conversion {conversion['word']} lacks the number it "
                                     f"{conversion['operation']}s by")
                if not is_number(conversion["by"]) or conversion["by"] == 0:
                    raise ValueError(f"Conversion {conversion['word']} has by {json.dumps(conversion['by'])}, not a "
                                     f"number other than 0")
            self.conversions[conversion["word"].lower()] = conversion


def load_words(path):
    with open(path, encoding="utf-8") as file:
        return Words(json.load(file))


class Unsolved(Exception):
    """The expression has no value; the message says why."""


def number(cell):
    if not NUMBER.fullmatch(cell):
        return None
    return int(cell) if "." not in cell else whole(float(cell))


def whole(value):
    return int(value) if isinstance(value, float) and value.is_integer() else value


def convert(value, conversion):
    operation = conversion["operation"]
    if operation == "level":
        return whole(value * LEVEL_FACTOR)
    if operation == "divide":
        return whole(value / conversion["by"])
    if operation == "multiply":
        return whole(value * conversion["by"])
    if operation == "absolute":
        return abs(value)
    return -value


def position(word, inside):
    if inside is None:
        return 0
    if not inside.isdigit():
        raise Unsolved(f"The index of {word} is {inside}, not a number")
    return int(inside)


def named_row(table, name):
    """The row of that name, or the one row whose name differs only in case; placeholders are in lower case."""
    row = table.row(name)
    if row is not None:
        return row
    matches = [row for row in table.rows if row.name.lower() == name.lower()]
    if len(matches) > 1:
        raise Unsolved(f"Rows {', '.join(row.name for row in matches)} of {table.name} all match {name}")
    return matches[0] if matches else None


def split(expression):
    words = []
    for text in expression.split("."):
        match = WORD.fullmatch(text)
        if match is None:
            raise Unsolved(f"Word {text} is not a word with an optional [index]")
        words.append((match["word"].lower(), match["inside"]))
    return words


def start(word, inside, card, buddy, tables, words, uses):
    root = words.roots.get(word)
    if root is None:
        raise Unsolved(f"No root rule for word {word}")
    uses.append(WordUse(None, word, "root", root["evidence"]))
    if root["row"] == "named":
        if inside is None:
            raise Unsolved(f"Root {word} names no row")
        row = named_row(tables.table(root["to"]), inside)
        if row is None:
            raise Unsolved(f"No row {inside} in {root['to']} for root {word}")
        return row
    if inside is not None:
        raise Unsolved(f"Root {word} takes no index")
    if root["row"] == "buddy":
        if buddy is None:
            raise Unsolved(f"Root {word} starts from the buddy row, and there is none")
        return buddy
    return card


def read_number(row, column, index, word):
    cell = row.get(column, index)
    if cell == "":
        raise Unsolved(f"Cell {column}[{index}] of {row.table} row {row.name} for word {word} is empty")
    value = number(cell)
    if value is None:
        raise Unsolved(f"Cell {column}[{index}] of {row.table} row {row.name} for word {word} is {cell}, "
                       f"not a number")
    return value


def step(row, word, index, tables, words, uses):
    """One word at a row: the row it hops to, or the number it reads."""
    hop = words.hops.get((row.table, word))
    if hop is not None:
        uses.append(WordUse(row.table, word, "hop", hop["evidence"]))
        name = row.get(hop["column"], index)
        if name == "":
            raise Unsolved(f"Cell {hop['column']}[{index}] of {row.table} row {row.name} for word {word} is empty")
        target = tables.table(hop["to"]).row(name)
        if target is None:
            raise Unsolved(f"No row {name} in {hop['to']} for word {word}")
        return target, None
    alias = words.aliases.get((row.table, word))
    if alias is not None:
        uses.append(WordUse(row.table, word, "alias", alias["evidence"]))
        return None, read_number(row, alias["column"], index, word)
    column = next((column for column in tables.table(row.table).columns if column.lower() == word), None)
    if column is None:
        raise Unsolved(f"No rule for word {word} at {row.table}")
    value = read_number(row, column, index, word)
    uses.append(WordUse(row.table, word, "column", []))
    return None, value


def evaluate(expression, card, buddy, tables, words):
    """The value of the expression for that card (and its buddy row, if any), and whether it is computed."""
    uses = []
    try:
        (first, inside), *rest = split(expression)
        row = start(first, inside, card, buddy, tables, words, uses)
        value = None
        for word, inside in rest:
            if value is None:
                row, value = step(row, word, position(word, inside), tables, words, uses)
                continue
            conversion = words.conversions.get(word)
            if conversion is None:
                raise Unsolved(f"No conversion rule for word {word}")
            if inside is not None:
                raise Unsolved(f"Conversion {word} takes no index")
            uses.append(WordUse(None, word, "conversion", conversion["evidence"]))
            value = convert(value, conversion)
        if value is None:
            raise Unsolved(f"The expression ends at {row.table} row {row.name}, not at a number")
    except Unsolved as unsolved:
        return Outcome(None, "unknown", uses, str(unsolved))
    lacking = [use.word for use in uses if use.type != "column" and not use.evidence]
    if lacking:
        return Outcome(value, "unknown", uses, f"No evidence for word {', '.join(lacking)}")
    return Outcome(value, "computed", uses)
