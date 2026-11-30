"""The report of one collect run: what a person has to judge, made from the notes of the documents (document.Note).
report.json keeps every key; report.md puts first what needs a look first and leaves out what is empty."""
import json
import re
from collections import Counter, defaultdict

import validation
from tables import brawler_id

TYPES = ("brawler", "attack", "super", "gadget", "starPower", "hyperCharge", "buffy")
OF = ("placeholder", "figure")
BASES = ("seen", "computed", "unknown")
SCREENS_TO_TAKE = 10
EXAMPLES = 3
UNBINDING_MANY = 5
# report.md shows this many rows of a table, and this many reasons that hold back an expression placeholder.
SHOWN_ROWS = 50
SHOWN_REASONS = 20
MISSING = {"missingBrawler": "brawlers", "missingItem": "items", "missingSkill": "skills", "missingBuffy": "buffies",
           "missingSentence": "sentences"}
# A change of a manual value's source rows: "table[row].column old → new"; a row gone or added has no column.
COLUMN_CHANGE = re.compile(r"(?P<table>[^\[]+)\[(?P<row>.*?)\]\.(?P<column>\S+) ")


def of_type(notes, type_):
    return [note for note in notes if note.type == type_]


def at(note, *keys):
    """The target and part of the note with the named keys of its detail."""
    return {"target": note.target, "part": note.part, **{key: note.detail[key] for key in keys}}


def lacking(note):
    """The words of an expression placeholder without evidence; a column word needs none."""
    return list(dict.fromkeys((word["table"], word["word"], word["type"]) for word in note.detail["words"]
                              if word["type"] != "column" and not word["evidence"]))


def word_order(word):
    table, word_, type_ = word
    return table or "", word_, type_


def word_dict(word):
    table, word_, type_ = word
    return {"table": table, "word": word_, "type": type_}


def settled(note):
    """An expression placeholder that a screen can settle: it has a computed value held back for lack of evidence."""
    return note.detail["expression"] is not None and note.detail["computed"] is not None


# Keys of the report

def counts(notes):
    result = {type_: {of: dict.fromkeys(BASES, 0) for of in OF} for type_ in TYPES}
    for note in of_type(notes, "basis"):
        by_basis = result.setdefault(note.detail["type"], {of: dict.fromkeys(BASES, 0) for of in OF})
        by_basis = by_basis.setdefault(note.detail["of"], dict.fromkeys(BASES, 0))
        by_basis[note.detail["basis"]] = by_basis.get(note.detail["basis"], 0) + 1
    return result


def example(note):
    return {"target": note.target, "part": note.part, "expression": note.detail["expression"],
            "computed": note.detail["computed"]}


def words_without_evidence(unknown):
    found = defaultdict(lambda: {"placeholderCount": 0, "onlyWordCount": 0, "examples": []})
    for note in unknown:
        words = lacking(note)
        for word in words:
            entry = found[word]
            entry["placeholderCount"] += 1
            if settled(note):
                if len(words) == 1:
                    entry["onlyWordCount"] += 1
                if len(entry["examples"]) < EXAMPLES:
                    entry["examples"].append(example(note))
    order = sorted(found, key=lambda word: (-found[word]["onlyWordCount"], -found[word]["placeholderCount"],
                                            word_order(word)))
    return [{**word_dict(word), **found[word]} for word in order]


def registered_names(registered):
    """Target id -> (type, registered name) of every registered brawler and item."""
    names = {}
    for brawler in registered:
        names[brawler.brawler_id] = ("brawler", brawler.name)
        for type_, ids in (("gadget", brawler.gadget_ids), ("starPower", brawler.star_power_ids),
                           ("hyperCharge", [brawler.hyper_charge_id] if brawler.hyper_charge_id is not None else [])):
            for item_id in ids:
                names[item_id] = (type_, brawler.item_names.get(item_id, {}))
    return names


def screens_to_take(unknown, registered):
    """For each target and state, the words a screen of it gives evidence to, and how many placeholders of all
    targets then have evidence for every word."""
    candidates = [(note, frozenset(lacking(note))) for note in unknown if settled(note)]
    groups = defaultdict(list)
    for note, words in candidates:
        groups[(note.target, note.part.startswith("buffy."))].append((note, words))
    names = registered_names(registered)
    rows = []
    for (target, buffy), group in groups.items():
        given = frozenset().union(*(words for _, words in group))
        type_, name = names.get(target, (None, {}))
        rows.append({"target": target, "name": name, "type": type_, "buffy": buffy,
                     "words": [word_dict(word) for word in sorted(given, key=word_order)],
                     "placeholderCount": sum(1 for _, words in candidates if words <= given),
                     "values": [{"part": note.part, "expression": note.detail["expression"],
                                 "computed": note.detail["computed"]} for note, _ in group]})
    rows.sort(key=lambda row: (-row["placeholderCount"], row["target"], row["buffy"]))
    return rows[:SCREENS_TO_TAKE]


def column_words(notes):
    found = Counter((note.detail["table"], note.detail["word"]) for note in of_type(notes, "columnWord"))
    return [{"table": table, "word": word, "count": count}
            for (table, word), count in sorted(found.items(), key=lambda item: (-item[1], item[0]))]


def full_run(notes, documents, registered):
    """Every registered brawler was built or found missing: only then is a line no note names unused."""
    return len(registered) == len(documents) + len(of_type(notes, "missingBrawler"))


def unbound(note, written):
    entry = {"entry": note.detail["entry"], "target": note.target, "part": note.part, written: note.detail[written],
             "reason": note.detail["unbound"]}
    if "changes" in note.detail:
        entry["changes"] = note.detail["changes"]
    if "expressions" in note.detail:
        entry["expressions"] = note.detail["expressions"]
    return entry


def named_entries(notes):
    return {note.detail["entry"] for note in notes}


def meanings(notes, lines, full):
    noted = of_type(notes, "meaning")

    def with_status(status):
        return [note for note in noted if note.detail["status"] == status]
    result = {
        "changed": [{"entry": note.detail["entry"], **at(note, "before", "after")} for note in with_status("changed")],
        "unbound": [unbound(note, "before") for note in with_status("unbound")],
        "unknown": [{"entry": note.detail["entry"], **at(note, "before", "after")} for note in with_status("unknown")],
        "unused": [],
    }
    if full:
        used = named_entries(noted)
        result["unused"] = [{"entry": index, "target": line["target"], "placeholder": line["placeholder"],
                             "buffy": line["buffy"]} for index, line in enumerate(lines) if index not in used]
    return result


def manual_values(notes, lines, full):
    noted = of_type(notes, "manualValue")

    def written(note):
        return {"entry": note.detail["entry"], **at(note, "value")}
    result = {
        "used": [written(note) for note in noted if note.detail["status"] == "used"],
        "unbound": [unbound(note, "value") for note in noted if note.detail["status"] == "unbound"],
        "redundant": [written(note) for note in noted if note.detail["redundant"]],
        "unused": [],
    }
    if full:
        used = named_entries(noted)
        result["unused"] = [{"entry": index, "target": line["target"], "part": line["part"], "value": line["value"]}
                            for index, line in enumerate(lines) if index not in used]
    return result


def document_targets(documents):
    """The brawler and the items of each document: the targets whose screen records a document is compared with."""
    targets = set()
    for document in documents:
        hyper_charge = document.get("hyperCharge")
        items = [*document.get("gadgets", []), *document.get("starPowers", []),
                 *([hyper_charge] if hyper_charge else [])]
        targets.update([document["brawlStarsId"], *(item["brawlStarsId"] for item in items)])
    return targets


def held_back(notes):
    """(target, part) -> the detail of the basis note of each place."""
    return {(note.target, note.part): note.detail for note in of_type(notes, "basis")}


def compared(value):
    """A computed value as a screen record writes it: a class word is its Korean word."""
    return value.get("ko") if isinstance(value, dict) else value


def evidence_place(detail):
    """Where the evidence of a place is written: whether the place is a figure or a placeholder, the figure rule of a
    figure (with the class number and position of a class rule), or the words an expression used."""
    return {"of": detail.get("of"), "rule": detail.get("rule"), "class": detail.get("class"),
            "position": detail.get("position"), "words": detail.get("words", [])}


def screens(notes, documents, records, full):
    """The screen records the documents left unfilled, differ from, or (on a full run) never compared with; a record
    unfilled is a candidate for evidence when the value computed at its place, held back from the document, is the
    value seen. A figure place is compared as a placeholder is."""
    bases = held_back(notes)
    blocked = {(note.target, note.part): note.detail for note in of_type(notes, "unknownPlaceholder")}
    result = {"candidates": [], "unfilled": [], "mismatched": [], "stale": [], "unused": []}
    for note in of_type(notes, "screenUnfilled"):
        detail = bases.get((note.target, note.part), {})
        value = compared(detail.get("computed"))
        record = records.get(note.detail["screen"], {})
        entry = {"screen": note.detail["screen"], "target": note.target, "part": note.part,
                 "seen": note.detail["seen"], "computed": value, "gameVersion": record.get("gameVersion"),
                 **evidence_place(detail),
                 **{key: blocked.get((note.target, note.part), {}).get(key) for key in ("expression", "reason")}}
        result["candidates" if value is not None and value == note.detail["seen"] else "unfilled"].append(entry)
    for type_, key in (("screenMismatch", "mismatched"), ("screenStale", "stale")):
        result[key] = [{"screen": note.detail["screen"], **at(note, "seen", "document")}
                       for note in of_type(notes, type_)]
    if full:
        targets = document_targets(documents)
        result["unused"] = [{"screen": record["id"], "target": record["target"], "part": record["part"],
                             "seen": record["value"], "gameVersion": record["gameVersion"]}
                            for record in records.values() if record["target"] not in targets]
    return result


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def figure_rules(notes):
    """For each figure rule, the targets of each basis and the least and greatest number it computed, whatever the
    basis; a word of a class is not a number."""
    targets = defaultdict(lambda: {basis: set() for basis in BASES})
    numbers = defaultdict(list)
    for note in of_type(notes, "basis"):
        if note.detail["of"] == "figure" and note.detail["rule"] is not None:
            targets[note.detail["rule"]].setdefault(note.detail["basis"], set()).add(note.target)
            if is_number(note.detail["computed"]):
                numbers[note.detail["rule"]].append(note.detail["computed"])
    return {rule: {**{basis: len(found) for basis, found in targets[rule].items()},
                   "minimum": min(numbers[rule], default=None), "maximum": max(numbers[rule], default=None)}
            for rule in sorted(targets)}


def missing(notes):
    result = {}
    for type_, key in MISSING.items():
        found = [at(note, *note.detail) for note in of_type(notes, type_)]
        if found:
            result[key] = found
    return result


def unregistered_rows(tables, registered):
    """Heroes that are on in the game data but are not registered brawlers: other forms and brawlers to come."""
    ids = {brawler.brawler_id for brawler in registered}
    return [{"name": row.name, "brawlStarsId": brawler_id(row)} for row in tables.table("characters").rows
            if row.get("Type") == "Hero" and row.get("Disabled").lower() != "true" and brawler_id(row) not in ids]


def columns_unbinding_many(notes):
    """The columns whose change unbinds more than five manual values, read back from the change strings."""
    found = Counter()
    for note in of_type(notes, "manualValue"):
        if note.detail["status"] == "unbound":
            columns = {f"{match['table']}.{match['column']}" for change in note.detail["changes"]
                       if (match := COLUMN_CHANGE.match(change))}
            found.update(columns)
    return [{"column": column, "count": count} for column, count in
            sorted(found.items(), key=lambda item: (-item[1], item[0])) if count > UNBINDING_MANY]


def invalid_documents(documents):
    found = [(document.get("brawlStarsId"), validation.validate(document)) for document in documents]
    return [{"brawlStarsId": id, "problems": problems} for id, problems in found if problems]


def build(notes, documents, source, registered):
    """The report of the notes and documents of one run; registered is every registered brawler, before --brawler
    narrows them."""
    unknown = of_type(notes, "unknownPlaceholder")
    full = full_run(notes, documents, registered)
    return {
        "gameVersion": source.game_version,
        "scope": {"registered": len(registered), "built": len(documents)},
        "names": {str(target): name for target, (_, name) in registered_names(registered).items()},
        "counts": counts(notes),
        "wordsWithoutEvidence": words_without_evidence(unknown),
        "screensToTake": screens_to_take(unknown, registered),
        "columnWords": column_words(notes),
        "unknownPlaceholders": [at(note, "expression", "computed", "words", "reason") for note in unknown],
        "valuePairs": [at(note, "placeholder", "expression", "computed") for note in of_type(notes, "valuePair")],
        "meanings": meanings(notes, source.meanings, full),
        "manualValues": manual_values(notes, source.manual_values, full),
        "screens": screens(notes, documents, source.screens, full),
        "figureRules": figure_rules(notes),
        "placeholderMismatches": [{"target": note.target, "part": note.part, "placeholders": note.detail}
                                  for note in of_type(notes, "placeholderMismatch")],
        "renamedItems": [{"target": note.target, **note.detail} for note in of_type(notes, "renamedItem")],
        "missing": missing(notes),
        "unregisteredRows": unregistered_rows(source.tables, registered),
        "unknownTags": [at(note, "language", "text") for note in of_type(notes, "unknownTag")],
        "columnsUnbindingMany": columns_unbinding_many(notes),
        "invalidDocuments": invalid_documents(documents),
    }


def basis_totals(report):
    """The number of placeholders and figures of each basis over every type."""
    totals = dict.fromkeys(BASES, 0)
    for by_of in report["counts"].values():
        for by_basis in by_of.values():
            for basis, count in by_basis.items():
                totals[basis] = totals.get(basis, 0) + count
    return totals


# report.md

def shown(value):
    if value is None:
        return "?"
    if isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False)


def cell(value):
    return shown(value).replace("|", "\\|").replace("\n", " ")


def table(heading, columns, rows, shown_rows=SHOWN_ROWS):
    """A section with a table of the first rows, or nothing when there are no rows."""
    if not rows:
        return []
    lines = [f"## {heading}", "", "| " + " | ".join(columns) + " |", "|" + "---|" * len(columns)]
    lines += ["| " + " | ".join(cell(value) for value in row) + " |" for row in rows[:shown_rows]]
    if len(rows) > shown_rows:
        lines += ["", f"그 밖 {len(rows) - shown_rows}줄은 report.json 에 있다"]
    return [*lines, ""]


def unknown_placeholders(unknown):
    """The unknown placeholders in short: how many of each form, and the reasons that hold back the expressions."""
    expressions_ = [entry for entry in unknown if entry["expression"] is not None]
    lines = table("모르는 빈칸", ["꼴", "수"],
                  [("식", len(expressions_)), ("VALUE·이름 꼴", len(unknown) - len(expressions_))] if unknown else [])
    reasons = Counter(entry["reason"] for entry in expressions_ if entry["reason"] is not None)
    lines += table("식 빈칸을 막는 이유", ["이유", "수"], reasons.most_common(), SHOWN_REASONS)
    return lines


def expressions(entry):
    return ", ".join(f"{item['expression']} = {shown(item['computed'])} ({item['basis']})"
                     for item in entry.get("expressions", []))


def word_text(word):
    return ".".join(part for part in (word["table"], word["word"]) if part) + f" ({word['type']})"


def where_to_write(entry):
    """The rule file and the rule a screen record's evidence goes to: the figure rule (with classes.<number>.<position>
    of a class rule), the manual values of a figure no rule reads (a meaning line fills a placeholder only), the words
    of the expression that lack evidence, a word rule to add to words.json when the expression stopped where no rule
    or no cell was (with the reason), or the meaning lines and manual values of a VALUE or name placeholder."""
    if entry["rule"] is not None:
        place = f" classes.{entry['class']}.{entry['position']}" if entry["class"] is not None else ""
        return f"figures.json {entry['rule']}{place}"
    if entry["of"] == "figure":
        return "manual-values.json"
    lacking_words = [word for word in entry["words"] if word["type"] != "column" and not word["evidence"]]
    if lacking_words:
        return "words.json " + ", ".join(map(word_text, lacking_words))
    if entry["expression"] is not None:
        return f"words.json 에 규칙을 더한다: {entry['reason']}"
    return "meanings.json·manual-values.json"


def labeled(names):
    """The target id followed by its registered name: Korean, else English, else the id alone."""
    def label(target):
        name = names.get(str(target), {})
        text = name.get("ko") or name.get("en")
        return f"{target} {text}" if text else str(target)
    return label


def markdown(report):
    scope = report["scope"]
    totals = basis_totals(report)
    lines = [f"# 브롤러 정보 수집 보고서 {report['gameVersion']}", "",
             f"등록된 브롤러 {scope['registered']} · 만든 문서 {scope['built']}", ""]
    screens_, meanings_, manual = report["screens"], report["meanings"], report["manualValues"]
    label = labeled(report["names"])
    lines += table("어긋난 화면 기록", ["기록", "대상", "자리", "화면", "문서"],
                   [(entry["screen"], label(entry["target"]), entry["part"], entry["seen"], entry["document"])
                    for entry in screens_["mismatched"]])
    lines += table("어느 문서도 견주지 않은 화면 기록", ["기록", "대상", "자리", "화면", "버전"],
                   [(entry["screen"], label(entry["target"]), entry["part"], entry["seen"], entry["gameVersion"])
                    for entry in screens_["unused"]])
    lines += table("모양이 틀린 문서", ["브롤러", "문제"],
                   [(label(entry["brawlStarsId"]), "; ".join(entry["problems"])) for entry in report["invalidDocuments"]])
    lines += table("풀린 뜻 줄", ["줄", "대상", "자리", "적은 값", "이유", "지금의 식"],
                   [(entry["entry"], label(entry["target"]), entry["part"], entry["before"], entry["reason"],
                     expressions(entry)) for entry in meanings_["unbound"]])
    lines += table("값이 달라진 뜻 줄", ["줄", "대상", "자리", "전", "후"],
                   [(entry["entry"], label(entry["target"]), entry["part"], entry["before"], entry["after"])
                    for entry in meanings_["changed"]])
    lines += table("근거가 없는 뜻 줄", ["줄", "대상", "자리", "적은 값", "계산값"],
                   [(entry["entry"], label(entry["target"]), entry["part"], entry["before"], entry["after"])
                    for entry in meanings_["unknown"]])
    lines += table("풀린 수동 값", ["줄", "대상", "자리", "적은 값", "이유", "바뀐 열", "지금의 식"],
                   [(entry["entry"], label(entry["target"]), entry["part"], entry["value"], entry["reason"],
                     "; ".join(entry["changes"]), expressions(entry)) for entry in manual["unbound"]])
    for key, heading in (("brawlers", "게임 데이터에 없는 브롤러"), ("items", "게임 데이터에 없는 아이템"),
                         ("skills", "게임 데이터에 없는 일반 공격·특수 공격"), ("buffies", "게임 데이터에 없는 버피"),
                         ("sentences", "문장을 찾지 못한 항목")):
        entries = report["missing"].get(key, [])
        lines += table(heading, ["대상", "자리", "내용"],
                       [(label(entry["target"]), entry["part"],
                         ", ".join(f"{name}={shown(value)}" for name, value in entry.items()
                                   if name not in ("target", "part"))) for entry in entries])
    lines += table("이름이 다른 아이템", ["대상", "등록된 이름", "게임의 이름"],
                   [(label(entry["target"]), entry["registered"], entry["game"]) for entry in report["renamedItems"]])
    lines += ["## 근거 등급별 수", "", " · ".join(f"{basis} {count}" for basis, count in totals.items()), "",
              "| 종류 | 빈칸 seen | 빈칸 computed | 빈칸 unknown | 수치 seen | 수치 computed | 수치 unknown |",
              "|---|---|---|---|---|---|---|"]
    lines += ["| " + " | ".join([type_, *(str(by_of.get(of, {}).get(basis, 0)) for of in OF for basis in BASES)])
              + " |" for type_, by_of in report["counts"].items()]
    lines.append("")
    lines += table("찍을 화면", ["대상", "종류", "버피", "근거를 얻을 낱말", "풀릴 빈칸", "화면에서 볼 값"],
                   [(label(row["target"]), row["type"], "버피" if row["buffy"] else "기본",
                     ", ".join(map(word_text, row["words"])), row["placeholderCount"],
                     ", ".join(f"{value['part']} = {shown(value['computed'])}" for value in row["values"]))
                    for row in report["screensToTake"]])
    for key, heading in (("candidates", "근거가 될 수 있는 화면 기록"), ("unfilled", "채워지지 않은 화면 기록")):
        lines += table(heading, ["기록", "대상", "자리", "화면", "계산값", "버전", "근거를 적을 곳"],
                       [(entry["screen"], label(entry["target"]), entry["part"], entry["seen"], entry["computed"],
                         entry["gameVersion"], where_to_write(entry)) for entry in screens_[key]])
    lines += table("다시 볼 화면 기록", ["기록", "대상", "자리", "화면", "문서"],
                   [(entry["screen"], label(entry["target"]), entry["part"], entry["seen"], entry["document"])
                    for entry in screens_["stale"]])
    lines += table("근거가 없는 낱말", ["낱말", "든 빈칸", "이것만 없는 빈칸", "예"],
                   [(word_text(entry), entry["placeholderCount"], entry["onlyWordCount"],
                     ", ".join(f"{label(example['target'])} {example['part']} = {shown(example['computed'])}"
                               for example in entry["examples"])) for entry in report["wordsWithoutEvidence"]])
    lines += table("화면 없이 쓴 열 낱말", ["표", "낱말", "쓰인 수"],
                   [(entry["table"], entry["word"], entry["count"]) for entry in report["columnWords"]])
    lines += table("기본 문장의 값과 버피 문장의 식", ["대상", "자리", "식", "계산값"],
                   [(label(entry["target"]), entry["part"], entry["expression"], entry["computed"])
                    for entry in report["valuePairs"]])
    lines += table("수치 규칙", ["규칙", *(f"{basis} 대상 수" for basis in BASES), "계산한 수의 최소", "계산한 수의 최대"],
                   [(rule, *(by_basis.get(basis, 0) for basis in BASES),
                     *("" if by_basis[key] is None else by_basis[key] for key in ("minimum", "maximum")))
                    for rule, by_basis in report["figureRules"].items()])
    lines += table("언어마다 다른 빈칸", ["대상", "자리", "빈칸"],
                   [(label(entry["target"]), entry["part"], entry["placeholders"])
                    for entry in report["placeholderMismatches"]])
    lines += table("모르는 태그", ["대상", "자리", "언어", "글"],
                   [(label(entry["target"]), entry["part"], entry["language"], entry["text"])
                    for entry in report["unknownTags"]])
    lines += table("등록되지 않은 브롤러 행", ["행", "id"],
                   [(entry["name"], entry["brawlStarsId"]) for entry in report["unregisteredRows"]])
    lines += table("수동 값을 많이 푼 열", ["열", "푼 수"],
                   [(entry["column"], entry["count"]) for entry in report["columnsUnbindingMany"]])
    lines += table("필요 없어진 수동 값", ["줄", "대상", "자리", "값"],
                   [(entry["entry"], label(entry["target"]), entry["part"], entry["value"]) for entry in manual["redundant"]])
    lines += table("쓴 수동 값", ["줄", "대상", "자리", "값"],
                   [(entry["entry"], label(entry["target"]), entry["part"], entry["value"]) for entry in manual["used"]])
    lines += table("쓰이지 않은 뜻 줄", ["줄", "대상", "빈칸", "버피"],
                   [(entry["entry"], label(entry["target"]), entry["placeholder"], entry["buffy"])
                    for entry in meanings_["unused"]])
    lines += table("쓰이지 않은 수동 값", ["줄", "대상", "자리", "값"],
                   [(entry["entry"], label(entry["target"]), entry["part"], entry["value"]) for entry in manual["unused"]])
    lines += unknown_placeholders(report["unknownPlaceholders"])
    return "\n".join(lines).rstrip("\n") + "\n"
