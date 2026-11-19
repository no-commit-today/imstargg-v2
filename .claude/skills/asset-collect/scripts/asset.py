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

BRAWLAPI = "https://api.brawlapi.com"
BRAWLIFY_CDN = "https://cdn.brawlify.com"
FANKIT = "https://fankit.supercell.com"
FANKIT_DOCUMENT_ID = 324  # 팬 키트의 Brawl Stars "Game Assets" 문서
FANKIT_CDN_HOST = "media.ffycdn.net"
OWN_API = "https://api.imstargg.com"
OWN_CDN = "https://cdn.imstargg.com"

USER_AGENT = "Mozilla/5.0 (asset-collect)"
CACHE_SECONDS = 6 * 60 * 60
MODE_ID_OFFSET = 48_000_000  # 게임 CSV·Brawlify 의 모드 id = 공식 modeId + 이 값

# 종류 -> (스토리지 키 틀, 이미지 유형, 메시지 유형). 표기는 코드의 것을 그대로 쓴다.
KINDS = {
    "brawler": ("brawler/portrait/{id}", "BRAWLER_PORTRAIT", "BRAWLER_NAME"),
    "gadget": ("gadget/{id}", "GADGET", "GADGET_NAME"),
    "starPower": ("starpower/{id}", "STARPOWER", "STARPOWER_NAME"),
    "hyperCharge": ("hypercharge/{id}", "HYPERCHARGE", "HYPERCHARGE_NAME"),
    "gear": ("gear/{id}", "GEAR", "GEAR_NAME"),
    "eventMode": ("event/mode/icon/{id}", "BATTLE_EVENT_MODE_ICON", "BATTLE_EVENT_MODE_NAME"),
    "buffyGadget": ("brawler/buffy_gadget/{id}", "BUFFY_GADGET", None),
    "buffyStarPower": ("brawler/buffy_starpower/{id}", "BUFFY_STAR_POWER", None),
    "buffyHyperCharge": ("brawler/buffy_hypercharge/{id}", "BUFFY_HYPER_CHARGE", None),
    "event": (None, None, "BATTLE_EVENT_NAME"),  # 이름만 있다
    "eventMap": ("event/map/{id}", None, None),  # 이미지 유형이 아직 없다
    "playerIcon": ("player/icon/{id}", "PLAYER_ICON", None),
    "clubBadge": ("club/badge/{id}", "CLUB_BADGE", None),
}

# 게임 CSV cards 의 MetaType -> 종류
CARD_KINDS = {
    4: "starPower",
    5: "gadget",
    6: "hyperCharge",
    13: "buffyGadget",
    15: "buffyStarPower",
    16: "buffyHyperCharge",
}

# 종류 -> Brawlify CDN 경로 틀. 하이퍼차지와 버피는 폴더가 없다.
BRAWLIFY_PATHS = {
    "brawler": "brawlers/portraits/{id}.png",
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
    """사용자에게 그대로 보여 줄 실패."""


def emit(value) -> None:
    print(json.dumps(value, ensure_ascii=False, indent=2))


# --- HTTP ---------------------------------------------------------------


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


# --- 게임 CSV -------------------------------------------------------------


class GameData:
    """BrawlAPI 가 JSON 으로 바꿔 주는 게임 CSV. 필요한 표만 받아 캐시한다."""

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
        """TID 의 영어·한국어 문자열. 출처의 표기를 그대로 돌려준다."""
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
        return not_found(game, "brawler", query, candidates(game, brawlers, query))
    row = matches[0]
    items = []
    for card in game.table("csv_logic/cards").values():
        kind = CARD_KINDS.get(card.get("MetaType"))
        if card.get("Target") != row["Name"] or not kind or card.get("Disabled"):
            continue
        # 버피 이미지는 브롤러 id 로 저장한다.
        item_id = row["id"] if kind.startswith("buffy") else card["id"]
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
            kind = CARD_KINDS.get(card.get("MetaType"))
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
        return not_found(game, "mode", query, candidates(game, modes, query, lambda row: row["id"] - MODE_ID_OFFSET))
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
        return not_found(game, "event", query, candidates(game, locations, query))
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


def candidates(game: GameData, rows: list, query: str, to_id=lambda row: row["id"]) -> list:
    """이름의 일부만 맞는 행. 이름 검색은 전체가 같아야 맞으므로, 못 찾았을 때 후보로 보여 준다."""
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


# --- 우리 공개 API --------------------------------------------------------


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
    """우리 CDN 에 그 스토리지 키의 파일이 이미 있는지 본다."""
    found = []
    for extension in ("webp", "png"):
        url = f"{OWN_CDN}/{stored_name(kind, brawl_stars_id, extension)}"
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


# --- 팬 키트 --------------------------------------------------------------


def fankit_facets(refresh: bool) -> dict:
    """필터 제목 -> (요청 키, 값 목록). 키가 바뀌어도 제목으로 찾는다."""
    raw = get_json(f"{FANKIT}/api/facette/list/{FANKIT_DOCUMENT_ID}", cache=True, refresh=refresh)
    return {
        facet.get("title"): (facet.get("key"), [item.get("value") for item in facet.get("items") or []])
        for facet in raw.get("facettes") or []
    }


def facet_value(facets: dict, title: str, wanted: str) -> tuple[str, str]:
    if title not in facets:
        raise Failure(f"팬 키트에 '{title}' 필터가 없다. references/sources.md 의 화면 절차로 찾는다.")
    key, values = facets[title]
    for value in values:
        if normalized(value) == normalized(wanted):
            return key, value
    near = difflib.get_close_matches(wanted, values, n=5, cutoff=0.4)
    raise Failure(f"'{title}' 필터에 '{wanted}' 가 없다. 비슷한 값: {near or values}")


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
        url = f"{FANKIT}/api/assets/search/{FANKIT_DOCUMENT_ID}?" + urllib.parse.urlencode({**params, "page": page})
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
        "hiddenNonImages": hidden,  # 영상 등. --all 로 보인다
        "assets": assets[: args.limit],
    }


# --- Brawlify CDN ---------------------------------------------------------


def brawlify_url(kind: str, brawl_stars_id: int) -> str:
    if kind not in BRAWLIFY_PATHS:
        raise Failure(f"Brawlify CDN 에는 {kind} 폴더가 없다.")
    csv_id = brawl_stars_id + (MODE_ID_OFFSET if brawl_stars_id < MODE_ID_OFFSET else 0)
    return f"{BRAWLIFY_CDN}/" + BRAWLIFY_PATHS[kind].format(id=brawl_stars_id, csv_id=csv_id)


def brawlify(kind: str, brawl_stars_id: int) -> dict:
    url = brawlify_url(kind, brawl_stars_id)
    status, headers, _ = http(url, method="HEAD")
    lowered = {key.lower(): value for key, value in headers.items()}
    return {
        "source": "brawlify",
        "kind": kind,
        "brawlStarsId": brawl_stars_id,
        "url": url,
        "exists": status == 200,
        "status": status,
        "bytes": int(lowered["content-length"]) if status == 200 and lowered.get("content-length") else None,
    }


# --- 묶음 계획 -----------------------------------------------------------

MAP_REVIEW = "게임 화면과 대조하지 않음"  # 맵 이미지에는 늘 붙인다(references/sources.md 5장)
PLAN_LIMIT = 5000  # 한 계획에 담는 id 수의 상한. 범위를 잘못 적어 요청이 끝없이 나가는 것을 막는다
PLAN_ATTEMPTS = 3  # id 하나를 확인하는 횟수. 일시 오류(429·5xx·시간 초과)를 "없는 id" 로 적지 않으려는 것이다
PLAN_RETRY_SECONDS = 1.0


def brawlify_checked(kind: str, brawl_stars_id: int) -> tuple[dict | None, str | None]:
    """(brawlify() 의 결과, 확인하지 못한 까닭). 있음(200)·없음(404)이 아니면 몇 번 다시 본다."""
    reason = None
    for attempt in range(PLAN_ATTEMPTS):
        if attempt:
            time.sleep(PLAN_RETRY_SECONDS * attempt)
        try:
            found = brawlify(kind, brawl_stars_id)
        except Failure as failure:
            reason = str(failure)
            continue
        if found["status"] in (200, 404):
            return found, None
        reason = f"응답 {found['status']}"
    return None, reason


def plan(args) -> dict:
    """Brawlify 에서 id 로 받는 종류의 묶음 계획을 만든다.

    없는 id(404)와 확인하지 못한 id(그 밖의 응답·요청 실패)는 항목에서 빼고 notes 에 따로 적는다.
    """
    brawlify_url(args.kind, 0)  # Brawlify 에 폴더가 없는 종류면 여기서 실패한다
    slug = normalized_slug(args.slug)
    has_range = args.first is not None or args.last is not None
    if bool(args.ids) == has_range:
        raise Failure("--ids 와 범위(--first, --last) 가운데 하나만 준다.")
    if has_range and (args.first is None or args.last is None or args.first > args.last):
        raise Failure("범위는 --first 와 --last 를 함께 주고 --first 가 --last 보다 크지 않아야 한다.")
    count = len(args.ids) if args.ids else args.last - args.first + 1
    if count > PLAN_LIMIT:
        raise Failure(f"id 가 {count}개다. 한 계획에는 {PLAN_LIMIT}개까지 담는다. 범위를 나눈다.")
    ids = list(args.ids) if args.ids else list(range(args.first, args.last + 1))
    items, missing, unchecked, total = [], [], [], 0
    for brawl_stars_id in ids:
        found, reason = brawlify_checked(args.kind, brawl_stars_id)
        if found is None:
            unchecked.append({"brawlStarsId": brawl_stars_id, "reason": reason})
            continue
        if not found["exists"]:
            missing.append(brawl_stars_id)
            continue
        item = {
            "kind": args.kind,
            "brawlStarsId": brawl_stars_id,
            "image": {"source": "brawlify", "url": found["url"]},
        }
        if args.kind == "eventMap":
            item["review"] = [MAP_REVIEW]
        items.append(item)
        total += found["bytes"] or 0
    notes = []
    if missing:
        notes.append(f"Brawlify 에 없는 id: {', '.join(str(value) for value in missing)}")
    if unchecked:
        # 없는 것과 섞지 않는다. 이 id 들은 있을 수도 있다.
        listed = ", ".join(str(entry["brawlStarsId"]) for entry in unchecked)
        notes.append(f"확인하지 못한 id: {listed} (plan 을 다시 돌려 확인한다)")
    path = args.out or os.path.join(tempfile.gettempdir(), f"asset-collect-plan-{slug}.json")
    with open(path, "w", encoding="utf-8") as handle:
        json.dump({"slug": slug, "items": items, "notes": notes}, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    # 묶음은 항목이 많아 fetch --dry-run 의 표 대신 이 요약으로 확인받는다.
    return {
        "plan": path,
        "kind": args.kind,
        "slug": slug,
        "count": len(items),
        "bytes": total,
        "missing": missing,
        "unchecked": unchecked,  # 있는지 확인하지 못한 id. 비어 있지 않으면 종료 코드가 2 다
    }


# --- 내려받기 -------------------------------------------------------------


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
    """파일의 머리만 받아 형식·가로·세로·전체 바이트 수를 본다. 못 보면 빈 값이다."""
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


def stored_name(kind: str, brawl_stars_id: int, extension: str) -> str:
    if kind not in KINDS:
        raise Failure(f"모르는 종류: {kind}. 쓸 수 있는 종류: {sorted(KINDS)}")
    template = KINDS[kind][0]
    if template is None:
        raise Failure(f"{kind} 는 이름만 있는 종류라 이미지를 둘 수 없다.")
    return f"{template.format(id=brawl_stars_id)}.{extension}"


def download_url(image: dict) -> tuple[str, str | None]:
    """(실제로 받을 주소, 정해진 확장자). 팬 키트는 webp·원본 크기로, Brawlify 는 png 그대로 받는다."""
    parsed = urllib.parse.urlparse(image["url"])
    if parsed.scheme != "https":
        raise Failure(f"https 가 아닌 주소: {image['url']}")
    if parsed.hostname not in ALLOWED_HOSTS and not image.get("allowOtherHost"):
        raise Failure(
            f"허용 목록에 없는 호스트: {parsed.hostname}. 공식 이미지이고 사용자가 동의했으면 "
            "image.allowOtherHost 를 true 로 적는다."
        )
    if parsed.hostname == FANKIT_CDN_HOST:
        return urllib.parse.urlunparse(parsed._replace(query="format=webp")), "webp"
    if parsed.hostname == BRAWLIFY_CDN_HOST:
        return image["url"], "png"
    return image["url"], None


def accept_header(fixed_extension: str | None) -> str:
    """받을 때 보내는 Accept. png 로 받을 곳에는 webp 를 받겠다고 하지 않는다.

    Brawlify 의 CDN 은 webp 를 받겠다고 하면 png 를 손실 압축 webp 로 바꿔 준다(더 작을 때만).
    """
    return "image/png" if fixed_extension == "png" else "image/webp,image/png,image/*"


def output_root(explicit: str | None) -> str:
    if explicit or os.environ.get("ASSET_COLLECT_OUT"):
        return os.path.abspath(explicit or os.environ["ASSET_COLLECT_OUT"])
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
    # 워크트리에서도 메인 체크아웃의 폴더를 쓴다. 워크트리가 지워져도 남는다.
    return os.path.join(os.path.dirname(common), ".assets")


def ensure_ignored(root: str) -> None:
    """결과물 폴더가 어느 브랜치에서도 커밋되지 않게, 폴더 스스로 git 에서 빠지게 한다."""
    os.makedirs(root, exist_ok=True)
    marker = os.path.join(root, ".gitignore")
    if not os.path.exists(marker):
        with open(marker, "w", encoding="utf-8") as handle:
            handle.write("*\n")


def normalized_slug(value) -> str:
    """결과물 폴더와 계획 파일 이름에 쓰는 slug. 영문 소문자·숫자·하이픈만 남긴다."""
    slug = re.sub(r"[^0-9a-z-]", "-", str(value or "").lower()).strip("-")
    if not slug:
        raise Failure("slug 가 없다(영문 소문자·숫자·하이픈).")
    return slug


RESUME_EXTENSIONS = ("png", "webp", "jpg")


def resume_folder(root: str, slug: str) -> str | None:
    """같은 slug 로 받던 결과물 폴더 가운데 가장 최근 것. 날짜가 바뀌어도 그 폴더를 잇는다."""
    if not os.path.isdir(root):
        return None
    pattern = re.compile(rf"\d{{4}}-\d{{2}}-\d{{2}}-{re.escape(slug)}")
    names = [name for name in os.listdir(root) if pattern.fullmatch(name) and os.path.isdir(os.path.join(root, name))]
    return os.path.join(root, max(names)) if names else None


def existing_file(folder: str, kind: str, brawl_stars_id: int, fixed_extension: str | None) -> str | None:
    """이어 받을 때, 결과물 폴더에 이미 받아 둔 파일."""
    for extension in (fixed_extension,) if fixed_extension else RESUME_EXTENSIONS:
        path = os.path.join(folder, stored_name(kind, brawl_stars_id, extension))
        if os.path.isfile(path):
            return path
    return None


def expected_format(data: bytes, fixed_extension: str | None) -> str | None:
    """그림이고 정해진 확장자와 맞으면 그 형식, 아니면 None."""
    found = image_format(data)
    return found if found and fixed_extension in (None, found) else None


def write_file(path: str, data: bytes) -> None:
    """임시 이름으로 다 쓴 뒤 제 이름으로 바꾼다. 쓰다가 죽어도 제 이름의 파일은 끊긴 채로 남지 않는다."""
    partial = f"{path}.part"
    with open(partial, "wb") as handle:
        handle.write(data)
    os.replace(partial, path)


def fetch(args) -> dict:
    with open(args.plan, encoding="utf-8") as handle:
        plan = json.load(handle)
    slug = normalized_slug(plan.get("slug"))
    root = output_root(args.out)
    # --resume: 묶음을 이어 받는다. 같은 slug 의 폴더를 잇고, 있는 파일은 다시 받지 않고, 실패한 항목은 적고 넘어간다.
    # 파일은 임시 이름(.part)으로 쓴 뒤 이름을 바꾸므로, 제 이름으로 남은 파일은 다 받은 것이다.
    resume = getattr(args, "resume", False)
    folder = (resume_folder(root, slug) if resume else None) or os.path.join(
        root, f"{datetime.date.today().isoformat()}-{slug}"
    )
    items, failed = [], []
    for item in plan.get("items") or []:
        kind, brawl_stars_id = item.get("kind"), item.get("brawlStarsId")
        if kind not in KINDS or not isinstance(brawl_stars_id, int):
            raise Failure(f"kind 와 brawlStarsId(정수)가 필요하다: {item}")
        _, image_type, message_type = KINDS[kind]
        entry = {
            "kind": kind,
            "brawlStarsId": brawl_stars_id,
            "messageType": message_type,
            "names": item.get("names") or {},
            "nameSources": item.get("nameSources") or {},
            "review": item.get("review") or [],
        }
        image = item.get("image")
        if image:
            # image.file 이 있으면 이미 받아 둔 파일(화면의 Export 등)을 옮겨 적기만 한다.
            local = image.get("file")
            url, fixed_extension = (None, None) if local else download_url(image)
            record = {
                "imageType": image_type,
                "source": image.get("source"),
                "sourceUrl": image.get("url"),
                "sourceTitle": image.get("title"),
                "downloadUrl": url,
                "importedFrom": local,
            }
            if args.dry_run:
                seen = probe(url) if url else {}
                extension = fixed_extension or seen.get("format") or "<확장자>"
                record["storedName"] = stored_name(kind, brawl_stars_id, extension)
                record["format"] = None if extension.startswith("<") else extension
                # 받기 전이라 알 수 있는 만큼만 적는다. 계획에 적어 준 크기가 있으면 그것을 쓴다.
                record["width"] = seen.get("width") or image.get("width")
                record["height"] = seen.get("height") or image.get("height")
                record["bytes"] = seen.get("bytes")
            else:
                kept = existing_file(folder, kind, brawl_stars_id, fixed_extension) if resume and not local else None
                try:
                    data = None
                    if local or kept:
                        with open(local or kept, "rb") as handle:
                            data = handle.read()
                    if kept and expected_format(data, fixed_extension) is None:
                        # 그림이 아닌 채로 남은 파일(빈 파일, 오류 쪽 등)은 믿지 않는다. 지우고 다시 받는다.
                        os.remove(kept)
                        kept, data = None, None
                    if data is None:
                        status, _, data = http(url, accept=accept_header(fixed_extension))
                        if status != 200:
                            raise Failure(f"응답 {status}: {url}")
                    extension = expected_format(data, fixed_extension)
                    if extension is None:
                        raise Failure(f"예상과 다른 형식({image_format(data)}): {local or kept or url}")
                except Failure as failure:
                    if not resume or local:
                        raise
                    failed.append({"kind": kind, "brawlStarsId": brawl_stars_id, "url": url, "reason": str(failure)})
                    continue
                name = stored_name(kind, brawl_stars_id, extension)
                path = os.path.join(folder, name)
                if path != kept:
                    ensure_ignored(root)
                    os.makedirs(os.path.dirname(path), exist_ok=True)
                    write_file(path, data)
                size = image_size(data)
                record.update(
                    storedName=name,
                    file=path,
                    format=extension,
                    bytes=len(data),
                    width=size[0] if size else None,
                    height=size[1] if size else None,
                    sha256=hashlib.sha256(data).hexdigest(),
                )
            entry["image"] = record
        items.append(entry)
    manifest = {
        "slug": slug,
        "collectedOn": datetime.date.today().isoformat(),
        "folder": folder,
        "notes": plan.get("notes") or [],  # id 가 없어 항목으로 담지 못한 것
        "items": items,
        "failed": failed,  # --resume 에서 받지 못해 건너뛴 것. 같은 명령을 다시 돌리면 이것만 다시 받는다
    }
    if args.dry_run:
        # 같은 날짜·slug 로 받은 것이 있으면 같은 이름의 파일과 manifest 를 덮어쓴다.
        return {"dryRun": True, "folderExists": os.path.isdir(folder), **manifest}
    ensure_ignored(root)
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "manifest.json"), "w", encoding="utf-8") as handle:
        json.dump(manifest, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    return manifest


# --- 명령줄 ---------------------------------------------------------------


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
            result = brawlify(args.kind, args.id)
        elif args.command == "plan":
            result = plan(args)
        else:
            result = fetch(args)
    except Failure as failure:
        print(f"실패: {failure}", file=sys.stderr)
        return 2
    emit(result)
    if args.command == "fetch" and result.get("failed"):
        return 2  # 받지 못한 항목이 있다. manifest 는 쓰였다
    if args.command == "plan" and result.get("unchecked"):
        return 2  # 확인하지 못한 id 가 있다. 계획 파일은 쓰였다
    return 3 if result.get("found") is False else 0


if __name__ == "__main__":
    sys.exit(main())
