"""Tests against the downloaded 70.648 game files. A missing data folder fails (never skips) with the command
that downloads it."""
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import cards
import environment
import make
import sc
import scene

VERSION, COMMIT = "70.648", "437af4bf141583719a77f4fc83d8763154191484"
DATA = environment.data_dir(VERSION, COMMIT)
REFERENCES = Path(__file__).resolve().parent.parent / "references"
MAKE = (f"python3 -B .claude/skills/buffy-state-image/scripts/make.py --version {VERSION} --commit {COMMIT} "
        f"--out <새 폴더>")
# Gus (16000061): item id -> (item type, picture, sha256 of the buffy state image, the current icon judged on 2026-11-30
# as it is kept in cache_dir()/current/ under its sha256). The image hashes are those of the 2026-11-30 run (masks clip by
# coverage, texture bytes read as stored); sharp's WebP encoder is part of them.
GUS = {
    23000513: ("gadget", "icon_item_gus_1", "e6cd65c7c248baa35b79af6527042bc55a734408752e6d7d26ac529e5a499aca",
               "787624f3360d3893b30ec0eadee37ef015f6c921148f20b5ca3d58866d1f62ec.webp"),
    23000514: ("gadget", "icon_item_gus_2", "b90bc61fba71a59d52b01d61605b58aed150248f699fb54a729f769969ce4048",
               "90cf57d315bfc043801d9f4113e440ce3685d909e8daa5a72d047a25af11fc77.webp"),
    23000511: ("starPower", "icon_sp_gus_1", "5e1ae6c8c14841c316cdb80dd9a619a5a4f757191651bbbf204eaad9068d6a2e",
               "af0ce38df636ac7a5897b3043cf480abf116d197ba4a392d59fee767bd082406.webp"),
    23000512: ("starPower", "icon_sp_gus_2", "6d1ff15e12f1cc95147639347c29c21d77334b30d69a457ecaa967361191e4fc",
               "71a499db3b2962da9894da3a5c0c759f3219f6a0951f7f986513ed47a92a54bd.webp"),
    23000919: ("hyperCharge", "icon_overcharge_gus_1", "748b201df5d749da74d214a5ae48bedbc1ade8098af0604d97957ad31a3df569",
               "289e4d1975601744d85fb47c715bcbdb207eb0fbcaf61f840e4d13b586b84ac2.png"),
}
# Brock's star power 23000079 icon before its replacement on 2026-11-30 (the old "Incendiary" picture).
BROCK_BEFORE = environment.assets_root() / "2026-11-30-item-icon-frame/current-icons/starpower-23000079-before-2026-11-30.webp"
BROCK_BEFORE_SHA256 = "1b23f2832165ce31898a2c7b89e1ab316630462cc71bf23fb005131d00e660b2"


class LiveDataTest(unittest.TestCase):
    _libraries = None
    _rendered = None
    _work = None

    @classmethod
    def tearDownClass(cls):
        if cls._work is not None:
            cls._work.cleanup()

    def setUp(self):
        if not DATA.exists():
            self.fail(f"python3 -B get_data.py --version {VERSION} --commit {COMMIT} 로 {DATA} 를 받는다")

    def libraries(self) -> tuple[sc.Library, sc.Library]:
        """(ui.sc, buddy.sc), decoded once for the whole test class."""
        if LiveDataTest._libraries is None:
            LiveDataTest._libraries = tuple(sc.read_sc((DATA / "sc" / name).read_bytes())
                                            for name in ("ui.sc", "buddy.sc"))
        return LiveDataTest._libraries

    def rendered(self) -> tuple[dict, dict]:
        """(job id -> reply, compare id -> reply) of one render.cjs run, shared by the class: Gus's buffy state images and
        base composes, the base composes against the cached current icons that are there, and Brock 23000079's base
        compose against the icon before its replacement."""
        if LiveDataTest._rendered is None:
            ui, buddy = (scene.Source(library, atlas) for library, atlas in zip(self.libraries(), ("ui", "buddy")))
            cache = environment.cache_dir()
            atlases = {**make.texture_pngs(ui.library, "ui", cache), **make.texture_pngs(buddy.library, "buddy", cache)}
            LiveDataTest._work = tempfile.TemporaryDirectory(prefix="buffy-live-")
            work = Path(LiveDataTest._work.name)
            jobs, compare = [], []
            for item_id, (item_type, picture, _, icon) in GUS.items():
                borders = make.ITEM_TYPES[item_type]
                base = work / f"base-{item_id}.webp"
                jobs.append({"id": f"buffy:{item_id}", "items": scene.flatten(buddy, borders.buffy_border, (ui, picture)),
                             "out": str(work / f"buffy-{item_id}.webp")})
                jobs.append({"id": f"base:{item_id}", "items": scene.flatten(ui, borders.base_border, (ui, picture)),
                             "out": str(base)})
                if (cache / "current" / icon).is_file():
                    compare.append({"id": f"current:{item_id}", "a": str(base), "b": str(cache / "current" / icon)})
            brock = work / "base-23000079.webp"
            jobs.append({"id": "base:23000079", "out": str(brock),
                         "items": scene.flatten(ui, make.ITEM_TYPES["starPower"].base_border, (ui, "icon_sp_brock_1"))})
            compare.append({"id": "before:23000079", "a": str(brock), "b": str(BROCK_BEFORE)})
            reply = make.run_render({"jobs": jobs, "compare": compare}, atlases, work)
            LiveDataTest._rendered = ({entry["id"]: entry for entry in reply["jobs"]},
                                      {entry["id"]: entry for entry in reply["compare"]})
        return LiveDataTest._rendered

    def test_decode_matches_spec_4_3(self):
        expected = json.loads((REFERENCES / "decode-expected.json").read_text())
        for library, sha in zip(self.libraries(),
                                ("5d84a93ecfd3b61710cb1f44a198dd0544a8839e98e03523c91d3140138fc812",
                                 "9f54d2067fe07aa6e724b8e8f3c7821b32b24bf4f730b505be48e2094297a9da")):
            self.assertEqual(library.sha256, sha)
            self.assertEqual(sc.check_expected(library, expected), [])
        ui = self.libraries()[0]
        self.assertEqual((ui.counts["banks"], ui.counts["matrices"], ui.counts["colors"]), (38, 2448338, 97249))

    def test_placeholder_matrices(self):
        ui, buddy = self.libraries()
        expected = {(ui, "item_icon_no_states"): (1, 0, 0, 1, 0, 0),
                    (ui, "star_power_icon_no_states"): (0.6992, 0, 0, 0.6992, 0, -3.0),
                    (ui, "overcharge_icon_no_states"): (1, 0, 0, 1, 0.4, 6.65),
                    (buddy, "buddy_gadget_icon"): (0.9824, 0, 0, 0.9824, -0.5, 0.5),
                    (buddy, "buddy_starpower_icon"): (0.7051, 0, 0, 0.7051, -0.65, -1.7),
                    (buddy, "buddy_hypercharge_icon"): (0.6367, 0, 0, 0.6367, -0.95, -0.95)}
        for (library, export), matrix in expected.items():
            for got, want in zip(scene.placeholder_matrix(library, export), matrix):
                self.assertAlmostEqual(got, want, delta=1e-3)

    def test_pictures_of_gus_and_brock(self):
        cards_ = cards.read_cards(DATA / "csv_logic" / "cards.csv")
        exports = self.libraries()[0].exports
        cases = {("gadget", 23000513): "icon_item_gus_1", ("gadget", 23000514): "icon_item_gus_2",
                 ("starPower", 23000511): "icon_sp_gus_1", ("starPower", 23000512): "icon_sp_gus_2",
                 ("hyperCharge", 23000919): "icon_overcharge_gus_1"}
        for (item_type, item_id), name in cases.items():
            self.assertEqual(
                cards.find_picture(item_type, item_id, [23000513, 23000514], [23000511, 23000512], cards_,
                                   exports).export,
                name)
        for item_id, name in ((23000079, "icon_sp_brock_1"), (23000150, "icon_sp_brock_2")):
            self.assertEqual(
                cards.find_picture("starPower", item_id, [23000245, 23000316], [23000079, 23000150], cards_,
                                   exports).export, name)


    def test_gus_buffy_state_images_are_pinned(self):
        drawn, _ = self.rendered()
        for item_id, (_, _, sha256, _) in GUS.items():
            self.assertEqual(drawn[f"buffy:{item_id}"].get("sha256"), sha256, (item_id, drawn[f"buffy:{item_id}"]))

    def test_gus_base_composes_are_not_held_against_the_icons_judged_on_2026_11_30(self):
        """Each diff is within the threshold, or the person judged the picture the same for that very icon."""
        folder = environment.cache_dir() / "current"
        missing = [icon for *_, icon in GUS.values() if not (folder / icon).is_file()]
        if missing:
            self.fail(f"{MAKE} 로 {folder} 에 지금 아이콘을 받는다 (없는 파일: {missing})")
        _, compared = self.rendered()
        same = {(line["itemId"], line["picture"], line["currentSha256"])
                for line in json.loads((REFERENCES / "same-picture.json").read_text(encoding="utf-8"))}
        for item_id, (_, picture, _, icon) in GUS.items():
            diff = compared[f"current:{item_id}"]["diff"]
            judged_same = (item_id, picture, icon.split(".")[0]) in same
            self.assertTrue(diff <= make.DIFF_THRESHOLD or judged_same, (item_id, diff))

    def test_brock_base_compose_differs_from_the_icon_before_its_replacement(self):
        if not BROCK_BEFORE.is_file():
            self.fail(f"교체 전 브록 23000079 아이콘이 없다: {BROCK_BEFORE}")
        self.assertEqual(hashlib.sha256(BROCK_BEFORE.read_bytes()).hexdigest(), BROCK_BEFORE_SHA256)
        _, compared = self.rendered()
        self.assertGreater(compared["before:23000079"]["diff"], make.DIFF_THRESHOLD)


if __name__ == "__main__":
    unittest.main()
