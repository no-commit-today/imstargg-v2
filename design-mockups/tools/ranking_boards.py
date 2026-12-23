"""랭킹 보드(RankingDesktop · RankingMobile)를 만든다. 계획 Task 16, 조사 notes/stage3-ranking-club.md 2장.

실행: python3 -I design-mockups/tools/ranking_boards.py
- 플레이어 탭만 그린다(와이어프레임 그대로). 클럽 · 브롤러별 탭은 링크만 있다.
- 이름 · 클럽은 와이어프레임 예시다(실제 랭킹 이름을 쓰지 않는다). 아이콘 그림은 서비스 CDN 의 플레이어 아이콘이다.
- 표(디자인 시스템 isg-table--ranking, 결정 기록 78장): 순위 칸에 1 · 2 · 3 배지, 변동은 바뀐 행에만 순위 아래. 클럽은 두 자리에 같은 이름을 넣고 폭이 하나만 보인다:
  744 이상은 끝 열, 미만은 이름 아래.
- 1200 이상은 옆 칸 300 에 한국 TOP 5 · 클럽 TOP 5. 지금 고른 것이 글로벌 플레이어라 둘 다 겹치지 않는다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import parts  # noqa: E402
import stage3_common as c  # noqa: E402

# (순위, 변동, 이름, 클럽, 트로피, 아이콘 번호). 변동 None = 신규, 0 = 변동 없음. 아이콘 None = 첫 글자(와이어프레임 17위)
ROWS = [
    (1, 0, "Moonlight", "별빛 클럽", 98412, "28000624"),
    (2, 2, "제로투", "새벽 브롤", 97880, "28001238"),
    (3, -1, "KR 하늘", "서울 스타즈", 97215, "28000982"),
    (4, -1, "브롤러킹", "새벽 브롤", 96904, "28000010"),
    (5, 0, "Nova", "별빛 클럽", 95770, "28000175"),
    (6, 3, "도토리", "한강 크루", 95102, "28000244"),
    (7, 0, "Lumi", "Team Nova KR", 94688, "28000023"),
    (8, -2, "은하수", "서울 스타즈", 94120, "28001079"),
    (9, 1, "Kairo", "새벽 브롤", 93547, "28000518"),
    (10, -1, "포도맛", "별빛 클럽", 93011, "28001239"),
    (11, None, "파란불꽃", "한강 크루", 92480, "28000635"),
    (12, 5, "Riven", "한강 크루", 91936, "28000210"),
    (13, 0, "고양이손", "새벽 브롤", 91402, "28000139"),
    (14, -3, "Haru", "서울 스타즈", 90875, "28001370"),
    (15, 1, "별똥별", "별빛 클럽", 90310, "28000030"),
    (16, -1, "Ace_K", "Team Nova KR", 89764, "28000040"),
    (17, 0, "모래시계", None, 89205, None),
    (18, 2, "Sora", "서울 스타즈", 88690, "28000000"),
    (19, -2, "단팥빵", "새벽 브롤", 88142, "28000020"),
    (20, 0, "Blitz", "서울 스타즈", 87598, "28001238"),
]
# 옆 칸(와이어프레임 예시 값). 한국 순위는 글로벌 표의 값보다 낮고, 클럽 트로피는 멤버 서른의 합이라 자릿수가 크다
KOREA = [("김두부", 86940, "28000402"), ("모찌", 86215, "28001239"), ("한강라면", 85730, "28000139"), ("Sonic", 84902, "28000210"), ("노을", 84466, "28001370")]
CLUBS = [("별빛 클럽", 2684120, "8000029"), ("새벽 브롤", 2651904, "8000023"), ("서울 스타즈", 2640337, "8000018"), ("한강 크루", 2598210, "8000021"), ("Team Nova KR", 2571866, "example_0")]


def face(name, pid):
    img = '<img class="isg-avatar__img" src="%s" alt="">' % c.ASSETS["player"][pid] if pid else ''
    return ('<span class="isg-avatar isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">%s</span>%s</span>'
            % (name[0], img))


def table(shape):
    href = "PlayerDesktop.dc.html" if shape == "desktop" else "PlayerMobile.dc.html"
    rows = []
    for rank, move, name, club, trophies, pid in ROWS:
        club = club or "클럽 없음"
        rows.append('          <tr class="isg-table__row"><td class="isg-table__rank isg-col-rank">%s</td>'
                    '<td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span><span class="isg-table__sub isg-table__sub-mobile">%s</span></div></div>'
                    '<a class="isg-table__link" href="%s" aria-label="%s"></a></td>'
                    '<td class="isg-num"><span class="isg-table__strong">%s</span></td><td class="isg-col-club isg-col-desktop">%s</td></tr>\n'
                    % (parts.rank_cell(rank, move), face(name, pid), name, club, href, name, c.num(trophies), club))
    # 실제 화면은 받은 200줄을 한 번에 다 보인다(사람 결정 2026-12-20, 결정 기록 77장). 보드는 예시 20줄만 그린다.
    return ('    <div class="isg-table-wrap">\n'
            '      <table class="isg-table isg-table--ranking" data-shape="%s" aria-label="글로벌 플레이어 트로피 랭킹">\n'
            '        <thead><tr><th class="isg-col-rank" scope="col">순위</th>'
            '<th class="isg-col-name" scope="col">플레이어</th><th class="isg-col-count isg-num" scope="col">트로피</th><th class="isg-col-club isg-col-desktop" scope="col">클럽</th></tr></thead>\n'
            '        <tbody>\n%s        </tbody>\n      </table>\n    </div>\n'
            % (shape, "".join(rows)))


def tabs(shape):
    """랭킹 종류: 플레이어(지금) · 클럽 · 브롤러별. 클럽 · 브롤러별 탭은 보드가 없어 href="#" 이다(와이어프레임 그대로)."""
    items = [("플레이어", True), ("클럽", False), ("브롤러별", False)]
    links = "".join('<a class="isg-tabs__tab" href="#"%s><span class="isg-tabs__name" data-label="%s">%s</span></a>'
                    % (' aria-current="page"' if cur else '', label, label) for label, cur in items)
    return '<nav class="isg-tabs" data-shape="%s" aria-label="랭킹 종류">%s</nav>' % (shape, links)


def filters(shape):
    return ('<div class="isg-filterbar" data-shape="%s" role="group" aria-label="거르기">%s</div>'
            % (shape, c.select("국가", "글로벌")))


CSS = '''.l-contain { object-fit: contain; }
'''


def side():
    korea = [parts.top_row(i, face(n, pid), n, c.num(t), "PlayerDesktop.dc.html") for i, (n, t, pid) in enumerate(KOREA, 1)]
    clubs = [parts.top_row(i, '<span class="isg-avatar isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">%s</span>'
                              '<img class="isg-avatar__img l-contain" src="%s" alt=""></span>' % (n[0], c.ASSETS["club"][b]), n, c.num(t), "ClubDesktop.dc.html")
             for i, (n, t, b) in enumerate(CLUBS, 1)]
    return (parts.side_card("한국 TOP 5", korea, "#korea", card_id="side-korea")
            + parts.side_card("클럽 TOP 5", clubs, "#clubs", card_id="side-clubs"))


def desktop():
    row = '<div class="isg-tabrow">%s%s</div>' % (tabs("desktop"), filters("desktop"))
    main = "    %s\n" % parts.cols(row + "\n" + table("desktop"), side(), "다른 랭킹")
    return (c.head("랭킹 — 데스크탑", CSS) + c.page_desktop("ranking", main, main_cls="", pad_top="var(--space-20)", hero=parts.page_head("desktop", "ranking"))
            + c.tail((1440, 1640)))


def mobile():
    main = '    <div class="isg-tabrow">%s%s</div>\n%s' % (tabs("mobile"), filters("mobile"), table("mobile"))
    return c.head("랭킹 — 모바일", CSS) + c.page_mobile("ranking", main, main_cls="l-stack-12", pad_top="var(--space-12)",
                                                               hero=parts.page_head("mobile", "ranking")) + c.tail((390, 1460))


if __name__ == "__main__":
    c.write("RankingDesktop", desktop())
    c.write("RankingMobile", mobile())
