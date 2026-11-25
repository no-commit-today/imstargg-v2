import tempfile
import unittest
from collections import defaultdict

import fixtures
import scene
from approvals import decision_fingerprint
from rules import load_rules

EVENT_ID = 15000000
# Every suffix the 8-way blob rule can produce.
SUFFIXES = ("bot botc1 botc12 botc2 botend botleft botleftc2 botright botrightc1 c1 c12 c123 c1234 c124 c13 c134 "
            "c14 c2 c23 c234 c24 c3 c34 c4 left leftc2 leftc23 leftc3 leftend leftright mid right rightc1 rightc14 "
            "rightc4 rightend single top topbot topc3 topc34 topc4 topend topleft topleftc3 topright toprightc4").split()
WATER_NAMES = {"water_tile_mid_1", "water_tile_right_1"}


def every(prefix, base):
    return {f"{prefix}{base}_{suffix}_1" for suffix in SUFFIXES}


def theme_row(name, prefix, bg=(100, 150, 200), island=""):
    return {"Name": name, "TileSetPrefix": prefix, "MapPreviewBGColorRed": str(bg[0]),
            "MapPreviewBGColorGreen": str(bg[1]), "MapPreviewBGColorBlue": str(bg[2]), "Island": island}


def make_data(folder, rows, prefix="", *, mode="GemGrab", metadata=None, themes=None, theme="Test", location=None,
              maps=None, texts=None, tiles=None):
    themes = [theme_row(theme, prefix)] if themes is None else themes
    row = {"Name": "Test", "TID": "TID_TEST", "LocationTheme": theme, "GameModeVariation": mode, "Map": "Test",
           **(location or {})}
    return fixtures.game_data(folder, maps={"Test": rows, **(maps or {})}, locations=[row], themes=themes,
                              metadata={"Test": metadata} if metadata else None, tiles=tiles,
                              texts={"TID_TEST": "Test Map"} if texts is None else texts)


def build(rows, prefix="", names=(), *, frames=None, empty=(), tinted=(), previous=None, alternative=None,
          map_name="Test Map", mode_id=0, **kw):
    with tempfile.TemporaryDirectory() as folder:
        data = make_data(folder, rows, prefix, **kw)
    index = fixtures.library_index(names, frames=frames, empty=empty, tinted=tinted)
    result = scene.build_scene({"id": EVENT_ID, "modeId": mode_id, "mapName": map_name}, data, index,
                               previous=previous, alternative=alternative)
    return result


def at(result, x, y):
    return [item for item in result["items"] if (item["x"], item["y"]) == (x, y)]


def name_at(result, x, y):
    items = at(result, x, y)
    if len(items) != 1:
        raise AssertionError(f"{len(items)} items at ({x}, {y}): {items}")
    return items[0]["name"]


def pairs(result):
    return {(hit["cause"], hit["group"]) for hit in result["hits"]}


def hit(result, cause, group=None):
    found = [h for h in result["hits"] if h["cause"] == cause and (group is None or h["group"] == group)]
    if len(found) != 1:
        raise AssertionError(f"{len(found)} hits for {cause} {group}: {result['hits']}")
    return found[0]


def by_cell(result):
    cells = defaultdict(list)
    for item in result["items"]:
        cells[item["x"], item["y"]].append(item["name"])
    return dict(cells)


BOX = [".....", ".NNN.", ".NNN.", "....."]  # (2, 2) is the only "bot" cell


class TerrainNamesTest(unittest.TestCase):
    def test_names_use_the_set_then_the_unprefixed_art(self):
        result = build(rows=["MY"], prefix="hub_", names={"hub_wall1_mid_1", "crate_mid_1"})
        self.assertEqual([(i["name"], i["how"]) for i in result["items"]],
                         [("hub_wall1_mid_1", "own"), ("crate_mid_1", "unprefixed")])
        self.assertIn(("fallback:Y", "Y"), pairs(result))
        self.assertEqual(hit(result, "fallback:Y")["cells"], [[1, 0]])
        self.assertEqual(result["items"][0]["m"], [1, 0, 0, 1, 0, 0])
        self.assertEqual(result["items"][1]["m"], [1, 0, 0, 1, 20, 0])
        self.assertEqual({i["kind"] for i in result["items"]}, {"tile"})

    def test_each_symbol_records_its_own_fallback_cause(self):
        cases = [("T", "p_", "fallback:T", "T"), ("B", "p_", "fallback:B", "B"), ("C", "p_", "fallback:C", "C"),
                 ("Y", "tropicalisland_", "fallback:YC-tropical", "tropicalisland_"),
                 ("C", "tropicalisland_", "fallback:YC-tropical", "tropicalisland_"),
                 ("M", "p_", "fallback:other", "M"), ("F", "p_", "fallback:other", "F")]
        for code, prefix, cause, group in cases:
            with self.subTest(code=code, prefix=prefix):
                base = fixtures.MODELS[code]
                result = build(rows=[code], prefix=prefix, names={f"{base}_mid_1"})
                self.assertEqual(result["items"][0]["how"], "unprefixed")
                fallbacks = {p for p in pairs(result) if p[0].startswith("fallback:")}
                self.assertEqual(fallbacks, {(cause, group)})
                self.assertEqual(hit(result, cause)["decision"], {"base": base, "use": "unprefixed"})

    def test_water_solid_wall_and_bouncer_fall_back_without_a_cause(self):
        result = build(rows=["WIo"], prefix="p_", names={"water_tile_right_1", "indestructible_mid_1", "bouncer_tile_mid_1"})
        self.assertEqual([i["how"] for i in result["items"]], ["unprefixed"] * 3)
        self.assertFalse({p for p in pairs(result) if p[0].startswith("fallback")})

    def test_the_default_set_draws_its_own_unprefixed_art(self):
        result = build(rows=["M"], prefix="", names={"wall1_mid_1"})
        self.assertEqual([(i["name"], i["how"]) for i in result["items"]], [("wall1_mid_1", "own")])
        self.assertFalse({p for p in pairs(result) if p[0].startswith("fallback")})

    def test_terrain_mid_variants_hit_fence_variant_bot(self):
        result = build(rows=["M"], prefix="p_", names={"p_wall1_mid_1", "p_wall1_mid_2"})
        self.assertEqual(name_at(result, 0, 0), "p_wall1_mid_1")
        found = hit(result, "fence_variant_bot", "p_")
        self.assertEqual(found["decision"], {"base": "wall1", "use": "mid_1", "variants": [1, 2]})
        self.assertEqual(found["cells"], [[0, 0]])

    def test_borrowed_unprefixed_mid_variants_hit_fence_variant_bot_in_the_default_group(self):
        result = build(rows=["I"], prefix="p_", names={"indestructible_mid_1", "indestructible_mid_2"})
        self.assertEqual((name_at(result, 0, 0), result["items"][0]["how"]), ("indestructible_mid_1", "unprefixed"))
        found = hit(result, "fence_variant_bot")
        self.assertEqual((found["group"], found["decision"], found["cells"]),
                         ("default", {"base": "indestructible", "use": "mid_1", "variants": [1, 2]}, [[0, 0]]))
        own = build(rows=["I"], prefix="", names={"indestructible_mid_1", "indestructible_mid_2"})
        self.assertEqual(hit(own, "fence_variant_bot")["fingerprint"], found["fingerprint"])
        fence = build(rows=BOX, prefix="p_", names={"fence_tile_bot_1", "fence_tile_bot_2", "fence_tile_mid_1"})
        self.assertEqual(name_at(fence, 2, 2), "fence_tile_bot_1")
        self.assertEqual((hit(fence, "fence_variant_bot")["group"], hit(fence, "fence_variant_bot")["cells"]),
                         ("default", [[2, 2]]))

    def test_a_chosen_name_missing_from_the_library_blocks(self):
        result = build(rows=[".M"], prefix="", names=set())
        self.assertEqual(result["items"], [])
        self.assertEqual([b["kind"] for b in result["blocked"]], ["missing-art"])
        reason = result["blocked"][0]["reason"]
        for part in ("'M'", "(1, 0)", "wall1_mid_1"):
            self.assertIn(part, reason)

    def test_names_are_the_sorted_unique_drawn_names(self):
        result = build(rows=["MMY"], prefix="", names={"wall1_mid_1", "crate_mid_1"})
        self.assertEqual(result["names"], ["crate_mid_1", "wall1_mid_1"])

    def test_empty_art_is_not_drawn_and_recorded(self):
        result = build(rows=["M"], prefix="", names={"wall1_mid_1"}, empty={"wall1_mid_1"})
        self.assertEqual(result["items"], [])
        self.assertEqual(hit(result, "empty_art")["decision"], {"draw": "none", "codes": ["M"], "name": "wall1_mid_1"})
        self.assertEqual(result["blocked"], [])


class WaterTest(unittest.TestCase):
    def test_water_blob_treats_outside_as_the_same_cell(self):
        result = build(rows=["WW.", "WW."], prefix="", names=WATER_NAMES)
        self.assertEqual(name_at(result, 0, 0), "water_tile_mid_1")
        self.assertEqual(name_at(result, 1, 0), "water_tile_right_1")
        self.assertEqual(name_at(result, 0, 1), "water_tile_mid_1")
        self.assertEqual(name_at(result, 1, 1), "water_tile_right_1")
        self.assertEqual({i["kind"] for i in result["items"]}, {"conn"})

    def test_water_on_the_left_and_right_edges_records_each_side(self):
        result = build(rows=["W.W"], prefix="", names={"water_tile_right_1", "water_tile_left_1"})
        self.assertEqual((name_at(result, 0, 0), name_at(result, 2, 0)), ("water_tile_right_1", "water_tile_left_1"))
        self.assertEqual(hit(result, "water_edge_lr", "left")["cells"], [[0, 0]])
        self.assertEqual(hit(result, "water_edge_lr", "right")["cells"], [[2, 0]])
        self.assertEqual(hit(result, "water_edge_lr", "left")["decision"], {"outside": "same"})

    def test_water_on_the_top_and_bottom_edges_records_nothing(self):
        result = build(rows=[".W.", ".W."], prefix="", names={"water_tile_leftright_1"})
        self.assertEqual(name_at(result, 1, 0), "water_tile_leftright_1")
        self.assertNotIn("water_edge_lr", {h["cause"] for h in result["hits"]})

    def test_missing_water_suffix_uses_the_nearest(self):
        # The centre cell is c24: all four sides are water, the north-east and south-west corners are not.
        names = {f"p_water_tile_{s}_1" for s in ("mid", "right", "bot", "top", "left", "c4", "c2")}
        result = build(rows=["WW.", "WWW", ".WW"], prefix="p_", names=names)
        centre = at(result, 1, 1)[0]
        self.assertEqual((centre["name"], centre["how"]), ("p_water_tile_c4_1", "nearest"))
        found = hit(result, "water_missing_suffix", "p_")
        self.assertEqual(found["decision"], {"missing": "c24", "use": "p_water_tile_c4_1"})
        self.assertEqual(found["cells"], [[1, 1]])
        self.assertEqual(result["blocked"], [])

    def test_nearest_order_drops_corners_left_first_then_two_then_keeps_the_edge(self):
        self.assertEqual(scene.nearest_suffixes("c24"), ["c4", "c2", "mid"])
        self.assertEqual(scene.nearest_suffixes("c234"), ["c34", "c24", "c23", "c4", "c3", "c2", "mid"])
        self.assertEqual(scene.nearest_suffixes("topc34"), ["topc4", "topc3", "top", "mid"])
        self.assertEqual(scene.nearest_suffixes("single"), ["mid"])

    def test_a_set_without_water_uses_the_unprefixed_water(self):
        result = build(rows=["W"], prefix="p_", names={"water_tile_mid_1"})
        self.assertEqual([(i["name"], i["how"]) for i in result["items"]], [("water_tile_mid_1", "unprefixed")])


class FenceTest(unittest.TestCase):
    def test_fence_missing_suffix_uses_the_set_mid(self):
        result = build(rows=["....", ".NN.", "...."], prefix="p_", names={"p_fence_tile_mid_1", "p_fence_tile_leftend_1"})
        self.assertEqual([(i["name"], i["how"]) for i in result["items"]],
                         [("p_fence_tile_leftend_1", "own"), ("p_fence_tile_mid_1", "set-mid")])
        self.assertEqual(hit(result, "fence_missing_mid", "*")["cells"], [[2, 1]])
        self.assertEqual(hit(result, "fence_blob", "*")["cells"], [[1, 1], [2, 1]])
        self.assertNotIn("fence_mid_vs_bot", {h["cause"] for h in result["hits"]})

    def test_a_set_without_fences_uses_the_unprefixed_fence(self):
        result = build(rows=["N"], prefix="p_", names={"fence_tile_mid_1"})
        self.assertEqual([(i["name"], i["how"]) for i in result["items"]], [("fence_tile_mid_1", "unprefixed")])
        self.assertEqual(hit(result, "fallback:N", "N")["cells"], [[0, 0]])

    def test_fence_bot_variants_hit_fence_variant_bot(self):
        names = {"p_fence_tile_bot_1", "p_fence_tile_bot_2", "p_fence_tile_mid_1"}
        result = build(rows=BOX, prefix="p_", names=names)
        self.assertEqual(name_at(result, 2, 2), "p_fence_tile_bot_1")
        found = hit(result, "fence_variant_bot", "p_")
        self.assertEqual(found["decision"], {"base": "fence_tile", "use": "bot_1", "variants": [1, 2]})
        self.assertEqual(found["cells"], [[2, 2]])

    def test_fence_mid_fallback_next_to_bot_hits_fence_mid_vs_bot(self):
        result = build(rows=BOX, prefix="p_", names={"p_fence_tile_mid_1", "p_fence_tile_bot_1"})
        found = hit(result, "fence_mid_vs_bot", "p_")
        self.assertEqual(found["decision"], {"base": "fence_tile", "use": "mid_1"})
        self.assertEqual(found["cells"], [[1, 1], [2, 1], [3, 1], [1, 2], [3, 2]])
        self.assertEqual(name_at(result, 1, 2), "p_fence_tile_mid_1")

    def test_fence_on_top_edge_records_fence_edge_tb_with_its_side(self):
        names = every("p_", "fence_tile")
        result = build(rows=[".NNN.", "....."], prefix="p_", names=names)
        self.assertEqual(name_at(result, 2, 0), "p_fence_tile_bot_1")
        found = hit(result, "fence_edge_tb", "top")
        self.assertIn([2, 0], found["cells"])
        self.assertEqual(found["decision"], {"outside": "same"})
        self.assertNotIn(("fence_edge_tb", "bottom"), pairs(result))
        self.assertNotIn("fence_edge_lr", {h["cause"] for h in result["hits"]})

    def test_fence_on_left_edge_is_fence_edge_lr(self):
        result = build(rows=["...", "NN.", "..."], prefix="p_", names=every("p_", "fence_tile"))
        self.assertEqual(name_at(result, 0, 1), "p_fence_tile_topbot_1")
        self.assertEqual(hit(result, "fence_edge_lr", "*")["cells"], [[0, 1]])
        self.assertNotIn("fence_edge_tb", {h["cause"] for h in result["hits"]})
        self.assertNotIn("fence_edge_isolated", {h["cause"] for h in result["hits"]})

    def test_isolated_edge_fence_is_fence_edge_isolated(self):
        result = build(rows=["N..", "...", "..."], prefix="p_", names=every("p_", "fence_tile"))
        self.assertEqual(name_at(result, 0, 0), "p_fence_tile_botright_1")
        self.assertEqual(hit(result, "fence_edge_isolated", "*")["cells"], [[0, 0]])
        causes = {h["cause"] for h in result["hits"]}
        self.assertFalse(causes & {"fence_edge_tb", "fence_edge_lr"})

    def test_a_fence_whose_edge_does_not_change_its_name_records_no_edge(self):
        result = build(rows=["N..", "...", "..."], prefix="p_", names={"p_fence_tile_mid_1"})
        self.assertFalse({h["cause"] for h in result["hits"]} & {"fence_edge_tb", "fence_edge_lr", "fence_edge_isolated"})

    def test_horizontal_fence_pieces_of_snowtel_and_iceisland_are_variant_choices(self):
        result = build(rows=[".....", ".NNN.", "....."], prefix="snowtel_", names=every("snowtel_", "fence_tile"))
        self.assertEqual(name_at(result, 2, 1), "snowtel_fence_tile_topbot_1")
        found = hit(result, "fence_variant_bot", "snowtel_")
        self.assertEqual(found["decision"], {"base": "fence_tile", "use": "topbot_1", "against": "bot_3"})
        self.assertEqual(found["cells"], [[2, 1]])
        other = build(rows=[".....", ".NNN.", "....."], prefix="p_", names=every("p_", "fence_tile"))
        self.assertNotIn("fence_variant_bot", {h["cause"] for h in other["hits"]})

    def test_E_set_with_only_mid_is_E_midonly(self):
        result = build(rows=["EE"], prefix="p_", names={"p_indestructible_fence_tile_mid_1"})
        self.assertEqual([i["name"] for i in result["items"]], ["p_indestructible_fence_tile_mid_1"] * 2)
        found = hit(result, "E_midonly", "p_")
        self.assertEqual(found["decision"], {"use": "p_indestructible_fence_tile_mid_1"})
        self.assertEqual(found["cells"], [[0, 0], [1, 0]])
        self.assertNotIn("fence_blob", {h["cause"] for h in result["hits"]})

    def test_E_without_bot_1_is_E_typo_bot1(self):
        rows = [row.replace("N", "E") for row in BOX]
        names = {"p_indestructible_fence_tile_bot_2", "p_indestructible_fence_tile_bot_3",
                 "p_indestructible_fence_tile_mid_1"}
        result = build(rows=rows, prefix="p_", names=names)
        self.assertEqual(name_at(result, 2, 2), "p_indestructible_fence_tile_bot_2")
        found = hit(result, "E_typo_bot1", "p_")
        self.assertEqual(found["decision"], {"missing": "bot_1", "use": "p_indestructible_fence_tile_bot_2"})
        self.assertEqual(found["cells"], [[2, 2]])

    def test_missing_solid_fence_art_uses_the_default_fence(self):
        result = build(rows=["....", ".EE.", "...."], prefix="p_", names={"fence_tile_leftend_1", "fence_tile_mid_1"})
        self.assertEqual([(i["name"], i["how"]) for i in result["items"]],
                         [("fence_tile_leftend_1", "unprefixed"), ("fence_tile_mid_1", "unprefixed-mid")])
        found = hit(result, "E_default_noart", "p_")
        self.assertEqual(found["decision"], {"base": "fence_tile", "use": "unprefixed"})
        self.assertEqual(found["cells"], [[1, 1], [2, 1]])
        self.assertEqual(result["blocked"], [])

    def test_default_fence_fallback_for_E_also_records_fence_rule_causes(self):
        result = build(rows=[".EEE.", "....."], prefix="p_", names=every("", "fence_tile"))
        centre = at(result, 2, 0)[0]
        self.assertEqual((centre["name"], centre["how"]), ("fence_tile_bot_1", "unprefixed"))
        self.assertEqual(hit(result, "E_default_noart", "p_")["cells"], [[1, 0], [2, 0], [3, 0]])
        self.assertIn([2, 0], hit(result, "fence_edge_tb", "top")["cells"])
        self.assertEqual(hit(result, "fence_blob", "*")["cells"], [[1, 0], [2, 0], [3, 0]])
        self.assertFalse({h["cause"] for h in result["hits"]} & {"fallback:other", "fallback:N"})
        top = build(rows=[".EEE.", "....."], prefix="p_", names=every("", "fence_tile"), alternative="fence_edge_tb")
        self.assertEqual(name_at(top, 2, 0), "fence_tile_topbot_1")
        self.assertEqual(top["hits"], result["hits"])

    def test_the_default_set_E_also_uses_the_default_fence(self):
        result = build(rows=["E"], prefix="", names={"fence_tile_mid_1"})
        self.assertEqual(name_at(result, 0, 0), "fence_tile_mid_1")
        self.assertEqual(hit(result, "E_default_noart", "default")["cells"], [[0, 0]])

    def test_missing_snow_suffix_hits_conn_missing_suffix(self):
        result = build(rows=["...", ".S.", "..."], prefix="", names={"snow_tile_mid_1"})
        self.assertEqual([(i["name"], i["how"]) for i in result["items"]], [("snow_tile_mid_1", "set-mid")])
        found = hit(result, "conn_missing_suffix", "default")
        self.assertEqual((found["decision"], found["cells"]),
                         ({"code": "S", "missing": "single", "use": "snow_tile_mid_1"}, [[1, 1]]))
        borrowed = build(rows=["...", ".q.", "..."], prefix="p_", names={"ice_tile_mid_1"})
        self.assertEqual(hit(borrowed, "conn_missing_suffix", "p_")["decision"],
                         {"code": "q", "missing": "single", "use": "ice_tile_mid_1"})
        present = build(rows=["...", ".S.", "..."], prefix="", names={"snow_tile_mid_1", "snow_tile_single_1"})
        self.assertNotIn("conn_missing_suffix", {h["cause"] for h in present["hits"]})
        fences = build(rows=["....", ".NN.", "...."], prefix="p_", names={"p_fence_tile_mid_1", "p_fence_tile_leftend_1"})
        self.assertNotIn("conn_missing_suffix", {h["cause"] for h in fences["hits"]})

    def test_snow_and_ice_record_the_edges_they_touch(self):
        result = build(rows=["S.", ".."], prefix="", names=every("", "snow_tile"))
        self.assertEqual(name_at(result, 0, 0), "snow_tile_botright_1")
        self.assertEqual({group for cause, group in pairs(result) if cause == "edge_unlisted"},
                         {"S:top", "S:left"})
        self.assertEqual(hit(result, "edge_unlisted", "S:top")["decision"], {"outside": "same"})
        alone = build(rows=["S"], prefix="", names={"snow_tile_mid_1"})
        self.assertEqual([h["group"] for h in alone["hits"] if h["cause"] == "edge_unlisted"],
                         ["S:top", "S:bottom", "S:left", "S:right"])
        lone = build(rows=["...", ".S.", "..."], prefix="", names={"snow_tile_mid_1"})
        self.assertEqual([(i["name"], i["how"]) for i in lone["items"]], [("snow_tile_mid_1", "set-mid")])
        prefixed = build(rows=["q"], prefix="p_", names={"ice_tile_mid_1"})
        self.assertEqual(hit(prefixed, "fallback:other", "q")["cells"], [[0, 0]])


class NotDrawnTest(unittest.TestCase):
    def test_enclosed_j_is_transparent_and_recorded(self):
        result = build(rows=["J...", "..J.", "...."], prefix="", names=set())
        self.assertEqual(result["floor"], ["x000", "00x0", "0000"])
        found = hit(result, "J_enclosed", "*")
        self.assertEqual((found["cells"], found["decision"]), ([[2, 1]], {"enclosedJ": "transparent"}))
        self.assertEqual(result["items"], [])

    def test_unprefixed_d_is_not_drawn_and_recorded(self):
        result = build(rows=["D"], prefix="", names=set())
        self.assertEqual((result["items"], result["blocked"]), ([], []))
        self.assertEqual(hit(result, "D_default", "default")["decision"], {"draw": "none", "codes": ["D"]})
        cases = [("Test", "iceisland_", None), ("MortuaryShowdown", "mortuary_", "D_cn_unscreened"),
                 ("Mine", "mine_", "D_cn_unscreened"), ("Test", "town_", "D_prefixed_other")]
        for theme, prefix, cause in cases:
            with self.subTest(theme=theme, prefix=prefix):
                result = build(rows=["D"], prefix=prefix, names=set(), theme=theme)
                found = {p for p in pairs(result) if p[0].startswith("D_")}
                self.assertEqual(found, set() if cause is None else {(cause, prefix)})

    def test_decorations_and_invisible_water_draw_nothing(self):
        result = build(rows=["ÈV"], prefix="", names=set())
        self.assertEqual(result["items"], [])
        self.assertEqual({tuple(h["decision"]["codes"]): (h["group"], h["cells"]) for h in result["hits"] if h["cause"] == "empty_art"},
                         {("È",): ("*", [[0, 0]]), ("V",): ("*", [[1, 0]])})

    def test_objective_codes_are_left_to_the_object_rules(self):
        result = build(rows=["1(8"], prefix="", names=set())
        self.assertEqual((result["items"], result["blocked"]), ([], []))
        self.assertNotIn("unknown_symbol", {h["cause"] for h in result["hits"]})


class OutOfBoundsTest(unittest.TestCase):
    OB = {"data": [{"x": 1, "y": 0, "ob": True}, {"x": 2, "y": 0, "ob": True}]}
    NAMES = {"p_wall1_mid_1", "p_indestructible_fence_tile_mid_1"}

    def test_ob_cells_are_opaque_sea_in_row_order_with_only_E(self):
        result = build(rows=["MME"], prefix="p_", names=self.NAMES, metadata=self.OB,
                       themes=[theme_row("Test", "p_", island="true")])
        self.assertEqual([(i["kind"], i["name"], i["x"]) for i in result["items"]],
                         [("tile", "p_wall1_mid_1", 0), ("ocean", "__ocean__", 1), ("ocean", "__ocean__", 2),
                          ("conn", "p_indestructible_fence_tile_mid_1", 2)])
        self.assertEqual(result["items"][1]["fill"], [31, 151, 223])
        self.assertEqual(result["items"][1]["m"], [1, 0, 0, 1, 20, 0])
        self.assertNotIn("__ocean__", result["names"])
        self.assertEqual(result["floor"], ["0oo"])
        self.assertEqual(result["ocean"], [31, 151, 223])
        self.assertEqual(hit(result, "ob_sea", "*")["cells"], [[1, 0], [2, 0]])
        self.assertFalse({h["cause"] for h in result["hits"]} & {"ob_tinted", "ob_nonisland"})

    def test_tinted_water_sets_mark_ob_tinted(self):
        result = build(rows=["MME"], prefix="p_", names=self.NAMES, metadata=self.OB, tinted={"p_"},
                       themes=[theme_row("Test", "p_", island="true")])
        self.assertEqual(hit(result, "ob_tinted", "*")["decision"], {"ocean": [31, 151, 223]})

    def test_ob_on_a_theme_that_is_not_an_island_is_recorded_for_the_map(self):
        result = build(rows=["MME"], prefix="p_", names=self.NAMES, metadata=self.OB)
        self.assertEqual(hit(result, "ob_nonisland", str(EVENT_ID))["cells"], [[1, 0], [2, 0]])

    def test_decorations_under_the_sea_are_ob_sea(self):
        result = build(rows=["ÈV"], prefix="", names=set(), metadata={"data": [{"x": 0, "y": 0, "ob": True}]},
                       themes=[theme_row("Test", "", island="true")])
        self.assertEqual(hit(result, "ob_sea", "*")["cells"], [[0, 0]])
        self.assertEqual(hit(result, "empty_art", "*")["cells"], [[1, 0]])


class OtherTerrainTest(unittest.TestCase):
    def test_3d_tiles_and_rope(self):
        names = {"speedup_tile", "slowdown_tile", "poison_tile", "damage_tile", "rope_fence_pole"}
        result = build(rows=["wzxva"], prefix="", names=names)
        self.assertEqual([(i["name"], i["kind"]) for i in result["items"]],
                         [("speedup_tile", "custom"), ("slowdown_tile", "custom"), ("poison_tile", "custom"),
                          ("damage_tile", "custom"), ("rope_fence_pole", "rope")])
        for code, name in zip("wzxv", ("speedup_tile", "slowdown_tile", "poison_tile", "damage_tile")):
            self.assertEqual(hit(result, f"tile3d:{code}", code)["decision"], {"name": name, "offset": [0, 0]})
        self.assertEqual(hit(result, "rope_rule", "*")["cells"], [[4, 0]])

    def test_rope_pieces_fall_back_one_by_one(self):
        names = {"p_rope_fence_pole", "rope_fence_pole", "rope_fence_horizontal", "rope_fence_vertical"}
        result = build(rows=["aa", "a."], prefix="p_", names=names)
        self.assertEqual([(i["name"], i["x"], i["y"], i["how"]) for i in result["items"]],
                         [("p_rope_fence_pole", 0, 0, "own"), ("rope_fence_horizontal", 0, 0, "unprefixed"),
                          ("p_rope_fence_pole", 1, 0, "own"),
                          ("p_rope_fence_pole", 0, 1, "own"), ("rope_fence_vertical", 0, 1, "unprefixed")])
        self.assertEqual(hit(result, "fallback:a", "a")["cells"], [[0, 0], [0, 1]])
        self.assertEqual(hit(result, "rope_rule", "*")["cells"], [[0, 0], [1, 0], [0, 1]])

    def test_tracks_turn_with_their_neighbours(self):
        names = {"default_track_straight", "default_track_corner"}
        result = build(rows=["bb", "b."], prefix="", names=names)
        self.assertEqual([(i["name"], i["m"], i["kind"]) for i in result["items"]],
                         [("default_track_corner", [-1, 0, 0, -1, 20, 20], "track"),
                          ("default_track_straight", [1, 0, 0, 1, 20, 0], "track"),
                          ("default_track_straight", [0, 1, -1, 0, 20, 20], "track")])
        self.assertEqual(hit(result, "track_nonhub", "*")["cells"], [[0, 0], [1, 0], [0, 1]])
        hub = build(rows=["bb"], prefix="hub_", names=names)
        self.assertNotIn("track_nonhub", {h["cause"] for h in hub["hits"]})
        payload = build(rows=["bb"], prefix="hub_", names=names, mode="Payload")
        self.assertEqual(payload["items"], [])

    def test_large_showdown_zones_use_their_theme_prefix_and_floor(self):
        themes = [theme_row("Test", "a_", bg=(100, 150, 200)), theme_row("Zone", "b_", bg=(10, 20, 30))]
        result = build(rows=["MM", "MM"], prefix="a_", names={"a_wall1_mid_1", "b_wall1_mid_1"}, themes=themes,
                       mode="LargeShowdown", location={"TileTheme1": "Zone"}, maps={"Test_TileThemeData": ["01", "10"]})
        self.assertEqual([i["name"] for i in result["items"]],
                         ["a_wall1_mid_1", "b_wall1_mid_1", "b_wall1_mid_1", "a_wall1_mid_1"])
        self.assertEqual(result["floor"], ["01", "10"])
        self.assertEqual(result["palette"], [
            {"theme": "Test", "prefix": "a_", "bg": [100, 150, 200], "dark": [95, 142, 190]},
            {"theme": "Zone", "prefix": "b_", "bg": [10, 20, 30], "dark": [9, 19, 28]}])
        self.assertTrue({("LS_zone_map", "*"), ("LS_zone_colour", "*")} <= pairs(result))
        self.assertEqual(hit(result, "LS_zone_map")["cells"], [])

    def test_a_scene_without_zones_has_one_palette_entry(self):
        result = build(rows=["."], prefix="p_", names=set(), themes=[theme_row("Test", "p_", bg=(255, 0, 17))])
        self.assertEqual(result["palette"], [{"theme": "Test", "prefix": "p_", "bg": [255, 0, 17], "dark": [242, 0, 16]}])
        self.assertEqual((result["prefix"], result["theme"], result["mode"], result["map"]), ("p_", "Test", "GemGrab", "Test"))
        self.assertEqual((result["id"], result["name"], result["w"], result["h"], result["rows"]),
                         (EVENT_ID, "Test Map", 1, 1, ["."]))
        self.assertNotIn("LS_zone_map", {h["cause"] for h in result["hits"]})


class GlobalCausesTest(unittest.TestCase):
    def test_order_same_row_is_recorded_on_every_scene_with_items(self):
        result = build(rows=["M"], prefix="", names={"wall1_mid_1"})
        found = hit(result, "order_same_row", "*")
        self.assertEqual((found["decision"], found["cells"]), ({"order": "west-to-east"}, []))
        self.assertNotIn("order_same_row", {h["cause"] for h in build(rows=["."], names=set())["hits"]})

    def test_checker_is_recorded_on_every_scene_with_a_floor(self):
        self.assertIn(("checker_pm1", "*"), pairs(build(rows=["."], names=set())))
        self.assertNotIn("checker_pm1", {h["cause"] for h in build(rows=["J"], names=set())["hits"]})

    def test_17_wide_grids_record_their_frame(self):
        self.assertEqual(hit(build(rows=["." * 17], names=set()), "frame_17x33")["group"], str(EVENT_ID))
        self.assertNotIn("frame_17x33", {h["cause"] for h in build(rows=["." * 21], names=set())["hits"]})

    def test_regressed_fallback_is_unknown(self):
        before = build(rows=["M"], prefix="p_", names={"p_wall1_mid_1", "wall1_mid_1"})
        result = build(rows=["M"], prefix="p_", names={"wall1_mid_1"}, previous=before)
        found = hit(result, "fallback_regressed", "p_")
        self.assertEqual(found["decision"], {"code": "M", "from": "p_wall1_mid_1", "to": "wall1_mid_1"})
        self.assertEqual(found["cells"], [[0, 0]])
        self.assertEqual(load_rules()["fallback_regressed"]["grade"], "unknown")
        again = build(rows=["M"], prefix="p_", names={"wall1_mid_1"}, previous=result)
        self.assertNotIn("fallback_regressed", {h["cause"] for h in again["hits"]})

    def test_regressed_rope_pieces_are_matched_piece_by_piece(self):
        before = build(rows=["aa"], prefix="p_", names={"p_rope_fence_pole", "p_rope_fence_horizontal"})
        result = build(rows=["aa"], prefix="p_", names={"p_rope_fence_pole", "rope_fence_horizontal"}, previous=before)
        found = hit(result, "fallback_regressed", "p_")
        self.assertEqual(found["decision"], {"code": "a", "from": "p_rope_fence_horizontal", "to": "rope_fence_horizontal"})
        self.assertEqual(found["cells"], [[0, 0]])


class AlternativeTest(unittest.TestCase):
    CASES = {
        "water_edge_lr": dict(rows=["W.W", "WWW"], names=every("", "water_tile")),
        "fence_edge_tb": dict(rows=[".NNN.", "....."], prefix="p_", names=every("p_", "fence_tile")),
        "fence_edge_isolated": dict(rows=["N..", "...", "..N"], prefix="p_", names=every("p_", "fence_tile")),
        "fence_mid_vs_bot": dict(rows=BOX, prefix="p_", names={"p_fence_tile_mid_1", "p_fence_tile_bot_1"}),
        "J_enclosed": dict(rows=["J...", "..J.", "...."], names=set()),
        "order_same_row": dict(rows=["MX", "M."], names={"wall1_mid_1", "wall2_mid_1"}),
    }

    def test_alternative_changes_only_its_rule(self):
        for cause, kw in self.CASES.items():
            with self.subTest(cause):
                self.assertIn(cause, scene.SCENE_ALTERNATIVES)
                candidate = build(**kw)
                other = build(alternative=cause, **kw)
                self.assertEqual(other["hits"], candidate["hits"])
                self.assertEqual(other["blocked"], [])
                cells = {tuple(c) for h in candidate["hits"] if h["cause"] == cause for c in h["cells"]}
                if cause == "order_same_row":
                    self.assertEqual([i["name"] for i in other["items"]], ["wall2_mid_1", "wall1_mid_1", "wall1_mid_1"])
                    continue
                if cause == "J_enclosed":
                    self.assertEqual(other["items"], candidate["items"])
                    self.assertEqual(other["floor"], ["x000", "0000", "0000"])
                    continue
                before, after = by_cell(candidate), by_cell(other)
                changed = {cell for cell in before.keys() | after.keys() if before.get(cell) != after.get(cell)}
                self.assertTrue(changed)
                self.assertLessEqual(changed, cells)
                self.assertEqual(other["floor"], candidate["floor"])

    def test_the_alternative_follows_each_rule(self):
        water = build(rows=["W.W", "WWW"], names=every("", "water_tile"), alternative="water_edge_lr")
        self.assertEqual((name_at(water, 0, 0), name_at(water, 2, 0)), ("water_tile_leftright_1", "water_tile_leftright_1"))
        self.assertEqual(name_at(water, 0, 1), "water_tile_leftc2_1")
        bot = build(rows=BOX, prefix="p_", names={"p_fence_tile_mid_1", "p_fence_tile_bot_1"}, alternative="fence_mid_vs_bot")
        self.assertEqual(name_at(bot, 1, 2), "p_fence_tile_bot_1")
        top = build(rows=[".NNN.", "....."], prefix="p_", names=every("p_", "fence_tile"), alternative="fence_edge_tb")
        self.assertEqual(name_at(top, 2, 0), "p_fence_tile_topbot_1")

    def test_an_alternative_order_keeps_the_candidate_hits(self):
        before = build(rows=["MX"], prefix="p_", names={"p_wall1_mid_1", "p_wall2_mid_1", "wall1_mid_1", "wall2_mid_1"})
        kw = dict(rows=["MX"], prefix="p_", names={"wall1_mid_1", "wall2_mid_1"}, previous=before)
        candidate = build(**kw)
        self.assertEqual([h["decision"]["code"] for h in candidate["hits"] if h["cause"] == "fallback_regressed"], ["M", "X"])
        self.assertEqual(build(alternative="order_same_row", **kw)["hits"], candidate["hits"])

    def test_an_unknown_alternative_is_refused(self):
        with self.assertRaisesRegex(ValueError, "clip_right"):
            build(rows=["."], names=set(), alternative="clip_right")


class ServiceChecksTest(unittest.TestCase):
    def test_service_name_mismatch_blocks(self):
        self.assertEqual([b["kind"] for b in build(rows=["."], names=set(), map_name="Other Map")["blocked"]],
                         ["map-name-mismatch"])
        self.assertEqual(build(rows=["."], names=set(), map_name="test-MAP!")["blocked"], [])
        no_text = build(rows=["."], names=set(), texts={})
        self.assertEqual([b["kind"] for b in no_text["blocked"]], ["map-name-mismatch"])
        self.assertIsNone(no_text["name"])

    def test_layout_issues_that_stop_the_map_are_blocked(self):
        mismatch = build(rows=["."], names=set(), mode_id=7)
        self.assertEqual([b["kind"] for b in mismatch["blocked"]], ["mode-mismatch"])
        unknown = build(rows=["."], names=set(), mode="Mystery")
        self.assertIn("unknown-mode", [b["kind"] for b in unknown["blocked"]])

    def test_changed_tile_rules_block_once_per_rule(self):
        tiles = [(name, code, None, None) for code, (name, _) in fixtures.TERRAIN.items() if code != "M"]
        tiles.append(("Wall1", "M", "false", None))
        result = build(rows=["MM"], names={"wall1_mid_1"}, tiles=tiles)
        self.assertEqual([b["kind"] for b in result["blocked"]], ["changed-tile"])

    def test_changed_connected_tile_blocks_without_key_error(self):
        for code in "WNS":
            with self.subTest(code=code):
                name = fixtures.TERRAIN[code][0]
                tiles = [(n, c, None, None) for c, (n, _) in fixtures.TERRAIN.items() if c != code]
                tiles.append((name + "Renamed", code, None, None))
                result = build(rows=[code + "M"], names={"wall1_mid_1"}, tiles=tiles)
                self.assertEqual([b["kind"] for b in result["blocked"]], ["changed-tile"])
                self.assertEqual([i["name"] for i in result["items"]], ["wall1_mid_1"])
                self.assertEqual({h["cause"] for h in result["hits"]}, {"order_same_row", "checker_pm1"})

    def test_a_changed_map_key_blocks(self):
        before = build(rows=["."], names=set())
        result = build(rows=["."], names=set(), previous={**before, "map": "Elsewhere"})
        self.assertEqual([b["kind"] for b in result["blocked"]], ["map-key-changed"])

    def test_missing_event_row_or_map_is_a_key_error(self):
        with tempfile.TemporaryDirectory() as folder:
            data = make_data(folder, ["."])
        index = fixtures.library_index(set())
        with self.assertRaises(KeyError):
            scene.build_scene({"id": EVENT_ID + 1, "modeId": 0, "mapName": "Test Map"}, data, index)
        with tempfile.TemporaryDirectory() as folder:
            data = make_data(folder, ["."], location={"Map": "Gone"})
        with self.assertRaises(KeyError):
            scene.build_scene({"id": EVENT_ID, "modeId": 0, "mapName": "Test Map"}, data, index)

    def test_a_layout_without_a_location_or_event_builds(self):
        # The shape board.py hands over: no locations.csv row, no service event.
        with tempfile.TemporaryDirectory() as folder:
            data = make_data(folder, ["."], prefix="hub_", theme="Hub")
        layout = {"id": 0, "modeId": 0, "mode": "GemGrab", "map": "board", "environment": "Hub",
                  "rows": [".M.", "..."], "objects": [], "issues": [], "metadata": {}}
        result = scene.build_from_layout(layout, data, fixtures.library_index({"hub_wall1_mid_1"}))
        self.assertEqual((result["prefix"], result["name"], result["floor"], result["blocked"]),
                         ("hub_", None, ["000", "000"], []))
        self.assertEqual(result["names"], ["hub_wall1_mid_1"])


class HitsAndIndexTest(unittest.TestCase):
    def test_add_hit_merges_cells_under_one_key(self):
        record = {"hits": []}
        scene.add_hit(record, "water_edge_lr", "left", {"outside": "same"}, (0, 1))
        scene.add_hit(record, "water_edge_lr", "left", {"outside": "same"}, (0, 1))
        scene.add_hit(record, "water_edge_lr", "left", {"outside": "same"}, (0, 2))
        scene.add_hit(record, "order_same_row", "*", {"order": "west-to-east"})
        self.assertEqual(record["hits"], [
            {"cause": "water_edge_lr", "group": "left", "decision": {"outside": "same"},
             "fingerprint": decision_fingerprint("water_edge_lr", "left", {"outside": "same"}), "cells": [[0, 1], [0, 2]]},
            {"cause": "order_same_row", "group": "*", "decision": {"order": "west-to-east"},
             "fingerprint": decision_fingerprint("order_same_row", "*", {"order": "west-to-east"}), "cells": []}])

    def test_add_hit_refuses_causes_outside_the_rules_table_and_wrong_groups(self):
        with self.assertRaisesRegex(ValueError, "no_such_cause"):
            scene.add_hit({"hits": []}, "no_such_cause", "*", {})
        with self.assertRaisesRegex(ValueError, "order_same_row"):
            scene.add_hit({"hits": []}, "order_same_row", "left", {})

    def test_library_index_reads_names_frames_empty_and_tinted(self):
        identity, tint, alpha_only = [255, 255, 255, 255, 0, 0, 0], [255, 0, 255, 255, 0, 0, 0], [255, 255, 255, 128, 0, 0, 0]
        library = {
            "exports": {"water_tile_mid_1": 1, "p_water_tile_mid_1": 2, "q_water_tile_mid_1": 3,
                        "r_water_tile_mid_1": 4, "s_water_tile_mid_1": 5, "hole": 6},
            "shapes": {"1": [{"tex": 0, "v": [[0, 0, 0, 0]] * 3}], "6": []},
            "movies": {
                "2": {"children": [1], "blend": [0], "counts": [1], "feo": 0, "bank": 0},       # tinted
                "3": {"children": [1], "blend": [0], "counts": [1], "feo": 3, "bank": 0},       # alpha only
                "4": {"children": [2], "blend": [0], "counts": [1], "feo": 6, "bank": 0},       # tinted child
                "5": {"children": [1, 1], "blend": [0, 0], "counts": [1, 1], "feo": 9, "bank": 0},  # frame 1 tinted
            },
            "banks": [{"matrices": [], "colors": [identity, tint, alpha_only]}],
            "fe": [0, 0xFFFF, 1, 0, 0xFFFF, 2, 0, 0xFFFF, 0, 0, 0xFFFF, 0, 1, 0xFFFF, 1],
            "textFields": [],
        }
        index = scene.library_index(library)
        self.assertEqual(index["names"], set(library["exports"]))
        self.assertEqual(index["frames"]["s_water_tile_mid_1"], 2)
        self.assertEqual(index["empty"], {"hole"})
        self.assertEqual(index["tinted"], {"p_", "r_", "s_"})

    def test_fixture_index_has_the_same_shape(self):
        index = fixtures.library_index({"a", "b"}, frames={"a": 3}, empty={"c"}, tinted={"p_"})
        self.assertEqual(index, {"names": {"a", "b", "c"}, "frames": {"a": 3, "b": 1, "c": 1}, "empty": {"c"},
                                 "tinted": {"p_"}})

    def test_frames_are_pinned(self):
        self.assertEqual(scene.FRAMES, {"bouncer_tile_mid_1": 6, "iceisland_fragile_mid_1": 5, "snowtel_fragile_mid_1": 0})

    def test_every_emitted_cause_is_in_the_rules_table(self):
        ob = {"data": [{"x": 0, "y": 0, "ob": True}]}
        samples = [
            dict(rows=["MYTBCF"], prefix="p_", names={"wall1_mid_1", "crate_mid_1", "themed_mid_1", "fragile_mid_1",
                                                       "barrel_mid_1", "bush_mid_1"}),
            dict(rows=["YC"], prefix="tropicalisland_", names={"crate_mid_1", "barrel_mid_1"}),
            dict(rows=["aa", "a."], prefix="p_", names={"p_rope_fence_pole", "rope_fence_horizontal", "rope_fence_vertical"}),
            dict(rows=["N"], prefix="p_", names={"fence_tile_mid_1"}),
            dict(rows=["WW.", "WWW", ".WW"], prefix="p_", names={f"p_water_tile_{s}_1" for s in ("mid", "right", "bot", "top", "left", "c4")}),
            dict(rows=BOX, prefix="p_", names={"p_fence_tile_mid_1", "p_fence_tile_bot_1", "p_fence_tile_bot_2"}),
            dict(rows=[".NNN.", "..N..", "....."], prefix="p_", names=every("p_", "fence_tile")),
            dict(rows=["...", "NN.", "..N"], prefix="p_", names=every("p_", "fence_tile")),
            dict(rows=[row.replace("N", "E") for row in BOX], prefix="p_",
                 names={"p_indestructible_fence_tile_bot_2", "p_indestructible_fence_tile_mid_1"}),
            dict(rows=["E"], prefix="p_", names={"fence_tile_mid_1"}),
            dict(rows=["E"], prefix="q_", names={"q_indestructible_fence_tile_mid_1"}),
            dict(rows=["D"], names=set()),
            dict(rows=["D"], prefix="mine_", theme="Mine", names=set()),
            dict(rows=["D"], prefix="town_", names=set()),
            dict(rows=["M."], prefix="p_", names={"p_wall1_mid_1"}, metadata=ob, tinted={"p_"}),
            dict(rows=["J...", "..J.", "...."], names=set()),
            dict(rows=["MM"], prefix="a_", names={"a_wall1_mid_1", "b_wall1_mid_1"}, mode="LargeShowdown",
                 themes=[theme_row("Test", "a_"), theme_row("Zone", "b_")], location={"TileTheme1": "Zone"},
                 maps={"Test_TileThemeData": ["01"]}),
            dict(rows=["wzxv" + "." * 13], names={"speedup_tile", "slowdown_tile", "poison_tile", "damage_tile"}),
            dict(rows=["bb"], names={"default_track_straight", "default_track_corner"}),
            dict(rows=["ÈM"], prefix="p_", names={"p_wall1_mid_1", "p_wall1_mid_2"}, empty={"p_wall1_mid_1"}),
            dict(rows=["S..", "...", "..."], names={"snow_tile_mid_1"}),
            dict(rows=["M"], prefix="p_", names={"wall1_mid_1"},
                 previous=build(rows=["M"], prefix="p_", names={"p_wall1_mid_1"})),
        ]
        emitted = set()
        for kw in samples:
            emitted |= {h["cause"] for h in build(**kw)["hits"]}
        self.assertEqual(emitted, scene.TERRAIN_CAUSES)
        self.assertLessEqual(scene.TERRAIN_CAUSES, set(load_rules()))


if __name__ == "__main__":
    unittest.main()
