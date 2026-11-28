"""Read the brawlers registered in our public API with their gadgets, star powers, hyper charge, and buffy types."""
import json
from http.client import HTTPException
from typing import NamedTuple
from urllib.error import HTTPError
from urllib.request import Request, urlopen

OWN_API = "https://api.imstargg.com"


class RegisteredUnavailable(Exception):
    """The registered brawlers cannot be read; the reason names the URL and why it failed."""

    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


class Registered(NamedTuple):
    brawler_id: int
    name: dict
    gadget_ids: list[int]
    star_power_ids: list[int]
    hyper_charge_id: int | None
    buffy_types: set[str]
    item_names: dict[int, dict]


def fetch_json(url):
    request = Request(url, headers={"Accept": "application/json"})
    with urlopen(request, timeout=40) as response:
        return json.loads(response.read())


def fetch_or_unavailable(fetch, url):
    try:
        return fetch(url)
    except HTTPError as error:
        error.close()
        raise RegisteredUnavailable(f"{url}: HTTP {error.code}") from error
    except (OSError, HTTPException, ValueError) as error:
        raise RegisteredUnavailable(f"{url}: {type(error).__name__}: {error}") from error


def read_name(name):
    """A name is only compared with the game data's names, so a missing one reads as an empty dict."""
    return name if isinstance(name, dict) else {}


def read_detail(detail):
    brawler = detail["brawler"]
    items = detail["items"]
    gadgets = items.get("gadgets") or []
    star_powers = items.get("starPowers") or []
    hyper_charge = items.get("hyperCharge")
    buffies = items.get("buffies") or {}
    return Registered(
        brawler_id=brawler["id"],
        name=read_name(brawler.get("name")),
        gadget_ids=[item["id"] for item in gadgets],
        star_power_ids=[item["id"] for item in star_powers],
        hyper_charge_id=hyper_charge["id"] if hyper_charge else None,
        buffy_types={buffy["type"] for buffy in buffies.values() if buffy},
        item_names={item["id"]: read_name(item.get("name"))
                    for item in (*gadgets, *star_powers, *([hyper_charge] if hyper_charge else []))},
    )


def load(fetch=fetch_json):
    """Every registered brawler in brawler id order; any failed list or detail makes it RegisteredUnavailable."""
    url = f"{OWN_API}/v1/brawlers"
    brawler_list = fetch_or_unavailable(fetch, url)
    content = brawler_list.get("content") if isinstance(brawler_list, dict) else None
    if not isinstance(content, list) or not all(isinstance(entry, dict) and "id" in entry for entry in content):
        raise RegisteredUnavailable(f"{url}: content is not a list of brawlers with an id")
    result = []
    for entry in content:
        detail_url = f"{url}/{entry['id']}"
        detail = fetch_or_unavailable(fetch, detail_url)
        try:
            result.append(read_detail(detail))
        except (KeyError, TypeError, AttributeError) as error:
            raise RegisteredUnavailable(f"{detail_url}: unexpected shape ({type(error).__name__}: {error})") \
                from error
    return sorted(result, key=lambda registered: registered.brawler_id)
