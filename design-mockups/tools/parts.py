"""2026-12-23 사람 결정(결정 기록 78장)의 조각. 목록 머리 띠 · 옆 칸 · 순위 칸 · 이벤트 상세 머리 · 모바일 위 한 줄을 만드는 함수.

- 모양은 디자인 시스템 부품이다(PageHead · TopList · DataTable · MapHero · AppHeader, 결정 기록 79장). 여기는 그 마크업만 만든다.
- 그림 주소는 tools/asset_map.json(fankit · logo 묶음)이다. 팬 키트 그림은 스킨 없는 기본 모습과 핀이고 자르거나 색을 바꾸지 않는다.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
ASSETS = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))

# 목록 셋의 머리: 제목 · 제목 아래 한 줄 · 그림(이름, 높이 px)
LIST_HEAD = {
    "brawlers": ("브롤러", "브롤러를 누르면 어려운 상대와 좋은 조합, 빌드까지 볼 수 있어요",
                 [("colt_default", 106), ("shelly_default", 108), ("spike_default", 86)]),
    "events": ("이벤트", "맵을 누르면 그 맵에서 강한 브롤러를 볼 수 있어요", [("treasure_map_pin", 106)]),
    "ranking": ("트로피 랭킹", "트로피가 가장 많은 플레이어 200명이에요", [("champie_trophy_pin", 104)]),
}


DETAIL = ' detail="{{true}}"'  # 상세 화면(브롤러 상세 · 이벤트 상세 · 클럽)이 켜는 부모 메뉴: aria-current="true"


def topbar(current="none", home=False, detail=False):
    """모바일 위 한 줄. current = brawlers | events | ranking | none. detail 은 부모 메뉴를 켜는 상세 화면이다."""
    return ('<dc-import name="TopBarMobile" current="%s"%s%s hint-size="100%%,48px"></dc-import>'
            % (current, DETAIL if detail else '', ' home="{{true}}"' if home else ''))


def page_head(shape, key, meta=""):
    """목록 머리(디자인 시스템 PageHead). 한 마크업이 모든 폭을 맡는다: 744 미만은 제목과 한 줄, 이상은 헤더 색 띠와 그림.
    본문(main) 안의 첫 자리, 내용 묶음 밖에 둔다. 브롤러 목록은 744 미만에서 제목만 화면 낭독기에 남는다(--desktop).
    그림은 꾸밈이라 화면 낭독기는 읽지 않는다."""
    title, desc, art = LIST_HEAD[key]
    # 랭킹 제목 앞의 순위표 그림은 사람 지시다(결정 기록 69장). 운영에도 있다
    icon = '<img class="isg-pagehead__icon" src="%s" alt="">' % ASSETS["fankit"]["icon_leaderboards"] if key == "ranking" else ""
    pics = "".join('<img src="%s" alt="" style="--h: %dpx">' % (ASSETS["fankit"][name], h) for name, h in art)
    return ('<header class="isg-pagehead%s" data-shape="%s"><div class="isg-pagehead__in"><div class="isg-pagehead__text">'
            '<h1 class="isg-page-title">%s%s</h1><p class="isg-pagehead__desc data">%s</p>%s</div>'
            '<div class="isg-pagehead__art" aria-hidden="true">%s</div></div></header>'
            % (" isg-pagehead--desktop" if key == "brawlers" else "", shape, icon, title, desc, meta, pics))


def delta(move):
    """순위 변동(디자인 시스템 Delta). 순위 아래 작은 글자이고 바뀐 행에만 둔다: 변동 없음(0)은 비운다. None 은 신규 진입."""
    if move == 0:
        return ''
    if move is None:
        return '<span class="isg-delta isg-delta--flat"><span aria-hidden="true">신규</span><span class="isg-sr">신규 진입</span></span>'
    if move > 0:
        return '<span class="isg-delta isg-delta--up"><span aria-hidden="true">▲%d</span><span class="isg-sr">%d계단 오름</span></span>' % (move, move)
    return '<span class="isg-delta isg-delta--down"><span aria-hidden="true">▼%d</span><span class="isg-sr">%d계단 내림</span></span>' % (-move, -move)


def rank_cell(rank, move=0):
    """랭킹 표의 순위 칸. 1 · 2 · 3 은 명도 배지(티어 배지의 S · A · B 와 같은 짝), 4위부터 숫자. 변동은 바뀐 행에만."""
    face = ('<span class="isg-tier isg-tier--%s" role="img" aria-label="%d위">%d</span>' % ("sab"[rank - 1], rank, rank)
            if rank <= 3 else '<span>%d</span>' % rank)
    return '<span class="isg-rank">%s%s</span>' % (face, delta(move))


def side_card(title, rows, more=None, plain=False, card_id=""):
    """옆 칸 카드. more = 전체 보기 주소, plain 은 순위 없는 목록."""
    link = '<a class="isg-btn isg-btn--text" href="%s" aria-label="%s 전체 보기">전체 보기</a>' % (more, title) if more else ''
    return ('<section class="isg-card" data-shape="desktop" aria-labelledby="%s"><header class="isg-card__head">'
            '<h2 id="%s" class="isg-card__title">%s</h2>%s</header><ol class="isg-toplist%s">%s</ol></section>'
            % (card_id, card_id, title, link, " isg-toplist--plain" if plain else "", "".join(rows)))


def top_row(rank, face, name, value, href):
    return ('<li class="isg-toplist__row"><span class="isg-toplist__rank">%d</span>%s<span class="isg-toplist__name">%s</span>'
            '<span class="isg-toplist__value">%s</span><a class="isg-toplist__link" href="%s" aria-label="%d위 %s"></a></li>'
            % (rank, face, name, value, href, rank, name))


def change_row(face, name, before, after, diff, href):
    """지난 패치와 견준 한 줄: 앞 승률 → 지금 승률, 차이(%p)."""
    sign, cls, word = ("+", "up", "올랐어요") if diff > 0 else ("−", "down", "내렸어요")
    text = "%.1f%%p" % abs(diff)
    return ('<li class="isg-toplist__row">%s<span class="isg-toplist__name">%s<span class="isg-toplist__sub">승률 %.1f%% → %.1f%%</span></span>'
            '<span class="isg-toplist__value isg-toplist__value--%s"><span aria-hidden="true">%s%s</span><span class="isg-sr">%s %s</span></span>'
            '<a class="isg-toplist__link" href="%s" aria-label="%s"></a></li>'
            % (face, name, before, after, cls, sign, text, text, word, href, name))


def cols(main, side, label):
    """본문 1fr + 옆 칸 300. 옆 칸은 1200 이상에서만 보인다."""
    return ('<div class="isg-cols"><div class="isg-cols__main">%s</div><aside class="isg-cols__side" aria-label="%s">%s</aside></div>'
            % (main, label, side))


def tag(img, text):
    return '<li><span class="isg-tag"><img class="isg-tag__img" src="%s" alt="">%s</span></li>' % (img, text)


def map_hero(shape, key, mode, map_img, name, battles="", left="", tags=(), picks=()):
    """이벤트 상세 머리(디자인 시스템 MapHero). mode = (이름, data-mode 또는 None, 그림). battles 는 "290,962전투"(없으면 줄째 뺀다).
    picks = [(얼굴, 이름, 차이 글, 주소)] 셋(순위형 · 미지원은 없음).
    상태 칩(tags)은 운영의 '현재 진행 중' · '경쟁전 맵' 이다(결정 기록 68장)."""
    mode_name, data_mode, icon = mode
    best = ''
    if picks:
        best = ('<div class="isg-maphero__best"><h2>평소보다 승률이 높은 브롤러</h2><ol>%s</ol></div>'
                % "".join('<li><a class="isg-maphero__pick" href="%s">%s<span class="isg-maphero__pick-name">%s</span><strong>%s</strong></a></li>'
                          % (href, face, who, diff) for face, who, diff, href in picks))
    return ('<section class="isg-maphero isg-mode"%s data-shape="%s" aria-labelledby="map-title-%s">'
            '<div class="isg-maphero__map"><img src="%s" alt="%s 맵">%s</div>'
            '<div class="isg-maphero__id"><p class="isg-maphero__mode data-strong"><img src="%s" alt="">%s</p>'
            '<h1 id="map-title-%s" class="isg-page-title">%s</h1>%s%s</div>%s</section>'
            % (' data-mode="%s"' % data_mode if data_mode else '', shape, key, map_img, name,
               '<span class="isg-event__left">%s</span>' % left if left else '', icon, mode_name, key, name,
               '<p class="isg-maphero__meta"><span>%s</span> · <span><span class="isg-sr isg-maphero__since">최근 업데이트: </span>2시간 전</span></p>' % battles if battles else '',
               '<ul class="isg-maphero__tags" role="list">%s</ul>' % "".join(tags) if tags else '', best))
