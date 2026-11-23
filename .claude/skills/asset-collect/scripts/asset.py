#!/usr/bin/env python3
"""에셋 수집 스킬의 조회·내려받기 도구.

표준 라이브러리만 쓴다. 하위 명령:
  lookup      게임 CSV(BrawlAPI)에서 id·이름·관계를 찾는다
  registered  우리 공개 API 에 등록된 값을 본다
  fankit      팬 키트에서 이미지 후보를 찾는다
  brawlify    Brawlify CDN 주소를 만들고 파일이 있는지 본다
  plan        Brawlify 에서 id 로 받는 종류의 묶음 계획을 만든다
  fetch       확인받은 계획대로 내려받고 manifest.json 을 쓴다

게임 CSV 와 팬 키트 필터 목록은 시스템 임시 폴더의 asset-collect-cache 에
6시간 캐시한다. --refresh 로 다시 받는다.
"""

from __future__ import annotations

import argparse
import datetime
import difflib
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from http.client import HTTPException
from typing import NamedTuple

from prestige_badge_png import is_complete_badge_png

BRAWLAPI = "https://api.brawlapi.com"
BRAWLIFY_CDN = "https://cdn.brawlify.com"
FANKIT = "https://fankit.supercell.com"
FANKIT_GAME_ASSETS_DOCUMENT_ID = 324
FANKIT_CDN_HOST = "media.ffycdn.net"
FANKIT_DOWNLOAD_QUERY = "format=webp"
OWN_API = "https://api.imstargg.com"
OWN_CDN = "https://cdn.imstargg.com"

EXIT_FAILED = 2
EXIT_INCOMPLETE = 2
EXIT_NOT_FOUND = 3

USER_AGENT = "Mozilla/5.0 (asset-collect)"
CACHE_SECONDS = 6 * 60 * 60
MODE_ID_OFFSET = 48_000_000

class Kind(NamedTuple):
    storage_key: str | None
    image_type: str | None
    message_type: str | None
    stored_under_brawler_id: bool = False


KINDS = {
    "brawler": Kind("brawler/portrait/{id}", "BRAWLER_PORTRAIT", "BRAWLER_NAME"),
    "brawlerPrestigeBadge": Kind("brawler/prestige/{id}/{tier}", "BRAWLER_PRESTIGE_BADGE", None),
    "gadget": Kind("gadget/{id}", "GADGET", "GADGET_NAME"),
    "starPower": Kind("starpower/{id}", "STARPOWER", "STARPOWER_NAME"),
    "hyperCharge": Kind("hypercharge/{id}", "HYPERCHARGE", "HYPERCHARGE_NAME"),
    "gear": Kind("gear/{id}", "GEAR", "GEAR_NAME"),
    "eventMode": Kind("event/mode/icon/{id}", "BATTLE_EVENT_MODE_ICON", "BATTLE_EVENT_MODE_NAME"),
    "buffyGadget": Kind("brawler/buffy_gadget/{id}", "BUFFY_GADGET", None, stored_under_brawler_id=True),
    "buffyStarPower": Kind("brawler/buffy_starpower/{id}", "BUFFY_STAR_POWER", None, stored_under_brawler_id=True),
    "buffyHyperCharge": Kind("brawler/buffy_hypercharge/{id}", "BUFFY_HYPER_CHARGE", None, stored_under_brawler_id=True),
    "event": Kind(None, None, "BATTLE_EVENT_NAME"),
    "eventMap": Kind("event/map/{id}", None, None),
    "playerIcon": Kind("player/icon/{id}", "PLAYER_ICON", None),
    "clubBadge": Kind("club/badge/{id}", "CLUB_BADGE", None),
}

KIND_BY_CARD_META_TYPE = {
    4: "starPower",
    5: "gadget",
    6: "hyperCharge",
    13: "buffyGadget",
    15: "buffyStarPower",
    16: "buffyHyperCharge",
}

BRAWLIFY_PATHS = {
    "brawler": "brawlers/portraits/{id}.png",
    "brawlerPrestigeBadge": "prestiges/brawlers/{id}/{tier}.png",
    "gadget": "gadgets/regular/{id}.png",
    "starPower": "star-powers/regular/{id}.png",
    "gear": "gears/regular/{id}.png",
    "eventMode": "game-modes/regular/{csv_id}.png",
    "eventMap": "maps/regular/{id}.png",
    "playerIcon": "profile-icons/regular/{id}.png",
    "clubBadge": "club-badges/regular/{id}.png",
}

BRAWLIFY_CDN_HOST = "cdn.brawlify.com"
ALLOWED_HOSTS = {FANKIT_CDN_HOST, BRAWLIFY_CDN_HOST}


class Failure(Exception):
    pass


def emit(value) -> None:
    print(json.dumps(value, ensure_ascii=False, indent=2))


def http(url: str, *, method: str = "GET", accept: str | None = None, timeout: int = 40):
    request = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
    if accept:
        request.add_header("Accept", accept)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, dict(response.headers.items()), response.read()
    except urllib.error.HTTPError as error:
        return error.code, dict(error.headers.items()), b""
    except urllib.error.URLError as error:
        raise Failure(f"요청 실패: {url} ({error.reason})") from error
    except (OSError, HTTPException) as error:
        # 시간 초과, 끊긴 연결, 본문을 읽다 끊긴 응답. urlopen 이 URLError 로 싸 주지 않는다.
        raise Failure(f"요청 실패: {url} ({type(error).__name__}: {error})") from error


def get_json(url: str, *, cache: bool = False, refresh: bool = False):
    path = None
    if cache:
        folder = os.path.join(tempfile.gettempdir(), "asset-collect-cache")
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, hashlib.sha256(url.encode()).hexdigest()[:24] + ".json")
        fresh = os.path.exists(path) and time.time() - os.path.getmtime(path) < CACHE_SECONDS
        if fresh and not refresh:
            with open(path, encoding="utf-8") as handle:
                return json.load(handle)
    status, _, body = http(url, accept="application/json")
    if status != 200:
        raise Failure(f"응답 {status}: {url}")
    try:
        value = json.loads(body)
    except ValueError as error:
        raise Failure(f"JSON 이 아닌 응답: {url}") from error
    if path:
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(value, handle)
    return value


class GameData:
    def __init__(self, refresh: bool = False):
        self.refresh = refresh
        self.tables: dict[str, dict] = {}
        self.generated_at: str | None = None

    def table(self, path: str) -> dict:
        if path not in self.tables:
            raw = get_json(f"{BRAWLAPI}/v2/raw/{path}", cache=True, refresh=self.refresh)
            data = raw.get("data")
            if isinstance(data, list):
                data = {str(index): row for index, row in enumerate(data)}
            self.tables[path] = data or {}
            self.generated_at = self.generated_at or (raw.get("metadata") or {}).get("generatedAt")
        return self.tables[path]

    def names(self, tid: str | None) -> dict:
        if not tid:
            return {}
        patch = self.table("localization/texts_patch").get(tid) or {}
        english = patch.get("EN") or (self.table("localization/texts").get(tid) or {}).get("EN")
        korean = patch.get("KR") or (self.table("localization/kr").get(tid) or {}).get("KR")
        return {key: value for key, value in (("ENGLISH", english), ("KOREAN", korean)) if value}

    def meta(self) -> dict:
        return {"source": "game-csv", "gameDataGeneratedAt": self.generated_at}


def normalized(text) -> str:
    return re.sub(r"[^0-9a-z가-힣]", "", str(text or "").lower())


def is_brawler(row: dict) -> bool:
    icon = row.get("IconExportName") or ""
    return row.get("Type") == "Hero" and bool(row.get("TID")) and icon.startswith("hero_icon_")


def lookup_brawler(game: GameData, query: str) -> dict:
    characters = game.table("csv_logic/characters")
    brawlers = [row for row in characters.values() if is_brawler(row)]
    if query.isdigit():
        matches = [row for row in brawlers if row.get("id") == int(query)]
    else:
        key = normalized(query)
        matches = [
            row
            for row in brawlers
            if key
            in {
                normalized(row.get("Name")),
                normalized(row["IconExportName"].replace("hero_icon_", "")),
                *(normalized(name) for name in game.names(row.get("TID")).values()),
            }
        ]
        matches.sort(key=lambda row: row["id"])
    if not matches:
        return not_found(game, "brawler", query, partial_name_matches(game, brawlers, query))
    row = matches[0]
    items = []
    for card in game.table("csv_logic/cards").values():
        kind = KIND_BY_CARD_META_TYPE.get(card.get("MetaType"))
        if card.get("Target") != row["Name"] or not kind or card.get("Disabled"):
            continue
        item_id = row["id"] if KINDS[kind].stored_under_brawler_id else card["id"]
        items.append(
            {
                "kind": kind,
                "brawlStarsId": item_id,
                "cardId": card["id"],
                "names": game.names(card.get("TID")),
                "iconExportName": card.get("IconExportName"),
                "lockedInGameData": bool(card.get("LockedForChronos")),
            }
        )
    return {
        "found": True,
        "kind": "brawler",
        "brawlStarsId": row["id"],
        "names": game.names(row.get("TID")),
        "csvName": row["Name"],
        "iconExportName": row["IconExportName"],
        "fankitKeyword": row["IconExportName"].replace("hero_icon_", ""),
        "lockedInGameData": bool(row.get("LockedForChronos")),
        "items": items,
        "alsoMatched": [other["id"] for other in matches[1:]],
        **game.meta(),
    }


def lookup_card(game: GameData, query: str) -> dict:
    if not query.isdigit():
        raise Failure("card 는 id 로 찾는다. 이름만 알면 lookup brawler 로 브롤러를 먼저 찾는다.")
    for card in game.table("csv_logic/cards").values():
        if card.get("id") == int(query):
            kind = KIND_BY_CARD_META_TYPE.get(card.get("MetaType"))
            owner = game.table("csv_logic/characters").get(card.get("Target")) or {}
            return {
                "found": True,
                "kind": kind or f"card(MetaType={card.get('MetaType')})",
                "brawlStarsId": card["id"],
                "names": game.names(card.get("TID")),
                "iconExportName": card.get("IconExportName"),
                "brawler": {"brawlStarsId": owner.get("id"), "names": game.names(owner.get("TID"))},
                "lockedInGameData": bool(card.get("LockedForChronos")),
                **game.meta(),
            }
    return not_found(game, "card", query)


def mode_entry(game: GameData, row: dict) -> dict:
    return {
        "kind": "eventMode",
        "brawlStarsId": row["id"] - MODE_ID_OFFSET,
        "csvId": row["id"],
        "names": game.names(row.get("TID")),
        "csvName": row.get("Name"),
        "iconExportName": row.get("GameModeIconName"),
    }


def lookup_mode(game: GameData, query: str) -> dict:
    modes = [row for row in game.table("csv_logic/game_mode_variations").values() if row.get("id")]
    if query.isdigit():
        wanted = int(query) + (MODE_ID_OFFSET if int(query) < MODE_ID_OFFSET else 0)
        matches = [row for row in modes if row["id"] == wanted]
    else:
        key = normalized(query)
        matches = [
            row
            for row in modes
            if key in {normalized(row.get("Name")), *(normalized(n) for n in game.names(row.get("TID")).values())}
        ]
    if not matches:
        return not_found(game, "mode", query, partial_name_matches(game, modes, query, lambda row: row["id"] - MODE_ID_OFFSET))
    event_ids = sorted(
        row["id"]
        for row in game.table("csv_logic/locations").values()
        if row.get("id") and row.get("GameModeVariation") == matches[0].get("Name")
    )
    return {
        "found": True,
        **mode_entry(game, matches[0]),
        "alsoMatched": [row["id"] - MODE_ID_OFFSET for row in matches[1:]],
        "eventCount": len(event_ids),
        "eventIds": event_ids[-40:],
        "note": "brawlStarsId 는 공식 modeId 다. 공식 이름(brawlStarsName)은 여기서 정하지 않는다.",
        **game.meta(),
    }


def lookup_event(game: GameData, query: str) -> dict:
    locations = [row for row in game.table("csv_logic/locations").values() if row.get("id")]
    if query.isdigit():
        matches = [row for row in locations if row["id"] == int(query)]
    else:
        key = normalized(query)
        matches = [row for row in locations if key in {normalized(n) for n in game.names(row.get("TID")).values()}]
    if not matches:
        return not_found(game, "event", query, partial_name_matches(game, locations, query))
    row = matches[0]
    mode = game.table("csv_logic/game_mode_variations").get(row.get("GameModeVariation"))
    return {
        "found": True,
        "kind": "event",
        "brawlStarsId": row["id"],
        "names": game.names(row.get("TID")),
        "csvName": row.get("Name"),
        "mode": mode_entry(game, mode) if mode else None,
        "disabled": bool(row.get("Disabled")),
        "alsoMatched": [other["id"] for other in matches[1:]],
        "note": "맵 이름 원문(mapName)은 여기서 정하지 않는다. 등록된 값이나 알림의 값을 쓴다.",
        **game.meta(),
    }


def lookup_gear(game: GameData, query: str) -> dict:
    for row in game.table("csv_logic/gear_boosts").values():
        names = game.names(row.get("TID"))
        hit = row.get("id") == int(query) if query.isdigit() else normalized(query) in map(normalized, names.values())
        if hit:
            return {
                "found": True,
                "kind": "gear",
                "brawlStarsId": row["id"],
                "names": names,
                "iconExportName": row.get("IconExportName"),
                **game.meta(),
            }
    return not_found(game, "gear", query)


def partial_name_matches(game: GameData, rows: list, query: str, to_id=lambda row: row["id"]) -> list:
    key = normalized(query)
    if not key or query.isdigit():
        return []
    found = []
    for row in rows:
        names = game.names(row.get("TID"))
        if any(key in normalized(text) for text in (row.get("Name"), *names.values())):
            found.append({"brawlStarsId": to_id(row), "names": names})
    return found[:10]


def not_found(game: GameData, kind: str, query: str, near: list | None = None) -> dict:
    return {
        "found": False,
        "kind": kind,
        "query": query,
        "candidates": near or [],
        "hint": "게임 CSV 에 없다. 갓 추가된 것은 아직 없을 수 있다. registered 로 등록된 값을 보고, "
        "이름은 그 밖의 출처에서 찾아 '확인 필요'로 표시한다. id 는 추측하지 않는다.",
        **game.meta(),
    }


LOOKUPS = {
    "brawler": lookup_brawler,
    "card": lookup_card,
    "mode": lookup_mode,
    "event": lookup_event,
    "gear": lookup_gear,
}


def registered_names(name: dict | None) -> dict:
    name = name or {}
    names = {key: name[lang] for key, lang in (("ENGLISH", "en"), ("KOREAN", "ko")) if name.get(lang)}
    return {"names": names, "missingNames": [key for key in ("ENGLISH", "KOREAN") if key not in names]}


def registered_event(event: dict) -> dict:
    mode = event.get("mode") or {}
    return {
        "kind": "event",
        "brawlStarsId": event.get("id"),
        **registered_names(event.get("mapName")),
        "mode": {
            "kind": "eventMode",
            "brawlStarsId": mode.get("id"),
            **registered_names(mode.get("name")),
            "imageUrl": mode.get("iconImageUrl"),
        },
    }


def registered_image(kind: str, brawl_stars_id: int) -> dict:
    if kind == "brawlerPrestigeBadge":
        raise Failure(f"프레스티지 배지의 미등록 단계 조회: plan brawlerPrestigeBadge --slug prestige-{brawl_stars_id} --brawler-id {brawl_stars_id}")
    found = []
    for extension in ("webp", "png"):
        url = f"{OWN_CDN}/{storage_key(kind, brawl_stars_id)}.{extension}"
        status, headers, _ = http(url, method="HEAD")
        if status == 200:
            lowered = {key.lower(): value for key, value in headers.items()}
            found.append({"url": url, "bytes": lowered.get("content-length"), "lastModified": lowered.get("last-modified")})
    return {"source": "registered", "kind": kind, "brawlStarsId": brawl_stars_id, "uploaded": bool(found), "files": found}


def registered(kind: str, query: list[str]) -> dict:
    first = query[0] if query else None
    if kind == "image":
        if len(query) != 2 or not query[1].isdigit():
            raise Failure("registered image 는 종류와 id 가 필요하다. 예: registered image gadget 23001498")
        return registered_image(query[0], int(query[1]))
    if kind == "event":
        if not first or not first.isdigit():
            raise Failure("registered event 는 이벤트 id 가 필요하다.")
        status, _, body = http(f"{OWN_API}/v1/events/{first}", accept="application/json")
        if status == 404:
            return {"found": False, "kind": "event", "query": first, "hint": "아직 등록되지 않았다."}
        if status != 200:
            raise Failure(f"응답 {status}: {OWN_API}/v1/events/{first}")
        return {"found": True, "source": "registered", **registered_event(json.loads(body))}
    if kind == "events":
        if not first:
            raise Failure("registered events 는 맵 이름의 일부가 필요하다.")
        url = f"{OWN_API}/v1/event/search?" + urllib.parse.urlencode({"name": " ".join(query)})
        content = get_json(url).get("content") or []
        return {"source": "registered", "events": [registered_event(event) for event in content]}
    query = first
    if kind == "brawlers":
        content = get_json(f"{OWN_API}/v1/brawlers").get("content") or []
        return {
            "source": "registered",
            "brawlers": [
                {"brawlStarsId": item["id"], **registered_names(item.get("name"))}
                for item in sorted(content, key=lambda item: -item["id"])
            ],
        }
    if kind == "brawler":
        if not query or not query.isdigit():
            raise Failure("registered brawler 는 id 가 필요하다. id 를 모르면 registered brawlers 로 찾는다.")
        status, _, body = http(f"{OWN_API}/v1/brawlers/{query}", accept="application/json")
        if status == 404:
            return {"found": False, "kind": "brawler", "query": query, "hint": "아직 등록되지 않았다."}
        if status != 200:
            raise Failure(f"응답 {status}: {OWN_API}/v1/brawlers/{query}")
        detail = json.loads(body)
        brawler = detail.get("brawler") or {}
        groups = (("gadgets", "gadget"), ("starPowers", "starPower"), ("gears", "gear"))
        items = [
            {"kind": item_kind, "brawlStarsId": item["id"], **registered_names(item.get("name")), "imageUrl": item.get("imageUrl")}
            for group, item_kind in groups
            for item in (detail.get("items") or {}).get(group) or []
        ]
        hyper = (detail.get("items") or {}).get("hyperCharge")
        if hyper:
            items.append({"kind": "hyperCharge", "brawlStarsId": hyper["id"], **registered_names(hyper.get("name")), "imageUrl": hyper.get("imageUrl")})
        return {
            "found": True,
            "source": "registered",
            "kind": "brawler",
            "brawlStarsId": brawler.get("id"),
            **registered_names(brawler.get("name")),
            "imageUrl": brawler.get("portraitImageUrl"),
            "items": items,
        }
    if kind == "rotation":
        content = get_json(f"{OWN_API}/v1/events/rotation").get("content") or []
        events = [registered_event(entry.get("event") or {}) for entry in content]
        return {"source": "registered", "note": "지금 로테이션에 있는 이벤트만 보인다.", "events": events}
    raise Failure(f"모르는 대상: {kind}")


class Facet(NamedTuple):
    key: str
    values: list[str]


def fankit_facets(refresh: bool) -> dict[str, Facet]:
    raw = get_json(f"{FANKIT}/api/facette/list/{FANKIT_GAME_ASSETS_DOCUMENT_ID}", cache=True, refresh=refresh)
    return {
        facet.get("title"): Facet(facet.get("key"), [item.get("value") for item in facet.get("items") or []])
        for facet in raw.get("facettes") or []
    }


def facet_value(facets: dict[str, Facet], title: str, wanted: str) -> tuple[str, str]:
    if title not in facets:
        raise Failure(f"팬 키트에 '{title}' 필터가 없다. references/sources.md 의 화면 절차로 찾는다.")
    facet = facets[title]
    for value in facet.values:
        if normalized(value) == normalized(wanted):
            return facet.key, value
    near = difflib.get_close_matches(wanted, facet.values, n=5, cutoff=0.4)
    raise Failure(f"'{title}' 필터에 '{wanted}' 가 없다. 비슷한 값: {near or facet.values}")


def fankit(args) -> dict:
    params = {"limit": 50, "order": "RELEVANCE" if args.q else "NEWEST"}
    if args.q:
        params["q"] = args.q
    if args.type or args.brawler:
        facets = fankit_facets(args.refresh)
        if args.type:
            key, value = facet_value(facets, "Asset Type", args.type)
            params[key] = value
        if args.brawler:
            key, value = facet_value(facets, "Brawler", args.brawler)
            params[key] = value
    assets, page, total, hidden = [], 1, None, 0
    while len(assets) < args.limit:
        url = f"{FANKIT}/api/assets/search/{FANKIT_GAME_ASSETS_DOCUMENT_ID}?" + urllib.parse.urlencode({**params, "page": page})
        result = get_json(url)
        total = result.get("total", total)
        for asset in result.get("data") or []:
            if not args.all and asset.get("ext") not in {"png", "jpg", "jpeg", "webp"}:
                hidden += 1
                continue
            base = (asset.get("generic_url") or "").split("?")[0]
            assets.append(
                {
                    "title": asset.get("title"),
                    "ext": asset.get("ext"),
                    "width": asset.get("width"),
                    "height": asset.get("height"),
                    "sizeKb": asset.get("file_size"),
                    "created": (asset.get("created") or "")[:10],
                    "url": base,
                    "previewUrl": f"{base}?width=400&format=webp" if base else None,
                }
            )
        if not result.get("hasMore"):
            break
        page += 1
    return {
        "source": "fankit",
        "query": params,
        "total": total,
        "hiddenNonImages": hidden,
        "assets": assets[: args.limit],
    }


def require_brawlify_folder(kind: str) -> None:
    if kind not in BRAWLIFY_PATHS:
        raise Failure(f"Brawlify CDN 에는 {kind} 폴더가 없다.")


def require_badge_tier(tier) -> None:
    if type(tier) is not int or not 0 <= tier <= 13:
        raise Failure("badgeTier 는 0~13 사이의 정수여야 한다.")


def brawlify_url(kind: str, brawl_stars_id: int, badge_tier: int | None = None) -> str:
    require_brawlify_folder(kind)
    if kind == "brawlerPrestigeBadge":
        require_badge_tier(badge_tier)
    elif badge_tier is not None:
        raise Failure("--badge-tier 는 brawlerPrestigeBadge 에만 쓸 수 있다.")
    csv_id = brawl_stars_id + (MODE_ID_OFFSET if brawl_stars_id < MODE_ID_OFFSET else 0)
    return f"{BRAWLIFY_CDN}/" + BRAWLIFY_PATHS[kind].format(id=brawl_stars_id, csv_id=csv_id, tier=badge_tier)


def brawlify(kind: str, brawl_stars_id: int, badge_tier: int | None = None) -> dict:
    url = brawlify_url(kind, brawl_stars_id, badge_tier)
    status, headers, _ = http(url, method="HEAD")
    lowered = {key.lower(): value for key, value in headers.items()}
    return {
        "source": "brawlify",
        "kind": kind,
        "brawlStarsId": brawl_stars_id,
        **({"badgeTier": badge_tier} if badge_tier is not None else {}),
        "url": url,
        "exists": status == 200,
        "status": status,
        "bytes": int(lowered["content-length"]) if status == 200 and lowered.get("content-length") else None,
    }


MAP_REVIEW = "게임 화면과 대조하지 않음"
MAX_IDS_PER_PLAN = 5000
ATTEMPTS_PER_ID = 3
PLAN_RETRY_SECONDS = 1.0


class BrawlifyCheck(NamedTuple):
    checked: bool
    result: dict | None
    failure_reason: str | None


def brawlify_checked(kind: str, brawl_stars_id: int, badge_tier: int | None) -> BrawlifyCheck:
    reason = None
    for attempt in range(ATTEMPTS_PER_ID):
        if attempt:
            time.sleep(PLAN_RETRY_SECONDS * attempt)
        try:
            found = brawlify(kind, brawl_stars_id, badge_tier)
        except Failure as failure:
            reason = str(failure)
            continue
        if found["status"] in (200, 404):
            return BrawlifyCheck(True, found, None)
        reason = f"응답 {found['status']}"
    return BrawlifyCheck(False, None, reason)


def plan_targets(args) -> list[dict]:
    has_range = args.first is not None or args.last is not None
    if args.kind == "brawlerPrestigeBadge":
        if args.ids or has_range:
            raise Failure("프레스티지 배지는 관리자 미등록 목록을 쓴다. 한 브롤러는 --brawler-id 로 고른다.")
        admin = (args.admin or "http://localhost:8080").rstrip("/")
        url = f"{admin}/brawler-prestige-badges/unregistered"
        response = get_json(url)
        if not isinstance(response, dict) or not isinstance(response.get("missing"), list):
            raise Failure(f"관리자의 미등록 목록이 예상한 모양이 아니다: {url}")
        targets = []
        for row in response["missing"]:
            if not isinstance(row, dict) or type(row.get("brawlStarsId")) is not int:
                raise Failure(f"미등록 목록에 브롤러 id 가 없다: {row}")
            require_badge_tier(row.get("badgeTier"))
            if args.brawler_id is None or row["brawlStarsId"] == args.brawler_id:
                targets.append({"brawlStarsId": row["brawlStarsId"], "badgeTier": row["badgeTier"]})
        return targets
    if args.brawler_id is not None or args.admin is not None:
        raise Failure("--brawler-id 와 --admin 은 brawlerPrestigeBadge 에만 쓸 수 있다.")
    if bool(args.ids) == has_range:
        raise Failure("--ids 와 범위(--first, --last) 가운데 하나만 준다.")
    if has_range and (args.first is None or args.last is None or args.first > args.last):
        raise Failure("범위는 --first 와 --last 를 함께 주고 --first 가 --last 보다 크지 않아야 한다.")
    count = len(args.ids) if args.ids else args.last - args.first + 1
    if count > MAX_IDS_PER_PLAN:
        raise Failure(f"id 가 {count}개다. 한 계획에는 {MAX_IDS_PER_PLAN}개까지 담는다. 범위를 나눈다.")
    ids = args.ids or range(args.first, args.last + 1)
    return [{"brawlStarsId": value} for value in ids]


def target_label(target: dict) -> str:
    label = str(target["brawlStarsId"])
    return f"{label}/{target['badgeTier']}" if "badgeTier" in target else label


def plan(args) -> dict:
    require_brawlify_folder(args.kind)
    slug = normalized_slug(args.slug)
    items, missing, unchecked, total = [], [], [], 0
    for target in plan_targets(args):
        check = brawlify_checked(args.kind, target["brawlStarsId"], target.get("badgeTier"))
        if not check.checked:
            unchecked.append({**target, "reason": check.failure_reason})
            continue
        found = check.result
        if not found["exists"]:
            missing.append(target)
            continue
        item = {
            "kind": args.kind,
            **target,
            "image": {"source": "brawlify", "url": found["url"]},
        }
        if args.kind == "eventMap":
            item["review"] = [MAP_REVIEW]
        items.append(item)
        total += found["bytes"] or 0
    notes = []
    if missing:
        notes.append(f"Brawlify 에 없는 id: {', '.join(target_label(row) for row in missing)}")
    if unchecked:
        listed = ", ".join(target_label(row) for row in unchecked)
        notes.append(f"확인하지 못한 id: {listed} (plan 을 다시 돌려 확인한다)")
    path = args.out or os.path.join(tempfile.gettempdir(), f"asset-collect-plan-{slug}.json")
    with open(path, "w", encoding="utf-8") as handle:
        json.dump({"slug": slug, "items": items, "notes": notes}, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    return {
        "plan": path,
        "kind": args.kind,
        "slug": slug,
        "count": len(items),
        "bytes": total,
        "missing": missing if args.kind == "brawlerPrestigeBadge" else [row["brawlStarsId"] for row in missing],
        "unchecked": unchecked,
    }


def image_format(data: bytes) -> str | None:
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    return None


def image_size(data: bytes) -> tuple[int, int] | None:
    kind = image_format(data)
    if kind == "png" and len(data) >= 24:
        return struct.unpack(">II", data[16:24])
    if kind == "webp" and len(data) >= 30:
        chunk = data[12:16]
        if chunk == b"VP8X":
            return (
                int.from_bytes(data[24:27], "little") + 1,
                int.from_bytes(data[27:30], "little") + 1,
            )
        if chunk == b"VP8L":
            bits = int.from_bytes(data[21:25], "little")
            return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
        if chunk == b"VP8 ":
            width, height = struct.unpack("<HH", data[26:30])
            return width & 0x3FFF, height & 0x3FFF
    return None


def probe(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Range": "bytes=0-63"})
    try:
        with urllib.request.urlopen(request, timeout=40) as response:
            head = response.read(64)
            total = (response.headers.get("Content-Range") or "").rpartition("/")[2]
            if not total.isdigit():
                total = response.headers.get("Content-Length") if response.status == 200 else None
    except (OSError, HTTPException):
        return {}
    size = image_size(head)
    return {
        "format": image_format(head),
        "width": size[0] if size else None,
        "height": size[1] if size else None,
        "bytes": int(total) if total and str(total).isdigit() else None,
    }


def storage_key(kind: str, brawl_stars_id: int, badge_tier: int | None = None) -> str:
    if kind not in KINDS:
        raise Failure(f"모르는 종류: {kind}. 쓸 수 있는 종류: {sorted(KINDS)}")
    template = KINDS[kind].storage_key
    if template is None:
        raise Failure(f"{kind} 는 이름만 있는 종류라 이미지를 둘 수 없다.")
    if kind == "brawlerPrestigeBadge":
        require_badge_tier(badge_tier)
    return template.format(id=brawl_stars_id, tier=badge_tier)


class DownloadTarget(NamedTuple):
    url: str
    fixed_extension: str | None


def download_url(image: dict) -> DownloadTarget:
    parsed = urllib.parse.urlparse(image["url"])
    if parsed.scheme != "https":
        raise Failure(f"https 가 아닌 주소: {image['url']}")
    if parsed.hostname not in ALLOWED_HOSTS and not image.get("allowOtherHost"):
        raise Failure(
            f"허용 목록에 없는 호스트: {parsed.hostname}. 공식 이미지이고 사용자가 동의했으면 "
            "image.allowOtherHost 를 true 로 적는다."
        )
    if parsed.hostname == FANKIT_CDN_HOST:
        return DownloadTarget(urllib.parse.urlunparse(parsed._replace(query=FANKIT_DOWNLOAD_QUERY)), "webp")
    if parsed.hostname == BRAWLIFY_CDN_HOST:
        return DownloadTarget(image["url"], "png")
    return DownloadTarget(image["url"], None)


# Brawlify 의 CDN 은 Accept 에 webp 가 있으면 png 를 더 작을 때 손실 압축 webp 로 바꿔 준다.
def accept_header(fixed_extension: str | None) -> str:
    return "image/png" if fixed_extension == "png" else "image/webp,image/png,image/*"


def main_checkout_root() -> str:
    try:
        common = subprocess.run(
            ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
            cwd=os.path.dirname(os.path.abspath(__file__)),
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError) as error:
        raise Failure("메인 체크아웃을 찾지 못했다. --out 으로 폴더를 준다.") from error
    return os.path.dirname(common)


def output_root(explicit: str | None) -> str:
    if explicit or os.environ.get("ASSET_COLLECT_OUT"):
        return os.path.abspath(explicit or os.environ["ASSET_COLLECT_OUT"])
    return os.path.join(main_checkout_root(), ".assets")


def ensure_ignored(root: str) -> None:
    os.makedirs(root, exist_ok=True)
    marker = os.path.join(root, ".gitignore")
    if not os.path.exists(marker):
        with open(marker, "w", encoding="utf-8") as handle:
            handle.write("*\n")


def normalized_slug(value) -> str:
    slug = re.sub(r"[^0-9a-z-]", "-", str(value or "").lower()).strip("-")
    if not slug:
        raise Failure("slug 가 없다(영문 소문자·숫자·하이픈).")
    return slug


RESUME_EXTENSIONS = ("png", "webp", "jpg")


def resume_folder(root: str, slug: str) -> str | None:
    if not os.path.isdir(root):
        return None
    pattern = re.compile(rf"\d{{4}}-\d{{2}}-\d{{2}}-{re.escape(slug)}")
    names = [name for name in os.listdir(root) if pattern.fullmatch(name) and os.path.isdir(os.path.join(root, name))]
    return os.path.join(root, max(names)) if names else None


def existing_file(folder: str, key: str, fixed_extension: str | None) -> str | None:
    for extension in (fixed_extension,) if fixed_extension else RESUME_EXTENSIONS:
        path = os.path.join(folder, f"{key}.{extension}")
        if os.path.isfile(path):
            return path
    return None


def expected_format(data: bytes, fixed_extension: str | None, prestige_badge: bool) -> str | None:
    if prestige_badge:
        return "png" if is_complete_badge_png(data) else None
    found = image_format(data)
    return found if found and fixed_extension in (None, found) else None


def write_file_atomically(path: str, data: bytes) -> None:
    partial = f"{path}.part"
    with open(partial, "wb") as handle:
        handle.write(data)
    os.replace(partial, path)


class LoadedImage(NamedTuple):
    data: bytes
    extension: str
    kept: str | None


class ItemOutcome(NamedTuple):
    entry: dict | None
    failure: dict | None


def load_image(url: str | None, exported_file: str | None, kept: str | None, fixed_extension: str | None,
               *, prestige_badge: bool) -> LoadedImage:
    data = None
    if exported_file or kept:
        with open(exported_file or kept, "rb") as handle:
            data = handle.read()
    if kept:
        extension = expected_format(data, fixed_extension, prestige_badge)
        if extension:
            return LoadedImage(data, extension, kept)
        os.remove(kept)
        kept, data = None, None
    if data is None:
        status, _, data = http(url, accept=accept_header(fixed_extension))
        if status != 200:
            raise Failure(f"응답 {status}: {url}")
    extension = expected_format(data, fixed_extension, prestige_badge)
    if extension is None:
        raise Failure(f"손상됐거나 예상과 다른 이미지({image_format(data)}): {exported_file or url}")
    return LoadedImage(data, extension, kept)


def planned_image_fields(key: str, image: dict, url: str | None, fixed_extension: str | None) -> dict:
    seen = probe(url) if url else {}
    extension = fixed_extension or seen.get("format") or "<확장자>"
    return {
        "storedName": f"{key}.{extension}",
        "format": None if extension.startswith("<") else extension,
        "width": seen.get("width") or image.get("width"),
        "height": seen.get("height") or image.get("height"),
        "bytes": seen.get("bytes"),
    }


def store_image(folder: str, root: str, key: str, loaded: LoadedImage) -> dict:
    name = f"{key}.{loaded.extension}"
    path = os.path.join(folder, name)
    if path != loaded.kept:
        ensure_ignored(root)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        write_file_atomically(path, loaded.data)
    size = image_size(loaded.data)
    return {
        "storedName": name,
        "file": path,
        "format": loaded.extension,
        "bytes": len(loaded.data),
        "width": size[0] if size else None,
        "height": size[1] if size else None,
        "sha256": hashlib.sha256(loaded.data).hexdigest(),
    }


def fetch_item(item: dict, folder: str, root: str, *, resume: bool, dry_run: bool) -> ItemOutcome:
    kind, brawl_stars_id = item.get("kind"), item.get("brawlStarsId")
    if kind not in KINDS or not isinstance(brawl_stars_id, int):
        raise Failure(f"kind 와 brawlStarsId(정수)가 필요하다: {item}")
    identity = {"kind": kind, "brawlStarsId": brawl_stars_id}
    if kind == "brawlerPrestigeBadge":
        require_badge_tier(item.get("badgeTier"))
        identity["badgeTier"] = item["badgeTier"]
    entry = {
        **identity,
        "messageType": KINDS[kind].message_type,
        "names": item.get("names") or {},
        "nameSources": item.get("nameSources") or {},
        "review": item.get("review") or [],
    }
    image = item.get("image")
    if not image:
        return ItemOutcome(entry, None)
    key = storage_key(kind, brawl_stars_id, item.get("badgeTier"))
    exported_file = image.get("file")
    url, fixed_extension = (None, None) if exported_file else download_url(image)
    if kind == "brawlerPrestigeBadge":
        fixed_extension = "png"
    record = {
        "imageType": KINDS[kind].image_type,
        "source": image.get("source"),
        "sourceUrl": image.get("url"),
        "sourceTitle": image.get("title"),
        "downloadUrl": url,
        "importedFrom": exported_file,
    }
    if dry_run:
        record.update(planned_image_fields(key, image, url, fixed_extension))
    else:
        kept = existing_file(folder, key, fixed_extension) if resume and not exported_file else None
        try:
            loaded = load_image(url, exported_file, kept, fixed_extension, prestige_badge=kind == "brawlerPrestigeBadge")
        except Failure as failure:
            if not resume or exported_file:
                raise
            return ItemOutcome(None, {**identity, "url": url, "reason": str(failure)})
        record.update(store_image(folder, root, key, loaded))
    entry["image"] = record
    return ItemOutcome(entry, None)


def fetch(args) -> dict:
    with open(args.plan, encoding="utf-8") as handle:
        plan = json.load(handle)
    slug = normalized_slug(plan.get("slug"))
    root = output_root(args.out)
    resume = getattr(args, "resume", False)
    folder = (resume_folder(root, slug) if resume else None) or os.path.join(
        root, f"{datetime.date.today().isoformat()}-{slug}"
    )
    items, failed = [], []
    for item in plan.get("items") or []:
        outcome = fetch_item(item, folder, root, resume=resume, dry_run=args.dry_run)
        if outcome.failure:
            failed.append(outcome.failure)
        else:
            items.append(outcome.entry)
    manifest = {
        "slug": slug,
        "collectedOn": datetime.date.today().isoformat(),
        "folder": folder,
        "notes": plan.get("notes") or [],
        "items": items,
        "failed": failed,
    }
    if args.dry_run:
        return {"dryRun": True, "folderExists": os.path.isdir(folder), **manifest}
    ensure_ignored(root)
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "manifest.json"), "w", encoding="utf-8") as handle:
        json.dump(manifest, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    return manifest


def parser() -> argparse.ArgumentParser:
    root = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = root.add_subparsers(dest="command", required=True)

    lookup = commands.add_parser("lookup", help="게임 CSV 에서 id·이름·관계를 찾는다")
    lookup.add_argument("kind", choices=sorted(LOOKUPS))
    lookup.add_argument("query", help="브롤스타즈 id 또는 이름(영어·한국어). mode 는 공식 modeId 도 된다")
    lookup.add_argument("--refresh", action="store_true", help="캐시를 버리고 다시 받는다")

    own = commands.add_parser("registered", help="우리 공개 API 에 등록된 값과 빈 이름을 본다")
    own.add_argument("kind", choices=["brawlers", "brawler", "rotation", "event", "events", "image"])
    own.add_argument(
        "query",
        nargs="*",
        help="brawler·event 는 id, events 는 맵 이름의 일부, image 는 종류와 id(예: gadget 23001498)",
    )

    kit = commands.add_parser("fankit", help="팬 키트에서 이미지 후보를 찾는다")
    kit.add_argument("--q", help="검색어(파일 제목에 들어 있는 말)")
    kit.add_argument("--type", help='Asset Type 필터 값. 예: "Brawler Portraits", Gadgets, "Star Powers", Hypercharge, Gears')
    kit.add_argument("--brawler", help="Brawler 필터 값. 예: Vince")
    kit.add_argument("--limit", type=int, default=50)
    kit.add_argument("--all", action="store_true", help="영상 등 이미지가 아닌 것도 보인다")
    kit.add_argument("--refresh", action="store_true")

    cdn = commands.add_parser("brawlify", help="Brawlify CDN 주소를 만들고 파일이 있는지 본다")
    cdn.add_argument("kind", choices=sorted(BRAWLIFY_PATHS))
    cdn.add_argument("id", type=int, help="브롤스타즈 id. eventMode 는 공식 modeId")
    cdn.add_argument("--badge-tier", type=int, help="brawlerPrestigeBadge 단계(0~13)")

    get = commands.add_parser("fetch", help="확인받은 계획대로 내려받고 manifest.json 을 쓴다")
    get.add_argument("plan", help="계획 JSON 파일. 형식은 references/sources.md")
    get.add_argument("--out", help="결과물의 뿌리 폴더. 기본은 메인 체크아웃 루트의 .assets")
    get.add_argument("--dry-run", action="store_true", help="받지 않고 받을 것과 둘 곳만 보인다")
    get.add_argument(
        "--resume",
        action="store_true",
        help="묶음을 이어 받는다. 같은 slug 의 폴더를 잇고, 있는 파일은 다시 받지 않고(그림이 아닌 채 남은 파일은 다시 받는다), "
        "실패한 항목은 failed 에 적고 넘어간다",
    )

    bulk = commands.add_parser("plan", help="Brawlify 에서 id 로 받는 종류의 묶음 계획을 만든다")
    bulk.add_argument("kind", choices=sorted(BRAWLIFY_PATHS))
    bulk.add_argument("--slug", required=True, help="결과물 폴더 이름에 쓸 말(영문 소문자·숫자·하이픈)")
    bulk.add_argument("--admin", help="프레스티지 배지 미등록 목록을 읽을 관리자 API. 기본 http://localhost:8080")
    bulk.add_argument("--brawler-id", type=int, help="프레스티지 배지 계획을 이 브롤러의 미등록 단계로 제한한다")
    bulk.add_argument("--ids", nargs="+", type=int, help="받을 id 들")
    bulk.add_argument("--first", type=int, help="범위의 첫 id")
    bulk.add_argument("--last", type=int, help="범위의 끝 id(포함)")
    bulk.add_argument("--out", help="계획 파일 경로. 기본은 시스템 임시 폴더의 asset-collect-plan-<slug>.json")
    return root


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    try:
        if args.command == "lookup":
            result = LOOKUPS[args.kind](GameData(args.refresh), args.query)
        elif args.command == "registered":
            result = registered(args.kind, args.query)
        elif args.command == "fankit":
            result = fankit(args)
        elif args.command == "brawlify":
            result = brawlify(args.kind, args.id, args.badge_tier)
        elif args.command == "plan":
            result = plan(args)
        else:
            result = fetch(args)
    except Failure as failure:
        print(f"실패: {failure}", file=sys.stderr)
        return EXIT_FAILED
    emit(result)
    if args.command == "fetch" and result.get("failed"):
        return EXIT_INCOMPLETE
    if args.command == "plan" and result.get("unchecked"):
        return EXIT_INCOMPLETE
    return EXIT_NOT_FOUND if result.get("found") is False else 0


if __name__ == "__main__":
    sys.exit(main())
