"""python3 -B -m unittest 로 이 폴더에서 돌린다."""
import re
import unittest

from _config import APPS, DIRECT_PATH_MAP, repo_root
from detect_changed_apps import map_to_apps

SHARED_FEATURES = "imstargg-frontend/src/features/"


class MapToAppsTest(unittest.TestCase):
    def apps(self, *paths):
        return map_to_apps(list(paths))["apps"]

    def test_shared_web_code_changes_both(self):
        for path in (
            "src/lib/time.ts",
            "src/domains/battle/summary.ts",
            "src/features/search/runSearch.ts",
            "public/assets/icon_trophy.webp",
        ):
            with self.subTest(path):
                self.assertEqual(["frontend", "mobile"], self.apps(f"imstargg-frontend/{path}"))

    def test_shared_web_test_changes_only_frontend(self):
        self.assertEqual(["frontend"], self.apps("imstargg-frontend/src/lib/time.test.ts"))

    def test_other_web_code_changes_only_frontend(self):
        self.assertEqual(["frontend"], self.apps("imstargg-frontend/app/page.tsx"))

    def test_mobile_changes_only_mobile(self):
        self.assertEqual(["mobile"], self.apps("imstargg-mobile/src/app/index.tsx"))

    def test_specific_prefix_comes_first(self):
        prefixes = [prefix for prefix, _ in DIRECT_PATH_MAP]
        for i, prefix in enumerate(prefixes):
            for earlier in prefixes[:i]:
                self.assertFalse(prefix.startswith(earlier), f"{prefix} 가 앞의 {earlier} 에 가려진다")

    def test_mapped_apps_are_managed(self):
        for _, apps in DIRECT_PATH_MAP:
            self.assertLessEqual(set(apps), set(APPS))

    def test_shared_feature_files_exist(self):
        files = [prefix for prefix, _ in DIRECT_PATH_MAP if prefix.startswith(SHARED_FEATURES)]
        self.assertTrue(files)
        for path in files:
            self.assertTrue((repo_root() / path).is_file(), path)

    def test_shared_feature_files_match_frontend(self):
        source = (repo_root() / "imstargg-frontend/eslint/boundaries.mjs").read_text(encoding="utf-8")
        block = re.search(r"export const SHARED_FEATURE_FILES = \[(.*?)\];", source, re.DOTALL)
        self.assertIsNotNone(block, "eslint/boundaries.mjs 에 SHARED_FEATURE_FILES 가 없다")
        frontend = [f"imstargg-frontend/{path}" for path in re.findall(r'"([^"]+)"', block.group(1))]
        release = [prefix for prefix, _ in DIRECT_PATH_MAP if prefix.startswith(SHARED_FEATURES)]
        self.assertEqual(sorted(frontend), sorted(release))


if __name__ == "__main__":
    unittest.main()
