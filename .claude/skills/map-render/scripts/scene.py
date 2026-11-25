"""Build one event's scene: the names to draw, their matrices and order, the floor, the palette and the hits.

A scene is the neutral input of the compositor (exchange format in the plan). Every rule that picks a name, a
position or a way to treat a cell records a hit (cause, group, decision) on the cells it decided, so the approval
gate can find them. A hit's decision is the value the rule actually chose; its group follows the cause's unit in
references/rules.json.

This module covers the terrain: named tiles, connected tiles (water, fences, snow, ice), tracks, rope, 3D tiles,
cells that draw nothing, the out-of-bounds sea, the floor and the palette. Codes the terrain rules do not own
(objectives, spawns, mode markers, '(' and the payload track) are left in _Builder.others for the object rules.
"""
import itertools
import json
import re
from collections import defaultdict
from functools import cache

from approvals import decision_fingerprint
from layout import TERRAIN
from rules import load_rules
from sc2 import empty_exports, export_frames

OCEAN = [31, 151, 223]
# One fixed frame per multi-frame name (spec 2 "여러 프레임 요소"); every other name draws frame 0.
FRAMES = {"bouncer_tile_mid_1": 6, "iceisland_fragile_mid_1": 5, "snowtel_fragile_mid_1": 0}
SCENE_ALTERNATIVES = frozenset({"water_edge_lr", "fence_edge_tb", "fence_edge_isolated", "fence_mid_vs_bot",
                                "J_enclosed", "order_same_row"})
# Causes the terrain rules can record.
TERRAIN_CAUSES = frozenset({
    "fallback:N", "fallback:T", "fallback:B", "fallback:a", "fallback:Y", "fallback:C", "fallback:YC-tropical",
    "fallback:other", "water_missing_suffix", "water_edge_lr", "fence_blob", "fence_missing_mid", "fence_mid_vs_bot",
    "fence_variant_bot", "fence_edge_lr", "fence_edge_tb", "fence_edge_isolated", "E_default_noart", "E_midonly",
    "E_typo_bot1", "edge_unlisted", "D_default", "D_cn_unscreened", "D_prefixed_other", "ob_sea", "ob_tinted",
    "ob_nonisland", "J_enclosed", "LS_zone_map", "LS_zone_colour", "tile3d:w", "tile3d:z", "tile3d:x", "tile3d:v",
    "rope_rule", "track_nonhub", "empty_art", "fallback_regressed", "order_same_row", "checker_pm1", "frame_17x33",
    "conn_missing_suffix",
})

CUSTOM = {"w": "speedup_tile", "z": "slowdown_tile", "x": "poison_tile", "v": "damage_tile"}
HIDDEN = frozenset("ÈÉÊËV")  # no 2D art
SYMBOL_FALLBACKS = frozenset("NTBaYC")  # fallback:{code}; W, I and o fall back on screen evidence (no cause)
CONFIRMED_FALLBACKS = frozenset("WIo")
SCREENED_D_SETS = frozenset({"iceisland_", "puzzleworld_", "snowtel_", "loveswamp_", "tropicalisland_"})
UNSCREENED_CN_THEMES = frozenset({"Mine", "MineTrainTracks"})  # plus every theme whose name starts with Mortuary
VARIANT_SETS = frozenset({"snowtel_", "iceisland_"})  # horizontal fence pieces: {suffix}_1 or bot_3 (classify)
DEFAULT_FENCE = "fence_tile"
ROT = {0: (1, 0, 0, 1, 0, 0), 90: (0, 1, -1, 0, 20, 0), 180: (-1, 0, 0, -1, 20, 20), 270: (0, -1, 1, 0, 0, 20)}
SIDES = {"T": "top", "B": "bottom", "L": "left", "R": "right"}
ALL_SIDES = frozenset(SIDES)
VARIANT = re.compile(r"([a-z0-9]+)_(\d+)")
WATER_MID = "water_tile_mid_1"
NO_INDEX = 0xFFFF
IDENTITY_RGB = (255, 255, 255, 0, 0, 0)
SAME = {"outside": "same"}


@cache
def _rules():
    return load_rules()


def library_index(library: dict) -> dict:
    """{"names", "frames", "empty", "tinted"} of a decoded library.

    tinted holds the prefix p of every {p}water_tile_mid_1 that draws through a colour transform whose RGB is not
    the identity (mul ≠ 255 or add ≠ 0) in any frame.
    """
    names = set(library["exports"])
    tinted = {name[:-len(WATER_MID)] for name in names
              if name.endswith(WATER_MID) and _tinted(library, library["exports"][name])}
    return {"names": names, "frames": export_frames(library), "empty": set(empty_exports(library)), "tinted": tinted}


def _tinted(library, oid):
    movies, banks, fe = library["movies"], library["banks"], library["fe"]
    stack, seen = [str(oid)], set()
    while stack:
        movie_id = stack.pop()
        if movie_id in seen or movie_id not in movies:
            continue
        seen.add(movie_id)
        movie = movies[movie_id]
        for k in range(sum(movie["counts"])):
            child, _matrix, colour = fe[movie["feo"] + 3 * k:movie["feo"] + 3 * k + 3]
            if colour != NO_INDEX:
                rm, gm, bm, _am, ra, ga, ba = banks[movie["bank"]]["colors"][colour]
                if (rm, gm, bm, ra, ga, ba) != IDENTITY_RGB:
                    return True
            stack.append(str(movie["children"][child]))
    return False


def add_hit(scene: dict, cause: str, group: str, decision: dict, cell: tuple[int, int] | None = None) -> None:
    """Record that cause's rule decided cell (or the whole map) with decision.

    One hit per (cause, group, fingerprint); its cells keep the order they were recorded in, and a cell recorded
    twice in a row is kept once (the scene records cell by cell, row by row).
    """
    rule = _rules().get(cause)
    if rule is None:
        raise ValueError(f"{cause}: not a cause in the rules table")
    if rule["unit"] in ("rule", "design") and group != "*":
        raise ValueError(f"{cause}: a {rule['unit']} cause is grouped as '*', not {group!r}")
    if not isinstance(group, str) or not group:
        raise ValueError(f"{cause}: group must be a non-empty string")
    fingerprint = decision_fingerprint(cause, group, decision)
    for hit in scene["hits"]:
        if hit["cause"] == cause and hit["group"] == group and hit["fingerprint"] == fingerprint:
            break
    else:
        hit = {"cause": cause, "group": group, "decision": json.loads(json.dumps(decision)),
               "fingerprint": fingerprint, "cells": []}
        scene["hits"].append(hit)
    if cell is not None:
        cell = [cell[0], cell[1]]
        if hit["cells"][-1:] != [cell]:
            hit["cells"].append(cell)


def blob(n, e, s, w, nw, ne, se, sw):
    """Suffix of a connected tile from its 8 neighbours (True = same tile)."""
    orth = n + e + s + w
    if orth == 0:
        edge = "single"
    elif orth == 1:
        edge = "botend" if n else "topend" if s else "leftend" if e else "rightend"
    elif n and s and not e and not w:
        edge = "leftright"
    elif e and w and not n and not s:
        edge = "topbot"
    else:
        edge = ("" if n else "top") + ("" if s else "bot") + ("" if w else "left") + ("" if e else "right")
    corners = "".join(digit for digit, open_ in (("1", n and w and not nw), ("2", n and e and not ne),
                                                 ("3", s and e and not se), ("4", s and w and not sw)) if open_)
    return edge + "c" + corners if corners else edge or "mid"


def nearest_suffixes(suffix: str) -> list[str]:
    """Water suffixes to try when suffix is missing: drop corner digits one at a time from the left, then two,
    and so on, then the edge part alone, then mid."""
    edge, _, corners = suffix.partition("c")
    out = []
    for k in range(1, len(corners)):
        for dropped in itertools.combinations(range(len(corners)), k):
            out.append(edge + "c" + "".join(d for i, d in enumerate(corners) if i not in dropped))
    out += [edge or "mid", "mid"]
    return [s for s in dict.fromkeys(out) if s != suffix]


def normalize(text: str) -> str:
    return "".join(ch for ch in text.casefold() if ch.isalnum())


def build_scene(event: dict, data, index: dict, *, previous: dict | None = None,
                alternative: str | None = None) -> dict:
    """Scene of a registered event {"id", "modeId", "mapName"}.

    Raises KeyError when the event row or its Map is missing; the caller decides waiting-data or blocked.
    previous is the same id's scene from the last run.
    """
    layout = data.layout(event)
    return build_from_layout(layout, data, index, event=event, previous=previous, alternative=alternative)


def build_from_layout(layout: dict, data, index: dict, *, event: dict | None = None, previous=None,
                      alternative=None) -> dict:
    """Scene of a GameData.layout() (or board) dict. event, when given, is checked against the data's map name.

    alternative is one of SCENE_ALTERNATIVES: it changes only what that cause's cells draw; the hits stay the
    candidate's, so a candidate scene and its alternative scene have the same hit keys and cells.
    """
    if alternative is not None and alternative not in SCENE_ALTERNATIVES:
        raise ValueError(f"{alternative} is not a scene alternative ({', '.join(sorted(SCENE_ALTERNATIVES))})")
    rows = layout["rows"]
    palette, zone = _palette(layout, data)
    scene_id = layout["id"]
    scene = {
        "id": scene_id, "name": data.display_name(scene_id) if scene_id in data.locations else None,
        "map": layout["map"], "mode": layout["mode"], "theme": layout["environment"], "prefix": palette[0]["prefix"],
        "w": len(rows[0]), "h": len(rows), "rows": list(rows), "palette": palette, "ocean": list(OCEAN),
        "floor": [], "items": [], "hits": [], "blocked": [], "names": [],
    }
    _service_checks(scene, layout, data, event, previous)
    builder = _Builder(scene, layout, data, index, zone, alternative)
    cells = builder.terrain()
    scene["items"] = builder.in_row_order(cells)
    builder.finish(previous)
    return scene


def _palette(layout, data):
    """[event theme, TileTheme1..K] and the zone grid of a large showdown map (None without zones)."""
    location = layout.get("location") or {}
    zone_themes = [location.get(f"TileTheme{k}") or "" for k in range(1, 5)]
    themes, zone = [layout["environment"]], None
    if any(zone_themes):
        key, rows = layout["map"], layout["rows"]
        zone = data.zone_grid(key)
        if zone is None:
            raise ValueError(f"{key}_TileThemeData is missing from maps.csv")
        if len(zone) != len(rows) or any(len(line) != len(rows[0]) for line in zone):
            raise ValueError(f"{key}_TileThemeData is not the size of the {key} grid")
        digits = set("".join(zone))
        if not digits <= set("01234"):
            raise ValueError(f"{key}_TileThemeData holds values other than 0-4: {sorted(digits - set('01234'))}")
        count = max([int(d) for d in digits] + [k + 1 for k, theme in enumerate(zone_themes) if theme])
        for k in range(1, count + 1):
            if not zone_themes[k - 1]:
                raise ValueError(f"{key} uses zone {k} but its location row has no TileTheme{k}")
        themes += zone_themes[:count]
    palette = []
    for name in themes:
        if name not in data.themes:
            raise ValueError(f"Theme {name} is missing from location_themes.csv")
        bg = data.theme_art[name]["floor"]
        if bg is None:
            raise ValueError(f"Theme {name} has no MapPreviewBGColor")
        palette.append({"theme": name, "prefix": data.themes[name]["TileSetPrefix"], "bg": list(bg),
                        "dark": [round(c * 242 / 255) for c in bg]})
    return palette, zone


def _block(scene, kind, reason, **extra):
    if not any(b["kind"] == kind and b["reason"] == reason for b in scene["blocked"]):
        scene["blocked"].append({"kind": kind, "reason": reason, **extra})


def _service_checks(scene, layout, data, event, previous):
    """Mismatches between the service registration and the data stop the map; approvals cannot release them."""
    for issue in layout["issues"]:
        if issue["kind"] in ("unknown-mode", "mode-mismatch", "changed-tile"):
            _block(scene, issue["kind"], issue["reason"])
    if event is not None:
        shown, registered = scene["name"], event.get("mapName")
        if shown is None:
            _block(scene, "map-name-mismatch",
                   f"Service map name {registered!r}: the location's TID has no English text")
        elif registered is None or normalize(shown) != normalize(registered):
            _block(scene, "map-name-mismatch", f"Service map name {registered!r} differs from the data name {shown!r}")
    if previous is not None and previous.get("map") != layout["map"]:
        _block(scene, "map-key-changed", f"Map key changed from {previous.get('map')!r} to {layout['map']!r}")


def _subsets(fixed, vary):
    return [frozenset(fixed) | frozenset(c) for k in range(len(vary) + 1) for c in itertools.combinations(vary, k)]


class _Builder:
    def __init__(self, scene, layout, data, index, zone, alternative):
        self.scene, self.index, self.zone, self.alternative = scene, index, zone, alternative
        self.rows = layout["rows"]
        self.w, self.h = len(self.rows[0]), len(self.rows)
        self.mode, self.id = layout["mode"], layout["id"]
        self.models = data.tile_models
        self.changed = frozenset(data.changed_terrain)  # their layout changed-tile issue already blocks the map
        self.palette = scene["palette"]
        self.island = data.themes[self.palette[0]["theme"]].get("Island", "").lower() == "true"
        self.ob = {(o["x"], o["y"]) for o in layout["objects"] if o["kind"] == "out-of-bounds"}
        self.enclosed_j = self._enclosed_j()
        self.vocabs = {}
        self.others = []  # (x, y, code) of cells the terrain rules do not own

    # ---- cells and sets

    def zone_of(self, x, y):
        return int(self.zone[y][x]) if self.zone else 0

    def prefix(self, x, y):
        return self.palette[self.zone_of(x, y)]["prefix"]

    def theme(self, x, y):
        return self.palette[self.zone_of(x, y)]["theme"]

    def owns(self, code):
        return code in TERRAIN and code != "(" and not (code == "b" and self.mode == "Payload")

    def _enclosed_j(self):
        rows, w, h = self.rows, self.w, self.h
        stack = [(x, y) for y in range(h) for x in range(w) if rows[y][x] == "J" and (x in (0, w - 1) or y in (0, h - 1))]
        reached = set()
        while stack:
            x, y = stack.pop()
            if (x, y) in reached:
                continue
            reached.add((x, y))
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h and rows[ny][nx] == "J" and (nx, ny) not in reached:
                    stack.append((nx, ny))
        return {(x, y) for y in range(h) for x in range(w) if rows[y][x] == "J" and (x, y) not in reached}

    def touched(self, x, y):
        """Grid edges the cell lies on, in the order top, bottom, left, right."""
        return [side for side, on in (("T", y == 0), ("B", y == self.h - 1), ("L", x == 0), ("R", x == self.w - 1)) if on]

    def suffix(self, x, y, code, same=ALL_SIDES):
        """Blob suffix; a neighbour outside the grid counts as the same tile when all its sides are in same."""
        rows, w, h = self.rows, self.w, self.h

        def at(nx, ny):
            if 0 <= nx < w and 0 <= ny < h:
                return rows[ny][nx] == code
            sides = {"L"} if nx < 0 else {"R"} if nx >= w else set()
            sides |= {"T"} if ny < 0 else {"B"} if ny >= h else set()
            return sides <= same

        return blob(at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y),
                    at(x - 1, y - 1), at(x + 1, y - 1), at(x + 1, y + 1), at(x - 1, y + 1))

    def vocab(self, prefix, base):
        """suffix -> sorted variant numbers of the names {prefix}{base}_{suffix}_{n}."""
        key = (prefix, base)
        if key not in self.vocabs:
            start, found = f"{prefix}{base}_", defaultdict(list)
            for name in self.index["names"]:
                if name.startswith(start):
                    match = VARIANT.fullmatch(name[len(start):])
                    if match:
                        found[match.group(1)].append(int(match.group(2)))
            self.vocabs[key] = {suffix: sorted(numbers) for suffix, numbers in found.items()}
        return self.vocabs[key]

    def connected(self, prefix, base, suffix):
        """(name, "exact" | "mid" | None, variant) of a connected tile; a missing suffix takes the set's mid."""
        vocab = self.vocab(prefix, base)
        if suffix in vocab:
            return f"{prefix}{base}_{suffix}_{vocab[suffix][0]}", "exact", vocab[suffix][0]
        if "mid" in vocab:
            return f"{prefix}{base}_mid_{vocab['mid'][0]}", "mid", vocab["mid"][0]
        return f"{prefix}{base}_mid_1", None, None

    @staticmethod
    def how(own, found):
        if found == "mid":
            return "set-mid" if own else "unprefixed-mid"
        return "own" if own else "unprefixed"

    # ---- hits, art and blocks

    def hit(self, cause, decision, cell=None, *, prefix=None, code=None, group=None):
        """add_hit with the group the cause's unit calls for; side and element units name it in group."""
        unit = _rules()[cause]["unit"]
        if unit == "tileSet":
            group = (self.prefix(*cell) if prefix is None else prefix) or "default"
        elif unit == "symbol":
            group = self.rows[cell[1]][cell[0]] if code is None else code
        elif unit == "map":
            group = str(self.id)
        elif unit == "mode":
            group = self.mode
        elif unit in ("rule", "design"):
            group = "*"
        elif unit not in ("side", "element") or group is None:
            raise ValueError(f"{cause}: a {unit} cause needs its group")
        add_hit(self.scene, cause, group, decision, cell)

    def item(self, x, y, code, name, how, kind, m=None):
        """The drawn item, or nothing when the name is missing (blocks the map) or draws nothing (empty_art)."""
        if name not in self.index["names"]:
            for entry in self.scene["blocked"]:
                if entry["kind"] == "missing-art" and entry.get("name") == name and entry.get("code") == code:
                    entry["cells"].append([x, y])
                    return []
            self.scene["blocked"].append({"kind": "missing-art", "code": code, "name": name, "cells": [[x, y]],
                                          "reason": f"No art for {code!r} at ({x}, {y}): {name} is not in the library"})
            return []
        if name in self.index["empty"]:
            self.hit("empty_art", {"draw": "none", "codes": [code], "name": name}, (x, y))
            return []
        item = {"name": name, "m": list(m) if m else [1, 0, 0, 1, 20 * x, 20 * y], "kind": kind,
                "x": x, "y": y, "code": code}
        if how is not None:
            item["how"] = how
        return [item]

    def fallback(self, x, y, code, prefix, base):
        """A prefixed set draws the unprefixed art."""
        if not prefix or code in CONFIRMED_FALLBACKS:
            return
        if code in "YC" and prefix == "tropicalisland_":
            cause = "fallback:YC-tropical"
        elif code in SYMBOL_FALLBACKS:
            cause = f"fallback:{code}"
        else:
            cause = "fallback:other"
        self.hit(cause, {"base": base, "use": "unprefixed"}, (x, y), code=code)

    # ---- the grid

    def terrain(self):
        """(x, y) -> items of that cell, row by row west to east (an alternative only reorders afterwards)."""
        return {(x, y): self.cell(x, y) for y in range(self.h) for x in range(self.w)}

    def in_row_order(self, cells):
        east_first = self.alternative == "order_same_row"
        return [item for y in range(self.h)
                for x in (range(self.w - 1, -1, -1) if east_first else range(self.w)) for item in cells[x, y]]

    def cell(self, x, y):
        code = self.rows[y][x]
        if code == "J":
            if (x, y) in self.enclosed_j:
                self.hit("J_enclosed", {"enclosedJ": "transparent"}, (x, y))
            return []
        if (x, y) in self.ob:
            sea = [self.ocean(x, y, code)]
            if code == "E" and code not in self.changed:
                return sea + self.fence(x, y, code)
            if not self.owns(code) and code not in self.changed:
                self.others.append((x, y, code))
            return sea
        if code in self.changed:
            return []
        if not self.owns(code):
            self.others.append((x, y, code))
            return []
        if code == ".":
            return []
        if code == "D":
            self.no_d(x, y)
            return []
        if code in HIDDEN:
            self.hit("empty_art", {"draw": "none", "codes": [code]}, (x, y))
            return []
        if code in CUSTOM:
            self.hit(f"tile3d:{code}", {"name": CUSTOM[code], "offset": [0, 0]}, (x, y), code=code)
            return self.item(x, y, code, CUSTOM[code], None, "custom")
        if code == "a":
            return self.rope(x, y)
        if code == "b":
            return self.track(x, y)
        if code == "W":
            return self.water(x, y)
        if code in "NE":
            return self.fence(x, y, code)
        if code in "Sq":
            return self.snow(x, y, code)
        return self.named(x, y, code)

    def ocean(self, x, y, code):
        self.hit("ob_sea", {"ocean": OCEAN}, (x, y))
        if self.palette[0]["prefix"] in self.index["tinted"]:
            self.hit("ob_tinted", {"ocean": OCEAN}, (x, y))
        if not self.island:
            self.hit("ob_nonisland", {"ocean": OCEAN}, (x, y))
        return {"name": "__ocean__", "fill": list(OCEAN), "m": [1, 0, 0, 1, 20 * x, 20 * y], "kind": "ocean",
                "x": x, "y": y, "code": code}

    def no_d(self, x, y):
        prefix, theme = self.prefix(x, y), self.theme(x, y)
        if not prefix:
            cause = "D_default"
        elif prefix in SCREENED_D_SETS:
            return
        elif theme.startswith("Mortuary") or theme in UNSCREENED_CN_THEMES:
            cause = "D_cn_unscreened"
        else:
            cause = "D_prefixed_other"
        self.hit(cause, {"draw": "none", "codes": ["D"]}, (x, y))

    def base(self, x, y, code):
        """BaseExportName of code, or None after blocking the map when tiles.csv gives it none."""
        base = self.models.get(code, "")
        if base and base != "custom":
            return base
        reason = f"No art for {code!r} at ({x}, {y}): tiles.csv gives it no BaseExportName"
        _block(self.scene, "missing-art", reason, code=code, name=None, cells=[[x, y]])
        return None

    def named(self, x, y, code):
        prefix, base = self.prefix(x, y), self.base(x, y, code)
        if base is None:
            return []
        own = f"{prefix}{base}_mid_1"
        if own in self.index["names"]:
            name, how, source = own, "own", prefix
        else:
            name, how, source = f"{base}_mid_1", "unprefixed" if prefix else "own", ""
            self.fallback(x, y, code, prefix, base)
        variants = self.vocab(source, base).get("mid", [])
        if len(variants) > 1 and 1 in variants:
            # Grouped by the drawn art's set, not the cell's: borrowing the same unprefixed art is the same guess,
            # so one approval covers every set that borrows it.
            self.hit("fence_variant_bot", {"base": base, "use": "mid_1", "variants": variants}, (x, y), prefix=source)
        return self.item(x, y, code, name, how, "tile")

    def rope(self, x, y):
        prefix, names = self.prefix(x, y), self.index["names"]
        self.hit("rope_rule", {"pole": "every", "horizontal": "east", "vertical": "north"}, (x, y))
        pieces = ["pole"]
        if x + 1 < self.w and self.rows[y][x + 1] == "a":
            pieces.append("horizontal")
        if y > 0 and self.rows[y - 1][x] == "a":
            pieces.append("vertical")
        items = []
        for piece in pieces:
            own = f"{prefix}rope_fence_{piece}"
            if own in names or not prefix:
                name, how = own, "own"
            else:
                name, how = f"rope_fence_{piece}", "unprefixed"
                self.fallback(x, y, "a", prefix, "rope_fence")
            items += self.item(x, y, "a", name, how, "rope")
        return items

    def track(self, x, y):
        def on(dx, dy):
            nx, ny = x + dx, y + dy
            return 0 <= nx < self.w and 0 <= ny < self.h and self.rows[ny][nx] == "b"

        up, down, left, right = on(0, -1), on(0, 1), on(-1, 0), on(1, 0)
        if (left or right) and not (up or down):
            name, turn = "default_track_straight", 0
        elif (up or down) and not (left or right):
            name, turn = "default_track_straight", 90
        else:
            name = "default_track_corner"
            turn = 0 if left and up else 90 if right and up else 180 if right and down else 270
        if self.prefix(x, y) != "hub_":
            self.hit("track_nonhub", {"use": "default_track", "rotation": "by-neighbours"}, (x, y))
        a, b, c, d, tx, ty = ROT[turn]
        return self.item(x, y, "b", name, None, "track", [a, b, c, d, tx + 20 * x, ty + 20 * y])

    def water(self, x, y):
        prefix, base = self.prefix(x, y), self.base(x, y, "W")
        if base is None:
            return []
        own = not prefix or bool(self.vocab(prefix, base))
        source = prefix if own else ""
        if not own:
            self.fallback(x, y, "W", prefix, base)

        def pick(same):
            suffix = self.suffix(x, y, "W", same)
            vocab = self.vocab(source, base)
            for candidate in (suffix, *nearest_suffixes(suffix)):
                if candidate in vocab:
                    name = f"{source}{base}_{candidate}_{vocab[candidate][0]}"
                    return name, ("own" if own else "unprefixed") if candidate == suffix else "nearest", suffix
            return f"{source}{base}_{suffix}_1", "own" if own else "unprefixed", suffix

        name, how, suffix = pick(ALL_SIDES)
        if how == "nearest":
            self.hit("water_missing_suffix", {"missing": suffix, "use": name}, (x, y))
        sides = [side for side, on in (("left", x == 0), ("right", x == self.w - 1)) if on]
        for side in sides:
            self.hit("water_edge_lr", SAME, (x, y), group=side)
        if sides and self.alternative == "water_edge_lr":
            name, how, _ = pick(ALL_SIDES - {"L", "R"})
        return self.item(x, y, "W", name, how, "conn")

    def snow(self, x, y, code):
        prefix, base = self.prefix(x, y), self.base(x, y, code)
        if base is None:
            return []
        own = not prefix or bool(self.vocab(prefix, base))
        if not own:
            self.fallback(x, y, code, prefix, base)
        suffix = self.suffix(x, y, code)
        name, found, _ = self.connected(prefix if own else "", base, suffix)
        if found == "mid":
            self.hit("conn_missing_suffix", {"code": code, "missing": suffix, "use": name}, (x, y))
        for side in self.touched(x, y):
            self.hit("edge_unlisted", SAME, (x, y), group=f"{code}:{SIDES[side]}")
        return self.item(x, y, code, name, self.how(own, found), "conn")

    def fence(self, x, y, code):
        prefix, base = self.prefix(x, y), self.base(x, y, code)
        if base is None:
            return []
        vocab = self.vocab(prefix, base)
        if code == "E" and not vocab:
            # A set without solid-fence art draws the default fence, by the same fence rules as N.
            self.hit("E_default_noart", {"base": DEFAULT_FENCE, "use": "unprefixed"}, (x, y))
            own, source, base = False, "", DEFAULT_FENCE
        elif code == "E" and set(vocab) == {"mid"}:
            name = f"{prefix}{base}_mid_{vocab['mid'][0]}"
            self.hit("E_midonly", {"use": name}, (x, y))
            return self.item(x, y, code, name, "own" if self.suffix(x, y, code) == "mid" else "set-mid", "conn")
        else:
            own = not prefix or bool(vocab)
            source = prefix if own else ""
            if not own:
                self.fallback(x, y, code, prefix, base)
        vocab = self.vocab(source, base)
        self.hit("fence_blob", {"connect": "blob8"}, (x, y))
        suffix = self.suffix(x, y, code)
        name, found, number = self.connected(source, base, suffix)
        mid_vs_bot = found == "mid" and "bot" in vocab
        if found == "mid":
            self.hit("fence_missing_mid", {"use": "set-mid"}, (x, y))
            if mid_vs_bot:
                self.hit("fence_mid_vs_bot", {"base": base, "use": f"mid_{number}"}, (x, y))
        picked = suffix if found == "exact" else "mid" if found == "mid" else None
        # fence_variant_bot is grouped by the drawn art's set (source), like the general terrain case.
        if picked is not None and len(vocab[picked]) > 1:
            self.hit("fence_variant_bot", {"base": base, "use": f"{picked}_{number}", "variants": vocab[picked]},
                     (x, y), prefix=source)
        elif found == "exact" and code == "N" and source in VARIANT_SETS and suffix in ("topbot", "top", "bot"):
            self.hit("fence_variant_bot", {"base": base, "use": f"{suffix}_{number}", "against": "bot_3"}, (x, y),
                     prefix=source)
        if code == "E" and suffix == "bot" and "bot" in vocab and 1 not in vocab["bot"]:
            self.hit("E_typo_bot1", {"missing": "bot_1", "use": name}, (x, y))
        same = self.fence_edges(x, y, code, source, base)
        if same is not None:
            name, found, _ = self.connected(source, base, self.suffix(x, y, code, same))
        if mid_vs_bot and self.alternative == "fence_mid_vs_bot":
            name, found = f"{source}{base}_bot_{vocab['bot'][0]}", "exact"
        return self.item(x, y, code, name, self.how(own, found), "conn")

    def fence_edges(self, x, y, code, source, base):
        """Record how the grid edge decided this fence; the outside sides to treat as the same cell under the
        active edge alternative, or None."""
        touched = self.touched(x, y)
        if not touched:
            return None

        def name(same):
            return self.connected(source, base, self.suffix(x, y, code, same))[0]

        everything = {name(same) for same in _subsets((), "TBLR")}
        alone = not any(0 <= nx < self.w and 0 <= ny < self.h and self.rows[ny][nx] == code
                        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
        if len(everything) > 1 and alone:
            self.hit("fence_edge_isolated", SAME, (x, y))
            return ALL_SIDES - set(touched) if self.alternative == "fence_edge_isolated" else None
        same = None
        if len({name(s) for s in _subsets("LR", "TB")}) > 1:
            usual = name(ALL_SIDES)
            sides = [side for side in "TB" if name(ALL_SIDES - {side}) != usual] or ["T", "B"]
            for side in sides:
                self.hit("fence_edge_tb", SAME, (x, y), group=SIDES[side])
            if self.alternative == "fence_edge_tb":
                same = ALL_SIDES - set(sides)
        if len({name(s) for s in _subsets("TB", "LR")}) > 1:
            self.hit("fence_edge_lr", SAME, (x, y))
        return same

    # ---- the whole scene

    def floor(self):
        rows = []
        for y in range(self.h):
            line = ""
            for x in range(self.w):
                digit = str(self.zone_of(x, y))
                if self.rows[y][x] == "J":
                    line += digit if self.alternative == "J_enclosed" and (x, y) in self.enclosed_j else "x"
                else:
                    line += "o" if (x, y) in self.ob else digit
            rows.append(line)
        return rows

    def regressions(self, previous):
        if previous is None or previous.get("map") != self.scene["map"]:
            return

        def key(item):
            piece = item["name"].rsplit("_", 1)[-1] if item["kind"] == "rope" else None
            return item["x"], item["y"], item["code"], item["kind"], piece

        before = {key(item): item for item in previous.get("items", []) if "how" in item}
        # Row by row west to east whatever the drawing order, so an alternative scene records the same hits.
        for item in sorted(self.scene["items"], key=lambda item: (item["y"], item["x"])):
            old = before.get(key(item)) if "how" in item else None
            if old is not None and old["how"] == "own" and item["how"] != "own":
                self.hit("fallback_regressed", {"code": item["code"], "from": old["name"], "to": item["name"]},
                         (item["x"], item["y"]))

    def finish(self, previous):
        scene = self.scene
        scene["floor"] = self.floor()
        self.regressions(previous)
        if scene["items"]:
            self.hit("order_same_row", {"order": "west-to-east"})
        if any(ch in "01234" for line in scene["floor"] for ch in line):
            self.hit("checker_pm1", {"dark": "round(bg*242/255)"})
        if self.w == 17:
            self.hit("frame_17x33", {"frame": "as-is"})
        if self.zone is not None:
            self.hit("LS_zone_map", {"0": "LocationTheme", "k": "TileTheme{k}"})
            self.hit("LS_zone_colour", {"floor": "zone theme", "water": "zone tile set"})
        scene["names"] = sorted({item["name"] for item in scene["items"] if "fill" not in item})
