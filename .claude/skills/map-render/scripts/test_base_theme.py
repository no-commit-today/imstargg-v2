import unittest
from base_theme import compare, permanent_themes, resolve

V = [f"{n}.1" for n in range(60, 71)]          # 11개 버전
PERM = {"Default", "DefaultShowdown", "Mine", "IslandShowdown", "BBArena", "Rooftop", "AirHockey", "Hub"}

class BaseThemeTest(unittest.TestCase):
    def test_permanent_needs_an_unbroken_run_up_to_the_latest_version(self):
        events = {
            "1": [["60.1", "Default"]],                                   # 11개 버전 연속
            "2": [["60.1", "Mine"], ["65.1", "PuzzleWorld"]],             # Mine 은 끊기고 PuzzleWorld 는 6개 버전뿐
            "3": [["63.1", "Hub"]],                                       # 8개 버전 연속
            "4": [["64.1", "Scrapyard"]],                                 # 7개 버전뿐
            "5": [["60.1", "Arcade"], ["69.1", ""], ["70.1", "Arcade"]],  # 빈 칸으로 끊김
        }
        self.assertEqual(permanent_themes(events, V), {"Default", "Hub"})

    def test_blank_theme_and_absent_versions_never_count(self):
        events = {"1": [["66.1", ""]], "2": [["60.1", "Default"]]}
        self.assertEqual(permanent_themes(events, V), {"Default"})

    def test_steps_apply_in_order(self):
        self.assertEqual(resolve([["60.1", "Mine"]], "GemGrab", PERM | {"Mine"}), ("Mine", 1))
        # 2번이 3번보다 먼저다: 발리·5대5 는 옛 이력을 쓰지 않는다
        self.assertEqual(resolve([["60.1", "Default"], ["66.1", "BBArenaVolley"]], "VolleyBrawl", PERM), ("BBArenaVolley", 2))
        self.assertEqual(resolve([["60.1", "Default"], ["68.1", "IceIslandShowdownBB"]], "BrawlBall5v5", PERM), ("IslandShowdown", 2))
        self.assertEqual(resolve([["69.1", "HubIslandShowdown"]], "Arena", PERM), ("IslandShowdown", 2))
        self.assertEqual(resolve([["70.1", "DefaultLargeShowdown"]], "LargeShowdownDuo", PERM), ("DefaultLargeShowdown", 2))
        # 3번: 가장 최근의 계속 남아 있는 테마
        self.assertEqual(resolve([["60.1", "Default"], ["64.1", "Hub"], ["70.1", "PuzzleWorld"]], "GemGrab", PERM), ("Hub", 3))
        # 4번: 모드의 기본
        for mode, theme in [("Knockout", "Default"), ("TrioShowdown", "DefaultShowdown"), ("LoadedShowdown", "DefaultShowdown"),
                            ("BrawlBall", "BBArena"), ("BasketBrawl", "Rooftop"), ("AirHockey", "AirHockey")]:
            self.assertEqual(resolve([["69.1", "GhostMetro"], ["70.1", "KatanaKingdomRebuilt"]], mode, PERM), (theme, 4))

    def test_current_permanent_theme_wins_even_for_a_dedicated_mode(self):
        self.assertEqual(resolve([["60.1", "DefaultShowdown"]], "Deathmatch5v5", PERM), ("DefaultShowdown", 1))

    def test_a_gap_in_history_breaks_a_permanent_run(self):
        events = {"1": [["60.1", "Default"], ["66.1", ""], ["67.1", "Default"]]}
        self.assertEqual(permanent_themes(events, V), set())

    def test_an_event_that_disappears_does_not_keep_its_theme_alive(self):
        events = {"1": [["60.1", "Default"], ["70.1", ""]], "2": [["60.1", "Hub"]]}
        self.assertEqual(permanent_themes(events, V), {"Hub"})

    def test_resolve_ignores_a_trailing_empty_run(self):
        runs = [["60.1", "Hub"], ["70.1", ""]]
        self.assertEqual(resolve(runs, "GemGrab", PERM), ("Hub", 3))
        self.assertEqual(resolve(runs, "Arena", PERM), ("IslandShowdown", 2))
        self.assertEqual(resolve([["70.1", ""]], "Knockout", PERM), ("Default", 4))

    def test_versions_compare_by_position_not_by_text(self):
        versions = ["99.1", "100.1"]
        self.assertEqual(permanent_themes({"1": [["99.1", "Default"]]}, versions, 2), {"Default"})

    def test_compare_reports_changed_and_added_events(self):
        previous = {"events": {"1": {"theme": "Default"}, "2": {"theme": "Hub"}, "3": {"theme": "Mine"}}}
        current = {"events": {"1": {"theme": "Default"}, "2": {"theme": "Mine"}, "4": {"theme": "Hub"}}}
        self.assertEqual(compare(previous, current), {
            "changed": [{"id": "2", "from": "Hub", "to": "Mine"}],
            "added": [{"id": "4", "theme": "Hub"}]})


if __name__ == "__main__":
    unittest.main()
