"""Build the information document of one registered brawler (references/document.md) and check its shape.
Only a value whose basis is seen or computed goes into the document; every other value is null. The notes say for
the report where each value came from and what is missing or does not match."""
import re
from typing import Callable, NamedTuple

import figures
from binding import resolve_manual, resolve_meaning, target_row
from expression import Outcome, evaluate
from tables import CARD_ID_BASE, card_id
from texts import LANGUAGES, expressions, parse, placeholders

DOCUMENT_VERSION = 1
LEVEL = 11
DESCRIPTION_SUFFIX = "_DESC"
ATTACK_META_TYPE, SUPER_META_TYPE = "2", "3"
VALUE_BASES = ("seen", "computed")
TAG = re.compile(r"<[^<>]*>")
# The sentence parts a placeholder part starts with, the longer first; what follows is the placeholder.
SENTENCE_PARTS = ("buffy.description", "buffy.difference", "attack.description", "super.description", "description")
# Why a meaning line or manual value of a target of the brawler was not used.
MISSING_TARGET = "대상이 게임 데이터에 없다"
NOT_IN_SENTENCE = "문장에 그 빈칸이 없다"
NO_PLACE = "문서에 그 자리가 없다"
FILLED_BY_MEANING = "그 자리를 뜻 줄이 채웠다"
# Key of the document -> the MetaType of its cards, the buffy type that gives it a buffy, the type of its notes.
ITEM_KINDS = {"gadgets": ("5", "GADGET", "gadget"), "starPowers": ("4", "STAR_POWER", "starPower"),
              "hyperCharge": ("6", "HYPER_CHARGE", "hyperCharge")}


class Source(NamedTuple):
    tables: object
    texts: object
    words: object
    figure_rules: object
    meanings: list
    manual_values: list
    screens: dict
    game_version: str
    entry_data: Callable


class Note(NamedTuple):
    type: str
    target: int
    part: str
    detail: dict


class Place(NamedTuple):
    """Where a sentence stands: the target and part its notes name, the type of its basis notes, the card and buddy
    row its expressions start from, and whether the meaning lines of the base (False) or the buffy (True) sentence
    fill its value placeholders (None: no meaning line does)."""
    target: int
    part: str
    type: str
    card: object
    buddy: object
    meaning: bool | None


def shown(value):
    """The value of an Outcome, Resolved or figures.Value when its basis lets it into the document, else None."""
    return value.value if value.basis in VALUE_BASES else None


def occurrences(raw):
    """Each placeholder of a sentence where it stands, with the text written since the placeholder before it."""
    found, text = [], ""
    for segment in parse(raw):
        if "placeholder" in segment:
            found.append((segment["placeholder"], text))
            text = ""
        else:
            text += segment["text"]
    return found


def written_placeholders(raws):
    """Each placeholder that any language of the sentence writes, once."""
    return list(dict.fromkeys(name for raw in raws.values() for name in placeholders(raw)))


class Builder:
    def __init__(self, registered, source):
        self.registered = registered
        self.source = source
        self.notes = []
        self.places = {}
        self.brawler = None
        self.skill_cards = {}
        self.missing_items = set()
        self.used_meanings = set()
        self.used_manual_values = set()

    def note(self, type_, target, part, **detail):
        self.notes.append(Note(type_, target, part, detail))

    def place(self, target, part, value):
        """Keep the value at its place, for the screen records to be compared with."""
        self.places[(target, part)] = value
        return value

    # The brawler

    def document(self):
        source, brawler_id = self.source, self.registered.brawler_id
        brawler = self.brawler = target_row(brawler_id, source.tables)
        if brawler is None:
            self.note("missingBrawler", brawler_id, "", reason=f"No characters row for brawler {brawler_id}")
            self.unused_lines()
            return None
        rules = source.figure_rules
        cards = [card for card in source.tables.table("cards").rows if card.get("Target") == brawler.name]
        hyper_charge_id = self.registered.hyper_charge_id
        document = {
            "brawlStarsId": brawler_id, "documentVersion": DOCUMENT_VERSION, "gameVersion": source.game_version,
            "level": LEVEL,
            "description": self.sentence(brawler.get("TID") + DESCRIPTION_SUFFIX,
                                         Place(brawler_id, "description", "brawler", None, None, None)),
            "health": self.figure(brawler_id, "health", "brawler", figures.health(brawler, rules)),
            "movementSpeed": self.figure(brawler_id, "movementSpeed", "brawler",
                                         figures.movement_speed(brawler, source.tables, source.texts, rules)),
            "attack": self.skill(cards, "attack", ATTACK_META_TYPE),
            "super": self.skill(cards, "super", SUPER_META_TYPE),
            "gadgets": self.items(brawler, "gadgets", self.registered.gadget_ids),
            "starPowers": self.items(brawler, "starPowers", self.registered.star_power_ids),
            "hyperCharge": self.item(brawler, "hyperCharge", hyper_charge_id) if hyper_charge_id is not None
            else None,
        }
        self.unused_lines()
        self.compare_screens()
        return document

    # The attack and the super

    def skill(self, cards, kind, meta_type):
        brawler_id = self.registered.brawler_id
        card = self.skill_cards[kind] = next((card for card in cards if card.get("MetaType") == meta_type), None)
        if card is None:
            self.note("missingSkill", brawler_id, kind, metaType=meta_type)
            return None
        return {"name": figures.name(card.get("TID"), self.source.texts),
                "description": self.sentence(card.get("TID") + DESCRIPTION_SUFFIX,
                                             Place(brawler_id, f"{kind}.description", kind, card, None, False)),
                "figures": self.skill_figures(card, kind)}

    def skill_figures(self, card, kind):
        """The figure lines of the card; a line that only a manual value names comes after the lines of the card,
        before the recharge and casting range lines."""
        source, brawler_id = self.source, self.registered.brawler_id
        lines = figures.skill_figures(card, source.tables, source.texts, source.figure_rules)
        tids = [tid for tid in (card.get(column) for column in figures.POWER_NUMBER_COLUMNS) if tid != ""]
        count = len(tids)
        if card.get("MetaType") == figures.ATTACK_META_TYPE:
            tids += [figures.RECHARGE_TID, figures.CASTING_RANGE_TID]
        prefix = f"{kind}.figures."
        added = list(dict.fromkeys(entry["part"].removeprefix(prefix) for entry in source.manual_values
                                   if entry["target"] == brawler_id and entry["part"].startswith(prefix)
                                   and entry["part"].removeprefix(prefix) not in tids))
        tids[count:count] = added
        lines[count:count] = [(figures.name(tid, source.texts), figures.NO_RULE) for tid in added]
        return [{"name": name, "value": self.figure(brawler_id, prefix + tid, kind, value)}
                for tid, (name, value) in zip(tids, lines, strict=True)]

    # Gadgets, star powers and the hyper charge

    def items(self, brawler, key, item_ids):
        return [item for item_id in item_ids if (item := self.item(brawler, key, item_id)) is not None]

    def item(self, brawler, key, item_id):
        meta_type, buffy_type, type_ = ITEM_KINDS[key]
        source, rules = self.source, self.source.figure_rules
        card = target_row(item_id, source.tables) if item_id >= CARD_ID_BASE else None
        if card is None or card.get("Target") != brawler.name or card.get("MetaType") != meta_type:
            reason = (f"No cards row for item {item_id}" if card is None else
                      f"Card {card.name} is a card of {card.get('Target')} with MetaType {card.get('MetaType')}, "
                      f"not of {brawler.name} with MetaType {meta_type}")
            self.note("missingItem", item_id, key, brawlerId=self.registered.brawler_id, reason=reason)
            self.missing_items.add(item_id)
            return None
        self.compare_name(item_id, card)
        item = {"brawlStarsId": item_id,
                "description": self.sentence(card.get("TID") + DESCRIPTION_SUFFIX,
                                             Place(item_id, "description", type_, card, None, False))}
        if key == "gadgets":
            item["cooldown"] = self.figure(item_id, "cooldown", type_,
                                           figures.cooldown(card, None, source.tables, rules))
        elif key == "hyperCharge":
            for part, value in figures.hyper_charge(brawler, None, rules).items():
                item[part] = self.figure(item_id, part, type_, value)
        buddy = self.buddy(card, item_id, buffy_type)
        if buddy is not None:
            item["buffy"] = self.buffy(key, brawler, card, buddy, item_id)
        return item

    def compare_name(self, item_id, card):
        registered = self.registered.item_names.get(item_id, {}).get("en")
        game = self.source.texts.get("en", card.get("TID"))
        if registered and game and registered.lower() != game.lower():
            self.note("renamedItem", item_id, "name", registered=registered, game=game)

    # The buffy of an item

    def buddy(self, card, item_id, buffy_type):
        """The buddy row of the item when its buffy type is registered."""
        if buffy_type not in self.registered.buffy_types:
            return None
        buddy = self.buddy_row(card)
        if buddy is None:
            self.note("missingBuffy", item_id, "buffy", buffyType=buffy_type,
                      buddy=card.get("Buddies").split(";")[0] or None)
        return buddy

    def buddy_row(self, card):
        """The buddies row the first name of the Buddies cell of the card names, None without one."""
        name = card.get("Buddies").split(";")[0]
        return self.source.tables.table("buddies").row(name) if name != "" else None

    def buffy(self, key, brawler, card, buddy, item_id):
        source, rules = self.source, self.source.figure_rules
        buffy = {"description": self.sentence(buddy.get("DescriptionTID"),
                                              Place(item_id, "buffy.description", "buffy", card, buddy, True)),
                 "difference": self.sentence(buddy.get("DifferenceTID"),
                                             Place(item_id, "buffy.difference", "buffy", card, buddy, None))}
        if key == "gadgets":
            buffy["cooldown"] = self.figure(item_id, "buffy.cooldown", "buffy",
                                            figures.cooldown(card, buddy, source.tables, rules))
        elif key == "hyperCharge":
            buffy["duration"] = self.figure(item_id, "buffy.duration", "buffy",
                                            figures.hyper_charge(brawler, buddy, rules)["duration"])
        self.value_pairs(item_id, card, buddy)
        return buffy

    def value_pairs(self, item_id, card, buddy):
        """A value placeholder of the base sentence whose place in the buffy sentence holds an expression, after
        the same English text. The pair is noted for a screen to settle; the value placeholder stays as it is."""
        source = self.source
        base = source.texts.get("en", card.get("TID") + DESCRIPTION_SUFFIX)
        full = source.texts.get("en", buddy.get("DescriptionTID"))
        if base is None or full is None:
            return
        base_expressions, full_expressions = expressions(base), expressions(full)
        for (placeholder, before), (expression, full_before) in zip(occurrences(base), occurrences(full)):
            if placeholder not in base_expressions and expression in full_expressions and before == full_before:
                outcome = evaluate(expression, card, buddy, source.tables, source.words)
                self.note("valuePair", item_id, f"description.{placeholder}", placeholder=placeholder,
                          expression=expression, computed=outcome.value)

    # One sentence

    def sentence(self, tid, at):
        """The segments of the sentence in each language that has it, and one value for each placeholder that any
        language writes."""
        raws = {}
        for language in LANGUAGES:
            raw = self.source.texts.get(language, tid)
            if raw is None:
                self.note("missingSentence", at.target, at.part, tid=tid, language=language)
            else:
                raws[language] = raw
        segments = {language: parse(raw) for language, raw in raws.items()}
        for language, items in segments.items():
            for segment in items:
                if "text" in segment and TAG.search(segment["text"]):
                    self.note("unknownTag", at.target, at.part, language=language, text=segment["text"])
        written = {language: placeholders(raw) for language, raw in raws.items()}
        if len({frozenset(names) for names in written.values()}) > 1:
            self.note("placeholderMismatch", at.target, at.part, **written)
        written_as_expressions = set().union(*map(expressions, raws.values()))
        names = written_placeholders(raws)
        values = {name: self.expression_value(name, at) if name in written_as_expressions
                  else self.named_value(name, at) for name in names}
        return {"segments": segments, "values": values}

    def expression_value(self, expression, at):
        source, part = self.source, f"{at.part}.{expression}"
        if at.card is None:
            outcome = Outcome(None, "unknown", [], "A brawler sentence has no card for an expression to start from")
        else:
            outcome = evaluate(expression, at.card, at.buddy, source.tables, source.words)
        value = shown(outcome)
        self.note("basis", at.target, part, of="placeholder", type=at.type, basis=outcome.basis, rule=None)
        if value is None:
            self.note("unknownPlaceholder", at.target, part, expression=expression, computed=outcome.value,
                      words=[{"table": use.table, "word": use.word, "type": use.type, "evidence": bool(use.evidence)}
                             for use in outcome.words], reason=outcome.reason)
        else:
            for use in outcome.words:
                if use.type == "column":
                    self.note("columnWord", at.target, part, table=use.table, word=use.word)
        return self.place(at.target, part, value)

    def named_value(self, placeholder, at):
        """A value placeholder (VALUE1) or another name tag (time): its meaning line, else its manual value."""
        part = f"{at.part}.{placeholder}"
        resolved = self.meaning(placeholder, at, part)
        if resolved is None or shown(resolved) is None:
            resolved = self.manual(at.target, part) or resolved
        value = shown(resolved) if resolved is not None else None
        self.note("basis", at.target, part, of="placeholder", type=at.type,
                  basis=resolved.basis if resolved is not None else "unknown", rule=None)
        if value is None:
            self.note("unknownPlaceholder", at.target, part, expression=None,
                      computed=resolved.value if resolved is not None else None, words=[],
                      reason=resolved.unbound if resolved is not None else None)
        return self.place(at.target, part, value)

    def meaning(self, placeholder, at, part):
        """The placeholder by the meaning line of the card the sentence belongs to, None without one."""
        if at.meaning is None:
            return None
        source, target = self.source, card_id(at.card)
        for index, entry in enumerate(source.meanings):
            if entry["target"] == target and entry["buffy"] == at.meaning and entry["placeholder"] == placeholder:
                self.used_meanings.add(index)
                resolved = resolve_meaning(entry, at.card, at.buddy, source.tables, source.texts, source.words)
                status = {"seen": "seen", "computed": "changed"}.get(resolved.basis,
                                                                     "unbound" if resolved.unbound else "unknown")
                self.note("meaning", at.target, part, entry=index, status=status, before=entry["value"],
                          after=resolved.value, unbound=resolved.unbound)
                return resolved
        return None

    # Figures and manual values

    def figure(self, target, part, type_, value):
        """A figure: its manual value while that stays bound, else the value of its rule."""
        manual = self.manual(target, part, value)
        if manual is not None:
            value = figures.Value(manual.value, manual.basis, None)
        self.note("basis", target, part, of="figure", type=type_, basis=value.basis, rule=value.rule)
        return self.place(target, part, shown(value))

    def manual(self, target, part, rule_value=None):
        """The first manual value of the place that stays bound, None without one. A line written at another game
        version is compared with the data of that version, and is unbound when there is none."""
        for index, entry in enumerate(self.source.manual_values):
            if entry["target"] != target or entry["part"] != part:
                continue
            self.used_manual_values.add(index)
            resolved = self.resolve_manual(entry)
            used = shown(resolved) is not None
            redundant = rule_value is not None and rule_value.basis == "computed" \
                and rule_value.value == entry["value"]
            self.note("manualValue", target, part, entry=index, status="used" if used else "unbound",
                      value=entry["value"], unbound=resolved.unbound, changes=resolved.changes, redundant=redundant)
            if used:
                return resolved
        return None

    def resolve_manual(self, entry):
        source = self.source
        if entry["gameVersion"] == source.game_version:
            data = (source.tables, source.texts)
        else:
            data = source.entry_data(entry["gameVersion"])
        entry_tables, entry_texts = data if data is not None else (None, None)
        return resolve_manual(entry, source.tables, source.texts, entry_tables, entry_texts)

    # Meaning lines and manual values the document did not use

    def unused_lines(self):
        """A note, unbound, for each meaning line and manual value of a target of this brawler (the brawler, its
        registered items, its attack and super cards) that filling the document did not look at."""
        registered, source = self.registered, self.source
        items = {*registered.gadget_ids, *registered.star_power_ids,
                 *([registered.hyper_charge_id] if registered.hyper_charge_id is not None else [])}
        skills = {card_id(card): kind for kind, card in self.skill_cards.items() if card is not None}
        for index, entry in enumerate(source.meanings):
            target = entry["target"]
            if index in self.used_meanings or (target not in items and target not in skills):
                continue
            if target in skills:
                at, sentence_part = registered.brawler_id, f"{skills[target]}.description"
            else:
                at, sentence_part = target, "buffy.description" if entry["buffy"] else "description"
            detail = {"entry": index, "status": "unbound", "before": entry["value"], "after": None, "unbound": None}
            if self.brawler is None or target in self.missing_items:
                detail["unbound"] = MISSING_TARGET
            else:
                raws, card, buddy = self.sentence_of(at, sentence_part)
                resolved = resolve_meaning(entry, card, buddy, source.tables, source.texts, source.words)
                detail["unbound"] = resolved.unbound or (
                    NOT_IN_SENTENCE if entry["placeholder"] not in written_placeholders(raws) else NO_PLACE)
                detail.update(self.moved_to_expressions(raws, card, buddy, entry["placeholder"]))
            self.note("meaning", at, f"{sentence_part}.{entry['placeholder']}", **detail)
        for index, entry in enumerate(source.manual_values):
            target, part = entry["target"], entry["part"]
            if index in self.used_manual_values or (target != registered.brawler_id and target not in items):
                continue
            detail = {"entry": index, "status": "unbound", "value": entry["value"], "unbound": None, "changes": [],
                      "redundant": False}
            if self.brawler is None or target in self.missing_items:
                detail["unbound"] = MISSING_TARGET
            else:
                resolved = self.resolve_manual(entry)
                detail["changes"] = resolved.changes
                detail["unbound"] = resolved.unbound or (FILLED_BY_MEANING if (target, part) in self.places
                                                         else NO_PLACE)
                sentence_part = next((prefix for prefix in SENTENCE_PARTS if part.startswith(f"{prefix}.")), None)
                if sentence_part is not None:
                    raws, card, buddy = self.sentence_of(target, sentence_part)
                    detail.update(self.moved_to_expressions(raws, card, buddy,
                                                            part.removeprefix(f"{sentence_part}.")))
            self.note("manualValue", target, part, **detail)

    def sentence_of(self, target, sentence_part):
        """The raw sentence in each language at a sentence part of the brawler or an item, with the card and buddy
        row its expressions start from."""
        texts = self.source.texts
        buddy = None
        if target == self.registered.brawler_id and sentence_part == "description":
            card, tid = None, self.brawler.get("TID") + DESCRIPTION_SUFFIX
        else:
            card = self.skill_cards.get(sentence_part.split(".")[0]) if target == self.registered.brawler_id \
                else target_row(target, self.source.tables)
            if card is None:
                return {}, None, None
            tid = card.get("TID") + DESCRIPTION_SUFFIX
            if sentence_part.startswith("buffy."):
                buddy = self.buddy_row(card)
                if buddy is None:
                    return {}, card, None
                tid = buddy.get("DescriptionTID" if sentence_part == "buffy.description" else "DifferenceTID")
        return {language: raw for language in LANGUAGES if (raw := texts.get(language, tid)) is not None}, card, buddy

    def moved_to_expressions(self, raws, card, buddy, placeholder):
        """{"expressions": [...]} when the placeholder is gone from the sentence and the sentence has expressions
        now, each with its value, for the report to set beside the value written down; else {}."""
        found, written = set().union(*map(expressions, raws.values())), written_placeholders(raws)
        names = [name for name in written if name in found]
        if card is None or not names or placeholder in written:
            return {}
        outcomes = [(name, evaluate(name, card, buddy, self.source.tables, self.source.words)) for name in names]
        return {"expressions": [{"expression": name, "computed": outcome.value, "basis": outcome.basis}
                                for name, outcome in outcomes]}

    # Screen records

    def compare_screens(self):
        """Each screen record of a target of this document against the value at its place; a word record is
        compared with the Korean word."""
        targets = {target for target, _ in self.places}
        for record in self.source.screens.values():
            if record["target"] not in targets:
                continue
            value = self.places.get((record["target"], record["part"]))
            compared = value.get("ko") if isinstance(value, dict) else value
            if compared == record["value"]:
                continue
            if value is None:
                type_ = "screenUnfilled"
            elif record["gameVersion"] == self.source.game_version:
                type_ = "screenMismatch"
            else:
                type_ = "screenStale"
            self.note(type_, record["target"], record["part"], screen=record["id"], seen=record["value"],
                      document=value)


def build(registered, source):
    """The document of the registered brawler, None when the game data has no row for it, and the notes."""
    builder = Builder(registered, source)
    return builder.document(), builder.notes


# The shape of a document. A leaf is the name of its check; a dict is an object of those keys, a list holds items of
# its one shape, and Nullable may also be null. A key whose shape is "id" or "version" must be there.

class Nullable(NamedTuple):
    shape: object


SKILL = Nullable({"name": "words", "description": "sentence", "figures": "figures"})
GADGET = {"brawlStarsId": "id", "description": "sentence", "cooldown": "number",
          "buffy": {"description": "sentence", "difference": "sentence", "cooldown": "number"}}
STAR_POWER = {"brawlStarsId": "id", "description": "sentence",
              "buffy": {"description": "sentence", "difference": "sentence"}}
HYPER_CHARGE = Nullable({"brawlStarsId": "id", "description": "sentence", "duration": "number",
                         "speedPercent": "number", "damagePercent": "number", "shieldPercent": "number",
                         "buffy": {"description": "sentence", "difference": "sentence", "duration": "number"}})
DOCUMENT = {"brawlStarsId": "id", "documentVersion": "id", "gameVersion": "version", "level": "id",
            "description": "sentence", "health": "number", "movementSpeed": "words", "attack": SKILL,
            "super": SKILL, "gadgets": [GADGET], "starPowers": [STAR_POWER], "hyperCharge": HYPER_CHARGE}
REQUIRED = ("id", "version")


def validate(document):
    """What in the document differs from the document shape; an empty list for a document of that shape."""
    problems = []
    check(document, DOCUMENT, "document", problems)
    return problems


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def is_words(value):
    return isinstance(value, dict) and all(language in LANGUAGES and isinstance(word, str)
                                           for language, word in value.items())


def check(value, shape, path, problems):
    if isinstance(shape, Nullable):
        if value is not None:
            check(value, shape.shape, path, problems)
    elif isinstance(shape, list):
        if not isinstance(value, list):
            problems.append(f"{path} is not a list")
            return
        for index, item in enumerate(value):
            check(item, shape[0], f"{path}[{index}]", problems)
    elif isinstance(shape, dict):
        if not isinstance(value, dict):
            problems.append(f"{path} is not an object")
            return
        problems.extend(f"{path} has key {key}, which the document shape does not have"
                        for key in value if key not in shape)
        for key, inner in shape.items():
            if key in value:
                check(value[key], inner, f"{path}.{key}", problems)
            elif isinstance(inner, str) and inner in REQUIRED:
                problems.append(f"{path} lacks {key}")
    else:
        CHECKS[shape](value, path, problems)


def check_id(value, path, problems):
    if not isinstance(value, int) or isinstance(value, bool):
        problems.append(f"{path} is not an integer")


def check_version(value, path, problems):
    if not isinstance(value, str) or value == "":
        problems.append(f"{path} is not a non-empty string")


def check_number(value, path, problems):
    if value is not None and not is_number(value):
        problems.append(f"{path} is neither a number nor null")


def check_words(value, path, problems):
    if value is not None and not is_words(value):
        problems.append(f"{path} is not a word in each language")


def check_figures(value, path, problems):
    if not isinstance(value, list):
        problems.append(f"{path} is not a list")
        return
    for index, line in enumerate(value):
        where = f"{path}[{index}]"
        if not isinstance(line, dict) or set(line) != {"name", "value"}:
            problems.append(f"{where} is not a figure of a name and a value")
            continue
        check_words(line["name"], f"{where}.name", problems)
        if line["value"] is not None and not is_number(line["value"]) and not is_words(line["value"]):
            problems.append(f"{where}.value is neither a number, a word in each language nor null")


def check_sentence(value, path, problems):
    if not isinstance(value, dict) or set(value) != {"segments", "values"}:
        problems.append(f"{path} is not a sentence of segments and values")
        return
    values = value["values"]
    if not isinstance(values, dict):
        problems.append(f"{path}.values is not an object")
        values = {}
    for placeholder, item in values.items():
        if item is not None and not is_number(item):
            problems.append(f"{path}.values.{placeholder} is neither a number nor null")
    if not isinstance(value["segments"], dict):
        problems.append(f"{path}.segments is not an object of languages")
        return
    for language, segments in value["segments"].items():
        where = f"{path}.segments.{language}"
        if language not in LANGUAGES:
            problems.append(f"{where} is not one of the languages {', '.join(LANGUAGES)}")
        elif not isinstance(segments, list):
            problems.append(f"{where} is not a list of segments")
        else:
            for index, segment in enumerate(segments):
                check_segment(segment, f"{where}[{index}]", values, problems)


def check_segment(segment, path, values, problems):
    if not isinstance(segment, dict) or not set(segment) <= {"text", "placeholder", "emphasis"} \
            or len({"text", "placeholder"} & set(segment)) != 1:
        problems.append(f"{path} is not a segment of either a text or a placeholder")
        return
    if segment.get("emphasis", True) is not True:
        problems.append(f"{path} has an emphasis that is not true")
    if "text" in segment and not isinstance(segment["text"], str):
        problems.append(f"{path} has a text that is not a string")
    if "placeholder" in segment:
        placeholder = segment["placeholder"]
        if not isinstance(placeholder, str):
            problems.append(f"{path} has a placeholder that is not a string")
        elif placeholder not in values:
            problems.append(f"{path} has placeholder {placeholder}, which the values lack")


CHECKS = {"id": check_id, "version": check_version, "number": check_number, "words": check_words,
          "figures": check_figures, "sentence": check_sentence}
