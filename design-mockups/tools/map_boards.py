"""이벤트 상세 보드(MapDesktop · MapMobile)를 만든다. 계획 Task 11.

실행: python3 -I design-mockups/tools/map_boards.py
- 이벤트는 브롤볼 · 인기 급증(15001330)이다(Task 10 에서 고른 상세 이벤트). 남은 시간 기준 시각은 maps_boards.REF 와 같다.
- 통계는 운영 API 를 2026-12-06 에 받은 사본(notes/api-2026-12-06/)이다. 트로피 1,000+ · 11월 11일 패치.
  - 표: /v1/statistics/brawler/result?eventId=15001330. 티어 점수순(develop 기본 정렬) 상위 14명.
  - 전체 대비: 이 이벤트 승률 − 같은 조건 모든 이벤트 승률(eventId 없는 같은 API). 보이는 값(소수 한 자리)끼리 뺀다.
  - 함께하면 좋은 브롤러: 이벤트별 짝 API 가 아직 없다(와이어프레임 메모 7). 대신 모든 이벤트의 짝 통계
    (/v1/statistics/brawler/pair/result)에서 전투 2,000 이상인 짝을 승률순으로 셋 골랐다. 보드 메모에 적는다.
- 그림은 서비스 CDN 에서 받아 캔버스 자산으로 올린 것이다(tools/asset_map.json).
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import maps_boards as maps  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
API = ROOT / "notes" / "api-2026-12-06"
ASSETS = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))

EVENT_ID, MODE_ID, MAP_NAME, END = 15001330, 5, "인기 급증", "2026-12-06T08:00:00Z"
PATCH_LABEL = "11월 11일 패치"

# 순위형(쇼다운) 견본(점검 F7). 로테이션의 솔로 쇼다운 · 플라잉 판타지. 순위형 통계는 받아 둔 API 사본이 없어 값은 예시다:
# 와이어프레임 SPEC 6장의 예(쉘리 2.8위 · 불 3.1위 · 에드거 3.2위)를 앞에 두고 나머지를 이었다. 평균 순위 낮은 순(낮을수록 좋다)
RANK_EVENT = (15000959, 6, "플라잉 판타지", "2026-12-06T20:00:00Z")
RANK_ROWS = [("쉘리", "2.8", 41208), ("불", "3.1", 28770), ("에드거", "3.2", 35912), ("프랭크", "3.4", 12405), ("엘 프리모", "3.5", 19863),
             ("크로우", "3.6", 22417), ("버스터", "3.7", 9384), ("앰버", "3.8", 15206), ("스튜", "3.9", 11872), ("대릴", "4.0", 8931)]
# 통계 미지원 모드 견본: 와이프아웃 계열은 통계를 모으지 않는다(와이어프레임 SPEC 5장 '듀얼·와이프아웃 등'). 로테이션의 5대5 클린 아웃
UNSUPPORTED_EVENT = (15000920, 31, "대형 전투 분지", "2026-12-06T12:00:00Z")
# 밴률(결정 기록 70장): 조절 '구간' ranked 에서만 보인다. 경쟁전 구간의 값은 경쟁전 맵에만 있어 이 이벤트(브롤볼 · 인기 급증)의 실제 응답은 비어 있다.
# 자리를 보이려는 예시 값이다(마스터+ 모든 이벤트 값 일부와 지어낸 값). 승률 · 픽률은 그대로 트로피 1,000+ 사본이다.
EXAMPLE_BAN = {'선더 프로그': '62.0%', '빈스': '63.6%', '루': '33.5%', '멜로디': '17.6%', '클랜시': '4.2%', '스타 노바': '5.1%', '게일': '8.6%', '애쉬': '1.3%', '앰버': '2.4%', '행크': '1.2%', '올리': '0.9%', '그리프': '6.3%', '체스터': '10.6%', '타라': '1.8%'}
KIND_NAME = {"result": MAP_NAME, "rank": RANK_EVENT[2], "unsupported": UNSUPPORTED_EVENT[2], "empty": MAP_NAME}

ROLE = {"TANK": "탱커", "DAMAGE_DEALER": "대미지 딜러", "ASSASSIN": "어쌔신", "MARKSMAN": "저격수",
        "ARTILLERY": "투척수", "CONTROLLER": "컨트롤러", "SUPPORT": "서포터"}
RARITY = {"STARTING_BRAWLER": "starting", "RARE": "rare", "SUPER_RARE": "super-rare", "EPIC": "epic",
          "MYTHIC": "mythic", "LEGENDARY": "legendary", "ULTRA_LEGENDARY": "ultra"}
# 역할 아이콘(1단계와 같은 캔버스 자산, 결정 기록 12장)
ROLE_ICON = {"탱커": "/_blob/2aec2dcc7176e7c6055c1f1cb41385b0", "대미지 딜러": "/_blob/3210454e87b2bd2ffdacbfbcbf276ea0",
             "어쌔신": "/_blob/45156f047b25e92e3ea6776cd20e665e", "저격수": "/_blob/7a368df33373dd95fd05a59ec3a300bd",
             "투척수": "/_blob/add3a66c0caac15d45ad314cf98b7445", "컨트롤러": "/_blob/485f8b7c5b6bdb31b892e1a6e7c67ea2",
             "서포터": "/_blob/c3773601747091cb3e2b81221308a286"}

SVG = ('<svg class="%s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
       'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>')
CHEVRON_DOWN = '<path d="m6 9 6 6 6-6"></path>'
CHEVRONS_UP_DOWN = '<path d="m7 15 5 5 5-5"></path><path d="m7 9 5-5 5 5"></path>'
SEARCH_X = '<path d="m13.5 8.5-5 5"></path><path d="m8.5 8.5 5 5"></path><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path>'
BAN = '<circle cx="12" cy="12" r="10"></circle><path d="m4.9 4.9 14.2 14.2"></path>'


def icon(paths, cls="isg-icon"):
    return SVG % (cls, paths)


def pct(x):
    return round(x * 100, 1)


def load_rows():
    event = json.loads((API / "event-result.json").read_text(encoding="utf-8"))
    overall = json.loads((API / "all-result.json").read_text(encoding="utf-8"))
    all_win = {x["brawler"]["id"]: x["winRate"] for x in overall["items"] if x["brawler"]}
    items = sorted((x for x in event["items"] if x["brawler"]), key=lambda x: -x["tierScore"])[:14]
    rows = []
    for rank, x in enumerate(items, 1):
        b = x["brawler"]
        pairs = json.loads((API / "pairs" / ("%d.json" % b["id"])).read_text(encoding="utf-8"))["content"]
        cand = sorted((p for p in pairs if p["pairBrawler"] and p["battleCount"] >= 2000), key=lambda p: -p["winRate"])[:3]
        win, whole = pct(x["winRate"]), pct(all_win[b["id"]])
        delta = round(win - whole, 1)
        rows.append({
            "rank": rank, "id": b["id"], "name": b["name"]["ko"], "role": ROLE[b["role"]], "rarity": RARITY[b["rarity"]],
            "tier": x["tier"], "win": "%.1f%%" % win, "pick": "%.1f%%" % pct(x["pickRate"]),
            # 빼기는 U+2212, 0 은 '±0.0%p'(와이어프레임 스크립트와 같은 꼴)
            "delta": ("+%.1f%%p" % delta) if delta > 0 else ("−%.1f%%p" % -delta) if delta < 0 else "±0.0%p",
            "whole": "%.1f%%" % whole, "games": "{:,}".format(x["battleCount"]),
            "mates": [(p["pairBrawler"]["id"], p["pairBrawler"]["name"]["ko"]) for p in cand],
        })
    return event["totalBattleCount"], rows


def sort_button(label):
    return ('<button class="isg-table__sort" type="button">%s%s%s</button>'
            % (label, icon(CHEVRONS_UP_DOWN, "isg-icon isg-icon--sm isg-table__sort-idle"),
               icon(CHEVRON_DOWN, "isg-icon isg-icon--sm isg-table__sort-on")))


def select(sr, value):
    return ('<button class="isg-select" type="button" aria-haspopup="listbox" aria-expanded="false">'
            '<span class="isg-sr">%s </span><span class="isg-select__value">%s</span>%s</button>' % (sr, value, icon(CHEVRON_DOWN)))


def pins(mates, href, names):
    """함께하면 좋은 브롤러. 데스크탑은 핀만(이름은 aria-label·title), 모바일 펼친 행은 핀 + 이름(결정 기록 6장)."""
    out = []
    for mid, mname in mates:
        face = '<span class="isg-avatar isg-avatar--24 isg-avatar--pin"><img class="isg-avatar__img" src="%s" alt=""></span>' % ASSETS["pin"][str(mid)]
        if names:
            out.append('<a class="isg-table__pin" href="%s">%s%s</a>' % (href, face, mname))
        else:
            out.append('<a class="isg-table__pin" href="%s" aria-label="%s" title="%s">%s</a>' % (href, mname, mname, face))
    return '<span class="isg-table__pins%s">%s</span>' % ("" if names else " isg-table__pins--bare", "".join(out))


def table(shape, rows, href):
    head = ('        <thead>\n          <tr>\n'
            '            <th class="isg-col-rank isg-col-desktop" scope="col">순위</th>\n'
            '            <th class="isg-col-name" scope="col">브롤러</th>\n'
            '            <th class="isg-col-tier" scope="col" aria-sort="descending">%s</th>\n'
            '            <th class="isg-col-num isg-num" scope="col">%s</th>\n'
            '            <th class="isg-col-num isg-num" scope="col">%s</th>\n'
            '            <th class="isg-col-wide isg-num l-ban" scope="col">%s</th>\n'
            '            <th class="isg-col-wide isg-num" scope="col">%s</th>\n'
            '            <th class="isg-col-wide isg-num" scope="col">%s</th>\n'
            '            <th class="isg-col-desktop" scope="col">함께하면 좋은 브롤러</th>\n'
            '            <th class="isg-col-toggle" scope="col"><span class="isg-sr">더 보기</span></th>\n'
            '          </tr>\n        </thead>\n'
            % (sort_button("티어"), sort_button("승률"), sort_button("픽률"), sort_button("밴률"), sort_button("전체 대비"), sort_button("전투")))
    body = []
    prefix = "md" if shape == "desktop" else "mm"
    for r in rows:
        expanded = shape == "mobile" and r["rank"] == 1  # 모바일은 첫 행만 펼쳐 둔다(1단계와 같다)
        detail_id = "%s-%d" % (prefix, r["rank"])
        portrait = ASSETS["portrait"][str(r["id"])]
        body.append(
            '          <tr class="isg-table__row">\n'
            '            <td class="isg-table__rank isg-col-desktop">%d</td>\n' % r["rank"]
            + '            <td>\n'
            '              <div class="isg-table__who"><span class="isg-avatar" data-rarity="%s"><span class="isg-avatar__initial" aria-hidden="true">%s</span>'
            '<img class="isg-avatar__img" src="%s" alt=""></span><div class="isg-table__name"><span class="isg-table__title">%s</span>'
            '<span class="isg-table__sub"><img class="isg-mark isg-table__role" src="%s" alt="%s" title="%s"></span></div></div>\n'
            % (r["rarity"], r["name"][0], portrait, r["name"], ROLE_ICON[r["role"]], r["role"], r["role"])
            + '              <a class="isg-table__link" href="%s" aria-label="%s"></a>\n' % (href, r["name"])
            + '            </td>\n'
            '            <td><span class="isg-tier isg-tier--%s" role="img" aria-label="티어 %s">%s</span></td>\n' % (r["tier"].lower(), r["tier"], r["tier"])
            + '            <td class="isg-num"><span class="isg-table__strong">%s</span></td>\n' % r["win"]
            + '            <td class="isg-num">%s</td>\n' % r["pick"]
            + '            <td class="isg-col-wide isg-num l-ban">%s</td>\n' % EXAMPLE_BAN[r["name"]]
            # 전체 대비: 한 줄 '+4.0%%p'. 전체 승률은 마우스를 올리면 보이는 title 이다(행 링크 위 isg-table__hint). Task 15 에서 와이어프레임의 두 줄 칸과 나란히 묻는다
            + '            <td class="isg-col-wide isg-num"><span class="isg-table__hint" title="전체 승률 %s" style="color: var(--ink-2)">%s</span></td>\n' % (r["whole"], r["delta"])
            + '            <td class="isg-col-wide isg-num">%s</td>\n' % r["games"]
            + '            <td class="isg-col-desktop">%s</td>\n' % pins(r["mates"], href, False)
            + '            <td class="isg-col-toggle"><button class="isg-table__toggle" type="button" aria-label="%s 더 보기" aria-expanded="%s" aria-controls="%s">%s</button></td>\n'
            % (r["name"], "true" if expanded else "false", detail_id, icon(CHEVRON_DOWN))
            + '          </tr>\n'
            '          <tr class="isg-table__detail" id="%s"%s>\n' % (detail_id, "" if expanded else " hidden")
            + '            <td colspan="5">\n'
            '              <dl class="isg-table__dl">\n'
            '                <div class="l-ban"><dt>밴률</dt><dd>%s</dd></div>\n' % EXAMPLE_BAN[r["name"]]
            + '                <div><dt>전체 대비</dt><dd>%s</dd></div>\n' % r["delta"]
            + '                <div><dt>전체 승률</dt><dd>%s</dd></div>\n' % r["whole"]
            + '                <div><dt>전투</dt><dd>%s</dd></div>\n' % r["games"]
            + '                <div class="isg-table__dl-full"><dt>함께하면 좋은 브롤러</dt><dd>%s</dd></div>\n' % pins(r["mates"], href, True)
            + '              </dl>\n'
            '            </td>\n'
            '          </tr>\n')
    return ('    <div class="isg-table-wrap">\n'
            '      <table class="isg-table isg-table--spread" data-shape="%s" aria-labelledby="stats-title">\n' % shape
            + head + '        <tbody>\n' + ''.join(body) + '        </tbody>\n      </table>\n    </div>\n')


def rank_table(shape, href):
    """순위형(쇼다운) 표(점검 F7, 와이어프레임 메모 상세 4 · 모바일 5): '승률' 자리에 평균 순위(낮을수록 좋다), 전투 수만 둔다.
    티어 · 전체 대비 · 함께하면 좋은 브롤러가 없고 펼침도 없다(행이 링크). 열이 적어 1440 에서는 표 폭을 800 까지로 묶는다(랭킹과 같다).
    평균 순위 열은 isg-col-count 다: isg-col-num(1024 미만 56)에는 머리 '평균 순위' 와 정렬 꺾쇠가 들지 않았다."""
    overall = json.loads((API / "all-result.json").read_text(encoding="utf-8"))
    info = {x["brawler"]["name"]["ko"]: x["brawler"] for x in overall["items"] if x["brawler"]}
    body = []
    for rank, (name, avg, games) in enumerate(RANK_ROWS, 1):
        b = info[name]
        role = ROLE[b["role"]]
        body.append('          <tr class="isg-table__row"><td class="isg-table__rank isg-col-desktop">%d</td>'
                    '<td><div class="isg-table__who"><span class="isg-avatar" data-rarity="%s"><span class="isg-avatar__initial" aria-hidden="true">%s</span>'
                    '<img class="isg-avatar__img" src="%s" alt=""></span><div class="isg-table__name"><span class="isg-table__title">%s</span>'
                    '<span class="isg-table__sub"><img class="isg-mark isg-table__role" src="%s" alt="%s" title="%s"></span></div></div>'
                    '<a class="isg-table__link" href="%s" aria-label="%s"></a></td>'
                    '<td class="isg-num"><span class="isg-table__strong">%s위</span></td><td class="isg-num">%s</td></tr>\n'
                    % (rank, RARITY[b["rarity"]], name[0], ASSETS["portrait"][str(b["id"])], name, ROLE_ICON[role], role, role, href, name,
                       avg, "{:,}".format(games)))
    return ('    <div class="isg-table-wrap l-rank-table">\n'
            '      <table class="isg-table" data-shape="%s" aria-labelledby="stats-title">\n' % shape
            + '        <thead><tr><th class="isg-col-rank isg-col-desktop" scope="col">순위</th><th class="isg-col-name" scope="col">브롤러</th>'
            '<th class="isg-col-count isg-num" scope="col" aria-sort="ascending">%s</th><th class="isg-col-count isg-num" scope="col">%s</th></tr></thead>\n'
            % (sort_button("평균 순위"), sort_button("전투"))
            + '        <tbody>\n' + ''.join(body) + '        </tbody>\n      </table>\n    </div>\n')


def state(kind):
    """표 자리의 상태 칸(디자인 시스템 StateView 의 정해진 문구, 점검 F7). 미지원은 버튼 없음, 0건은 '초기화'."""
    if kind == "unsupported":
        return ('    <div class="isg-card"><div class="isg-state" data-kind="unsupported">%s'
                '<p class="isg-state__msg">이 모드는 통계를 제공하지 않아요</p></div></div>\n' % icon(BAN))
    return ('    <div class="isg-card"><div class="isg-state" data-kind="no-result">%s'
            '<p class="isg-state__msg">해당 조건에 통계 데이터가 없어요</p>'
            '<button class="isg-btn isg-btn--secondary" type="button">초기화</button></div></div>\n' % icon(SEARCH_X))


def k(kinds, html):
    """조절 '종류'(result · rank · unsupported · empty) 가운데 kinds 에서만 보이는 조각."""
    return '<div class="l-k %s">%s</div>' % (" ".join("l-k-%s" % x for x in kinds), html)


def hero_list(shape, event=None, key="l"):
    """머리(사람 댓글 2026-12-06 "이벤트 목록 페이지의 카드를 여기에 그대로 쓰고 오른쪽에 빈 공간은 그냥 여백으로", 결정 기록 31장).
    목록의 EventCard 를 그대로(같은 마크업 · 같은 폭 · 같은 칩 표기) 두고 오른쪽은 비워 둔다. 지금 쪽이라 링크가 아니다. h1 은 화면 밖 이름.
    2단계 승인으로 확정했고 비교안 banner · card 는 지웠다(결정 기록 38장)."""
    eid, mid, name, end = event or (EVENT_ID, MODE_ID, MAP_NAME, END)
    card = maps.card(eid, mid, name, "#", end, shape)
    # 여는 <a …href="#"> 를 <div …> 로 바꾸고 닫는 </a> 도 바꾼다. 둘 중 하나만 바뀌면 아래 표가 링크 안으로 빨려 들어간다
    # (2026-12-06 카드 뿌리에 isg-mode · data-mode 가 붙으며 여는 쪽 치환이 빗나가 표가 사라졌다, 결정 기록 47장)
    card, n = re.subn(r'^<a (class="isg-event[^"]*"[^>]*?) href="#">', r'<div \1>', card, count=1)
    assert n == 1 and card.endswith('</a>'), card[:80]
    card = card[:-4] + '</div>'
    board = ' data-board="mobile"' if shape == "mobile" else ''
    return ('<section class="l-hero-list"%s aria-labelledby="map-title-%s">'
            '<h1 id="map-title-%s" class="isg-sr">%s</h1><div class="l-hero-list__card">%s</div></section>' % (board, key, key, name, card))


def filters(shape):
    return ('<div class="isg-filterbar" data-shape="%s" role="group" aria-label="거르기">%s%s</div>'
            % (shape, select("티어 구간", "{{rangeLabel}}"), select("패치", PATCH_LABEL)))


HEAD = '''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="ds/imstargg/tokens.css">
<link rel="stylesheet" href="ds/imstargg/components/bundle.css">
<link rel="stylesheet" href="layout.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
/* 머리(결정 기록 31 · 38장): 목록 카드 그대로. 폭은 목록 격자의 한 칸(1440: 7열, 모바일: 3열)과 같고 오른쪽은 여백이다.
   카드는 디자인 시스템 EventCard 그대로다(1796535177-27a3, 결정 기록 40장) */
/* 목록과 같은 격자(maps_boards.grid)에 카드 하나를 둔다: 모든 폭에서 목록 카드 한 칸 폭이다(1024 는 6열, Task 15 렌더 확인) */
.l-hero-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--space-12); }
.l-hero-list[data-board="mobile"] { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: var(--space-8); }
/* 상세 머리 카드는 폭 152 까지(1024 목록 카드 153 이하, 디자인 시스템 EventCard, 사람 결정 2026-12-07) */
.l-hero-list__card { max-width: 152px; }
/* 바탕 · 칩은 디자인 시스템 EventCard 그대로다(1796534088-3dcd, 결정 기록 39장). 지금 쪽이라 링크가 아니어서 호버 · 누름에도 바뀌지 않게 둔다 */
.l-hero-list .isg-event:hover, .l-hero-list .isg-event:active { background: color-mix(in srgb, var(--mode-bg, var(--surface)) 18%%, var(--surface)); }
/* 조절 '종류'(점검 F7): 결과형(기본) · 순위형 견본 · 통계 미지원 모드 · 조건 0건. 지금 종류의 조각만 보인다 */
.l-k { display: none; }
[data-kind="result"] .l-k-result, [data-kind="rank"] .l-k-rank, [data-kind="unsupported"] .l-k-unsupported, [data-kind="empty"] .l-k-empty { display: contents; }
/* 순위형 표는 열이 넷이라 1440 에서 이름과 숫자가 멀어지지 않게 800 까지(랭킹과 같다) */
.l-rank-table { max-width: 800px; }
/* 조절 '구간'(밴률 결정 기록 70장): 밴률은 경쟁전 구간에만 값이 있다. 트로피 구간(기본)이면 열 · 펼친 줄 · 칸을 두지 않는다('–' 없음) */
.l-page:not([data-range="ranked"]) .l-ban, .l-page:not([data-range="ranked"]) .isg-table .l-ban { display: none; }
</style>
</helmet>
'''

TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["light","dark"],"default":"light"},"kind":{"editor":"enum","options":["result","rank","unsupported","empty"],"default":"result"},"range":{"editor":"enum","options":["trophy","ranked"],"default":"trophy"},"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
  renderVals() {
    // kind: result 결과형(브롤볼 · 인기 급증, 기본) · rank 순위형 견본(솔로 쇼다운, 평균 순위 · 전투) · unsupported 통계 미지원 모드 · empty 조건 0건(점검 F7)
    const kind = this.props.kind ?? 'result';
    const names = %s;
    // range: trophy 트로피 1,000+(기본) · ranked 마스터+(결과형 표에 밴률 열 · 펼친 칸 첫 항목, 값은 예시 — 결정 기록 70장)
    const range = this.props.range ?? 'trophy';
    return { theme: this.props.theme ?? 'light', kind: kind, mapName: names[kind], range: range, rangeLabel: range === 'ranked' ? '마스터+' : '트로피 1,000+' };
  }
}
</script>
</body>
</html>
'''


def board(shape, total, rows):
    meta = "%s전투 · 최근 업데이트: 2시간 전" % "{:,}".format(total)
    rank_meta = "%s전투 · 최근 업데이트: 2시간 전" % "{:,}".format(sum(g for _, _, g in RANK_ROWS))
    href = "BrawlerDesktop.dc.html" if shape == "desktop" else "BrawlerMobile.dc.html"
    # 머리 카드는 종류마다 그 이벤트(결과형 · 0건은 인기 급증, 순위형은 플라잉 판타지, 미지원은 대형 전투 분지)
    heroes = (k(["result", "empty"], hero_list(shape)) + k(["rank"], hero_list(shape, RANK_EVENT, "r"))
              + k(["unsupported"], hero_list(shape, UNSUPPORTED_EVENT, "u")))
    meta_p = ('%s%s' % (k(["result"], '<p class="%s l-reset" style="color: var(--ink-2)">%s</p>' % ("small" if shape == "desktop" else "caption", meta)),
                        k(["rank"], '<p class="%s l-reset" style="color: var(--ink-2)">%s</p>' % ("small" if shape == "desktop" else "caption", rank_meta))))
    # 미지원 모드는 거를 것이 없어 필터 · 메타 줄을 두지 않는다. 0건은 필터를 두고(초기화가 되돌릴 대상) 메타 줄은 뺀다
    stats = (k(["result"], table(shape, rows, href)) + k(["rank"], rank_table(shape, href))
             + k(["unsupported"], state("unsupported")) + k(["empty"], state("empty")))
    if shape == "desktop":
        crumbs = ('<nav aria-label="경로"><ol class="l-row-4 small l-reset" style="list-style: none; padding: 0; color: var(--ink-2)">'
                  '<li><a href="MapsDesktop.dc.html" style="color: var(--ink-2)">이벤트</a></li><li aria-hidden="true">›</li>'
                  '<li><span aria-current="page" style="color: var(--ink)">{{mapName}}</span></li></ol></nav>')
        bar = k(["result", "rank", "empty"], '<div class="l-row-12" style="justify-content: space-between">%s%s</div>' % (filters("desktop"), meta_p))
        return ('<div class="l-page" data-theme="{{theme}}" data-kind="{{kind}}" data-range="{{range}}">\n'
                '  <dc-import name="HeaderDesktop" current="events" hint-size="100%%,64px"></dc-import>\n'
                '  <main class="l-main-desktop l-stack-24" style="flex: 1; padding-top: var(--space-24); padding-bottom: var(--space-48)">\n'
                '    <div class="l-stack-16">%s%s</div>\n' % (crumbs, heroes)
                + '    %s\n' % bar
                + '    <h2 id="stats-title" class="title-3 l-reset">이벤트 통계</h2>\n'
                + stats
                + '  </main>\n'
                '  <dc-import name="FooterDesktop" hint-size="100%,140px"></dc-import>\n'
                '</div>\n')
    bar = k(["result", "rank", "empty"], '<div class="l-stack-8">%s<div style="align-self: flex-end">%s</div></div>' % (filters("mobile"), meta_p))
    return ('<div class="l-page" data-theme="{{theme}}" data-kind="{{kind}}" data-range="{{range}}">\n'
            '  <dc-import name="TopBarMobile" mode="sub" title="{{mapName}}" hint-size="100%,48px"></dc-import>\n'
            + '  <main class="l-main-mobile l-stack-16" style="flex: 1; padding-top: var(--space-16); padding-bottom: var(--space-32)">\n'
            '    %s\n' % heroes
            + '    %s\n' % bar
            + '    <h2 id="stats-title" class="title-section l-reset">이벤트 통계</h2>\n'
            + stats
            + '  </main>\n'
            '  <dc-import name="FooterMobile" hint-size="100%,324px"></dc-import>\n'
            '  <dc-import name="TabBarMobile" current="events" hint-size="100%,0px"></dc-import>\n'
            '</div>\n')


if __name__ == "__main__":
    total, rows = load_rows()
    for name, shape, title, size in (("MapDesktop", "desktop", "이벤트 상세 — 데스크탑", (1440, 1560)),
                                     ("MapMobile", "mobile", "이벤트 상세 — 모바일", (390, 1720))):
        (PROJECT / ("%s.dc.html" % name)).write_text(HEAD % title + board(shape, total, rows) + TAIL % (size + (json.dumps(KIND_NAME, ensure_ascii=False),)), encoding="utf-8")
        print("%s.dc.html" % name)
    for r in rows:
        print(r["rank"], r["name"], r["role"], r["tier"], r["win"], r["delta"], r["pick"], r["games"], [m[1] for m in r["mates"]])
