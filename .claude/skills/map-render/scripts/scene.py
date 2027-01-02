"""Build one event's scene: the names to draw, their matrices and order, the floor, the palette and the hits.

A scene is the neutral input of the compositor (exchange format in the plan). Every rule that picks a name, a
position or a way to treat a cell records a hit (cause, group, decision) on the cells it decided, so the approval
gate can find them. A hit's decision is the value the rule actually chose; its group follows the cause's unit in
references/rules.json. The fence and variant rules record no hit where the names they choose between draw the same.

The terrain rules cover named tiles, connected tiles (water, fences, snow, ice), tracks, rope, 3D tiles, cells that
draw nothing, the out-of-bounds sea, the floor and the palette. They leave the codes they do not own (objectives,
spawns, mode markers, '(' and the payload track) in _Builder.others for the object rules.
"""
import argparse
import itertools
import json
import math
import re
import sys
from collections import defaultdict
from functools import cache
from pathlib import Path
from typing import NamedTuple

from approvals import decision_fingerprint
from layout import TERRAIN, GameData
from rules import load_rules
from sc2 import empty_exports, export_frames

OCEAN = [31, 151, 223]
# One fixed frame per multi-frame name (spec 2 "여러 프레임 요소"); every other name draws frame 0.
FRAMES = {"bouncer_tile_mid_1": 6, "iceisland_fragile_mid_1": 5, "snowtel_fragile_mid_1": 3}
SCENE_ALTERNATIVES = frozenset({"water_edge_lr", "fence_edge_tb", "fence_edge_isolated", "fence_mid_vs_bot",
                                "J_enclosed", "order_same_row", "order_obj_tile", "teleport_de", "no8:GemGrab",
                                "no8:Bounty", "no8:BrawlBall", "cooking_wok"})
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
# Causes the object, metadata and frame rules can record.
OBJECT_CAUSES = frozenset({
    "spawn_trio", "spawn_ffa", "spawn_pve", "sd6", "box4_trio", "respawn67_unscreened", "gem_5v5", "hotzone", "hotzone_2v2",
    "heist_safe", "paintball_ball", "superhockey_puck", "twin_objective", "cooking_wok", "counterlight", "mechavan_track", "spawn_hunter", "no8:GemGrab", "no8:Bounty", "no8:BrawlBall", "ball_5v5", "volley",
    "goal_art_unscreened", "goal_pos_ambiguous", "goal_mode_unscreened", "ctf", "payload", "mode_obj", "Q", "teleport_cf", "teleport_de",
    "springboard", "healing", "meta_t", "meta_c", "unknown_symbol", "unknown_metadata", "multiframe", "order_obj_tile",
})

CUSTOM = {"w": "speedup_tile", "z": "slowdown_tile", "x": "poison_tile", "v": "damage_tile"}
HIDDEN = frozenset("ÈÉÊËV")  # no 2D art
NOT_NAMED = HIDDEN | CUSTOM.keys() | frozenset(".JDab(")  # terrain codes that draw no art of their BaseExportName
SYMBOL_FALLBACKS = frozenset("NTBaYC")  # fallback:{code}; W, I and o fall back on screen evidence (no cause)
CONFIRMED_FALLBACKS = frozenset("WIo")
SCREENED_D_SETS = frozenset({"iceisland_", "puzzleworld_", "snowtel_", "loveswamp_", "tropicalisland_"})
UNSCREENED_CN_THEMES = frozenset({"Mine", "MineTrainTracks"})  # plus every theme whose name starts with Mortuary
VARIANT_SETS = frozenset({"snowtel_", "iceisland_"})  # horizontal fence pieces: {suffix}_1 or bot_3 (classify)
DEFAULT_FENCE = "fence_tile"
# (tile set, base) of the drawn fences whose missing suffix a lossless screen showed as mid, not bot.
SCREENED_MID_FENCES = frozenset({("tropicalisland_", "indestructible_fence_tile"),  # screen 20
                                 ("puzzleworld_", "fence_tile")})                   # screen 24
ROT = {0: (1, 0, 0, 1, 0, 0), 90: (0, 1, -1, 0, 20, 0), 180: (-1, 0, 0, -1, 20, 20), 270: (0, -1, 1, 0, 0, 20)}
SIDES = {"T": "top", "B": "bottom", "L": "left", "R": "right"}
ALL_SIDES = frozenset(SIDES)
VARIANT = re.compile(r"([a-z0-9]+)_(\d+)")
WATER_MID = "water_tile_mid_1"
NO_INDEX = 0xFFFF
IDENTITY_MATRIX, IDENTITY_COLOUR = (1, 0, 0, 1, 0, 0), (255, 255, 255, 255, 0, 0, 0)
IDENTITY_RGB = (255, 255, 255, 0, 0, 0)
SAME = {"outside": "same"}

# ---- objects. Positions are units (a cell is 20) from the cell's top-left corner, or from the grid's when absolute.

SPAWN_TEAM, SPAWN_ENEMY, SPAWN_NEUTRAL = "icon_hud_spawn_team", "icon_hud_spawn_enemy", "icon_hud_spawn_neutral"
SHOWDOWN_LETTER = {"Showdown": "1", "DuoShowdown": "2", "TrioShowdown": "3"}
FFA_MODES = frozenset({"Takedown", "Extraction", "DeathmatchFFA", "LoadedShowdown", "LoadedDuoShowdown",
                       "LargeShowdown", "LargeShowdownDuo"})
LOADED_SHOWDOWN_MODES = frozenset({"LoadedShowdown", "LoadedDuoShowdown"})  # whose maps hold the solo, duo and trio '3's
PVE_MODES = frozenset({"BigGame", "BossFight", "MegaBoss", "MegaBoss2P", "MegaBoss5P", "MegaBoss20P", "RoboRumble", "CoopCooking",
                       "MechaVan"})
LARGE_SHOWDOWN_MODES = frozenset({"LargeShowdown", "LargeShowdownDuo"})
UNSCREENED_RESPAWN_MODES = frozenset({"GemGrab2v2", "VolleyBrawl", "PaintBall", "Deathmatch5v5", "SuperHockey"})
MODE_MARKERS = frozenset("g5<>+-9!?(")
TRACK_MODES = frozenset({"Payload", "MechaVan"})  # whose 'b' track and '8' cart are one plan, not terrain
COOKING_MODES = frozenset({"Cooking", "CoopCooking"})

NEXT_CELL = (20, 20)  # teleports, springboards and healing pads are 2x2 art on the next cell
TELEPORTS = dict(zip("cdef", ("teleport_1", "teleport_2", "teleport_3", "teleport_4")))
SWAPPED_TELEPORTS = {"d": "e", "e": "d"}
SPRINGBOARDS = {code: f"springboard_{way}" for code, way in zip("KUHPLOGZ", (
    "up", "top_right", "right", "bottom_right", "down", "bottom_left", "left", "top_left"))}
HEALING = "healing_tile"
PADS = TELEPORTS.keys() | SPRINGBOARDS.keys() | {"y"}  # drawn in the row of their cell (screen 24), not above all tiles


class Objective(NamedTuple):
    """What '8' draws in a mode: the theme column's name (or name when it is empty), or the fixed name.

    footprint is the cells the '8' marks, from its own as the top-left one; offset puts the art in their middle when
    the art is drawn around its origin (holes and safes), or on the corner when it is drawn from its top-left.
    """
    column: str | None
    name: str | None
    offset: tuple[int, int]
    cause: str | None
    footprint: tuple[int, int] = (1, 1)

    def art(self, theme_row):
        return (self.column and theme_row.get(self.column)) or self.name or ""


HOLE, BALL, SAFE = (f"MapPreview{part}ExportName" for part in ("GemGrabSpawnHole", "Ball", "Safe"))
GOAL1, GOAL2 = "MapPreviewGoal1ExportName", "MapPreviewGoal2ExportName"  # red, blue
BRAWL_BALL = "icon_hud_brawl_ball"
OBJECTIVES = {
    "GemGrab": Objective(HOLE, "spawn_hole", (10, 10), None),
    "GemGrab5v5": Objective(HOLE, "spawn_hole", (20, 20), "gem_5v5", (2, 2)),  # its '8's pair as (W-2-x, H-2-y)
    "Bounty": Objective(None, "icon_hud_bounty", (0, 0), None),
    "BrawlBall": Objective(BALL, BRAWL_BALL, (0, 0), None),
    "BrawlBall5v5": Objective(BALL, BRAWL_BALL, (0, 0), None),
    "AirHockey": Objective(BALL, BRAWL_BALL, (0, 0), None),
    "SuperHockey": Objective(BALL, BRAWL_BALL, (0, 0), "superhockey_puck"),
    "KingOfHill": Objective(None, "icon_hotzone", (10, -2), "hotzone"),
    "KingOfHill2v2": Objective(None, "icon_hotzone", (10, -2), "hotzone_2v2"),
    "Heist": Objective(SAFE, "heist_safe", (10, 10), "heist_safe"),
    "PaintBall": Objective(BALL, None, (0, 0), "paintball_ball"),
    # Modes without a screen that play as a screened one, whose object they take (twin_objective).
    "GemGrab2v2": Objective(HOLE, "spawn_hole", (10, 10), "twin_objective"),
    "BrawlBall2v2": Objective(BALL, BRAWL_BALL, (0, 0), "twin_objective"),
    "BrawlBallV2": Objective(BALL, BRAWL_BALL, (0, 0), "twin_objective"),
    "AirHockey2v2": Objective(BALL, BRAWL_BALL, (0, 0), "twin_objective"),
}
NO8 = {"GemGrab": "no8:GemGrab", "GemGrab5v5": "no8:GemGrab", "Bounty": "no8:Bounty",
       "BrawlBall": "no8:BrawlBall", "BrawlBallV2": "no8:BrawlBall", "AirHockey": "no8:BrawlBall"}
VOLLEYBALL = "icon_hud_volleyball"
CENTRE_BALL_5V5 = (BRAWL_BALL, 590, 590)
GOALS_3V3 = ((GOAL1, 120, 40), (GOAL2, 120, 600))
GOAL_SIZE_3V3 = (21, 33)  # the only grid the 3v3 positions were measured on
GOALS_5V5 = ((GOAL2, 260, 420), (GOAL1, 920, 420))
GOAL_SPOTS = {"BrawlBall": GOALS_3V3, "AirHockey": GOALS_3V3, "SuperHockey": GOALS_3V3, "BrawlBall2v2": GOALS_3V3,
              "BrawlBallV2": GOALS_3V3, "AirHockey2v2": GOALS_3V3, "BrawlBall5v5": GOALS_5V5, "AirHockey5v5": GOALS_5V5}
# Goals drawn as those of Brawl Ball and Brawl Hockey, without a screen of their own.
UNSCREENED_GOAL_MODES = frozenset({"SuperHockey", "BrawlBall2v2", "BrawlBallV2", "AirHockey2v2", "AirHockey5v5"})
BASKET_SIZE = (21, 33)
BASKET_COURT = (("basketball_line_blue", 0, 330), ("basketball_hoop_blue", 20, 330), ("icon_hud_basketball", 200, 330),
                ("basketball_hoop_red", 400, 330), ("basketball_line_red", 420, 330))

TRACK_TURNS = {"straight": (0, 90), "corner": (0, 90, 180, 270)}
CAP_TURN = {(1, 0): 0, (0, 1): 90, (-1, 0): 180, (0, -1): 270}  # by the direction of the only neighbour
END_CAP = {"blue": "payload_track_end_cap_blue_mortuary", "red": "payload_track_end_cap_red"}
CART = {team: f"payload_track_cart_{team}" for team in ("blue", "red")}
# The one decision of every payload map: nothing in it depends on the map.
PAYLOAD = {"track": {team: [f"payload_track_{shape}_{team}" for shape in TRACK_TURNS] for team in ("blue", "red")},
           "endCap": END_CAP, "endCapTurn0": "neighbour east", "cart": CART, "cartOffset": [0, 0],
           "team": "per track: blue when the '8' at its end is nearer a '1', red when nearer a '2' (Manhattan)"}
MECHAVAN_TRACK = {shape: f"mechavan_track_{shape}" for shape in TRACK_TURNS}
# The one decision of every MechaVan map, as PAYLOAD: one track and no team colour.
MECHAVAN = {"track": list(MECHAVAN_TRACK.values()), "start": "mechavan_track_start", "end": "mechavan_track_end",
            "endTurn0": "neighbour east", "startAt": "the end beside the '8'", "cart": "mechavan_track_cart",
            "cartOffset": [0, 0], "cartTurn": 0}
NOT_ONE_TRACK = "not one track"
# Cooking: the '8' with metadata id 0 is on the '1' side and id 1 on the '2' side in every 70.648 map. The art named
# blue draws a red wok and the one named red a blue wok, so the candidate gives each side the wok of its ring's colour
# (as a Brawl Ball goal has the colour of the team beside it) and the alternative goes by the names.
WOKS = {0: "icon_cooking_wok_red", 1: "icon_cooking_wok_blue"}
WOKS_BY_NAME = {0: "icon_cooking_wok_blue", 1: "icon_cooking_wok_red"}
WOK_OFFSET = (10, 10)  # the wok is drawn around its origin
COOKING = {"byMetadataId": {str(key): name for key, name in WOKS.items()}, "offset": list(WOK_OFFSET)}
COUNTERLIGHT_TREES = {0: "default_xmas_tree_A_blue", 1: "default_xmas_tree_B_blue"}
COUNTERLIGHT = {"byMetadataId": {str(k): v for k, v in COUNTERLIGHT_TREES.items()},
                "offset": [10, 10], "omit": ["6", "7", "8"]}
HUNTER = {"1": SPAWN_TEAM, "2": SPAWN_ENEMY, "offset": [0, 0]}
NOT_ONE_PATH, NOT_ONE_8, TIED_8, STRAY_8 = (
    "not one path", "not exactly one '8' at its ends", "its '8' is as near to '1' as to '2'", "no track end beside it")
METADATA_CAUSES = {"t": "meta_t", "c": "meta_c"}


@cache
def _rules():
    return load_rules()


def library_index(library: dict) -> dict:
    """{"names", "frames", "empty", "tinted", "same_art"} of a decoded library.

    tinted holds the prefix p of every {p}water_tile_mid_1 that draws through a colour transform whose RGB is not
    the identity (mul ≠ 255 or add ≠ 0) in any frame. same_art(names) is whether all the names draw the same.
    """
    names = set(library["exports"])
    tinted = {name[:-len(WATER_MID)] for name in names
              if name.endswith(WATER_MID) and _tinted(library, library["exports"][name])}
    return {"names": names, "frames": export_frames(library), "empty": set(empty_exports(library)), "tinted": tinted,
            "same_art": _Drawings(library).same}


class _Drawings:
    """What names draw: the tree of shapes and movie clips under them, without their names and object ids.

    Two trees that differ anywhere count as different art, even when their pixels would agree: what is taken for the
    same is not reviewed. Only the names that are asked for are worked out, each object once.
    """

    def __init__(self, library):
        self.library = library
        self.numbers = {}  # tree -> its number
        self.objects = {}  # object id -> the number of its tree

    def same(self, names):
        return len({self.name(name) for name in names}) == 1

    def name(self, name):
        oid = self.library["exports"].get(name)
        return name if oid is None else self.object(str(oid))  # a missing name is the same only as itself

    def object(self, oid):
        if oid not in self.objects:
            tree = self.tree(oid)
            self.objects[oid] = self.numbers.setdefault(tree, len(self.numbers))
        return self.objects[oid]

    def tree(self, oid):
        shape, movie = self.library["shapes"].get(oid), self.library["movies"].get(oid)
        if shape is not None:
            return "shape", tuple((command["tex"], tuple(map(tuple, command["v"]))) for command in shape)
        if movie is not None:
            return "clip", tuple(self.frames(movie))
        return "object", oid  # a text field has no decoded content: it is the same only as itself

    def frames(self, movie):
        bank, blend, at = self.library["banks"][movie["bank"]], movie["blend"], movie["feo"]
        for count in movie["counts"]:
            elements = []
            for _ in range(count):
                child, matrix, colour = self.library["fe"][at:at + 3]
                elements.append((self.object(str(movie["children"][child])),
                                 IDENTITY_MATRIX if matrix == NO_INDEX else tuple(bank["matrices"][matrix]),
                                 IDENTITY_COLOUR if colour == NO_INDEX else tuple(bank["colors"][colour]),
                                 blend[child] if child < len(blend) else 0))
                at += 3
            yield tuple(elements)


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


SUFFIXES = frozenset(blob(*around) for around in itertools.product((False, True), repeat=8))


def track_shape(up, down, left, right):
    """("straight" | "corner", turn) of a track cell from which of its four neighbours are track."""
    if (left or right) and not (up or down):
        return "straight", 0
    if (up or down) and not (left or right):
        return "straight", 90
    return "corner", 0 if left and up else 90 if right and up else 180 if right and down else 270


def moved(turn, x, y):
    """Matrix of a 20x20 art turned in place and moved to the units (x, y)."""
    a, b, c, d, tx, ty = ROT[turn]
    return [a, b, c, d, tx + x, ty + y]


class _Art:
    """The library's names as the naming rules look them up. The scene and placeables() share these lookups."""

    def __init__(self, names):
        self.names = names
        self.vocabs = {}

    def vocab(self, prefix, base):
        """suffix -> sorted variant numbers of the names {prefix}{base}_{suffix}_{n}."""
        key = (prefix, base)
        if key not in self.vocabs:
            start, found = f"{prefix}{base}_", defaultdict(list)
            for name in self.names:
                if name.startswith(start):
                    match = VARIANT.fullmatch(name[len(start):])
                    if match:
                        found[match.group(1)].append(int(match.group(2)))
            self.vocabs[key] = {suffix: sorted(numbers) for suffix, numbers in found.items()}
        return self.vocabs[key]

    def connected(self, code, prefix, base):
        """(own, source prefix, base) of the art a connected tile draws from."""
        has = bool(self.vocab(prefix, base))
        if code == "E" and not has:
            return False, "", DEFAULT_FENCE  # a set without solid-fence art draws the default fence
        own = not prefix or has
        return own, prefix if own else "", base

    def mid(self, prefix, base):
        """(name, how, source prefix) of a tile that does not connect."""
        own = f"{prefix}{base}_mid_1"
        if own in self.names:
            return own, "own", prefix
        return f"{base}_mid_1", "unprefixed" if prefix else "own", ""

    def rope(self, prefix, piece):
        """(name, how) of a rope fence piece."""
        own = f"{prefix}rope_fence_{piece}"
        if own in self.names or not prefix:
            return own, "own"
        return f"rope_fence_{piece}", "unprefixed"


def normalize(text: str) -> str:
    return "".join(ch for ch in text.casefold() if ch.isalnum())


def event_from_data(data: GameData, event_id: int) -> dict:
    """The {"id", "modeId", "mapName"} the service would register for an event row; KeyError without the row."""
    mode = data.locations[event_id]["GameModeVariation"]
    return {"id": event_id, "modeId": int(data.variants[mode]["Variation"]), "mapName": data.display_name(event_id)}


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

    alternative is one of SCENE_ALTERNATIVES: it changes only what that cause's rule draws, also on cells that record
    no hit because the choices draw the same or a screen settled them; the hits stay the candidate's, so a candidate
    scene and its alternative scene have the same hit keys and cells.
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
    _service_checks(scene, layout, event, previous)
    _set_checks(scene, index)
    builder = _Builder(scene, layout, data, index, zone, alternative)
    cells = builder.terrain()
    builder.objects(cells)
    builder.metadata(layout)
    scene["items"] = builder.in_order(cells)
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


def _service_checks(scene, layout, event, previous):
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


def _set_checks(scene, index):
    """A tile set the map uses but the library has no name of is a renamed or removed set, not a set that borrows."""
    for entry in scene["palette"]:
        prefix = entry["prefix"]
        if prefix and not any(name.startswith(prefix) for name in index["names"]):
            _block(scene, "missing-art", f"No art for tile set {prefix!r} of theme {entry['theme']}: no name in the "
                                         "library starts with it", code=None, name=None, cells=[], tileSet=prefix)


def _subsets(fixed, vary):
    return [frozenset(fixed) | frozenset(c) for k in range(len(vary) + 1) for c in itertools.combinations(vary, k)]


class _Builder:
    def __init__(self, scene, layout, data, index, zone, alternative):
        self.scene, self.index, self.zone, self.alternative = scene, index, zone, alternative
        self.rows = layout["rows"]
        self.w, self.h = len(self.rows[0]), len(self.rows)
        self.mode, self.id = layout["mode"], layout["id"]
        variant = data.variants.get(self.mode, {})
        self.team_count, self.team_size = int(variant.get("TeamCount") or 0), variant.get("TeamSize") or ""
        self.models = data.tile_models
        self.art = _Art(index["names"])
        self.changed = frozenset(data.changed_terrain)  # their layout changed-tile issue already blocks the map
        self.palette = scene["palette"]
        self.theme_row = data.themes[self.palette[0]["theme"]]
        self.island = self.theme_row.get("Island", "").lower() == "true"
        self.ob = {(o["x"], o["y"]) for o in layout["objects"] if o["kind"] == "out-of-bounds"}
        self.enclosed_j = self._enclosed_j()
        self.marker_ids = {(o["x"], o["y"]): o.get("markerId") for o in layout["objects"] if o["kind"] == "marker"}
        self.others = []  # (x, y, code) of cells the terrain rules do not own, row by row
        self.object_items, self.goal_items = [], []
        self.left_out = []  # objects the active alternative does not draw

    # ---- cells and sets

    def zone_of(self, x, y):
        return int(self.zone[y][x]) if self.zone else 0

    def prefix(self, x, y):
        return self.palette[self.zone_of(x, y)]["prefix"]

    def theme(self, x, y):
        return self.palette[self.zone_of(x, y)]["theme"]

    def owns(self, code):
        return code in TERRAIN and code != "(" and not (code == "b" and self.mode in TRACK_MODES)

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

    def connected(self, prefix, base, suffix):
        """(name, "exact" | "mid" | None, variant) of a connected tile; a missing suffix takes the set's mid."""
        vocab = self.art.vocab(prefix, base)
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

    def same_art(self, names):
        """Whether the names draw the same, so that choosing between them is nothing to review."""
        return self.index["same_art"](names)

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

    def item(self, x, y, code, name, how, kind, m=None, column=None):
        """The drawn item, or nothing when the name is missing (blocks the map) or draws nothing (empty_art).

        column is the theme column the name was read from; a multi-frame name draws its one fixed frame.
        """
        if name not in self.index["names"]:
            for entry in self.scene["blocked"]:
                same = (entry["kind"], entry.get("name"), entry.get("code"), entry.get("column"))
                if same == ("missing-art", name, code, column):
                    entry["cells"].append([x, y])
                    return []
            if column is None:
                what = name
            elif name and not self.theme_row.get(column):
                what = f"theme column {column} is empty, so the default name {name!r} was used, which"
            else:
                what = f"theme column {column} names {name!r}, which"
            entry = {"kind": "missing-art", "code": code, "name": name, "cells": [[x, y]],
                     "reason": f"No art for {code!r} at ({x}, {y}): {what} is not in the library"}
            self.scene["blocked"].append(entry if column is None else {**entry, "column": column})
            return []
        if name in self.index["empty"]:
            self.hit("empty_art", {"draw": "none", "codes": [code], "name": name}, (x, y))
            return []
        item = {"name": name, "m": list(m) if m else [1, 0, 0, 1, 20 * x, 20 * y], "kind": kind,
                "x": x, "y": y, "code": code}
        if how is not None:
            item["how"] = how
        if self.index["frames"][name] > 1:
            item["frame"] = FRAMES.get(name, 0)
            self.hit("multiframe", {"name": name, "frame": item["frame"]}, (x, y))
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

    def in_order(self, cells):
        """The terrain and the pads row by row, then the other objects row by row, then the goals."""
        objects = sorted((item for item in self.object_items if item not in self.left_out),
                         key=lambda item: (item["y"], item["x"]))
        if self.alternative == "order_obj_tile":
            for item in objects:
                cells[item["x"], item["y"]] = cells[item["x"], item["y"]] + [item]
            objects = []
        return self.in_row_order(cells) + objects + self.goal_items

    def cell(self, x, y):
        code = self.rows[y][x]
        if code == "J":
            if (x, y) in self.enclosed_j:
                # an island's J that is also ob leaves a hole in the sea: a choice of its own
                self.hit("J_enclosed", {"enclosedJ": "transparent", "ob": True} if (x, y) in self.ob
                         else {"enclosedJ": "transparent"}, (x, y))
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
        name, how, source = self.art.mid(prefix, base)
        if source != prefix:
            self.fallback(x, y, code, prefix, base)
        variants = self.art.vocab(source, base).get("mid", [])
        if len(variants) > 1 and 1 in variants and not self.same_art(f"{source}{base}_mid_{n}" for n in variants):
            # Grouped by the drawn art's set, not the cell's: borrowing the same unprefixed art is the same guess,
            # so one approval covers every set that borrows it.
            self.hit("fence_variant_bot", {"base": base, "use": "mid_1", "variants": variants}, (x, y), prefix=source)
        return self.item(x, y, code, name, how, "tile")

    def rope(self, x, y):
        prefix = self.prefix(x, y)
        self.hit("rope_rule", {"pole": "every", "horizontal": "east", "vertical": "north"}, (x, y))
        pieces = ["pole"]
        if x + 1 < self.w and self.rows[y][x + 1] == "a":
            pieces.append("horizontal")
        if y > 0 and self.rows[y - 1][x] == "a":
            pieces.append("vertical")
        items = []
        for piece in pieces:
            name, how = self.art.rope(prefix, piece)
            if how == "unprefixed":
                self.fallback(x, y, "a", prefix, "rope_fence")
            items += self.item(x, y, "a", name, how, "rope")
        return items

    def track(self, x, y):
        def on(dx, dy):
            nx, ny = x + dx, y + dy
            return 0 <= nx < self.w and 0 <= ny < self.h and self.rows[ny][nx] == "b"

        shape, turn = track_shape(on(0, -1), on(0, 1), on(-1, 0), on(1, 0))
        if self.prefix(x, y) != "hub_":
            self.hit("track_nonhub", {"use": "default_track", "rotation": "by-neighbours"}, (x, y))
        return self.item(x, y, "b", f"default_track_{shape}", None, "track", moved(turn, 20 * x, 20 * y))

    def water(self, x, y):
        prefix, base = self.prefix(x, y), self.base(x, y, "W")
        if base is None:
            return []
        own, source, base = self.art.connected("W", prefix, base)  # W falls back without a cause (screens)

        def pick(same):
            suffix = self.suffix(x, y, "W", same)
            vocab = self.art.vocab(source, base)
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
        own, source, base = self.art.connected(code, prefix, base)
        if not own:
            self.fallback(x, y, code, prefix, base)
        suffix = self.suffix(x, y, code)
        name, found, _ = self.connected(source, base, suffix)
        if found == "mid":
            self.hit("conn_missing_suffix", {"code": code, "missing": suffix, "use": name}, (x, y))
        for side in self.touched(x, y):
            self.hit("edge_unlisted", SAME, (x, y), group=f"{code}:{SIDES[side]}")
        return self.item(x, y, code, name, self.how(own, found), "conn")

    def fence(self, x, y, code):
        prefix, base = self.prefix(x, y), self.base(x, y, code)
        if base is None:
            return []
        vocab = self.art.vocab(prefix, base)
        if code == "E" and set(vocab) == {"mid"}:
            name = f"{prefix}{base}_mid_{vocab['mid'][0]}"
            self.hit("E_midonly", {"use": name}, (x, y))
            return self.item(x, y, code, name, "own" if self.suffix(x, y, code) == "mid" else "set-mid", "conn")
        own, source, base = self.art.connected(code, prefix, base)
        if code == "E" and not vocab:
            # The default fence follows the same fence rules as N.
            self.hit("E_default_noart", {"base": base, "use": "unprefixed"}, (x, y))
        elif not own:
            self.fallback(x, y, code, prefix, base)
        vocab = self.art.vocab(source, base)
        self.hit("fence_blob", {"connect": "blob8"}, (x, y))
        suffix = self.suffix(x, y, code)
        name, found, number = self.connected(source, base, suffix)
        mid_vs_bot = found == "mid" and "bot" in vocab
        if found == "mid":
            self.hit("fence_missing_mid", {"use": "set-mid"}, (x, y))
            if (mid_vs_bot and (source, base) not in SCREENED_MID_FENCES
                    and not self.same_art([name, *(f"{source}{base}_bot_{n}" for n in vocab["bot"])])):
                self.hit("fence_mid_vs_bot", {"base": base, "use": f"mid_{number}"}, (x, y))
        picked = suffix if found == "exact" else "mid" if found == "mid" else None
        # fence_variant_bot is grouped by the drawn art's set (source), like the general terrain case.
        if (picked is not None and len(vocab[picked]) > 1
                and not self.same_art(f"{source}{base}_{picked}_{n}" for n in vocab[picked])):
            self.hit("fence_variant_bot", {"base": base, "use": f"{picked}_{number}", "variants": vocab[picked]},
                     (x, y), prefix=source)
        elif (found == "exact" and code == "N" and source in VARIANT_SETS and suffix in ("topbot", "top", "bot")
              and not self.same_art([name, f"{source}{base}_bot_3"])):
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
        """Record how the grid edge decided this fence; the outside sides to treat as the same cell under the active
        edge alternative, or None. A lone fence and the top and bottom edges are recorded only where the ways to
        treat the outside draw differently."""
        touched = self.touched(x, y)
        if not touched:
            return None

        def name(same):
            return self.connected(source, base, self.suffix(x, y, code, same))[0]

        everything = {name(same) for same in _subsets((), "TBLR")}
        alone = not any(0 <= nx < self.w and 0 <= ny < self.h and self.rows[ny][nx] == code
                        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
        if len(everything) > 1 and alone:
            if not self.same_art(everything):
                self.hit("fence_edge_isolated", SAME, (x, y))
            return ALL_SIDES - set(touched) if self.alternative == "fence_edge_isolated" else None
        same = None
        names = {name(s) for s in _subsets("LR", "TB")}
        if len(names) > 1:
            usual = name(ALL_SIDES)
            sides = [side for side in "TB" if name(ALL_SIDES - {side}) != usual] or ["T", "B"]
            if not self.same_art(names):
                for side in sides:
                    self.hit("fence_edge_tb", SAME, (x, y), group=SIDES[side])
            if self.alternative == "fence_edge_tb":
                same = ALL_SIDES - set(sides)
        if len({name(s) for s in _subsets("TB", "LR")}) > 1:
            self.hit("fence_edge_lr", SAME, (x, y))
        return same

    # ---- objects

    def objects(self, cells):
        """Place what the terrain rules left over. Only E is drawn on an out-of-bounds cell, so no marker there is
        drawn or recorded."""
        markers = [marker for marker in self.others if marker[:2] not in self.ob]
        self.payload = (self.payload_plan(markers) if self.mode == "Payload"
                        else self.mechavan_plan(markers) if self.mode == "MechaVan" else {})
        for x, y, code in markers:
            if code == "b":
                cells[x, y] = self.payload_item(x, y, code)
                continue
            items = self.marker(x, y, code)
            if items is None:
                self.hit("unknown_symbol", {"code": code, "mode": self.mode, "draw": "none"}, (x, y),
                         code=f"{self.mode}:{code}")
            elif code in PADS:
                cells[x, y] = cells[x, y] + items
            else:
                self.object_items += items
        self.mode_objects()
        if self.object_items or self.goal_items:
            self.hit("order_obj_tile", {"objects": "after-tiles", "pads": "in-row"})

    def object(self, x, y, code, name, offset=(0, 0), column=None):
        return self.item(x, y, code, name, None, "object", [1, 0, 0, 1, 20 * x + offset[0], 20 * y + offset[1]], column)

    def absolute(self, code, name, tx, ty, kind="object", column=None):
        """An item at fixed units of the grid; its cell is the one that holds them. Out-of-bounds cells do not stop
        it: the 5v5 goals of island maps are anchored on one (screen 19)."""
        x, y = min(tx // 20, self.w - 1), min(ty // 20, self.h - 1)
        return self.item(x, y, code, name, None, kind, [1, 0, 0, 1, tx, ty], column)

    def not_drawn(self, cause, x, y, code):
        self.hit(cause, {"draw": "none", "codes": [code]}, (x, y))
        return []

    def marker(self, x, y, code):
        """The items of a marker cell, or None when no rule covers the code in this mode."""
        if code in TELEPORTS:
            return self.teleport(x, y, code)
        if code in SPRINGBOARDS:
            name = SPRINGBOARDS[code]
            self.hit("springboard", {"code": code, "name": name, "offset": list(NEXT_CELL)}, (x, y))
            return self.object(x, y, code, name, NEXT_CELL)
        if code == "y":
            self.hit("healing", {"name": HEALING, "offset": list(NEXT_CELL)}, (x, y))
            return self.object(x, y, code, HEALING, NEXT_CELL)
        if code == "Q":
            return self.not_drawn("Q", x, y, code)
        if code in "123":
            return self.spawn(x, y, code)
        if code == "4":
            if self.mode in ("Showdown", "DuoShowdown"):
                return []
            return self.not_drawn("box4_trio" if self.mode == "TrioShowdown" else "mode_obj", x, y, code)
        if self.mode == "SearchAndDestroy" and code in "678g":
            marker_id = self.marker_ids.get((x, y))
            if code in "8g" and marker_id not in COUNTERLIGHT_TREES:
                self.hit("counterlight", {"draw": "none", "code": code, "markerId": marker_id}, (x, y))
                return []
            self.hit("counterlight", COUNTERLIGHT, (x, y))
            if code in COUNTERLIGHT["omit"]:
                return []
            return self.object(x, y, code, COUNTERLIGHT_TREES[marker_id], COUNTERLIGHT["offset"])
        if code in "67":
            return self.respawn(x, y, code)
        if code == "8":
            return self.objective(x, y, code)
        if code in MODE_MARKERS:
            return self.not_drawn("mode_obj", x, y, code)
        return None

    def teleport(self, x, y, code):
        name = TELEPORTS[code]
        self.hit("teleport_cf" if code in "cf" else "teleport_de",
                 {"code": code, "name": name, "offset": list(NEXT_CELL)}, (x, y), group=code)
        if self.alternative == "teleport_de":
            name = TELEPORTS[SWAPPED_TELEPORTS.get(code, code)]
        return self.object(x, y, code, name, NEXT_CELL)

    def spawn(self, x, y, code):
        if self.mode in PVE_MODES:
            if code == "3":
                return None
            self.hit("spawn_pve", {"draw": "none", "codes": ["2"]}, (x, y))
            return self.object(x, y, code, SPAWN_TEAM) if code == "1" else []
        cause, letter = None, SHOWDOWN_LETTER.get(self.mode)
        if self.mode == "HunterSurvivor" and code in HUNTER:
            self.hit("spawn_hunter", HUNTER, (x, y))
            return self.object(x, y, code, HUNTER[code])
        if self.mode == "TrioShowdown":
            cause = "spawn_trio"
        elif self.mode in FFA_MODES:
            if code == "3" and self.mode not in LOADED_SHOWDOWN_MODES:
                return None  # no rule knows a '3' in the other solo modes; unknown_symbol blocks the map
            cause, letter = "spawn_ffa", self.team_size
        if letter is not None:
            if cause:
                self.hit(cause, {"name": SPAWN_NEUTRAL, "offset": [0, 0], "codes": [letter]}, (x, y))
            return self.object(x, y, code, SPAWN_NEUTRAL) if code == letter else []
        if self.team_count == 2 and code in "12":
            return self.object(x, y, code, SPAWN_TEAM if code == "1" else SPAWN_ENEMY)
        return None

    def respawn(self, x, y, code):
        if self.mode in UNSCREENED_RESPAWN_MODES:
            return self.not_drawn("respawn67_unscreened", x, y, code)
        if self.mode == "LoadedDuoShowdown":
            return self.not_drawn("mode_obj", x, y, code)
        if self.mode in GOAL_SPOTS:
            return []
        if self.mode in SHOWDOWN_LETTER:
            return self.not_drawn("sd6", x, y, code)
        if self.mode in LARGE_SHOWDOWN_MODES:
            return self.not_drawn("mode_obj", x, y, code)
        return None

    def objective(self, x, y, code):
        rule = OBJECTIVES.get(self.mode)
        if rule is None:
            if self.mode in TRACK_MODES:
                return self.payload_item(x, y, code)
            if self.mode in COOKING_MODES:
                return self.wok(x, y, code)
            return self.not_drawn("ctf" if self.mode == "CTF" else "mode_obj", x, y, code)
        name = rule.art(self.theme_row)
        if rule.cause:
            decision = {"name": name, "offset": list(rule.offset)}
            if rule.cause == "heist_safe":
                decision["frame"] = FRAMES.get(name, 0)
            self.hit(rule.cause, decision, (x, y))
        return self.object(x, y, code, name, rule.offset, rule.column)

    def wok(self, x, y, code):
        """The team's wok on a Cooking '8', by the metadata id that the layout gave the marker."""
        name = (WOKS_BY_NAME if self.alternative == "cooking_wok" else WOKS).get(self.marker_ids.get((x, y)))
        if name is None:
            self.hit("cooking_wok", {"draw": "none", "codes": [code], "markerId": self.marker_ids.get((x, y))}, (x, y))
            return []
        self.hit("cooking_wok", COOKING, (x, y))
        return self.object(x, y, code, name, WOK_OFFSET)

    def mode_objects(self):
        """What a mode places without a marker of its own: the middle of the map, the court and the goals."""
        mode, has8 = self.mode, any(code == "8" for _, _, code in self.others)  # an '8' under the sea counts
        if mode in NO8 and not has8:
            rule = OBJECTIVES[mode]
            self.centre_object(NO8[mode], "8", rule.art(self.theme_row), rule.offset, rule.column, rule.footprint)
        if mode == "VolleyBrawl":
            self.centre_object("volley", "volley", VOLLEYBALL)
        if mode == "BrawlBall5v5" and not has8:
            name, tx, ty = CENTRE_BALL_5V5
            self.hit("ball_5v5", {"name": name, "at": [tx, ty]}, (tx // 20, ty // 20))
            self.object_items += self.absolute("8", name, tx, ty)
        if mode == "AirHockey5v5" and not has8:
            (default, tx, ty), column = CENTRE_BALL_5V5, BALL
            name = self.theme_row.get(column) or default
            self.hit("twin_objective", {"name": name, "at": [tx, ty]}, (tx // 20, ty // 20))
            self.object_items += self.absolute("8", name, tx, ty, column=column)
        if mode in ("BasketBrawl", "BasketBrawl2v2"):
            if (self.w, self.h) == BASKET_SIZE:
                if mode == "BasketBrawl2v2":
                    self.hit("twin_objective", {"items": [list(item) for item in BASKET_COURT]})
                for name, tx, ty in BASKET_COURT:
                    self.object_items += self.absolute("basket", name, tx, ty)
            else:
                self.hit("mode_obj", {"draw": "none", "items": "basketball court"})
        if mode in GOAL_SPOTS:
            self.goals()

    def centre_object(self, cause, code, name, offset=(0, 0), column=None, footprint=(1, 1)):
        """The object on the middle cell, or with a larger footprint on the cells around the middle of the grid."""
        x, y = self.w // 2 - (footprint[0] - 1), self.h // 2 - (footprint[1] - 1)
        if (x, y) in self.ob:
            return
        self.hit(cause, {"name": name, "offset": list(offset), "cell": "centre"}, (x, y))
        items = self.object(x, y, code, name, offset, column)
        self.object_items += items
        if self.alternative == cause:
            self.left_out += items

    def goals(self):
        spots = GOAL_SPOTS[self.mode]
        names = {column: self.theme_row.get(column) or "" for column, _, _ in spots}
        at = [[tx, ty] for _, tx, ty in spots]
        for column, tx, ty in spots:
            self.goal_items += self.absolute("goal", names[column], tx, ty, "goal", column)
        respawns = [(x, y) for x, y, code in self.others if code in "67"]  # respawns under the sea count
        if spots is GOALS_5V5:
            usual = sorted({x for x, _ in respawns}) == [10, 49]
        else:
            usual = (self.w, self.h) == GOAL_SIZE_3V3 and sorted({y for _, y in respawns}) == [0, self.h - 1]
            if "football" not in names[GOAL1]:
                for tx, ty in at:
                    self.hit("goal_art_unscreened", {"names": [names[GOAL1], names[GOAL2]], "at": at},
                             (min(tx // 20, self.w - 1), min(ty // 20, self.h - 1)), group=f"{names[GOAL1]}/{names[GOAL2]}")
        if self.mode in UNSCREENED_GOAL_MODES:
            for tx, ty in at:
                self.hit("goal_mode_unscreened", {"names": [names[GOAL1], names[GOAL2]], "at": at},
                         (min(tx // 20, self.w - 1), min(ty // 20, self.h - 1)))
        if not usual:
            for cell in [cell for cell in respawns if cell not in self.ob] or [None]:
                self.hit("goal_pos_ambiguous", {"at": at}, cell)

    def payload_plan(self, markers):
        """cell of every 'b' and '8' -> (name, turn, reason): reason says why the track it belongs to is not drawn."""
        track, eights = ([(x, y) for x, y, code in markers if code == wanted] for wanted in "b8")
        ones, twos = ([(x, y) for y, row in enumerate(self.rows) for x, ch in enumerate(row) if ch == wanted]
                      for wanted in "12")

        def near(cell, cells):
            return [n for n in ((cell[0] + dx, cell[1] + dy) for dx, dy in CAP_TURN) if n in cells]

        def distance(cell, spawns):
            return min((abs(cell[0] - x) + abs(cell[1] - y) for x, y in spawns), default=math.inf)

        plan = {}
        for part in self.payload_parts(set(track), near):
            ends = [cell for cell in part if len(near(cell, part)) == 1]
            carts = [cell for cell in eights if near(cell, ends)]
            if len(ends) != 2 or any(len(near(cell, part)) > 2 for cell in part):
                reason = NOT_ONE_PATH
            elif len(carts) != 1:
                reason = NOT_ONE_8
            elif distance(carts[0], ones) == distance(carts[0], twos):
                reason = TIED_8
            else:
                team = "blue" if distance(carts[0], ones) < distance(carts[0], twos) else "red"
                for x, y in part:
                    ways = [(nx - x, ny - y) for nx, ny in near((x, y), part)]
                    if len(ways) == 1:
                        plan[x, y] = END_CAP[team], CAP_TURN[ways[0]], None
                    else:
                        shape, turn = track_shape(*(way in ways for way in ((0, -1), (0, 1), (-1, 0), (1, 0))))
                        plan[x, y] = f"payload_track_{shape}_{team}", turn, None
                plan.setdefault(carts[0], (CART[team], 0, None))
                continue
            plan.update({cell: (None, 0, reason) for cell in part})
            plan.update({cell: (None, 0, reason) for cell in eights if near(cell, part)})
        for cell in eights:
            plan.setdefault(cell, (None, 0, STRAY_8))
        return plan

    @staticmethod
    def payload_parts(track, near):
        """The connected tracks, in a fixed order."""
        parts, seen = [], set()
        for start in sorted(track):
            if start in seen:
                continue
            part, stack = {start}, [start]
            while stack:
                for cell in near(stack.pop(), track):
                    if cell not in part:
                        part.add(cell)
                        stack.append(cell)
            seen |= part
            parts.append(sorted(part))
        return parts

    def mechavan_plan(self, markers):
        """cell of every 'b' and '8' -> (name, turn, reason), as payload_plan for the one track of a MechaVan map: the
        end beside the '8' is the start, the other end the end, and the '8' holds the cart."""
        track, eights = ([(x, y) for x, y, code in markers if code == wanted] for wanted in "b8")

        def near(cell, cells):
            return [n for n in ((cell[0] + dx, cell[1] + dy) for dx, dy in CAP_TURN) if n in cells]

        parts = self.payload_parts(set(track), near)
        part = parts[0] if len(parts) == 1 else []
        ends = [cell for cell in part if len(near(cell, part)) == 1]
        carts = [cell for cell in eights if near(cell, ends)]
        if len(parts) != 1 or len(ends) != 2 or any(len(near(cell, part)) > 2 for cell in part):
            reason = NOT_ONE_TRACK if len(parts) != 1 else NOT_ONE_PATH
        elif len(eights) != 1 or len(carts) != 1 or len(near(carts[0], ends)) != 1:
            reason = NOT_ONE_8
        else:
            plan, start = {}, near(carts[0], ends)[0]
            for x, y in part:
                ways = [(nx - x, ny - y) for nx, ny in near((x, y), part)]
                if len(ways) == 1:
                    plan[x, y] = MECHAVAN["start" if (x, y) == start else "end"], CAP_TURN[ways[0]], None
                else:
                    shape, turn = track_shape(*(way in ways for way in ((0, -1), (0, 1), (-1, 0), (1, 0))))
                    plan[x, y] = MECHAVAN_TRACK[shape], turn, None
            plan[carts[0]] = MECHAVAN["cart"], MECHAVAN["cartTurn"], None
            return plan
        return {cell: (None, 0, reason) for cell in track + eights}

    def payload_item(self, x, y, code):
        """A 'b' or '8' cell of the Payload or MechaVan plan."""
        cause, decision = ("payload", PAYLOAD) if self.mode == "Payload" else ("mechavan_track", MECHAVAN)
        name, turn, reason = self.payload[x, y]
        if reason is not None:
            self.hit(cause, {"draw": "none", "codes": [code], "track": reason}, (x, y))
            return []
        self.hit(cause, decision, (x, y))
        if code == "8":
            return self.object(x, y, code, name)
        return self.item(x, y, code, name, None, "track", moved(turn, 20 * x, 20 * y))

    def metadata(self, layout):
        """meta_t and meta_c come from the records' keys; every other layout issue about metadata is unknown."""
        document, records = layout["metadata"], defaultdict(list)
        for part in document if isinstance(document, list) else [document]:
            if isinstance(part, dict) and isinstance(part.get("data"), list):
                for record in part["data"]:
                    if isinstance(record, dict) and type(record.get("x")) == int and type(record.get("y")) == int:
                        records[record["x"], record["y"]].append(record)
        for x, y in sorted(records, key=lambda cell: (cell[1], cell[0])):
            if 0 <= x < self.w and 0 <= y < self.h and (x, y) not in self.ob:
                for key, cause in METADATA_CAUSES.items():
                    if any(key in record for record in records[x, y]):
                        self.hit(cause, {"draw": "none", "key": key}, (x, y))
        for issue in layout["issues"]:
            if issue["kind"] != "unknown-metadata":
                continue
            cell = (issue["x"], issue["y"]) if "x" in issue else None
            key = next((key for record in records.get(cell, ()) for key, value in record.items()
                        if issue["reason"] == f"Unverified {self.mode} metadata {key}={value!r}"), None)
            if key in METADATA_CAUSES:
                continue
            if key is None:  # about the document; a decision holds no coordinates
                decision = {"metadata": "ignored", "reason": re.sub(r"\s*\([^()]*\)$", "", issue["reason"])}
            else:
                decision = {"metadata": "ignored", "key": key}
            self.hit("unknown_metadata", decision, cell)

    # ---- the whole scene

    def floor(self):
        rows = []
        for y in range(self.h):
            line = ""
            for x in range(self.w):
                digit = str(self.zone_of(x, y))
                if self.rows[y][x] == "J":
                    if self.alternative == "J_enclosed" and (x, y) in self.enclosed_j:
                        line += "o" if (x, y) in self.ob else digit
                    else:
                        line += "x"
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
        if scene["items"] or self.left_out:
            self.hit("order_same_row", {"order": "west-to-east"})
        if any(ch in "01234" for line in scene["floor"] for ch in line):
            self.hit("checker_pm1", {"dark": "round(bg*242/255)"})
        if self.w == 17:
            self.hit("frame_17x33", {"frame": "as-is"})
        if self.zone is not None:
            self.hit("LS_zone_map", {"0": "LocationTheme", "k": "TileTheme{k}"})
            self.hit("LS_zone_colour", {"floor": "zone theme", "water": "zone tile set"})
        scene["names"] = sorted({item["name"] for item in scene["items"] if "fill" not in item})


def placeables(data: GameData, index: dict) -> dict:
    """Every name the scene rules can place, over all theme rows and codes, with its position.

    cell: {"name", "m", "footprint", "sizes"}: m moves from the cell's corner, footprint is the cells the art occupies.
    sizes is null for the rules that apply to every grid (terrain, rope, tracks, teleports, springboards, pads, spawn
    marks), otherwise the grids of the locations.csv rows of the modes that place the name ([] when there are none).
    absolute: {"name", "m", "sizes"}: m is in grid units; sizes are the grids of the locations.csv rows whose mode
    (and, for goals, theme) puts the name there.
    sizes: every grid size of maps.csv.
    """
    art, cell, absolute = _Art(index["names"]), {}, defaultdict(set)
    grids = defaultdict(set)  # mode -> grid sizes of its locations.csv rows
    for row in data.locations.values():
        rows = data.maps.get(row["Map"])
        if rows:
            grids[row["GameModeVariation"]].add((len(rows[0]), len(rows)))

    def drawn(name):
        return name in index["names"] and name not in index["empty"]

    def place(name, offset=(0, 0), footprint=(1, 1), turn=0, mode=None):
        """mode limits the entry to the mode's grid sizes; a place without one is for every size (None)."""
        if not drawn(name):
            return
        key, sizes = (name, tuple(moved(turn, *offset)), footprint), None if mode is None else set(grids[mode])
        old = cell.get(key, sizes)
        cell[key] = None if old is None or sizes is None else old | sizes

    def place_at(name, tx, ty, size):
        if drawn(name):
            absolute[name, (1, 0, 0, 1, tx, ty)].add(size)

    for prefix in {row["TileSetPrefix"] for row in data.themes.values()}:
        for code, base in data.tile_models.items():
            if not base or base == "custom" or code in NOT_NAMED:
                continue
            if code in "WNESq":
                _own, source, connected = art.connected(code, prefix, base)
                for suffix, numbers in art.vocab(source, connected).items():
                    if suffix in SUFFIXES:
                        place(f"{source}{connected}_{suffix}_{numbers[0]}")
            else:
                place(art.mid(prefix, base)[0])
        for piece in ("pole", "horizontal", "vertical"):
            place(art.rope(prefix, piece)[0])
    for name in CUSTOM.values():
        place(name)
    for shape, turns in TRACK_TURNS.items():
        for turn in turns:
            for name in (f"default_track_{shape}", f"payload_track_{shape}_blue", f"payload_track_{shape}_red"):
                place(name, turn=turn)
    for name in END_CAP.values():
        for turn in CAP_TURN.values():
            place(name, turn=turn)

    for name in (SPAWN_TEAM, SPAWN_ENEMY, SPAWN_NEUTRAL):
        place(name)
    place(VOLLEYBALL, mode="VolleyBrawl")
    for name in COUNTERLIGHT_TREES.values():
        place(name, COUNTERLIGHT["offset"], mode="SearchAndDestroy")
    for name in CART.values():
        place(name, mode="Payload")
    for name in (*TELEPORTS.values(), *SPRINGBOARDS.values(), HEALING):
        place(name, NEXT_CELL, (2, 2))
    for row in data.themes.values():
        for mode, rule in OBJECTIVES.items():  # the no8 objectives are the same art of the same modes
            place(rule.art(row), rule.offset, rule.footprint, mode=mode)
    # Absolute art follows the events: 5v5 goal art is far taller than the 3v3 spots, and only its own modes use it.
    for row in data.locations.values():
        mode, rows = row["GameModeVariation"], data.maps.get(row["Map"])
        theme = data.themes.get(row["LocationTheme"])
        if not rows or theme is None:
            continue
        size = len(rows[0]), len(rows)
        for column, tx, ty in GOAL_SPOTS.get(mode, ()):
            place_at(theme.get(column) or "", tx, ty, size)
        if mode == "BrawlBall5v5":
            place_at(*CENTRE_BALL_5V5, size)
        if mode == "BasketBrawl" and size == BASKET_SIZE:
            for name, tx, ty in BASKET_COURT:
                place_at(name, tx, ty, size)

    return {
        "cell": [{"name": name, "m": list(m), "footprint": list(footprint),
                  "sizes": sizes if sizes is None else [list(size) for size in sorted(sizes)]}
                 for (name, m, footprint), sizes in sorted(cell.items(), key=lambda entry: entry[0])],
        "absolute": [{"name": name, "m": list(m), "sizes": [list(size) for size in sorted(found)]}
                     for (name, m), found in sorted(absolute.items())],
        "sizes": [list(size) for size in sorted({(len(rows[0]), len(rows)) for key, rows in data.maps.items()
                                                 if rows and not key.endswith("_TileThemeData")})],
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Write one event's scene, or every name the scene rules can place")
    commands = parser.add_subparsers(dest="command", required=True)
    for name, help_text in (("scene", "One event's scene, registered or not"),
                            ("placeables", "Every name the scene rules can place")):
        command = commands.add_parser(name, help=help_text)
        command.add_argument("--data", required=True, type=Path, help="Folder holding the game CSV tables")
        command.add_argument("--library", required=True, type=Path, help="library.json of the decoded level.sc")
        command.add_argument("--out", required=True, type=Path)
        if name == "scene":
            command.add_argument("--id", required=True, type=int, help="Event id")
            command.add_argument("--alternative", choices=sorted(SCENE_ALTERNATIVES), metavar="CAUSE",
                                 help="Draw this cause's alternative: %(choices)s")
    args = parser.parse_args(argv)
    data, index = GameData(args.data), library_index(json.loads(args.library.read_text(encoding="utf-8")))
    try:
        if args.command == "scene":
            result = build_scene(event_from_data(data, args.id), data, index, alternative=args.alternative)
        else:
            result = placeables(data, index)
    except KeyError as error:  # an id, map or theme the data does not have
        sys.exit(f"Missing from the game data: {error.args[0]}")
    args.out.write_text(json.dumps(result, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
