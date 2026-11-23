"""Decode game CSV tables into a top-left-origin terrain grid and object overlay."""

import csv
import hashlib
import json
from collections import Counter, defaultdict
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

# Only odd-sized fields have a unique central cell. Explicit '8' always wins.
CENTER_SOURCES = {
    "GemGrab": "https://github.com/Banaanae/BetterMapMaker/blob/main/table.js#L1021-L1025",
    "Bounty": "https://supercell.com/brawlstars/en/blog/release-notes/brawlidays-2/",
}


def table(directory, name, required_columns=()):
    with (directory / f"{name}.csv").open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        missing = set(required_columns).difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{name}.csv is missing required columns: {', '.join(sorted(missing))}")
        next(reader)  # Column types
        yield from reader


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


class MissingBaseTheme(LookupError):
    """The event has no entry in base-themes.json. Deliberately not a KeyError: it is not a data-table gap."""


def ball_style(export_name):
    return {"icon_hud_brawl_ball_football": "football",
            "icon_hud_brawl_ball_airhockey": "airhockey"}.get(export_name, "classic")


def theme_art(row):
    def colour(prefix):
        cells = [row[f"MapPreview{prefix}Color{channel}"].strip() for channel in ("Red", "Green", "Blue")]
        return [int(cell) for cell in cells] if all(cell.isdigit() for cell in cells) else None

    return {"floor": colour("BG"), "sky": colour("Sky"),
            "ball": ball_style(row["MapPreviewBallExportName"]),
            "goal": "football" if "football" in row["MapPreviewGoal1ExportName"] else "classic",
            "gemSpawn": row["MapPreviewGemGrabSpawnHoleExportName"] or "spawn_hole"}


class GameData:
    def __init__(self, csv_directory: Path, base_themes: dict | None = None):
        self.locations = {15000000 + i: row for i, row in
                          enumerate(r for r in table(csv_directory, "locations") if r["Name"])}
        self.variants = {r["Name"]: r for r in table(csv_directory, "game_mode_variations") if r["Name"]}
        self.terrain, self.changed_terrain = terrain_rules(csv_directory)
        center_file = Path(__file__).resolve().parents[1] / "references" / "center-anchors.json"
        self.center_anchors = json.loads(center_file.read_text())["events"]
        if base_themes is None:
            base_themes = json.loads((Path(__file__).resolve().parents[1] / "references" / "base-themes.json").read_text())
        self.base_themes = base_themes["events"]
        art_columns = {f"MapPreview{part}" for part in (
            "BGColorRed", "BGColorGreen", "BGColorBlue", "SkyColorRed", "SkyColorGreen", "SkyColorBlue",
            "BallExportName", "Goal1ExportName", "GemGrabSpawnHoleExportName")}
        self.theme_art = {r["Name"]: theme_art(r)
                          for r in table(csv_directory, "location_themes", {"Name", *art_columns}) if r["Name"]}
        self.spawns = {(r["Map"], r["Code"]): r for r in table(csv_directory, "map_spawn_points") if r["Map"]}
        self.maps = {}
        self.meta = defaultdict(list)
        for row in table(csv_directory, "maps"):
            if row["Map"]:
                key = row["Map"]
                self.maps[key] = []
            if row["Data"]:
                self.maps[key].append(row["Data"])
            if row["MetaData"]:
                self.meta[key].append(row["MetaData"])

    def layout(self, event: dict) -> dict:
        location = self.locations[int(event["id"])]
        base = self.base_themes.get(str(int(event["id"])))
        if base is None:
            raise MissingBaseTheme(f"No base theme for event {event['id']}")
        if base["theme"] not in self.theme_art:
            raise ValueError(f"Base theme {base['theme']} is missing from location_themes.csv")
        mode, key = location["GameModeVariation"], location["Map"]
        rows = self.maps[key]
        if not rows or not rows[0] or any(len(row) != len(rows[0]) for row in rows):
            raise ValueError(f"Non-rectangular or empty grid for {key}")
        result = {
            "id": int(event["id"]), "modeId": int(event["modeId"]), "mode": mode, "map": key,
            "environment": location["LocationTheme"], "baseTheme": base["theme"], "baseThemeStep": base["step"],
            "themeArt": self.theme_art[base["theme"]], "rows": rows, "legend": {}, "objects": [],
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
        self.check_objectives(result, variant)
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

    @staticmethod
    def assign_objective_teams(objects, kind):
        """Both anchors must lie unambiguously on separate teams' spawn sides."""
        anchors = [o for o in objects if o["kind"] == kind]
        spawns = {team: [o for o in objects if o["kind"] == "spawn" and o.get("team") == team]
                  for team in ("red", "blue")}
        if len(anchors) != 2 or not all(spawns.values()):
            return
        owners = []
        for anchor in anchors:
            distances = {team: [(s["x"] - anchor["x"]) ** 2 + (s["y"] - anchor["y"]) ** 2 for s in points]
                         for team, points in spawns.items()}
            if max(distances["blue"]) < min(distances["red"]):
                owners.append("blue")
            elif max(distances["red"]) < min(distances["blue"]):
                owners.append("red")
        if len(set(owners)) == 2:
            for anchor, team in zip(anchors, owners):
                anchor["team"] = team

    def check_objectives(self, layout, variant):
        mode, rows = layout["mode"], layout["rows"]
        counts = Counter(o["kind"] for o in layout["objects"])
        width, height = len(rows[0]), len(rows)
        source = CENTER_SOURCES.get(mode)
        checked = self.center_anchors.get(str(layout["id"]))
        reviewed = checked == [mode, layout["gridHash"]]
        if reviewed:
            source = f"https://cdn.brawlify.com/maps/regular/{layout['id']}.png"
            if mode == "BasketBrawl" and (width, height) == (21, 33):
                for team, x in (("blue", 0), ("red", 20)):
                    layout["objects"].append({"kind": "basket-side", "team": team, "x": x, "y": 16,
                                              "placement": "court-marking", "source": source})
            if mode == "BrawlBall5v5" and (width, height) == (60, 60) and not counts["ball"]:
                # The preview straddles cells; this coordinate locates the illustration.
                layout["objects"].append({"kind": "ball", "x": 29, "y": 29, "placement": "preview-anchor",
                                          "drawOffset": {"x": 0.5, "y": -0.4}, "source": source})
                counts["ball"] += 1
        if source and not counts[EIGHT[mode]] and width % 2 and height % 2:
            layout["objects"].append({"x": width // 2, "y": height // 2, "kind": EIGHT[mode],
                                      "source": source})
            counts[EIGHT[mode]] += 1

        if mode in {"CTF", "Payload"}:
            self.assign_objective_teams(layout["objects"], EIGHT[mode])
        required = {}
        if mode in EIGHT:
            required[EIGHT[mode]] = 2 if mode in {"Heist", "CTF", "Payload", "BombHeist", "Arena"} else 1
        if mode in GOALS:
            for team in ("blue", "red"):
                if not any(o["kind"] == "goal" and o.get("team") == team for o in layout["objects"]):
                    layout["issues"].append({"kind": "missing-objective", "reason": f"No {team} goal anchors"})
        team_counts = Counter((o["kind"], o.get("team")) for o in layout["objects"])
        team_required = {}
        if mode == "Arena":
            team_required.update({"base": 1, "tower": 2})
            required["arena-boss"] = 1
        if mode in {"Invasion", "RoboRumble", "BossFight", "BigGame", "BombHeist"}:
            required[{"Invasion": "robot-spawn", "RoboRumble": "safe", "BossFight": "boss-spawn",
                      "BigGame": "boss-spawn", "BombHeist": "bomb"}[mode]] = 1
        if mode == "Payload" and "track" not in layout["legend"].values():
            layout["issues"].append({"kind": "missing-objective", "reason": "No cart route"})
        if mode == "BasketBrawl":
            kind = "unverified-objective" if reviewed and (width, height) == (21, 33) else "missing-objective"
            layout["issues"].append({"kind": kind, "reason": "No verified start positions for the two moving hoops"})
        if mode == "PaintBall":
            layout["issues"].append({"kind": "unverified-objective",
                                     "reason": "Confirm initial paint ownership encoded by coordinate attribute c"})
        if mode in KNOWN_MODES:
            team_size = int(variant.get("TeamSize") or 1)
            team_count = int(variant.get("TeamCount") or 1)
            required["spawn"] = 5 if mode == "BigGame" else team_size * team_count
            if team_count == 2 and mode not in SHOWDOWN_START and mode != "BigGame":
                team_required["spawn"] = team_size
        for kind, minimum in team_required.items():
            for team in ("blue", "red"):
                if team_counts[kind, team] < minimum:
                    layout["issues"].append({"kind": "missing-objective",
                                             "reason": f"Expected at least {minimum} {team} {kind} anchors"})
        for kind, minimum in required.items():
            if counts[kind] < minimum:
                layout["issues"].append({"kind": "missing-objective",
                                         "reason": f"Expected at least {minimum} {kind} anchors, located {counts[kind]}"})
