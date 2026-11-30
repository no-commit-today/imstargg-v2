import struct
import unittest

from compression import zstd

import sc
from sc import Bank, DecodeError, Library, Movie, check_expected, decode_external_banks, read_sc

NONE = 0xFFFF

# Delta records of the external matrix bank, written from the bit layout of SupercellFlash
# MatrixBank::load_external: after the 4-bit encoding, the fields follow one another from bit 4 and fill
# the record's 16-bit words exactly. (The decoder reads the same bits through the reference's two
# packed windows; this encoder places them at absolute positions, so the two are written separately.)
LAYOUT = {
    1: (2, (("tx", 14), ("ty", 14))),
    2: (2, (("a", 7), ("d", 7), ("tx", 7), ("ty", 7))),
    3: (3, (("a", 11), ("d", 11), ("tx", 11), ("ty", 11))),
    5: (3, (("a", 7), ("b", 7), ("c", 7), ("d", 7), ("tx", 8), ("ty", 8))),
    6: (4, (("a", 10), ("b", 10), ("c", 10), ("d", 10), ("tx", 10), ("ty", 10))),
    7: (5, (("a", 12), ("b", 12), ("c", 12), ("d", 12), ("tx", 14), ("ty", 14))),
}
FIELDS = ("a", "b", "c", "d", "tx", "ty")
# Bank table fields of ExternalMatrixBank.fbs.
INDEX, OFFSET, SIZE, DECOMPRESSED, BLOCKS, WORDS, SHORTS, FLOATS, COLORS, CLIP_OFFSET, CLIP_SIZE = range(11)


def record(encoding, **delta):
    """The 16-bit words of one delta record. encoding 0 is the one-word record whose low two bits are 0."""
    if encoding == 0:
        tx, ty = delta.get("tx", 0), delta.get("ty", 0)
        assert -64 <= tx < 64 and -64 <= ty < 64
        return [(tx & 0x7F) << 2 | (ty & 0x7F) << 9]
    if encoding == 0xF:
        return [0xF] + [delta.get(name, 0) & 0xFFFF for name in FIELDS]
    words, fields = LAYOUT[encoding]
    value, position = encoding, 4
    for name, width in fields:
        part = delta.get(name, 0)
        assert -(1 << (width - 1)) <= part < 1 << (width - 1), (name, part, width)
        value |= (part & ((1 << width) - 1)) << position
        position += width
    assert position == 16 * words
    return [(value >> (16 * k)) & 0xFFFF for k in range(words)]


def as_matrix(raw):
    """(a, b, c, d, tx, ty) of 16-bit sums: low 16 bits read as int16, then /1024 and /20."""
    signed = [((value & 0xFFFF) ^ 0x8000) - 0x8000 for value in raw]
    return tuple(v / 1024 for v in signed[:4]) + tuple(v / 20 for v in signed[4:])


def summed(base, *deltas):
    return [base[k] + sum(delta.get(name, 0) for delta in deltas) for k, name in enumerate(FIELDS)]


def bank_data(floats=(), shorts=(), blocks=(), words=(), colors=()):
    """(decompressed bank buffer, its table fields): floats, int32 block words, uint16 array, colors.

    The uint16 array holds the short matrices first and then whatever `words` adds (base matrices of
    compressed blocks and the delta stream).
    """
    array = [value & 0xFFFF for matrix in shorts for value in matrix] + [value & 0xFFFF for value in words]
    data = b"".join(struct.pack("<6f", *matrix) for matrix in floats)
    data += struct.pack(f"<{len(blocks)}i", *blocks)
    data += struct.pack(f"<{len(array)}H", *array)
    data += b"".join(struct.pack("<7B", *color) for color in colors)
    fields = {BLOCKS: len(blocks), WORDS: len(array), SHORTS: len(shorts), FLOATS: len(floats), COLORS: len(colors)}
    return data, fields


def block(offset, base):
    return offset << 13 | base


def flatbuffer(banks):
    """An ExternalMatrixBanks flatbuffer: a root table whose field 0 is a vector of bank tables.

    Bank fields are uint32 scalars; a field whose value is 0 is left out, as in the 70.648 ui.sc.
    """
    out = bytearray(4)
    # Root table: vtable (4 + 2 bytes, padded to 8), then the table (soffset + field 0 uoffset).
    vtable = len(out)
    out += struct.pack("<HHHxx", 6, 8, 4)
    root = len(out)
    out += struct.pack("<iI", root - vtable, 0)
    struct.pack_into("<I", out, 0, root)
    vector = len(out)
    struct.pack_into("<I", out, root + 4, vector - (root + 4))
    out += struct.pack("<I", len(banks)) + bytes(4 * len(banks))
    for k, fields in enumerate(banks):
        present = {index: value for index, value in fields.items() if value}
        slots = max(present, default=-1) + 1
        vtable = len(out)
        out += bytes(4 + 2 * slots)
        out += bytes(-len(out) % 4)
        table = len(out)
        out += struct.pack("<i", table - vtable)
        for index, value in sorted(present.items()):
            struct.pack_into("<H", out, vtable + 4 + 2 * index, len(out) - table)
            out += struct.pack("<I", value)
        struct.pack_into("<HH", out, vtable, 4 + 2 * slots, len(out) - table)
        slot = vector + 4 + 4 * k
        struct.pack_into("<I", out, slot, table - slot)
    return bytes(out)


def external_chunk(*banks):
    """The external matrix bank chunk: descriptor size, descriptor, then each bank's zstd data.

    Each bank is (decompressed data, fields); offsets, sizes and the index (by position) are filled in
    unless the fields already give them.
    """
    tables, payload = [], b""
    for position, (data, fields) in enumerate(banks):
        compressed = zstd.compress(data)
        tables.append({INDEX: position, OFFSET: len(payload), SIZE: len(compressed), DECOMPRESSED: len(data)}
                      | fields)
        payload += compressed
    descriptor = flatbuffer(tables)
    return struct.pack("<I", len(descriptor)) + descriptor + payload


BASE = (1024, 0, 0, 1024, 100, -40)
# One delta per encoding, at or near the ends of each field's range so sign extension shows.
DELTAS = {
    0: {"tx": 5, "ty": -3},
    1: {"tx": -8000, "ty": 8191},
    2: {"a": -64, "d": 63, "tx": -5, "ty": 7},
    3: {"a": -1024, "d": 1023, "tx": -1000, "ty": 999},
    5: {"a": 1, "b": -2, "c": 3, "d": -4, "tx": -128, "ty": 127},
    6: {"a": -512, "b": 511, "c": -300, "d": 300, "tx": -511, "ty": 510},
    7: {"a": -2048, "b": 2047, "c": -1000, "d": 1000, "tx": -8192, "ty": 8191},
    15: {"a": -1024, "b": 512, "c": -512, "d": 2048, "tx": -2000, "ty": 3000},
}


def one_block(*records, base=BASE):
    """A bank of one compressed block: the base matrix at uint16 index 0, then the records, padded to 16."""
    stream = [word for words in records for word in words]
    stream += [0] * (16 - len(records))
    return bank_data(blocks=[block(6, 0)], words=list(base) + stream)


class ExternalBankTest(unittest.TestCase):
    def test_each_encoding_adds_its_delta_to_the_base_matrix(self):
        for encoding, delta in DELTAS.items():
            with self.subTest(encoding=encoding):
                (bank,) = decode_external_banks(external_chunk(one_block(record(encoding, **delta))))
                self.assertEqual(len(bank.matrices), 16)
                self.assertEqual(bank.matrices[0], as_matrix(summed(BASE, delta)))
                # The zero one-word records that pad the block keep the running value.
                self.assertEqual(bank.matrices[15], bank.matrices[0])

    def test_deltas_accumulate_within_a_block(self):
        first, second = {"a": 10, "d": -10, "tx": 3}, {"tx": -100, "ty": 50}
        (bank,) = decode_external_banks(external_chunk(one_block(record(2, **first), record(1, **second))))
        self.assertEqual(bank.matrices[0], as_matrix(summed(BASE, first)))
        self.assertEqual(bank.matrices[1], as_matrix(summed(BASE, first, second)))

    def test_sums_wrap_to_signed_16_bits(self):
        base = (-1, 0, 0, 1024, 32767, -32768)
        (bank,) = decode_external_banks(external_chunk(
            one_block(record(2, a=2, tx=1, ty=-1), base=base)))
        self.assertEqual(bank.matrices[0], (1 / 1024, 0.0, 0.0, 1.0, -32768 / 20, 32767 / 20))

    def test_low_nibble_4_is_a_small_translation(self):
        """flags 0x0004 has its low two bits clear, so it is the one-word record with tx +1 (not an error)"""
        (bank,) = decode_external_banks(external_chunk(one_block([0x0004])))
        self.assertEqual(bank.matrices[0], as_matrix(summed(BASE, {"tx": 1})))

    def test_unknown_encoding_is_an_error(self):
        for encoding in (9, 10, 11, 13, 14):
            with self.subTest(encoding=encoding), self.assertRaisesRegex(DecodeError, f"unknown matrix encoding {encoding}$"):
                decode_external_banks(external_chunk(one_block([encoding, 0, 0, 0, 0, 0, 0])))

    def test_float_and_short_matrices_come_before_the_compressed_ones(self):
        floats = [(0.5, 0.0, 0.0, 2.0, 10.25, -3.0), (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)]
        shorts = [(512, 0, 0, -512, 20 * k, -10) for k in range(14)]
        delta = {"a": -3, "b": 4, "c": -5, "d": 6, "tx": -7, "ty": 8}
        colors = [(255, 128, 0, 200, 10, 20, 30), (1, 2, 3, 4, 5, 6, 7)]
        # Block words are read by absolute block number: block 0 (the float and short matrices) is
        # never read; block 1 takes short matrix 3 as its base and its records from after the shorts.
        data, fields = bank_data(floats=floats, shorts=shorts, blocks=[0, block(14 * 6, 3)],
                                 words=record(5, **delta) + [0] * 15, colors=colors)
        (bank,) = decode_external_banks(external_chunk((data, fields)))
        self.assertEqual(len(bank.matrices), 32)
        self.assertEqual(bank.matrices[:2], tuple(floats))
        self.assertEqual(bank.matrices[2:16], tuple((0.5, 0.0, 0.0, -0.5, float(k), -0.5) for k in range(14)))
        self.assertEqual(bank.matrices[16], as_matrix(summed(shorts[3], delta)))
        self.assertEqual(bank.matrices[31], bank.matrices[16])
        self.assertEqual(bank.colors, tuple(colors))

    def test_banks_are_ordered_by_their_index(self):
        first, second = one_block(record(0, tx=1)), one_block(record(0, tx=2))
        chunk = external_chunk((first[0], first[1] | {INDEX: 1}), (second[0], second[1] | {INDEX: 0}))
        banks = decode_external_banks(chunk)
        self.assertEqual([bank.matrices[0][4] for bank in banks], [102 / 20, 101 / 20])

    def test_bank_indices_must_be_0_to_n_minus_1(self):
        first, second = one_block(record(0)), one_block(record(0))
        for indices in ((0, 2), (1, 1)):
            with self.subTest(indices=indices), self.assertRaises(DecodeError):
                decode_external_banks(external_chunk((first[0], first[1] | {INDEX: indices[0]}),
                                                     (second[0], second[1] | {INDEX: indices[1]})))

    def test_malformed_banks_are_errors(self):
        data, fields = one_block(record(0))
        cases = {
            "decompressed size": (data, fields | {DECOMPRESSED: len(data) + 1}),
            "uncompressed count not a multiple of 16": bank_data(floats=[(1, 0, 0, 1, 0, 0)], blocks=[0]),
            "movie clip data": (data, fields | {CLIP_OFFSET: len(data), CLIP_SIZE: 4}),
            "delta past the uint16 array": bank_data(blocks=[block(6, 0)], words=list(BASE) + [0] * 15),
            "negative delta offset": bank_data(blocks=[-1 << 13], words=list(BASE) + [0] * 16),
        }
        for label, bank in cases.items():
            with self.subTest(label), self.assertRaises(DecodeError):
                decode_external_banks(external_chunk(bank))


class ReadScTest(unittest.TestCase):
    def test_not_an_sc_file_is_an_error(self):
        for raw in (b"", b"PK\x03\x04" + bytes(20), b"SC\x05\x00"):
            with self.subTest(raw[:4]), self.assertRaises(DecodeError):
                read_sc(raw)

    def test_versions_other_than_5_and_6_are_errors(self):
        for version in (4, 7):
            with self.subTest(version), self.assertRaisesRegex(DecodeError, f"found version {version}"):
                read_sc(b"SC" + struct.pack("<I", version) + bytes(20))

    def test_v6_needs_two_zero_bytes_after_the_version(self):
        with self.assertRaisesRegex(DecodeError, "after the version"):
            read_sc(b"SC" + struct.pack("<I", 6) + b"\x01\x00" + bytes(20))


def small_library(**change):
    bank = Bank(matrices=((1.0, 0.0, 0.0, 1.0, 0.0, 0.0), (2.0, 0.0, 0.0, 2.0, 1.0, 1.0)),
                colors=((255, 255, 255, 128, 0, 0, 0),))
    movie = Movie(children=(10, 11), child_names=("icon_ph", None), blends=(0, 8), frame_counts=(2, 1),
                  element_offset=3, bank=0, scale_grid=False)
    elements = (9, 9, 9, 0, 1, NONE, 1, NONE, 0, 0, 0, 0)
    fields = dict(version=6, sha256="ab" * 32, exports={"border": 20}, duplicate_exports={"twice": (20, 21)},
                  movies={20: movie}, elements=elements, banks=[bank], modifiers={30: 38},
                  counts={"shapes": 0, "movies": 1})
    return Library(**(fields | change))


class LibraryTest(unittest.TestCase):
    def test_export_id(self):
        library = small_library()
        self.assertEqual(library.export_id("border"), 20)
        for name in ("missing", "twice"):
            with self.subTest(name), self.assertRaises(DecodeError):
                library.export_id(name)

    def test_frame_elements(self):
        library = small_library()
        self.assertEqual(library.frame_elements(20, 0), [(0, 1, NONE), (1, NONE, 0)])
        self.assertEqual(library.frame_elements(20, 1), [(0, 0, 0)])
        for frame in (2, -1):
            with self.subTest(frame), self.assertRaises(DecodeError):
                library.frame_elements(20, frame)
        with self.assertRaises(DecodeError):
            library.frame_elements(99, 0)

    def test_frame_elements_out_of_range_are_errors(self):
        movie = small_library().movies[20]
        cases = {
            "child index": ((9, 9, 9, 2, NONE, NONE, 1, NONE, 0, 0, 0, 0), 0),
            "matrix index": ((9, 9, 9, 0, 2, NONE, 1, NONE, 0, 0, 0, 0), 0),
            "color index": ((9, 9, 9, 0, NONE, 1, 1, NONE, 0, 0, 0, 0), 0),
            "past the element buffer": ((9, 9, 9, 0, 0, 0, 0, 0, 0), 1),
        }
        for label, (elements, frame) in cases.items():
            with self.subTest(label), self.assertRaises(DecodeError):
                small_library(elements=elements).frame_elements(20, frame)
        with self.assertRaises(DecodeError):
            small_library(movies={20: movie._replace(element_offset=sc.NO_OFFSET)}).frame_elements(20, 0)


class CheckExpectedTest(unittest.TestCase):
    def test_matching_values_have_no_differences(self):
        library = small_library()
        expected = {library.sha256: {"gameVersion": "70.648", "file": "sc/x.sc", "version": 6,
                                     "counts": {"shapes": 0, "movies": 1}, "modifiers": {"30": 38}}}
        self.assertEqual(check_expected(library, expected), [])

    def test_differences_are_listed(self):
        library = small_library()
        expected = {library.sha256: {"version": 5, "counts": {"shapes": 3, "movies": 1, "banks": 1},
                                     "modifiers": {"30": 39, "31": 40}}}
        problems = check_expected(library, expected)
        self.assertEqual(len(problems), 5, problems)
        self.assertIn("version: expected 5, found 6", problems)
        self.assertIn("counts.shapes: expected 3, found 0", problems)
        self.assertIn("counts.banks: expected 1, found None", problems)
        self.assertIn("modifiers.30: expected 39, found 38", problems)
        self.assertIn("modifiers.31: expected 40, found None", problems)

    def test_unknown_file_has_one_line(self):
        library = small_library()
        self.assertEqual(check_expected(library, {}), [f"no expected values for {library.sha256}"])


if __name__ == "__main__":
    unittest.main()
