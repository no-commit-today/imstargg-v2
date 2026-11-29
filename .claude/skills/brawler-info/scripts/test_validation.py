import unittest

import validation

VERSION = "70.1"
DOG = 16000000
GADGET = 23000002


class ValidateTest(unittest.TestCase):
    def valid(self):
        return {"brawlStarsId": DOG, "documentVersion": 1, "gameVersion": VERSION, "level": 11,
                "description": {"segments": {"ko": [{"text": "값 "}, {"placeholder": "VALUE1", "emphasis": True}],
                                             "en": [{"placeholder": "VALUE1"}]}, "values": {"VALUE1": 3}},
                "health": 6000, "movementSpeed": {"ko": "보통", "en": "NORMAL"}, "attack": None,
                "super": {"name": {"en": "HUG"}, "description": {"segments": {}, "values": {}},
                          "figures": [{"name": {"ko": "보호막"}, "value": {"ko": "보통"}},
                                      {"name": {"en": "Shield"}, "value": None}]},
                "gadgets": [{"brawlStarsId": GADGET, "description": {"segments": {}, "values": {}},
                             "cooldown": 16.5}], "starPowers": [], "hyperCharge": None}

    def test_a_valid_document_has_no_problem(self):
        self.assertEqual(validation.validate(self.valid()), [])

    def test_a_missing_outer_key_is_a_problem(self):
        """겉의 키가 없으면 지적한다"""
        for key in ("brawlStarsId", "documentVersion", "gameVersion", "level"):
            broken = self.valid()
            del broken[key]
            self.assertEqual(len(validation.validate(broken)), 1, key)
        self.assertEqual(len(validation.validate({**self.valid(), "gameVersion": ""})), 1)
        self.assertEqual(len(validation.validate({**self.valid(), "level": True})), 1)
        self.assertEqual(len(validation.validate({**self.valid(), "brawlStarsId": "16000000"})), 1)

    def test_a_key_the_shape_does_not_have_is_a_problem(self):
        broken = self.valid()
        broken["gadgets"][0]["note"] = "x"
        broken["rank"] = 1
        self.assertEqual(len(validation.validate(broken)), 2)
        broken = self.valid()
        broken["gadgets"][0]["brawlStarsId"] = None
        self.assertEqual(len(validation.validate(broken)), 1)

    def test_a_segment_with_both_text_and_placeholder_is_a_problem(self):
        """토막에 text 와 placeholder 가 함께 있으면 지적한다"""
        broken = self.valid()
        broken["description"]["segments"]["en"] = [{"text": "a", "placeholder": "VALUE1"}]
        self.assertEqual(len(validation.validate(broken)), 1)
        broken["description"]["segments"]["en"] = [{"emphasis": True}]
        self.assertEqual(len(validation.validate(broken)), 1)
        broken["description"]["segments"]["en"] = [{"text": "a", "emphasis": False}]
        self.assertEqual(len(validation.validate(broken)), 1)
        broken["description"]["segments"] = {"jp": []}
        self.assertEqual(len(validation.validate(broken)), 1)

    def test_a_placeholder_of_the_segments_not_in_values_is_a_problem(self):
        """segments 의 빈칸이 values 에 없으면 지적한다"""
        broken = self.valid()
        broken["description"]["values"] = {}
        self.assertEqual(len(validation.validate(broken)), 2)

    def test_a_value_that_is_neither_a_number_nor_null_is_a_problem(self):
        """값이 수도 null 도 아니면 지적한다"""
        for value in ("3", True, [3], {"ko": "셋"}):
            broken = self.valid()
            broken["description"]["values"]["VALUE1"] = value
            self.assertEqual(len(validation.validate(broken)), 1, value)
        broken = self.valid()
        broken["super"]["figures"][0]["value"] = "보통"
        broken["health"] = "6000"
        self.assertEqual(len(validation.validate(broken)), 2)


if __name__ == "__main__":
    unittest.main()
