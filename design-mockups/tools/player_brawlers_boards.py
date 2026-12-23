"""플레이어 브롤러 보드(PlayerBrawlersDesktop · PlayerBrawlersMobile)를 만든다. 계획 Task 14, 화면 요약 notes/stage2-player.md 2·3·4장.

실행: python3 -I design-mockups/tools/player_brawlers_boards.py
- 플레이어·표 값은 와이어프레임 예시다(HelloWorld, 보유 브롤러 16행, 전투 합 679). 이름은 서비스 표기(쉘리·엠즈)다.
- 머리(프로필 · P1 · 탭)는 배틀 보드 생성기(player_boards)의 조각을 그대로 쓴다. 1024 미만의 '많이 쓴 브롤러' 칸은 요청 15 로 뺐다. 두 탭을 오갈 때 머리가 같아야 해서다.
- 아이템 칸은 서비스 값이다(notes/api-2026-12-06/player-brawlers/<번호>.json, /v1/brawlers/<번호>).
  - 어떤 칸이 있는지(하이퍼차지 · 버피 셋)는 서비스를 따른다. 보유 여부는 와이어프레임 예시다.
  - 와이어프레임이 '하이퍼차지 없음'으로 둔 넷(에드거·맨디·불·엠즈)은 서비스에 하이퍼차지가 있어 미보유 칸으로 그린다.
  - 와이어프레임이 '버피 칸 없음'으로 둔 브롤러 가운데 서비스에 버피가 있는 일곱은 미보유 버피 칸 셋을 그린다.
  - 기어는 서비스 목록의 앞 셋이다.
- 조절: 테마, 통계 상태(list · empty · error, 와이어프레임 데스크탑의 '역할 칸 자리의 다른 상태').
- 사람 결정(2026-12-06, 결정 기록 33장): 모바일 행은 펼친 행(질문 A), 정렬은 셀렉트 + 방향 버튼(질문 B). 둘 다 와이어프레임 쪽이라
  비교 조절(row · sort)과 디자인 시스템 쪽 모양은 지웠다.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import player_boards as pb  # noqa: E402
import state_pins  # noqa: E402
import tips  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
ASSETS = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))
_DIR = ROOT / "notes" / "api-2026-12-06" / "player-brawlers"
INFO = {}
for _f in sorted(_DIR.glob("*.json")):
    _b = json.loads(_f.read_text(encoding="utf-8"))
    INFO[_b["brawler"]["name"]["ko"]] = _b

icon = pb.icon
SEARCH = '<path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle>'
X = '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'
CHEVRONS_UP_DOWN = '<path d="m7 15 5 5 5-5"></path><path d="m7 9 5-5 5 5"></path>'
ARROW_DOWN_WIDE_NARROW = ('<path d="m3 16 4 4 4-4"></path><path d="M7 20V4"></path><path d="M11 4h10"></path>'
                          '<path d="M11 8h7"></path><path d="M11 12h4"></path>')
ARROW_UP_NARROW_WIDE = ('<path d="m3 8 4-4 4 4"></path><path d="M7 4v16"></path><path d="M11 12h4"></path>'
                        '<path d="M11 16h7"></path><path d="M11 20h10"></path>')

# ── 데이터 (와이어프레임 PlayerBrawlersDesktop 의 b(…) 16행) ──
Y, N = True, False
# 이름, 전투, 승, 패, 무, 파워, 트로피, 최고, 프레스티지, 가젯, 스타파워, 하이퍼차지, 기어, 버피(가진 종류 g·s·h)
ROWS = [
    ("콜트", 142, 88, 52, 2, 11, 1248, 1310, 2, [Y, Y], [Y, Y], Y, [Y, Y, N], "gs"),
    ("쉘리", 96, 58, 37, 1, 11, 1206, 1252, 2, [Y, Y], [Y, N], Y, [Y, Y, N], "g"),
    ("팸", 81, 47, 33, 1, 11, 1104, 1180, 1, [Y, Y], [Y, Y], Y, [Y, Y, Y], ""),
    ("대릴", 74, 40, 34, 0, 11, 1050, 1092, 1, [Y, N], [Y, Y], Y, [Y, N, N], ""),
    ("파이퍼", 66, 42, 24, 0, 11, 942, 978, 0, [Y, Y], [Y, N], N, [Y, N, N], ""),
    ("브록", 58, 32, 26, 0, 11, 1012, 1066, 1, [Y, Y], [Y, N], N, [Y, Y, N], "s"),
    ("엘 프리모", 52, 26, 25, 1, 11, 986, 1004, 0, [Y, Y], [Y, Y], Y, [Y, Y, N], "gsh"),
    ("게일", 40, 23, 17, 0, 11, 904, 930, 0, [Y, Y], [Y, Y], Y, [Y, Y, N], ""),
    ("바이런", 29, 16, 13, 0, 11, 774, 812, 0, [Y, Y], [Y, N], N, [Y, N, N], ""),
    ("에드거", 21, 9, 12, 0, 9, 815, 842, 0, [Y, N], [N, N], N, [N, N, N], ""),
    ("모티스", 12, 6, 6, 0, 11, 796, 820, 0, [Y, Y], [Y, Y], Y, [Y, Y, N], ""),
    ("맨디", 8, 5, 3, 0, 10, 852, 880, 0, [Y, N], [N, N], N, [Y, N, N], ""),
    ("불", 0, 0, 0, 0, 10, 918, 950, 0, [Y, N], [Y, N], N, [Y, N, N], ""),
    ("스튜", 0, 0, 0, 0, 11, 877, 901, 0, [Y, Y], [Y, Y], Y, [Y, Y, N], ""),
    ("프랭크", 0, 0, 0, 0, 11, 840, 872, 0, [Y, Y], [Y, N], Y, [Y, Y, N], ""),
    ("엠즈", 0, 0, 0, 0, 10, 752, 790, 0, [Y, N], [Y, N], N, [Y, N, N], ""),
]
KEYS = ("name", "games", "w", "l", "d", "power", "trophies", "best", "prestige", "g", "s", "h", "gear", "buffy")
ROWS = [dict(zip(KEYS, r)) for r in ROWS]
# 브롤러 트로피의 상위 N%(플레이어 백분위 API 의 글자 그대로, 결정 기록 69장). 낼 수 없는 브롤러는 응답에 없다(예시는 엠즈).
# 끝의 0 을 채운 값('10.00')을 하나 둔다
PCT = {"콜트": "4.52", "쉘리": "5.31", "팸": "8.07", "대릴": "10.00", "파이퍼": "16.80", "브록": "12.41", "엘 프리모": "13.95",
       "게일": "19.33", "바이런": "31.06", "에드거": "26.72", "모티스": "28.90", "맨디": "23.18", "불": "18.47", "스튜": "21.05",
       "프랭크": "24.36"}

# 역할: 디자인 시스템 순서(RoleFilter · Select). 와이어프레임 보드는 develop 순서였다
ROLE = {"TANK": ("탱커", "tank"), "DAMAGE_DEALER": ("대미지 딜러", "damage"), "ASSASSIN": ("어쌔신", "assassin"),
        "MARKSMAN": ("저격수", "marksmen"), "ARTILLERY": ("투척수", "artillery"), "CONTROLLER": ("컨트롤러", "controller"),
        "SUPPORT": ("서포터", "support")}
ROLE_ORDER = ["TANK", "DAMAGE_DEALER", "ASSASSIN", "MARKSMAN", "ARTILLERY", "CONTROLLER", "SUPPORT"]
RARITY = {"STARTING_BRAWLER": "starting", "RARE": "rare", "SUPER_RARE": "super-rare", "EPIC": "epic",
          "MYTHIC": "mythic", "LEGENDARY": "legendary", "ULTRA_LEGENDARY": "ultra"}


def pct(w, n):
    return "%.1f%%" % (w * 100.0 / n)


def role_cells():
    """역할 칸 값. 행의 역할(서비스)로 더한 값이 와이어프레임 예시와 같아야 한다."""
    total_g = sum(r["games"] for r in ROWS)
    total_w = sum(r["w"] for r in ROWS)
    cells = [("전체", None, pct(total_w, total_g), total_g)]
    for key in ROLE_ORDER:
        rs = [r for r in ROWS if INFO[r["name"]]["brawler"]["role"] == key]
        g = sum(r["games"] for r in rs)
        w = sum(r["w"] for r in rs)
        cells.append((ROLE[key][0], ROLE[key][1], pct(w, g) if g else None, g))
    return cells


ROLE_CELLS = role_cells()
assert [(c[0], c[2], c[3]) for c in ROLE_CELLS] == [
    ("전체", "57.7%", 679), ("탱커", "52.4%", 126), ("대미지 딜러", "61.3%", 238), ("어쌔신", "45.5%", 33),
    ("저격수", "59.8%", 132), ("투척수", None, 0), ("컨트롤러", "57.5%", 40), ("서포터", "57.3%", 110)], ROLE_CELLS


# ── 조각 ──

def none():
    return '<span aria-hidden="true">–</span><span class="isg-sr">기록 없음</span>'


def pct_cell(r):
    """데스크탑 표의 '트로피 상위' 칸. 열 머리가 '상위' 를 말하므로 칸은 '4.52%' 만 둔다. 값이 없으면 표의 다른 열처럼 –."""
    if r["name"] not in PCT:
        return none()
    return '<span class="l-has-pct">%s%%</span><span class="l-no-pct">%s</span>' % (PCT[r["name"]], none())


def select(sr, value):
    return ('<button class="isg-select" type="button" aria-haspopup="listbox" aria-expanded="false">'
            '<span class="isg-sr">%s </span><span class="isg-select__value">%s</span>%s</button>' % (sr, value, icon(pb.CHEVRON_DOWN)))


def sort_button(label):
    return ('<button class="isg-table__sort" type="button">%s%s%s</button>'
            % (label, icon(CHEVRONS_UP_DOWN, "isg-icon isg-icon--sm isg-table__sort-idle"),
               icon(pb.CHEVRON_DOWN, "isg-icon isg-icon--sm isg-table__sort-on")))


def face(name):
    b = INFO[name]["brawler"]
    return ('<span class="isg-avatar" data-rarity="%s"><span class="isg-avatar__initial" aria-hidden="true">%s</span>'
            '<img class="isg-avatar__img" src="%s" alt=""></span>' % (RARITY[b["rarity"]], name[0], ASSETS["portrait"][str(b["id"])]))


def role_icon(name):
    label, key = ROLE[INFO[name]["brawler"]["role"]]
    return '<img class="isg-mark isg-table__role" src="%s" alt="%s" title="%s">' % (ASSETS["role"][key], label, label)


def badge(r):
    """트로피 배지(develop PrestigeBadge): 프레스티지가 있으면 단계 그림 + 숫자, 없으면 250 단위 트로피 단계 그림(예시는 모두 750+ 금)."""
    if r["prestige"]:
        src = ASSETS["front"]["icon_trophy_brawler_prestige_%d" % min(r["prestige"], 3)]
        return ('<span class="l-badge" role="img" aria-label="프레스티지 %d"><img src="%s" alt="">'
                '<span class="label" aria-hidden="true">%d</span></span>' % (r["prestige"], src, r["prestige"]))
    return '<span class="l-badge" aria-hidden="true"><img src="%s" alt=""></span>' % ASSETS["front"]["icon_trophy_brawler_gold"]


KIND = {"gadget": "가젯", "starpower": "스타파워", "hypercharge": "하이퍼차지", "gear": "기어", "buffy": "버피"}
TYPE = {"starpower": "star-power", "hypercharge": "hyper-charge"}  # 디자인 시스템 ItemSlots 의 data-type 이름


def slot(kind, name, src, owned, buffy=False, item_id=None):
    """빌드 칸 하나. 버피가 붙은 보유 칸은 서비스의 버피 상태 그림(buffyStateImageUrl, 테두리가 바뀐 게임 그림)을 쓴다.
    사람 결정 2026-12-06(결정 기록 36장): 디자인 시스템 data-buffy(2px 테두리) 대신 develop 처럼 그림으로 보인다."""
    label = "%s %s %s%s" % (KIND[kind], name, "보유" if owned else "미보유", " · 버피" if buffy else "")
    if buffy:
        src = ASSETS["item"]["buffystate-%d" % item_id]
    return ('<span class="isg-item" data-type="%s" data-owned="%s" role="img" aria-label="%s"><img src="%s" alt=""></span>'
            % (TYPE.get(kind, kind), "true" if owned else "false", label, src))


def build(r, small):
    """빌드 칸 줄(ItemSlots): 가젯 2 · 스타파워 2 · 하이퍼차지 0–1 · 기어 3 · 버피 0–3."""
    it = INFO[r["name"]]["items"]
    bid = INFO[r["name"]]["brawler"]["id"]
    has = set(r["buffy"])
    sep = '<span class="isg-items__sep"></span>'
    groups = [
        "".join(slot("gadget", g["name"]["ko"], ASSETS["item"][str(g["id"])], o, o and "g" in has, g["id"]) for g, o in zip(it["gadgets"], r["g"])),
        "".join(slot("starpower", s["name"]["ko"], ASSETS["item"][str(s["id"])], o, o and "s" in has, s["id"]) for s, o in zip(it["starPowers"], r["s"])),
    ]
    hc = it.get("hyperCharge")
    if hc:
        groups.append(slot("hypercharge", hc["name"]["ko"], ASSETS["item"][str(hc["id"])], r["h"], r["h"] and "h" in has, hc["id"]))
    groups.append("".join(slot("gear", g["name"]["ko"], ASSETS["item"][str(g["id"])], o) for g, o in zip(it["gears"][:3], r["gear"])))
    buffies = it.get("buffies") or {}
    kinds = [(k, c) for k, c in (("gadget", "g"), ("starPower", "s"), ("hyperCharge", "h")) if buffies.get(k)]
    if kinds:
        groups.append("".join(slot("buffy", KIND[k.lower()], ASSETS["item"]["buffy_%s-%d" % (k.lower(), bid)], c in has) for k, c in kinds))
    return '<div class="isg-items%s">%s</div>' % (" isg-items--sm" if small else "", sep.join(groups))


def ordered(state):
    """행 차례. 정렬은 늘 전투 많은 순(같으면 트로피)이고 전투 없는 행은 끝에 둔다. empty · error 는 전투 값이 모두 같아 트로피 높은 순으로 선다."""
    if state == "list":
        return sorted(ROWS, key=lambda r: (r["games"] == 0, -r["games"], -r["trophies"]))
    return sorted(ROWS, key=lambda r: -r["trophies"])


def stat_cells(r, state):
    """(전투, 승률, 승-패-무, 흐림). empty: 이 시즌 기록 없음 → 모두 0 · 흐림. error: 통계를 못 불러옴 → '–'."""
    if state == "error":
        return none(), none(), none(), False
    if state == "empty" or r["games"] == 0:
        return "0", none(), "0-0-0", True
    return pb.num(r["games"]), '<span class="isg-table__strong">%s</span>' % pct(r["w"], r["games"]), "%d-%d-%d" % (r["w"], r["l"], r["d"]), False


def table_desktop(state):
    head = ('<thead><tr><th class="isg-col-name" scope="col">%s</th>'
            '<th class="isg-col-count isg-num" scope="col"%s>%s</th>'
            '<th class="isg-col-num isg-num" scope="col">%s</th>'
            '<th class="isg-col-count isg-num" scope="col"%s>%s</th>'
            # 트로피 상위(백분위): 정렬에 넣지 않아 머리는 글자다
            '<th class="isg-col-num isg-num" scope="col">%s</th>'
            '<th class="isg-col-num isg-num" scope="col">%s</th>'
            '<th class="isg-col-desktop" scope="col">빌드</th></tr></thead>'
            % (sort_button("브롤러"), ' aria-sort="descending"', sort_button("전투"), sort_button("승률"), "", sort_button("트로피"), tips.word("트로피 상위", tips.TOP_BRAWLER), sort_button("파워")))
    rows = []
    for r in ordered(state):
        games, win, _, dim = stat_cells(r, state)
        rows.append(
            '<tr class="isg-table__row"%s><td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span>'
            '<span class="isg-table__sub">%s</span></div></div><a class="isg-table__link" href="BrawlerDesktop.dc.html" aria-label="%s"></a></td>'
            '<td class="isg-num">%s</td><td class="isg-num">%s</td>'
            '<td class="isg-num"><div class="l-tcell"><span class="l-trophy">%s%s</span><span class="caption l-best">최고 %s</span></div></td>'
            '<td class="isg-num">%s</td>'
            '<td class="isg-num">%d</td><td class="isg-col-desktop">%s</td></tr>'
            % (" data-dim" if dim else "", face(r["name"]), r["name"], role_icon(r["name"]), r["name"], games, win,
               badge(r), pb.num(r["trophies"]), pb.num(r["best"]), pct_cell(r), r["power"], build(r, True)))
    return ('<div class="isg-table-wrap"><table class="isg-table isg-table--spread" data-shape="desktop" aria-labelledby="d-owned">%s<tbody>%s</tbody></table></div>'
            % (head, "".join(rows)))


def table_mobile(state):
    head = ('<thead><tr><th scope="col">%s</th><th class="isg-col-num isg-num" scope="col"%s>%s</th>'
            '<th class="isg-col-num isg-num" scope="col">%s</th>'
            '<th class="isg-col-toggle" scope="col"><span class="isg-sr">더 보기</span></th></tr></thead>'
            % (sort_button("브롤러"), ' aria-sort="descending"', sort_button("전투"), sort_button("승률")))
    rows = []
    for r in ordered(state):
        games, win, wld, dim = stat_cells(r, state)
        opened = r["name"] == "콜트"  # 와이어프레임처럼 콜트만 펼쳐 둔다
        did = "m-%s-%d" % (state, ROWS.index(r) + 1)
        rows.append(
            '<tr class="isg-table__row"%s><td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span>'
            # 작은 줄: 360 에서 '파워 11 · 1,248' 이 이름 칸(약 80px)을 넘어 잘려 'P11'(배틀 보드 전투 행과 같은 꼴)로 줄였다
            '<span class="isg-table__sub">%s<span class="isg-table__sub-num isg-table__sub-mobile"><span aria-hidden="true">P%d</span><span class="isg-sr">파워 %d</span> · %s</span></span></div></div>'
            '<a class="isg-table__link" href="BrawlerMobile.dc.html" aria-label="%s"></a></td>'
            '<td class="isg-num">%s</td><td class="isg-num">%s</td>'
            '<td class="isg-col-toggle"><button class="isg-table__toggle" type="button" aria-label="%s 더 보기" aria-expanded="%s" aria-controls="%s">%s</button></td></tr>'
            '<tr class="isg-table__detail" id="%s"%s><td colspan="4"><dl class="isg-table__dl">'
            '<div class="isg-table__dl-full"><dt>빌드</dt><dd>%s</dd></div>'
            '%s'
            '<div><dt>최고 트로피</dt><dd>%s</dd></div>'
            '<div><dt>승-패-무</dt><dd>%s</dd></div>'
            '<div><dt>프레스티지</dt><dd>%s</dd></div></dl></td></tr>'
            % (" data-dim" if dim else "", face(r["name"]), r["name"], role_icon(r["name"]), r["power"], r["power"], pb.num(r["trophies"]), r["name"],
               games, win, r["name"], "true" if opened else "false", did, icon(pb.CHEVRON_DOWN),
               did, "" if opened else " hidden", build(r, False),
               # 펼친 칸의 항목 '트로피 상위': 값이 있을 때만 둔다(없으면 항목째 없다)
               '<div class="l-has-pct"><dt class="l-help">%s</dt><dd>%s%%</dd></div>' % (tips.word("트로피 상위", tips.TOP_BRAWLER, "start"), PCT[r["name"]]) if r["name"] in PCT else "",
               pb.num(r["best"]), wld, badge(r) if r["prestige"] else "0"))
    return ('<div class="isg-table-wrap"><table class="isg-table" data-shape="mobile" aria-labelledby="m-owned">%s<tbody>%s</tbody></table></div>'
            % (head, "".join(rows)))


def roles(shape):
    cells = []
    for i, (name, key, wr, g) in enumerate(ROLE_CELLS):
        pic = '<img class="isg-roles__icon" src="%s" alt="">' % ASSETS["role"][key] if key else ""
        cells.append('<button class="isg-roles__cell" type="button" role="radio" aria-checked="%s">%s<span class="isg-roles__name">%s</span>'
                     '<span class="isg-roles__wr">%s</span><span class="isg-roles__n">%s전투</span></button>'
                     % ("true" if i == 0 else "false", pic, name, wr if wr else none(), pb.num(g)))
    return '<div class="isg-roles" data-shape="%s" role="radiogroup" aria-label="역할">%s</div>' % (shape, "".join(cells))


def stat_area(shape):
    """역할 칸 자리. 통계 상태가 empty · error 이면 그 자리에 StateView 가 선다(와이어프레임 데스크탑 견본, develop 통계 탭 문구)."""
    block = roles(shape)
    if shape == "mobile":
        # 접는 한 줄(디자인 시스템 RoleFilter, 결정 기록 78장): 고른 역할 · 승률 · 전투 수. 칸 묶음은 줄의 안이 아니라 바로 뒤다
        name, _, wr, g = ROLE_CELLS[0]
        block = ('<div class="isg-rolefold" data-shape="mobile"><details class="isg-rolefold__line"><summary><span class="isg-sr">역할 </span><span class="isg-rolefold__name">%s</span><span class="isg-rolefold__wr">%s</span><span class="isg-rolefold__n">%s전투</span>%s</summary></details>%s</div>'
                 % ("전체 역할" if name == "전체" else name, wr, pb.num(g), icon(pb.CHEVRON_DOWN), block))
    return ('<div class="l-stat" data-when="list">%s</div>' % block
            # 다른 화면의 목록 상태처럼 카드 안에 둔다(바탕 위에 바로 놓여 허전했다, 외부 검토 2026-12-06)
            + '<div class="isg-card l-stat" data-when="empty"><div class="isg-state" data-type="empty">%s<p class="isg-state__msg" role="status">이 시즌 통계 데이터가 없어요</p></div></div>' % state_pins.pin("empty")
            + '<div class="isg-card l-stat" data-when="error"><div class="isg-state" data-type="error">%s<p class="isg-state__msg" role="status">통계를 불러오지 못했어요</p>'
              '<button class="isg-btn isg-btn--secondary" type="button">다시 시도</button></div></div>' % state_pins.pin("error"))


def tables(shape):
    fn = table_desktop if shape == "desktop" else table_mobile
    return "".join('<div class="l-stat" data-when="%s">%s</div>' % (s, fn(s)) for s in ("list", "empty", "error"))


def seg(full):
    return ('<div class="isg-seg%s" role="radiogroup" aria-label="전투 유형"><button class="isg-seg__opt" type="button" role="radio" aria-checked="true">트로피전</button>'
            '<button class="isg-seg__opt" type="button" role="radio" aria-checked="false">경쟁전</button></div>' % (" l-seg-full" if full else ""))


def search():
    return ('<label class="isg-search">%s<input class="isg-search__input" type="search" placeholder="브롤러 이름" aria-label="브롤러 이름 검색">'
            '<button class="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기">%s</button></label>' % (icon(SEARCH), icon(X)))


def sort_group():
    """정렬 묶음(디자인 시스템 1796531976-132a FilterBar `isg-filters__sort`, 사람 결정 "셀렉트 + 방향 버튼").
    셀렉트(기본 크기) + 누름 상태 방향 버튼. 눌림이 내림차순이고 그림은 지금 방향이다. 자리는 isg-filters 맨 끝(이름 칸 뒤)."""
    return ('<div class="isg-filters__sort" role="group" aria-label="정렬">%s'
            '<button class="isg-btn isg-btn--icon isg-filters__dir" type="button" aria-label="내림차순" aria-pressed="true" title="내림차순">%s%s</button></div>'
            % (select("정렬", "전투"), icon(ARROW_DOWN_WIDE_NARROW, "isg-icon isg-filters__dir-desc"), icon(ARROW_UP_NARROW_WIDE, "isg-icon isg-filters__dir-asc")))


def filters(shape):
    if shape == "desktop":
        return ('<div class="l-filterline">%s<div class="isg-filters"><div class="isg-filterbar" data-shape="desktop" role="group" aria-label="거르기">%s</div>%s%s</div></div>'
                % (seg(False), select("시즌", "시즌 41"), search(), sort_group()))
    # 시즌은 세그먼트와 한 줄, 이름 칸과 정렬이 다음 한 줄이다(결정 기록 78장)
    return ('<div class="l-segline">%s<div class="isg-filterbar" data-shape="mobile" role="group" aria-label="거르기">%s</div></div><div class="isg-filters l-namesort">%s%s</div>'
            % (seg(True), select("시즌", "시즌 41"), search(), sort_group()))


# ── 보드 ──

def desktop():
    return ('<div class="l-page" data-theme="{{theme}}" data-stat="{{statState}}" data-pct="{{pctState}}" data-rank="{{rankState}}">\n'
            '  <dc-import name="HeaderDesktop" current="none" hint-size="100%,64px"></dc-import>\n'
            '  <main class="l-grow">\n'
            '  ' + pb.profile("desktop") + '\n'
            '  <div class="l-main-desktop l-stack-24" style="padding-top: var(--space-24); padding-bottom: var(--space-48)">\n'
            '    ' + pb.tabs("desktop", "brawlers") + '\n'
            '    <section class="l-stack-16" aria-labelledby="d-owned"><h2 id="d-owned" class="isg-sr">보유 브롤러</h2>\n'
            '      ' + filters("desktop") + '\n'
            '      ' + stat_area("desktop") + '\n'
            '      ' + tables("desktop") + '\n'
            '    </section>\n'
            '  </div>\n'
            '  </main>\n'
            '  <dc-import name="FooterDesktop" hint-size="100%,140px"></dc-import>\n'
            '</div>\n')


def mobile():
    return ('<div class="l-page" data-theme="{{theme}}" data-stat="{{statState}}" data-pct="{{pctState}}" data-rank="{{rankState}}" data-board="mobile">\n'
            '  <dc-import name="TopBarMobile" current="none" hint-size="100%,48px"></dc-import>\n'
            '  <main class="l-grow">\n'
            '  ' + pb.profile("mobile") + '\n'
            '  <div class="l-main-mobile l-stack-16" style="padding-top: var(--space-16); padding-bottom: var(--space-32)">\n'
            '    ' + pb.tabs("mobile", "brawlers") + '\n'
            '    <section class="l-stack-12" aria-labelledby="m-owned"><h2 id="m-owned" class="isg-sr">보유 브롤러</h2>\n'
            '      ' + filters("mobile") + '\n'
            '      ' + stat_area("mobile") + '\n'
            '      ' + tables("mobile") + '\n'
            '    </section>\n'
            '  </div>\n'
            '  </main>\n'
            '  <dc-import name="FooterMobile" hint-size="100%,260px"></dc-import>\n'
            '</div>\n')


CSS_BRAWLERS = '''/* 브롤러 탭(결정 기록 33장). 디자인 시스템에 없는 것만 조립한다 */
/* 필터: 데스크탑 한 줄(세그먼트 · 시즌 줄 · 이름 칸 · 정렬 묶음), 모바일 세그먼트 한 줄 + 시즌 줄 + 이름 칸 · 정렬 묶음 한 줄.
   정렬 묶음의 자리와 모양은 디자인 시스템(isg-filters__sort). 세그먼트를 같은 줄에 두는 것만 조립이다 */
.l-filterline { display: flex; align-items: center; gap: var(--space-12); }
.l-filterline > .isg-filters { flex: 1 1 auto; min-width: 0; }
.l-seg-full { display: flex; width: 100%%; }
.l-seg-full > .isg-seg__opt { flex: 1 1 0; }
.l-segline { display: flex; align-items: center; gap: var(--space-8); }
.l-segline > .isg-seg { flex: 1 1 auto; width: auto; }
.l-segline > .isg-filterbar { flex: none; width: auto; margin: 0; padding: 0; overflow: visible; }
.l-namesort { margin: 0; }
.isg-filters.l-namesort > .isg-search { margin: 0; }
.isg-filters.l-namesort > .isg-filters__sort { margin-right: 0; }
/* 트로피 칸: 배지 + 트로피, 아래 줄 최고 트로피 */
.l-tcell { display: grid; justify-items: end; }
.l-trophy { display: inline-flex; align-items: center; gap: var(--space-4); }
.l-best { color: var(--ink-3); }
.l-badge { display: inline-grid; place-items: center; flex: none; width: 18px; height: 18px; }
.l-badge > * { grid-area: 1 / 1; }
.l-badge > img { width: 100%%; height: 100%%; object-fit: contain; }
.l-badge > span { color: var(--header-ink); text-shadow: 0 1px 2px var(--header-bg); }
/* 통계 상태(조절): 역할 칸 자리와 표 */
.l-stat { display: none; }
[data-stat="list"] .l-stat[data-when="list"], [data-stat="empty"] .l-stat[data-when="empty"], [data-stat="error"] .l-stat[data-when="error"] { display: block; }
[data-stat="empty"] .isg-state.l-stat[data-when="empty"], [data-stat="error"] .isg-state.l-stat[data-when="error"] { display: grid; }
'''

HEAD = pb.HEAD_OPEN + pb.CSS_PROFILE + CSS_BRAWLERS + pb.HEAD_CLOSE

TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{%(props)s"$preview":{"width":%(w)d,"height":%(h)d}}'>
class Component extends DCLogic {
  renderVals() {
    // statState: 와이어프레임 데스크탑의 '역할 칸 자리의 다른 상태' 견본(통계 있음 · 이 시즌 기록 없음 · 불러오기 실패)
    // pctState: 백분위(상위 N%%) 값이 있는 모양(shown)과 없는 모양(none, API 실패 · 값 없음)
    // rankState: 경쟁전 기록이 있는 모양(shown)과 기록이나 지금 랭크가 없는 모양(none)
    return { theme: this.props.theme ?? 'light', statState: this.props.statState ?? 'list', pctState: this.props.pctState ?? 'shown', rankState: this.props.rankState ?? 'shown' };
  }
}
</script>
</body>
</html>
'''
PROPS = ('"theme":{"editor":"enum","options":["light","dark"],"default":"light"},'
         '"statState":{"editor":"enum","options":["list","empty","error"],"default":"list"},'
         '"pctState":{"editor":"enum","options":["shown","none"],"default":"shown"},'
         '"rankState":{"editor":"enum","options":["shown","none"],"default":"shown"},')

if __name__ == "__main__":
    for name, fn, title, size, props in (("PlayerBrawlersDesktop", desktop, "플레이어 브롤러 — 데스크탑", (1440, 1900), PROPS),
                                         ("PlayerBrawlersMobile", mobile, "플레이어 브롤러 — 모바일", (390, 1840), PROPS)):
        out = HEAD % title + fn() + TAIL % {"props": props, "w": size[0], "h": size[1]}
        (PROJECT / ("%s.dc.html" % name)).write_text(out, encoding="utf-8")
        print("%s.dc.html" % name)
