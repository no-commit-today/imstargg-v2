import hashlib
import json
import struct
import unittest

from fixtures import ktx, level_sc, replace_body
from sc2 import DecodeError, empty_exports, export_frames, ktx_size, pick_atlas, read_level

# A 20x20 square as a triangle strip; u and v are the raw ushort texture coordinates.
SQUARE = {"tex": 0, "points": [(0, 0, 0, 0), (20, 0, 65535, 0), (0, 20, 0, 65535), (20, 20, 65535, 65535)]}

BASE = {
    "shapes": [{"id": 0, "commands": [SQUARE]}],
    "movies": [{"id": 1, "children": [0], "counts": [1]}],
    "exports": {"tile": 1},
    "banks": [{"half": [], "colors": []}],
    "ktx_files": [ktx(512, 887), ktx(1024, 1774)],
}


def level(**change):
    return level_sc(**(BASE | change))


class ReadLevelTest(unittest.TestCase):
    def test_omitted_shape_id_is_shape_zero(self):
        library, _ = read_level(level(shapes=[{"id": None, "commands": [SQUARE]}],
                                      movies=[{"id": 1, "children": [0], "counts": [1]}], exports={"tile": 1}))
        self.assertIn("0", library["shapes"])
        self.assertEqual(empty_exports(library), [])

    def test_version_is_read_little_endian(self):
        library, _ = read_level(level())
        self.assertEqual(library["version"], 5)
        raw = bytearray(level())
        raw[2:6] = (5).to_bytes(4, "big")
        with self.assertRaisesRegex(DecodeError, "SC2 v5"):
            read_level(bytes(raw))

    def test_non_sc_input_is_an_error(self):
        for raw in (b"", b"PK\x03\x04" + bytes(20), level()[:40]):
            with self.subTest(raw[:4]), self.assertRaises(DecodeError):
                read_level(raw)

    def test_unfinished_zstd_frame_is_an_error(self):
        for raw in (level()[:-1], level()[:-5], level(trailing=b"\0\0")[:-3]):
            with self.subTest(len(raw)), self.assertRaisesRegex(DecodeError, "incomplete zstd frame"):
                read_level(raw)

    def test_vectors_past_their_buffer_are_errors(self):
        def long_ktx(body):
            self.assertEqual(bytes(body[-64:]), ktx(1024, 1774))
            struct.pack_into("<I", body, len(body) - 68, 65)

        def long_name(body):
            struct.pack_into("<I", body, body.index(b"\x04\x00\x00\x00tile\x00"), 10_000)

        read_level(replace_body(level(), lambda body: None))
        for label, edit in (("ktx", long_ktx), ("export name", long_name)):
            with self.subTest(label), self.assertRaisesRegex(DecodeError, "past the end"):
                read_level(replace_body(level(), edit))

    def test_half_matrices_use_the_header_precision(self):
        library, _ = read_level(level(banks=[{"half": [(1024, 0, 0, 1024, 40, -20)], "colors": []}],
                                      header={"translation_precision": 2, "scale_precision": 3}))
        self.assertEqual(library["banks"][0]["matrices"][0], [1.0, 0.0, 0.0, 1.0, 2.0, -1.0])

        library, _ = read_level(level(banks=[{"half": [(1024, 0, 0, 1024, 40, -20)], "colors": []}],
                                      header={"translation_precision": 3, "scale_precision": 2}))
        self.assertEqual(library["banks"][0]["matrices"][0], [51.2, 0.0, 0.0, 51.2, 40 / 1024, -20 / 1024])

    def test_full_matrices_and_colors_are_read(self):
        library, _ = read_level(level(banks=[{"full": [(0.5, 0.0, 0.0, 2.0, 10.25, -3.0)],
                                              "colors": [(255, 128, 0, 200, 10, 20, 30)]}]))
        self.assertEqual(library["banks"], [{"matrices": [[0.5, 0.0, 0.0, 2.0, 10.25, -3.0]],
                                             "colors": [[255, 128, 0, 200, 10, 20, 30]]}])
        self.assertEqual(library["stats"]["banks"], [{"full": 1, "half": 0, "colors": 1}])

    def test_blending_frames_and_bank_are_read(self):
        library, _ = read_level(level(movies=[{"id": 1, "children": [0, 0], "blend": [0, 3], "counts": [2, 1]}]))
        movie = library["movies"]["1"]
        self.assertEqual((movie["blend"], movie["counts"], movie["bank"]), ([0, 3], [2, 1], 0))

    def test_bank_index_short_frames_and_element_offsets_are_read(self):
        library, _ = read_level(level(
            movies=[{"id": 1, "children": [0], "counts": [1, 1], "elements": [(0, 0xFFFF, 0xFFFF), (0, 0, 1)]},
                    {"id": 2, "children": [0], "counts": [2, 1], "short": True, "bank": 1}],
            banks=[{"half": [(1024, 0, 0, 1024, 0, 0)]}, {"half": [(1024, 0, 0, 1024, 0, 0)]}]))
        first, second = library["movies"]["1"], library["movies"]["2"]
        self.assertEqual((first["feo"], first["bank"]), (0, 0))
        self.assertEqual((second["counts"], second["feo"], second["bank"]), ([2, 1], 6, 1))
        self.assertEqual(library["fe"][:6], [0, 0xFFFF, 0xFFFF, 0, 0, 1])

    def test_shape_vertices_and_texture_index_are_read(self):
        library, ktx_files = read_level(level())
        self.assertEqual(library["shapes"]["0"], [{"tex": 0, "v": [[0.0, 0.0, 0.0, 0.0], [20.0, 0.0, 1.0, 0.0],
                                                                   [0.0, 20.0, 0.0, 1.0], [20.0, 20.0, 1.0, 1.0]]}])
        self.assertEqual(ktx_files, [ktx(512, 887), ktx(1024, 1774)])

    def test_library_header_and_stats(self):
        raw = level(text_fields=[7])
        library, _ = read_level(raw)
        self.assertEqual(library["sha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual(library["exports"], {"tile": 1})
        header = library["header"]
        self.assertEqual({key: header[key] for key in ("translation_precision", "scale_precision", "shape_count",
                                                       "movie_clips_count", "texture_count", "text_fields_count")},
                         {"translation_precision": 2, "scale_precision": 3, "shape_count": 1,
                          "movie_clips_count": 1, "texture_count": 1, "text_fields_count": 1})
        self.assertGreater(header["resources_offset"], 4)
        self.assertEqual(library["stats"], {"shapes": 1, "movies": 1, "exports": 1, "blend": {"0": 1},
                                            "vertices": {"4": 1}, "banks": [{"full": 0, "half": 0, "colors": 0}],
                                            "trailingBytes": 0})
        self.assertEqual(json.loads(json.dumps(library)), library)

    def test_trailing_bytes_are_counted(self):
        library, _ = read_level(level(trailing=b"\x00\x01\x02\x03\x04\x05\x06"))
        self.assertEqual(library["stats"]["trailingBytes"], 7)
        self.assertEqual(library["shapes"]["0"][0]["tex"], 0)
        library, _ = read_level(level())
        self.assertEqual(library["stats"]["trailingBytes"], 0)

    def test_stop_conditions(self):
        read_level(level())
        frames = {"id": 1, "children": [0], "counts": [1]}
        cases = {
            "two textures": ({"header": {"texture_count": 2}}, "texture count"),
            "texture index": ({"shapes": [{"id": 0, "commands": [SQUARE | {"tex": 1}]}]}, "texture index"),
            "modifier": ({"modifiers": [(1, 38)]}, "modifier"),
            "compressed frames": ({"movies": [frames | {"feo": 0xFFFFFFFF}]}, "frame element offset"),
            "omitted frame offset": ({"movies": [frames | {"feo": None}]}, "frame element offset"),
            "blend 5": ({"movies": [frames | {"blend": [5]}]}, "blend"),
            "movie field 11": ({"movie_extra": {11: ("u32", 1)}}, "unknown fields"),
            "movie field 13": ({"movie_extra": {13: ("u32", 1)}}, "unknown fields"),
            "movie flag 0": ({"movie_extra": {4: ("u8", 0)}}, "field 4"),
            "movie flag omitted": ({"movie_extra": {4: None}}, "field 4"),
            "bank with full and half matrices": ({"banks": [{"full": [(1.0, 0.0, 0.0, 1.0, 0.0, 0.0)],
                                                             "half": [(1024, 0, 0, 1024, 0, 0)]}]},
                                                 "full and half"),
            "precision 1": ({"banks": [{"half": [(1024, 0, 0, 1024, 0, 0)]}], "header": {"translation_precision": 1}},
                            "precision"),
        }
        for label, (change, message) in cases.items():
            with self.subTest(label), self.assertRaisesRegex(DecodeError, message):
                read_level(level(**change))


    def test_an_id_or_name_listed_twice_or_a_header_count_that_differs_stops(self):
        # One of them would silently win: the later shape or clip, the earlier name.
        read_level(level(text_fields=[7]))
        square, frames = {"id": 0, "commands": [SQUARE]}, {"id": 1, "children": [0], "counts": [1]}
        cases = {
            "shape twice": ({"shapes": [square, square]}, r"shape 0 is listed twice"),
            "movie clip twice": ({"movies": [frames, frames]}, r"movie clip 1 is listed twice"),
            "text field twice": ({"text_fields": [7, 7]}, r"text field 7 is listed twice"),
            "shape and movie clip": ({"shapes": [square, {"id": 1, "commands": []}]}, r"id 1 is a shape and a movie clip"),
            "text field and shape": ({"text_fields": [0]}, r"id 0 is a shape and a text field"),
            "text field and movie clip": ({"text_fields": [1]}, r"id 1 is a movie clip and a text field"),
            "export name twice": ({"exports": [("tile", 1), ("tile", 0)]}, r"export name 'tile' is listed twice"),
            "shape count": ({"header": {"shape_count": 2}}, r"header shape_count is 2 but the file holds 1"),
            "movie clip count": ({"header": {"movie_clips_count": 0}}, r"header movie_clips_count is 0 but the file holds 1"),
            "text field count": ({"header": {"text_fields_count": 2}, "text_fields": [7]},
                                 r"header text_fields_count is 2 but the file holds 1"),
        }
        for label, (change, message) in cases.items():
            with self.subTest(label), self.assertRaisesRegex(DecodeError, message):
                read_level(level(**change))
        # two names of one object are aliases, not a repeat
        library, _ = read_level(level(exports={"tile": 1, "alias": 1}))
        self.assertEqual(library["exports"], {"tile": 1, "alias": 1})


class EmptyExportsTest(unittest.TestCase):
    def test_empty_exports_look_at_every_frame(self):
        # A: frame 0 is empty and frame 1 has a shape. B: reaches only a shape with no commands.
        # C: reaches a shape through a nested movie clip listed after it.
        library, _ = read_level(level(
            shapes=[{"id": 0, "commands": [SQUARE]}, {"id": 2, "commands": []}],
            movies=[{"id": 4, "children": [1], "counts": [1]},
                    {"id": 1, "children": [0], "counts": [0, 1]},
                    {"id": 3, "children": [2], "counts": [1]}],
            exports={"A": 1, "B": 3, "C": 4}))
        self.assertEqual(empty_exports(library), ["B"])

    def test_children_outside_every_frame_are_not_reached(self):
        library, _ = read_level(level(
            movies=[{"id": 1, "children": [0], "counts": [0, 0]}, {"id": 3, "children": [], "counts": []}],
            exports={"Z": 1, "Y": 3}))
        self.assertEqual(empty_exports(library), ["Y", "Z"])

    def test_text_fields_are_listed(self):
        library, _ = read_level(level(text_fields=[5704, 5705, 5707],
                                      movies=[{"id": 1, "children": [5704], "counts": [1]}], exports={"label": 1}))
        self.assertEqual(library["textFields"], [5704, 5705, 5707])
        self.assertEqual(library["header"]["text_fields_count"], 3)
        self.assertEqual(empty_exports(library), ["label"])

    def test_export_frames_count_the_root_frames(self):
        library, _ = read_level(level(movies=[{"id": 1, "children": [0], "counts": [0, 1, 1]}],
                                      exports={"tile": 1, "shape": 0}))
        self.assertEqual(export_frames(library), {"tile": 3, "shape": 1})


class KtxTest(unittest.TestCase):
    def test_widest_ktx_is_the_atlas(self):
        self.assertEqual(ktx_size(pick_atlas([ktx(512, 887), ktx(1024, 1774)])), (1024, 1774))
        self.assertEqual(ktx_size(pick_atlas([ktx(1024, 1774), ktx(512, 887)])), (1024, 1774))

    def test_ktx_size_reads_the_header(self):
        self.assertEqual(len(ktx(3, 5)), 64)
        self.assertEqual(ktx_size(ktx(3, 5)), (3, 5))

    def test_non_ktx_is_an_error(self):
        for data in (b"", b"PNG" + bytes(70), ktx(3, 5)[:40]):
            with self.subTest(data[:4]), self.assertRaises(DecodeError):
                ktx_size(data)
        with self.assertRaises(DecodeError):
            pick_atlas([])


if __name__ == "__main__":
    unittest.main()
