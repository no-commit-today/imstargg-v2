"""클럽 상세 보드(ClubDesktop · ClubMobile)를 만든다. 계획 Task 17, 조사 notes/stage3-ranking-club.md 3장.

실행: python3 -I design-mockups/tools/club_boards.py
- 값은 와이어프레임 예시다(클럽 · 멤버 이름은 실제 이름이 아니다). 배지 · 아이콘 그림은 서비스 CDN 그림이다.
- 머리 카드 · P1 은 플레이어 보드의 조립 모양(player_boards CSS_PROFILE, 결정 기록 26장)을 다시 쓴다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import player_boards as pb  # noqa: E402
import stage3_common as c  # noqa: E402

CLUB = {"name": "브롤 연구소", "tag": "#2YQ8L0CC", "type": "가입 신청 필요", "badge": "8000021", "updated": "최근 업데이트: 10분 전",
        "intro": ("매일 저녁 9시 클럽 리그 함께 · 주간 클럽 퀘스트 참여 필수 · 3주 미접속 시 정리합니다 · 경쟁전 같이 할 분 환영, "
                  "디스코드 공지방에서 시간 맞춰요 · 신입은 첫 주 시니어가 함께 돌며 맵·조합을 알려 드립니다 · 비매너 채팅은 바로 내보냅니다")}
# (순위, 이름, 태그, 역할, 트로피, 아이콘). 28명 중 앞 15명, 트로피 높은 순(와이어프레임 예시). 아이콘 None = 첫 글자
MEMBERS = [
    (1, "별빛토끼", "#9QV2L8PYR", "부회장", 52410, "28000175"),
    (2, "연구소장", "#2LQ0YRG8C", "회장", 48920, "28001370"),
    (3, "NightOwl", "#8PJU2C9QL", "시니어", 46305, "28000139"),
    (4, "하늘다람쥐", "#YC0R28LPJ", "부회장", 44870, "28000982"),
    (5, "ZeroCool", "#Q8L9YJ2VG", "시니어", 43512, "28001079"),
    (6, "콜트장인", "#VP2GQ0LYC", "멤버", 42096, "28000020"),
    (7, "젬수집가", "#L9R8Q2PJU", "시니어", 41388, "28000635"),
    (8, "브롤학자", "#0GYP8LQ2R", "멤버", 40215, "28000023"),
    (9, "도토리", "#UQ9C2YL0P", "멤버", 39604, "28000010"),
    (10, "Kairo", "#J2P8YVQLC", "시니어", 38950, "28001238"),
    (11, "밤하늘", "#RL0Q9GY2U", "멤버", 38122, "28001239"),
    (12, "파이퍼원툴", "#C8YQ2LJ9P", "멤버", 37480, "28000210"),
    (13, "HelloWorld", "#88J8Q9RPV", "시니어", 36670, "28000000"),
    (14, "감자튀김", "#P9L2UQ0YG", "멤버", 36215, None),
    (15, "Moonlit", "#G2Y8RQLP0", "멤버", 35940, "28000030"),
]
# 트로피 분포(합 28명). None 은 필요 트로피 선 자리
DIST = [("5만+", 1), ("4.5–5만", 2), ("4–4.5만", 5), ("3.5–4만", 9), ("3–3.5만", 7), None, ("2.5–3만", 3), ("2–2.5만", 1), ("2만 미만", 0)]
DIST_MAX = 9


def badge():
    return ('<span class="isg-avatar isg-avatar--64 isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">브</span>'
            '<img class="isg-avatar__img l-contain" src="%s" alt=""></span>' % c.ASSETS["club"][CLUB["badge"]])


def tag_line():
    return ('<span>%s</span><button class="isg-btn isg-btn--icon" type="button" aria-label="태그 %s 복사">%s</button>'
            '<span class="l-tag caption">%s</span>' % (CLUB["tag"], CLUB["tag"], c.icon(c.COPY, "isg-icon isg-icon--sm"), CLUB["type"]))


def refresh():
    """디자인 시스템 RefreshButton. 클럽에는 전적이 없어 버튼 글자는 '갱신'이다(와이어프레임 · develop)."""
    return ('<div class="isg-refresh" data-state="ready"><button class="isg-btn isg-btn--primary" type="button">%s갱신</button>'
            '<div class="isg-refresh__info"><p class="isg-refresh__meta">%s</p></div></div>' % (c.icon(c.REFRESH), CLUB["updated"]))


def p1(shape):
    return ('<div class="isg-kpi-group l-kpi4" data-shape="%s" role="group" aria-label="클럽 핵심 지표">' % shape
            + pb.kpi(shape, "총 트로피", "1,024,330", [], c.ASSETS["front"]["icon_trophy"])
            + pb.kpi(shape, "멤버", "28/30", ["빈자리 2"])
            + pb.kpi(shape, "평균 트로피", "36,583", [])
            + pb.kpi(shape, "필요 트로피", "30,000", [])
            + '</div>')


def sort_head(label, on):
    """디자인 시스템 DataTable 정렬 머리. on 이면 내림차순(chevron-down)."""
    btn = ('<button class="isg-table__sort" type="button">%s%s%s</button>'
           % (label, c.icon(c.CHEVRONS_UP_DOWN, "isg-icon isg-icon--sm isg-table__sort-idle"), c.icon(c.CHEVRON_DOWN, "isg-icon isg-icon--sm isg-table__sort-on")))
    return btn, ' aria-sort="descending"' if on else ''


def members(shape):
    href = "PlayerDesktop.dc.html" if shape == "desktop" else "PlayerMobile.dc.html"
    rows = []
    for rank, name, tag, role, trophies, pid in MEMBERS:
        img = '<img class="isg-avatar__img" src="%s" alt="">' % c.ASSETS["player"][pid] if pid else ''
        face = ('<span class="isg-avatar isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">%s</span>%s</span>' % (name[0], img))
        rows.append('<tr class="isg-table__row"><td class="isg-table__rank isg-col-rank isg-col-desktop">%d</td>'
                    '<td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span><span class="isg-table__sub">%s</span></div></div>'
                    '<a class="isg-table__link" href="%s" aria-label="%s"></a></td><td class="l-col-role l-role">%s</td><td class="isg-num">%s</td></tr>'
                    % (rank, face, name, tag, href, name, role, c.num(trophies)))
    role_btn, role_sort = sort_head("역할", False)
    tro_btn, tro_sort = sort_head("트로피", True)
    return ('<div class="isg-table-wrap"><table class="isg-table" data-shape="%s" aria-label="클럽 멤버 목록"><thead><tr>'
            '<th class="isg-col-rank isg-col-desktop" scope="col">순위</th><th scope="col">멤버</th>'
            '<th class="l-col-role" scope="col"%s>%s</th><th class="isg-col-count isg-num" scope="col"%s>%s</th></tr></thead>'
            '<tbody>%s</tbody></table></div>'
            '<div class="l-more"><button class="isg-btn isg-btn--secondary" type="button">더 보기</button></div>'
            % (shape, role_sort, role_btn, tro_sort, tro_btn, "".join(rows)))


def dist():
    """트로피 분포: 디자인 시스템에 그래프가 없어 조립한다. 막대는 잉크 계열(노랑 없음), 필요 트로피 선은 점선이다."""
    items = []
    for d in DIST:
        if d is None:
            items.append('<li class="l-dist__line caption">필요 트로피 30,000</li>')
            continue
        label, n = d
        items.append('<li class="l-dist__row"><span class="caption l-dist__label">%s</span>'
                     '<span class="l-dist__track" aria-hidden="true"><span class="l-dist__bar" style="width: %.1f%%"></span></span>'
                     '<span class="data-strong l-num">%d명</span></li>' % (label, n * 100.0 / DIST_MAX, n))
    return '<ul class="l-reset l-dist" aria-label="트로피 구간별 멤버 수">%s</ul>' % "".join(items)


def crumbs():
    return ('<nav aria-label="경로"><ol class="l-row-4 small l-reset" style="list-style: none; padding: 0; color: var(--ink-2)">'
            '<li><a href="RankingDesktop.dc.html" style="color: var(--ink-2)">랭킹</a></li><li aria-hidden="true">›</li>'
            '<li><a href="#" style="color: var(--ink-2)">클럽</a></li><li aria-hidden="true">›</li>'
            '<li><span aria-current="page" style="color: var(--ink)">%s</span></li></ol></nav>' % CLUB["name"])


CSS = '''/* 클럽 상세(Task 17). 머리 카드 · P1 은 플레이어 보드의 조립 모양이다 */
.l-contain { object-fit: contain; }
/* 모바일 머리는 카드 없이 쪽 바탕 위라 칩 면을 fill-on-canvas 로(외부 검토 2026-12-06) */
[data-board="mobile"] .l-tag { background: var(--fill-on-canvas); }
.l-clamp2 { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.l-more { display: flex; justify-content: center; padding: var(--space-4) var(--space-16) var(--space-12); }
.l-col-role { width: 88px; }
.isg-table[data-shape="mobile"] .l-col-role { width: 64px; }
.l-role { color: var(--ink-2); }
.l-count { color: var(--ink-2); }
.l-head { display: flex; align-items: baseline; gap: var(--space-8); }
/* 트로피 분포 */
/* 행 폭은 480 까지: 1024 에서 카드가 넓어져도 막대가 824 까지 늘지 않게(점검 F11) */
.l-dist { display: grid; gap: var(--space-8); list-style: none; padding: 0; max-width: 480px; }
.l-dist__row { display: grid; grid-template-columns: 64px minmax(0, 1fr) 40px; align-items: center; column-gap: var(--space-8); }
.l-dist__label { color: var(--ink-2); }
.l-dist__track { height: 8px; border-radius: var(--radius-pill); background: var(--fill); overflow: hidden; }
.l-dist__bar { display: block; height: 100%; border-radius: var(--radius-pill); background: var(--ink-2); }
.l-dist__line { display: flex; align-items: center; gap: var(--space-8); color: var(--ink-3); }
.l-dist__line::before, .l-dist__line::after { content: ""; flex: 1; border-top: 1px dashed var(--line-control); }
/* 모바일 보기 전환(조절 view): 멤버 · 트로피 분포 가운데 하나만 */
[data-view="members"] .l-view-dist, [data-view="dist"] .l-view-members { display: none; }
.l-seg-full > .isg-seg__opt { flex: 1 1 0; }
'''


def desktop():
    profile = ('<section class="isg-card l-profile" data-shape="desktop" aria-labelledby="club-name">%s'
               '<div class="l-stack-4" style="flex: 1; min-width: 0"><h1 id="club-name" class="title-1 l-reset">%s</h1>'
               '<div class="l-row-8 small" style="color: var(--ink-2)">%s</div>'
               '<p class="small l-reset l-clamp2" style="color: var(--ink-2)">%s</p>'
               '</div>%s</section>'
               % (badge(), CLUB["name"], tag_line(), CLUB["intro"], refresh()))
    side = ('<section class="isg-card" data-shape="desktop" aria-labelledby="dist-title"><header class="isg-card__head">'
            '<h2 id="dist-title" class="isg-card__title">트로피 분포</h2></header><div class="isg-card__body">%s</div></section>' % dist())
    main_card = ('<section class="isg-card" data-shape="desktop" aria-labelledby="members-title"><header class="isg-card__head">'
                 '<h2 id="members-title" class="isg-card__title l-head">멤버<span class="small l-count">28명</span></h2></header>%s</section>'
                 % members("desktop"))
    main = ('    <div class="l-stack-16">%s\n    %s</div>\n    %s\n'
            '    <div class="l-cols"><div class="l-col-main">%s</div><div class="l-col-side">%s</div></div>\n'
            % (crumbs(), profile, p1("desktop"), main_card, side))
    return (c.head("클럽 — 데스크탑", pb.CSS_PROFILE + pb.CSS_BATTLE.split("/* 전투 행 */")[0] + CSS)
            + c.page_desktop("ranking", main, main_cls="l-stack-24", pad_top="var(--space-24)") + c.tail((1440, 1700)))


def mobile():
    head = ('<section class="l-stack-12" aria-labelledby="club-name"><div class="l-row-12" style="flex-wrap: nowrap">%s'
            '<div class="l-stack-4" style="min-width: 0"><h1 id="club-name" class="title-2 l-reset l-ellipsis">%s</h1>'
            '<div class="l-row-4 caption" style="color: var(--ink-2)">%s</div></div></div>%s</section>'
            % (badge(), CLUB["name"], tag_line(), refresh()))
    seg = ('<div class="isg-seg l-seg-full" role="radiogroup" aria-label="보기 전환">'
           '<button class="isg-seg__opt" type="button" role="radio" aria-checked="{{membersChecked}}">멤버</button>'
           '<button class="isg-seg__opt" type="button" role="radio" aria-checked="{{distChecked}}">트로피 분포</button></div>')
    members_block = ('<section class="l-stack-8 l-view-members" aria-labelledby="members-title">'
                     '<h2 id="members-title" class="title-section l-reset l-head">멤버<span class="caption l-count">28명</span></h2>'
                     '<div class="isg-card" data-shape="mobile">%s</div></section>' % members("mobile"))
    dist_block = ('<section class="isg-card l-view-dist" data-shape="mobile" aria-labelledby="dist-title"><header class="isg-card__head">'
                  '<h2 id="dist-title" class="isg-card__title">트로피 분포</h2></header><div class="isg-card__body">%s</div></section>' % dist())
    intro = ('<details class="isg-card isg-card--fold" data-shape="mobile"><summary class="isg-card__head"><h2 class="isg-card__title">클럽 소개</h2>%s</summary>'
             '<div class="isg-card__body"><p class="body-compact l-reset">%s</p></div></details>' % (c.icon(c.CHEVRON_DOWN), CLUB["intro"]))
    main = '    %s\n    %s\n    %s\n    %s\n    %s\n    %s\n' % (head, p1("mobile"), seg, members_block, dist_block, intro)
    return (c.head("클럽 — 모바일", pb.CSS_PROFILE + CSS)
            + c.page_mobile("ranking", main, title=CLUB["name"], attrs=' data-view="{{view}}"', main_cls="l-stack-16")
            + c.tail((390, 2300), [("view", ["members", "dist"], "members", "보기 전환(세그먼트). members 멤버 표 · dist 트로피 분포")],
                     ["membersChecked: (this.props.view ?? 'members') === 'members' ? 'true' : 'false'",
                      "distChecked: (this.props.view ?? 'members') === 'dist' ? 'true' : 'false'"]))


if __name__ == "__main__":
    c.write("ClubDesktop", desktop())
    c.write("ClubMobile", mobile())
