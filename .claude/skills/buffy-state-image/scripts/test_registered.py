import unittest
from urllib.error import HTTPError

from registered import OWN_API, RegisteredUnavailable, Target, load

LIST = f"{OWN_API}/v1/brawlers"


def detail_url(brawler_id):
    return f"{LIST}/{brawler_id}"


def detail(brawler_id, name, hyper_charge=True, buffies=True):
    return {
        "brawler": {"id": brawler_id, "name": {"en": name, "ko": name}},
        "items": {
            "gadgets": [{"id": brawler_id + 100, "imageUrl": "g"}],
            "starPowers": [{"id": brawler_id + 200, "imageUrl": None}, {"id": brawler_id + 201, "imageUrl": "s"}],
            "hyperCharge": {"id": brawler_id + 300, "imageUrl": "h"} if hyper_charge else None,
            "buffies": {"gadget": {"type": "GADGET"}} if buffies else None,
        },
    }


def make_fetch(responses):
    calls = []

    def fetch(url):
        calls.append(url)
        response = responses[url]
        if isinstance(response, BaseException):
            raise response
        return response
    fetch.calls = calls
    return fetch


def listing(*ids):
    return {"content": [{"id": brawler_id} for brawler_id in ids]}


class LoadTest(unittest.TestCase):
    def test_brawlers_without_buffies_are_left_out(self):
        fetch = make_fetch({LIST: listing(1, 2), detail_url(1): detail(1, "A", buffies=False),
                            detail_url(2): detail(2, "B")})
        self.assertEqual({target.brawler_id for target in load(fetch)}, {2})

    def test_targets_are_ordered_and_carry_the_ids(self):
        fetch = make_fetch({LIST: listing(2, 1), detail_url(1): detail(1, "A"), detail_url(2): detail(2, "B")})
        targets = load(fetch)
        self.assertEqual([(t.brawler_id, t.item_type, t.item_id) for t in targets],
                         [(1, "gadget", 101), (1, "starPower", 201), (1, "starPower", 202),
                          (1, "hyperCharge", 301), (2, "gadget", 102), (2, "starPower", 202),
                          (2, "starPower", 203), (2, "hyperCharge", 302)])
        first = targets[0]
        self.assertEqual(first, Target(1, "A", "gadget", 101, "g", (101,), (201, 202)))
        self.assertIsNone(targets[1].image_url)

    def test_brawler_without_hyper_charge_has_gadgets_and_star_powers_only(self):
        fetch = make_fetch({LIST: listing(1), detail_url(1): detail(1, "A", hyper_charge=False)})
        self.assertEqual({t.item_type for t in load(fetch)}, {"gadget", "starPower"})

    def test_http_error_makes_it_unavailable_with_the_url(self):
        error = HTTPError(detail_url(2), 500, "boom", {}, None)
        fetch = make_fetch({LIST: listing(1, 2), detail_url(1): detail(1, "A"), detail_url(2): error})
        with self.assertRaises(RegisteredUnavailable) as raised:
            load(fetch)
        self.assertIn(detail_url(2), raised.exception.reason)
        self.assertIn("500", raised.exception.reason)

    def test_odd_list_shape_is_unavailable(self):
        with self.assertRaises(RegisteredUnavailable):
            load(make_fetch({LIST: {"content": "x"}}))

    def test_brawler_ids_limit_the_details_read(self):
        fetch = make_fetch({LIST: listing(1, 2), detail_url(2): detail(2, "B")})
        targets = load(fetch, brawler_ids={2})
        self.assertEqual({t.brawler_id for t in targets}, {2})
        self.assertNotIn(detail_url(1), fetch.calls)


if __name__ == "__main__":
    unittest.main()
