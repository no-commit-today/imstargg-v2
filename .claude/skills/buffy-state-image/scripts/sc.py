"""Decode the game's SC2 files (buddy.sc v5, ui.sc v6) into shapes, movie clips, matrix banks and textures.

File layout: b"SC", version (LE uint32, 5 or 6), two bytes (0) more for v6 only, header size (LE uint32),
header flatbuffer, body. The body is header field 11 (compressed_size) bytes when the field is there and the
rest of the file otherwise; it holds one zstd frame, and bytes after the frame are padding. Decompressed, it is
DataStorage (size-prefixed) followed, from the header's resources_offset, by six size-prefixed flatbuffers:
ExportNames, TextFields, Shapes, MovieClips, Modifiers, Textures. When header field 12
(external_matrix_bank_size) is set, that many bytes right after the body are the external matrix banks, which
are used instead of the matrix banks inside DataStorage.
Schema: sc-workshop/SupercellFlash sc2_schemas and MatrixBank::load_external (MIT). Standard library only
(Python 3.14 compression.zstd).

Omitted scalar fields read as 0, so a shape, movie clip or bank number can be 0. The frame element offset
is the exception: its schema default 0xFFFFFFFF means "none". Anything whose meaning is unknown stops with
DecodeError instead of being guessed.
"""
import hashlib
import struct
from dataclasses import dataclass, field
from typing import NamedTuple

from compression import zstd

VERSIONS = (5, 6)
# Header precision -> divisor of the half matrices inside DataStorage (as map-render sc2.py).
PRECISION = {2: 20.0, 3: 1024.0}
# MovieClip fields: 0 id, 1 export name, 2 frame rate, 3 frame count, 4 flag, 5 children, 6 child names,
# 7 child blending, 8 frames, 9 frame element offset, 10 bank index, 11 9-slice scaling grid, 12 short frames.
MOVIE_FIELDS = frozenset(range(13))
SCALE_GRID_FIELD = 11
NO_OFFSET = 0xFFFFFFFF
NONE = 0xFFFF  # no matrix / no color in a frame element
VERTEX = struct.Struct("<ffHH")  # x, y, u, v
UV_SCALE = 65535.0
TEXT_FIELD_ID = "H38x"  # 40-byte TextField struct; the first ushort is its id
MODIFIER = "HBx"  # id, type, padding
# External matrix banks: 16 matrices per compressed block, at most 0xFFFF matrices per bank
# (0xFFFF itself is NONE), scale and skew / 1024, translation / 20.
BLOCK = 16
MAX_MATRICES = 0xFFFF
_SCALE = tuple(((value ^ 0x8000) - 0x8000) / 1024 for value in range(0x10000))
_TRANSLATION = tuple(((value ^ 0x8000) - 0x8000) / 20 for value in range(0x10000))


class DecodeError(ValueError):
    """The file is not an SC2 file this decoder can read without guessing."""


class Command(NamedTuple):
    texture: int
    vertices: tuple[tuple[float, float, float, float], ...]  # (x, y, u, v); u and v are 0 to 1


class Movie(NamedTuple):
    children: tuple[int, ...]
    child_names: tuple[str | None, ...]
    blends: tuple[int, ...]
    frame_counts: tuple[int, ...]
    element_offset: int
    bank: int = 0
    scale_grid: bool = False


class Bank(NamedTuple):
    matrices: tuple[tuple[float, ...], ...]  # (a, b, c, d, tx, ty)
    colors: tuple[tuple[int, ...], ...]  # (r_mul, g_mul, b_mul, a_mul, r_add, g_add, b_add)


@dataclass(repr=False, eq=False)
class Library:
    version: int = 0
    sha256: str = ""
    exports: dict[str, int] = field(default_factory=dict)
    duplicate_exports: dict[str, tuple[int, ...]] = field(default_factory=dict)
    shapes: dict[int, tuple[Command, ...]] = field(default_factory=dict)
    movies: dict[int, Movie] = field(default_factory=dict)
    elements: tuple[int, ...] = ()  # frame elements: (child index, matrix index, color index) triples
    banks: list[Bank] = field(default_factory=list)
    modifiers: dict[int, int] = field(default_factory=dict)
    text_fields: frozenset[int] = frozenset()
    textures: list[bytes] = field(default_factory=list)  # the high-resolution KTX of each texture set
    counts: dict[str, int] = field(default_factory=dict)

    def __repr__(self):
        return f"Library(version={self.version}, sha256={self.sha256!r}, counts={self.counts})"

    def export_id(self, name: str) -> int:
        if name in self.duplicate_exports:
            raise DecodeError(f"export name {name!r} names ids {list(self.duplicate_exports[name])}")
        if name not in self.exports:
            raise DecodeError(f"no export name {name!r}")
        return self.exports[name]

    def frame_elements(self, movie_id: int, frame: int) -> list[tuple[int, int, int]]:
        """(child index, matrix index, color index) of each element in the frame; NONE (0xFFFF) is none."""
        movie = self.movies.get(movie_id)
        if movie is None:
            raise DecodeError(f"{movie_id} is not a movie clip")
        if not 0 <= frame < len(movie.frame_counts):
            raise DecodeError(f"movie clip {movie_id} has {len(movie.frame_counts)} frame(s); no frame {frame}")
        if movie.element_offset == NO_OFFSET:
            raise DecodeError(f"movie clip {movie_id} has frames but no frame element offset")
        start = movie.element_offset + 3 * sum(movie.frame_counts[:frame])
        end = start + 3 * movie.frame_counts[frame]
        if end > len(self.elements):
            raise DecodeError(f"movie clip {movie_id} frame {frame} runs past the {len(self.elements)} frame elements")
        bank = self.banks[movie.bank] if movie.bank < len(self.banks) else Bank((), ())
        out = []
        for k in range(start, end, 3):
            child, matrix, color = self.elements[k], self.elements[k + 1], self.elements[k + 2]
            if child >= len(movie.children):
                raise DecodeError(f"movie clip {movie_id} frame {frame} shows child {child} of {len(movie.children)}")
            if matrix != NONE and matrix >= len(bank.matrices):
                raise DecodeError(f"movie clip {movie_id} frame {frame} uses matrix {matrix} of bank {movie.bank}, "
                                  f"which has {len(bank.matrices)}")
            if color != NONE and color >= len(bank.colors):
                raise DecodeError(f"movie clip {movie_id} frame {frame} uses color {color} of bank {movie.bank}, "
                                  f"which has {len(bank.colors)}")
            out.append((child, matrix, color))
        return out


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
        return struct.unpack_from(f"<{count}{fmt}", self.buf, start) if count else ()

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
    if start < 0 or count < 0 or start + count > len(buf):
        raise DecodeError(f"{count} bytes at {start} run past the end of a {len(buf)}-byte buffer")
    return bytes(buf[start:start + count])


def _follow(buf, position):
    return position + struct.unpack_from("<I", buf, position)[0]


def _root(buf, position):
    return _Table(buf, _follow(buf, position))


def _bits(value, width, shift):
    """The signed width-bit field of value at shift (SupercellFlash extract_bits)."""
    part = (value >> shift) & ((1 << width) - 1)
    return part - (1 << width) if part >> (width - 1) else part


def read_sc(raw: bytes) -> Library:
    """Decode a raw SC2 v5 or v6 file."""
    try:
        return _read_sc(bytes(raw))
    except (struct.error, IndexError, UnicodeDecodeError, zstd.ZstdError) as error:
        raise DecodeError(f"malformed SC file: {error}") from error


def _read_sc(raw):
    if len(raw) < 10 or raw[:2] != b"SC":
        raise DecodeError("not an SC file")
    version = struct.unpack_from("<I", raw, 2)[0]
    if version not in VERSIONS:
        raise DecodeError(f"SC2 v5 or v6 only (found version {version})")
    position = 6
    if version == 6:
        if raw[6:8] != b"\0\0":
            raise DecodeError(f"SC2 v6 has bytes {raw[6:8].hex()} after the version; only 0000 is known")
        position = 8
    header_size = struct.unpack_from("<I", raw, position)[0]
    head = _root(_slice(raw, position + 4, header_size), 0)
    header = {
        "translation_precision": head.scalar(0, "I"),
        "scale_precision": head.scalar(1, "I"),
        "shape_count": head.scalar(2, "I"),
        "movie_clips_count": head.scalar(3, "I"),
        "texture_count": head.scalar(4, "I"),
        "text_fields_count": head.scalar(5, "I"),
        "resources_offset": head.scalar(8, "I"),
    }

    body_start = position + 4 + header_size
    if head.has(11):
        body = _slice(raw, body_start, head.scalar(11, "I"))
        body_end = body_start + len(body)
    else:
        body, body_end = raw[body_start:], None
    decompressor = zstd.ZstdDecompressor()
    data = decompressor.decompress(body)
    if not decompressor.eof:
        raise DecodeError("incomplete zstd frame: the SC body is cut short")

    external = None
    external_size = head.scalar(12, "I")
    if external_size:
        if body_end is None:
            raise DecodeError("the header gives an external matrix bank size (field 12) but no body size (field 11)")
        external = decode_external_banks(_slice(raw, body_end, external_size))

    storage = _root(_slice(data, 4, struct.unpack_from("<I", data, 0)[0]), 0)
    position = header["resources_offset"]
    roots = []
    for _ in range(6):
        size = struct.unpack_from("<I", data, position)[0]
        roots.append(_root(_slice(data, position + 4, size), 0))
        position += 4 + size
    export_root, text_root, shape_root, movie_root, modifier_root, texture_root = roots

    strings = storage.strings(0)
    elements = storage.scalars(4, "H")
    points = storage.bytes_(5)

    names = {}
    export_ids, export_refs = export_root.scalars(0, "H"), export_root.scalars(1, "I")
    if len(export_ids) != len(export_refs):
        raise DecodeError(f"{len(export_ids)} export ids but {len(export_refs)} export names")
    for oid, ref in zip(export_ids, export_refs):
        names.setdefault(strings[ref], set()).add(oid)
    exports = {name: next(iter(ids)) for name, ids in names.items() if len(ids) == 1}
    duplicate_exports = {name: tuple(sorted(ids)) for name, ids in names.items() if len(ids) > 1}

    text_fields = [row[0] for row in text_root.structs(0, TEXT_FIELD_ID)]
    _once("text field", text_fields)

    shapes = {}
    for shape in shape_root.tables(0):
        oid = shape.scalar(0, "H")
        if oid in shapes:
            raise DecodeError(f"shape {oid} is listed twice")
        commands = []
        for _unknown, texture, count, offset in shape.structs(1, "4I"):
            if texture >= header["texture_count"]:
                raise DecodeError(f"shape {oid} uses texture index {texture}; "
                                  f"the header has {header['texture_count']} texture(s)")
            vertices = tuple((x, y, u / UV_SCALE, v / UV_SCALE) for x, y, u, v
                             in VERTEX.iter_unpack(_slice(points, offset * VERTEX.size, count * VERTEX.size)))
            commands.append(Command(texture, vertices))
        shapes[oid] = tuple(commands)

    modifiers = {}
    for oid, modifier_type in modifier_root.structs(0, MODIFIER):
        if oid in modifiers:
            raise DecodeError(f"modifier {oid} is listed twice")
        modifiers[oid] = modifier_type

    movies = _read_movies(movie_root, strings)

    object_types = (("shape", set(shapes)), ("movie clip", set(movies)), ("text field", set(text_fields)),
             ("modifier", set(modifiers)))
    for k, (first, ids) in enumerate(object_types):
        for second, others in object_types[k + 1:]:
            if both := sorted(ids & others):
                raise DecodeError(f"id {both[0]} is a {first} and a {second}")

    texture_sets = texture_root.tables(0)
    for key, found in (("shape_count", len(shapes)), ("movie_clips_count", len(movies)),
                       ("text_fields_count", len(text_fields)), ("texture_count", len(texture_sets))):
        if header[key] != found:
            raise DecodeError(f"header {key} is {header[key]} but the file holds {found}")
    textures = [_high_resolution(k, texture_set) for k, texture_set in enumerate(texture_sets)]

    banks = external if external is not None else _read_banks(storage, header)
    counts = {
        "shapes": len(shapes),
        "movies": len(movies),
        "exports": len(names),
        "textFields": len(text_fields),
        "textures": len(textures),
        "banks": len(banks),
        "matrices": sum(len(bank.matrices) for bank in banks),
        "colors": sum(len(bank.colors) for bank in banks),
    }
    return Library(version=version, sha256=hashlib.sha256(raw).hexdigest(), exports=exports,
                   duplicate_exports=duplicate_exports, shapes=shapes, movies=movies, elements=elements,
                   banks=banks, modifiers=modifiers, text_fields=frozenset(text_fields), textures=textures,
                   counts=counts)


def _once(object_type, ids):
    seen = set()
    for oid in ids:
        if oid in seen:
            raise DecodeError(f"{object_type} {oid} is listed twice")
        seen.add(oid)


def _read_movies(movie_root, strings):
    movies = {}
    for table in movie_root.tables(0):
        oid = table.scalar(0, "H")
        if oid in movies:
            raise DecodeError(f"movie clip {oid} is listed twice")
        unknown = [index for index in table.present() if index not in MOVIE_FIELDS]
        if unknown:
            raise DecodeError(f"movie clip {oid} has unknown fields {unknown}")
        children = tuple(table.scalars(5, "H"))
        refs = table.scalars(6, "I")
        if refs and len(refs) != len(children):
            raise DecodeError(f"movie clip {oid} has {len(children)} children but {len(refs)} child names")
        # String 0 is the empty string: a child without a name.
        child_names = tuple(strings[ref] or None for ref in refs) if refs else (None,) * len(children)
        blends = tuple(table.bytes_(7))
        if blends and len(blends) != len(children):
            raise DecodeError(f"movie clip {oid} has {len(children)} children but {len(blends)} blend modes")
        frames, short_frames = table.structs(8, "II"), table.scalars(12, "H")
        if frames and short_frames:
            raise DecodeError(f"movie clip {oid} has both frames and short frames")
        movies[oid] = Movie(
            children=children,
            child_names=child_names,
            blends=blends or (0,) * len(children),
            frame_counts=tuple(frame[0] for frame in frames) if frames else tuple(short_frames),
            element_offset=table.scalar(9, "I") if table.has(9) else NO_OFFSET,
            bank=table.scalar(10, "I"),
            scale_grid=table.has(SCALE_GRID_FIELD),
        )
    return movies


def _high_resolution(index, texture_set):
    for key, slot in (("low", 0), ("high", 1)):
        texture = texture_set.table(slot)
        if texture is not None and texture.has(5):
            raise DecodeError(f"texture set {index} ({key} resolution) points to an external texture file")
    texture = texture_set.table(1)
    if texture is None or not texture.has(4):
        raise DecodeError(f"texture set {index} has no embedded high-resolution texture")
    return texture.bytes_(4)


def _read_banks(storage, header):
    banks = []
    for index, bank in enumerate(storage.tables(6)):
        full = bank.structs(0, "6f")
        half = bank.structs(2, "6h")
        if full and half:
            raise DecodeError(f"matrix bank {index} has both full and half matrices; their order is unknown")
        if half:
            scale = _precision(header, "scale_precision")
            translation = _precision(header, "translation_precision")
            matrices = tuple((a / scale, b / scale, c / scale, d / scale, tx / translation, ty / translation)
                             for a, b, c, d, tx, ty in half)
        else:
            matrices = tuple(full)
        banks.append(Bank(matrices, tuple(bank.structs(1, "7B"))))
    return banks


def _precision(header, key):
    value = header[key]
    if value not in PRECISION:
        raise DecodeError(f"header {key} is {value}; half matrices need precision 2 (/20) or 3 (/1024)")
    return PRECISION[value]


def decode_external_banks(chunk: bytes) -> list[Bank]:
    """The external matrix banks (SupercellFlash MatrixBank::load_external), in bank index order."""
    try:
        return _decode_external_banks(bytes(chunk))
    except (struct.error, IndexError, zstd.ZstdError) as error:
        raise DecodeError(f"malformed external matrix banks: {error}") from error


def _decode_external_banks(chunk):
    size = struct.unpack_from("<I", chunk, 0)[0]
    root = _root(_slice(chunk, 4, size), 0)
    base = 4 + size
    banks = {}
    for table in root.tables(0):
        (index, offset, compressed_size, decompressed_size, block_count, word_count, short_count, float_count,
         color_count, _clip_offset, clip_size) = (table.scalar(k, "I") for k in range(11))
        if index in banks:
            raise DecodeError(f"external matrix bank {index} is listed twice")
        if clip_size:
            raise DecodeError(f"external matrix bank {index} holds {clip_size} bytes of movie clip data; "
                              "that is not supported")
        data = zstd.decompress(_slice(chunk, base + offset, compressed_size))
        if len(data) != decompressed_size:
            raise DecodeError(f"external matrix bank {index} decompresses to {len(data)} bytes, "
                              f"not {decompressed_size}")
        banks[index] = _external_bank(index, data, block_count, word_count, short_count, float_count, color_count)
    if sorted(banks) != list(range(len(banks))):
        raise DecodeError(f"external matrix bank indices are {sorted(banks)}; expected 0 to {len(banks) - 1}")
    return [banks[k] for k in range(len(banks))]


def _external_bank(index, data, block_count, word_count, short_count, float_count, color_count):
    """Float matrices (24 bytes each), int32 block words, a uint16 array (short matrices, then base matrices
    and delta records of the compressed blocks), colors (7 bytes each)."""
    uncompressed = float_count + short_count
    if uncompressed % BLOCK:
        raise DecodeError(f"external matrix bank {index}: {float_count} float and {short_count} short matrices "
                          f"are not a multiple of {BLOCK}")
    total = min(max(uncompressed, block_count * BLOCK), MAX_MATRICES)
    uncompressed = min(uncompressed, MAX_MATRICES)
    blocks_at = float_count * 24
    words_at = blocks_at + block_count * 4
    colors_at = words_at + word_count * 2
    floats = struct.unpack_from(f"<{float_count * 6}f", data, 0)
    blocks = struct.unpack_from(f"<{block_count}i", data, blocks_at)
    words = struct.unpack_from(f"<{word_count}H", data, words_at)
    color_bytes = _slice(data, colors_at, color_count * 7)

    matrices = [floats[k:k + 6] for k in range(0, len(floats), 6)]
    shorts = uncompressed - float_count
    if shorts * 6 > word_count:
        raise DecodeError(f"external matrix bank {index}: {shorts} short matrices need more than {word_count} words")
    scale, translation = _SCALE, _TRANSLATION
    values = iter(words[:shorts * 6])
    matrices += [(scale[a], scale[b], scale[c], scale[d], translation[x], translation[y])
                 for a, b, c, d, x, y in zip(values, values, values, values, values, values)]

    i = uncompressed
    while i < total:
        word = blocks[i >> 4]
        offset, base = word >> 13, word & 0x1FFF
        if offset < 0:
            raise DecodeError(f"external matrix bank {index}: block {i >> 4} has a negative delta offset")
        if base * 6 + 6 > word_count:
            raise DecodeError(f"external matrix bank {index}: block {i >> 4} base matrix {base} is past the words")
        a, b, c, d, tx, ty = words[base * 6:base * 6 + 6]
        for _ in range(min(BLOCK, total - i)):
            flags = words[offset]
            if flags & 3:
                encoding = flags & 0xF
                if encoding == 1:
                    packed = flags | words[offset + 1] << 16
                    tx += _bits(packed, 14, 4)
                    ty += _bits(packed, 14, 18)
                    offset += 2
                elif encoding == 2:
                    packed = flags | words[offset + 1] << 16
                    a += _bits(packed, 7, 4)
                    d += _bits(packed, 7, 11)
                    tx += _bits(packed, 7, 18)
                    ty += _bits(packed, 7, 25)
                    offset += 2
                elif encoding == 3:
                    packed = flags | words[offset + 1] << 16 | words[offset + 2] << 32
                    a += _bits(packed, 11, 4)
                    d += _bits(packed, 11, 15)
                    tx += _bits(packed, 11, 26)
                    ty += _bits(packed, 11, 37)
                    offset += 3
                elif encoding == 5:
                    packed = flags | words[offset + 1] << 16 | words[offset + 2] << 32
                    a += _bits(packed, 7, 4)
                    b += _bits(packed, 7, 11)
                    c += _bits(packed, 7, 18)
                    d += _bits(packed, 7, 25)
                    tx += _bits(packed, 8, 32)
                    ty += _bits(packed, 8, 40)
                    offset += 3
                elif encoding == 6:
                    packed = flags | words[offset + 1] << 16 | words[offset + 2] << 32
                    tail = words[offset + 1] | words[offset + 2] << 16 | words[offset + 3] << 32
                    a += _bits(packed, 10, 4)
                    b += _bits(packed, 10, 14)
                    c += _bits(packed, 10, 24)
                    d += _bits(packed, 10, 34)
                    tx += _bits(tail, 10, 28)
                    ty += _bits(tail, 10, 38)
                    offset += 4
                elif encoding == 7:
                    packed = flags | words[offset + 1] << 16 | words[offset + 2] << 32
                    tail = words[offset + 2] | words[offset + 3] << 16 | words[offset + 4] << 32
                    a += _bits(packed, 12, 4)
                    b += _bits(packed, 12, 16)
                    c += _bits(packed, 12, 28)
                    d += _bits(tail, 12, 8)
                    tx += _bits(tail, 14, 20)
                    ty += _bits(tail, 14, 34)
                    offset += 5
                elif encoding == 0xF:
                    a += words[offset + 1]
                    b += words[offset + 2]
                    c += words[offset + 3]
                    d += words[offset + 4]
                    tx += words[offset + 5]
                    ty += words[offset + 6]
                    offset += 7
                else:
                    raise DecodeError(f"unknown matrix encoding {encoding}")
            else:
                tx += _bits(flags, 7, 2)
                ty += _bits(flags, 7, 9)
                offset += 1
            matrices.append((scale[a & 0xFFFF], scale[b & 0xFFFF], scale[c & 0xFFFF], scale[d & 0xFFFF],
                             translation[tx & 0xFFFF], translation[ty & 0xFFFF]))
        i += BLOCK

    colors = iter(color_bytes)
    return Bank(tuple(matrices), tuple(zip(colors, colors, colors, colors, colors, colors, colors)))


def check_expected(library: Library, expected: dict) -> list[str]:
    """Differences between the library and its entry (by sha256) in decode-expected.json."""
    entry = expected.get(library.sha256)
    if entry is None:
        return [f"no expected values for {library.sha256}"]
    problems = []
    if entry.get("version") != library.version:
        problems.append(f"version: expected {entry.get('version')}, found {library.version}")
    counts = entry.get("counts", {})
    for key in sorted(set(counts) | set(library.counts)):
        if counts.get(key) != library.counts.get(key):
            problems.append(f"counts.{key}: expected {counts.get(key)}, found {library.counts.get(key)}")
    modifiers = {int(oid): modifier_type for oid, modifier_type in entry.get("modifiers", {}).items()}
    for oid in sorted(set(modifiers) | set(library.modifiers)):
        if modifiers.get(oid) != library.modifiers.get(oid):
            problems.append(f"modifiers.{oid}: expected {modifiers.get(oid)}, found {library.modifiers.get(oid)}")
    return problems
