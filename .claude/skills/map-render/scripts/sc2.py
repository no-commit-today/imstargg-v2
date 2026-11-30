"""Decode the game's level.sc (SC2 v5) into a JSON-ready library and its KTX texture files.

File layout: b"SC", version (LE uint32, must be 5), header size (LE uint32), header flatbuffer, zstd body.
The body is DataStorage (size-prefixed) followed, from the header's resources_offset, by six size-prefixed
flatbuffers: ExportNames, TextFields, Shapes, MovieClips, Modifiers, Textures.
Schema: sc-workshop/SupercellFlash sc2_schemas (MIT). Standard library only (Python 3.14 compression.zstd).

Omitted scalar fields read as 0, so a shape, movie clip or bank number can be 0. The one exception is the
frame element offset, whose schema default 0xFFFFFFFF means "none". Anything whose meaning is unknown
stops with DecodeError instead of being guessed, and so does an id or export name listed twice (one of them would
silently win) or a header count the file does not hold.
"""
import hashlib
import struct
from collections import Counter
from compression import zstd

VERSION = 5
# Header precision -> divisor of half matrices (SupercellFlash get_precision_multiplier: Twip, Optimized).
PRECISION = {2: 20.0, 3: 1024.0}
BLENDS = {0, 3, 8}
# MovieClip fields: 0 id, 1 export name, 2 frame rate, 3 frame count, 4 flag, 5 children, 6 child names,
# 7 child blending, 8 frames, 9 frame element offset, 10 bank index, 12 short frames.
# 11 (9-slice scaling grid) and anything else is unknown here.
MOVIE_FIELDS = {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12}
NO_OFFSET = 0xFFFFFFFF
VERTEX = struct.Struct("<ffHH")  # x, y, u, v
UV_SCALE = 65535.0
KTX_MAGIC = b"\xabKTX 11\xbb\r\n\x1a\n"
KTX_HEADER_SIZE = 64
KTX_LITTLE_ENDIAN = 0x04030201
TEXT_FIELD_ID = "H38x"  # 40-byte TextField struct; the first ushort is its id


class DecodeError(ValueError):
    """level.sc is not an SC2 v5 file this decoder can read without guessing."""


class _Table:
    def __init__(self, buf, pos):
        self.buf, self.pos = buf, pos
        self.vtable = pos - struct.unpack_from("<i", buf, pos)[0]
        self.vtable_size = struct.unpack_from("<H", buf, self.vtable)[0]

    def _offset(self, index):
        slot = 4 + 2 * index
        return struct.unpack_from("<H", self.buf, self.vtable + slot)[0] if slot < self.vtable_size else 0

    def present(self):
        return [index for index in range((self.vtable_size - 4) // 2) if self._offset(index)]

    def has(self, index):
        return self._offset(index) != 0

    def scalar(self, index, fmt):
        offset = self._offset(index)
        return struct.unpack_from("<" + fmt, self.buf, self.pos + offset)[0] if offset else 0

    def _target(self, index):
        offset = self._offset(index)
        if not offset:
            return None
        position = self.pos + offset
        return position + struct.unpack_from("<I", self.buf, position)[0]

    def table(self, index):
        position = self._target(index)
        return None if position is None else _Table(self.buf, position)

    def vector(self, index):
        position = self._target(index)
        if position is None:
            return 0, None
        return struct.unpack_from("<I", self.buf, position)[0], position + 4

    def scalars(self, index, fmt):
        count, start = self.vector(index)
        return list(struct.unpack_from(f"<{count}{fmt}", self.buf, start)) if count else []

    def structs(self, index, fmt):
        count, start = self.vector(index)
        size = struct.calcsize("<" + fmt)
        return [struct.unpack_from("<" + fmt, self.buf, start + k * size) for k in range(count)]

    def bytes_(self, index):
        count, start = self.vector(index)
        return _slice(self.buf, start, count) if count else b""

    def tables(self, index):
        count, start = self.vector(index)
        return [_Table(self.buf, _follow(self.buf, start + 4 * k)) for k in range(count)]

    def strings(self, index):
        count, start = self.vector(index)
        out = []
        for k in range(count):
            position = _follow(self.buf, start + 4 * k)
            length = struct.unpack_from("<I", self.buf, position)[0]
            out.append(_slice(self.buf, position + 4, length).decode("utf-8"))
        return out


def _slice(buf, start, count):
    """buf[start:start + count], or DecodeError when it would come back short."""
    if start + count > len(buf):
        raise DecodeError(f"{count} bytes at {start} run past the end of a {len(buf)}-byte buffer")
    return bytes(buf[start:start + count])


def _follow(buf, position):
    return position + struct.unpack_from("<I", buf, position)[0]


def _root(buf, position):
    return _Table(buf, _follow(buf, position))


def read_level(raw: bytes) -> tuple[dict, list[bytes]]:
    """Return (library, KTX files of the texture set) for a raw level.sc."""
    try:
        return _read_level(raw)
    except (struct.error, IndexError, UnicodeDecodeError, zstd.ZstdError) as error:
        raise DecodeError(f"malformed level.sc: {error}") from error


def _read_level(raw):
    if len(raw) < 10 or raw[:2] != b"SC":
        raise DecodeError("not an SC file")
    version = struct.unpack_from("<I", raw, 2)[0]
    if version != VERSION:
        raise DecodeError(f"SC2 v5 only (found version {version}); SC1 files up to 57.325 are not supported")
    header_size = struct.unpack_from("<I", raw, 6)[0]
    head = _root(_slice(raw, 10, header_size), 0)
    header = {
        "translation_precision": head.scalar(0, "I"),
        "scale_precision": head.scalar(1, "I"),
        "shape_count": head.scalar(2, "I"),
        "movie_clips_count": head.scalar(3, "I"),
        "texture_count": head.scalar(4, "I"),
        "text_fields_count": head.scalar(5, "I"),
        "resources_offset": head.scalar(8, "I"),
    }
    if header["texture_count"] != 1:
        raise DecodeError(f"texture count is {header['texture_count']}; only one texture is supported")

    decompressor = zstd.ZstdDecompressor()
    data = decompressor.decompress(raw[10 + header_size:])
    if not decompressor.eof:
        raise DecodeError("incomplete zstd frame: the level.sc body is cut short")
    # Bytes after the zstd frame are not read (external matrix banks would live there); count them.
    trailing_bytes = len(decompressor.unused_data)
    storage = _root(_slice(data, 4, struct.unpack_from("<I", data, 0)[0]), 0)
    position = header["resources_offset"]
    roots = []
    for _ in range(6):
        size = struct.unpack_from("<I", data, position)[0]
        roots.append(_root(_slice(data, position + 4, size), 0))
        position += 4 + size
    export_names, text_field_root, shape_root, movie_root, modifier_root, texture_root = roots

    strings = storage.strings(0)
    elements = storage.scalars(4, "H")
    points = storage.bytes_(5)
    banks, bank_stats = _read_banks(storage, header)

    exports = {}
    for oid, ref in zip(export_names.scalars(0, "H"), export_names.scalars(1, "I")):
        if strings[ref] in exports:
            raise DecodeError(f"export name {strings[ref]!r} is listed twice")
        exports[strings[ref]] = oid

    text_fields = [row[0] for row in text_field_root.structs(0, TEXT_FIELD_ID)]
    _once("text field", text_fields)

    shapes = {}
    vertices = Counter()
    for shape in shape_root.tables(0):
        oid = shape.scalar(0, "H")
        if str(oid) in shapes:
            raise DecodeError(f"shape {oid} is listed twice")
        commands = []
        for _unknown, texture, count, offset in shape.structs(1, "4I"):
            if texture >= header["texture_count"]:
                raise DecodeError(f"shape {oid} uses texture index {texture}; "
                                  f"the header has {header['texture_count']} texture(s)")
            points_of = (VERTEX.unpack_from(points, (offset + k) * VERTEX.size) for k in range(count))
            commands.append({"tex": texture, "v": [[x, y, u / UV_SCALE, v / UV_SCALE] for x, y, u, v in points_of]})
            vertices[count] += 1
        shapes[str(oid)] = commands

    modifiers, _ = modifier_root.vector(0)
    if modifiers:
        raise DecodeError(f"{modifiers} movie clip modifier(s) (masks) are not supported")

    movies = {}
    blends = Counter()
    for movie in movie_root.tables(0):
        oid = movie.scalar(0, "H")
        if str(oid) in movies:
            raise DecodeError(f"movie clip {oid} is listed twice")
        unknown = [index for index in movie.present() if index not in MOVIE_FIELDS]
        if unknown:
            raise DecodeError(f"movie clip {oid} has unknown fields {unknown}")
        flag = movie.scalar(4, "B")
        if flag != 1:
            raise DecodeError(f"movie clip {oid} field 4 is {flag}; only 1 is known")
        blend = list(movie.bytes_(7))
        unknown_blends = sorted(set(blend) - BLENDS)
        if unknown_blends:
            raise DecodeError(f"movie clip {oid} uses blend modes {unknown_blends}; only 0, 3 and 8 are known")
        blends.update(blend)
        frames = movie.structs(8, "II")
        counts = [frame[0] for frame in frames] if frames else movie.scalars(12, "H")
        offset = movie.scalar(9, "I") if movie.has(9) else NO_OFFSET
        if counts and offset == NO_OFFSET:
            raise DecodeError(f"movie clip {oid} has frames but no frame element offset (compressed frames)")
        movies[str(oid)] = {"children": movie.scalars(5, "H"), "blend": blend, "counts": counts,
                            "feo": offset, "bank": movie.scalar(10, "I")}

    shape_ids, movie_ids, text_ids = set(map(int, shapes)), set(map(int, movies)), set(text_fields)
    for first, ids, second, others in (("shape", shape_ids, "movie clip", movie_ids),
                                       ("shape", shape_ids, "text field", text_ids),
                                       ("movie clip", movie_ids, "text field", text_ids)):
        if both := sorted(ids & others):
            raise DecodeError(f"id {both[0]} is a {first} and a {second}")
    for key, found in (("shape_count", shapes), ("movie_clips_count", movies), ("text_fields_count", text_fields)):
        if header[key] != len(found):
            raise DecodeError(f"header {key} is {header[key]} but the file holds {len(found)}")

    ktx_files = []
    for texture_set in texture_root.tables(0):
        for index in (0, 1):  # lowres, highres
            texture = texture_set.table(index)
            if texture is not None and texture.has(4):
                ktx_files.append(texture.bytes_(4))

    stats = {
        "shapes": len(shapes),
        "movies": len(movies),
        "exports": len(exports),
        "blend": {str(mode): n for mode, n in sorted(blends.items())},
        "vertices": {str(count): n for count, n in sorted(vertices.items())},
        "banks": bank_stats,
        "trailingBytes": trailing_bytes,
    }
    library = {"version": version, "sha256": hashlib.sha256(raw).hexdigest(), "header": header, "stats": stats,
               "fe": elements, "banks": banks, "exports": exports, "shapes": shapes, "movies": movies,
               "textFields": text_fields}
    return library, ktx_files


def _once(kind, ids):
    for oid, count in Counter(ids).items():
        if count > 1:
            raise DecodeError(f"{kind} {oid} is listed twice")


def _read_banks(storage, header):
    banks, stats = [], []
    for index, bank in enumerate(storage.tables(6)):
        full = bank.structs(0, "6f")
        half = bank.structs(2, "6h")
        if full and half:
            raise DecodeError(f"matrix bank {index} has both full and half matrices; their order is unknown")
        colors = bank.structs(1, "7B")
        if full:
            matrices = [list(matrix) for matrix in full]
        elif half:
            scale = _precision(header, "scale_precision")
            translation = _precision(header, "translation_precision")
            matrices = [[a / scale, b / scale, c / scale, d / scale, tx / translation, ty / translation]
                        for a, b, c, d, tx, ty in half]
        else:
            matrices = []
        banks.append({"matrices": matrices, "colors": [list(color) for color in colors]})
        stats.append({"full": len(full), "half": len(half), "colors": len(colors)})
    return banks, stats


def _precision(header, key):
    value = header[key]
    if value not in PRECISION:
        raise DecodeError(f"header {key} is {value}; half matrices need precision 2 (/20) or 3 (/1024)")
    return PRECISION[value]


def ktx_size(ktx: bytes) -> tuple[int, int]:
    """(pixelWidth, pixelHeight) of a KTX 1.1 file."""
    if len(ktx) < KTX_HEADER_SIZE or ktx[:12] != KTX_MAGIC:
        raise DecodeError("not a KTX 1.1 file")
    if struct.unpack_from("<I", ktx, 12)[0] != KTX_LITTLE_ENDIAN:
        raise DecodeError("KTX file is not little-endian")
    return struct.unpack_from("<II", ktx, 36)


def pick_atlas(ktx_files: list[bytes]) -> bytes:
    """The widest KTX file: the high-resolution texture."""
    if not ktx_files:
        raise DecodeError("level.sc has no embedded KTX texture")
    return max(ktx_files, key=lambda ktx: ktx_size(ktx)[0])


def _movie_children(library, movie):
    start = movie["feo"]
    end = start + 3 * sum(movie["counts"])
    return {str(movie["children"][library["fe"][k]]) for k in range(start, end, 3)}


def empty_exports(library: dict) -> list[str]:
    """Export names that reach no drawing command in any frame, sorted.

    Shapes with no commands, text fields and unknown ids draw nothing.
    """
    reached = {movie_id: _movie_children(library, movie) for movie_id, movie in library["movies"].items()}
    draws = {shape_id for shape_id, commands in library["shapes"].items() if commands}
    changed = True
    while changed:
        changed = False
        for movie_id, children in reached.items():
            if movie_id not in draws and not children.isdisjoint(draws):
                draws.add(movie_id)
                changed = True
    return sorted(name for name, oid in library["exports"].items() if str(oid) not in draws)


def export_frames(library: dict) -> dict[str, int]:
    """Export name -> frame count of its root movie clip; a shape has one frame."""
    movies = library["movies"]
    return {name: len(movies[str(oid)]["counts"]) if str(oid) in movies else 1
            for name, oid in library["exports"].items()}
