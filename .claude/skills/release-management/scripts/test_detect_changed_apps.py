"""python3 -B -m unittest 로 이 폴더에서 돌린다."""
import unittest

from _config import APPS, DIRECT_PATH_MAP, repo_root, version_file
from detect_changed_apps import map_to_apps


class MapToAppsTest(unittest.TestCase):
    def apps(self, *paths):
        return map_to_apps(list(paths))["apps"]

    def test_shared_code_changes_both(self):
        for path in (
            "shared/src/lib/time.ts",
            "shared/src/domains/battle/summary.ts",
            "shared/src/features/search/runSearch.ts",
            "web/public/assets/icon_trophy.webp",
        ):
            with self.subTest(path):
                self.assertEqual(["frontend", "mobile"], self.apps(f"imstargg-frontend/{path}"))

    def test_shared_test_changes_only_frontend(self):
        for path in ("src/lib/time.test.ts", "tests/mockApi.mjs"):
            with self.subTest(path):
                self.assertEqual(["frontend"], self.apps(f"imstargg-frontend/shared/{path}"))

    def test_other_web_code_changes_only_frontend(self):
        self.assertEqual(["frontend"], self.apps("imstargg-frontend/web/app/page.tsx"))

    def test_mobile_changes_only_mobile(self):
        self.assertEqual(["mobile"], self.apps("imstargg-frontend/mobile/src/app/index.tsx"))

    def test_specific_prefix_comes_first(self):
        prefixes = [prefix for prefix, _ in DIRECT_PATH_MAP]
        for i, prefix in enumerate(prefixes):
            for earlier in prefixes[:i]:
                self.assertFalse(prefix.startswith(earlier), f"{prefix} 가 앞의 {earlier} 에 가려진다")

    def test_mapped_apps_are_managed(self):
        for _, apps in DIRECT_PATH_MAP:
            self.assertLessEqual(set(apps), set(APPS))

    def test_paths_exist(self):
        for path in [prefix for prefix, _ in DIRECT_PATH_MAP]:
            self.assertTrue((repo_root() / path).is_dir(), path)
        for app in APPS.values():
            self.assertTrue(version_file(app).is_file(), app.version_file_rel)


if __name__ == "__main__":
    unittest.main()
