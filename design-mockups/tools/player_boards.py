"""플레이어 배틀 보드(PlayerDesktop · PlayerMobile)를 만든다. 계획 Task 12, 화면 요약 notes/stage2-player.md 1·4·5장.

실행: python3 -I design-mockups/tools/player_boards.py
- 플레이어·전투는 와이어프레임의 예시 값이다(HelloWorld, 전투 10행, 최근 25전투 15승 10패).
  이름 표기는 서비스 값으로 바꿨다: 셸리 → 쉘리, 에메즈 → 엠즈, 가스 → 거스, 모드 '젬그랩'·'브롤볼'·'핫존'·'솔로 쇼다운'.
  맵 이름은 와이어프레임 예시(100경·북적북적…) 대신 같은 모드의 실제 맵(notes/api-2026-12-06 의 로테이션·경쟁전 맵)이다.
- 브롤러 번호·희귀도는 운영 API 사본(notes/api-2026-12-06/all-result.json)에서 이름으로 찾는다.
- 그림은 캔버스 자산(tools/asset_map.json): 초상·핀·모드·플레이어 아이콘·명성(CDN), 랭크·트로피·고정 클럽 그림(프런트 에셋).
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import maps_boards as maps  # noqa: E402
import profile_hero as hero  # noqa: E402
import state_pins  # noqa: E402
import tips  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
ASSETS = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))
RARITY = {"STARTING_BRAWLER": "starting", "RARE": "rare", "SUPER_RARE": "super-rare", "EPIC": "epic",
          "MYTHIC": "mythic", "LEGENDARY": "legendary", "ULTRA_LEGENDARY": "ultra"}
_API = json.loads((ROOT / "notes" / "api-2026-12-06" / "all-result.json").read_text(encoding="utf-8"))
BRAWLER = {x["brawler"]["name"]["ko"]: (x["brawler"]["id"], RARITY[x["brawler"]["rarity"]]) for x in _API["items"]}

SVG = ('<svg class="%s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
       'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>')
CHEVRON_DOWN = '<path d="m6 9 6 6 6-6"></path>'
CHEVRON_RIGHT = '<path d="m9 18 6-6-6-6"></path>'
REFRESH = ('<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path>'
           '<path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path>')
COPY = ('<rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect>'
        '<path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>')
# 모바일 처치·피해 아이콘: 그림 출처가 없어 lucide 선 아이콘으로 대신한다(요약 1.4, 결정 기록 26장)
SWORDS = ('<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"></polyline><line x1="13" x2="19" y1="19" y2="13"></line>'
          '<line x1="16" x2="20" y1="16" y2="20"></line><line x1="19" x2="21" y1="21" y2="19"></line>'
          '<polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"></polyline><line x1="5" x2="9" y1="14" y2="18"></line>'
          '<line x1="7" x2="4" y1="17" y2="20"></line><line x1="3" x2="5" y1="19" y2="21"></line>')
FLAME = ('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5'
         'a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"></path>')


def icon(paths, cls="isg-icon"):
    return SVG % (cls, paths)


# ── 데이터 (와이어프레임 PlayerDesktop · PlayerMobile 의 예시) ──

PLAYER = {"name": "HelloWorld", "tag": "#88J8Q9RPV", "club": "브롤 연구소", "level": "212", "prestige": "3",
          "fame": "태양 명성 II", "fame_n": "66,242"}
RANK_LABEL = {"masters_2": "마스터 II", "masters_3": "마스터 III", "pro": "프로"}

# 최근 25전투, 왼쪽이 최신. 앞 10칸 = 아래 전투 10행. 15승 10패
SEQ = "WLWWWLWLWWLWLWWLLWWLWLWLW"

TOP = [("콜트", 6, "4승 2패", "67%", 18), ("팸", 5, "3승 2패", "60%", 9), ("쉘리", 4, "3승 1패", "75%", 21),
       ("파이퍼", 3, "2승 1패", "67%", 14), ("프랭크", 3, "1승 2패", "33%", -4)]
MODES = [(2, 6, "67%"), (0, 6, "67%"), (6, 5, "60%"), (5, 3, "67%"), (20, 2, "50%")]


def pl(name, brawler, power, stat, me=False, star=False, st=None):
    """팀 카드의 선수 줄. stat 은 트로피(숫자 글자) 또는 랭크 그림 키(경쟁전)."""
    return {"name": name, "brawler": brawler, "power": power, "stat": stat, "me": me, "star": star, "st": st}


BATTLES = [
    dict(res="victory", mode=2, map="뜨거운 감자", st=(6, 2, 58340), me="콜트", power=11, star=True, mates=["브록", "팸"], foes=["대릴", "불", "파이퍼"],
         trophy=8, ago="12분 전", dur="2분 31초"),
    dict(res="defeat", mode=0, map="암석 광산", st=(3, 4, 21880), me="팸", power=11, mates=["게일", "샌디"], foes=["프랭크", "바이런", "엠즈"],
         trophy=-6, ago="18분 전", dur="1분 58초",
         teams=[("우리 팀", "defeat", [pl("HelloWorld", "팸", 11, "812", me=True, st=(3, 4, 21880)), pl("다람쥐", "게일", 11, "760", st=(2, 5, 18240)),
                                    pl("모래성", "샌디", 10, "705", st=(4, 3, 24510))], []),
                ("상대 팀", "victory", [pl("Kairos", "프랭크", 11, "840", star=True, st=(7, 2, 33120)), pl("루미", "바이런", 11, "798", st=(5, 1, 15060)),
                                   pl("초코칩", "엠즈", 9, "690", st=(3, 3, 19770))], [])]),
    dict(res="victory", mode=5, map="핀볼 드림", type="경쟁전", st=(5, 2, 27430), me="프랭크", power=11, mates=["불", "엘 프리모"], foes=["쉘리", "대릴", "게일"],
         trophy=None, ago="25분 전", dur="2분 04초",
         teams=[("우리 팀", "victory", [pl("HelloWorld", "프랭크", 11, "masters_2", me=True, st=(5, 2, 27430)), pl("하늘다람쥐", "불", 11, "masters_3", star=True, st=(4, 3, 25910)),
                                   pl("ZeroCool", "엘 프리모", 11, "masters_2", st=(3, 2, 20150))], ["모티스", "모티스", "크로우"]),
                ("상대 팀", "defeat", [pl("Moonlit", "쉘리", 11, "masters_3", st=(3, 4, 22780)), pl("감자튀김", "대릴", 11, "masters_2", st=(2, 4, 18330)),
                                    pl("젬수집가", "게일", 10, "masters_2", st=(1, 3, 12960))], ["콜트", "팸", "바이런"])]),
    dict(res="victory", rank=2, mode=6, map="플라잉 판타지", me="쉘리", power=10, trophy=7, ago="31분 전", dur="1분 42초",
         ranks=[pl("Kairos", "불", 11, "812"), pl("HelloWorld", "쉘리", 10, "768", me=True), pl("루미", "에드거", 11, "790"),
                pl("별빛토끼", "엘 프리모", 11, "745"), pl("초코칩", "대릴", 10, "702"), pl("NightOwl", "로사", 11, "820"),
                pl("다람쥐", "프랭크", 9, "655"), pl("도토리", "콜트", 11, "731"), pl("모래성", "브록", 10, "688"), pl("밤하늘", "크로우", 11, "760")]),
    dict(res="victory", mode=20, map="벨스 락", st=(4, 1, 31260), me="파이퍼", power=11, star=True, mates=["바이런", "맨디"], foes=["브록", "콜트", "틱"],
         trophy=9, ago="38분 전", dur="1분 36초"),
    dict(res="defeat", mode=17, map="침몰한 항구", type="친선", st=(2, 3, 16420), me="엠즈", power=11, mates=["거스", "틱"], foes=["프랭크", "팸", "바이런"],
         trophy=None, ago="1시간 전", dur="2분 12초"),
    dict(res="victory", mode=2, map="안전지대", st=(5, 3, 49870), me="콜트", power=11, mates=["대릴", "팸"], foes=["브록", "에드거", "불"],
         trophy=8, ago="1시간 전", dur="2분 48초"),
    dict(res="defeat", mode=45, map="캐빈 피버", st=(3, 5, 14230), me="모티스", power=10, mates=["크로우", "레온"], foes=["프랭크", "쉘리", "불"],
         trophy=-5, ago="2시간 전", dur="2분 00초"),
    dict(res="victory", mode=22, map="역전", type="챌린지", st=(6, 2, 18900), me="스튜", power=11, mates=["맥스", "비비"], foes=["모티스", "에드거", "레온"],
         trophy=None, ago="2시간 전", dur="1분 51초"),
    dict(res="victory", mode=0, map="이중 곡선", type="경쟁전", st=(4, 2, 20640), me="팸", power=11, mates=["게일", "샌디"], foes=["바이런", "틱", "엠즈"],
         trophy=None, ago="3시간 전", dur="2분 26초"),
]
RESULT = {"victory": "승리", "defeat": "패배", "draw": "무승부"}


# ── 조각 ──

def num(n):
    return "{:,}".format(n)


def kilo(n):
    """모바일 피해량(결정 기록 87장): 1,000 미만은 그대로, 100K 부터 소수를 떼고 백만에 가까우면 M. 프런트 formatCompactNumber 와 같다."""
    if n < 1000:
        return str(n)
    if n < 99950:
        return "%.1fK" % ((n + 50) // 100 / 10)
    if n < 999500:
        return "%dK" % ((n + 500) // 1000)
    return "%.1fM" % ((n + 50000) // 100000 / 10)


def spoken(st):
    """화면 낭독기가 읽는 전투 수치(결정 기록 87장). 줄이지 않은 값이다. 보이는 숫자와 막대는 aria-hidden 이다."""
    return '<span class="isg-sr">처치 %d, 사망 %d, 피해량 %s</span>' % (st[0], st[1], num(st[2]))


def pin(name):
    bid, _ = BRAWLER[name]
    return ('<span class="isg-avatar isg-avatar--24 isg-avatar--pin" title="%s"><img class="isg-avatar__img" src="%s" alt="%s"></span>'
            % (name, ASSETS["pin"][str(bid)], name))


def portrait(name, size=""):
    bid, rarity = BRAWLER[name]
    cls = "isg-avatar" + (" isg-avatar--%s" % size if size else "")
    return ('<span class="%s" data-rarity="%s"><span class="isg-avatar__initial" aria-hidden="true">%s</span>'
            '<img class="isg-avatar__img" src="%s" alt="%s"></span>' % (cls, rarity, name[0], ASSETS["portrait"][str(bid)], name))


def delta(v):
    if v is None:
        return '<span style="color: var(--ink-3)"><span aria-hidden="true">–</span><span class="isg-sr">기록 없음</span></span>'
    if v > 0:
        return '<span class="isg-delta isg-delta--up">+%d</span>' % v
    return '<span class="isg-delta isg-delta--down">−%d</span>' % -v


def res_key(b):
    """전투 행 면의 결과 열쇠(isg-result-row 의 data-result). 순위형은 승패 색을 입히지 않는다(결정 기록 35장)."""
    return "rank" if b.get("rank") else b["res"]


def badge(b):
    """디자인 시스템 ResultBadge 결과 글자(요청 10 A-1 반영판 1796568105-26a2). 순위형은 승패 색을 입히지 않는다(결정 기록 35장)."""
    if b.get("rank"):
        return '<span class="isg-result isg-result--rank">#%d</span>' % b["rank"]
    return '<span class="isg-result isg-result--%s">%s</span>' % (b["res"], RESULT[b["res"]])


def mode_tile(mode_id):
    name, data_mode = maps.MODE[mode_id]
    attr = ' data-mode="%s"' % data_mode if data_mode else ''
    return ('<span class="isg-mode isg-mode--tile"%s><span class="isg-mode__tile" aria-hidden="true"><img src="%s" alt=""></span><span>%s</span></span>'
            % (attr, ASSETS["mode"][str(mode_id)], name))


# 별은 디자인 시스템 아이콘 star(Lucide) 다. 이름은 화면 밖 글자와 마우스를 올리면 뜨는 이름에 둔다
STAR = ('<span class="isg-star" title="스타플레이어">%s<span class="isg-sr">스타플레이어</span></span>'
        % icon(re.search(r"<path .*?/>", (PROJECT.parent.parent / "design-system" / "icons" / "star.svg").read_text(encoding="utf-8"))[0].replace("/>", "></path>")))


def tag_chip(text):
    """유형 칩(경쟁전·친선·챌린지). 디자인 시스템에 없어 조립: fill 면 + label(12/16 600) + radius-6."""
    return '<span class="l-tag label">%s</span>' % text


def group(names):
    return '<span class="isg-avatar-group">%s</span>' % "".join(pin(n) for n in names)


def toggle(b, idx, shape):
    opened = bool(b.get("teams") or b.get("ranks"))
    return ('<button class="isg-table__toggle" type="button" aria-label="%s %s 팀 상세" aria-expanded="%s" aria-controls="%s-b%d">%s</button>'
            % (maps.MODE[b["mode"]][0], b["ago"], "true" if opened else "false", shape[0], idx, icon(CHEVRON_DOWN)))


def rank_img(key, size):
    return '<img src="%s" alt="%s" title="%s" width="%d" height="%d" style="object-fit: contain">' % (ASSETS["ranked"][key], RANK_LABEL[key], RANK_LABEL[key], size, size)


# ── 펼친 패널 ──

def stats_cells(st, shape, max_damage):
    """K/D 칸과 피해량 칸(숫자 + 막대, 결정 기록 87장). 막대는 두 팀을 합친 최댓값이 가득 찬 길이다."""
    if not st:
        return ('<span class="l-num data" style="color: var(--ink-3)"><span aria-hidden="true">–</span><span class="isg-sr">처치 · 사망 · 피해량 기록 없음</span></span>'
                '<span class="l-num data" style="color: var(--ink-3)" aria-hidden="true">–</span>')
    bar = '<span class="l-damage__bar"><span style="width: %.1f%%"></span></span>' % (st[2] * 100 / max_damage) if max_damage else ''
    return ('<span class="l-num data"><span aria-hidden="true">%d/%d</span>%s</span><span class="l-damage data" aria-hidden="true">%s%s</span>'
            % (st[0], st[1], spoken(st), num(st[2]) if shape == "desktop" else kilo(st[2]), bar))


def team_card(label, res, players, bans, shape, max_damage):
    """max_damage: 그 전투 두 팀의 가장 큰 피해량(막대의 가득 찬 길이). 값이 하나도 없는 전투는 None 이고 K/D · 피해량 열을 뺀다(결정 기록 87장)."""
    ranked = players[0]["stat"] in RANK_LABEL
    stat_head = "랭크" if ranked else "트로피"
    ban_line = ''
    if bans:
        # 같은 브롤러가 두 번 밴되면 '×2' 로 묶지 않고 그림을 두 번 둔다(사람 댓글 2026-12-06, 결정 기록 53장)
        faces = ''.join(pin(n) for n in bans)
        ban_line = '<div class="l-row-4 l-team__bans"><span class="label" style="color: var(--ink-3)">밴</span>%s</div>' % faces
    if shape == "desktop":
        stats_head = '<span class="l-num">K/D</span><span class="l-num">피해량</span>' if max_damage is not None else ''
        head = ('<div class="l-team__cols label" aria-hidden="true"><span>플레이어 · 브롤러</span><span class="l-num">파워</span>'
                '%s<span class="l-num">%s</span></div>' % (stats_head, stat_head))
    else:
        # 머리는 아이콘 대신 글자(점검 F19). 1024 미만은 파워 열을 브롤러 보조 줄로 합쳐 4열이다(점검 F8, agy 제안)
        stats_head = '<span class="l-num">K/D</span><span class="l-num">피해</span>' if max_damage is not None else ''
        head = ('<div class="l-team__cols label" aria-hidden="true"><span>플레이어</span>'
                '%s<span class="l-num">%s</span></div>' % (stats_head, stat_head))
    # 행의 주 정보는 두 모양 모두 data · data-strong(13/18)이다(디자인 시스템 1796610436-a93f 글자 규칙, 요청 14). 데스크탑 small · small-strong 과 값이 같다
    plain, strong = ("data", "data-strong")
    S = "Desktop" if shape == "desktop" else "Mobile"
    rows = []
    for p in players:
        stats = stats_cells(p["st"], shape, max_damage) if max_damage is not None else ''
        stat = rank_img(p["stat"], 28 if shape == "desktop" else 26) if ranked else p["stat"]
        # 브롤러 이름은 한 줄 말줄임: 360 에서 스타 칩 옆 이름이 한 글자씩 꺾였다(결정 기록 56장)
        star = STAR if p["star"] else ''
        # 머리 줄은 aria-hidden 이라 칸마다 화면 밖 이름을 둔다(점검 F19)
        power = '<span class="isg-sr">파워 </span>P%d' % p["power"]
        stat_cell = stat if ranked else '<span class="isg-sr">트로피 </span>%s' % stat
        if shape == "desktop":
            sub, power_cell = p["brawler"], '<span class="l-num data">%s</span>' % power
        else:
            sub, power_cell = '%s · %s' % (p["brawler"], power), ''
        rows.append(
            '<li class="l-player"%s><div class="l-player__who">%s<div class="l-player__name"><a class="l-player__link %s" href="Player%s.dc.html">%s</a>'
            '<span class="l-row-4" style="flex-wrap: nowrap; min-width: 0"><span class="caption l-ellipsis" style="color: var(--ink-2)">%s</span>%s</span></div></div>'
            '%s%s<span class="l-num %s">%s</span></li>'
            % (' data-me' if p["me"] else '', pin(p["brawler"]), strong if p["me"] else plain, S, p["name"], sub, star, power_cell,
               stats, plain, stat_cell))
    return ('<section class="l-team"%s aria-label="%s %s"><div class="l-team__head"><h3 class="data-strong l-reset">%s</h3>%s</div>%s%s'
            '<ul class="l-reset l-team__list">%s</ul></section>'
            % (' data-stats' if max_damage is not None else '', label, RESULT[res], label, '<span class="isg-result isg-result--%s">%s</span>' % (res, RESULT[res]), ban_line, head, "".join(rows)))


def rank_cards(players, shape):
    # 두 줄 카드(점검 F24, 87 → 60px): 첫 줄 순위 · 핀 · 이름, 둘째 줄 브롤러 · 파워와 트로피.
    # 내 카드만 surface 면 + 이름 data-strong, 나머지는 행 면(fill) 위에 면 없이 둔다(점검 F20, 테두리 없음)
    plain, strong = ("data", "data-strong")  # 쇼다운 순위 카드도 행의 주 정보(요청 14)
    S = "Desktop" if shape == "desktop" else "Mobile"
    cards = []
    for i, p in enumerate(players, 1):
        cards.append('<li class="l-rank"%s><div class="l-rank__top"><span class="label l-rank__no">#%d</span>%s'
                     '<a class="l-player__link %s" href="Player%s.dc.html">%s</a></div>'
                     '<div class="l-rank__sub"><span class="caption l-ellipsis">%s · <span class="isg-sr">파워 </span>P%d</span>'
                     '<span class="%s l-num l-rank__trophy"><img src="%s" alt="" width="14" height="14"><span class="isg-sr">트로피 </span>%s</span></div></li>'
                     % (' data-me' if p["me"] else '', i, pin(p["brawler"]), strong if p["me"] else plain, S, p["name"], p["brawler"], p["power"],
                        plain, ASSETS["front"]["icon_trophy"], p["stat"]))
    return '<ol class="l-reset l-ranks">%s</ol>' % "".join(cards)


def panel(b, idx, shape):
    if b.get("teams"):
        damages = [p["st"][2] for _, _, ps, _ in b["teams"] for p in ps if p["st"]]
        max_damage = max(damages) if damages else None
        inner = '<div class="l-teams"%s>%s</div>' % (' data-stats' if damages else '', "".join(team_card(l, r, ps, bans, shape, max_damage) for l, r, ps, bans in b["teams"]))
    elif b.get("ranks"):
        inner = rank_cards(b["ranks"], shape)
    else:
        # 접힌 행도 펼침 버튼의 aria-controls 가 가리킬 패널을 둔다(숨김, 점검 F25)
        return '<div class="l-panel" id="%s-b%d" hidden></div>' % (shape[0], idx)
    return '<div class="l-panel" id="%s-b%d">%s</div>' % (shape[0], idx, inner)


# ── 전투 행 ──

def battle_desktop(b, idx):
    if b.get("st"):
        kd = (spoken(b["st"]) + '<span class="data-strong" aria-hidden="true">%d / %d</span><span class="data" style="color: var(--ink-2)" aria-hidden="true">%s</span>'
              % (b["st"][0], b["st"][1], num(b["st"][2])))
    else:
        kd = '<span style="color: var(--ink-3)"><span aria-hidden="true">–</span><span class="isg-sr">처치 · 사망 · 피해량 기록 없음</span></span>'
    if b.get("ranks"):
        teams = '<span class="caption" style="color: var(--ink-2)">솔로 · 10명</span>'
    else:
        teams = ('<span class="isg-sr">우리 팀 </span>%s<span class="caption" style="color: var(--ink-3)">vs</span><span class="isg-sr">상대 팀 </span>%s'
                 % (group(b["mates"]), group(b["foes"])))
    chip = tag_chip(b["type"]) if b.get("type") else ''
    # 결과 · 시간 · 소요 시간을 왼쪽 한 칸에 작게 접는다(사람 댓글 2026-12-06 "결과가 왼쪽을 다 차지 … op.gg 보면 작게", 결정 기록 55장)
    meta = ('<div class="l-battle__meta">%s<span class="caption" style="color: var(--ink-2)">%s</span>'
            '<span class="caption" style="color: var(--ink-2)">%s</span></div>' % (badge(b), b["ago"], b["dur"]))
    row = ('<div class="l-battle__row" data-shape="desktop">%s'
           '<div class="l-battle__mode"><div class="l-row-6">%s%s</div><span class="caption l-ellipsis l-battle__map">%s</span></div>'
           '<div class="l-battle__me">%s<div class="l-battle__mename"><span class="data-strong l-ellipsis">%s</span><span class="label l-row-6" style="color: var(--ink-2)">P%d%s</span></div></div>'
           '<div class="l-battle__kd l-num">%s</div>'
           '<div class="l-battle__teams">%s</div>'
           '<div class="l-num data">%s</div>'
           '%s</div>'
           % (meta, mode_tile(b["mode"]), chip, b["map"], portrait(b["me"]), b["me"], b["power"], STAR if b.get("star") else "", kd, teams, delta(b["trophy"]),
              toggle(b, idx, "desktop")))
    return '<li class="l-battle isg-result-row" data-result="%s">%s%s</li>' % (res_key(b), row, panel(b, idx, "desktop"))


def battle_mobile(b, idx):
    chip = tag_chip(b["type"]) if b.get("type") else ''
    if b.get("st"):
        stats = (spoken(b["st"]) + '<span class="l-stat" aria-hidden="true">%s%d/%d</span><span class="l-stat" aria-hidden="true">%s%s</span>'
                 % (icon(SWORDS, "isg-icon l-ico"), b["st"][0], b["st"][1], icon(FLAME, "isg-icon l-ico"), kilo(b["st"][2])))
    elif b.get("ranks"):
        stats = '<span class="l-stat" style="color: var(--ink-2)">솔로 · 10명</span>'
    else:
        stats = ''  # 값이 없는 전투는 아이콘과 숫자를 뺀다(결정 기록 87장)
    row = ('<div class="l-battle__row" data-shape="mobile">'
           '<div class="l-battle__body">'
           '<div class="l-battle__line">%s<span class="body-compact-strong" style="flex: none">%s</span><span class="caption l-ellipsis" style="color: var(--ink-2)">%s</span>%s'
           '<span class="caption" style="flex: none; margin-left: auto; color: var(--ink-2)">%s</span></div>'
           # 둘째 줄(내 브롤러 · 파워 · 트로피 변동 · 처치/사망 · 피해)은 행의 주 정보라 data 13/18(요청 14)
           '<div class="l-battle__line data">%s<span class="data-strong">P%d</span>%s%s%s</div>'
           '</div>%s</div>'
           % (badge(b), maps.MODE[b["mode"]][0], b["map"], chip, b["ago"], portrait(b["me"], "24"), b["power"], STAR if b.get("star") else "",
              '<span class="l-stat">%s</span>' % delta(b["trophy"]), stats, toggle(b, idx, "mobile")))
    return '<li class="l-battle isg-result-row" data-result="%s">%s%s</li>' % (res_key(b), row, panel(b, idx, "mobile"))


def battle_list(shape):
    rows = "".join((battle_desktop if shape == "desktop" else battle_mobile)(b, i) for i, b in enumerate(BATTLES, 1))
    head = ''
    if shape == "desktop":
        head = ('<div class="l-battle__row l-battle__head label" data-shape="desktop" aria-hidden="true"><span>결과</span><span>모드 · 맵</span>'
                '<span>내 브롤러</span><span class="l-num">K/D · 피해</span><span>우리 팀 vs 상대</span><span class="l-num">트로피</span>'
                '<span></span></div>')
    more = '<div class="l-more"><button class="isg-btn isg-btn--secondary" type="button">더 보기</button></div>'
    end = '<p class="caption l-more l-reset" style="color: var(--ink-3)">더 이상 기록이 없어요</p>'
    states = (
        '<div class="isg-state l-when" data-when="error" data-type="error">%s<p class="isg-state__msg" role="status">전투 기록을 불러오지 못했어요</p>'
        '<button class="isg-btn isg-btn--secondary" type="button">다시 시도</button></div>' % state_pins.pin("error")
        + '<div class="isg-state l-when" data-when="empty" data-type="empty">%s<p class="isg-state__msg" role="status">전투 기록이 없어요. 전적 갱신을 눌러 주세요</p></div>' % state_pins.pin("empty")
        + '<div class="isg-state l-when" data-when="no-result" data-type="no-result">%s<p class="isg-state__msg" role="status">이 유형의 전투가 없어요</p>'
        '<button class="isg-btn isg-btn--secondary" type="button">전체 보기</button></div>' % state_pins.pin("no-result"))
    # 모드 셀렉트는 카드 머리 오른쪽(그 카드 목록만 좁힌다, 디자인 시스템 Card · 요청 15). 요약은 유형 칩만 따른다
    mode_sel = ('<button class="isg-select" type="button" aria-haspopup="listbox" aria-expanded="false">'
                '<span class="isg-sr">모드 </span><span class="isg-select__value">전체 모드</span>%s</button>' % icon(CHEVRON_DOWN))
    return ('<section class="isg-card" data-shape="%s" aria-labelledby="%s-battles"><header class="isg-card__head"><h2 id="%s-battles" class="isg-card__title">최근 전투</h2>%s</header>'
            '<div class="l-when" data-when="list end">%s<ol class="l-reset l-battles">%s</ol></div>'
            '<div class="l-when" data-when="list">%s</div><div class="l-when" data-when="end">%s</div>%s</section>'
            % (shape, shape[0], shape[0], mode_sel, head, rows, more, end, states))


# ── 프로필 · 갱신 · P1 ──

def refresh_end():
    # 1024 미만은 버튼 아래 문구(요청 15), 1024 이상은 문구가 버튼 왼쪽이다(디자인 시스템 RenewalButton · ProfileHero)
    return ('<div class="isg-refresh isg-refresh--end" data-state="ready"><button class="isg-btn isg-btn--primary" type="button">%s전적 갱신</button>'
            '<div class="isg-refresh__info"><p class="isg-refresh__meta">최근 업데이트: 3분 전</p></div></div>' % icon(REFRESH))


def club(cls="", shape="desktop"):
    return ('<a class="isg-profile__club%s" href="Club%s.dc.html"><img src="%s" alt=""><span>%s</span></a>'
            % (" " + cls if cls else "", "Desktop" if shape == "desktop" else "Mobile", ASSETS["front"]["icon_club_league_masters"], PLAYER["club"]))


def tag_line():
    return ('<span>%s</span><button class="isg-btn isg-btn--icon isg-btn--dense" type="button" aria-label="태그 %s 복사">%s</button>'
            % (PLAYER["tag"], PLAYER["tag"], icon(COPY, "isg-icon isg-icon--sm")))


def player_icon():
    return ('<span class="isg-avatar isg-avatar--64 isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">H</span>'
            '<img class="isg-avatar__img" src="%s" alt=""></span>' % ASSETS["player"]["28000000"])


# 백분위(상위 N%, 결정 기록 69장). 값은 플레이어 백분위 API 의 글자 그대로이고 화면은 '상위 ' 와 '%' 만 붙인다.
# 값이 없으면(조절 '백분위' = none) 줄 · 구절을 두지 않는다. 자리표시도 없다
PCT_TROPHY = "64.20"
PCT_RANKED = "0.35"


def pct_text(value, text, side):
    """'상위 N%' 앞에 순위표 그림(팬 키트 icon_leaderboards, 꾸밈)을 둔다(사람 지시 2026-12-13). (글자, 설명)을 준다: 작은 줄은 넘친 글자를 자르므로 설명은 칸에 둔다."""
    button, box = tips.split("상위 %", text, side)
    return '<img class="isg-profile__sub-icon" src="%s" alt="">상위 %s%%%s' % (ASSETS["fankit"]["icon_leaderboards"], value, button), box


def records(shape, ranked):
    """기록 띠(결정 기록 71장). 1024 이상 트로피 · 경쟁전 · 명성 · 승리, 1024 미만 트로피 + 둘째 칸(경쟁전, 없으면 명성).
    값이 없는 칸은 두지 않는다. 경쟁전 점수에는 '엘로' 라는 말을 쓰지 않는다(사람 지시 2026-12-13)."""
    pct_t, tip_t = pct_text(PCT_TROPHY, tips.TOP_TROPHY, "start")
    pct_r, tip_r = pct_text(PCT_RANKED, tips.TOP_RANKED, "end" if shape == "mobile" else "start")
    trophy = hero.record("트로피", "36,670", hero.sub('<span>%s</span><span>최고 37,120</span>' % pct_t, "isg-profile__sub--join l-has-pct")
                         + hero.sub("최고 37,120", "l-no-pct") + tip_t, img=ASSETS["front"]["icon_trophy"], cls="l-help")
    rank = ''
    if ranked:
        wide = ' <span class="isg-profile__wide">%s</span>'
        rank = hero.record("경쟁전 시즌 51", "마스터 II",
                           hero.sub('<span class="isg-profile__narrow">9,250 · </span>%s' % pct_r, "l-has-pct")
                           + hero.sub("9,250", "l-no-pct isg-profile__narrow")
                           + hero.sub("최고 마스터 III%s · 프로%s" % (wide % "9,512", wide % "11,979")) + tip_r, cls="l-help",
                           img=ASSETS["ranked"]["masters_2"], rank=True, aside=hero.aside("9,250", wide=True))
    fame = hero.record("명성", "태양 II", hero.sub("레벨 %s · 프레스티지 %s" % (PLAYER["level"], PLAYER["prestige"])), img=ASSETS["player"]["28000402"],
                       aside=hero.aside(PLAYER["fame_n"]), cls="isg-profile__wide" if ranked else "")
    wins = hero.record("승리", "18,452", hero.sub("솔로 1,204 · 듀오 2,318"), aside=hero.aside("3v3"), cls="isg-profile__wide")
    return '<dl class="isg-profile__records l-rank-%s">%s</dl>' % ("shown" if ranked else "none", trophy + rank + fame + wins)


def lines():
    """1024 미만의 두 줄. 명성이 칸에 들면(경쟁전 없음) 첫 줄을 뺀다."""
    dot = '<span aria-hidden="true">·</span>'
    first = dot.join(['<span>레벨 <strong>%s</strong></span>' % PLAYER["level"], '<span>프레스티지 <strong>%s</strong></span>' % PLAYER["prestige"],
                      '<span><img src="%s" alt="">%s <strong>%s</strong></span>' % (ASSETS["player"]["28000402"], PLAYER["fame"], PLAYER["fame_n"])])
    second = dot.join(['<span>3v3 승 <strong>18,452</strong></span>', '<span>쇼다운 승 <strong>3,522</strong></span>', club(shape="mobile")])
    return '<p class="isg-profile__line l-rank-shown">%s</p><p class="isg-profile__line">%s</p>' % (first, second)


def profile(shape):
    tagline = tag_line() + '<span class="isg-profile__bar isg-profile__wide" aria-hidden="true"></span>' + club("isg-profile__wide")
    return hero.hero(shape, PLAYER["name"], player_icon(), tagline, refresh_end(), records(shape, True) + records(shape, False),
                     lines=lines() if shape == "mobile" else "")


def tabs(shape, current="battle"):
    """배틀 · 브롤러 탭. current 쪽이 지금 쪽(href="#", aria-current)이다. 두 탭 보드가 같은 조각을 쓴다."""
    suffix = "Desktop" if shape == "desktop" else "Mobile"
    battle = '#" aria-current="page' if current == "battle" else "PlayerDesktop.dc.html" if shape == "desktop" else "PlayerMobile.dc.html"
    brawlers = '#" aria-current="page' if current == "brawlers" else "PlayerBrawlers%s.dc.html" % suffix
    return ('<nav class="isg-tabs" data-shape="%s" aria-label="플레이어 보기"><a class="isg-tabs__tab" href="%s">'
            '<span class="isg-tabs__name" data-label="배틀">배틀</span></a><a class="isg-tabs__tab" href="%s">'
            '<span class="isg-tabs__name" data-label="브롤러">브롤러</span><span class="isg-tabs__count">107/108</span></a></nav>' % (shape, battle, brawlers))


TYPE_CHIPS = [("전체", "typeAll"), ("트로피전", "typeTrophy"), ("경쟁전", "typeRanked"), ("친선", "typeFriendly"), ("기타", "typeOther")]


def filters(shape):
    # 고른 유형은 조절이 정한다: 목록 상태 '필터 결과 없음'(no-result)은 '친선' 을 고른 채 0건이다('전체 보기' 의 뜻이 맞게, 점검 F2)
    chips = "".join('<button class="isg-chip" type="button" role="radio" aria-checked="{{%s}}"%s>%s</button>'
                    % (key, ' title="챌린지 · 토너먼트 · 챔피언십"' if t == "기타" else '', t)
                    for t, key in TYPE_CHIPS)
    # 모드 셀렉트는 '최근 전투' 카드 머리로 옮겼다(battle_list, 요청 15). 칩 아래 필터 줄은 없다
    return '<div class="isg-chips" role="radiogroup" aria-label="전투 유형">%s</div>' % chips


# ── 최근 25전투 요약(결과 띠 대신, 결정 기록 50장) ──
# 사람 댓글 2026-12-06 "op.gg 를 참고해줄 수 있어? 단순히 그래프와 최근 브롤러, 역할을 나타내주는게 낫지 않을까?"
# op.gg 소환사 화면의 '최근 게임' 상자: 전적 한 줄 + 승률 도넛 · 많이 한 챔피언 셋 · 선호 포지션 막대.
# 25전투의 역할(서비스 역할 값): 콜트 6 · 쉘리 4(대미지 딜러), 팸 5 · 바이런 1(서포터), 파이퍼 3(저격수), 프랭크 3(탱커), 모티스 1 · 스튜 1(어쌔신), 엠즈 1(컨트롤러)
ROLE_GAMES = [("탱커", "tank", 3), ("대미지 딜러", "damage", 10), ("어쌔신", "assassin", 2), ("저격수", "marksmen", 3),
              ("투척수", "artillery", 0), ("컨트롤러", "controller", 1), ("서포터", "support", 6)]


def donut():
    """승률 도넛(디자인 시스템 RecentSummary): 승 호 win-bg, 패 호 down 45%. 가운데 승률."""
    win = 60
    return ('<div class="isg-donut" role="img" aria-label="최근 25전투 승률 60%%, 15승 10패">'
            '<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="isg-donut__defeat" cx="18" cy="18" r="15.915"></circle>'
            '<circle class="isg-donut__victory" cx="18" cy="18" r="15.915" stroke-dasharray="%d %d"></circle></svg>'
            '<span class="isg-donut__pct" aria-hidden="true">%d%%</span></div>' % (win, 100 - win, win))


def roles_chart():
    top = max(g for _, _, g in ROLE_GAMES)
    cols = "".join('<li class="isg-rolebar" title="%s %d전투"><span class="isg-rolebar__track"><span class="isg-rolebar__fill" style="height: %d%%"></span></span>'
                   '<img class="isg-mark isg-rolebar__icon" src="%s" alt=""><span class="isg-rolebar__count" aria-hidden="true">%d</span><span class="isg-sr">%s %d전투</span></li>'
                   % (label, g, round(g * 100 / top), ASSETS["role"][key], g, label, g) for label, key, g in ROLE_GAMES)
    return '<ul class="isg-rolebars" aria-label="역할별 전투 수">%s</ul>' % cols


def summary(shape):
    roles = '<div class="isg-recent__group"><p class="isg-recent__label">역할</p>%s</div>' % roles_chart()
    tops = ''
    if shape == "desktop":
        rows = "".join('<li><a class="isg-recent__top" href="BrawlerDesktop.dc.html">%s<span>%s</span><span>%s</span><span>%s</span></a></li>' % (portrait(n, "24"), n, win, rec)
                       for n, g, rec, win, t in TOP[:3])
        tops = '<div class="isg-recent__group"><p class="isg-recent__label">많이 쓴 브롤러</p><ul class="isg-recent__tops">%s</ul></div>' % rows
    # 1024 미만 플레이어 화면에는 많이 쓴 브롤러를 두지 않는다: 첫 화면에 방금 한 판이 들게(디자인 시스템 RecentSummary, 요청 15 사람 선택 '방금 한 판까지')
    return ('<section class="isg-card l-recent l-filtered" data-shape="%s" aria-label="최근 25전투 요약"><div class="isg-card__body" style="padding-top: var(--space-16)">'
            '<div class="isg-recent" data-shape="%s"><p class="isg-recent__title">최근 25전투 · <strong>15승 10패</strong> · 트로피 <span class="isg-delta isg-delta--up">+84</span></p>'
            '<div class="isg-recent__body">%s%s%s</div></div></div></section>' % (shape, shape, donut(), tops, roles))


# ── 사이드(데스크탑) · 모드별 승률 ──

def top_table():
    rows = "".join(
        '<tr class="isg-table__row"><td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span>'
        '<span class="isg-table__sub">%s</span></div></div><a class="isg-table__link" href="BrawlerDesktop.dc.html" aria-label="%s"></a></td>'
        '<td class="isg-num"><span class="isg-table__strong">%s</span></td><td class="isg-num">%s</td></tr>'
        % (portrait(n), n, rec, n, win, delta(t)) for n, g, rec, win, t in TOP)
    return ('<section class="isg-card l-recent" data-shape="desktop" aria-labelledby="d-top"><header class="isg-card__head"><h2 id="d-top" class="isg-card__title">최근 많이 쓴 브롤러</h2></header>'
            '<div class="isg-table-wrap"><table class="isg-table" data-shape="desktop" aria-labelledby="d-top"><thead><tr>'
            '<th scope="col">브롤러</th><th class="isg-col-num isg-num" scope="col">승률</th><th class="isg-col-num isg-num" scope="col">트로피</th></tr></thead>'
            '<tbody>%s</tbody></table></div></section>' % rows)


def mode_rows(shape):
    # 1024 미만은 metric-sm(데스크탑 전용) 대신 metric-xs(요청 14)
    num_cls = "metric-sm" if shape == "desktop" else "metric-xs"
    rows = "".join('<li class="l-moderow">%s<span class="caption" style="color: var(--ink-3)">%d전투</span><span class="%s l-num">%s</span></li>'
                   % (mode_tile(m), g, num_cls, w) for m, g, w in MODES)
    return ('<ul class="l-reset l-moderows">%s</ul><p class="caption l-reset" style="padding-top: var(--space-8); color: var(--ink-3)">그 외 3개 모드 · 3전투</p>' % rows)


def modes(shape):
    if shape == "desktop":
        return ('<section class="isg-card l-recent" data-shape="desktop" aria-labelledby="d-modes"><header class="isg-card__head"><h2 id="d-modes" class="isg-card__title">모드별 승률</h2></header>'
                '<div class="isg-card__body">%s</div></section>' % mode_rows("desktop"))
    return ('<details class="isg-card isg-card--fold l-recent" data-shape="mobile"><summary class="isg-card__head"><h2 class="isg-card__title">모드별 승률</h2>%s</summary>'
            '<div class="isg-card__body">%s</div></details>' % (icon(CHEVRON_DOWN), mode_rows("mobile")))


# ── 보드 ──

def desktop():
    return ('<div class="l-page" data-theme="{{theme}}" data-list="{{listState}}" data-pct="{{pctState}}" data-rank="{{rankState}}">\n'
            '  <dc-import name="HeaderDesktop" current="none" hint-size="100%,64px"></dc-import>\n'
            '  <main class="l-grow">\n'
            '  ' + profile("desktop") + '\n'
            '  <div class="l-main-desktop l-stack-24" style="padding-top: var(--space-24); padding-bottom: var(--space-48)">\n'
            '    ' + tabs("desktop") + '\n'
            '    <div class="l-cols">\n'
            '      <div class="l-stack-16 l-col-main l-col-battle">' + filters("desktop") + summary("desktop") + battle_list("desktop") + '</div>\n'
            '      <aside class="l-stack-16 l-col-side" aria-label="최근 전투 요약">' + modes("desktop") + '</aside>\n'
            '    </div>\n'
            '  </div>\n'
            '  </main>\n'
            '  <dc-import name="FooterDesktop" hint-size="100%,140px"></dc-import>\n'
            '</div>\n')


def mobile():
    return ('<div class="l-page" data-theme="{{theme}}" data-list="{{listState}}" data-pct="{{pctState}}" data-rank="{{rankState}}" data-board="mobile">\n'
            '  <dc-import name="TopBarMobile" current="none" hint-size="100%,48px"></dc-import>\n'
            '  <main class="l-grow">\n'
            '  ' + profile("mobile") + '\n'
            '  <div class="l-main-mobile l-stack-16" style="padding-top: var(--space-16); padding-bottom: var(--space-32)">\n'
            '    ' + tabs("mobile") + '\n'
            '    ' + filters("mobile") + '\n'
            '    ' + summary("mobile") + '\n'
            '    ' + battle_list("mobile") + '\n'
            '    ' + modes("mobile") + '\n'
            '  </div>\n'
            '  </main>\n'
            '  <dc-import name="FooterMobile" hint-size="100%,260px"></dc-import>\n'
            '</div>\n')


HEAD_OPEN = '''<!doctype html>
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
'''

# 두 플레이어 탭 보드와 클럽 보드가 같이 쓰는 규칙. 머리의 모양은 디자인 시스템 ProfileHero 가 맡고(profile_hero.py), 여기는 조절과 쪽 틀만 둔다
CSS_PROFILE = '''/* 조립 부품(디자인 시스템에 없음, 결정 기록 26장). 값은 토큰만 쓴다 */
.l-row-6 { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-6); }
.l-ellipsis { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.l-num { font-variant-numeric: tabular-nums; text-align: right; justify-self: end; }
.l-tag { display: inline-flex; align-items: center; flex: none; height: 20px; padding: 0 var(--space-8); border-radius: var(--radius-6); background: var(--control-bg); color: var(--ink-2); }
/* 최근 25전투에서 나온 카드(요약 · 모드별 승률): 목록 상태가 '기록 없음' · '불러오기 실패'면 숨긴다(디자인 시스템 RecentSummary) */
:is([data-list="empty"], [data-list="error"]) .l-recent { display: none; }
/* 필터 아래 요약은 고른 유형의 전투로 센다. 고른 유형에 전투가 없으면(no-result) 두지 않는다. (점검 F2).
   모드 셀렉트는 '최근 전투' 카드 머리(요약보다 아래)라 목록만 좁힌다: 요약은 유형 칩만 따른다(요청 15) */
[data-list="no-result"] .l-filtered { display: none; }
/* 백분위(조절 '백분위', 결정 기록 69장): 값이 없으면 줄 · 구절 · 항목을 두지 않는다. l-no-pct 는 값이 없을 때만 보이는 것(표 칸의 –) */
.l-no-pct { display: none; }
[data-pct="none"] .l-has-pct { display: none; }
[data-pct="none"] .l-no-pct { display: inline; }
[data-pct="none"] .isg-profile__sub.l-no-pct { display: block; }
[data-pct="none"] [data-shape="desktop"] .isg-profile__sub.l-no-pct.isg-profile__narrow { display: none; }
/* 경쟁전(조절 rankState, 결정 기록 71장): 기록이 없거나 지금 랭크가 없으면 칸을 두지 않는다 */
[data-rank="shown"] .l-rank-none, [data-rank="none"] .l-rank-shown { display: none; }
'''

CSS_BATTLE = '''/* 두 단(데스크탑): 전투 + 사이드. 1024 에서는 사이드가 아래로 내려간다 */
.l-cols { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--space-24); }
.l-col-main { flex: 999 1 720px; min-width: 0; }
.l-col-side { flex: 1 1 300px; min-width: 0; }
/* 전투 행 */
/* 전투 칼럼의 최소 폭 = 행 격자 802(열 698 + 간격 6×12 + 좌우 32) + 목록 좌우 16 = 818. 그보다 좁아지면 사이드가 아래로 내려간다(결정 기록 55 · 88장) */
.l-col-battle { flex-basis: 818px; }
/* 승패는 행 전체의 옅은 결과 색 면으로 읽는다(결정 기록 54 · 55 · 56장, op.gg). 행 사이 4 · 목록 좌우 8 */
.l-battles { display: grid; gap: var(--space-4); list-style: none; padding: 0 var(--space-8) var(--space-4); }
.l-battle__row { display: grid; align-items: center; column-gap: var(--space-12); padding: var(--space-8) var(--space-16); }
.l-battle__row[data-shape="desktop"] { grid-template-columns: 72px minmax(150px, 1fr) 128px 76px minmax(176px, 1.3fr) 52px 44px; min-height: 68px; }
.l-battle__meta { display: grid; justify-items: start; gap: var(--space-2); min-width: 0; }
.l-battle__head { min-height: 0; padding: 0 var(--space-24) var(--space-4); color: var(--ink-3); }
.l-battle__mode { display: grid; gap: var(--space-2); min-width: 0; }
.l-battle__map { padding-left: calc(var(--space-24) + var(--space-6)); color: var(--ink-2); }
.l-battle__me { display: flex; align-items: center; gap: var(--space-8); min-width: 0; }
.l-battle__mename, .l-battle__kd, .l-battle__time { display: grid; min-width: 0; }
.l-battle__teams { display: flex; align-items: center; gap: var(--space-6); }
/* 1024 미만 전투 한 줄은 64px(디자인 시스템 ResultBadge, 요청 15 '방금 한 판까지'). 두 줄 20 + 4 + 24 + 위아래 6 = 60 */
.l-battle__row[data-shape="mobile"] { grid-template-columns: minmax(0, 1fr) 44px; column-gap: var(--space-8); min-height: 64px; padding: var(--space-6) var(--space-12); }
.l-battle__body { display: grid; gap: var(--space-4); min-width: 0; }
.l-battle__line { display: flex; align-items: center; gap: var(--space-6); min-width: 0; }
.l-stat { display: inline-flex; align-items: center; gap: var(--space-2); flex: none; font-variant-numeric: tabular-nums; }
.l-ico { width: 14px; height: 14px; color: var(--ink-3); }
/* 펼친 패널: 결과 색 행 면 위에 팀 카드(surface)를 바로 둔다, 내 줄·내 카드는 면 차이(테두리 없음) */
.l-panel { margin: 0 var(--space-16) var(--space-12); padding: 0 var(--space-12) var(--space-12); }
/* 1024 미만은 겹친 여백을 줄인다: 패널 20 → 8, 팀 카드 8 → 4, 선수 줄 8 → 4(한쪽 36 → 16, 점검 F8) */
[data-board="mobile"] .l-panel { margin: 0 var(--space-8) var(--space-8); padding: 0; }
.l-teams { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: var(--space-12); }
/* K/D · 피해량 열이 있는 카드는 400 보다 좁아지면 위아래로 쌓는다(결정 기록 87장) */
.l-teams[data-stats] { grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); }
[data-board="mobile"] .l-teams { grid-template-columns: minmax(0, 1fr); gap: var(--space-8); }
/* 팀 카드(surface)는 행 면 위에 놓인다. 행 면 안의 --control-bg(surface)를 카드 안에서는 fill 로 되돌린다(스타 칩) */
.l-team { --control-bg: var(--fill); display: grid; gap: var(--space-4); padding: var(--space-12); border-radius: var(--radius-12); background: var(--surface); }
.l-team__head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); }
.l-team__bans { min-height: 28px; }
/* 값이 없는 전투의 열은 이름 · 파워 · 트로피(모바일은 이름 · 트로피)뿐이다(결정 기록 87장) */
.l-team__cols, .l-player { display: grid; grid-template-columns: minmax(0, 1fr) 40px 52px; align-items: center; column-gap: var(--space-8); }
.l-team[data-stats] :is(.l-team__cols, .l-player) { grid-template-columns: minmax(0, 1fr) 40px 52px 60px 52px; }
[data-board="mobile"] :is(.l-team__cols, .l-player) { grid-template-columns: minmax(0, 1fr) 40px; column-gap: var(--space-4); }
[data-board="mobile"] .l-team[data-stats] :is(.l-team__cols, .l-player) { grid-template-columns: minmax(0, 1fr) 38px 40px 40px; }
/* 피해량: 숫자 아래 막대. 색은 역할 막대와 같은 회색이고, 내 줄은 줄의 면이 fill 이라 바탕을 한 단계 진하게 한다 */
.l-damage { display: grid; gap: calc(var(--space-4) - 1px); text-align: right; font-variant-numeric: tabular-nums; }
.l-damage__bar { height: 4px; overflow: hidden; border-radius: var(--radius-pill); background: var(--fill); }
.l-damage__bar > span { display: block; height: 4px; border-radius: var(--radius-pill); background: var(--ink-3); }
.l-player[data-me] .l-damage__bar { background: var(--fill-hover); }
.l-team__cols { color: var(--ink-3); padding: var(--space-4) var(--space-8) 0; }
.l-team__cols .l-ico { justify-self: end; }
.l-team__list { list-style: none; padding: 0; display: grid; }
.l-player { min-height: 52px; padding: var(--space-4) var(--space-8); border-radius: var(--radius-8); }
[data-board="mobile"] .l-player { min-height: 48px; padding: var(--space-4); }
[data-board="mobile"] .l-player__who { gap: var(--space-6); }
[data-board="mobile"] .l-team { padding: var(--space-8) var(--space-4); }
[data-board="mobile"] .l-team__head, [data-board="mobile"] .l-team__bans { padding: 0 var(--space-4); }
[data-board="mobile"] .l-team__cols { padding: var(--space-4) var(--space-4) 0; }
.l-player[data-me] { background: var(--fill); }
.l-player__who { display: flex; align-items: center; gap: var(--space-8); min-width: 0; }
.l-player__name { display: grid; min-width: 0; }
.l-player__link { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); text-decoration: none; }
/* 선수 줄 · 순위 카드 전체를 누를 수 있게: 링크의 덮개가 줄(48 · 52px)을 덮는다 */
.l-player, .l-rank { position: relative; }
.l-player__link::after { content: ""; position: absolute; inset: 0; border-radius: var(--radius-8); }
.l-ranks { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--space-8); }
[data-board="mobile"] .l-ranks { grid-template-columns: repeat(2, minmax(0, 1fr)); }
/* 순위 카드 두 줄(6 + 24 + 4 + 18 + 6 = 58, 점검 F24 56~60). 내 카드만 surface 면, 나머지는 행 면(fill) 위에 면 없이(점검 F20) */
.l-rank { display: grid; align-content: center; gap: var(--space-4); padding: var(--space-6) var(--space-12); border-radius: var(--radius-8); }
.l-rank[data-me] { background: var(--surface); }
.l-rank__top { display: flex; align-items: center; gap: var(--space-6); min-width: 0; }
.l-rank__top > .isg-avatar { flex: none; }
.l-rank__no { flex: none; min-width: 24px; color: var(--ink-2); }
.l-rank__sub { display: flex; align-items: center; justify-content: space-between; gap: var(--space-6); min-width: 0; color: var(--ink-2); }
.l-rank__trophy { display: inline-flex; flex: none; align-items: center; gap: var(--space-4); color: var(--ink); }
.l-rank__trophy > img { object-fit: contain; }
.l-more { display: flex; justify-content: center; padding: var(--space-8) var(--space-16) var(--space-16); }
/* 목록 상태(조절 '목록 상태'): 와이어프레임 데스크탑의 '목록의 다른 상태' 견본 */
.l-when { display: none; }
[data-list="list"] .l-when[data-when~="list"], [data-list="end"] .l-when[data-when~="end"],
[data-list="error"] .l-when[data-when~="error"], [data-list="empty"] .l-when[data-when~="empty"],
[data-list="no-result"] .l-when[data-when~="no-result"] { display: block; }
[data-list="error"] .isg-state.l-when[data-when~="error"], [data-list="empty"] .isg-state.l-when[data-when~="empty"],
[data-list="no-result"] .isg-state.l-when[data-when~="no-result"] { display: grid; }
/* 사이드 · 모바일 카드 */
/* 행 폭은 480 까지: 1024 에서 사이드가 아래로 내려가 카드가 976 이 되어도 이름과 승률이 벌어지지 않게(점검 F11) */
.l-moderows { list-style: none; padding: 0; display: grid; max-width: 480px; }
.l-moderow { display: grid; grid-template-columns: minmax(0, 1fr) auto 56px; align-items: center; gap: var(--space-12); min-height: var(--row-h-desktop); }
[data-board="mobile"] .l-moderow { min-height: var(--row-h-mobile); }
'''

# 승패 표시는 디자인 시스템 ResultBadge(결과 글자 + 행 면 isg-result-row)가 맡는다(결정 기록 56 · 57장).
# 화면이 조립하는 자리만 남긴다: 팀 결과는 팀 이름 바로 옆(오른쪽 끝에 두면 내 패배를 읽다 상대의 '승리'가 먼저 보인다, 외부 검토)
CSS_RESULT = '''.l-team__head { justify-content: flex-start; min-height: 24px; }
'''

HEAD_CLOSE = '''</style>
</helmet>
'''

HEAD = HEAD_OPEN + CSS_PROFILE + CSS_BATTLE + CSS_RESULT + HEAD_CLOSE

TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["light","dark"],"default":"light"},"listState":{"editor":"enum","options":["list","end","error","empty","no-result"],"default":"list"},"pctState":{"editor":"enum","options":["shown","none"],"default":"shown"},"rankState":{"editor":"enum","options":["shown","none"],"default":"shown"},"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
  renderVals() {
    // listState: 와이어프레임 데스크탑의 '목록의 다른 상태' 견본(목록 · 목록 끝 · 불러오기 실패 · 기록 없음 · 필터 결과 없음)
    // 필터 결과 없음은 유형 '친선' 을 고른 상태다(점검 F2). 나머지는 '전체'.
    const listState = this.props.listState ?? 'list';
    const type = listState === 'no-result' ? 'friendly' : 'all';
    const on = (t) => (type === t ? 'true' : 'false');
    // pctState: 백분위(상위 N%%) 값이 있는 모양(shown)과 없는 모양(none, API 실패 · 값 없음)
    // rankState: 경쟁전 기록이 있는 모양(shown)과 기록이나 지금 랭크가 없는 모양(none)
    return { theme: this.props.theme ?? 'light', listState: listState, pctState: this.props.pctState ?? 'shown', rankState: this.props.rankState ?? 'shown',
      typeAll: on('all'), typeTrophy: on('trophy'), typeRanked: on('ranked'), typeFriendly: on('friendly'), typeOther: on('other') };
  }
}
</script>
</body>
</html>
'''

if __name__ == "__main__":
    for name, fn, title, size in (("PlayerDesktop", desktop, "플레이어 배틀 — 데스크탑", (1440, 2600)),
                                  ("PlayerMobile", mobile, "플레이어 배틀 — 모바일", (390, 3040))):
        (PROJECT / ("%s.dc.html" % name)).write_text(HEAD % title + fn() + TAIL % size, encoding="utf-8")
        print("%s.dc.html" % name)
