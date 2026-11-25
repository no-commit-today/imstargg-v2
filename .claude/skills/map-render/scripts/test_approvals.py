import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from approvals import decision_fingerprint, hit_key, load_approvals, map_status


def entry(cause="heist_safe", group="Heist", decision=None, **change):
    decision = {"name": "heist_safe", "offset": [0, 0], "frame": 0} if decision is None else decision
    base = {"cause": cause, "group": group, "fingerprint": decision_fingerprint(cause, group, decision),
            "decision": decision, "approvedOn": "2026-11-25"}
    return base | change


class ApprovalsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def write(self, approvals, **change):
        path = Path(self.tmp.name) / "approvals.json"
        path.write_text(json.dumps({"version": 1, "approvals": approvals} | change, ensure_ascii=False), encoding="utf-8")
        return path

    def test_fingerprint_ignores_key_order_and_follows_the_decision(self):
        a = decision_fingerprint("heist_safe", "Heist", {"name": "heist_safe", "offset": [0, 0], "frame": 0})
        b = decision_fingerprint("heist_safe", "Heist", {"frame": 0, "offset": [0, 0], "name": "heist_safe"})
        self.assertEqual((a, len(a)), (b, 16))
        self.assertNotEqual(a, decision_fingerprint("heist_safe", "Heist", {"name": "minicity_heist_safe", "offset": [0, 0], "frame": 0}))
        self.assertNotEqual(a, decision_fingerprint("heist_safe", "Heist5v5", {"name": "heist_safe", "offset": [0, 0], "frame": 0}))

    def test_fingerprint_is_pinned_to_the_exchange_format(self):
        # sha256(json.dumps({"cause", "group", "decision"}, sort_keys, compact, ensure_ascii=False))[:16]
        self.assertEqual(decision_fingerprint("heist_safe", "Heist", {"name": "heist_safe", "offset": [0, 0], "frame": 0}),
                         "5af9d9ebf3d2f535")
        self.assertEqual(decision_fingerprint("water_edge_lr", "왼쪽", {"outside": "same"}), "cdcac8c6edfbaeae")

    def test_hit_key_joins_cause_group_and_fingerprint(self):
        self.assertEqual(hit_key({"cause": "water_edge_lr", "group": "left", "fingerprint": "0123456789abcdef", "cells": [[0, 5]]}),
                         "water_edge_lr|left|0123456789abcdef")

    def test_status_table(self):
        rules = {"u": {"grade": "unknown", "tier": "element"}, "n": {"grade": "inferred-no-screen", "tier": "element"},
                 "i": {"grade": "inferred", "tier": "element"}, "g": {"grade": "inferred", "tier": "global"},
                 "m": {"grade": "unknown", "tier": "minor"}, "c": {"grade": "confirmed", "tier": "global"}}

        def hit(cause, group="*", decision=None):
            return {"cause": cause, "group": group, "fingerprint": decision_fingerprint(cause, group, decision or {})}
        cases = [
            ([], [], set(), "ready"),
            ([], [hit("i"), hit("m")], set(), "ready"),
            ([], [hit("u")], set(), "review"),
            ([], [hit("n")], {hit_key(hit("n"))}, "ready"),
            ([], [hit("g")], set(), "review"),
            ([], [hit("c")], set(), "ready"),
            ([{"kind": "mode-mismatch"}], [hit("i")], set(), "blocked"),
            ([], [hit("u", "left")], {hit_key(hit("u", "right"))}, "review"),                        # 처음 보는 묶음
            ([], [hit("u", decision={"v": 2})], {hit_key(hit("u", decision={"v": 1}))}, "review"),  # 지문이 바뀜
        ]
        for blocked, hits, approved, status in cases:
            with self.subTest(status=status, hits=hits):
                self.assertEqual(map_status(blocked, hits, rules, approved)[0], status)

    def test_status_lists_each_unapproved_blocking_key_once(self):
        rules = {"u": {"grade": "unknown", "tier": "element"}, "g": {"grade": "inferred", "tier": "global"},
                 "i": {"grade": "inferred", "tier": "element"}, "c": {"grade": "confirmed", "tier": "global"}}
        u_left = {"cause": "u", "group": "left", "fingerprint": "aaaaaaaaaaaaaaaa"}
        u_right = {"cause": "u", "group": "right", "fingerprint": "bbbbbbbbbbbbbbbb"}
        g = {"cause": "g", "group": "*", "fingerprint": "cccccccccccccccc"}
        i = {"cause": "i", "group": "*", "fingerprint": "dddddddddddddddd"}
        c = {"cause": "c", "group": "*", "fingerprint": "eeeeeeeeeeeeeeee"}
        hits = [u_right, u_left, u_left, g, i, c]
        self.assertEqual(map_status([], hits, rules, {hit_key(u_right)}), ("review", ["g|*|cccccccccccccccc", "u|left|aaaaaaaaaaaaaaaa"]))
        self.assertEqual(map_status([{"kind": "map-key-changed"}], hits, rules, set())[0], "blocked")
        self.assertEqual(map_status([], hits, rules, {hit_key(h) for h in hits}), ("ready", []))

    def test_a_hit_whose_cause_is_not_in_the_table_is_an_error(self):
        with self.assertRaises(ValueError) as caught:
            map_status([], [{"cause": "nope", "group": "*", "fingerprint": "0" * 16}], {}, set())
        self.assertIn("nope", str(caught.exception))

    def test_approvals_file_gives_keys_and_its_hash(self):
        first, second = entry(), entry("water_edge_lr", "left", {"outside": "same"})
        path = self.write([first, second])
        keys, digest = load_approvals(path)
        self.assertEqual(keys, {hit_key(first), hit_key(second)})
        self.assertEqual(digest, hashlib.sha256(path.read_bytes()).hexdigest())

    def test_a_hand_edited_fingerprint_is_refused(self):
        edited = entry() | {"decision": {"name": "minicity_heist_safe", "offset": [0, 0], "frame": 0}}
        with self.assertRaises(ValueError) as caught:
            load_approvals(self.write([edited]))
        self.assertIn("heist_safe|Heist", str(caught.exception))
        self.assertIn("fingerprint", str(caught.exception))

    def test_malformed_approvals_are_refused(self):
        cases = [
            ([entry(approvedOn="2026-13-01")], {}),
            ([entry(approvedOn="25.11.2026")], {}),
            ([{k: v for k, v in entry().items() if k != "approvedOn"}], {}),
            ([entry() | {"note": "x"}], {}),
            ([entry(decision=["heist_safe"]) | {"fingerprint": "0" * 16}], {}),
            ([entry(), entry()], {}),
            ([], {"version": 2}),
            ({}, {}),
        ]
        for approvals, change in cases:
            with self.subTest(approvals=approvals, change=change):
                with self.assertRaises(ValueError):
                    load_approvals(self.write(approvals, **change))


if __name__ == "__main__":
    unittest.main()
