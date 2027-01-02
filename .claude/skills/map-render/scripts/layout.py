"""Read the game CSV tables: event rows, modes, themes, tiles and each map's grid with its metadata.

layout() hands the scene rules a map's rows and what they cannot read from the rows: the cells the metadata marks as
out of bounds, the ids of mode-specific markers, and the issues that stop the map (an unknown mode, a mode
the service registered otherwise, a tile whose function changed, metadata nobody reviewed).
"""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path


# tiles.csv uses the same placeholder code on many dynamic tiles. Resolve named
# terrain only. In particular '.' is Open and '-' in Arena is a tower.
TERRAIN = {
    ".": ("Open", "ground"), "M": ("Wall1", "wall"), "X": ("Wall2", "wall"), "T": ("Themed", "wall"),
    "I": ("Indestructible", "solid-wall"), "J": ("InvisibleIndestructible", "solid-wall"),
    "Y": ("Crate", "crate"), "C": ("Barrel", "barrel"), "D": ("DecoDestructible", "clutter"),
    "B": ("Fragile", "fragile"), "F": ("Forest", "bush"), "R": ("RespawningForest", "regrowing-bush"),
    "W": ("Water", "water"), "V": ("InvisibleWater", "water"), "N": ("Fence", "fence"),
    "E": ("IndestructibleFence", "solid-fence"), "a": ("RopeFence", "rope-fence"),
    "b": ("PayloadTrack", "track"), "o": ("Bouncer", "bumper"), "q": ("Ice", "ice"), "S": ("Snow", "snow"),
    "w": ("Fast", "speed"), "z": ("Slow", "slow"), "x": ("Damage", "damage"), "v": ("IntervalDamage", "spikes"),
    "(": ("ArenaConnector", "arena-path"),
    **{code: (f"IndestructibleDeco{i}", "decoration") for i, code in enumerate("ÈÉÊË", 1)},
}

# Functional properties of the reviewed 70.648 tile definitions. Art/model
# fields deliberately do not participate in this comparison.
TRUE_TILE_FLAGS = {
    "BlocksMovement": "MXYCIWTVBNJaoE", "BlocksProjectiles": "MXYCITBNJoE",
    "IsDestructible": "MXYCFRTBNao", "IsDestructibleNormalWeapon": "DB",
    "IsDestructibleOvertime": "MXYCDIFRTBNao", "IsForest": "FR", "IsBouncer": "o",
}
TILE_VALUES = {"StatusEffect": {"S": "SnowTileSlow", "w": "TileSpeedUp", "z": "TileSlow"},
               "Damage": {"x": "100"}, "Health": {}, "RespawnSeconds": {}, "CollisionMargin": {}}

# The modes whose maps were reviewed; any other mode stops its maps (unknown-mode).
KNOWN_MODES = frozenset({
    "AirHockey", "AirHockey2v2", "AirHockey5v5", "Arena", "BasketBrawl", "BasketBrawl2v2", "BigGame", "BombHeist",
    "BossFight", "Bounty", "BrawlBall", "BrawlBall2v2", "BrawlBall5v5", "BrawlBallV2", "CTF",
    "Cooking", "CoopCooking", "Deathmatch", "Deathmatch5v5", "DeathmatchFFA", "DuoShowdown", "Extraction", "GemGrab",
    "GemGrab2v2", "GemGrab5v5", "Heist", "HunterSurvivor", "Invasion", "KillConfirmed", "KingOfHill", "KingOfHill2v2",
    "Knockout", "Knockout2v2", "Knockout5v5",
    "LargeShowdown", "LargeShowdownDuo", "LoadedDuoShowdown", "LoadedShowdown", "MechaVan",
    "MegaBoss", "MegaBoss2P", "MegaBoss5P", "MegaBoss20P", "PaintBall", "Payload",
    "RoboRumble", "SearchAndDestroy", "Showdown", "SuperHockey", "TagTeam", "Takedown", "TreasureHunt", "TrioShowdown", "VolleyBrawl"})
# The modes whose markers carry an id in the metadata, and the code of those markers.
MARKER_CODES = {"Invasion": "g", "BombHeist": "g", "Cooking": "8", "CoopCooking": "8", "SearchAndDestroy": "g8",
                "SuperHockey": "g", "BrawlBallV2": "g", "MegaBoss": "g"}

# The columns the layout and scene rules read: a table without one stops instead of drawing from blanks.
LOCATION_COLUMNS = ("Name", "Map", "LocationTheme", "GameModeVariation", "Disabled", "TID",
                    *(f"TileTheme{k}" for k in range(1, 5)))
VARIATION_COLUMNS = ("Name", "Variation", "TeamCount", "TeamSize")
THEME_COLUMNS = ("Name", "TileSetPrefix", "Island", *(f"MapPreview{part}" for part in (
    "BGColorRed", "BGColorGreen", "BGColorBlue", "GemGrabSpawnHoleExportName", "BallExportName", "Goal1ExportName",
    "Goal2ExportName", "SafeExportName")))
MAP_COLUMNS = ("Map", "Data", "MetaData")


def table(directory, name, required_columns=()):
    with (directory / f"{name}.csv").open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        missing = set(required_columns).difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{name}.csv is missing required columns: {', '.join(sorted(missing))}")
        next(reader)  # Column types
        yield from reader


def event_rows(csv_directory: Path) -> dict[int, dict]:
    """Event id -> locations.csv row. The only place event ids are derived."""
    named = (row for row in table(csv_directory, "locations", LOCATION_COLUMNS) if row["Name"])
    return {15000000 + i: row for i, row in enumerate(named)}


def terrain_rules(directory):
    """TERRAIN code -> why its tiles.csv row is not the reviewed one, for each code whose function changed."""
    changes = {}
    rows_by_code = defaultdict(list)
    required = {"Name", "TileCode", *TRUE_TILE_FLAGS, *TILE_VALUES}
    for row in table(directory, "tiles", required):
        rows_by_code[row["TileCode"]].append(row)
    for code, rows in rows_by_code.items():
        if code not in TERRAIN:
            continue
        name = TERRAIN[code][0]
        if code == ".":
            rows = [r for r in rows if r["Name"] == name]
        if len(rows) != 1 or rows[0]["Name"] != name:
            changes[code] = f"Expected tile {name}; declarations: {[r['Name'] for r in rows]}"
            continue
        row = rows[0]
        differing = [key for key, chars in TRUE_TILE_FLAGS.items()
                     if row[key] is None or row[key].lower() not in ("true", "false", "") or
                     (row[key].lower() == "true") != (code in chars)]
        differing.extend(key for key, values in TILE_VALUES.items() if row[key] != values.get(code, ""))
        if differing:
            changes[code] = f"Gameplay changed for {name}: {', '.join(differing)}"
    return changes


def tile_models(directory):
    """TERRAIN code -> BaseExportName of the tile row that declares it."""
    models = {}
    for row in table(directory, "tiles", {"Name", "TileCode", "BaseExportName"}):
        code = row["TileCode"]
        if code in TERRAIN and row["Name"] == TERRAIN[code][0]:
            models[code] = row["BaseExportName"]
    return models


def texts(directory):
    """TID -> English text. texts_patch.csv overrides texts.csv; a missing file adds nothing."""
    result = {}
    for name in ("texts", "texts_patch"):
        if (directory / f"{name}.csv").exists():
            result.update({row["TID"]: row["EN"] for row in table(directory, name, {"TID", "EN"})})
    return result


def theme_art(row):
    """{"floor": the theme's MapPreviewBGColor [r, g, b], or None when it is not three numbers up to 255}."""
    cells = [row[f"MapPreviewBGColor{channel}"].strip() for channel in ("Red", "Green", "Blue")]
    values = [int(cell) for cell in cells] if all(cell.isdigit() for cell in cells) else None
    return {"floor": values if values is not None and all(value <= 255 for value in values) else None}


class GameData:
    def __init__(self, csv_directory: Path):
        self.locations = event_rows(csv_directory)
        self.variants = {r["Name"]: r for r in table(csv_directory, "game_mode_variations", VARIATION_COLUMNS) if r["Name"]}
        self.changed_terrain = terrain_rules(csv_directory)
        self.tile_models = tile_models(csv_directory)
        self.texts = texts(csv_directory)
        self.themes = {r["Name"]: r for r in table(csv_directory, "location_themes", THEME_COLUMNS) if r["Name"]}
        self.theme_art = {name: theme_art(row) for name, row in self.themes.items()}
        self.maps = {}
        self.meta = defaultdict(list)
        for row in table(csv_directory, "maps", MAP_COLUMNS):
            if row["Map"]:
                key = row["Map"]
                self.maps[key] = []
            if row["Data"]:
                self.maps[key].append(row["Data"])
            if row["MetaData"]:
                self.meta[key].append(row["MetaData"])

    def zone_grid(self, map_key: str) -> list[str] | None:
        return self.maps.get(f"{map_key}_TileThemeData")

    def display_name(self, event_id: int) -> str | None:
        return self.texts.get(self.locations[event_id]["TID"])

    def disabled(self, event_id: int) -> bool:
        return self.locations[event_id]["Disabled"].lower() == "true"

    def layout(self, event: dict) -> dict:
        location = self.locations[int(event["id"])]
        if location["LocationTheme"] not in self.theme_art:
            raise ValueError(f"Theme {location['LocationTheme']} is missing from location_themes.csv")
        mode, key = location["GameModeVariation"], location["Map"]
        rows = self.maps[key]
        if not rows or not rows[0] or any(len(row) != len(rows[0]) for row in rows):
            raise ValueError(f"Non-rectangular or empty grid for {key}")
        result = {
            "id": int(event["id"]), "modeId": int(event["modeId"]), "mode": mode, "map": key,
            "environment": location["LocationTheme"], "location": dict(location), "rows": rows, "objects": [],
            "issues": [], "metadata": {},
        }
        if mode not in KNOWN_MODES:
            result["issues"].append({"kind": "unknown-mode", "reason": f"Unreviewed mode {mode}"})
        variant = self.variants.get(mode, {})
        if str(event["modeId"]) != variant.get("Variation"):
            result["issues"].append({"kind": "mode-mismatch", "reason":
                                     f"Service mode {event['modeId']} conflicts with {mode} variation {variant.get('Variation')}"})
        for y, row in enumerate(rows):
            for x, char in enumerate(row):
                if char in self.changed_terrain:
                    result["issues"].append({"kind": "changed-tile", "reason": self.changed_terrain[char],
                                             "code": char, "x": x, "y": y})
                elif char in MARKER_CODES.get(mode, ""):  # the metadata may give it an id
                    result["objects"].append({"x": x, "y": y, "code": char, "kind": "marker"})

        self.add_metadata(result)
        return result

    def add_metadata(self, layout):
        raw = self.meta[layout["map"]]
        if not raw:
            return
        issues = layout["issues"]
        try:
            parts = [json.loads(value) for value in raw]
        except ValueError as error:
            layout["metadata"] = raw
            issues.append({"kind": "unknown-metadata", "reason": f"Cannot decode MetaData: {error}"})
            return
        layout["metadata"] = parts[0] if len(parts) == 1 else parts
        markers = {(o["x"], o["y"]): o for o in layout["objects"]}
        for part in parts:
            if not isinstance(part, dict) or not isinstance(part.get("data"), list):
                issues.append({"kind": "unknown-metadata", "reason": "Unsupported metadata document"})
                continue
            for key in part.keys() - {"data"}:
                issues.append({"kind": "unknown-metadata", "reason": f"Unexpected document property {key}"})
            for cell in part["data"]:
                if not isinstance(cell, dict):
                    issues.append({"kind": "unknown-metadata", "reason": "Expected a coordinate record"})
                    continue
                x, y = cell.get("x"), cell.get("y")
                if (type(x) != int or type(y) != int or not 0 <= y < len(layout["rows"])
                        or not 0 <= x < len(layout["rows"][0])):
                    issues.append({"kind": "unknown-metadata", "reason": f"Invalid metadata coordinates ({x}, {y})"})
                    continue
                for key, value in cell.items():
                    if key in {"x", "y"}:
                        continue
                    if key == "ob" and type(value) == bool:
                        if value:
                            layout["objects"].append({"x": x, "y": y, "kind": "out-of-bounds"})
                    elif key == "id" and type(value) == int and (x, y) in markers:
                        markers[x, y]["markerId"] = value
                    elif key == "c" and layout["mode"] == "PaintBall" and type(value) == int and value in (0, 1):
                        # The raw team regions include walls and water. Their initial painted cells are unverified.
                        continue
                    else:
                        issues.append({"kind": "unknown-metadata", "x": x, "y": y,
                                       "reason": f"Unverified {layout['mode']} metadata {key}={value!r}"})


def grids(data: GameData) -> dict:
    """Map key -> grid rows and the events that play on it, with each theme's floor colour."""
    dump = {key: {"rows": rows, "events": []} for key, rows in data.maps.items()
            if not key.endswith("_TileThemeData")}
    for event_id, location in data.locations.items():
        entry = dump.get(location["Map"])
        if entry is not None:
            art = data.theme_art.get(location["LocationTheme"])
            entry["events"].append({"id": event_id, "theme": location["LocationTheme"],
                                    "mode": location["GameModeVariation"], "disabled": data.disabled(event_id),
                                    "bg": art["floor"] if art else None})
    return dump


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    command = commands.add_parser("grids", help="Dump every grid with the events that use it")
    command.add_argument("--data", required=True, type=Path, help="Folder holding the game CSV tables")
    command.add_argument("--out", required=True, type=Path)
    args = parser.parse_args(argv)
    args.out.write_text(json.dumps(grids(GameData(args.data)), indent=1) + "\n")


if __name__ == "__main__":
    main()
