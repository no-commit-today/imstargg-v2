"""브롤러 상세 보드(BrawlerDesktop · BrawlerMobile)와 '이기는 법 — 전체 보기' 대화상자 보드(BrawlerMatchupsDialog)를 만든다.
계획 Task 13, 화면 요약 notes/stage2-brawler-detail.md 1·2·4·5장, Task 9 의 답(결정 기록 14·17·27장).

실행: python3 -I design-mockups/tools/brawler_boards.py
- 값은 콜트의 서비스 통계다(운영 API 를 2026-12-06 에 받음, 사본 notes/api-2026-12-06/colt/). 트로피 1,000+ · 11월 11일 패치.
  - 머리: /v1/statistics/brawler/result(이벤트 없음) 의 콜트 줄.
  - 상대: /v1/statistics/brawler/enemy/result. 전투 2,000 이상에서 콜트 승률이 낮은 5(전체 보기 10) · 높은 5.
  - 2인: /v1/statistics/brawler/pair/result. 전투 2,000 이상에서 승률 높은 5.
  - 3인: /v1/statistics/brawler/trio/result. 전투 300 이상에서 승률 높은 5(이 세션의 기준).
  - 잘 맞는 이벤트: 로테이션 · 경쟁전 맵 이벤트마다 /v1/statistics/brawler/result?eventId= 를 불러 콜트 줄을 모았다(사본 colt/events/).
    전투 2,000 이상에서 승률 높은 5. 전체 대비 = 그 이벤트 승률 − 콜트 전체 승률(보이는 값끼리).
  - 빌드: /v1/brawlers/16000001(아이템 이름 · 그림) + /v1/statistics/brawler/item/ownership?trophyRange=TROPHY_1000_PLUS.
  - 랭킹은 실제 플레이어 이름을 쓰지 않으려고 와이어프레임 예시 값(브롤러킹 …)이다. 아이콘은 서비스 CDN 의 기본 아이콘 넷.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import maps_boards as maps  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
API = ROOT / "notes" / "api-2026-12-06"
COLT_DIR = API / "colt"
ASSETS = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))
RARITY = {"STARTING_BRAWLER": "starting", "RARE": "rare", "SUPER_RARE": "super-rare", "EPIC": "epic",
          "MYTHIC": "mythic", "LEGENDARY": "legendary", "ULTRA_LEGENDARY": "ultra"}
COLT = 16000001


def sync_members_css():
    """시안의 디자인 시스템 사본(bundle.css)은 2026-12-07 판이라 '브롤러가 둘인 행' 규칙이 없다. 원본 DataTable.css 에서 그 규칙만 옮긴다."""
    css = (ROOT.parent / "design-system" / "css" / "DataTable.css").read_text(encoding="utf-8")
    start = css.index("/* 브롤러가 둘인 행")
    desktop = [x for x in css.splitlines() if x.startswith('.isg-table[data-shape="desktop"] .isg-table__member')]
    assert len(desktop) == 3, desktop
    (PROJECT / "ds" / "imstargg" / "components" / "TableMembers.css").write_text(
        css[start:css.index("\n\n", start)] + "\n" + "\n".join(desktop)
        + "\n/* 행 링크가 없는 행은 호버 · 누름에 바탕이 바뀌지 않는다 */\n"
        + ".isg-table__row:not(:has(.isg-table__link)):is(:hover, :active) td { background: none; }\n", encoding="utf-8")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


ALL = load(API / "all-result.json")
BRAWLER = {x["brawler"]["id"]: (x["brawler"]["name"]["ko"], RARITY[x["brawler"]["rarity"]]) for x in ALL["items"]}
_C = [x for x in ALL["items"] if x["brawler"]["id"] == COLT][0]
pct = lambda r: "%.1f" % (r * 100)  # noqa: E731
num = lambda n: "{:,}".format(n)  # noqa: E731
HERO = {"name": "콜트", "meta": "대미지 딜러 · 희귀", "rarity": "rare", "tier": _C["tier"], "score": str(_C["tierScore"]),
        "win": pct(_C["winRate"]) + "%", "pick": pct(_C["pickRate"]) + "%", "star": "스타플레이어 %s%%" % pct(_C["starPlayerRate"]),
        "battles": num(_C["battleCount"]),
        # 밴률은 조절 '구간' ranked 에서만 보인다(결정 기록 70장). 와이어프레임 SPEC 6장의 예시 값(콜트 4.1%), 사본에는 없다
        "ban": "4.1%"}
COLT_WIN = float(pct(_C["winRate"]))


def matchups():
    e = [x for x in load(COLT_DIR / "enemy.json")["content"] if x["battleCount"] >= 2000]
    p = [x for x in load(COLT_DIR / "pair.json")["content"] if x["battleCount"] >= 2000]
    t = [x for x in load(COLT_DIR / "trio.json")["content"] if x["battleCount"] >= 300]
    row = lambda ids, x: (ids, pct(x["winRate"]) + "%", num(x["battleCount"]))  # noqa: E731
    hard = [row([x["enemyBrawler"]["id"]], x) for x in sorted(e, key=lambda x: x["winRate"])[:10]]
    easy = [row([x["enemyBrawler"]["id"]], x) for x in sorted(e, key=lambda x: -x["winRate"])[:5]]
    pair = [row([x["pairBrawler"]["id"]], x) for x in sorted(p, key=lambda x: -x["winRate"])[:5]]
    trio = [row([b["id"] for b in x["pairBrawlers"]], x) for x in sorted(t, key=lambda x: -x["winRate"])[:5]]
    return hard, easy, pair, trio


HARD, EASY, PAIR, TRIO = matchups()


def events():
    meta = {}
    for name in ("rotation.json", "ranked.json"):
        d = load(API / name)
        for x in (d if isinstance(d, list) else d.get("content") or d.get("items") or []):
            e = x.get("event", x)
            prev = meta.get(e["id"], {})
            meta[e["id"]] = {"mode": e["mode"]["id"], "map": e["mapName"]["ko"], "end": x.get("endTime") or prev.get("end")}
    rows = []
    for f in sorted((COLT_DIR / "events").glob("*.json")):
        eid = int(f.stem)
        c = [x for x in load(f)["items"] if x["brawler"]["id"] == COLT]
        if c and c[0]["battleCount"] >= 2000 and eid in meta:
            win = float(pct(c[0]["winRate"]))
            rows.append({"id": eid, **meta[eid], "win": "%.1f%%" % win, "delta": win - COLT_WIN, "battles": num(c[0]["battleCount"]), "w": win})
    return sorted(rows, key=lambda r: -r["w"])[:5]


EVENTS = events()


def build():
    b = load(COLT_DIR / "brawler.json")["items"]
    own = load(COLT_DIR / "items.json")
    rate = {x["itemId"]: x["ownershipRate"] for k in ("gadgets", "starPowers", "hyperCharges", "gears") for x in own[k]}
    brate = {x["buffyType"]: x["ownershipRate"] for x in own["buffies"]}
    item = lambda x: {"id": x["id"], "name": x["name"]["ko"], "img": ASSETS["item"][str(x["id"])], "rate": rate.get(x["id"])}  # noqa: E731
    gears = sorted([item(x) for x in b["gears"] if x["id"] in rate], key=lambda g: -g["rate"])
    buffy = [{"name": "%s 버피" % ko, "img": ASSETS["item"]["buffy_%s-16000001" % key], "rate": brate[typ]}
             for ko, key, typ in (("가젯", "gadget", "GADGET"), ("스타파워", "starpower", "STAR_POWER"), ("하이퍼차지", "hypercharge", "HYPER_CHARGE"))]
    # 묶음 순서는 디자인 시스템 ItemSlots 를 따른다: 가젯 → 스타파워 → 하이퍼차지 → 기어 → 버피(와이어프레임은 버피 → 기어)
    return [("가젯", [item(x) for x in b["gadgets"]], True), ("스타파워", [item(x) for x in b["starPowers"]], True),
            ("하이퍼차지", [item(b["hyperCharge"])], True), ("기어", gears, False), ("버피", buffy, True)]


BUILD = build()

# 랭킹: 와이어프레임 예시(실제 플레이어 이름을 쓰지 않는다). 4행은 아이콘 없음 → 첫 글자
RANKING = [(1, None, "브롤러킹", "새벽 브롤", "2,214", "28000010"), (2, 1, "콜트장인", "브롤 연구소", "2,198", "28000020"),
           (3, -1, "별빛사수", "새벽 원정대", "2,176", "28000030"), (4, 3, "한방총잡이", None, "2,163", None),
           (5, None, "무지개탄", "골든 리그", "2,150", "28000040")]

SVG = ('<svg class="%s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
       'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>')
INFO = '<circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path>'
CHEVRON_DOWN = '<path d="m6 9 6 6 6-6"></path>'
X = '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'
CLOCK = '<circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path>'


def icon(paths, cls="isg-icon"):
    return SVG % (cls, paths)


def portrait(bid, size=""):
    name, rarity = BRAWLER[bid]
    cls = "isg-avatar" + (" isg-avatar--%s" % size if size else "")
    return ('<span class="%s" data-rarity="%s"><span class="isg-avatar__initial" aria-hidden="true">%s</span>'
            '<img class="isg-avatar__img" src="%s" alt=""></span>' % (cls, rarity, name[0], ASSETS["portrait"][str(bid)]))


def select(sr, value):
    return ('<button class="isg-select" type="button" aria-haspopup="listbox" aria-expanded="false">'
            '<span class="isg-sr">%s </span><span class="isg-select__value">%s</span>%s</button>' % (sr, value, icon(CHEVRON_DOWN)))


# ── 머리 ──

def tier_badge():
    t = HERO["tier"]
    return '<span class="isg-tier isg-tier--%s" role="img" aria-label="티어 %s">%s</span>' % (t.lower(), t, t)


def keys(shape):
    cell = lambda label, value, sub=None, cls="isg-keys__value": (  # noqa: E731
        '<div class="isg-keys__cell"><dt class="isg-keys__label">%s</dt><dd class="%s">%s</dd>%s</div>'
        % (label, cls, value, '<dd class="isg-keys__sub">%s</dd>' % sub if sub else ''))
    cells = ''
    if shape == "mobile":
        cells += cell("티어", tier_badge() + '<span class="isg-keys__score">%s점</span>' % HERO["score"],
                      cls="isg-keys__value isg-keys__tier")
    cells += cell("승률", HERO["win"]) + cell("픽률", HERO["pick"], HERO["star"] if shape == "desktop" else None)
    cells += cell("밴률", HERO["ban"]).replace('class="isg-keys__cell"', 'class="isg-keys__cell l-ban"', 1)
    return '<dl class="isg-keys" data-shape="%s">%s</dl>' % (shape, cells)


def hero(shape):
    title = ('<div class="isg-hero__title"><h1 class="isg-hero__name">%s</h1>'
             '<button class="isg-btn isg-btn--icon" type="button" aria-label="%s 정보" aria-haspopup="dialog">%s</button></div>'
             % (HERO["name"], HERO["name"], icon(INFO)))
    tier = ('<div class="isg-hero__tier"><p class="isg-hero__tier-label">티어</p>%s<p class="isg-hero__score">티어 점수 %s</p></div>'
            % (tier_badge(), HERO["score"]))
    return ('<section id="overview" class="isg-hero" data-rarity="%s" data-shape="%s" aria-label="%s">' % (HERO["rarity"], shape, HERO["name"])
            + '<div class="isg-hero__card"><div class="isg-hero__plane"><span class="isg-hero__art"><img src="%s" alt=""></span>' % ASSETS["portrait"][str(COLT)]
            + '<div class="isg-hero__id">%s<p class="isg-hero__meta">%s</p></div></div>%s</div>%s</section>'
            % (title, HERO["meta"], tier, keys("desktop") if shape == "desktop" else ''))


def event_filter(shape):
    # 이벤트 셀렉트는 머리 지표에만 걸려 지표 바로 옆에 따로 둔다(디자인 시스템 BrawlerHero · FilterBar, 2026-12-07 점검 F4).
    # 결정 기록 29장의 한 줄 묶음을 되돌렸다: 한 줄이면 상대 · 조합 표(모든 맵 합산)까지 거르는 것처럼 읽힌다.
    return ('<div class="isg-filterbar" data-shape="%s" role="group" aria-label="지표 거르기">%s</div>'
            % (shape, select("이벤트", "모든 이벤트")))


def filters(shape):
    # 쪽 전체에 걸리는 필터 줄: 티어 구간 → 패치(디자인 시스템 FilterBar). 값만 보이고 이름은 isg-sr.
    return ('<div class="isg-filterbar" data-shape="%s" role="group" aria-label="통계 거르기">%s%s</div>'
            % (shape, select("티어 구간", "{{rangeLabel}}"), select("패치", "11월 11일 패치")))


def toc(shape):
    items = [("overview", "개요"), ("matchups", "이기는 법"), ("maps", "이벤트"), ("build", "빌드")]
    if shape == "desktop":
        items.append(("ranking", "랭킹"))
    return ('<nav class="isg-tabs" data-shape="%s" aria-label="목차">%s</nav>'
            % (shape, "".join('<a class="isg-tabs__tab" href="#%s"%s><span class="isg-tabs__name" data-label="%s">%s</span></a>'
                              % (a, ' aria-current="location"' if i == 0 else '', label, label) for i, (a, label) in enumerate(items))))


# ── 이기는 법 ──

def mtable(rows, head, win_head, shape, label_id, trio=False, bare=False):
    href = "BrawlerDesktop.dc.html" if shape == "desktop" else "BrawlerMobile.dc.html"
    body = []
    for ids, win, battles in rows:
        names = [BRAWLER[i][0] for i in ids]
        if trio:
            # 3인: 갈 곳이 둘이라 행 링크 대신 한 사람마다 [초상 이름] 링크 하나(DataTable README '브롤러가 둘인 행', 결정 기록 72장).
            # bare: 이름은 화면 밖 글자(isg-sr)로 남긴다(사람 제안 2026-12-06 "모바일에서 2인 조합, 3인조합 같은 곳은 이름 없이 이미지만", 결정 기록 32장)
            cell = '<div class="isg-table__members">%s</div>' % "".join(
                '<a class="isg-table__member" href="%s">%s<span class="%s">%s</span></a>'
                % (href, portrait(i), "isg-table__title isg-sr" if bare else "isg-table__title", BRAWLER[i][0]) for i in ids)
        else:
            name = ('<span class="isg-sr">%s</span>' if bare
                    else '<div class="isg-table__name"><span class="isg-table__title">%s</span></div>') % names[0]
            cell = ('<div class="isg-table__who">%s%s</div><a class="isg-table__link" href="%s" aria-label="%s"></a>'
                    % (portrait(ids[0]), name, href, names[0]))
        body.append('<tr class="isg-table__row"><td>%s</td>'
                    '<td class="isg-num"><span class="isg-table__strong">%s</span></td><td class="isg-num">%s</td></tr>'
                    % (cell, win, battles))
    return ('<div class="isg-table-wrap"><table class="isg-table" data-shape="%s" aria-labelledby="%s"><thead><tr>'
            '<th scope="col">%s</th><th class="isg-col-num isg-num" scope="col">%s</th><th class="isg-col-count isg-num" scope="col">전투</th>'
            '</tr></thead><tbody>%s</tbody></table></div>' % (shape, label_id, head, win_head, "".join(body)))


# 승률 열 제목에 주어를 쓴다: 상대 표는 '콜트 승률'(행의 상대가 아니라 콜트의 승률), 조합 표는 '조합 승률'(디자인 시스템 DataTable, 2026-12-07 점검 F3).
# 결정 기록 29장의 '승률' 로 줄인 판단을 되돌렸다. 제목 글자 폭 44px 이 모바일 열(isg-col-num 56, 안쪽 48)에 든다(360 측정).
# 전투 열은 isg-col-count(96)다. 전투 수가 6자리(117,749 · 558,223)라 isg-col-num(56 · 64)에서 칸 끝에 닿았다(사람 지시, 결정 기록 62장, DataTable README).
WIN_ENEMY = "%s 승률" % HERO["name"]
WIN_TEAM = "조합 승률"


def mcard(title, rows, head, win_head, shape, key, trio=False, bare=False):
    tid = "%s-%s" % (shape[0], key)
    return ('<section class="isg-card l-mcard" data-shape="%s" aria-labelledby="%s"><header class="isg-card__head"><h3 id="%s" class="isg-card__title">%s</h3>'
            '<button class="isg-btn isg-btn--text" type="button" aria-haspopup="dialog">전체 보기</button></header>%s</section>'
            % (shape, tid, tid, title, mtable(rows, head, win_head, shape, tid, trio, bare)))


def seg(label, opts, checked):
    return ('<div class="isg-seg" role="radiogroup" aria-label="%s">%s</div>'
            % (label, "".join('<button class="isg-seg__opt" type="button" role="radio" aria-checked="%s">%s</button>'
                              % ("true" if o == checked else "false", o) for o in opts)))


def matchups_section(shape):
    hard = mcard("상대하기 어려운 브롤러", HARD[:5], "상대", WIN_ENEMY, shape, "hard")
    easy = mcard("상대하기 쉬운 브롤러", EASY, "상대", WIN_ENEMY, shape, "easy")
    pair = mcard("함께하면 좋은 브롤러", PAIR, "팀원", WIN_TEAM, shape, "pair")  # 2인은 이름을 둔다(사람 댓글, 결정 기록 35장)
    trio = mcard("함께하면 좋은 3인 조합", TRIO, "팀원", WIN_TEAM, shape, "trio", trio=True, bare=shape == "mobile")
    if shape == "desktop":
        inner = '<div class="l-mgrid">%s%s%s%s</div>' % (hard, easy, pair, trio)
        h = "title-2"
    else:
        # 모바일: 세그먼트로 고른 칸만 보인다. 조합은 조절 '조합'(two|three)으로 3인을 고른 상태를 본다(계획 Task 13, 360 측정)
        inner = ('<div class="l-stack-8">%s%s</div>' % (seg("상대 목록", ["어려운 상대", "쉬운 상대"], "어려운 상대"), hard)
                 + '<div class="l-stack-8 l-combo" data-c="two">%s%s</div>' % (seg("조합 목록", ["2인 조합", "3인 조합"], "2인 조합"), pair)
                 + '<div class="l-stack-8 l-combo" data-c="three">%s%s</div>' % (seg("조합 목록", ["2인 조합", "3인 조합"], "3인 조합"), trio))
        h = "title-section"
    return ('<section id="matchups" class="l-stack-12" aria-labelledby="%s-matchups-title"><h2 id="%s-matchups-title" class="%s l-reset">이기는 법</h2>%s</section>'
            % (shape[0], shape[0], h, inner))


# ── 잘 맞는 이벤트 ──

def chip(end):
    return ('<span class="isg-event__left l-chip">%s%s</span>' % (icon(CLOCK, "isg-icon isg-icon--sm"), maps.left(end))) if end else ''


def signed(d):
    return ("+%.1f%%p" % d) if d > 0.05 else ("−%.1f%%p" % -d if d < -0.05 else "0.0%p")


def events_card(shape):
    href = "MapDesktop.dc.html" if shape == "desktop" else "MapMobile.dc.html"
    rows = EVENTS if shape == "desktop" else EVENTS[:3]
    body = []
    for r in rows:
        mode_name, data_mode = maps.MODE[r["mode"]]
        attr = ' data-mode="%s"' % data_mode if data_mode else ''
        tile = ('<span class="isg-mode isg-mode--tile"%s><span class="isg-mode__tile" aria-hidden="true"><img src="%s" alt=""></span></span>'
                % (attr, ASSETS["mode"][str(r["mode"])]))
        # 남은 시간은 보조 줄 글자다. 맵 그림 위 오버레이 칩(isg-event__left)은 표 행에서 승률보다 먼저 보이고 다크에서 꺼져 보였다(외부 검토 2026-12-06)
        sub = mode_name + (' · %s' % maps.left(r["end"]) if r["end"] else '')
        name = ('<div class="isg-table__name"><span class="isg-table__title">%s</span><span class="isg-table__sub">%s</span></div>' % (r["map"], sub))
        if shape == "desktop":
            cells = '<td class="isg-num"><span class="isg-table__strong">%s</span></td>' % r["win"]
        else:
            # 모바일: 승률 아래 작은 줄에 전체 대비(와이어프레임 모바일). 이 열은 isg-col-count(96) 로 넓힌다
            cells = ('<td class="isg-num"><div class="isg-table__name" style="justify-items: end"><span class="isg-table__strong">%s</span>'
                     '<span class="isg-table__sub" style="color: var(--ink-2)">전체 대비 %s</span></div></td>' % (r["win"], signed(r["delta"])))
        if shape == "desktop":
            cells += '<td class="isg-num" style="color: var(--ink-2)">%s</td><td class="isg-num">%s</td>' % (signed(r["delta"]), r["battles"])
        body.append('<tr class="isg-table__row"><td><div class="isg-table__who">%s%s%s</div><a class="isg-table__link" href="%s" aria-label="%s %s"></a></td>%s</tr>'
                    % (tile, name, '', href, mode_name, r["map"], cells))
    head = '<th scope="col">이벤트</th><th class="%s isg-num" scope="col">승률</th>' % ("isg-col-num" if shape == "desktop" else "isg-col-count")
    if shape == "desktop":
        head += '<th class="isg-col-wide isg-num" scope="col">전체 대비</th><th class="isg-col-count isg-num" scope="col">전투</th>'
    # 목록을 늘리는 '더 보기' 는 카드 안 가운데 보조 버튼 한 모양(점검 F31). 빌드 한 묶음만 펴는 '기어 n개 더 보기' 는 왼쪽 글자 버튼 그대로
    more = ('<div class="l-more"><button class="isg-btn isg-btn--secondary" type="button" aria-expanded="false">이벤트 %d개 더 보기</button></div>' % (len(EVENTS) - 3)
            if shape == "mobile" else '')
    link = '<a class="isg-btn isg-btn--text" href="%s">모든 이벤트</a>' % ("MapsDesktop.dc.html" if shape == "desktop" else "MapsMobile.dc.html")
    return ('<section id="maps" class="isg-card" data-shape="%s" aria-labelledby="%s-maps"><header class="isg-card__head"><h2 id="%s-maps" class="isg-card__title">잘 맞는 이벤트</h2>%s</header>'
            '<div class="isg-table-wrap"><table class="isg-table" data-shape="%s" aria-labelledby="%s-maps"><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>%s</section>'
            % (shape, shape[0], shape[0], link if shape == "desktop" else '', shape, shape[0], head, "".join(body), more))


# ── 빌드 ──

def build_card(shape):
    groups = []
    for title, items, info in BUILD:
        shown = items if shape == "desktop" or title != "기어" else items[:3]
        rows = []
        for it in shown:
            # 빌드 아이템 이름 · 보유율은 행의 주 정보라 두 모양 모두 data · data-strong 13/18(디자인 시스템 1796610436-a93f, 요청 14)
            plain, strong = ("data", "data-strong")
            inner = ('<img class="l-bimg" src="%s" alt=""><span class="%s l-ellipsis">%s</span><span class="%s l-num">%.1f%%</span>'
                     % (it["img"], plain, it["name"], strong, it["rate"] * 100))
            rows.append('<li>%s</li>' % ('<button class="l-brow" type="button" aria-haspopup="dialog">%s</button>' % inner if info
                                         else '<div class="l-brow">%s</div>' % inner))
        more = ('<button class="isg-btn isg-btn--text l-bmore" type="button" aria-expanded="false">기어 %d개 더 보기</button>' % (len(items) - 3)
                if shape == "mobile" and title == "기어" and len(items) > 3 else '')
        gid = "%s-b-%d" % (shape[0], len(groups))
        groups.append('<section class="l-bgroup" aria-labelledby="%s"><div class="l-bgroup__head"><h3 id="%s" class="label l-reset">%s</h3>'
                      '<span class="caption" style="color: var(--ink-3)">보유율</span></div><ul class="l-reset l-blist">%s</ul>%s</section>'
                      % (gid, gid, title, "".join(rows), more))
    bar = ('<div class="isg-filterbar" data-shape="%s" role="group" aria-label="빌드 거르기">%s</div>' % (shape, select("트로피 구간", "브롤러 1,000+")))
    return ('<section id="build" class="isg-card" data-shape="%s" aria-labelledby="%s-build"><header class="isg-card__head"><h2 id="%s-build" class="isg-card__title">빌드</h2>%s</header>'
            '<div class="isg-card__body l-build">%s</div></section>' % (shape, shape[0], shape[0], bar, "".join(groups)))


# ── 랭킹 ──

def ranking_card(shape):
    rows = []
    for rank, move, name, club, trophies, pid in RANKING:
        if move is None:
            mv = '<span class="isg-delta isg-delta--flat"><span aria-hidden="true">–</span><span class="isg-sr">변동 없음</span></span>'
        elif move > 0:
            mv = '<span class="isg-delta isg-delta--up"><span aria-hidden="true">▲ %d</span><span class="isg-sr">%d계단 오름</span></span>' % (move, move)
        else:
            mv = '<span class="isg-delta isg-delta--down"><span aria-hidden="true">▼ %d</span><span class="isg-sr">%d계단 내림</span></span>' % (-move, -move)
        face = ('<span class="isg-avatar isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">%s</span>%s</span>'
                % (name[0], '<img class="isg-avatar__img" src="%s" alt="">' % ASSETS["player"][pid] if pid else ''))
        rows.append('<tr class="isg-table__row"><td class="isg-table__rank isg-col-rank">%d</td><td>%s</td>'
                    '<td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span><span class="isg-table__sub">%s</span></div></div>'
                    '<a class="isg-table__link" href="Player%s.dc.html" aria-label="%s"></a></td><td class="isg-num">%s</td></tr>'
                    % (rank, mv, face, name, club or "클럽 없음", "Desktop" if shape == "desktop" else "Mobile", name, trophies))
    return ('<details id="ranking" class="isg-card isg-card--fold" data-shape="%s"><summary class="isg-card__head"><h2 class="isg-card__title">콜트 랭킹 TOP 5</h2>%s</summary>'
            '<div class="isg-card__body l-stack-12"><div class="l-row-8" style="justify-content: space-between">'
            '<div class="isg-filterbar" data-shape="%s" role="group" aria-label="랭킹 거르기">%s</div><a class="isg-btn isg-btn--text" href="#">전체 랭킹</a></div>'
            '<div class="isg-table-wrap"><table class="isg-table" data-shape="%s" aria-label="콜트 랭킹"><thead><tr><th class="isg-col-rank" scope="col">순위</th>'
            '<th class="isg-col-num" scope="col">변동</th><th scope="col">플레이어</th><th class="isg-col-num isg-num" scope="col">트로피</th></tr></thead>'
            '<tbody>%s</tbody></table></div></div></details>'
            % (shape, icon(CHEVRON_DOWN), shape, select("국가", "글로벌"), shape, "".join(rows)))


# ── 보드 ──

def crumbs():
    return ('<nav aria-label="경로"><ol class="l-row-4 small l-reset" style="list-style: none; padding: 0; color: var(--ink-2)">'
            '<li><a href="MetaDesktop.dc.html" style="color: var(--ink-2)">브롤러</a></li><li aria-hidden="true">›</li>'
            '<li><span aria-current="page" style="color: var(--ink)">콜트</span></li></ol></nav>')


def meta_line(cls):
    return '<p class="%s l-reset" style="color: var(--ink-2)">%s전투 · 최근 업데이트: 2시간 전</p>' % (cls, HERO["battles"])


def desktop():
    return ('<div class="l-page" data-theme="{{theme}}" data-range="{{range}}">\n'
            '  <dc-import name="HeaderDesktop" current="brawlers" hint-size="100%,64px"></dc-import>\n'
            '  <main class="l-main-desktop l-stack-24" style="flex: 1; padding-top: var(--space-24); padding-bottom: var(--space-48)">\n'
            # 머리 → 그 아래 한 줄에 이벤트 셀렉트와 전투 수 · 최근 업데이트(BrawlerHero 1024 이상) → 쪽 필터 줄(티어 구간 · 패치) → 목차
            '    <div class="l-stack-16">' + crumbs()
            + '<div class="l-stack-12">' + hero("desktop") + '<div class="l-row-12">' + event_filter("desktop") + meta_line("small") + '</div></div>'
            + filters("desktop") + toc("desktop") + '</div>\n'
            '    ' + matchups_section("desktop") + '\n'
            '    ' + events_card("desktop") + '\n'
            '    ' + build_card("desktop") + '\n'
            '    ' + ranking_card("desktop") + '\n'
            '  </main>\n'
            '  <dc-import name="FooterDesktop" hint-size="100%,140px"></dc-import>\n'
            '</div>\n')


def mobile():
    return ('<div class="l-page" data-theme="{{theme}}" data-range="{{range}}" data-combo="{{combo}}" data-board="mobile">\n'
            '  <dc-import name="TopBarMobile" mode="sub" title="콜트" hint-size="100%,48px"></dc-import>\n'
            '  <main class="l-main-mobile l-stack-24" style="flex: 1; padding-top: var(--space-16); padding-bottom: var(--space-32)">\n'
            # 머리 카드 → 이벤트 셀렉트 → 지표 띠 → 전투 수 · 최근 업데이트(BrawlerHero 1024 미만) → 쪽 필터 줄(티어 구간 · 패치) → 목차
            '    <div class="l-stack-12">' + hero("mobile") + event_filter("mobile") + keys("mobile") + meta_line("caption")
            + filters("mobile") + toc("mobile") + '</div>\n'
            '    ' + matchups_section("mobile") + '\n'
            '    ' + events_card("mobile") + '\n'
            '    ' + build_card("mobile") + '\n'
            '    ' + ranking_card("mobile") + '\n'
            '  </main>\n'
            '  <dc-import name="FooterMobile" hint-size="100%,324px"></dc-import>\n'
            '  <dc-import name="TabBarMobile" current="brawlers" hint-size="100%,0px"></dc-import>\n'
            '</div>\n')


def dialog():
    tid = "dlg-title"
    return ('<div class="l-page" data-theme="{{theme}}" data-range="{{range}}">\n'
            '  <div class="isg-scrim"><section class="isg-dialog isg-dialog--wide isg-float" data-shape="desktop" role="dialog" aria-modal="true" aria-labelledby="%s">'
            '<header class="isg-dialog__head"><h2 class="isg-dialog__title" id="%s">콜트가 상대하기 어려운 브롤러</h2>'
            '<button class="isg-btn isg-btn--icon" type="button" aria-label="닫기">%s</button></header>'
            '<div class="isg-dialog__body isg-dialog__body--flush" tabindex="0" role="region" aria-labelledby="%s">%s</div></section></div>\n'
            '</div>\n' % (tid, tid, icon(X), tid, mtable(HARD, "상대", WIN_ENEMY, "desktop", tid)))


HEAD = '''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="ds/imstargg/tokens.css">
<link rel="stylesheet" href="ds/imstargg/components/bundle.css">
<link rel="stylesheet" href="ds/imstargg/components/TableMembers.css">
<link rel="stylesheet" href="layout.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
/* 조립 부품(디자인 시스템에 없음, 결정 기록 29장). 값은 토큰만 쓴다 */
.l-ellipsis { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.l-num { font-variant-numeric: tabular-nums; text-align: right; }
/* 이기는 법(데스크탑): 카드 넷을 2열로. 표는 카드 body 밖, 카드 끝까지 닿는다(요약 4장 경우 1) */
.l-mgrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(440px, 1fr)); gap: var(--space-16); }
.l-combo { display: none; }
[data-combo="two"] .l-combo[data-c="two"], [data-combo="three"] .l-combo[data-c="three"] { display: flex; }
/* 잘 맞는 이벤트: 남은 시간 칩(디자인 시스템 EventCard 칩, 어두운 반투명)을 줄 안에 */
/* 남은 시간 칩은 이름 바로 뒤(오른쪽 끝에 두면 승률 열에 붙어 보였다, 외부 검토 2026-12-06) */
.l-chip { position: static; flex: none; gap: var(--space-4); }
.l-more { display: flex; justify-content: center; padding: var(--space-4) var(--space-16) var(--space-12); }
/* 잘 맞는 이벤트: 카드는 다른 카드와 같은 폭, 표(행)는 720 까지. 1440 에서 이름과 승률이 830px 떨어졌다(사람 결정 2026-12-07 '균등 %%', 긴 행 폭 상한 560~720) */
#maps > .isg-table-wrap { max-width: 720px; }
/* 빌드: 묶음(가젯 · 스타파워 · 하이퍼차지 · 기어 · 버피), 행은 아이템 그림 + 이름 + 보유율 */
/* 다섯 묶음: 1024(카드 안쪽 944)에서도 한 줄에 다섯(172 × 5 + 16 × 4 = 924). 210 · 24 는 4 + 1 로 꺾였다(점검 F11) */
.l-build { display: grid; grid-template-columns: repeat(auto-fit, minmax(172px, 1fr)); gap: var(--space-16); }
[data-board="mobile"] .l-build { grid-template-columns: minmax(0, 1fr); gap: var(--space-16); }
.l-bgroup { display: grid; align-content: start; gap: var(--space-4); }
.l-bgroup__head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-8); color: var(--ink-2); }
.l-blist { list-style: none; padding: 0; display: grid; }
.l-brow { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; align-items: center; gap: var(--space-8); width: 100%%; min-height: var(--touch-min);
  padding: var(--space-4) var(--space-8); margin: 0 calc(-1 * var(--space-8)); box-sizing: content-box; border: 0; border-radius: var(--radius-8); background: none; color: var(--ink); font: inherit; text-align: left; }
button.l-brow { cursor: pointer; }
button.l-brow:hover { background: var(--surface-hover); }
[data-board="mobile"] .l-brow { grid-template-columns: 28px minmax(0, 1fr) auto; }
.l-bimg { width: 36px; height: 36px; object-fit: contain; }
[data-board="mobile"] .l-bimg { width: 28px; height: 28px; }
.l-bmore { justify-self: start; margin-left: calc(-1 * var(--space-12)); }
/* 조절 '구간'(밴률 결정 기록 70장): 밴률은 경쟁전 구간에만 값이 있다. 트로피 구간(기본)이면 열 · 펼친 줄 · 칸을 두지 않는다('–' 없음) */
.l-page:not([data-range="ranked"]) .l-ban, .l-page:not([data-range="ranked"]) .isg-table .l-ban { display: none; }
/* 1024 미만 지표 띠에 밴률이 들면 2×2(결정 기록 70장, 와이어프레임 51장). 한 줄 넷은 360 칸 68 에 22px 값 '100.0%%' 85 · '50.3%%' 71 이 들지 않았다 */
.l-page[data-range="ranked"] .isg-keys[data-shape="mobile"] { grid-auto-flow: row; grid-template-columns: repeat(2, minmax(0, 1fr)); }
/* 브롤러 머리 모바일의 색 면(초상 창과 비스듬한 끝만)과 카드 면 위 게임 결 글자는 디자인 시스템 1796535177-27a3 BrawlerHero 다(결정 기록 27 · 35 · 40장) */
</style>
</helmet>
'''

TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["light","dark"],"default":"light"}%s,"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
  renderVals() {
    %s
  }
}
</script>
</body>
</html>
'''

if __name__ == "__main__":
    sync_members_css()
    RANGE = ',"range":{"editor":"enum","options":["trophy","ranked"],"default":"trophy"}'
    RV = "range: this.props.range ?? 'trophy', rangeLabel: (this.props.range ?? 'trophy') === 'ranked' ? '마스터+' : '트로피 1,000+'"
    plain = ("", "return { theme: this.props.theme ?? 'light' };")
    # range: trophy 트로피 1,000+(기본, 밴률 칸 없음) · ranked 마스터+(밴률 칸, 모바일 띠 2×2, 결정 기록 70장)
    ranged = (RANGE, "return { theme: this.props.theme ?? 'light', %s };" % RV)
    combo = (',"combo":{"editor":"enum","options":["two","three"],"default":"two"}' + RANGE,
             "// combo: 모바일 조합 세그먼트에서 3인을 고른 상태(계획 Task 13, 360 측정)\n    "
             "return { theme: this.props.theme ?? 'light', combo: this.props.combo ?? 'two', " + RV + " };")
    for name, fn, title, size, props in (("BrawlerDesktop", desktop, "브롤러 상세 — 데스크탑", (1440, 2900), ranged),
                                         ("BrawlerMobile", mobile, "브롤러 상세 — 모바일", (390, 4300), combo),
                                         ("BrawlerMatchupsDialog", dialog, "이기는 법 — 전체 보기", (1440, 900), plain)):
        (PROJECT / ("%s.dc.html" % name)).write_text(HEAD % title + fn() + TAIL % (props[0], size[0], size[1], props[1]), encoding="utf-8")
        print("%s.dc.html" % name)
    print("hard", [(BRAWLER[i[0]][0], w, b) for i, w, b in HARD[:5]])
    print("trio", [(", ".join(BRAWLER[x][0] for x in i), w, b) for i, w, b in TRIO])
    print("events", [(r["map"], r["win"], signed(r["delta"]), r["battles"], r["end"]) for r in EVENTS])
