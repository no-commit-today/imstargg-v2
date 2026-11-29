"""Read the game's cards.csv and find the game picture export that each gadget, star power, or hyper charge uses."""
import csv
import re
from collections.abc import Collection, Sequence
from pathlib import Path
from typing import NamedTuple

CARD_ID_BASE = 23000000
GADGET_WORD = re.compile(r"icon_item_(.+)_\d+")


class PictureFinding(NamedTuple):
    export: str | None
    reason: str | None  # None, "not_found", or "ambiguous"
    candidates: tuple[str, ...]


def read_cards(path: Path) -> dict[int, dict[str, str]]:
    """The first line names the columns, the second gives the types, and a line without a name continues the
    named line above it. A card id is CARD_ID_BASE plus the place among the named lines; the values are the
    named line's cells."""
    with open(path, newline="", encoding="utf-8") as file:
        lines = list(csv.reader(file))
    if len(lines) < 2:
        raise ValueError(f"{path} lacks the header and type lines")
    columns = lines[0]
    result = {}
    for number, line in enumerate(lines[2:], start=3):
        if not line or line[0] == "":
            if not result:
                raise ValueError(f"Line {number} of {path} continues a row, but no named row comes before it")
            continue
        result[CARD_ID_BASE + len(result)] = dict(zip(columns, line))
    return result


def icon_export(cards: dict, card_id: int) -> str:
    return cards.get(card_id, {}).get("IconExportName", "")


def find_picture(item_type: str, item_id: int, gadget_ids: Sequence[int], star_power_ids: Sequence[int], cards: dict,
                 exports: Collection[str]) -> PictureFinding:
    own = icon_export(cards, item_id)
    if own:
        return PictureFinding(own, None, ()) if own in exports else PictureFinding(None, "not_found", ())
    if item_type != "starPower":
        return PictureFinding(None, "not_found", ())
    number = sorted(star_power_ids).index(item_id) + 1
    words = []
    for gadget_id in gadget_ids:
        match = GADGET_WORD.fullmatch(icon_export(cards, gadget_id))
        if match and match.group(1) not in words:
            words.append(match.group(1))
    candidates = tuple(name for name in (f"icon_sp_{word}_{number}" for word in words) if name in exports)
    if not candidates:
        return PictureFinding(None, "not_found", ())
    if len(candidates) > 1:
        return PictureFinding(None, "ambiguous", candidates)
    return PictureFinding(candidates[0], None, candidates)
