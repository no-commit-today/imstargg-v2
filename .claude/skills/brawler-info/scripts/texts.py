"""Read the game texts and split a sentence into segments: text, placeholders, and the emphasis of color tags."""
import csv
import re
from pathlib import Path

# Files per language, the first one that has the TID wins. The languages are in the order documents write them.
LANGUAGES = {"ko": ("kr",), "en": ("texts_patch", "texts")}
# A color tag opens with <c and six hex digits and closes with </c>; it is matched before a name tag. A name tag
# such as <VALUE1> or <time> is a placeholder written as it is, and an expression such as <!card.value1> is a
# placeholder written in lower case. A tag nested in angle brackets (<c<COLOR>>) and any other <...> stay as text.
TOKEN = re.compile(r"(?P<open><c[0-9a-fA-F]{6}>)|(?P<close></c>)|(?P<nested><[^<>]*<[^<>]*>[^<>]*>)"
                   r"|<!(?P<expression>[^<>]+)>|<(?P<name>[A-Za-z][A-Za-z0-9_]*)>")


def read_texts(path):
    """TID -> text of the first text column, skipping the header and type lines; an empty text is left out."""
    with open(path, newline="", encoding="utf-8") as file:
        lines = list(csv.reader(file))[2:]
    return {line[0]: line[1] for line in lines if len(line) > 1 and line[1] != ""}


class Texts:
    def __init__(self, files):
        self._files = files

    def get(self, language, tid):
        if language not in LANGUAGES:
            raise ValueError(f"Texts are read in {', '.join(LANGUAGES)}, not {language}")
        return next((self._files[name][tid] for name in LANGUAGES[language] if tid in self._files[name]), None)


def load(data_dir):
    names = {name for files in LANGUAGES.values() for name in files}
    return Texts({name: read_texts(Path(data_dir) / "localization" / f"{name}.csv") for name in sorted(names)})


def parse(raw):
    """Segments of a sentence: {"text"} or {"placeholder"}, with "emphasis": True inside a color tag.
    The two characters backslash and n in the text become a newline."""
    segments = []
    depth = 0

    def add_text(text):
        text = text.replace("\\n", "\n")
        if text == "":
            return
        emphasis = depth > 0
        last = segments[-1] if segments else None
        if last is not None and "text" in last and last.get("emphasis", False) == emphasis:
            last["text"] += text
            return
        segments.append({"text": text, **({"emphasis": True} if emphasis else {})})

    position = 0
    for match in TOKEN.finditer(raw):
        if match["nested"]:
            continue
        add_text(raw[position:match.start()])
        position = match.end()
        if match["open"]:
            depth += 1
        elif match["close"]:
            depth = max(depth - 1, 0)
        else:
            placeholder = match["name"] or match["expression"].lower()
            segments.append({"placeholder": placeholder, **({"emphasis": True} if depth > 0 else {})})
    add_text(raw[position:])
    return segments


def placeholders(raw):
    """Each placeholder of a sentence once, in the order it first appears."""
    return list(dict.fromkeys(segment["placeholder"] for segment in parse(raw) if "placeholder" in segment))


def expressions(raw):
    """The placeholders of a sentence written as an expression (<!…>), in lower case as parse writes them."""
    return {match["expression"].lower() for match in TOKEN.finditer(raw) if match["expression"]}
