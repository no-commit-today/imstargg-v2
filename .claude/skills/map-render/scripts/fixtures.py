"""Builders for small test inputs: flatbuffers, SC2 v5 level.sc files, KTX headers, game CSV tables and
library indexes.

The level.sc layout mirrors the real 70.648 file: string 0 is empty, export names are direct string
indices, the body is DataStorage followed by six size-prefixed roots, and the texture set holds the
low- and high-resolution KTX files in fields 0 and 1.
"""
import csv
import json
import struct
from pathlib import Path

from compression import zstd

from layout import TERRAIN, TILE_VALUES, TRUE_TILE_FLAGS, GameData

SCALARS = {"u8": "<B", "u16": "<H", "u32": "<I"}
INLINE_SIZE = {"u8": 1, "u16": 2, "u32": 4, "ref": 4, "vec": 4, "structs": 4, "tables": 4, "strings": 4, "bytes": 4}

HEADER_FIELDS = {"translation_precision": 0, "scale_precision": 1, "shape_count": 2, "movie_clips_count": 3,
                 "texture_count": 4, "text_fields_count": 5, "resources_offset": 8, "textures_length": 9,
                 "compressed_size": 11}
# SC2 TextField: id, unused, font name, left/top/right/bottom, colors, text and typography refs,
# styles, align, font size, unused, outline angle (40 bytes).
TEXT_FIELD = "HHIhhhhIIIIBBBBi"
MODIFIER = "HBx"  # id, type, padding to the struct's 2-byte alignment
KTX_MAGIC = b"\xabKTX 11\xbb\r\n\x1a\n"
GL_COMPRESSED_RGBA_ASTC_4x4 = 0x93B0
GL_RGBA = 0x1908
NO_INDEX = 0xFFFF


def _align(out, size):
    out.extend(bytes(-len(out) % size))


class Builder:
    """Collects flatbuffer tables and lays them out front to back on finish().

    Each object is written before the objects it points to, so every uoffset is positive. A field
    whose value is None is left out of the vtable; any other value is written, even 0.
    """

    def __init__(self):
        self._tables = []

    def table(self, fields: dict[int, tuple | None]) -> int:
        for index, field in fields.items():
            if field is not None and field[0] not in INLINE_SIZE:
                raise ValueError(f"unknown field kind {field[0]!r} at index {index}")
        self._tables.append({index: field for index, field in fields.items() if field is not None})
        return len(self._tables) - 1

    def finish(self, root: int) -> bytes:
        out = bytearray(4)
        struct.pack_into("<I", out, 0, self._write_table(out, root))
        return bytes(out)

    def _write_table(self, out, handle):
        fields = self._tables[handle]
        slots = max(fields, default=-1) + 1
        _align(out, 2)
        vtable = len(out)
        out.extend(bytes(4 + 2 * slots))
        _align(out, 4)
        start = len(out)
        out.extend(bytes(4))
        struct.pack_into("<i", out, start, start - vtable)

        placed = []
        for index in sorted(fields, key=lambda i: -INLINE_SIZE[fields[i][0]]):
            kind = fields[index][0]
            position = len(out)
            if kind in SCALARS:
                out.extend(struct.pack(SCALARS[kind], fields[index][1]))
            else:
                out.extend(bytes(4))
                placed.append((position, fields[index]))
            struct.pack_into("<H", out, vtable + 4 + 2 * index, position - start)
        struct.pack_into("<HH", out, vtable, 4 + 2 * slots, len(out) - start)
        _align(out, 4)

        for position, field in placed:
            struct.pack_into("<I", out, position, self._write_object(out, field) - position)
        return start

    def _write_object(self, out, field):
        kind = field[0]
        if kind == "ref":
            return self._write_table(out, field[1])
        _align(out, 4)
        start = len(out)
        if kind == "vec":
            _, fmt, values = field
            out.extend(struct.pack(f"<I{len(values)}{fmt}", len(values), *values))
        elif kind == "structs":
            _, fmt, rows = field
            out.extend(struct.pack("<I", len(rows)))
            for row in rows:
                out.extend(struct.pack("<" + fmt, *row))
        elif kind == "bytes":
            out.extend(struct.pack("<I", len(field[1])) + bytes(field[1]))
        elif kind == "strings":
            self._write_offsets(out, field[1], self._write_string)
        elif kind == "tables":
            self._write_offsets(out, field[1], self._write_table)
        return start

    @staticmethod
    def _write_string(out, text):
        _align(out, 4)
        start = len(out)
        data = text.encode("utf-8")
        out.extend(struct.pack("<I", len(data)) + data + b"\0")
        return start

    def _write_offsets(self, out, items, write):
        start = len(out)
        out.extend(struct.pack("<I", len(items)) + bytes(4 * len(items)))
        for k, item in enumerate(items):
            slot = start + 4 + 4 * k
            struct.pack_into("<I", out, slot, write(out, item) - slot)


def replace_body(raw: bytes, edit) -> bytes:
    """Recompress a level_sc() file after edit(body) changes the decompressed body (a bytearray) in place.

    The header is kept as it is, so its compressed_size no longer matches; the decoder does not read it.
    """
    header_size = struct.unpack_from("<I", raw, 6)[0]
    body = bytearray(zstd.decompress(raw[10 + header_size:]))
    edit(body)
    return raw[:10 + header_size] + zstd.compress(bytes(body))


def ktx(width: int, height: int) -> bytes:
    """A KTX 1.1 header for an ASTC 4x4 texture, without image data (64 bytes)."""
    return KTX_MAGIC + struct.pack("<13I", 0x04030201, 0, 1, 0, GL_COMPRESSED_RGBA_ASTC_4x4, GL_RGBA,
                                   width, height, 0, 0, 1, 1, 0)


def _ktx_size(data):
    return struct.unpack_from("<II", data, 36)


def _default_elements(children, counts):
    """Frame k shows children 0, 1, ... in order, with no matrix and no color transform."""
    return [(k % len(children), NO_INDEX, NO_INDEX) for count in counts for k in range(count)]


def level_sc(*, shapes, movies, exports, banks, ktx_files, text_fields=(), header=None, movie_extra=None,
             modifiers=(), trailing=b"") -> bytes:
    """Build an SC2 v5 level.sc.

    shapes: [{"id": int | None, "commands": [{"tex", "points": [(x, y, u, v)]}]}], u and v as raw ushorts.
    movies: [{"id": int | None, "children": [id], "counts": [elements per frame],
              optional "elements": [(child index, matrix index, color index)], "blend": [mode],
              "short": True (field 12 instead of 8), "bank": int, "feo": int | None (None leaves it out)}].
    exports: {name: id}, or [(name, id)] to list a name twice. banks: [{"full": [6 floats], "half": [6 shorts], "colors": [7 bytes]}].
    ktx_files: [highres] or [lowres, highres]. text_fields: [id]. modifiers: [(id, type)].
    trailing: bytes appended after the zstd frame.
    header: overrides by name, None leaves the field out. movie_extra: fields merged into every movie clip.
    """
    exports = list(exports.items()) if isinstance(exports, dict) else list(exports)
    strings = [""] + [name for name, _ in exports]
    export_refs = {}
    for ref, (_, oid) in enumerate(exports, start=1):
        export_refs.setdefault(oid, ref)

    points = bytearray()
    shape_rows = []
    for shape in shapes:
        commands = []
        for command in shape["commands"]:
            commands.append((command.get("unknown", 0), command["tex"], len(command["points"]), len(points) // 12))
            for x, y, u, v in command["points"]:
                points.extend(struct.pack("<ffHH", x, y, u, v))
        shape_rows.append((shape["id"], commands))

    elements_buffer = []
    movie_rows = []
    for movie in movies:
        children, counts = movie["children"], movie["counts"]
        elements = movie.get("elements") or _default_elements(children, counts)
        if len(elements) != sum(counts):
            raise ValueError(f"movie {movie['id']}: {len(elements)} elements for frame counts {counts}")
        offset = movie["feo"] if "feo" in movie else len(elements_buffer)
        for element in elements:
            elements_buffer.extend(element)
        movie_rows.append((movie, offset))

    storage = Builder()
    bank_tables = [storage.table({
        0: ("structs", "6f", bank["full"]) if bank.get("full") else None,
        1: ("structs", "7B", bank["colors"]) if bank.get("colors") else None,
        2: ("structs", "6h", bank["half"]) if bank.get("half") else None,
    }) for bank in banks]
    data_storage = storage.finish(storage.table({
        0: ("strings", strings),
        4: ("vec", "H", elements_buffer),
        5: ("bytes", bytes(points)),
        6: ("tables", bank_tables),
    }))

    roots = []

    builder = Builder()
    roots.append(builder.finish(builder.table({
        0: ("vec", "H", [oid for _, oid in exports]),
        1: ("vec", "I", list(range(1, len(exports) + 1))),
    })))

    builder = Builder()
    roots.append(builder.finish(builder.table({
        0: ("structs", TEXT_FIELD, [(oid, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0) for oid in text_fields])
        if text_fields else None,
    })))

    builder = Builder()
    roots.append(builder.finish(builder.table({0: ("tables", [builder.table({
        0: ("u16", oid) if oid is not None else None,
        1: ("structs", "4I", commands),
    }) for oid, commands in shape_rows])})))

    builder = Builder()
    movie_tables = []
    for movie, offset in movie_rows:
        oid, children, counts = movie["id"], movie["children"], movie["counts"]
        short = movie.get("short", False)
        fields = {
            0: ("u16", oid) if oid is not None else None,
            1: ("u32", export_refs[oid]) if oid in export_refs else None,
            2: ("u8", 24),
            3: ("u16", len(counts)),
            4: ("u8", 1),
            5: ("vec", "H", children) if children else None,
            7: ("bytes", bytes(movie.get("blend", [0] * len(children)))) if children or "blend" in movie else None,
            8: None if short else ("structs", "II", [(count, 0) for count in counts]),
            9: ("u32", offset) if offset is not None else None,
            10: ("u32", movie["bank"]) if movie.get("bank") else None,
            12: ("vec", "H", counts) if short else None,
        }
        fields.update(movie_extra or {})
        movie_tables.append(builder.table(fields))
    roots.append(builder.finish(builder.table({0: ("tables", movie_tables)})))

    builder = Builder()
    roots.append(builder.finish(builder.table({
        0: ("structs", MODIFIER, list(modifiers)) if modifiers else None,
    })))

    if len(ktx_files) not in (1, 2):
        raise ValueError("ktx_files holds the highres file, optionally after the lowres one")
    builder = Builder()
    texture_data = [builder.table({
        0: ("u8", 8),  # TextureFormat KhronosTexture
        2: ("u16", _ktx_size(data)[0]),
        3: ("u16", _ktx_size(data)[1]),
        4: ("bytes", data),
    }) for data in ktx_files]
    texture_set = builder.table({0: ("ref", texture_data[0]) if len(texture_data) == 2 else None,
                                 1: ("ref", texture_data[-1])})
    roots.append(builder.finish(builder.table({0: ("tables", [texture_set])})))

    body = struct.pack("<I", len(data_storage)) + data_storage
    for root in roots:
        body += struct.pack("<I", len(root)) + root
    compressed = zstd.compress(body)

    values = {"translation_precision": 2, "scale_precision": 3, "shape_count": len(shapes),
              "movie_clips_count": len(movies), "texture_count": 1, "text_fields_count": len(text_fields),
              "resources_offset": 4 + len(data_storage), "textures_length": 4 + len(roots[-1]),
              "compressed_size": len(compressed)}
    for name, value in (header or {}).items():
        if name not in HEADER_FIELDS:
            raise ValueError(f"unknown header field {name!r}")
        values[name] = value
    builder = Builder()
    header_bytes = builder.finish(builder.table({
        HEADER_FIELDS[name]: ("u32", value) if value is not None else None for name, value in values.items()
    }))

    return b"SC" + struct.pack("<II", 5, len(header_bytes)) + header_bytes + compressed + trailing


# ---- Game CSV tables ----

LOCATION_COLUMNS = ("Name Disabled TID LocationTheme GameModeVariation Map "
                    "TileTheme1 TileTheme2 TileTheme3 TileTheme4").split()
VARIATION_COLUMNS = "Name Variation TeamCount TeamSize ModeHasSecondaryRespawnPoints".split()
# (TeamCount, TeamSize) of the 70.648 modes that are not 2 teams of 3.
TEAMS = {"Showdown": (10, 1), "DuoShowdown": (5, 2), "TrioShowdown": (4, 3), "LoadedShowdown": (10, 1),
         "LoadedDuoShowdown": (5, 2), "LargeShowdown": (20, 1), "LargeShowdownDuo": (10, 2), "Takedown": (10, 1),
         "Extraction": (10, 1), "DeathmatchFFA": (10, 1), "GunGame": (10, 1), "BossFight": (1, 3), "MegaBoss": (1, 3), "MegaBoss2P": (1, 2), "MegaBoss5P": (1, 5),
         "MegaBoss20P": (1, 20), "GemGrab2v2": (2, 2), "BrawlBall2v2": (2, 2), "BasketBrawl2v2": (2, 2), "AirHockey2v2": (2, 2),
         "AirHockey5v5": (2, 5),
         "RoboRumble": (1, 3), "CoopCooking": (1, 3), "MechaVan": (1, 3), "HunterSurvivor": (2, 2), "TagTeam": (2, 1), "Deathmatch5v5": (2, 5), "BrawlBall5v5": (2, 5),
         "GemGrab5v5": (2, 5), "Knockout5v5": (2, 5), "Knockout2v2": (2, 2), "KingOfHill2v2": (2, 2)}
THEME_COLUMNS = ("Name TileSetPrefix Island MapPreviewBGColorRed MapPreviewBGColorGreen MapPreviewBGColorBlue "
                 "MapPreviewSkyColorRed MapPreviewSkyColorGreen MapPreviewSkyColorBlue "
                 "MapPreviewGemGrabSpawnHoleExportName MapPreviewBallExportName MapPreviewGoal1ExportName "
                 "MapPreviewGoal2ExportName MapPreviewSafeExportName MapPreviewCNOverrides").split()
TILE_COLUMNS = ("Name TileCode BlocksMovement BlocksProjectiles IsDestructible IsDestructibleNormalWeapon "
                "IsDestructibleOvertime IsForest IsBouncer StatusEffect Damage Health RespawnSeconds "
                "CollisionMargin BaseExportName").split()
MODELS = {"M": "wall1", "X": "wall2", "T": "themed", "Y": "crate", "C": "barrel", "F": "bush",
          "B": "fragile", "I": "indestructible", "W": "water_tile", "N": "fence_tile",
          "E": "indestructible_fence_tile", "o": "bouncer_tile", "S": "snow_tile", "q": "ice_tile"}


def _write_table(directory, name, columns, records):
    with (Path(directory) / f"{name}.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow(columns)
        writer.writerow(["string"] * len(columns))
        for record in records:
            unknown = set(record) - set(columns)
            if unknown:
                raise ValueError(f"{name}.csv has no column {', '.join(sorted(unknown))}")
            writer.writerow([record.get(column, "") for column in columns])


def _tile_record(name, code, destructible=None, model=None):
    """A tile row whose functional columns match the reviewed rules for its code."""
    record = {"Name": name, "TileCode": code, "BaseExportName": MODELS.get(code, "") if model is None else model}
    for column, codes in TRUE_TILE_FLAGS.items():
        record[column] = "true" if code in codes else "false"
    for column, values in TILE_VALUES.items():
        record[column] = values.get(code, "")
    if destructible is not None:
        record["IsDestructible"] = destructible
    return record


def write_tables(directory, *, maps, locations, themes=None, tiles=None, variations=None, spawns=(),
                 metadata=None, texts=None, texts_patch=None):
    """Write the CSV tables a GameData reads.

    maps: map key -> grid rows. metadata: map key -> JSON document for that map.
    locations and themes: lists of column -> value dicts; missing columns are blank.
    tiles: (name, code, IsDestructible, BaseExportName) tuples, default one per TERRAIN code.
    variations: list of dicts, default one per distinct mode in location order.
    texts, texts_patch: TID -> EN dicts; a file is written only when its dict is given.
    """
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    _write_table(directory, "locations", LOCATION_COLUMNS, locations)
    records = []
    for key, rows in maps.items():
        for y, row in enumerate(rows):
            document = (metadata or {}).get(key) if y == 0 else None
            records.append({"Map": key if y == 0 else "", "Data": row,
                            "MetaData": json.dumps(document) if document else ""})
    _write_table(directory, "maps", ["Map", "Data", "MetaData"], records)
    if tiles is None:
        tiles = [(name, code, None, None) for code, (name, _) in TERRAIN.items()]
    _write_table(directory, "tiles", TILE_COLUMNS, [_tile_record(*tile) for tile in tiles])
    if variations is None:
        modes = list(dict.fromkeys(row.get("GameModeVariation", "") for row in locations))
        variations = [{"Name": mode, "Variation": str(i), "TeamCount": str(TEAMS.get(mode, (2, 3))[0]),
                       "TeamSize": str(TEAMS.get(mode, (2, 3))[1]),
                       "ModeHasSecondaryRespawnPoints": "TRUE" if mode == "AirHockey" else ""}
                      for i, mode in enumerate(modes)]
    _write_table(directory, "game_mode_variations", VARIATION_COLUMNS, variations)
    _write_table(directory, "map_spawn_points",
                 "Name Map Code Character InterestPoint CampPool SpawnAllCampPoints EventPool".split(),
                 [dict(zip("Name Map Code Character InterestPoint CampPool SpawnAllCampPoints".split(), row))
                  for row in spawns])
    _write_table(directory, "location_themes", THEME_COLUMNS, [{"Name": "Rink"}] if themes is None else themes)
    for name, values in (("texts", texts), ("texts_patch", texts_patch)):
        if values is not None:
            _write_table(directory, name, ["TID", "EN"], [{"TID": k, "EN": v} for k, v in values.items()])
    return directory


def game_data(directory, **kw):
    return GameData(write_tables(directory, **kw))


def library_index(names, frames=None, empty=(), tinted=(), same=()):
    """A scene library index (see scene.library_index) without a decoded level.sc.

    Every name has one frame unless frames says otherwise; empty names are exported names too. same lists groups of
    names that draw the same; any other name is a drawing of its own.
    """
    names = set(names) | set(empty) | set(frames or {})
    group = {name: k for k, members in enumerate(same) for name in members}
    return {"names": names, "frames": {name: 1 for name in names} | dict(frames or {}),
            "empty": set(empty), "tinted": set(tinted),
            "same_art": lambda wanted: len({group.get(name, name) for name in wanted}) == 1}
