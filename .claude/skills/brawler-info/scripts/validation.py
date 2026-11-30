"""Check a brawler information document against the document shape (references/document.md)."""
from typing import NamedTuple

from texts import LANGUAGES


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
