import unittest
from urllib.error import HTTPError, URLError

from registered import OWN_API, Registered, RegisteredUnavailable, load

LIST = f"{OWN_API}/v1/brawlers"


def detail_url(brawler_id):
    return f"{OWN_API}/v1/brawlers/{brawler_id}"


def name(en, ko):
    return {"en": en, "ko": ko}


def gus_detail():
    return {
        "brawler": {"id": 16000061, "name": name("GUS", "거스"), "rarity": "SUPER_RARE", "role": "SUPPORT",
                    "portraitImageUrl": "https://cdn.imstargg.com/brawler/portrait/16000061.webp"},
        "items": {
            "gadgets": [{"id": 23000513, "name": name("KOOKY POPPER", "유령 팡팡"), "imageUrl": "g1"},
                        {"id": 23000514, "name": name("SOUL SWITCHER", "영혼 교체"), "imageUrl": "g2"}],
            "gears": [{"id": 62000000, "rarity": "SUPER_RARE", "name": name("SPEED", "속도"), "imageUrl": "gear"}],
            "starPowers": [{"id": 23000511, "name": name("HEALTH BONANZA", "체력 보너스"), "imageUrl": "s1"},
                           {"id": 23000512, "name": name("SPIRIT ANIMAL", "수호령"), "imageUrl": "s2"}],
            "hyperCharge": {"id": 23000919, "name": name("SPOOKY POP", "스푸키 팝"), "imageUrl": "h"},
            "buffies": {"gadget": {"type": "GADGET", "imageUrl": "b1"},
                        "starPower": {"type": "STAR_POWER", "imageUrl": "b2"},
                        "hyperCharge": {"type": "HYPER_CHARGE", "imageUrl": "b3"}},
        },
    }


def shelly_detail():
    return {
        "brawler": {"id": 16000000, "name": name("SHELLY", "쉘리")},
        "items": {
            "gadgets": [{"id": 23000255, "name": name("FAST FORWARD", "빨리 감기")}],
            "gears": [],
            "starPowers": [{"id": 23000076, "name": name("SHELL SHOCK", "쉘 쇼크")}],
            "hyperCharge": {"id": 23000614, "name": name("DOUBLE BARREL", "더블 배럴")},
            "buffies": {"gadget": None, "starPower": {"type": "STAR_POWER"}, "hyperCharge": None},
        },
    }


def make_fetch(responses):
    """A fetch that answers from responses: URL -> the parsed JSON, or an exception to raise."""
    calls = []

    def fetch(url):
        calls.append(url)
        response = responses[url]
        if isinstance(response, BaseException):
            raise response
        return response
    fetch.calls = calls
    return fetch


def brawler_list(*brawlers):
    return {"content": [{"id": brawler["brawler"]["id"], "name": brawler["brawler"]["name"]} for brawler in brawlers]}


def http_error(url, code):
    return HTTPError(url, code, "error", None, None)


class RegisteredTest(unittest.TestCase):
    def test_reads_item_ids_and_buffy_types_of_each_brawler(self):
        """브롤러마다 아이템 id 와 버피 유형을 읽는다"""
        gus, shelly = gus_detail(), shelly_detail()
        fetch = make_fetch({LIST: brawler_list(gus, shelly), detail_url(16000061): gus,
                            detail_url(16000000): shelly})
        result = load(fetch=fetch)
        self.assertEqual(fetch.calls, [LIST, detail_url(16000061), detail_url(16000000)])
        self.assertEqual(result, [
            Registered(
                brawler_id=16000000,
                name={"en": "SHELLY", "ko": "쉘리"},
                gadget_ids=[23000255],
                star_power_ids=[23000076],
                hyper_charge_id=23000614,
                buffy_types={"STAR_POWER"},
                item_names={23000255: {"en": "FAST FORWARD", "ko": "빨리 감기"},
                            23000076: {"en": "SHELL SHOCK", "ko": "쉘 쇼크"},
                            23000614: {"en": "DOUBLE BARREL", "ko": "더블 배럴"}},
            ),
            Registered(
                brawler_id=16000061,
                name={"en": "GUS", "ko": "거스"},
                gadget_ids=[23000513, 23000514],
                star_power_ids=[23000511, 23000512],
                hyper_charge_id=23000919,
                buffy_types={"GADGET", "STAR_POWER", "HYPER_CHARGE"},
                item_names={23000513: {"en": "KOOKY POPPER", "ko": "유령 팡팡"},
                            23000514: {"en": "SOUL SWITCHER", "ko": "영혼 교체"},
                            23000511: {"en": "HEALTH BONANZA", "ko": "체력 보너스"},
                            23000512: {"en": "SPIRIT ANIMAL", "ko": "수호령"},
                            23000919: {"en": "SPOOKY POP", "ko": "스푸키 팝"}},
            ),
        ])
        self.assertNotIn(62000000, result[1].item_names)

    def test_buffy_types_are_empty_when_buffies_is_missing_or_null(self):
        """buffies 가 없거나 null 이면 버피 유형이 비어 있다"""
        missing = gus_detail()
        del missing["items"]["buffies"]
        null = gus_detail()
        null["items"]["buffies"] = None
        all_null = gus_detail()
        all_null["items"]["buffies"] = {"gadget": None, "starPower": None, "hyperCharge": None}
        for case, detail in (("missing", missing), ("null", null), ("all null", all_null)):
            with self.subTest(case):
                fetch = make_fetch({LIST: brawler_list(detail), detail_url(16000061): detail})
                [gus] = load(fetch=fetch)
                self.assertEqual(gus.buffy_types, set())
                self.assertEqual(gus.gadget_ids, [23000513, 23000514])
        # A brawler not yet given its gadgets and star powers may answer null lists; they read as no items.
        bare = gus_detail()
        bare["items"].update(gadgets=None, starPowers=None, buffies=None)
        [gus] = load(fetch=make_fetch({LIST: brawler_list(bare), detail_url(16000061): bare}))
        self.assertEqual((gus.gadget_ids, gus.star_power_ids, gus.buffy_types), ([], [], set()))
        self.assertEqual(set(gus.item_names), {23000919})

    def test_hyper_charge_is_none_when_null(self):
        """hyperCharge 가 null 이면 None 이다"""
        detail = gus_detail()
        detail["items"]["hyperCharge"] = None
        fetch = make_fetch({LIST: brawler_list(detail), detail_url(16000061): detail})
        [gus] = load(fetch=fetch)
        self.assertIsNone(gus.hyper_charge_id)
        self.assertEqual(set(gus.item_names), {23000513, 23000514, 23000511, 23000512})

    def test_a_null_name_reads_as_an_empty_dict(self):
        """이름이 null 이면 빈 dict 로 읽는다"""
        detail = gus_detail()
        detail["brawler"]["name"] = None
        detail["items"]["gadgets"][0]["name"] = None
        del detail["items"]["starPowers"][0]["name"]
        detail["items"]["hyperCharge"]["name"] = "SPOOKY POP"
        fetch = make_fetch({LIST: {"content": [{"id": 16000061, "name": None}]}, detail_url(16000061): detail})
        [gus] = load(fetch=fetch)
        self.assertEqual(gus.name, {})
        self.assertEqual(gus.item_names[23000513], {})
        self.assertEqual(gus.item_names[23000511], {})
        self.assertEqual(gus.item_names[23000919], {})
        self.assertEqual(gus.item_names[23000514], {"en": "SOUL SWITCHER", "ko": "영혼 교체"})

    def test_a_failed_response_or_a_content_that_is_not_a_list_is_unavailable(self):
        """응답이 실패하거나 content 가 목록이 아니면 RegisteredUnavailable 이다"""
        cases = (
            ("HTTP 503", http_error(LIST, 503), "HTTP 503"),
            ("connection", URLError("refused"), "URLError"),
            ("timeout", TimeoutError("timed out"), "TimeoutError"),
            ("not JSON", ValueError("Expecting value"), "ValueError"),
            ("no content", {}, "content"),
            ("content null", {"content": None}, "content"),
            ("content object", {"content": {"id": 16000061}}, "content"),
            ("brawler without id", {"content": [{"name": name("GUS", "거스")}]}, "content"),
        )
        for case, response, expected in cases:
            with self.subTest(case):
                with self.assertRaises(RegisteredUnavailable) as caught:
                    load(fetch=make_fetch({LIST: response}))
                self.assertIn(LIST, caught.exception.reason)
                self.assertIn(expected, caught.exception.reason)
                self.assertEqual(str(caught.exception), caught.exception.reason)

    def test_one_failed_brawler_detail_is_unavailable(self):
        """브롤러 하나의 상세가 실패해도 RegisteredUnavailable 이다"""
        gus, shelly = gus_detail(), shelly_detail()
        cases = (
            ("HTTP 404", http_error(detail_url(16000000), 404), "HTTP 404"),
            ("HTTP 500", http_error(detail_url(16000000), 500), "HTTP 500"),
            ("no items", {"brawler": shelly["brawler"]}, "items"),
            ("items null", {"brawler": shelly["brawler"], "items": None}, "AttributeError"),
        )
        for case, response, expected in cases:
            with self.subTest(case):
                fetch = make_fetch({LIST: brawler_list(gus, shelly), detail_url(16000061): gus,
                                    detail_url(16000000): response})
                with self.assertRaises(RegisteredUnavailable) as caught:
                    load(fetch=fetch)
                self.assertIn(detail_url(16000000), caught.exception.reason)
                self.assertIn(expected, caught.exception.reason)


if __name__ == "__main__":
    unittest.main()
