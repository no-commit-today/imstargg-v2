"""통합 검색 결과 보드(SearchDesktop · SearchMobile)를 만든다. 계획 Task 18, 조사 notes/stage3-search.md.

실행: python3 -I design-mockups/tools/search_boards.py
- 검색창에서 Enter 를 누른 뒤의 결과 화면이다. 입력 중 드롭다운(SearchDropdown)은 그리지 않는다.
  다만 모바일 검색 화면의 입력 전(최근 검색 있음 · 0건)은 이 보드의 state 로 그린다(점검 F16). 데스크탑 입력 전은 Main 보드다.
- 플레이어 · 클럽 이름 · 태그는 와이어프레임 예시다. 아이콘 · 배지 · 초상은 서비스 CDN, 랭크 그림은 프런트 에셋이다.
- 조절 state: result(기본, '콜트') · none('콜트123456', 결과 없음) · tag('#2PQ9L8YV', 아직 모으지 않은 태그).
  모바일만 recent(입력 전, 최근 검색) · recent-empty(입력 전, 최근 검색 0건)가 더 있다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import player_boards as pb  # noqa: E402
import stage3_common as c  # noqa: E402
import state_pins  # noqa: E402

QUESTION = '<circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><path d="M12 17h.01"></path>'
# (이름, 태그, 클럽, 랭크 키, 랭크 이름, 트로피, 아이콘). 클럽 None = 클럽 없음, 아이콘 None = 첫 글자
PLAYERS = [
    ("콜트", "#Y2R8QPL9C", "콜트 연구회", None, None, 27360, "28000175"),  # 이름이 꼭 맞는 사람을 먼저(외부 검토 2026-12-06)
    ("콜트장인", "#VP2GQ0LYC", "브롤 연구소", "masters_2", "마스터 II", 42096, "28000020"),
    ("콜트러버", "#2Q8YLJ0RP", "새벽 원정대", "legendary_3", "전설 III", 38410, "28000624"),
    ("불꽃콜트", "#L0PY2QG8C", None, None, None, 31902, None),
    ("콜트원툴", "#9GQ2LYP0J", "골든 리그", "mythic_1", "신화 I", 29775, "28000982"),
    ("명사수콜트", "#QJ0L2Y8PG", "브롤 연구소", "diamond_2", "다이아몬드 II", 24118, "28001079"),
    ("콜트짱", "#P8LQ0YR2J", None, None, None, 19452, None),
    ("콜트와 쉘리", "#C0YQ8L2PG", "새벽 원정대", None, None, 15031, "28000635"),
    ("콜트킹", "#R2PL9QY0C", None, None, None, 9880, "28000210"),
    ("콜트123", "#J8Y2QL0PR", None, None, None, 4212, None),
]
# (이름, 태그, 멤버, 트로피, 배지)
CLUBS = [("콜트 연구회", "#2PQ9L8YV", "27/30", 812440, "8000029"), ("콜트 사랑", "#8LQY2P0RG", "19/30", 402115, "8000023"),
         ("우리는 콜트", "#Q0YL8P2GC", "8/30", 96300, "8000018")]
UNKNOWN_TAG = "#2PQ9L8YV"


def hl(name):
    """이름에서 검색어와 맞는 부분. 디자인 시스템 규칙(요청 10 C-12 반영판): 제목 바로 아래 mark 만 ink · 굵게, 나머지 이름 글자는 ink-2."""
    return name.replace("콜트", '<mark>콜트</mark>')


def face(name, pid):
    img = '<img class="isg-avatar__img" src="%s" alt="">' % c.ASSETS["player"][pid] if pid else ''
    return '<span class="isg-avatar isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">%s</span>%s</span>' % (name[0], img)


def card(key, shape, title, inner):
    return ('<section class="isg-card" data-shape="%s" aria-labelledby="%s"><header class="isg-card__head"><h2 id="%s" class="isg-card__title">%s</h2></header>%s</section>'
            % (shape, key, key, title, inner))


def table(shape, label_id, head, rows):
    return ('<div class="isg-table-wrap"><table class="isg-table" data-shape="%s" aria-labelledby="%s"><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>'
            % (shape, label_id, head, "".join(rows)))


def brawler_card(shape):
    s = shape[0]
    href = "BrawlerDesktop.dc.html" if shape == "desktop" else "BrawlerMobile.dc.html"
    row = ('<tr class="isg-table__row"><td><div class="isg-table__who"><span class="isg-avatar" data-rarity="rare"><span class="isg-avatar__initial" aria-hidden="true">콜</span>'
           '<img class="isg-avatar__img" src="%s" alt=""></span><div class="isg-table__name"><span class="isg-table__title">%s</span>'
           '<span class="isg-table__sub"><img class="isg-mark isg-table__role" src="%s" alt="대미지 딜러" title="대미지 딜러"></span></div></div>'
           '<a class="isg-table__link" href="%s" aria-label="콜트"></a></td>'
           '<td class="isg-col-tier"><span class="isg-tier isg-tier--s" role="img" aria-label="티어 S">S</span></td>'
           '<td class="isg-num"><span class="isg-table__strong">55.8%%</span></td></tr>'
           % (c.ASSETS["portrait"]["16000001"], hl("콜트"), c.ASSETS["role"]["damage"], href))
    # 첫 열 머리가 카드 제목('브롤러')과 겹치면 '이름'(점검 F40). 클럽 · 플레이어 카드도 같다
    head = ('<th scope="col">이름</th><th class="isg-col-tier" scope="col">티어</th><th class="isg-col-num isg-num" scope="col">승률</th>')
    return card("%s-brawler" % s, shape, "브롤러", table(shape, "%s-brawler" % s, head, [row]))


def players_card(shape):
    s = shape[0]
    href = "PlayerDesktop.dc.html" if shape == "desktop" else "PlayerMobile.dc.html"
    rows = []
    # 모바일은 셋만 보이고 '더 보기'로 편다. 열 명을 다 두면 첫 화면에 클럽 묶음이 보이지 않는다(외부 검토 2026-12-06)
    for name, tag, club, rk, rname, trophies, pid in (PLAYERS if shape == "desktop" else PLAYERS[:3]):
        if shape == "desktop":
            rank = ('<span class="l-rankcell"><img src="%s" alt="">%s</span>' % (c.ASSETS["ranked"][rk], rname) if rk
                    else '<span class="l-none" aria-hidden="true">–</span><span class="isg-sr">기록 없음</span>')
            rows.append('<tr class="isg-table__row"><td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span>'
                        '<span class="isg-table__sub">%s</span></div></div><a class="isg-table__link" href="%s" aria-label="%s"></a></td>'
                        '<td class="l-dim">%s</td><td class="l-col-rankname">%s</td><td class="isg-num">%s</td></tr>'
                        % (face(name, pid), hl(name), tag, href, name, club or '<span class="l-none">클럽 없음</span>', rank, c.num(trophies)))
        else:
            # 보조 줄: 태그 · 경쟁전 랭크(16px 그림 + 이름, 랭크 없으면 뺀다) · 클럽(점검 F33, 데스크탑은 랭크 열)
            rank = (' · <span class="l-subrank"><img src="%s" alt="">%s</span>' % (c.ASSETS["ranked"][rk], rname)) if rk else ''
            rows.append('<tr class="isg-table__row"><td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span>'
                        '<span class="isg-table__sub">%s%s · %s</span></div></div><a class="isg-table__link" href="%s" aria-label="%s"></a></td>'
                        '<td class="isg-num">%s</td></tr>'
                        % (face(name, pid), hl(name), tag, rank, club or "클럽 없음", href, name, c.num(trophies)))
    if shape == "desktop":
        head = ('<th scope="col">이름</th><th scope="col">클럽</th><th class="l-col-rankname" scope="col">랭크</th>'
                '<th class="isg-col-count isg-num" scope="col">트로피</th>')
    else:
        head = '<th scope="col">이름</th><th class="isg-col-count isg-num" scope="col">트로피</th>'
    more = '<div class="l-more"><button class="isg-btn isg-btn--secondary" type="button">더 보기</button></div>'
    return card("%s-players" % s, shape, "플레이어", table(shape, "%s-players" % s, head, rows) + more)


def club_row(shape, name, tag, members, trophies, badge, match="name"):
    """match: 검색어와 맞는 쪽(name · tag). tag 상태에서는 태그가 맞는 부분이다(새 눈 검토 3)."""
    title = hl(name) if match == "name" else name
    sub_tag = tag if match == "name" else '<mark>%s</mark>' % tag
    return ('<tr class="isg-table__row"><td><div class="isg-table__who"><span class="isg-avatar isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">%s</span>'
            '<img class="isg-avatar__img l-contain" src="%s" alt=""></span><div class="isg-table__name"><span class="isg-table__title">%s</span>'
            '<span class="isg-table__sub"><span class="isg-table__sub-text">%s</span> <span class="isg-table__sub-num">· 멤버 %s</span></span></div></div>'
            '<a class="isg-table__link" href="%s" aria-label="%s"></a></td><td class="isg-num">%s</td></tr>'
            % (name[0], c.ASSETS["club"][badge], title, sub_tag, members, "ClubDesktop.dc.html" if shape == "desktop" else "ClubMobile.dc.html", name, c.num(trophies)))


def clubs_card(shape, rows, key):
    head = '<th scope="col">이름</th><th class="isg-col-count isg-num" scope="col">트로피</th>'
    return card(key, shape, "클럽", table(shape, key, head, rows))


def tag_players_card(shape):
    """#태그 검색: 아직 모으지 않은 태그의 행. 누르면 플레이어·클럽 없음 화면으로 간다(조사 4장 3)."""
    s = shape[0]
    href = "PlayerNotFoundDesktop.dc.html" if shape == "desktop" else "PlayerNotFoundMobile.dc.html"
    row = ('<tr class="isg-table__row"><td><div class="isg-table__who"><span class="isg-avatar isg-avatar--neutral">%s</span>'
           '<div class="isg-table__name"><span class="isg-table__title">%s</span></div></div>'
           '<a class="isg-table__link" href="%s" aria-label="%s 플레이어 불러오기"></a></td>'
           '<td class="l-go">불러오기%s</td></tr>' % (c.icon(c.USER), UNKNOWN_TAG, href, UNKNOWN_TAG, c.icon(c.CHEVRON_RIGHT, "isg-icon isg-icon--sm")))
    head = '<th scope="col">이름</th><th class="isg-col-count" scope="col"><span class="isg-sr">불러오기</span></th>'
    return card("%s-tag-players" % s, shape, "플레이어", table(shape, "%s-tag-players" % s, head, [row]))


X_PATHS = '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'
# 최근 검색 견본(점검 F16): 플레이어 · 이벤트 · 브롤러 · 클럽 한 줄씩. 이름은 와이어프레임 예시다
RECENT = [("player", "HelloWorld", "#88J8Q9RPV", "28000000"), ("event", "하이스트 · 뜨거운 감자", "이벤트", (2, 15000053)),
          ("brawler", "콜트", "대미지 딜러", "16000001"), ("club", "브롤 연구소", "#2PQ9L8YV", "8000029")]


def recent_drop(shape, empty):
    """디자인 시스템 SearchDropdown 의 입력 전(최근 검색). 1024 미만은 isg-searchdrop--page(헤더 아래 전체 폭), 이상은 isg-float.
    0건은 같은 묶음 머리에 짧은 문구 하나(StateView 처럼 이유를 풀어 쓰지 않는다), '모두 지우기' 는 없다.
    묶음 머리는 h2 다: 홈 · 모바일 검색 화면의 입력 전에는 h1 바로 다음이라 디자인 시스템 견본의 h3 은 단계를 건너뛴다(디자인 검사)."""
    cls = "isg-searchdrop isg-searchdrop--page" if shape == "mobile" else "isg-searchdrop isg-float"
    gid = "%s-recent%s" % (shape[0], "-0" if empty else "")  # 두 상태가 한 보드에 함께 있어 ID 를 가른다
    if empty:
        body = '<p class="isg-searchdrop__empty">최근 검색이 없어요</p>'
        clear = ''
    else:
        items = []
        for kind, title, sub, ref in RECENT:
            if kind == "player":
                face_html = ('<span class="isg-avatar isg-avatar--neutral" aria-hidden="true"><span class="isg-avatar__initial">%s</span>'
                             '<img class="isg-avatar__img" src="%s" alt=""></span>' % (title[0], c.ASSETS["player"][ref]))
                href = "PlayerDesktop.dc.html" if shape == "desktop" else "PlayerMobile.dc.html"
            elif kind == "event":
                face_html = ('<span class="isg-mode isg-mode--tile" data-mode="heist" aria-hidden="true"><span class="isg-mode__tile" aria-hidden="true">'
                             '<img src="%s" alt=""></span></span>' % c.ASSETS["mode"][str(ref[0])])
                href = "MapDesktop.dc.html" if shape == "desktop" else "MapMobile.dc.html"
            elif kind == "brawler":
                face_html = ('<span class="isg-avatar" data-rarity="rare" aria-hidden="true"><span class="isg-avatar__initial">%s</span>'
                             '<img class="isg-avatar__img" src="%s" alt=""></span>' % (title[0], c.ASSETS["portrait"][ref]))
                href = "BrawlerDesktop.dc.html" if shape == "desktop" else "BrawlerMobile.dc.html"
            else:
                face_html = ('<span class="isg-avatar isg-avatar--neutral" aria-hidden="true"><span class="isg-avatar__initial">%s</span>'
                             '<img class="isg-avatar__img l-contain" src="%s" alt=""></span>' % (title[0], c.ASSETS["club"][ref]))
                href = "ClubDesktop.dc.html" if shape == "desktop" else "ClubMobile.dc.html"
            items.append('<li class="isg-searchdrop__item"><a class="isg-searchdrop__row" href="%s">%s<span class="isg-searchdrop__main">'
                         '<span class="isg-searchdrop__title">%s</span><span class="isg-searchdrop__sub">%s</span></span></a>'
                         '<button class="isg-searchdrop__remove isg-btn isg-btn--icon" type="button" aria-label="%s 지우기">%s</button></li>'
                         % (href, face_html, title, sub, title, c.icon(X_PATHS)))
        body = '<ul class="isg-searchdrop__list">%s</ul>' % "".join(items)
        clear = '<button class="isg-btn isg-btn--text" type="button">모두 지우기</button>'
    return ('<div class="%s" role="region" aria-label="통합 검색"><section class="isg-searchdrop__group" aria-labelledby="%s">'
            '<div class="isg-searchdrop__head"><h2 class="isg-searchdrop__title-h" id="%s">최근 검색</h2>%s</div>%s</section></div>'
            % (cls, gid, gid, clear, body))


def none_card(shape):
    return ('<div class="isg-card" data-shape="%s"><div class="isg-state" data-type="no-result">%s'
            '<p class="isg-state__msg" role="status">{{noneMsg}}</p></div></div>' % (shape, state_pins.pin("no-result")))


def guide_btn(extra_style):
    return ('<button class="isg-btn isg-btn--text" type="button" aria-haspopup="dialog" style="%s">%s태그 찾는 법</button>'
            % (extra_style, c.icon(QUESTION)))


CSS = '''/* 통합 검색 결과(Task 18) */
.l-none { color: var(--ink-3); }
.l-contain { object-fit: contain; }
.l-dim { color: var(--ink-2); }
.l-col-rankname { width: 140px; }
.l-rankcell { display: inline-flex; align-items: center; gap: var(--space-6); color: var(--ink-2); white-space: nowrap; }
.l-rankcell > img { flex: none; width: 20px; height: 20px; object-fit: contain; }
.l-go { color: var(--ink-2); text-align: right; white-space: nowrap; }
.l-go > .isg-icon { vertical-align: middle; }
.l-more { display: flex; justify-content: center; padding: var(--space-4) var(--space-16) var(--space-12); }
/* 본문 열 기준 폭 640: 1024 에서도 640 + 300 + 간격 24 = 964 ≤ 976 이라 플레이어 | 클럽 두 단이 선다(사람 결정 2026-12-07 '두 단 유지', 점검 F14) */
.l-col-main { flex-basis: 640px; }
/* 모바일 보조 줄의 경쟁전 랭크: 16px 그림 + 이름(점검 F33) */
.l-subrank { display: inline-flex; align-items: center; gap: var(--space-2); vertical-align: top; }
.l-subrank > img { flex: none; width: 16px; height: 16px; object-fit: contain; }
/* 입력 전 최근 검색(모바일 검색 화면): 헤더 아래 전체 폭에 깐다(디자인 시스템 SearchDropdown --page, 점검 F16) */
.l-recent-page { margin: 0 calc(-1 * var(--space-16)); }
/* 조절 state: 지금 상태의 묶음만 보인다 */
[data-state="result"] .l-st:not(.l-st-result), [data-state="none"] .l-st:not(.l-st-none), [data-state="tag"] .l-st:not(.l-st-tag),
[data-state="recent"] .l-st:not(.l-st-recent), [data-state="recent-empty"] .l-st:not(.l-st-recent-empty) { display: none; }
[data-state^="recent"] .l-guide { display: none; }
'''

QUERY = "({result: '콜트', none: '콜트123456', tag: '#2PQ9L8YV', recent: '', 'recent-empty': ''})[this.props.state ?? 'result']"
COMPUTED = ["query: %s" % QUERY, "heading: (%s) ? \"'\" + %s + \"' 검색 결과\" : '통합 검색'" % (QUERY, QUERY),
            "noneMsg: \"'\" + %s + \"' 검색 결과가 없어요\"" % QUERY]
STATE = [("state", ["result", "none", "tag"], "result", "result 검색 결과 · none 결과 없음 · tag 아직 모으지 않은 #태그")]
STATE_MOBILE = [("state", ["result", "none", "tag", "recent", "recent-empty"], "result",
                 "result 검색 결과 · none 결과 없음 · tag 아직 모으지 않은 #태그 · recent 입력 전 최근 검색 · recent-empty 입력 전 최근 검색 0건")]


def desktop():
    d = "desktop"
    result = ('<div class="l-cols l-st l-st-result"><div class="l-col-main l-stack-24">%s%s</div><div class="l-col-side">%s</div></div>'
              % (brawler_card(d), players_card(d), clubs_card(d, [club_row(d, *x) for x in CLUBS], "d-clubs")))
    none = '<div class="l-st l-st-none">%s</div>' % none_card(d)
    tag = ('<div class="l-cols l-st l-st-tag"><div class="l-col-main">%s</div><div class="l-col-side">%s</div></div>'
           % (tag_players_card(d), clubs_card(d, [club_row(d, *CLUBS[0], match="tag")], "d-tag-clubs")))
    main = ('    <div class="l-row-8" style="justify-content: space-between"><h1 class="title-1 l-reset">{{heading}}</h1>%s</div>\n'
            '    %s\n    %s\n    %s\n' % (guide_btn("margin-right: calc(-1 * var(--space-12))"), result, none, tag))
    page = c.page_desktop("none", main, attrs=' data-state="{{state}}"', main_cls="l-stack-24")
    page = page.replace('<dc-import name="HeaderDesktop" current="none"', '<dc-import name="HeaderDesktop" current="none" query="{{query}}"', 1)
    return (c.head("통합 검색 — 데스크탑", pb.CSS_BATTLE.split("/* 전투 행 */")[0] + CSS) + page + c.tail((1440, 1500), STATE, COMPUTED))


def mobile():
    m = "mobile"
    result = ('<div class="l-stack-16 l-st l-st-result">%s%s%s</div>'
              % (brawler_card(m), players_card(m), clubs_card(m, [club_row(m, *x) for x in CLUBS], "m-clubs")))
    none = '<div class="l-st l-st-none">%s</div>' % none_card(m)
    tag = '<div class="l-stack-16 l-st l-st-tag">%s%s</div>' % (tag_players_card(m), clubs_card(m, [club_row(m, *CLUBS[0], match="tag")], "m-tag-clubs"))
    recent = '<div class="l-st l-st-recent l-recent-page">%s</div>' % recent_drop(m, False)
    recent_empty = '<div class="l-st l-st-recent-empty l-recent-page">%s</div>' % recent_drop(m, True)
    main = ('    <h1 class="isg-sr">{{heading}}</h1>\n'
            # 위 한 줄에는 메뉴가 있어 검색 칸은 본문 첫 줄이다(결정 기록 78장). 칸이 바로 보여 위 한 줄의 검색 아이콘은 뺀다
            '    <form class="l-row-8" role="search" action="SearchMobile.dc.html" style="flex-wrap: nowrap"><label class="isg-search" style="flex: 1; min-width: 0">%s<input class="isg-search__input" type="search" name="q" value="{{query}}" placeholder="#태그 또는 이름" aria-label="통합 검색">'
            '<button class="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기">%s</button></label></form>\n'
            '    <div class="l-row-8 l-guide" style="justify-content: flex-end; margin-top: calc(-1 * var(--space-8))">%s</div>\n'
            '    %s\n    %s\n    %s\n    %s\n    %s\n' % (c.icon(c.SEARCH), c.icon(c.X), guide_btn("margin-right: calc(-1 * var(--space-12))"), result, none, tag, recent, recent_empty))
    page = c.page_mobile("none", main, attrs=' data-state="{{state}}"', main_cls="l-stack-12", pad_top="var(--space-12)")
    page = page.replace('<dc-import name="TopBarMobile" current="none"', '<dc-import name="TopBarMobile" current="none" search="{{false}}"', 1)
    assert 'search="{{false}}"' in page
    return c.head("통합 검색 — 모바일", pb.CSS_BATTLE.split("/* 전투 행 */")[0] + CSS) + page + c.tail((390, 1160), STATE_MOBILE, COMPUTED)


if __name__ == "__main__":
    c.write("SearchDesktop", desktop())
    c.write("SearchMobile", mobile())
