import io
import json
import tempfile
import unittest
from collections import defaultdict
from contextlib import redirect_stderr
from pathlib import Path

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


def theme_row(name, prefix, bg=(100, 150, 200), island="", *, hole="", ball="", goal1="", goal2="", safe=""):
    return {"Name": name, "TileSetPrefix": prefix, "MapPreviewBGColorRed": str(bg[0]),
            "MapPreviewBGColorGreen": str(bg[1]), "MapPreviewBGColorBlue": str(bg[2]), "Island": island,
            "MapPreviewGemGrabSpawnHoleExportName": hole, "MapPreviewBallExportName": ball,
            "MapPreviewGoal1ExportName": goal1, "MapPreviewGoal2ExportName": goal2, "MapPreviewSafeExportName": safe}


# Knockout: two teams and no objective, so a grid draws only what it spells.
def make_data(folder, rows, prefix="", *, mode="Knockout", metadata=None, themes=None, theme="Test", location=None,
              maps=None, texts=None, tiles=None):
    themes = [theme_row(theme, prefix)] if themes is None else themes
    row = {"Name": "Test", "TID": "TID_TEST", "LocationTheme": theme, "GameModeVariation": mode, "Map": "Test",
           **(location or {})}
    return fixtures.game_data(folder, maps={"Test": rows, **(maps or {})}, locations=[row], themes=themes,
                              metadata={"Test": metadata} if metadata else None, tiles=tiles,
                              texts={"TID_TEST": "Test Map"} if texts is None else texts)


def build(rows, prefix="", names=(), *, frames=None, empty=(), tinted=(), same=(), previous=None, alternative=None,
          map_name="Test Map", mode_id=0, own=True, **kw):
    """own adds one unrelated name to every tile set in use, so a set of borrowed art is not a missing set. same lists
    groups of names that draw the same; any other name is a drawing of its own."""
    with tempfile.TemporaryDirectory() as folder:
        data = make_data(folder, rows, prefix, **kw)
    sets = {row["TileSetPrefix"] for row in data.themes.values()} - {""}
    marks = {f"{tile_set}own_mark" for tile_set in sets} if own else set()
    index = fixtures.library_index(set(names) | marks, frames=frames, empty=empty, tinted=tinted, same=same)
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


def causes(result):
    return {found["cause"] for found in result["hits"]}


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

    def test_terrain_mid_variants_that_draw_the_same_are_not_a_choice(self):
        variants = ("p_wall1_mid_1", "p_wall1_mid_3", "p_wall1_mid_4")
        kw = dict(rows=["M"], prefix="p_", names=set(variants))
        result = build(same=[variants], **kw)
        self.assertNotIn("fence_variant_bot", causes(result))
        self.assertEqual(result["items"], build(**kw)["items"])
        for pair in (variants[:2], variants[1:], variants[::2]):  # one variant of the three is another drawing
            with self.subTest(pair=pair):
                found = hit(build(same=[pair], **kw), "fence_variant_bot", "p_")
                self.assertEqual((found["decision"], found["cells"]),
                                 ({"base": "wall1", "use": "mid_1", "variants": [1, 3, 4]}, [[0, 0]]))
        borrowed = dict(rows=["I"], prefix="p_", names={"indestructible_mid_1", "indestructible_mid_2"})
        self.assertNotIn("fence_variant_bot", causes(build(same=[borrowed["names"]], **borrowed)))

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

    def test_fence_variants_that_draw_the_same_are_not_a_choice(self):
        variants = ("p_fence_tile_bot_1", "p_fence_tile_bot_2", "p_fence_tile_bot_3")
        kw = dict(rows=BOX, prefix="p_", names={*variants, "p_fence_tile_mid_1"})
        result = build(same=[variants], **kw)
        self.assertNotIn("fence_variant_bot", causes(result))
        self.assertEqual(result["items"], build(**kw)["items"])
        for pair in (variants[:2], variants[1:], variants[::2]):
            with self.subTest(pair=pair):
                found = hit(build(same=[pair], **kw), "fence_variant_bot", "p_")
                self.assertEqual((found["decision"], found["cells"]),
                                 ({"base": "fence_tile", "use": "bot_1", "variants": [1, 2, 3]}, [[2, 2]]))

    def test_a_mid_that_draws_like_every_bot_is_not_a_choice(self):
        names = {"p_fence_tile_mid_1", "p_fence_tile_bot_1", "p_fence_tile_bot_2"}
        kw = dict(rows=BOX, prefix="p_", names=names)
        result = build(same=[names], **kw)
        self.assertEqual(causes(result) & {"fence_mid_vs_bot", "fence_missing_mid"}, {"fence_missing_mid"})
        self.assertEqual(result["items"], build(**kw)["items"])
        for bot in ("p_fence_tile_bot_1", "p_fence_tile_bot_2"):  # the other bot is another drawing
            with self.subTest(bot=bot):
                found = hit(build(same=[{"p_fence_tile_mid_1", bot}], **kw), "fence_mid_vs_bot", "p_")
                self.assertEqual((found["decision"], found["cells"]), ({"base": "fence_tile", "use": "mid_1"},
                                                                      [[1, 1], [2, 1], [3, 1], [1, 2], [3, 2]]))
        bots = {"p_fence_tile_bot_1", "p_fence_tile_bot_2"}
        self.assertIn("fence_mid_vs_bot", causes(build(same=[bots], **kw)))

    def test_mid_or_bot_is_settled_for_the_sets_a_screen_shows(self):
        def has(code, prefix, base, source=None):
            art = prefix if source is None else source
            result = build(rows=[row.replace("N", code) for row in BOX], prefix=prefix,
                           names={f"{art}{base}_mid_1", f"{art}{base}_bot_1"})
            self.assertIn("fence_missing_mid", causes(result))
            self.assertEqual(name_at(result, 1, 2), f"{art}{base}_mid_1")
            return "fence_mid_vs_bot" in causes(result)

        self.assertFalse(has("E", "tropicalisland_", "indestructible_fence_tile"))  # screen 20
        self.assertFalse(has("N", "puzzleworld_", "fence_tile"))                    # screen 24
        self.assertTrue(has("N", "tropicalisland_", "fence_tile"))
        self.assertTrue(has("E", "puzzleworld_", "indestructible_fence_tile"))
        self.assertTrue(has("N", "p_", "fence_tile"))
        # The screen showed the set's own art, not the default art a set borrows.
        self.assertTrue(has("N", "puzzleworld_", "fence_tile", source=""))
        self.assertTrue(has("E", "puzzleworld_", "fence_tile", source=""))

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

    def test_edges_whose_names_draw_the_same_are_not_a_choice(self):
        top = dict(rows=[".NNN.", "....."], prefix="p_", names=every("p_", "fence_tile"))
        line = {"p_fence_tile_bot_1", "p_fence_tile_topbot_1"}  # the middle cell, outside as the same cell or not
        self.assertEqual(hit(build(**top), "fence_edge_tb", "top")["cells"], [[1, 0], [2, 0], [3, 0]])
        result = build(same=[line], **top)
        self.assertEqual(hit(result, "fence_edge_tb", "top")["cells"], [[1, 0], [3, 0]])
        self.assertEqual(result["items"], build(**top)["items"])
        alone = dict(rows=["N..", "...", "..."], prefix="p_", names=every("p_", "fence_tile"))
        # One outside is enough for a choice: the corner has four ways to look at its two sides.
        corner = [f"p_fence_tile_{suffix}_1" for suffix in ("botright", "rightend", "botend", "single")]
        self.assertEqual(hit(build(**alone), "fence_edge_isolated", "*")["cells"], [[0, 0]])
        for k in range(4):
            with self.subTest(other=corner[k]):
                self.assertIn("fence_edge_isolated", causes(build(same=[corner[:k] + corner[k + 1:]], **alone)))
        result = build(same=[corner], **alone)
        self.assertFalse(causes(result) & {"fence_edge_isolated", "fence_edge_tb", "fence_edge_lr"})
        self.assertEqual(result["items"], build(**alone)["items"])

    def test_the_left_and_right_edge_cause_does_not_look_at_the_drawings(self):
        kw = dict(rows=["...", "NN.", "..."], prefix="p_", names=every("p_", "fence_tile"))
        self.assertEqual(build(same=[kw["names"]], **kw)["hits"], build(**kw)["hits"])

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

    def test_a_horizontal_piece_that_draws_like_bot_3_is_not_a_choice(self):
        kw = dict(rows=[".....", ".NNN.", "....."], prefix="snowtel_")
        names = every("snowtel_", "fence_tile") | {"snowtel_fence_tile_bot_3"}
        like = {"snowtel_fence_tile_topbot_1", "snowtel_fence_tile_bot_3"}
        self.assertNotIn("fence_variant_bot", causes(build(same=[like], names=names, **kw)))
        self.assertEqual(hit(build(names=names, **kw), "fence_variant_bot")["decision"],
                         {"base": "fence_tile", "use": "topbot_1", "against": "bot_3"})
        # Two pieces that draw the same still stand against a bot_3 that does not.
        names |= {"snowtel_fence_tile_topbot_2"}
        like = {"snowtel_fence_tile_topbot_1", "snowtel_fence_tile_topbot_2"}
        self.assertEqual(hit(build(same=[like], names=names, **kw), "fence_variant_bot")["decision"],
                         {"base": "fence_tile", "use": "topbot_1", "against": "bot_3"})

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

    def test_an_enclosed_j_on_an_ob_cell_is_a_choice_of_its_own(self):
        # Island maps mark some enclosed J as ob too: the hole they leave in the sea is approved apart from the others,
        # and their alternative is the sea, not the floor.
        kw = dict(rows=["....", ".JJ.", "...."], names=set(), metadata={"data": [{"x": 2, "y": 1, "ob": True}]},
                  themes=[theme_row("Test", "", island="true")])
        result = build(**kw)
        self.assertEqual((result["items"], result["floor"]), ([], ["0000", "0xx0", "0000"]))
        found = {json.dumps(h["decision"], sort_keys=True): (h["group"], h["cells"])
                 for h in result["hits"] if h["cause"] == "J_enclosed"}
        self.assertEqual(found, {'{"enclosedJ": "transparent"}': ("*", [[1, 1]]),
                                 '{"enclosedJ": "transparent", "ob": true}': ("*", [[2, 1]])})
        other = build(alternative="J_enclosed", **kw)
        self.assertEqual((other["floor"], other["items"], other["hits"]), (["0000", "00o0", "0000"], [], result["hits"]))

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
        self.assertEqual((result["prefix"], result["theme"], result["mode"], result["map"]), ("p_", "Test", "Knockout", "Test"))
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

    def test_the_alternative_also_draws_what_is_not_recorded(self):
        # A screen is compared with its alternative drawing, also where the screens settled the cause.
        kw = dict(rows=BOX, prefix="puzzleworld_", names={"puzzleworld_fence_tile_mid_1", "puzzleworld_fence_tile_bot_1"})
        self.assertNotIn("fence_mid_vs_bot", causes(build(**kw)))
        settled = build(alternative="fence_mid_vs_bot", **kw)
        self.assertEqual((name_at(settled, 1, 2), settled["hits"]), ("puzzleworld_fence_tile_bot_1", build(**kw)["hits"]))
        for cause in ("fence_mid_vs_bot", "fence_edge_tb", "fence_edge_isolated"):
            with self.subTest(cause):
                kw = self.CASES[cause]
                result = build(alternative=cause, same=[kw["names"]], **kw)
                self.assertNotIn(cause, causes(result))
                self.assertEqual(result["items"], build(alternative=cause, **kw)["items"])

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
        layout = {"id": 0, "modeId": 0, "mode": "Knockout", "map": "board", "environment": "Hub",
                  "rows": [".M.", "..."], "objects": [], "issues": [], "metadata": {}}
        result = scene.build_from_layout(layout, data, fixtures.library_index({"hub_wall1_mid_1"}))
        self.assertEqual((result["prefix"], result["name"], result["floor"], result["blocked"]),
                         ("hub_", None, ["000", "000"], []))
        self.assertEqual(result["names"], ["hub_wall1_mid_1"])


def theme(**columns):
    return theme_row("Test", "", **{"hole": "hub_spawn_hole", "ball": "icon_hud_brawl_ball", "goal1": "football_goal_red",
                                    "goal2": "football_goal_blue", "safe": "minicity_heist_safe", **columns})


THEME = theme()
OBJECT_NAMES = ({f"teleport_{k}" for k in range(1, 5)}
                | {f"springboard_{d}" for d in "up top_right right bottom_right down bottom_left left top_left".split()}
                | {f"icon_hud_{n}" for n in "spawn_team spawn_enemy spawn_neutral bounty brawl_ball volleyball basketball".split()}
                | {f"basketball_{part}_{team}" for part in ("line", "hoop") for team in ("blue", "red")}
                | {f"payload_track_{shape}_{team}" for shape in ("straight", "corner") for team in ("blue", "red")}
                | {f"payload_track_cart_{team}" for team in ("blue", "red")}
                | {"healing_tile", "icon_hotzone", "spawn_hole", "hub_spawn_hole", "heist_safe", "minicity_heist_safe",
                   "football_goal_red", "football_goal_blue", "payload_track_end_cap_red",
                   "payload_track_end_cap_blue_mortuary"})


def build_objects(rows, *, names=OBJECT_NAMES, themes=None, **kw):
    return build(rows=rows, names=names, themes=[THEME] if themes is None else themes, **kw)


def grid_with(code, x, y, w=7, h=7):
    rows = [["."] * w for _ in range(h)]
    rows[y][x] = code
    return ["".join(row) for row in rows]


def put(w, h, cells):
    rows = [["."] * w for _ in range(h)]
    for (x, y), code in cells.items():
        rows[y][x] = code
    return ["".join(row) for row in rows]


def placed(result, kinds=("object", "goal")):
    return [(i["name"], i["m"][4:]) for i in result["items"] if i["kind"] in kinds]


def only_object(result):
    items = [i for i in result["items"] if i["kind"] in ("object", "goal")]
    if len(items) != 1:
        raise AssertionError(f"{len(items)} objects: {items}")
    return items[0]


def causes(result):
    return {h["cause"] for h in result["hits"]} - {"order_same_row", "order_obj_tile", "checker_pm1"}


GOAL_CELLS = {(10, 0): "7", (10, 32): "6"}  # the rows the 3v3 goals were measured with
GOAL_CELLS_5V5 = {(10, 30): "6", (49, 30): "7"}


class ObjectiveTest(unittest.TestCase):
    def test_2v2_knockout_and_hot_zone(self):
        for mode in ("Knockout2v2", "KingOfHill2v2"):
            with self.subTest(mode):
                middle = ".8.8." if mode == "KingOfHill2v2" else "....."
                result = build_objects(["2...2", middle, "1...1"], mode=mode)
                self.assertEqual(result["blocked"], [])
                self.assertEqual([name_at(result, x, y) for x in (0, 4) for y in (0, 2)],
                                 ["icon_hud_spawn_enemy", "icon_hud_spawn_team"] * 2)
                if mode == "KingOfHill2v2":
                    self.assertEqual(hit(result, "hotzone_2v2", mode)["cells"], [[1, 1], [3, 1]])
                    self.assertEqual([p for p in placed(result) if p[0] == "icon_hotzone"],
                                     [("icon_hotzone", [30, 18]), ("icon_hotzone", [70, 18])])
                else:
                    self.assertEqual(len(placed(result)), 4)

    def test_objective_positions(self):
        # The hole and the safe are drawn around their origin, so they move to the middle of what the '8' marks: its
        # cell, or the 2x2 cells of a 5v5 gem mine whose top-left it is ('8's pair as (W-2-x, H-2-y) there).
        cases = [("GemGrab", "hub_spawn_hole", (70, 90)), ("GemGrab5v5", "hub_spawn_hole", (80, 100)),
                 ("KingOfHill", "icon_hotzone", (70, 78)), ("Bounty", "icon_hud_bounty", (60, 80)),
                 ("Heist", "minicity_heist_safe", (70, 90)), ("PaintBall", "icon_hud_brawl_ball", (60, 80))]
        for mode, name, (tx, ty) in cases:
            with self.subTest(mode):
                item = only_object(build_objects(grid_with("8", 3, 4), mode=mode))
                self.assertEqual((item["name"], item["m"]), (name, [1, 0, 0, 1, tx, ty]))
                self.assertEqual((item["kind"], item["x"], item["y"], item["code"]), ("object", 3, 4, "8"))

    def test_the_ball_and_puck_sit_on_their_8(self):
        puck = theme(ball="icon_hud_brawl_ball_airhockey")
        for mode, row, name in (("BrawlBall", THEME, "icon_hud_brawl_ball"), ("BrawlBall5v5", THEME, "icon_hud_brawl_ball"),
                                ("AirHockey", puck, "icon_hud_brawl_ball_airhockey")):
            with self.subTest(mode):
                result = build_objects(grid_with("8", 3, 4), mode=mode, themes=[row],
                                       names=OBJECT_NAMES | {"icon_hud_brawl_ball_airhockey"})
                self.assertEqual(placed(result, ("object",)), [(name, [60, 80])])

    def test_super_hockey_draws_as_air_hockey_but_asks_for_each_unscreened_part(self):
        puck = theme(ball="icon_hud_brawl_ball_airhockey", goal1="brawl_ball_goal_football_red",
                     goal2="brawl_ball_goal_football_blue")
        names = OBJECT_NAMES | {"icon_hud_brawl_ball_airhockey", "brawl_ball_goal_football_red",
                                "brawl_ball_goal_football_blue"}
        result = build_objects(grid_with("8", 3, 4), mode="SuperHockey", themes=[puck], names=names)
        self.assertEqual(placed(result, ("object",)), [("icon_hud_brawl_ball_airhockey", [60, 80])])
        self.assertEqual(sorted(name for name, _ in placed(result, ("goal",))),
                         ["brawl_ball_goal_football_blue", "brawl_ball_goal_football_red"])
        self.assertEqual(hit(result, "superhockey_puck")["decision"],
                         {"name": "icon_hud_brawl_ball_airhockey", "offset": [0, 0]})
        self.assertIn("goal_mode_unscreened", causes(result))
        self.assertNotIn("goal_art_unscreened", causes(result))
        respawns = build_objects(grid_with("6", 3, 4), mode="SuperHockey", themes=[puck], names=names)
        self.assertIn("respawn67_unscreened", causes(respawns))
        self.assertNotIn("goal_mode_unscreened", causes(build_objects(grid_with("8", 3, 4), mode="AirHockey",
                                                                       themes=[puck], names=names)))

    def test_the_modes_without_a_screen_take_the_objective_of_their_screened_twin(self):
        for mode, name, at in (("GemGrab2v2", "hub_spawn_hole", [70, 90]), ("BrawlBall2v2", "icon_hud_brawl_ball", [60, 80]),
                               ("BrawlBallV2", "icon_hud_brawl_ball", [60, 80]), ("AirHockey2v2", "icon_hud_brawl_ball", [60, 80])):
            with self.subTest(mode):
                result = build_objects(grid_with("8", 3, 4), mode=mode)
                self.assertEqual(placed(result, ("object",)), [(name, at)])
                self.assertEqual(hit(result, "twin_objective", mode)["cells"], [[3, 4]])
                self.assertEqual("goal_mode_unscreened" in causes(result), mode != "GemGrab2v2")
        self.assertEqual(causes(build_objects(["6"], mode="GemGrab2v2")) & {"respawn67_unscreened", "unknown_symbol"},
                         {"respawn67_unscreened"})
        self.assertIn("no8:BrawlBall", causes(build_objects(grid_with("6", 3, 4), mode="BrawlBallV2")))

    def test_5v5_hockey_puts_the_theme_puck_and_goals_where_5v5_brawl_ball_does(self):
        puck = theme(ball="icon_hud_brawl_ball_airhockey")
        names = OBJECT_NAMES | {"icon_hud_brawl_ball_airhockey"}
        rows = ["." * 60 for _ in range(60)]
        ball = build_objects(rows, mode="BrawlBall5v5", themes=[puck], names=names)
        hockey = build_objects(rows, mode="AirHockey5v5", themes=[puck], names=names)
        self.assertEqual(placed(hockey, ("goal",)), placed(ball, ("goal",)))
        self.assertEqual(placed(hockey, ("object",)), [("icon_hud_brawl_ball_airhockey", [590, 590])])
        self.assertEqual(hit(hockey, "twin_objective", "AirHockey5v5")["decision"],
                         {"name": "icon_hud_brawl_ball_airhockey", "at": [590, 590]})
        self.assertIn("goal_mode_unscreened", causes(hockey))

    def test_2v2_basket_brawl_has_the_court_of_3v3_and_asks_for_approval(self):
        rows = ["." * 21 for _ in range(33)]
        court = placed(build_objects(rows, mode="BasketBrawl"))
        result = build_objects(rows, mode="BasketBrawl2v2")
        self.assertEqual(placed(result), court)
        self.assertEqual(len(court), 5)
        self.assertIn("twin_objective", causes(result))

    def test_empty_theme_columns_use_the_default_art(self):
        bare = theme(hole="", ball="", safe="")
        for mode, name in (("GemGrab", "spawn_hole"), ("BrawlBall", "icon_hud_brawl_ball"), ("Heist", "heist_safe")):
            with self.subTest(mode):
                result = build_objects(grid_with("8", 3, 4), mode=mode, themes=[bare])
                self.assertEqual([name for name, _ in placed(result, ("object",))], [name])

    def test_unscreened_objectives_record_what_they_drew(self):
        cases = [("GemGrab5v5", "gem_5v5", {"name": "hub_spawn_hole", "offset": [20, 20]}),
                 ("KingOfHill", "hotzone", {"name": "icon_hotzone", "offset": [10, -2]}),
                 ("Heist", "heist_safe", {"name": "minicity_heist_safe", "offset": [10, 10], "frame": 0}),
                 ("PaintBall", "paintball_ball", {"name": "icon_hud_brawl_ball", "offset": [0, 0]})]
        for mode, cause, decision in cases:
            with self.subTest(mode):
                result = build_objects(grid_with("8", 3, 4), mode=mode)
                found = hit(result, cause)
                self.assertEqual((found["group"], found["decision"], found["cells"]), (mode, decision, [[3, 4]]))
                self.assertEqual(causes(result), {cause})
        for mode in ("GemGrab", "Bounty"):
            self.assertEqual(causes(build_objects(grid_with("8", 3, 4), mode=mode)), set())

    def test_maps_without_8_draw_the_objective_on_the_middle_cell(self):
        cases = [("GemGrab", "no8:GemGrab", "hub_spawn_hole", [10, 10]), ("Bounty", "no8:Bounty", "icon_hud_bounty", [0, 0]),
                 ("BrawlBall", "no8:BrawlBall", "icon_hud_brawl_ball", [0, 0]),
                 ("AirHockey", "no8:BrawlBall", "icon_hud_brawl_ball", [0, 0])]
        for mode, cause, name, offset in cases:
            with self.subTest(mode):
                result = build_objects(put(21, 33, {}), mode=mode)
                self.assertEqual(placed(result, ("object",)), [(name, [200 + offset[0], 320 + offset[1]])])
                found = hit(result, cause, mode)
                self.assertEqual((found["decision"], found["cells"]),
                                 ({"name": name, "offset": offset, "cell": "centre"}, [[10, 16]]))
                other = build_objects(put(21, 33, {}), mode=mode, alternative=cause)
                self.assertEqual(placed(other, ("object",)), [])
                self.assertEqual(other["hits"], result["hits"])
                self.assertNotIn(cause, causes(build_objects(put(21, 33, {(3, 4): "8"}), mode=mode)))

    def test_a_5v5_gem_mine_without_8_is_the_middle_2x2(self):
        result = build_objects(put(60, 60, {}), mode="GemGrab5v5")
        self.assertEqual(placed(result, ("object",)), [("hub_spawn_hole", [600, 600])])  # the middle of the map
        found = hit(result, "no8:GemGrab", "GemGrab5v5")
        self.assertEqual((found["decision"], found["cells"]),
                         ({"name": "hub_spawn_hole", "offset": [20, 20], "cell": "centre"}, [[29, 29]]))

    def test_an_8_under_the_sea_still_counts_as_an_8(self):
        sea = {"data": [{"x": 3, "y": 3, "ob": True}]}
        for mode in ("GemGrab", "Bounty", "BrawlBall", "BrawlBall5v5"):
            with self.subTest(mode):
                rows = put(60, 60, {(3, 3): "8", **GOAL_CELLS_5V5}) if mode == "BrawlBall5v5" else put(21, 33, {(3, 3): "8", **GOAL_CELLS})
                result = build_objects(rows, mode=mode, metadata=sea, themes=[{**THEME, "Island": "true"}])
                self.assertFalse(causes(result) & {"no8:GemGrab", "no8:Bounty", "no8:BrawlBall", "ball_5v5"})
                self.assertEqual(placed(result, ("object",)), [])

    def test_5v5_without_8_has_a_centre_ball(self):
        result = build_objects(put(60, 60, GOAL_CELLS_5V5), mode="BrawlBall5v5", themes=[theme(ball="icon_hud_pinball")])
        self.assertEqual(placed(result, ("object",)), [("icon_hud_brawl_ball", [590, 590])])
        found = hit(result, "ball_5v5")
        self.assertEqual((found["group"], found["decision"], found["cells"]),
                         ("BrawlBall5v5", {"name": "icon_hud_brawl_ball", "at": [590, 590]}, [[29, 29]]))
        self.assertEqual(causes(result), {"ball_5v5"})

    def test_volley_ball_is_on_the_middle_cell(self):
        result = build_objects(put(21, 33, {}), mode="VolleyBrawl")
        self.assertEqual(placed(result), [("icon_hud_volleyball", [200, 320])])
        self.assertEqual(hit(result, "volley")["decision"], {"name": "icon_hud_volleyball", "offset": [0, 0], "cell": "centre"})

    def test_theme_column_naming_a_missing_export_blocks_the_map(self):
        cases = [("Heist", "8", dict(safe="nonexistent_safe"), "MapPreviewSafeExportName", "nonexistent_safe"),
                 ("GemGrab", "8", dict(hole="no_hole"), "MapPreviewGemGrabSpawnHoleExportName", "no_hole"),
                 ("BrawlBall", "8", dict(ball="no_ball"), "MapPreviewBallExportName", "no_ball"),
                 ("PaintBall", "8", dict(ball=""), "MapPreviewBallExportName", "''"),
                 ("BrawlBall", "8", dict(goal1="no_goal"), "MapPreviewGoal1ExportName", "no_goal"),
                 ("BrawlBall5v5", "8", dict(goal2=""), "MapPreviewGoal2ExportName", "''")]
        for mode, code, columns, column, value in cases:
            with self.subTest(mode=mode, column=column):
                result = build_objects(grid_with(code, 3, 4), mode=mode, themes=[theme(**columns)])
                self.assertEqual([b["kind"] for b in result["blocked"]], ["missing-art"])
                self.assertIn(column, result["blocked"][0]["reason"])
                self.assertIn(value, result["blocked"][0]["reason"])

    def test_a_missing_default_name_says_the_theme_column_is_empty(self):
        cases = [("GemGrab", dict(hole=""), "MapPreviewGemGrabSpawnHoleExportName", "spawn_hole"),
                 ("Heist", dict(safe=""), "MapPreviewSafeExportName", "heist_safe"),
                 ("BrawlBall", dict(ball=""), "MapPreviewBallExportName", "icon_hud_brawl_ball")]
        for mode, columns, column, name in cases:
            with self.subTest(mode):
                result = build_objects(grid_with("8", 3, 4), mode=mode, themes=[theme(**columns)], names=OBJECT_NAMES - {name})
                found = [b for b in result["blocked"] if b["name"] == name]
                self.assertEqual(len(found), 1)
                reason = found[0]["reason"]
                for part in (column, "is empty", "default", name):
                    self.assertIn(part, reason)
                self.assertNotIn("names", reason)
        named = build_objects(grid_with("8", 3, 4), mode="Heist", themes=[theme(safe="nonexistent_safe")])
        self.assertNotIn("is empty", named["blocked"][0]["reason"])

    def test_an_empty_theme_column_without_a_default_name_is_named_as_it_is(self):
        result = build_objects(grid_with("8", 3, 4), mode="PaintBall", themes=[theme(ball="")])
        reason = result["blocked"][0]["reason"]
        self.assertIn("MapPreviewBallExportName names ''", reason)
        self.assertNotIn("default", reason)

    def test_a_fixed_name_missing_from_the_library_blocks_the_map(self):
        result = build_objects(grid_with("8", 3, 4), mode="Bounty", names=OBJECT_NAMES - {"icon_hud_bounty"})
        self.assertEqual([b["kind"] for b in result["blocked"]], ["missing-art"])
        self.assertIn("icon_hud_bounty", result["blocked"][0]["reason"])

    def test_a_tile_set_without_any_own_name_blocks_the_map(self):
        result = build(rows=["M"], prefix="p_", names={"wall1_mid_1", "pp_wall1_mid_1"}, own=False)
        self.assertEqual([(b["kind"], b["tileSet"]) for b in result["blocked"]], [("missing-art", "p_")])
        self.assertIn("p_", result["blocked"][0]["reason"])
        self.assertEqual(build(rows=["M"], prefix="p_", names={"wall1_mid_1", "p_crate_mid_1"}, own=False)["blocked"], [])
        self.assertEqual(build(rows=["M"], prefix="", names={"wall1_mid_1"}, own=False)["blocked"], [])
        themes = [theme_row("Test", "a_"), theme_row("Zone", "b_")]
        zones = build(rows=["MM"], prefix="a_", names={"a_wall1_mid_1", "wall1_mid_1"}, themes=themes, own=False,
                      mode="LargeShowdown", location={"TileTheme1": "Zone"}, maps={"Test_TileThemeData": ["01"]})
        self.assertEqual([b["kind"] for b in zones["blocked"]], ["missing-art"])
        self.assertIn("Zone", zones["blocked"][0]["reason"])


class GoalTest(unittest.TestCase):
    def test_3v3_and_5v5_goals(self):
        for mode in ("BrawlBall", "AirHockey"):
            result = build_objects(put(21, 33, {**GOAL_CELLS, (10, 16): "8"}), mode=mode)
            self.assertEqual([i["kind"] for i in result["items"][-2:]], ["goal", "goal"])
            self.assertEqual(placed(result, ("goal",)), [("football_goal_red", [120, 40]), ("football_goal_blue", [120, 600])])
            self.assertEqual(causes(result), set())
        result = build_objects(put(60, 60, {**GOAL_CELLS_5V5, (30, 30): "8"}), mode="BrawlBall5v5")
        self.assertEqual(placed(result, ("goal",)), [("football_goal_blue", [260, 420]), ("football_goal_red", [920, 420])])
        self.assertEqual(causes(result), set())

    def test_5v5_goals_are_drawn_even_where_their_anchor_is_ob(self):
        # Island 5v5 maps anchor both goals on an ob cell and game screen 19 shows them there.
        sea = {"data": [{"x": x, "y": 21, "ob": True} for x in (13, 46)]}
        result = build_objects(put(60, 60, {**GOAL_CELLS_5V5, (30, 30): "8"}), mode="BrawlBall5v5", metadata=sea,
                               themes=[{**THEME, "Island": "true"}])
        self.assertEqual([(i["x"], i["y"]) for i in result["items"] if i["kind"] == "goal"], [(13, 21), (46, 21)])
        self.assertEqual([i["kind"] for i in result["items"]], ["ocean", "ocean", "object", "goal", "goal"])

    def test_goal_art_without_a_screen_is_recorded_by_its_names(self):
        classic = [theme(goal1="goal_red", goal2="goal_blue")]
        names = OBJECT_NAMES | {"goal_red", "goal_blue"}
        result = build_objects(put(21, 33, {**GOAL_CELLS, (10, 16): "8"}), mode="BrawlBall", themes=classic, names=names)
        found = hit(result, "goal_art_unscreened")
        self.assertEqual((found["group"], found["decision"], found["cells"]),
                         ("goal_red/goal_blue", {"names": ["goal_red", "goal_blue"], "at": [[120, 40], [120, 600]]},
                          [[6, 2], [6, 30]]))
        five = build_objects(put(60, 60, {**GOAL_CELLS_5V5, (30, 30): "8"}), mode="BrawlBall5v5", themes=classic, names=names)
        self.assertEqual(causes(five), set())

    def test_3v3_goal_rows_other_than_the_first_and_last_are_ambiguous(self):
        result = build_objects(put(21, 33, {(10, 1): "7", (10, 31): "6", (10, 16): "8"}), mode="BrawlBall")
        found = hit(result, "goal_pos_ambiguous")
        self.assertEqual((found["group"], found["decision"], found["cells"]),
                         (str(EVENT_ID), {"at": [[120, 40], [120, 600]]}, [[10, 1], [10, 31]]))

    def test_respawns_under_the_sea_still_place_the_goal_rows(self):
        sea = {"data": [{"x": 10, "y": 0, "ob": True}, {"x": 10, "y": 30, "ob": True}]}
        themes = [{**THEME, "Island": "true"}]
        three = build_objects(put(21, 33, {**GOAL_CELLS, (3, 3): "8"}), mode="BrawlBall", metadata=sea, themes=themes)
        self.assertNotIn("goal_pos_ambiguous", causes(three))
        five = build_objects(put(60, 60, {**GOAL_CELLS_5V5, (3, 3): "8"}), mode="BrawlBall5v5", metadata=sea, themes=themes)
        self.assertNotIn("goal_pos_ambiguous", causes(five))
        # an ambiguous map names no ob cell
        odd = build_objects(put(60, 60, {(11, 30): "6", (48, 30): "7", (3, 3): "8"}), mode="BrawlBall5v5", themes=themes,
                            metadata={"data": [{"x": 11, "y": 30, "ob": True}]})
        self.assertEqual(hit(odd, "goal_pos_ambiguous")["cells"], [[48, 30]])

    def test_3v3_goals_on_another_grid_size_are_ambiguous(self):
        for w, h in ((21, 34), (17, 33)):
            with self.subTest(size=(w, h)):
                result = build_objects(put(w, h, {(10, 0): "7", (10, h - 1): "6", (5, 5): "8"}), mode="BrawlBall")
                found = hit(result, "goal_pos_ambiguous")
                self.assertEqual((found["group"], found["decision"], found["cells"]),
                                 (str(EVENT_ID), {"at": [[120, 40], [120, 600]]}, [[10, 0], [10, h - 1]]))
        # 21x33 with the usual rows is the only confirmed grid
        self.assertNotIn("goal_pos_ambiguous",
                         causes(build_objects(put(21, 33, {**GOAL_CELLS, (5, 5): "8"}), mode="BrawlBall")))

    def test_5v5_goal_columns_other_than_10_and_49_are_ambiguous(self):
        result = build_objects(put(60, 60, {(11, 30): "6", (48, 30): "7", (30, 30): "8"}), mode="BrawlBall5v5")
        found = hit(result, "goal_pos_ambiguous")
        self.assertEqual((found["group"], found["decision"], found["cells"]),
                         (str(EVENT_ID), {"at": [[260, 420], [920, 420]]}, [[11, 30], [48, 30]]))

    def test_basket_brawl_places_the_five_court_items(self):
        result = build_objects(put(21, 33, {}), mode="BasketBrawl")
        self.assertEqual(placed(result), [
            ("basketball_line_blue", [0, 330]), ("basketball_hoop_blue", [20, 330]), ("icon_hud_basketball", [200, 330]),
            ("basketball_hoop_red", [400, 330]), ("basketball_line_red", [420, 330])])
        self.assertEqual({i["kind"] for i in result["items"]}, {"object"})
        self.assertTrue(all(0 <= i["x"] < 21 and 0 <= i["y"] < 33 for i in result["items"]))
        self.assertEqual(causes(result), set())

    def test_basket_brawl_of_another_size_draws_nothing_and_is_recorded(self):
        result = build_objects(put(17, 33, {}), mode="BasketBrawl")
        self.assertEqual(placed(result), [])
        self.assertEqual((hit(result, "mode_obj")["group"], hit(result, "mode_obj")["decision"]),
                         ("BasketBrawl", {"draw": "none", "items": "basketball court"}))


class MarkerTest(unittest.TestCase):
    def test_team_spawns(self):
        result = build_objects(["1.2"], mode="Deathmatch5v5")
        self.assertEqual(placed(result), [("icon_hud_spawn_team", [0, 0]), ("icon_hud_spawn_enemy", [40, 0])])
        self.assertEqual(causes(result), set())

    def test_showdown_draws_only_its_own_letter(self):
        for mode, x in (("Showdown", 0), ("DuoShowdown", 1), ("TrioShowdown", 2)):
            with self.subTest(mode):
                result = build_objects(["123"], mode=mode)
                self.assertEqual(placed(result), [("icon_hud_spawn_neutral", [20 * x, 0])])
                self.assertEqual(causes(result), {"spawn_trio"} if mode == "TrioShowdown" else set())
        found = hit(build_objects(["123"], mode="TrioShowdown"), "spawn_trio", "TrioShowdown")
        self.assertEqual((found["decision"], found["cells"]),
                         ({"name": "icon_hud_spawn_neutral", "offset": [0, 0], "codes": ["3"]}, [[0, 0], [1, 0], [2, 0]]))

    def test_solo_and_pve_spawns(self):
        for mode, x in (("DeathmatchFFA", 0), ("Takedown", 0), ("Extraction", 0), ("LoadedShowdown", 0),
                        ("LoadedDuoShowdown", 1), ("LargeShowdown", 0), ("LargeShowdownDuo", 1)):
            with self.subTest(mode):
                result = build_objects(["123"], mode=mode)
                self.assertEqual(placed(result), [("icon_hud_spawn_neutral", [20 * x, 0])])
                found = hit(result, "spawn_ffa", mode)
                self.assertEqual(found["decision"],
                                 {"name": "icon_hud_spawn_neutral", "offset": [0, 0], "codes": [str(x + 1)]})
                if mode in ("LoadedShowdown", "LoadedDuoShowdown"):  # the modes whose '3' is a known spawn letter
                    self.assertEqual((causes(result), found["cells"]), ({"spawn_ffa"}, [[0, 0], [1, 0], [2, 0]]))
                    continue
                self.assertEqual((causes(result), found["cells"]), ({"spawn_ffa", "unknown_symbol"}, [[0, 0], [1, 0]]))
                unknown = hit(result, "unknown_symbol")
                self.assertEqual((unknown["group"], unknown["decision"], unknown["cells"]),
                                 (f"{mode}:3", {"code": "3", "mode": mode, "draw": "none"}, [[2, 0]]))
        for mode in ("BigGame", "BossFight", "MegaBoss", "MegaBoss2P", "MegaBoss5P", "MegaBoss20P", "RoboRumble", "CoopCooking", "MechaVan"):
            with self.subTest(mode):
                result = build_objects(["12"], mode=mode)
                self.assertEqual(placed(result), [("icon_hud_spawn_team", [0, 0])])
                found = hit(result, "spawn_pve", mode)
                self.assertEqual((found["decision"], found["cells"]), ({"draw": "none", "codes": ["2"]}, [[0, 0], [1, 0]]))
                self.assertEqual(causes(result), {"spawn_pve"})
        self.assertNotIn("spawn_ffa", causes(build_objects(["..."], mode="DeathmatchFFA")))

    def test_hide_and_seek_spawns_are_team_and_enemy_and_ask_for_approval(self):
        result = build_objects(["1.12"], mode="HunterSurvivor")
        self.assertEqual(placed(result), [("icon_hud_spawn_team", [0, 0]), ("icon_hud_spawn_team", [40, 0]),
                                          ("icon_hud_spawn_enemy", [60, 0])])
        found = hit(result, "spawn_hunter", "HunterSurvivor")
        self.assertEqual((found["decision"], found["cells"]),
                         ({"1": "icon_hud_spawn_team", "2": "icon_hud_spawn_enemy", "offset": [0, 0]},
                          [[0, 0], [2, 0], [3, 0]]))
        self.assertEqual(causes(result), {"spawn_hunter"})

    def test_loaded_duo_showdown_leaves_out_its_boxes_and_respawns_as_mode_objects(self):
        result = build_objects(["246"], mode="LoadedDuoShowdown")
        self.assertEqual(placed(result), [("icon_hud_spawn_neutral", [0, 0])])
        self.assertEqual({tuple(h["decision"]["codes"]): h["cells"] for h in result["hits"] if h["cause"] == "mode_obj"},
                         {("4",): [[1, 0]], ("6",): [[2, 0]]})
        self.assertEqual(causes(result), {"spawn_ffa", "mode_obj"})

    def test_a_mode_outside_the_spawn_rules_records_its_letters(self):
        result = build_objects(["12"], mode="GunGame")
        self.assertEqual(placed(result), [])
        self.assertEqual({g for c, g in pairs(result) if c == "unknown_symbol"}, {"GunGame:1", "GunGame:2"})

    def test_teleports_and_springboards_sit_on_the_next_cell(self):
        for code, name in [*zip("cdef", (f"teleport_{k}" for k in range(1, 5))),
                           *zip("KUHPLOGZ", (f"springboard_{d}" for d in "up top_right right bottom_right down "
                                             "bottom_left left top_left".split()))]:
            with self.subTest(code):
                item = only_object(build_objects(grid_with(code, 3, 4)))
                self.assertEqual((item["name"], item["m"], item["x"], item["y"]), (name, [1, 0, 0, 1, 80, 100], 3, 4))
        for code, name, cause, group in (("c", "teleport_1", "teleport_cf", "*"), ("f", "teleport_4", "teleport_cf", "*"),
                                         ("d", "teleport_2", "teleport_de", "d"), ("e", "teleport_3", "teleport_de", "e"),
                                         ("P", "springboard_bottom_right", "springboard", "*")):
            found = hit(build_objects(grid_with(code, 3, 4)), cause)
            self.assertEqual((found["group"], found["decision"], found["cells"]),
                             (group, {"code": code, "name": name, "offset": [20, 20]}, [[3, 4]]))

    def test_the_teleport_alternative_swaps_d_and_e(self):
        rows = ["c..", "d..", "e..", "f.."]
        candidate, other = build_objects(rows), build_objects(rows, alternative="teleport_de")
        self.assertEqual([n for n, _ in placed(candidate)], ["teleport_1", "teleport_2", "teleport_3", "teleport_4"])
        self.assertEqual([n for n, _ in placed(other)], ["teleport_1", "teleport_3", "teleport_2", "teleport_4"])
        self.assertEqual(other["hits"], candidate["hits"])

    def test_healing_pad_sits_on_the_next_cell(self):
        result = build_objects(grid_with("y", 3, 4))
        self.assertEqual(placed(result), [("healing_tile", [80, 100])])
        found = hit(result, "healing", "*")
        self.assertEqual((found["decision"], found["cells"]), ({"name": "healing_tile", "offset": [20, 20]}, [[3, 4]]))

    def test_rule_causes_win_over_unknown_symbol(self):
        cases = [("Takedown", "4", "mode_obj"), ("Knockout", "(", "mode_obj"), ("Arena", "(", "mode_obj"),
                 ("Arena", "!", "mode_obj"), ("Extraction", "g", "mode_obj"), ("Extraction", "8", "mode_obj"),
                 ("RoboRumble", "5", "mode_obj"), ("Takedown", "8", "mode_obj"), ("LargeShowdown", "6", "mode_obj"),
                 ("LargeShowdown", "7", "mode_obj"), ("Deathmatch5v5", "6", "respawn67_unscreened"),
                 ("Deathmatch5v5", "7", "respawn67_unscreened"), ("PaintBall", "6", "respawn67_unscreened"),
                 ("Showdown", "6", "sd6"), ("TrioShowdown", "6", "sd6"), ("TrioShowdown", "4", "box4_trio"),
                 ("CTF", "8", "ctf"), ("Payload", "8", "payload")]
        for mode, code, cause in cases:
            with self.subTest(mode=mode, code=code):
                result = build_objects(grid_with(code, 3, 4), mode=mode)
                self.assertEqual(placed(result), [])
                found = hit(result, cause)
                self.assertEqual((found["group"], found["cells"]), (mode, [[3, 4]]))
                self.assertEqual(causes(result), {cause})
                if cause != "payload":
                    self.assertEqual(found["decision"], {"draw": "none", "codes": [code]})
        q = build_objects(grid_with("Q", 3, 4))
        self.assertEqual((hit(q, "Q")["group"], hit(q, "Q")["decision"], causes(q)),
                         (str(EVENT_ID), {"draw": "none", "codes": ["Q"]}, {"Q"}))

    def test_confirmed_markers_draw_and_record_nothing(self):
        for mode, code in (("Showdown", "4"), ("DuoShowdown", "4")):
            result = build_objects(grid_with(code, 3, 4), mode=mode)
            self.assertEqual((placed(result), causes(result)), ([], set()))

    def test_ctf_and_mode_objects_draw_nothing_and_are_recorded(self):
        result = build_objects(["8g", "58"], mode="Invasion")
        self.assertEqual(placed(result), [])
        self.assertEqual({tuple(h["decision"]["codes"]): h["cells"] for h in result["hits"] if h["cause"] == "mode_obj"},
                         {("8",): [[0, 0], [1, 1]], ("g",): [[1, 0]], ("5",): [[0, 1]]})
        ctf = build_objects(["8.8"], mode="CTF")
        self.assertEqual((placed(ctf), hit(ctf, "ctf", "CTF")["cells"]), ([], [[0, 0], [2, 0]]))

    def test_unknown_symbol_is_not_drawn_and_is_recorded(self):
        result = build_objects(put(7, 7, {(3, 4): "~", (5, 5): "8"}), mode="GemGrab")
        self.assertEqual(placed(result), [("hub_spawn_hole", [110, 110])])
        found = hit(result, "unknown_symbol")
        self.assertEqual((found["group"], found["decision"], found["cells"]),
                         ("GemGrab:~", {"code": "~", "mode": "GemGrab", "draw": "none"}, [[3, 4]]))
        self.assertEqual(causes(result), {"unknown_symbol"})
        for mode, code in (("Knockout", "3"), ("Knockout", "6"), ("Takedown", "~")):
            other = build_objects(grid_with(code, 3, 4), mode=mode)
            self.assertEqual(pairs(other) & {("unknown_symbol", f"{mode}:{code}")}, {("unknown_symbol", f"{mode}:{code}")})

    def test_only_E_is_drawn_on_ob_cells(self):
        codes = "1c8yK6Q~(5"
        metadata = {"data": [{"x": x, "y": 0, "ob": True} for x in range(len(codes))] + [{"x": 0, "y": 0, "t": 1}]}
        for mode in ("KingOfHill", "Arena", "TrioShowdown", "Payload"):
            with self.subTest(mode):
                result = build_objects([codes + "bb", "." * 12], mode=mode,
                                       metadata={"data": metadata["data"] + [{"x": x, "y": 0, "ob": True} for x in (10, 11)]},
                                       themes=[{**THEME, "Island": "true"}])
                self.assertEqual({i["kind"] for i in result["items"]}, {"ocean"})
                self.assertEqual(causes(result), {"ob_sea"})

    def test_the_middle_of_the_map_is_left_alone_when_it_is_ob(self):
        for mode in ("GemGrab", "VolleyBrawl"):
            result = build_objects(put(5, 5, {}), mode=mode, metadata={"data": [{"x": 2, "y": 2, "ob": True}]},
                                   themes=[{**THEME, "Island": "true"}])
            self.assertEqual((placed(result), causes(result)), ([], {"ob_sea"}))

    def test_metadata_t_and_c_are_recorded_from_their_keys(self):
        t = build_objects(["...."], mode="TagTeam", metadata={"data": [{"x": 1, "y": 0, "t": 1}, {"x": 2, "y": 0, "t": 1}]})
        self.assertEqual((hit(t, "meta_t", "*")["decision"], hit(t, "meta_t")["cells"], causes(t)),
                         ({"draw": "none", "key": "t"}, [[1, 0], [2, 0]], {"meta_t"}))
        c = build_objects(["...."], mode="PaintBall", metadata={"data": [{"x": 1, "y": 0, "c": 0}, {"x": 2, "y": 0, "c": 1}]})
        self.assertEqual((hit(c, "meta_c")["group"], hit(c, "meta_c")["decision"], hit(c, "meta_c")["cells"], causes(c)),
                         ("PaintBall", {"draw": "none", "key": "c"}, [[1, 0], [2, 0]], {"meta_c"}))
        elsewhere = build_objects(["...."], mode="Knockout", metadata={"data": [{"x": 1, "y": 0, "c": 7, "t": "a=b"}]})
        self.assertEqual(causes(elsewhere), {"meta_c", "meta_t"})

    def test_other_metadata_is_unknown(self):
        result = build_objects(["...."], metadata={"data": [{"x": 1, "y": 0, "t": 1, "zz": 5}, {"x": 9, "y": 0, "t": 1}],
                                                   "extra": 1})
        self.assertEqual({g for c, g in pairs(result) if c == "unknown_metadata"}, {str(EVENT_ID)})
        decisions = [(h["decision"], h["cells"]) for h in result["hits"] if h["cause"] == "unknown_metadata"]
        self.assertEqual(decisions, [({"metadata": "ignored", "reason": "Unexpected document property extra"}, []),
                                     ({"metadata": "ignored", "key": "zz"}, [[1, 0]]),
                                     ({"metadata": "ignored", "reason": "Invalid metadata coordinates"}, [])])
        self.assertIn("meta_t", causes(result))


WOK_NAMES = OBJECT_NAMES | {"icon_cooking_wok_blue", "icon_cooking_wok_red"}
MECHAVAN_NAMES = OBJECT_NAMES | {f"mechavan_track_{part}" for part in ("straight", "corner", "start", "end", "cart")}


class CounterlightTest(unittest.TestCase):
    def test_blue_trees_follow_metadata_and_extra_markers_stay_hidden(self):
        metadata = {"data": [{"x": 2, "y": 0, "id": 1}, {"x": 3, "y": 0, "id": 1},
                             {"x": 4, "y": 0, "id": 0}, {"x": 5, "y": 0, "id": 0}]}
        trees = {"default_xmas_tree_A_blue", "default_xmas_tree_B_blue"}
        result = build_objects(["16g88g72"], mode="SearchAndDestroy", names=OBJECT_NAMES | trees, metadata=metadata)
        self.assertEqual(result["blocked"], [])
        self.assertEqual(placed(result), [("icon_hud_spawn_team", [0, 0]), ("default_xmas_tree_B_blue", [50, 10]),
                                          ("default_xmas_tree_A_blue", [110, 10]), ("icon_hud_spawn_enemy", [140, 0])])
        self.assertEqual(causes(result), {"counterlight"})
        self.assertEqual(hit(result, "counterlight", "SearchAndDestroy")["decision"]["omit"], ["6", "7", "8"])

    def test_missing_or_unknown_tree_id_needs_review(self):
        for metadata in (None, {"data": [{"x": 0, "y": 0, "id": 2}]}):
            with self.subTest(metadata=metadata):
                result = build_objects(["g"], mode="SearchAndDestroy", metadata=metadata)
                self.assertEqual(placed(result), [])
                self.assertEqual(hit(result, "counterlight")["decision"]["markerId"], metadata and 2)


class CookingTest(unittest.TestCase):
    IDS = {"data": [{"x": 0, "y": 1, "id": 0}, {"x": 4, "y": 1, "id": 1}]}

    def test_each_8_is_the_wok_its_metadata_id_picks(self):
        # The art named red draws a blue wok: id 0, on the side of the blue '1' rings, takes it.
        result = build_objects(["1...2", "8...8"], mode="Cooking", names=WOK_NAMES, metadata=self.IDS)
        self.assertEqual(placed(result), [("icon_hud_spawn_team", [0, 0]), ("icon_hud_spawn_enemy", [80, 0]),
                                          ("icon_cooking_wok_red", [10, 30]), ("icon_cooking_wok_blue", [90, 30])])
        found = hit(result, "cooking_wok", "Cooking")
        self.assertEqual((found["decision"], found["cells"]), (
            {"byMetadataId": {"0": "icon_cooking_wok_red", "1": "icon_cooking_wok_blue"}, "offset": [10, 10]},
            [[0, 1], [4, 1]]))
        self.assertEqual(causes(result), {"cooking_wok"})  # the id is the wok's, not unknown metadata

    def test_the_alternative_goes_by_the_names_of_the_woks(self):
        result = build_objects(["1...2", "8...8"], mode="Cooking", names=WOK_NAMES, metadata=self.IDS,
                               alternative="cooking_wok")
        self.assertEqual(placed(result, ("object",))[2:], [("icon_cooking_wok_blue", [10, 30]),
                                                           ("icon_cooking_wok_red", [90, 30])])
        self.assertEqual(hit(result, "cooking_wok")["decision"]["byMetadataId"],
                         {"0": "icon_cooking_wok_red", "1": "icon_cooking_wok_blue"})  # the hits stay the candidate's

    def test_coop_cooking_draws_its_one_wok_the_same_way(self):
        result = build_objects(["1.8"], mode="CoopCooking", names=WOK_NAMES,
                               metadata={"data": [{"x": 2, "y": 0, "id": 0}]})
        self.assertEqual(placed(result), [("icon_hud_spawn_team", [0, 0]), ("icon_cooking_wok_red", [50, 10])])
        self.assertEqual(hit(result, "cooking_wok", "CoopCooking")["decision"],
                         hit(build_objects(["1...2", "8...8"], mode="Cooking", names=WOK_NAMES, metadata=self.IDS),
                             "cooking_wok")["decision"])
        self.assertEqual(causes(result), {"cooking_wok", "spawn_pve"})

    def test_an_8_without_a_known_id_is_not_drawn(self):
        for metadata in (None, {"data": [{"x": 0, "y": 0, "id": 2}]}):
            with self.subTest(metadata=metadata):
                result = build_objects(["8.1"], mode="Cooking", names=WOK_NAMES, metadata=metadata)
                self.assertEqual(placed(result), [("icon_hud_spawn_team", [40, 0])])
                found = hit(result, "cooking_wok")
                self.assertEqual(found["decision"]["draw"], "none")
                self.assertEqual(found["decision"]["markerId"], metadata and 2)

    def test_the_ingredient_markers_are_mode_objects(self):
        result = build_objects(["g"], mode="Cooking", names=WOK_NAMES)
        self.assertEqual(hit(result, "mode_obj", "Cooking")["decision"], {"draw": "none", "codes": ["g"]})


class MechaVanTest(unittest.TestCase):
    # One track from the start beside the '8' (2, 0) to its end (4, 3).
    ROWS = ["1.8..",
            "..b..",
            "..bb.",
            "...bb",
            "2...."]

    def test_the_track_runs_from_the_start_beside_the_8_to_its_end(self):
        result = build_objects(self.ROWS, mode="MechaVan", names=MECHAVAN_NAMES)
        items = {(i["x"], i["y"]): (i["name"], i["m"]) for i in result["items"] if i["kind"] == "track"}
        self.assertEqual(items, {
            (2, 1): ("mechavan_track_start", [0, 1, -1, 0, 60, 20]),        # neighbour south
            (2, 2): ("mechavan_track_corner", [0, 1, -1, 0, 60, 40]),       # up and right
            (3, 2): ("mechavan_track_corner", [0, -1, 1, 0, 60, 60]),       # left and down
            (3, 3): ("mechavan_track_corner", [0, 1, -1, 0, 80, 60]),       # up and right
            (4, 3): ("mechavan_track_end", [-1, 0, 0, -1, 100, 80]),        # neighbour west
        })
        self.assertEqual(placed(result, ("object",)), [("icon_hud_spawn_team", [0, 0]), ("mechavan_track_cart", [40, 0])])
        found = hit(result, "mechavan_track", "MechaVan")
        self.assertEqual(found["cells"], [[2, 0], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3]])
        self.assertEqual(found["decision"]["start"], "mechavan_track_start")
        self.assertEqual(causes(result), {"mechavan_track", "spawn_pve"})
        self.assertNotIn("default_track_straight", {i["name"] for i in result["items"]})

    def test_a_track_that_is_not_one_path_with_its_8_is_not_drawn(self):
        cases = {("..8", "bb.", "...", "bb."): "not one track", ("8b.", "bbb", ".b."): "not one path",
                 ("bbb", "...", "1.."): "not exactly one '8' at its ends", ("8bb8",): "not exactly one '8' at its ends"}
        for rows, reason in cases.items():
            with self.subTest(rows=rows):
                result = build_objects(list(rows), mode="MechaVan", names=MECHAVAN_NAMES)
                self.assertEqual([i for i in result["items"] if i["kind"] == "track" or i["code"] == "8"], [])
                self.assertEqual({(h["decision"]["draw"], h["decision"]["track"]) for h in result["hits"]
                                  if h["cause"] == "mechavan_track"}, {("none", reason)})


class PayloadTest(unittest.TestCase):
    # Two tracks. The lower '8' is nearer the '1' (blue), the upper one nearer the '2' (red).
    ROWS = [".2....8",
            "......b",
            ".b...bb",
            ".b...b.",
            ".bb....",
            "..b....",
            "..8....",
            "...1..."]

    def test_each_track_is_one_team_and_the_8_is_its_cart(self):
        result = build_objects(self.ROWS, mode="Payload")
        items = {(i["x"], i["y"]): (i["name"], i["m"]) for i in result["items"] if i["kind"] == "track"}
        blue_cap, red_cap = "payload_track_end_cap_blue_mortuary", "payload_track_end_cap_red"
        # ROT: 0 identity, 90 (0, 1, -1, 0, 20, 0), 180 (-1, 0, 0, -1, 20, 20), 270 (0, -1, 1, 0, 0, 20); a cap's
        # neighbour is east at 0.
        self.assertEqual(items, {
            (1, 2): (blue_cap, [0, 1, -1, 0, 40, 40]),                        # neighbour south
            (1, 3): ("payload_track_straight_blue", [0, 1, -1, 0, 40, 60]),
            (1, 4): ("payload_track_corner_blue", [0, 1, -1, 0, 40, 80]),     # up and right
            (2, 4): ("payload_track_corner_blue", [0, -1, 1, 0, 40, 100]),    # left and down
            (2, 5): (blue_cap, [0, -1, 1, 0, 40, 120]),                       # neighbour north
            (6, 1): (red_cap, [0, 1, -1, 0, 140, 20]),                        # neighbour south
            (6, 2): ("payload_track_corner_red", [1, 0, 0, 1, 120, 40]),      # up and left
            (5, 2): ("payload_track_corner_red", [-1, 0, 0, -1, 120, 60]),    # right and down
            (5, 3): (red_cap, [0, -1, 1, 0, 100, 80]),                        # neighbour north
        })
        self.assertEqual([(i["name"], i["m"], i["kind"], i["code"]) for i in result["items"] if i["kind"] == "object"], [
            ("icon_hud_spawn_enemy", [1, 0, 0, 1, 20, 0], "object", "2"),
            ("payload_track_cart_red", [1, 0, 0, 1, 120, 0], "object", "8"),
            ("payload_track_cart_blue", [1, 0, 0, 1, 40, 120], "object", "8"),
            ("icon_hud_spawn_team", [1, 0, 0, 1, 60, 140], "object", "1")])
        found = hit(result, "payload", "Payload")
        self.assertEqual(found["cells"], [[6, 0], [6, 1], [1, 2], [5, 2], [6, 2], [1, 3], [5, 3], [1, 4], [2, 4], [2, 5], [2, 6]])
        decision = found["decision"]
        self.assertEqual(decision["track"], {team: [f"payload_track_{shape}_{team}" for shape in ("straight", "corner")]
                                             for team in ("blue", "red")})
        self.assertEqual(decision["endCap"], {"blue": blue_cap, "red": red_cap})
        self.assertEqual(decision["cart"], {"blue": "payload_track_cart_blue", "red": "payload_track_cart_red"})
        self.assertEqual((decision["cartOffset"], decision["endCapTurn0"]), ([0, 0], "neighbour east"))
        self.assertTrue(decision["team"])
        self.assertEqual(causes(result), {"payload"})
        # The decision is the same on every map, whatever its tracks.
        mirrored = [line.translate(str.maketrans("12", "21")) for line in reversed(self.ROWS)]
        self.assertEqual(hit(build_objects(mirrored, mode="Payload"), "payload")["fingerprint"], found["fingerprint"])

    def test_the_team_follows_the_8_and_not_the_track(self):
        swapped = [line.translate(str.maketrans("12", "21")) for line in self.ROWS]
        result = build_objects(swapped, mode="Payload")
        self.assertEqual([i["name"] for i in result["items"] if i["kind"] == "object"],
                         ["icon_hud_spawn_team", "payload_track_cart_blue", "payload_track_cart_red", "icon_hud_spawn_enemy"])
        self.assertIn("payload_track_corner_red", {i["name"] for i in result["items"] if (i["x"], i["y"]) == (1, 4)})

    def test_payload_track_is_drawn_in_row_order_with_the_terrain(self):
        rows = ["1.......", "8bbb....", ".M......", "........", ".......2"]
        result = build_objects(rows, mode="Payload", names=OBJECT_NAMES | {"wall1_mid_1"})
        self.assertEqual([(i["kind"], i["code"]) for i in result["items"]],
                         [("track", "b"), ("track", "b"), ("track", "b"), ("tile", "M"), ("object", "1"), ("object", "8"),
                          ("object", "2")])

    def test_tracks_that_are_not_one_path_are_not_drawn(self):
        single = ["8b...", "1...2"]
        ring = ["bbb..8", "b.b...", "bbb..1", ".....2"]
        branch = [".b....", "bbb...", "......", "1.8..2"]
        loop_with_tails = ["8.bbb..", "bbb.bbb", "..bbb..", "1.....2"]  # two ends, but three-way cells
        for rows in (single, ring, branch, loop_with_tails):
            with self.subTest(rows=rows):
                result = build_objects(rows, mode="Payload")
                self.assertEqual({i["kind"] for i in result["items"]}, {"object"})
                self.assertEqual([i["name"] for i in result["items"] if i["code"] == "8"], [])
                self.assertEqual(result["blocked"], [])
                decisions = {h["decision"]["codes"][0]: h["decision"]["track"] for h in result["hits"] if h["cause"] == "payload"}
                self.assertEqual(decisions["b"], "not one path")
                self.assertEqual(sum(len(h["cells"]) for h in result["hits"] if h["cause"] == "payload" and h["decision"]["codes"] == ["b"]),
                                 sum(row.count("b") for row in rows))
                self.assertEqual({h["decision"]["draw"] for h in result["hits"] if h["cause"] == "payload"}, {"none"})

    def test_tracks_without_exactly_one_8_at_an_end_are_not_drawn(self):
        for rows in (["1.bbb.2", "......."], ["8bbb8..", "1.....2"], ["1.bbb.2", "...8..."]):
            with self.subTest(rows=rows):
                result = build_objects(rows, mode="Payload")
                self.assertEqual([i for i in result["items"] if i["kind"] == "track" or i["code"] == "8"], [])
                decisions = {tuple(h["decision"]["codes"]): h["decision"] for h in result["hits"] if h["cause"] == "payload"}
                self.assertEqual(decisions["b",]["draw"], "none")
                self.assertEqual(decisions["b",]["track"], "not exactly one '8' at its ends")
                if any("8" in row for row in rows):
                    self.assertEqual(decisions["8",]["draw"], "none")

    def test_a_track_whose_8_is_as_near_to_1_as_to_2_is_not_drawn(self):
        result = build_objects(["1.8bb", ".....", "..2.."], mode="Payload")
        self.assertEqual([i for i in result["items"] if i["kind"] == "track" or i["code"] == "8"], [])
        self.assertEqual({tuple(h["decision"]["codes"]): (h["decision"]["track"], h["cells"]) for h in result["hits"]
                          if h["cause"] == "payload"}, {("b",): ("its '8' is as near to '1' as to '2'", [[3, 0], [4, 0]]),
                                                        ("8",): ("its '8' is as near to '1' as to '2'", [[2, 0]])})
        only_two = build_objects(["8bb..", "....2"], mode="Payload")
        self.assertIn("payload_track_cart_red", [i["name"] for i in only_two["items"]])
        no_spawns = build_objects(["8bb"], mode="Payload")
        self.assertEqual({h["decision"]["track"] for h in no_spawns["hits"] if h["cause"] == "payload"},
                         {"its '8' is as near to '1' as to '2'"})

    def test_only_the_bad_track_and_its_8_are_left_out(self):
        rows = [*self.ROWS, "......b", "......."]  # a lone track cell below the two good tracks
        result = build_objects(rows, mode="Payload")
        self.assertEqual(sum(i["kind"] == "track" for i in result["items"]), 9)
        self.assertEqual([i["name"] for i in result["items"] if i["code"] == "8"], ["payload_track_cart_red", "payload_track_cart_blue"])
        self.assertEqual(sorted(h["decision"].get("draw", "drawn") for h in result["hits"] if h["cause"] == "payload"), ["drawn", "none"])

    def test_an_8_beside_no_track_end_is_not_drawn(self):
        result = build_objects(["1....2", "..8...", "......"], mode="Payload")
        found = hit(result, "payload")
        self.assertEqual((found["decision"], found["cells"]),
                         ({"draw": "none", "codes": ["8"], "track": "no track end beside it"}, [[2, 1]]))
        # beside the middle of a track, not its end
        result = build_objects(["1.8bbb", "....8.", "......", ".....2"], mode="Payload")
        self.assertEqual([i["name"] for i in result["items"] if i["code"] == "8"], ["payload_track_cart_blue"])
        self.assertEqual({tuple(h["cells"][0]): h["decision"]["track"] for h in result["hits"] if h["cause"] == "payload"
                          and h["decision"].get("draw")}, {(4, 1): "no track end beside it"})


class ObjectOrderTest(unittest.TestCase):
    ROWS = put(21, 33, {**GOAL_CELLS, (3, 5): "1", (3, 6): "M", (2, 2): "2", (10, 16): "8"})
    NAMES = OBJECT_NAMES | {"wall1_mid_1"}

    def test_objects_follow_all_tiles_and_goals_come_last(self):
        result = build_objects(self.ROWS, mode="BrawlBall", names=self.NAMES)
        self.assertEqual([i["name"] for i in result["items"]],
                         ["wall1_mid_1", "icon_hud_spawn_enemy", "icon_hud_spawn_team", "icon_hud_brawl_ball",
                          "football_goal_red", "football_goal_blue"])
        found = hit(result, "order_obj_tile", "*")
        self.assertEqual((found["decision"], found["cells"]), ({"objects": "after-tiles", "pads": "in-row"}, []))
        self.assertNotIn("order_obj_tile", {h["cause"] for h in build_objects(["M"], names=self.NAMES)["hits"]})

    def test_the_order_alternative_mixes_objects_into_the_rows(self):
        candidate = build_objects(self.ROWS, mode="BrawlBall", names=self.NAMES)
        other = build_objects(self.ROWS, mode="BrawlBall", names=self.NAMES, alternative="order_obj_tile")
        self.assertEqual([i["name"] for i in other["items"]],
                         ["icon_hud_spawn_enemy", "icon_hud_spawn_team", "wall1_mid_1", "icon_hud_brawl_ball",
                          "football_goal_red", "football_goal_blue"])
        self.assertEqual((other["hits"], sorted(other["names"])), (candidate["hits"], candidate["names"]))

    PAD_ROWS = ["MM1MM",
                "M.cMM",
                "MKMMM",
                "MMMMM",
                "MyMMM"]

    def test_pads_are_drawn_in_their_row_after_their_cell_and_spawns_after_all_tiles(self):
        result = build_objects(self.PAD_ROWS, names=self.NAMES)
        self.assertEqual([(i["name"], i["x"], i["y"]) for i in result["items"] if i["kind"] == "object" or i["y"] in (1, 2, 4)], [
            ("wall1_mid_1", 0, 1), ("teleport_1", 2, 1), ("wall1_mid_1", 3, 1), ("wall1_mid_1", 4, 1),
            ("wall1_mid_1", 0, 2), ("springboard_up", 1, 2), ("wall1_mid_1", 2, 2), ("wall1_mid_1", 3, 2), ("wall1_mid_1", 4, 2),
            ("wall1_mid_1", 0, 4), ("healing_tile", 1, 4), ("wall1_mid_1", 2, 4), ("wall1_mid_1", 3, 4), ("wall1_mid_1", 4, 4),
            ("icon_hud_spawn_team", 2, 0)])
        self.assertEqual(next(i["kind"] for i in result["items"] if i["name"] == "teleport_1"), "object")

    def test_pads_follow_the_terrain_of_their_own_cell(self):
        result = build_objects(["..", "cM", "MM"], names=self.NAMES)
        self.assertEqual([(i["name"], i["x"], i["y"]) for i in result["items"]],
                         [("teleport_1", 0, 1), ("wall1_mid_1", 1, 1), ("wall1_mid_1", 0, 2), ("wall1_mid_1", 1, 2)])

    def test_the_order_alternative_moves_only_the_other_objects(self):
        candidate = build_objects(self.PAD_ROWS, names=self.NAMES)
        other = build_objects(self.PAD_ROWS, names=self.NAMES, alternative="order_obj_tile")
        pads = {"teleport_1", "springboard_up", "healing_tile"}

        def without_spawns(result):
            return [(i["name"], i["x"], i["y"]) for i in result["items"] if i["name"] not in ("icon_hud_spawn_team",)]

        self.assertEqual(without_spawns(other), without_spawns(candidate))
        names = [i["name"] for i in other["items"]]
        self.assertLess(names.index("icon_hud_spawn_team"), names.index("teleport_1"))
        self.assertEqual(names.index("icon_hud_spawn_team"), 2)  # row 0: wall, wall, then the spawn of (2, 0)
        self.assertEqual({n for n in names if n in pads}, pads)
        self.assertEqual(other["hits"], candidate["hits"])

    def test_every_pad_is_drawn_in_the_row_of_its_cell(self):
        for code in "cdefKUHPLOGZy":
            with self.subTest(code):
                result = build_objects(["MM1", f"M{code}M"], names=self.NAMES)
                self.assertEqual([(i["x"], i["y"]) for i in result["items"]], [(0, 0), (1, 0), (0, 1), (1, 1), (2, 1), (2, 0)])

    def test_goals_alone_still_come_after_all_tiles(self):
        # The '8' is under the sea: it is not drawn and puts no ball in the middle, so the goals are the only objects.
        result = build_objects(put(21, 33, {**GOAL_CELLS, (3, 3): "8", (4, 4): "M"}), mode="BrawlBall", names=self.NAMES,
                               metadata={"data": [{"x": 3, "y": 3, "ob": True}]}, themes=[{**THEME, "Island": "true"}])
        self.assertEqual([i["kind"] for i in result["items"] if i["kind"] != "ocean"], ["tile", "goal", "goal"])
        self.assertIn("order_obj_tile", {h["cause"] for h in result["hits"]})

    def test_a_map_with_only_pads_records_no_object_order(self):
        result = build_objects(["M.M", "McM", "MyM"], names=self.NAMES)
        self.assertNotIn("order_obj_tile", {h["cause"] for h in result["hits"]})
        self.assertIn("order_obj_tile", {h["cause"] for h in build_objects(["M.M", "Mc1"], names=self.NAMES)["hits"]})
        goals_only = build_objects(put(21, 33, {**GOAL_CELLS, (4, 4): "c"}), mode="BrawlBall", names=self.NAMES,
                                   alternative="no8:BrawlBall")
        self.assertIn("order_obj_tile", {h["cause"] for h in goals_only["hits"]})

    def test_a_row_order_alternative_keeps_pads_next_to_their_cell(self):
        result = build_objects(["McM"], names=self.NAMES, alternative="order_same_row")
        self.assertEqual([(i["name"], i["x"]) for i in result["items"]], [("wall1_mid_1", 2), ("teleport_1", 1), ("wall1_mid_1", 0)])

    def test_scene_alternatives_are_the_rules_table_targets(self):
        targets = {rule["alternative"]["scene"] for rule in load_rules().values()
                   if rule["alternative"] and "scene" in rule["alternative"]}
        self.assertEqual(scene.SCENE_ALTERNATIVES, targets)


class FramesTest(unittest.TestCase):
    def test_multiframe_items_use_the_chosen_frame(self):
        result = build(rows=["oM"], names={"wall1_mid_1"}, frames={"bouncer_tile_mid_1": 20})
        self.assertEqual(at(result, 0, 0)[0]["frame"], 6)
        self.assertNotIn("frame", at(result, 1, 0)[0])
        found = hit(result, "multiframe", "*")
        self.assertEqual((found["decision"], found["cells"]), ({"name": "bouncer_tile_mid_1", "frame": 6}, [[0, 0]]))

    def test_other_multiframe_names_use_frame_0(self):
        result = build(rows=["w"], names=set(), frames={"speedup_tile": 3})
        self.assertEqual(at(result, 0, 0)[0]["frame"], 0)
        self.assertEqual(hit(result, "multiframe")["decision"], {"name": "speedup_tile", "frame": 0})

    def test_the_safe_uses_frame_0_and_records_both_causes(self):
        result = build_objects(grid_with("8", 3, 4), mode="Heist", frames={"minicity_heist_safe": 342})
        self.assertEqual(only_object(result)["frame"], 0)
        self.assertEqual(hit(result, "heist_safe")["decision"], {"name": "minicity_heist_safe", "offset": [10, 10], "frame": 0})
        self.assertEqual(hit(result, "multiframe")["decision"], {"name": "minicity_heist_safe", "frame": 0})


class EventFromDataTest(unittest.TestCase):
    def test_event_from_data_builds_the_scene_of_an_unregistered_event(self):
        with tempfile.TemporaryDirectory() as folder:
            data = fixtures.game_data(folder, maps={"A": ["M"], "B": ["1"]}, themes=[THEME], texts={"T1": "Event One"},
                                      locations=[{"Name": "a", "LocationTheme": "Test", "GameModeVariation": "Knockout", "Map": "A"},
                                                 {"Name": "b", "TID": "T1", "LocationTheme": "Test", "GameModeVariation": "Bounty", "Map": "B"}])
        self.assertEqual(scene.event_from_data(data, EVENT_ID + 1), {"id": EVENT_ID + 1, "modeId": 1, "mapName": "Event One"})
        self.assertIsNone(scene.event_from_data(data, EVENT_ID)["mapName"])
        result = scene.build_scene(scene.event_from_data(data, EVENT_ID + 1), data, fixtures.library_index(OBJECT_NAMES))
        self.assertEqual((result["blocked"], result["name"], result["mode"]), ([], "Event One", "Bounty"))
        with self.assertRaises(KeyError):
            scene.event_from_data(data, EVENT_ID + 2)


class PlaceablesTest(unittest.TestCase):
    MAPS = {
        "terrain": ["MYWNEaboS", "FNWWNaEbq", "wzxvBTXCI"], "gem": put(21, 33, {(10, 16): "8", (2, 2): "1", (4, 4): "c"}),
        "gem_none": put(17, 33, {}), "bounty": put(21, 33, {(3, 3): "8", (5, 5): "d", (7, 7): "e", (9, 9): "f", (1, 1): "y"}),
        "ball": put(21, 33, {**GOAL_CELLS, (10, 16): "8", (3, 3): "2"}), "ball_5v5": put(60, 60, GOAL_CELLS_5V5),
        "basket": put(21, 33, {}), "basket_other": put(17, 33, {}), "hotzone": put(21, 33, {(3, 3): "8"}),
        "heist": put(21, 33, {(3, 3): "8", **{(2 * k, 20): c for k, c in enumerate("KUHPLOGZ")}}),
        "paint": put(21, 33, {(3, 3): "8"}), "volley": put(21, 33, {}), "payload": PayloadTest.ROWS, "sd": ["123"],
        "ring": ["bbb", "b.b", "bbb"], "gem_5v5": put(60, 60, {(20, 28): "8", (38, 30): "8"}), "gem_5v5_none": put(60, 60, {}),
        "no_mode": put(27, 39, {}), "x_TileThemeData": ["00"],
    }
    MODES = {"terrain": "Knockout", "ring": "Knockout", "gem": "GemGrab", "gem_none": "GemGrab", "bounty": "Bounty", "ball": "BrawlBall",
             "ball_5v5": "BrawlBall5v5", "basket": "BasketBrawl", "basket_other": "BasketBrawl", "hotzone": "KingOfHill",
             "heist": "Heist", "paint": "PaintBall", "volley": "VolleyBrawl", "payload": "Payload", "sd": "Showdown",
             "gem_5v5": "GemGrab5v5", "gem_5v5_none": "GemGrab5v5"}
    THEMES = [THEME, theme_row("Prefixed", "p_", hole="p_hole", ball="p_ball", goal1="p_goal_red", goal2="p_goal_blue", safe="p_safe"),
              theme_row("Elsewhere", "q_", hole="q_hole", ball="gone_ball", goal1="q_goal", goal2="", safe="")]
    NAMES = (OBJECT_NAMES | {"p_hole", "p_ball", "p_goal_red", "p_goal_blue", "p_safe", "q_hole", "q_goal", "q_own"}
             | {f"{base}_mid_1" for base in fixtures.MODELS.values()} | every("", "water_tile") | every("p_", "fence_tile")
             | every("", "fence_tile") | {"p_water_tile_mid_2", "p_water_tile_mid_3", "p_wall1_mid_1", "p_wall1_mid_2"}
             | {"p_rope_fence_pole", "p_rope_fence_horizontal"}
             | {f"rope_fence_{piece}" for piece in ("pole", "horizontal", "vertical")}
             | {"speedup_tile", "slowdown_tile", "poison_tile", "damage_tile", "default_track_straight", "default_track_corner"})

    @classmethod
    def setUpClass(cls):
        locations = [{"Name": f"{theme}-{key}", "LocationTheme": theme, "GameModeVariation": mode, "Map": key}
                     for theme in ("Test", "Prefixed") for key, mode in cls.MODES.items()]
        with tempfile.TemporaryDirectory() as folder:
            cls.data = fixtures.game_data(folder, maps=cls.MAPS, themes=cls.THEMES, locations=locations)
        cls.index = fixtures.library_index(cls.NAMES, empty={"ice_tile_mid_1"})
        cls.placeables = scene.placeables(cls.data, cls.index)

    def scenes(self):
        for event_id in self.data.locations:
            yield scene.build_scene(scene.event_from_data(self.data, event_id), self.data, self.index)

    def test_placeables_cover_every_name_the_rules_can_place(self):
        cells = {(e["name"], tuple(e["m"])): e["sizes"] for e in self.placeables["cell"]}
        absolute = {(e["name"], tuple(e["m"])): e["sizes"] for e in self.placeables["absolute"]}
        kinds = set()
        for result in self.scenes():
            for item in result["items"]:
                a, b, c, d, tx, ty = item["m"]
                kinds.add(item["kind"])
                key = item["name"], (a, b, c, d, tx - 20 * item["x"], ty - 20 * item["y"])
                if key in cells:
                    self.assertTrue(cells[key] is None or [result["w"], result["h"]] in cells[key],
                                    f"{item} in {result['map']}: {cells[key]}")
                else:
                    self.assertIn([result["w"], result["h"]], absolute.get((item["name"], tuple(item["m"])), []),
                                  f"{item} in {result['map']}")
        self.assertEqual(kinds, {"tile", "conn", "rope", "track", "custom", "object", "goal"})

    def test_absolute_entries_carry_the_sizes_of_their_modes(self):
        # q_goal belongs to a theme no goal event uses.
        found = {(e["name"], *e["m"][4:]): e["sizes"] for e in self.placeables["absolute"]}
        self.assertEqual(found, {
            ("football_goal_red", 120, 40): [[21, 33]], ("football_goal_blue", 120, 600): [[21, 33]],
            ("p_goal_red", 120, 40): [[21, 33]], ("p_goal_blue", 120, 600): [[21, 33]],
            ("football_goal_blue", 260, 420): [[60, 60]], ("football_goal_red", 920, 420): [[60, 60]],
            ("p_goal_blue", 260, 420): [[60, 60]], ("p_goal_red", 920, 420): [[60, 60]],
            ("icon_hud_brawl_ball", 590, 590): [[60, 60]],
            ("basketball_line_blue", 0, 330): [[21, 33]], ("basketball_hoop_blue", 20, 330): [[21, 33]],
            ("icon_hud_basketball", 200, 330): [[21, 33]], ("basketball_hoop_red", 400, 330): [[21, 33]],
            ("basketball_line_red", 420, 330): [[21, 33]]})

    def test_cell_entries_name_only_what_the_rules_can_place(self):
        entries = {(e["name"], tuple(e["m"][4:])): e["footprint"] for e in self.placeables["cell"]}
        names = {name for name, _ in entries}
        for name in ("teleport_1", "springboard_up", "healing_tile"):
            self.assertEqual(entries[name, (20, 20)], [2, 2])
        self.assertEqual(entries["hub_spawn_hole", (10, 10)], [1, 1])
        self.assertEqual(entries["hub_spawn_hole", (20, 20)], [2, 2])  # the 5v5 gem mine is measured on its 2x2
        self.assertEqual(entries["icon_hotzone", (10, -2)], [1, 1])
        self.assertEqual(entries["q_hole", (10, 10)], [1, 1])  # a theme no event uses
        self.assertIn("p_water_tile_mid_2", names)             # the lowest variant of the set
        self.assertFalse(names & {"p_water_tile_mid_3", "p_wall1_mid_2", "gone_ball", "ice_tile_mid_1", "q_own"})
        self.assertLessEqual(names, self.index["names"])
        for name in ("payload_track_end_cap_red", "payload_track_end_cap_blue_mortuary"):
            self.assertEqual(len([e for e in self.placeables["cell"] if e["name"] == name]), 4)
        self.assertEqual(entries["payload_track_cart_blue", (0, 0)], [1, 1])
        self.assertNotIn("default_track_end_cap", names)

    def test_cell_entries_carry_the_sizes_of_the_modes_that_place_them(self):
        sizes = {(e["name"], tuple(e["m"][4:])): e["sizes"] for e in self.placeables["cell"]}
        self.assertEqual(sizes["icon_hotzone", (10, -2)], [[21, 33]])
        self.assertEqual(sizes["minicity_heist_safe", (10, 10)], [[21, 33]])
        self.assertEqual(sizes["icon_hud_bounty", (0, 0)], [[21, 33]])
        self.assertEqual(sizes["hub_spawn_hole", (10, 10)], [[17, 33], [21, 33]])
        self.assertEqual(sizes["q_hole", (10, 10)], [[17, 33], [21, 33]])  # every theme row, at the mode's sizes
        self.assertEqual((sizes["hub_spawn_hole", (20, 20)], sizes["q_hole", (20, 20)]), ([[60, 60]], [[60, 60]]))
        self.assertEqual(sizes["icon_hud_brawl_ball", (0, 0)], [[21, 33], [60, 60]])  # ball of three modes and PaintBall
        self.assertEqual(sizes["icon_hud_volleyball", (0, 0)], [[21, 33]])
        self.assertEqual(sizes["payload_track_cart_red", (0, 0)], [[7, 8]])
        for name in ("wall1_mid_1", "rope_fence_pole", "teleport_1", "springboard_up", "healing_tile", "speedup_tile",
                     "icon_hud_spawn_team", "icon_hud_spawn_neutral", "default_track_straight", "payload_track_straight_blue",
                     "payload_track_end_cap_red"):
            found = [value for (entry, _), value in sizes.items() if entry == name]
            self.assertTrue(found and set(found) == {None}, f"{name}: {found}")

    def test_a_mode_without_events_places_nothing_at_any_size(self):
        with tempfile.TemporaryDirectory() as folder:
            data = fixtures.game_data(folder, maps={"M": put(21, 33, {})}, themes=[THEME],
                                      locations=[{"Name": "a", "LocationTheme": "Test", "GameModeVariation": "Bounty", "Map": "M"}])
        found = {e["name"]: e["sizes"] for e in scene.placeables(data, fixtures.library_index(OBJECT_NAMES))["cell"]}
        self.assertEqual((found["icon_hotzone"], found["minicity_heist_safe"], found["icon_hud_volleyball"]), ([], [], []))
        self.assertEqual(found["icon_hud_bounty"], [[21, 33]])
        self.assertIsNone(found["teleport_1"])
        self.assertEqual(found["payload_track_cart_blue"], [])

    def test_sizes_are_every_grid_size_but_the_zone_grids(self):
        self.assertEqual(self.placeables["sizes"], [[3, 1], [3, 3], [7, 8], [9, 3], [17, 33], [21, 33], [27, 39], [60, 60]])

    def test_nearest_water_suffixes_are_blob_suffixes(self):
        self.assertEqual(scene.SUFFIXES, frozenset(SUFFIXES))
        for suffix in SUFFIXES:
            self.assertLessEqual(set(scene.nearest_suffixes(suffix)), scene.SUFFIXES)


class CommandTest(unittest.TestCase):
    def test_scene_and_placeables_commands_write_json(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            make_data(folder / "data", grid_with("8", 3, 4), mode="Bounty", themes=[THEME])
            (folder / "library.json").write_text(json.dumps({
                "exports": {"icon_hud_bounty": 1}, "shapes": {"1": [{"tex": 0, "v": [[0, 0, 0, 0]] * 3}]}, "movies": {},
                "banks": [], "fe": [], "textFields": []}))
            common = ["--data", str(folder / "data"), "--library", str(folder / "library.json")]
            scene.main(["scene", *common, "--id", str(EVENT_ID), "--out", str(folder / "scene.json")])
            scene.main(["placeables", *common, "--out", str(folder / "placeables.json")])
            result = json.loads((folder / "scene.json").read_text())
            self.assertEqual((result["id"], result["names"], result["blocked"]), (EVENT_ID, ["icon_hud_bounty"], []))
            self.assertEqual(json.loads((folder / "placeables.json").read_text()),
                             {"cell": [{"name": "icon_hud_bounty", "m": [1, 0, 0, 1, 0, 0], "footprint": [1, 1], "sizes": [[7, 7]]}],
                              "absolute": [], "sizes": [[7, 7]]})

    def test_scene_cli_passes_the_alternative(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            make_data(folder / "data", ["W..", "W..", "W.."])
            names = ("water_tile_right_1", "water_tile_leftright_1", "water_tile_mid_1")
            (folder / "library.json").write_text(json.dumps({
                "exports": dict.fromkeys(names, 1), "shapes": {"1": [{"tex": 0, "v": [[0, 0, 0, 0]] * 3}]}, "movies": {},
                "banks": [], "fe": [], "textFields": []}))

            def drawn(*extra):
                scene.main(["scene", "--data", str(folder / "data"), "--library", str(folder / "library.json"),
                            "--id", str(EVENT_ID), "--out", str(folder / "scene.json"), *extra])
                return json.loads((folder / "scene.json").read_text())

            own, other = drawn(), drawn("--alternative", "water_edge_lr")
            self.assertEqual((own["names"], other["names"]), (["water_tile_right_1"], ["water_tile_leftright_1"]))
            self.assertEqual(own["hits"], other["hits"])
            with self.assertRaises(SystemExit), redirect_stderr(io.StringIO()) as message:
                drawn("--alternative", "blend8")
            self.assertIn("water_edge_lr", message.getvalue())
            with self.assertRaises(SystemExit) as stopped:  # an id the data does not have: one line, no traceback
                scene.main(["scene", "--data", str(folder / "data"), "--library", str(folder / "library.json"),
                            "--id", "15999999", "--out", str(folder / "other.json")])
            self.assertEqual(stopped.exception.code, "Missing from the game data: 15999999")
            self.assertFalse((folder / "other.json").exists())


def pictures():
    """A library whose names "a" and "b" draw the same: equal shapes and clips under different names and ids.

    a = clip 10 and b = clip 20: frame 0 shows the shape through a matrix and a colour and the nested clip, frame 1 the
    shape alone. Their nested clips (11, 21) have two frames.
    """
    def shape():
        return [{"tex": 0, "v": [[0, 0, 0.25, 0.5], [20, 0, 0.5, 0.5], [0, 20, 0.25, 0.75]]},
                {"tex": 0, "v": [[1, 1, 0, 0], [2, 1, 0, 0], [1, 2, 0, 0]]}]

    def clips(start, own, nested, shape_id):
        return {str(own): {"children": [shape_id, nested], "blend": [0, 3], "counts": [2, 1], "feo": start, "bank": 0},
                str(nested): {"children": [shape_id], "blend": [0], "counts": [1, 1], "feo": start + 9, "bank": 0}}

    elements = [0, 0, 0, 1, 0xFFFF, 0xFFFF, 0, 0xFFFF, 0xFFFF, 0, 1, 0xFFFF, 0, 0xFFFF, 0xFFFF]
    return {"exports": {"a": 10, "b": 20}, "shapes": {"1": shape(), "2": shape()},
            "movies": clips(0, 10, 11, 1) | clips(15, 20, 21, 2), "fe": elements * 2, "textFields": [],
            "banks": [{"matrices": [[2, 0, 0, 2, 5, 5], [1, 0, 0, 1, 3, 0], [1, 0, 0, 1, 0, 0], [2, 0, 0, 2, 5, 5]],
                       "colors": [[255, 128, 255, 255, 0, 0, 0], [255, 255, 255, 255, 0, 0, 0],
                                  [255, 128, 255, 255, 0, 0, 0]]}]}


class SameArtTest(unittest.TestCase):
    def same(self, edit=None, names=("a", "b")):
        library = pictures()
        if edit is not None:
            edit(library)
        return scene.library_index(library)["same_art"](names)

    def test_names_and_ids_are_not_part_of_the_drawing(self):
        self.assertTrue(self.same())
        self.assertTrue(self.same(lambda L: L["exports"].update(c=11, d=21), ("c", "d")))
        self.assertTrue(self.same(lambda L: L["exports"].update(c=1, d=2), ("c", "d")))
        self.assertTrue(self.same(lambda L: L["exports"].update(c=10), ("a", "b", "c")))

    def test_every_name_must_draw_the_same(self):
        for names in (("a", "b", "c"), ("c", "a", "b"), ("a", "c", "b")):
            self.assertFalse(self.same(lambda L: L["exports"].update(c=11), names))

    def test_any_other_difference_is_another_drawing(self):
        # fe: b's triples start at 15 (frame 0: shape, nested; frame 1: shape), its nested clip's at 24.
        def element(at, value):
            return lambda L: L["fe"].__setitem__(at, value)

        def grow(clip, start):
            """One more frame like the last one."""
            def edit(L):
                movie, first = L["movies"][clip], len(L["fe"])
                L["fe"] += L["fe"][start:start + 3 * sum(movie["counts"])] + L["fe"][start:start + 3]
                movie.update(feo=first, counts=[*movie["counts"], 1])
            return edit

        cases = {
            "a vertex": lambda L: L["shapes"]["2"][0]["v"][1].__setitem__(0, 19),
            "a texture coordinate": lambda L: L["shapes"]["2"][0]["v"][1].__setitem__(3, 0.75),
            "the texture": lambda L: L["shapes"]["2"][1].update(tex=1),
            "the command order": lambda L: L["shapes"]["2"].reverse(),
            "a command less": lambda L: L["shapes"]["2"].pop(),
            "a vertex more": lambda L: L["shapes"]["2"][0]["v"].append([20, 20, 0.5, 0.75]),
            "the matrix": element(16, 1),
            "no matrix": element(16, 0xFFFF),
            "the colour": element(17, 1),
            "no colour": element(17, 0xFFFF),
            "the child": element(15, 1),
            "the blend mode": lambda L: L["movies"]["20"].update(blend=[0, 8]),
            "the blend mode of another child": lambda L: L["movies"]["20"].update(blend=[3, 3]),
            "the frames' order": lambda L: L["movies"]["20"].update(counts=[1, 2]),
            "the frame count": grow("20", 15),
            "a nested matrix": element(25, 0),
            "the nested frame count": grow("21", 24),
            "a nested clip instead of a shape": lambda L: L["movies"]["20"].update(children=[21, 21]),
        }
        for what, edit in cases.items():
            with self.subTest(what):
                self.assertFalse(self.same(edit))

    def test_only_the_drawn_values_count(self):
        cases = {
            "another index of an equal matrix": lambda L: L["fe"].__setitem__(16, 3),
            "another index of an equal colour": lambda L: L["fe"].__setitem__(17, 2),
            "another bank of equal values": lambda L: (L["banks"].append(L["banks"][0]), L["movies"]["20"].update(bank=1)),
            "no matrix and the identity": lambda L: L["fe"].__setitem__(19, 2),
            "no colour and the identity": lambda L: L["fe"].__setitem__(20, 1),
            "a blend list that ends early": lambda L: (L["movies"]["10"].update(blend=[0, 0]),
                                                       L["movies"]["20"].update(blend=[0])),
        }
        for what, edit in cases.items():
            with self.subTest(what):
                self.assertTrue(self.same(edit))

    def test_what_cannot_be_compared_is_the_same_only_as_itself(self):
        def texts(a, b):
            def edit(L):
                L["movies"]["11"]["children"], L["movies"]["21"]["children"], L["textFields"] = [a], [b], [a, b]
            return edit

        self.assertFalse(self.same(texts(90, 91)))
        self.assertTrue(self.same(texts(90, 90)))
        self.assertFalse(self.same(names=("a", "missing")))
        self.assertFalse(self.same(names=("missing", "lost")))
        self.assertTrue(self.same(names=("a",)))

    def test_drawings_are_worked_out_once_and_only_when_asked_for(self):
        library = pictures()
        library["movies"]["30"] = {"children": [1], "blend": [0], "counts": [1], "feo": 0, "bank": 99}
        library["exports"]["broken"] = 30
        same_art = scene.library_index(library)["same_art"]
        self.assertTrue(same_art(["a", "b"]))
        library["shapes"]["2"].clear()
        library["movies"]["20"]["counts"] = [1]
        self.assertTrue(same_art(["a", "b"]))
        with self.assertRaises(IndexError):
            same_art(["a", "broken"])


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
        index = fixtures.library_index({"a", "b", "d"}, frames={"a": 3}, empty={"c"}, tinted={"p_"}, same=[{"a", "d"}])
        self.assertEqual(index.keys(), scene.library_index(pictures()).keys())
        same_art = index.pop("same_art")
        self.assertEqual(index, {"names": {"a", "b", "c", "d"}, "frames": {"a": 3, "b": 1, "c": 1, "d": 1},
                                 "empty": {"c"}, "tinted": {"p_"}})
        self.assertEqual([same_art(names) for names in (["a", "d"], ["a", "b"], ["a", "d", "b"], ["x", "y"], ["a"])],
                         [True, False, False, False, True])

    def test_frames_are_pinned(self):
        self.assertEqual(scene.FRAMES, {"bouncer_tile_mid_1": 6, "iceisland_fragile_mid_1": 5, "snowtel_fragile_mid_1": 3})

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

    def test_every_emitted_object_cause_is_in_the_rules_table(self):
        classic = [theme(goal1="goal_red", goal2="goal_blue")]
        samples = [
            dict(rows=["1c8yKdQ~"], mode="Heist", frames={"minicity_heist_safe": 342}),
            dict(rows=["..."], mode="GemGrab"), dict(rows=["..."], mode="Bounty"), dict(rows=["8"], mode="GemGrab5v5"),
            dict(rows=["6"], mode="BrawlBall", themes=classic, names=OBJECT_NAMES | {"goal_red", "goal_blue"}),
            dict(rows=["."], mode="BrawlBall5v5"), dict(rows=["6"], mode="VolleyBrawl"), dict(rows=["8"], mode="KingOfHill"),
            dict(rows=["8"], mode="KingOfHill2v2"), dict(rows=["678"], mode="SearchAndDestroy"),
            dict(rows=["8."], mode="PaintBall", metadata={"data": [{"x": 1, "y": 0, "c": 1, "t": 1, "zz": 1}]}),
            dict(rows=["8"], mode="CTF"), dict(rows=["8bb"], mode="Payload"), dict(rows=["346"], mode="TrioShowdown"),
            dict(rows=["14"], mode="Takedown"), dict(rows=["12"], mode="BossFight"),
            dict(rows=["86"], mode="SuperHockey"), dict(rows=["8"], mode="Cooking"), dict(rows=["8b"], mode="MechaVan"),
            dict(rows=["12"], mode="HunterSurvivor"), dict(rows=["8"], mode="GemGrab2v2"),
        ]
        emitted = set()
        for kw in samples:
            emitted |= {h["cause"] for h in build_objects(**kw)["hits"]}
        self.assertEqual(emitted - scene.TERRAIN_CAUSES, scene.OBJECT_CAUSES)
        self.assertEqual(scene.OBJECT_CAUSES & scene.TERRAIN_CAUSES, set())
        # The rest of the table: the renderer's causes, and the 5v5 goals (confirmed, no cell to review).
        self.assertEqual(set(load_rules()) - scene.TERRAIN_CAUSES - scene.OBJECT_CAUSES,
                         {"goal_5v5", "blend8", "clip_right", "clip_bottom", "ct_clamp"})


if __name__ == "__main__":
    unittest.main()
