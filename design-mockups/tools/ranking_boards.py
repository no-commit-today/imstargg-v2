"""랭킹 보드(RankingDesktop · RankingMobile)를 만든다. 계획 Task 16, 조사 notes/stage3-ranking-club.md 2장.

실행: python3 -I design-mockups/tools/ranking_boards.py
- 플레이어 탭만 그린다(와이어프레임 그대로). 클럽 · 브롤러별 탭은 링크만 있다.
- 이름 · 클럽은 와이어프레임 예시다(실제 랭킹 이름을 쓰지 않는다). 아이콘 그림은 서비스 CDN 의 플레이어 아이콘이다.
- 표는 브롤러 상세의 '콜트 랭킹'(brawler_boards.ranking_card)과 같은 네 열이다. 모든 폭에서 네 열이고 펼침이 없다
  (DataTable README: 랭킹은 숨는 열이 없는 표).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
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
UPDATED = "최근 업데이트: 1시간 전"


def delta(move):
    """DS Delta. 신규(null)는 flat 모양에 '신규'(aria-hidden) + 화면 밖 '신규 진입'이다(디자인 시스템 Delta, 요청 10 반영판)."""
    if move is None:
        return '<span class="isg-delta isg-delta--flat"><span aria-hidden="true">신규</span><span class="isg-sr">신규 진입</span></span>'
    if move == 0:
        return '<span class="isg-delta isg-delta--flat"><span aria-hidden="true">–</span><span class="isg-sr">변동 없음</span></span>'
    if move > 0:
        return '<span class="isg-delta isg-delta--up"><span aria-hidden="true">▲ %d</span><span class="isg-sr">%d계단 오름</span></span>' % (move, move)
    return '<span class="isg-delta isg-delta--down"><span aria-hidden="true">▼ %d</span><span class="isg-sr">%d계단 내림</span></span>' % (-move, -move)


def face(name, pid):
    img = '<img class="isg-avatar__img" src="%s" alt="">' % c.ASSETS["player"][pid] if pid else ''
    return ('<span class="isg-avatar isg-avatar--neutral"><span class="isg-avatar__initial" aria-hidden="true">%s</span>%s</span>'
            % (name[0], img))


def table(shape):
    href = "PlayerDesktop.dc.html" if shape == "desktop" else "PlayerMobile.dc.html"
    rows = []
    for rank, move, name, club, trophies, pid in ROWS:
        rows.append('          <tr class="isg-table__row"><td class="isg-table__rank isg-col-rank">%d</td><td>%s</td>'
                    '<td><div class="isg-table__who">%s<div class="isg-table__name"><span class="isg-table__title">%s</span>'
                    '<span class="isg-table__sub">%s</span></div></div><a class="isg-table__link" href="%s" aria-label="%s"></a></td>'
                    '<td class="isg-num"><span class="isg-table__strong">%s</span></td></tr>\n'
                    % (rank, delta(move), face(name, pid), name, club or "클럽 없음", href, name, c.num(trophies)))
    # 표와 '더 보기' 를 한 카드에 둔다: 목록을 늘리는 '더 보기' 는 카드 안 가운데 한 모양(점검 F31, 전에는 카드 밖)
    return ('    <div class="isg-card" data-shape="%s">\n'
            '    <div class="isg-table-wrap">\n'
            '      <table class="isg-table" data-shape="%s" aria-label="한국 플레이어 트로피 랭킹">\n'
            '        <thead><tr><th class="isg-col-rank" scope="col">순위</th><th class="isg-col-num" scope="col">변동</th>'
            '<th scope="col">플레이어</th><th class="isg-col-count isg-num" scope="col">트로피</th></tr></thead>\n'
            '        <tbody>\n%s        </tbody>\n      </table>\n    </div>\n'
            '    <div class="l-more"><button class="isg-btn isg-btn--secondary" type="button">더 보기</button></div>\n'
            '    </div>\n'
            % (shape, shape, "".join(rows)))


def tabs(shape):
    """랭킹 종류: 플레이어(지금) · 클럽 · 브롤러별. 클럽 · 브롤러별 탭은 보드가 없어 href="#" 이다(와이어프레임 그대로)."""
    items = [("플레이어", True), ("클럽", False), ("브롤러별", False)]
    links = "".join('<a class="isg-tabs__tab" href="#"%s><span class="isg-tabs__name" data-label="%s">%s</span></a>'
                    % (' aria-current="page"' if cur else '', label, label) for label, cur in items)
    return '<nav class="isg-tabs" data-shape="%s" aria-label="랭킹 종류">%s</nav>' % (shape, links)


def filters(shape):
    return ('<div class="isg-filterbar" data-shape="%s" role="group" aria-label="거르기">%s</div>'
            % (shape, c.select("국가", "한국")))


CSS = '''/* 와이어프레임의 960 가운데 묶음을 800 왼쪽 정렬로: 이름과 트로피 사이가 벌어지고, 가운데 묶음은 다른 화면과 시작선이 어긋났다(조사 2.4, 외부 검토 2026-12-06) */
.l-rank { width: 100%; max-width: 800px; }
.l-more { display: flex; justify-content: center; padding: var(--space-4) var(--space-16) var(--space-12); }
/* 제목 앞 순위표 그림(팬 키트 icon_leaderboards, 꾸밈. 사람 지시 2026-12-13, 결정 기록 69장) */
.l-title-icon { width: 32px; height: 32px; margin-right: var(--space-8); vertical-align: -6px; object-fit: contain; }
'''


def desktop():
    main = ('    <div class="l-rank l-stack-24">\n'
            '    <div class="l-stack-4"><h1 class="title-1 l-reset"><img class="l-title-icon" src="%s" alt="">랭킹</h1><p class="small l-reset" style="color: var(--ink-2)">%s</p></div>\n'
            '    %s\n    %s\n%s    </div>\n') % (c.ASSETS["fankit"]["icon_leaderboards"], UPDATED, tabs("desktop"), filters("desktop"), table("desktop"))
    return c.head("랭킹 — 데스크탑", CSS) + c.page_desktop("ranking", main) + c.tail((1440, 1800))


def mobile():
    main = ('    <h1 class="isg-sr">랭킹</h1>\n'
            '    %s\n'
            '    <div class="l-stack-8">%s<p class="caption l-reset" style="align-self: flex-end; color: var(--ink-2)">%s</p></div>\n'
            '%s') % (tabs("mobile"), filters("mobile"), UPDATED, table("mobile"))
    return c.head("랭킹 — 모바일", CSS) + c.page_mobile("ranking", main, main_cls="l-stack-16") + c.tail((390, 2300))


if __name__ == "__main__":
    c.write("RankingDesktop", desktop())
    c.write("RankingMobile", mobile())
