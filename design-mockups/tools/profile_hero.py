"""플레이어 · 클럽 상세의 머리(디자인 시스템 ProfileHero, 결정 기록 71장). player_boards · player_brawlers_boards · club_boards 가 함께 쓴다.

시안의 디자인 시스템 사본(ds/imstargg/components/bundle.css)은 2026-12-07 판이라 ProfileHero 가 없다.
원본 CSS(design-system/css/ProfileHero.css)를 ds/imstargg/components/ProfileHero.css 로 그대로 옮겨 보드가 함께 부른다(sync).
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT.parent / "design-system" / "css" / "ProfileHero.css"
COPY = ROOT / "project" / "ds" / "imstargg" / "components" / "ProfileHero.css"
LINK = '<link rel="stylesheet" href="ds/imstargg/components/ProfileHero.css">\n'


def sync():
    COPY.write_text(SOURCE.read_text(encoding="utf-8"), encoding="utf-8")


def link(head):
    """보드 머리(support.js → tokens.css → bundle.css → layout.css)의 bundle.css 뒤에 ProfileHero.css 를 넣는다."""
    mark = '<link rel="stylesheet" href="layout.css">\n'
    assert head.count(mark) == 1
    return head.replace(mark, LINK + mark)


def record(label, value, subs="", img=None, rank=False, aside="", cls=""):
    """기록 칸. img 는 꾸밈 그림(alt=""), aside 는 값에 딸린 작은 수, subs 는 sub() 로 만든 작은 줄."""
    pic = '<img%s src="%s" alt="">' % (' class="isg-profile__rank"' if rank else '', img) if img else ''
    names = "isg-profile__record" + (" isg-profile__record--rank" if rank else "") + (" " + cls if cls else "")
    return ('<div class="%s"><dt class="isg-profile__label">%s</dt><dd class="isg-profile__value">%s%s%s</dd>%s</div>'
            % (names, label, pic, value, aside, subs))


def aside(text, wide=False):
    return '<span class="isg-profile__aside%s">%s</span>' % (" isg-profile__wide" if wide else "", text)


def sub(text, cls=""):
    return '<dd class="isg-profile__sub%s">%s</dd>' % (" " + cls if cls else "", text)


def hero(shape, name, face, tagline, renewal, records, crumbs="", after_tag="", intro="", lines="", heading_id="player-name"):
    """머리 전체. 쪽의 내용 묶음 밖(헤더 바로 아래)에 둔다."""
    below = '<div class="isg-profile__lines isg-profile__narrow">%s</div>' % lines if lines else ''
    return ('<section class="isg-profile" data-shape="%s" aria-labelledby="%s"><div class="isg-profile__band"><div class="isg-profile__inner" data-theme="dark">%s'
            '<div class="isg-profile__row">%s<div class="isg-profile__who"><h1 id="%s" class="isg-profile__name">%s</h1>'
            '<div class="isg-profile__tagline">%s</div>%s%s</div>%s</div></div></div>'
            '<div class="isg-profile__inner">%s%s</div></section>'
            % (shape, heading_id, crumbs, face, heading_id, name, tagline, after_tag, intro, renewal, records, below))
