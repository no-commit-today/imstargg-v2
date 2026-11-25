"""Decode game CSV tables into a top-left-origin terrain grid and object overlay."""

import argparse
import csv
import hashlib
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

SHOWDOWN_START = {"Showdown": "1", "DuoShowdown": "2", "TrioShowdown": "3", "LoadedShowdown": "1",
                  "LargeShowdown": "1", "LargeShowdownDuo": "2"}
LARGE_SHOWDOWN = {"LargeShowdown", "LargeShowdownDuo"}
CRATE_MODES = (set(SHOWDOWN_START) - LARGE_SHOWDOWN) | {"Extraction"}
SOLO = {"Takedown", "Extraction", "DeathmatchFFA"}
GOALS = {"BrawlBall", "BrawlBall5v5", "AirHockey"}
EIGHT = {
    "GemGrab": "gem-mine", "GemGrab5v5": "gem-mine", "Bounty": "bounty-star",
    "BrawlBall": "ball", "BrawlBall5v5": "ball", "AirHockey": "puck", "KingOfHill": "zone",
    "Heist": "safe", "BombHeist": "safe", "CTF": "gift-base", "TreasureHunt": "plate",
    "PaintBall": "paint-ball", "Payload": "cart", "BasketBrawl": "basket-ball",
    "VolleyBrawl": "volleyball", "Arena": "arena-creep", "Takedown": "boss-spawn", "Extraction": "exit",
}
KNOWN_MODES = (set(SHOWDOWN_START) | SOLO | set(EIGHT) |
               {"BigGame", "BossFight", "RoboRumble", "Invasion", "Deathmatch", "Deathmatch5v5",
                "Knockout", "Knockout5v5", "TagTeam", "KillConfirmed"})
JUMPS = dict(zip("KUHPLOGZ", ("n", "ne", "e", "se", "s", "sw", "w", "nw")))
ARENA = {"<": ("base", "blue"), ">": ("base", "red"), "+": ("tower", "blue"), "-": ("tower", "red")}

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


def spawn_rule(row):
    if row.get("Character") == "LootBox":
        return "crate-spawn"
    if row.get("Character") == "LargeShowdownMeleeEnemy":
        return "creep-spawn"
    if row.get("CampPool") == "MegaShowdownCamps":
        if row.get("SpawnAllCampPoints", "").upper() == "TRUE":
            return "fixed-camp"
        if row.get("InterestPoint", "").upper() == "TRUE":
            return "event-spawn" if row.get("EventPool") else "random-camp"
    return None


def terrain_rules(directory):
    terrain, changes = {}, {}
    rows_by_code = defaultdict(list)
    required = {"Name", "TileCode", *TRUE_TILE_FLAGS, *TILE_VALUES}
    for row in table(directory, "tiles", required):
        rows_by_code[row["TileCode"]].append(row)
    for code, rows in rows_by_code.items():
        if code not in TERRAIN:
            continue
        name, style = TERRAIN[code]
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
        else:
            terrain[code] = style
    return terrain, changes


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


def ball_style(export_name):
    return {"icon_hud_brawl_ball_football": "football",
            "icon_hud_brawl_ball_airhockey": "airhockey"}.get(export_name, "classic")


def theme_art(row):
    def colour(prefix):
        cells = [row[f"MapPreview{prefix}Color{channel}"].strip() for channel in ("Red", "Green", "Blue")]
        values = [int(cell) for cell in cells] if all(cell.isdigit() for cell in cells) else None
        return values if values is not None and all(value <= 255 for value in values) else None

    return {"tileSet": row["TileSetPrefix"], "floor": colour("BG"),
            "ball": ball_style(row["MapPreviewBallExportName"]),
            "goal": "football" if "football" in row["MapPreviewGoal1ExportName"] else "classic",
            "gemSpawn": row["MapPreviewGemGrabSpawnHoleExportName"] or "spawn_hole"}


class GameData:
    def __init__(self, csv_directory: Path):
        self.locations = event_rows(csv_directory)
        self.variants = {r["Name"]: r for r in table(csv_directory, "game_mode_variations", VARIATION_COLUMNS) if r["Name"]}
        self.terrain, self.changed_terrain = terrain_rules(csv_directory)
        self.tile_models = tile_models(csv_directory)
        self.texts = texts(csv_directory)
        self.themes = {r["Name"]: r for r in table(csv_directory, "location_themes", THEME_COLUMNS) if r["Name"]}
        self.theme_art = {name: theme_art(row) for name, row in self.themes.items()}
        self.spawns = {(r["Map"], r["Code"]): r for r in table(csv_directory, "map_spawn_points") if r["Map"]}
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
            "environment": location["LocationTheme"],
            "themeArt": self.theme_art[location["LocationTheme"]], "location": dict(location), "rows": rows, "legend": {}, "objects": [],
            "issues": [], "metadata": {}, "gridHash": hashlib.sha256("\n".join(rows).encode()).hexdigest(),
        }
        if mode not in KNOWN_MODES:
            result["issues"].append({"kind": "unknown-mode", "reason": f"Unreviewed mode {mode}"})
        variant = self.variants.get(mode, {})
        if str(event["modeId"]) != variant.get("Variation"):
            result["issues"].append({"kind": "mode-mismatch", "reason":
                                     f"Service mode {event['modeId']} conflicts with {mode} variation {variant.get('Variation')}"})
        for char in sorted(set("".join(rows))):
            if char in self.changed_terrain:
                result["legend"][char] = "unknown"
            elif char in self.terrain and (char != "(" or mode == "Arena"):
                result["legend"][char] = self.terrain[char]
            else:
                result["legend"][char] = "ground"

        for y, row in enumerate(rows):
            for x, char in enumerate(row):
                if char in self.changed_terrain:
                    result["issues"].append({"kind": "changed-tile", "reason": self.changed_terrain[char],
                                             "code": char, "x": x, "y": y})
                elif char in self.terrain and (char != "(" or mode == "Arena"):
                    continue
                else:
                    self.add_marker(result, char, x, y, variant)

        self.add_metadata(result)
        return result

    def add_marker(self, layout, char, x, y, variant):
        mode = layout["mode"]
        cell = {"x": x, "y": y, "code": char}

        def add(kind, **values):
            layout["objects"].append({**cell, "kind": kind, **values})

        def unknown(reason):
            layout["legend"][char] = "unknown"
            layout["issues"].append({**cell, "kind": "unknown-tile", "reason": reason})

        if char in JUMPS:
            add("jump", direction=JUMPS[char])
        elif char in "cdef":
            add("teleport", channel=char)
        elif char == "y":
            add("heal")
        elif (layout["map"], char) in self.spawns:
            rule = self.spawns[layout["map"], char]
            kind = spawn_rule(rule)
            if kind:
                add(kind, source=f"map_spawn_points.csv:{rule['Name']}")
            else:
                unknown(f"Unrecognized map_spawn_points.csv rule {rule['Name']}")
        elif mode in SHOWDOWN_START and char in "123":
            if char == SHOWDOWN_START[mode]:
                add("spawn")
        elif char == "1" and mode in SOLO:
            add("spawn")
        elif char == "2" and mode in {"BigGame", "BossFight"}:
            add("boss-spawn", team="red")
        elif char in "12" and mode in KNOWN_MODES and mode not in SOLO:
            add("spawn", team="blue" if char == "1" else "red")
        elif char in "67" and variant.get("ModeHasSecondaryRespawnPoints", "").upper() == "TRUE":
            team = "blue" if char == "6" else "red"
            if mode in GOALS:
                add("goal", team=team)
            add("respawn", team=team)
        elif char == "4" and mode in CRATE_MODES:
            add("crate-spawn")
        elif char == "4" and mode == "Takedown":
            unknown("Cubes spawn during play; the role of this '4' anchor has not been confirmed")
        elif char == "8" and mode in EIGHT:
            add(EIGHT[mode])
            if mode == "Takedown":
                layout["issues"].append({**cell, "kind": "unverified-objective",
                                         "reason": "Published previews disagree on the boss start"})
        elif char == "5" and mode == "RoboRumble":
            add("safe")
            layout["issues"].append({**cell, "kind": "unverified-objective",
                                     "reason": "Confirm the safe on the single '5' anchor in a game screen"})
        elif char == "g" and mode in {"BombHeist", "Invasion"}:
            add("bomb" if mode == "BombHeist" else "robot-spawn")
        elif char in ARENA and mode == "Arena":
            kind, team = ARENA[char]
            add(kind, team=team)
        elif char == "9" and mode == "Arena":
            add("arena-boss")
        else:
            unknown(f"No confirmed meaning for {char!r} in {mode}")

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
                    elif (key == "id" and layout["mode"] in {"Invasion", "BombHeist"} and type(value) == int
                          and layout["rows"][y][x] == "g" and (x, y) in markers):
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
