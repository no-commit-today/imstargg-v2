import unittest

import scene
import sc
from sc import Bank, Command, Library, Movie

IDENT = (1, 0, 0, 1, 0, 0)
NOCOLOR = (255, 255, 255, 255, 0, 0, 0)
NONE = 0xFFFF


def shape(x=1.0, y=1.0):
    return (Command(0, ((x, y, 0.25, 0.5), (x + 1, y, 0.5, 0.5), (x, y + 1, 0.25, 0.75))),)


def make(movies, shapes=None, modifiers=None, text_fields=(), exports=None):
    """movies: {id: (children, names, blends, matrices, colors, elements)}; one frame per movie."""
    library = Library(exports=dict(exports or {}), shapes=dict(shapes or {}), modifiers=dict(modifiers or {}),
                      text_fields=frozenset(text_fields))
    elements = []
    for movie_id, (children, names, blends, matrices, colors, frame) in movies.items():
        library.banks.append(Bank(tuple(matrices), tuple(colors)))
        library.movies[movie_id] = Movie(tuple(children), tuple(names), tuple(blends), (len(frame),), len(elements),
                                         len(library.banks) - 1)
        for element in frame:
            elements.extend(element)
    library.elements = tuple(elements)
    return library


class SceneTest(unittest.TestCase):
    def source(self, library, atlas="ui"):
        return scene.Source(library, atlas)

    def test_matrix_composition(self):
        library = make({1: ([2], [None], [0], [[2, 0, 0, 2, 10, 0]], [], [(0, 0, NONE)]),
                        2: ([3], [None], [0], [[1, 0, 0, 1, 5, 5]], [], [(0, 0, NONE)])},
                       shapes={3: (Command(0, ((1, 1, 0, 0), (2, 1, 0, 0), (1, 2, 0, 0))),)}, exports={"root": 1})
        items = scene.flatten(self.source(library), "root")
        self.assertEqual(items[0]["points"][0], [22, 12, 0, 0])
        self.assertEqual(items[0]["atlas"], "ui")
        self.assertEqual(items[0]["blend"], 0)

    def test_color_composition(self):
        library = make({1: ([2], [None], [0], [], [(255, 255, 255, 128, 10, 0, 0)], [(0, NONE, 0)]),
                        2: ([3], [None], [0], [], [(128, 255, 255, 255, 0, 20, 0)], [(0, NONE, 0)])},
                       shapes={3: shape()}, exports={"root": 1})
        items = scene.flatten(self.source(library), "root")
        self.assertEqual(items[0]["color"], [128, 255, 255, 128, 10, 20, 0])

    def test_skip_names(self):
        library = make({1: ([3, 3], ["notification", "keep"], [0, 0], [], [], [(0, NONE, NONE), (1, NONE, NONE)])},
                       shapes={3: shape()}, exports={"root": 1})
        self.assertEqual(len(scene.flatten(self.source(library), "root")), 1)

    def test_mask_group(self):
        library = make({1: ([10, 3, 11, 4, 12], [None] * 5, [0] * 5, [], [],
                            [(i, NONE, NONE) for i in range(5)])},
                       shapes={3: shape(0, 0), 4: shape(5, 5)}, modifiers={10: 38, 11: 39, 12: 40},
                       exports={"root": 1})
        items = scene.flatten(self.source(library), "root")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["mask"][0]["points"][0][:2], [0, 0])
        self.assertEqual(items[0]["content"][0]["points"][0][:2], [5, 5])
        self.assertEqual(len(items[0]["mask"]) + len(items[0]["content"]), 2)

    def test_picture_replaces_placeholder(self):
        border = make({1: ([2, 3], ["icon_ph", "frame"], [0, 0], [[0.5, 0, 0, 0.5, 3, 4]], [],
                           [(0, 0, NONE), (1, NONE, NONE)])},
                      shapes={2: shape(9, 9), 3: shape(0, 0)}, exports={"root": 1})
        pic = make({5: ([6], [None], [0], [], [], [(0, NONE, NONE)])},
                   shapes={6: (Command(0, ((2, 2, 0, 0), (4, 2, 1, 0), (2, 4, 0, 1))),)}, exports={"pic": 5})
        items = scene.flatten(self.source(border), "root", (self.source(pic, "buddy"), "pic"))
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["atlas"], "buddy")
        self.assertEqual(items[0]["points"][0], [4, 5, 0, 0])
        self.assertEqual(items[1]["atlas"], "ui")
        self.assertEqual(items[1]["points"][0][:2], [0, 0])
        self.assertEqual(scene.placeholder_matrix(border, "root"), (0.5, 0, 0, 0.5, 3, 4))

    def test_placeholder_without_picture_is_drawn_as_is(self):
        border = make({1: ([2], ["icon_ph"], [0], [], [], [(0, NONE, NONE)])}, shapes={2: shape()},
                      exports={"root": 1})
        self.assertEqual(len(scene.flatten(self.source(border), "root")), 1)
        self.assertEqual(scene.placeholder_matrix(border, "root"), IDENT)

    def test_text_field_draws_nothing(self):
        library = make({1: ([7], [None], [0], [], [], [(0, NONE, NONE)])}, text_fields=[7], exports={"root": 1})
        self.assertEqual(scene.flatten(self.source(library), "root"), [])

    def test_stops(self):
        one = lambda blend=0, child=3: make({1: ([child], [None], [blend], [], [], [(0, NONE, NONE)])},
                                            shapes={3: shape()}, modifiers={4: 41}, exports={"root": 1})
        with self.assertRaises(sc.DecodeError):
            scene.flatten(self.source(one(blend=3)), "root")
        self.assertEqual(len(scene.flatten(self.source(one(blend=8)), "root")), 1)
        with self.assertRaises(sc.DecodeError):
            scene.flatten(self.source(one(child=4)), "root")  # modifier 41
        with self.assertRaises(sc.DecodeError):
            scene.flatten(self.source(one(child=99)), "root")  # unknown id
        grid = make({1: ([2], [None], [0], [], [], [(0, NONE, NONE)]),
                     2: ([3], [None], [0], [], [], [(0, NONE, NONE)])}, shapes={3: shape()}, exports={"root": 1})
        grid.movies[2] = grid.movies[2]._replace(scale_grid=True)
        with self.assertRaises(sc.DecodeError):
            scene.flatten(self.source(grid), "root")
        no_ph = make({1: ([3], ["x"], [0], [], [], [(0, NONE, NONE)])}, shapes={3: shape()}, exports={"root": 1})
        with self.assertRaises(sc.DecodeError):
            scene.flatten(self.source(no_ph), "root", (self.source(no_ph), "root"))

    def test_additive_blend_is_inherited(self):
        library = make({1: ([2, 2], [None] * 2, [8, 0], [], [], [(0, NONE, NONE), (1, NONE, NONE)]),
                        2: ([3], [None], [0], [], [], [(0, NONE, NONE)])}, shapes={3: shape()}, exports={"root": 1})
        self.assertEqual([item["blend"] for item in scene.flatten(self.source(library), "root")], [8, 0])

    def test_nested_mask_stops(self):
        library = make({1: ([10, 10], [None] * 2, [0] * 2, [], [], [(0, NONE, NONE), (1, NONE, NONE)])},
                       modifiers={10: 38}, exports={"root": 1})
        with self.assertRaises(sc.DecodeError):
            scene.flatten(self.source(library), "root")

    def test_depth_limit(self):
        library = make({1: ([1], [None], [0], [], [], [(0, NONE, NONE)])}, exports={"root": 1})
        with self.assertRaises(sc.DecodeError):
            scene.flatten(self.source(library), "root")


if __name__ == "__main__":
    unittest.main()
