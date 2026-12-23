"""744~1199 폭의 보드를 만든다: 바뀐 여섯 화면을 1024(가로 태블릿 · 작은 노트북)와 744(세로 태블릿)로 본다. 사람 결정 2026-12-23, 결정 기록 78장.

실행: python3 -I design-mockups/tools/wide_boards.py   (데스크탑 보드 여섯을 먼저 만든 뒤)
- <화면>At1024 는 데스크탑 보드의 사본에서 data-shape="desktop" 을 "auto" 로 바꾼 것이다: 폭에 따라 갈리는 디자인 시스템 규칙이 실제 화면처럼 걸린다.
- <화면>At744 는 At1024 를 그대로 불러온다. 틀 폭만 다르다.
- 브롤러 상세는 1024 미만에서 지표가 머리 아래 지표 카드로 간다. 디자인 시스템대로 머리와 지표 카드를 함께 두고 폭이 하나를 고른다. 필터 줄 끝의 전투 수는 1024 이상에서만 보인다(layout.css 의 l-from-1024).
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import brawler_boards as brawler  # noqa: E402
import stage3_common as c  # noqa: E402

# 이름: (데스크탑 보드, 화면 이름, 1024 틀 높이, 744 틀 높이)
SCREENS = {
    "Home": ("Main", "홈", 1080, 1120),
    "Meta": ("MetaDesktop", "브롤러", 1300, 1340),
    "Maps": ("MapsDesktop", "이벤트", 1520, 2140),
    "Map": ("MapDesktop", "이벤트 상세", 1520, 1540),
    "Ranking": ("RankingDesktop", "랭킹", 1640, 1680),
    "Brawler": ("BrawlerDesktop", "브롤러 상세", 2360, 3480),
}


def wide(name):
    source, title, height, _ = SCREENS[name]
    html = (c.PROJECT / ("%s.dc.html" % source)).read_text(encoding="utf-8")
    html, n = re.subn(r"<title>[^<]*</title>", "<title>%s — 1024</title>" % title, html, count=1)
    assert n == 1
    if name == "Brawler":
        old = brawler.hero("desktop")
        assert html.count(old) == 1
        # 지표 카드는 1024 이상에서 스스로 숨는다. 안의 셀렉트와 띠는 모든 폭에서 모바일 모양 그대로다
        head, body = brawler.key_card().split('data-shape="mobile"', 1)
        html = html.replace(old, '<div class="l-stack-12">%s%s</div>' % (old, head + 'data-shape="auto"' + body.replace('data-shape="mobile"', 'data-shape="keep"')))
        meta = brawler.meta_line("small")
        assert html.count(meta) == 1
        html = html.replace(meta, meta.replace('class="small', 'class="l-from-1024 small'))
    html = html.replace('data-shape="desktop"', 'data-shape="auto"').replace('data-shape="keep"', 'data-shape="mobile"')
    html, n = re.subn(r'"\$preview":\{"width":1440,"height":\d+\}', '"$preview":{"width":1024,"height":%d}' % height, html)
    assert n == 1, name
    c.write("%sAt1024" % name, html)


def narrow(name):
    _, title, _, height = SCREENS[name]
    body = '<dc-import name="%sAt1024" theme="{{theme}}" hint-size="100%%,%dpx"></dc-import>\n' % (name, height)
    c.write("%sAt744" % name, c.head("%s — 744" % title) + body + c.tail((744, height)))


if __name__ == "__main__":
    for key in SCREENS:
        wide(key)
        narrow(key)
