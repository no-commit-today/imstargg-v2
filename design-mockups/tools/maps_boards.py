"""이벤트 목록 보드(MapsDesktop · MapsMobile)를 만든다. 계획 Task 10.

실행: python3 -I design-mockups/tools/maps_boards.py
- 이벤트는 운영 API(/v1/events/rotation · /v1/events/ranked, 2026-12-06 받음, 사본 notes/api-2026-12-06/)에서 골랐다.
  와이어프레임 카드 수(현재 진행 중 9 · 경쟁전 맵 10)에 맞췄다. 서비스 실제 수는 13 · 24 다.
- 남은 시간은 기준 시각 REF(2026-12-05T23:12Z = 한국 12-06 08:12) 에서 API endTime 까지다.
  Task 11(이벤트 상세)도 같은 기준 시각을 쓴다.
- 그림은 서비스 CDN 에서 받아 캔버스 자산으로 올린 것이다(tools/asset_map.json 의 map · mode).
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import parts  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
ASSETS = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))

REF = datetime(2026, 12, 5, 23, 12, tzinfo=timezone.utc)

# 디자인 시스템 ModeLabel 의 data-mode. 5대5 같은 다른 판도 같은 값, 농구는 값 없음(회색 띠)
MODE = {
    0: ("젬그랩", "gem-grab"), 2: ("하이스트", "heist"), 3: ("바운티", "bounty"), 5: ("브롤볼", "brawl-ball"),
    6: ("솔로 쇼다운", "showdown"), 17: ("핫존", "hot-zone"), 20: ("녹아웃", "knockout"),
    22: ("바스켓 브롤", None), 31: ("5대5 클린 아웃", "clean-out"), 35: ("5대5 녹아웃", "knockout"),
    45: ("브롤 하키", "brawl-hockey"),
}

# (이벤트 번호, 모드 번호, 맵 이름, 끝나는 시각 UTC). 끝나는 순서. 브롤볼 · 인기 급증이 Task 11 의 상세 이벤트다
ROTATION = [
    (15000007, 0, "암석 광산", "2026-12-06T00:00:00Z"),
    (15001102, 35, "수천 걸음의 여정", "2026-12-06T00:00:00Z"),
    (15000387, 22, "역전", "2026-12-06T04:00:00Z"),
    (15001330, 5, "인기 급증", "2026-12-06T08:00:00Z"),
    (15001222, 45, "캐빈 피버", "2026-12-06T10:00:00Z"),
    (15000920, 31, "대형 전투 분지", "2026-12-06T12:00:00Z"),
    (15000082, 3, "레이어 케이크", "2026-12-06T16:00:00Z"),
    (15001383, 17, "침몰한 항구", "2026-12-06T18:00:00Z"),
    (15000959, 6, "플라잉 판타지", "2026-12-06T20:00:00Z"),
]
# API 순서를 지키며 모드가 고르게 10개(경쟁전 맵에는 남은 시간이 없다)
RANKED = [
    (15000053, 2, "뜨거운 감자"),
    (15000293, 17, "평행선"),
    (15000115, 0, "이중 곡선"),
    (15000019, 2, "안전지대"),
    (15000083, 3, "햇빛은 쨍쨍"),
    (15000118, 5, "핀볼 드림"),
    (15000300, 17, "불의 고리"),
    (15000440, 20, "타오르는 불사조"),
    (15000132, 5, "센터 스테이지"),
    (15000368, 20, "벨스 락"),
]

SVG = ('<svg class="isg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
       'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>')
SEARCH = SVG % '<path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle>'
X = SVG % '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'


def left(end):
    """큰 단위 하나: '4시간 남음', 한 시간 아래는 '48분 남음'(사람 결정 2026-12-06, 결정 기록 15장).
    와이어프레임 결정 13장의 '3시간 12분 남음' 꼴은 360 폭 3열 카드에서 두 줄로 꺾여 알약 밖으로 나갔다."""
    minutes = int((datetime.fromisoformat(end.replace("Z", "+00:00")) - REF).total_seconds() // 60)
    h, m = divmod(minutes, 60)
    return "%d시간 남음" % h if h else "%d분 남음" % m


def card(event_id, mode_id, name, href, end=None, shape="desktop"):
    mode_name, data_mode = MODE[mode_id]
    attr = ' data-mode="%s"' % data_mode if data_mode else ''
    chip = '<span class="isg-event__left">%s</span>' % left(end) if end else ''
    # 맵 이름은 띠 안 모드 이름 아래다(사람 댓글 2026-12-06 "맵 이름을 위에 게임 모드 쪽에…모드 명 아래에 작게", 결정 기록 24장).
    # 2단계 승인으로 band 를 확정하고 맵 아래 이름 칸(below)은 지웠다(결정 기록 38장)
    mode_cls = ' class="label"' if shape == "mobile" else ''
    # 모드 이름이 띠의 첫 span 이라 디자인 시스템의 게임 결 글자(1796528165-9104)는 모드 이름에만 붙는다. 맵 이름은 둘째 span(on-mode 색)
    band = ('<span class="isg-mode isg-mode--band"%s><img src="%s" alt=""><span%s>%s</span>'
            '<span class="isg-mode__sub">%s</span></span>' % (attr, ASSETS["mode"][str(mode_id)], mode_cls, mode_name, name))
    # 카드 뿌리에 isg-mode + 띠와 같은 data-mode 를 달아 바탕이 모드 색을 받는다(디자인 시스템 1796534088-3dcd, 결정 기록 36 · 39장).
    # 색이 정해지지 않은 모드는 data-mode 없이 isg-mode 만 둔다(mode-other)
    return ('<a class="isg-event isg-mode"%s href="%s">' % (attr, href)
            + band
            + '<div class="isg-event__map"><img src="%s" alt="">%s</div>' % (ASSETS["map"][str(event_id)], chip)
            + '</a>')


# 두 묶음의 이름 옆 짧은 설명(사람 댓글 2026-12-23, 개수 대신). 끝나는 순서는 app/events/_lib/eventCards.ts 의 정렬이다
SECTION_DESC = {"rotation": "곧 끝나는 맵부터 보여요", "ranked": "이번 시즌 경쟁전에 나오는 맵이에요"}


def section(anchor, title, cards, shape, end=""):
    grid = ("grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--space-12)" if shape == "desktop"
            # 744 미만은 최소 104px 자동 열: 360 · 390 은 3열(디자인 시스템 EventCard)
            else "grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: var(--space-8)")
    head = '<div class="isg-sectionhead"><h2 id="%s">%s</h2><p>%s</p></div>' % (anchor, title, SECTION_DESC[anchor])
    if end:
        head = '<div class="l-row-16" style="justify-content: space-between">%s%s</div>' % (head, end)
    return ('    <section class="l-stack-12" aria-labelledby="%s">\n' % anchor
            + '      %s\n' % head
            + '      <div style="display: grid; %s">\n' % grid
            + ''.join('        %s\n' % c for c in cards)
            + '      </div>\n'
            + '    </section>\n')


def body(shape):
    detail = "MapDesktop.dc.html" if shape == "desktop" else "MapMobile.dc.html"
    rotation = [card(e, m, n, detail, end, shape) for e, m, n, end in ROTATION]
    ranked = [card(e, m, n, detail, shape=shape) for e, m, n in RANKED]
    if shape == "desktop":
        # 첫 묶음 머리 오른쪽의 맵 이름 칸(와이어프레임 메모 2: 검색하면 목록 대신 결과). 필터 줄이 없어 isg-filters 로 감싸지 않는다
        find = ('<label class="isg-search" style="flex: 0 1 240px">%s'
                '<input class="isg-search__input" type="search" placeholder="맵 이름" aria-label="맵 이름 검색">'
                '<button class="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기">%s</button></label>') % (SEARCH, X)
        return ('<div class="l-page" data-theme="{{theme}}">\n'
                '  <dc-import name="HeaderDesktop" current="events" hint-size="100%%,64px"></dc-import>\n'
                '  <main class="l-grow">\n'
                '  %s\n'
                '  <div class="l-main-desktop l-stack-32" style="padding-top: var(--space-20); padding-bottom: var(--space-48)">\n'
                '%s'
                '  </div>\n'
                '  </main>\n'
                '  <dc-import name="FooterDesktop" hint-size="100%%,140px"></dc-import>\n'
                '</div>\n') % (parts.page_head(shape, "events"), section("rotation", "현재 진행 중", rotation, shape, find) + section("ranked", "경쟁전 맵", ranked, shape))
    # 모바일: 제목과 한 줄 설명은 본문 첫머리에 보인다(결정 기록 78장). 맵 이름 검색은 위 한 줄의 통합 검색으로 한다
    return ('<div class="l-page" data-theme="{{theme}}" data-board="mobile">\n'
            '  %s\n'
            '  <main class="l-grow">\n'
            '  %s\n'
            '  <div class="l-main-mobile l-stack-20" style="padding-top: var(--space-20); padding-bottom: var(--space-32)">\n'
            '%s'
            '  </div>\n'
            '  </main>\n'
            '  <dc-import name="FooterMobile" hint-size="100%%,260px"></dc-import>\n'
            '</div>\n') % (parts.topbar("events"), parts.page_head(shape, "events"), section("rotation", "현재 진행 중", rotation, shape) + section("ranked", "경쟁전 맵", ranked, shape))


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
/* 띠 안 맵 이름(isg-mode__sub)과 모바일 띠 크기(28px · 16px)는 디자인 시스템 1796535177-27a3 의 EventCard · ModeLabel 이다(결정 기록 21 · 24 · 40장) */
</style>
</helmet>
'''

TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["light","dark"],"default":"light"},"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
  renderVals() {
    return { theme: this.props.theme ?? 'light' };
  }
}
</script>
</body>
</html>
'''

if __name__ == "__main__":
    for name, shape, title, size in (("MapsDesktop", "desktop", "이벤트 — 데스크탑", (1440, 1600)),
                                     ("MapsMobile", "mobile", "이벤트 — 모바일", (390, 1820))):
        (PROJECT / ("%s.dc.html" % name)).write_text(HEAD % title + body(shape) + TAIL % size, encoding="utf-8")
        print("%s.dc.html" % name)
