"""Read the brawlers with buffies in our public API and list the gadgets, star powers, and hyper charges to compose."""
import json
from http.client import HTTPException
from typing import NamedTuple
from urllib.error import HTTPError
from urllib.request import Request, urlopen

OWN_API = "https://api.imstargg.com"
ITEM_TYPES = ("gadget", "starPower", "hyperCharge")


class RegisteredUnavailable(Exception):
    """The registered brawlers cannot be read; the reason names the URL and why it failed."""

    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


class Target(NamedTuple):
    brawler_id: int
    brawler_name: str
    item_type: str
    item_id: int
    image_url: str | None
    gadget_ids: tuple[int, ...]
    star_power_ids: tuple[int, ...]


def fetch_json(url):
    request = Request(url, headers={"Accept": "application/json"})  # GET only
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


def read_targets(detail) -> list[Target]:
    brawler = detail["brawler"]
    items = detail["items"]
    if items.get("buffies") is None:
        return []
    gadgets = items.get("gadgets") or []
    star_powers = items.get("starPowers") or []
    hyper_charge = items.get("hyperCharge")
    gadget_ids = tuple(item["id"] for item in gadgets)
    star_power_ids = tuple(item["id"] for item in star_powers)
    name = brawler["name"]["en"]
    by_item_type = {"gadget": gadgets, "starPower": star_powers, "hyperCharge": [hyper_charge] if hyper_charge else []}
    return [Target(brawler["id"], name, item_type, item["id"], item.get("imageUrl"), gadget_ids, star_power_ids)
            for item_type in ITEM_TYPES for item in sorted(by_item_type[item_type], key=lambda item: item["id"])]


def load(fetch=fetch_json, brawler_ids: set[int] | None = None) -> list[Target]:
    """The targets of every brawler whose items have buffies, in (brawler id, item type, item id) order; any failed
    list or detail makes it RegisteredUnavailable."""
    url = f"{OWN_API}/v1/brawlers"
    brawler_list = fetch_or_unavailable(fetch, url)
    content = brawler_list.get("content") if isinstance(brawler_list, dict) else None
    if not isinstance(content, list) or not all(isinstance(entry, dict) and "id" in entry for entry in content):
        raise RegisteredUnavailable(f"{url}: content is not a list of brawlers with an id")
    result = []
    for entry in sorted(content, key=lambda entry: entry["id"]):
        if brawler_ids is not None and entry["id"] not in brawler_ids:
            continue
        detail_url = f"{url}/{entry['id']}"
        detail = fetch_or_unavailable(fetch, detail_url)
        try:
            result.extend(read_targets(detail))
        except (KeyError, TypeError, AttributeError) as error:
            raise RegisteredUnavailable(f"{detail_url}: unexpected shape ({type(error).__name__}: {error})") \
                from error
    return result
