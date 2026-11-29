"""Records of game screens, the evidence that rules and values point to by id, and the checks that a record a rule
or line cites is of the state, the target and the part it is cited for."""
import json

from binding import meaning_place

# The keys the code reads from a screen record.
SCREEN_KEYS = ("id", "target", "part", "value", "buffy", "gameVersion")
# The notes of a registered brawler or item that the game data lacks; such a target is left out of the documents.
LEFT_OUT = ("missingBrawler", "missingItem")
# Why the target of a cited record is in no document: left out (a note says so), else either cause.
LEFT_OUT_REASON = "등록됐지만 게임 데이터에 없어 문서에서 빠졌다"
EITHER_REASON = f"대상 id 를 잘못 적었거나, {LEFT_OUT_REASON}"
# The hyper charge percents are read in the base state only and have no buffy part, so a screen of the buffy state
# is written at these parts with buffy true.
PARTS_OF_EITHER_STATE = ("speedPercent", "damagePercent", "shieldPercent")


def shape_problem(record):
    """Why a screen record is not of the shape the code reads, or None."""
    if not isinstance(record, dict):
        return "is not an object"
    lacking = [key for key in SCREEN_KEYS if key not in record]
    if lacking:
        return f"lacks {', '.join(lacking)}"
    if not isinstance(record["target"], int) or isinstance(record["target"], bool):
        return f"has target {json.dumps(record['target'])}, not a whole number"
    if not isinstance(record["buffy"], bool):
        return f"has buffy {json.dumps(record['buffy'])}, not true or false"
    if not isinstance(record["part"], str) or record["part"] == "":
        return f"has part {json.dumps(record['part'])}, not a part"
    if record["part"] not in PARTS_OF_EITHER_STATE and record["buffy"] is not record["part"].startswith("buffy."):
        return f"has buffy {json.dumps(record['buffy'])}, but part {record['part']} is of the " \
               f"{'buffy' if record['part'].startswith('buffy.') else 'base'} state"
    return None


def load_screens(path):
    """The screen records of a file, id -> record; a record of another shape or an id written twice stops the
    load. The buffy of a record is the state of its part (buffy.…), but at the hyper charge percents."""
    with open(path, encoding="utf-8") as file:
        records = json.load(file)
    if not isinstance(records, list):
        raise ValueError(f"{path} is not a list of screen records")
    screens = {}
    for number, record in enumerate(records, start=1):
        problem = shape_problem(record)
        if problem is not None:
            name = f" {record['id']}" if isinstance(record, dict) and "id" in record else ""
            raise ValueError(f"Screen record {number}{name} of {path} {problem}")
        if record["id"] in screens:
            raise ValueError(f"Screen record {record['id']} is written twice in {path}")
        screens[record["id"]] = record
    return screens


def evidence_ids(node):
    """Every id under an "evidence" key, deep in the rules; the value is a list of ids or a dict of such lists."""
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "evidence":
                lists = value.values() if isinstance(value, dict) else [value]
                for ids in lists:
                    yield from ids
            else:
                yield from evidence_ids(value)
    elif isinstance(node, list):
        for item in node:
            yield from evidence_ids(item)


def check(rules, screens):
    """The evidence ids the rules point to that no screen record has, once each in the order they come."""
    return list(dict.fromkeys(id for id in evidence_ids(rules) if id not in screens))


def state_of(record):
    """The state of the screen the record was taken in; None when its buffy key is neither true nor false."""
    buffy = record.get("buffy")
    return ("buffy" if buffy else "base") if isinstance(buffy, bool) else None


def line_label(name, entry):
    place = entry["placeholder"] if name == "meanings.json" else entry["part"]
    return f"{entry['target']} {place} 의 줄"


def state_mismatches(figure_rules, meanings, manual_values, screens):
    """Why a cited record is of another state: an id under base must be a record of the base state (buffy false), one
    under buffy a record of the buffy state, and a meaning line or manual value cites records of the state of its
    line. An id no record has is left to check."""
    reasons = []
    for label, _, _, _, state, ids in figure_rules.citations():
        reasons += [f"figures.json: 규칙 {label} 의 {state} 근거 {id} 는 {state} 상태의 화면 기록이 아니다"
                    for id in ids if id in screens and state_of(screens[id]) != state]
    for name, lines in (("meanings.json", meanings), ("manual-values.json", manual_values)):
        for entry in lines:
            state = "buffy" if entry.get("buffy") is True else "base"
            reasons += [f"{name}: {line_label(name, entry)} 근거 {id} 는 {state} 상태의 화면 기록이 아니다"
                        for id in entry["evidence"] if id in screens and state_of(screens[id]) != state]
    return reasons


def place_mismatches(meanings, manual_values, screens, tables):
    """Why a record a meaning line or manual value cites is not of the target and part the line fills."""
    reasons = []
    for name, lines, place_of in (("meanings.json", meanings, lambda entry: meaning_place(entry, tables)),
                                  ("manual-values.json", manual_values,
                                   lambda entry: (entry["target"], entry["part"]))):
        for entry in lines:
            target, part = place_of(entry)
            reasons += [f"{name}: {line_label(name, entry)} 근거 {id} 는 그 줄의 자리({target} {part})의 화면 기록이 "
                        f"아니다" for id in entry["evidence"]
                        if id in screens and (screens[id].get("target"), screens[id].get("part")) != (target, part)]
    return reasons


def word_citations(words):
    """(label, (table, word, type) the rule is used as, evidence ids) of every word rule."""
    for word, root in words.roots.items():
        yield f"roots {word}", (None, word, "root"), root["evidence"]
    for group, rules, type_ in (("hops", words.hops, "hop"), ("aliases", words.aliases, "alias")):
        for (table, word), rule in rules.items():
            yield f"{group} {table}.{word}", (table, word, type_), rule["evidence"]
    for word, conversion in words.conversions.items():
        yield f"conversions {word}", (None, word, "conversion"), conversion["evidence"]


def unused_evidence(words, figure_rules, notes, targets, screens, full):
    """Why a record a word rule or figure rule cites is not of a place that used that rule. The place is read from the
    basis notes of this run: a word rule must be among the words its expression used, a figure rule must be the rule
    of the figure (with the class number and position of a class rule). A record whose target is in no document of
    this run (targets) is a reason on a full run, and is not compared on a narrowed one; the reason says the target
    was left out when a note says the game data lacks it, else that the id is wrong or the target was left out (the
    items of a brawler the game data lacks have no note of their own)."""
    bases = {(note.target, note.part): note.detail for note in notes if note.type == "basis"}
    left_out = {note.target for note in notes if note.type in LEFT_OUT}
    reasons = []

    def compare(name, label, ids, used):
        for id in ids:
            record = screens.get(id)
            if record is None:
                continue
            if record["target"] not in targets:
                if full:
                    why = LEFT_OUT_REASON if record["target"] in left_out else EITHER_REASON
                    reasons.append(f"{name}: 규칙 {label} 의 근거 {id} 는 그 화면의 대상({record['target']})이 만든 "
                                   f"문서에 없다. {why}")
                continue
            detail = bases.get((record["target"], record.get("part")))
            if detail is None or not used(detail):
                reasons.append(f"{name}: 규칙 {label} 의 근거 {id} 는 그 규칙을 쓴 자리의 화면 기록이 아니다 "
                               f"({record['target']} {record.get('part')})")
    for label, use, ids in word_citations(words):
        compare("words.json", label, ids, lambda detail, use=use: use in [
            (word["table"], word["word"], word["type"]) for word in detail.get("words", [])])
    for label, rule, class_, position, _, ids in figure_rules.citations():
        compare("figures.json", label, ids,
                lambda detail, rule=rule, class_=class_, position=position:
                (detail.get("rule"), detail.get("class"), detail.get("position")) == (rule, class_, position))
    return list(dict.fromkeys(reasons))
