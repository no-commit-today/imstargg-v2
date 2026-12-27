"""브롤러 상세 머리 결정안 보드(BrawlerHeroOptions)를 만든다. 계획 Task 9, 결정 기록 14·17장.

실행: python3 -I design-mockups/tools/hero_options.py
- 사람이 고른 것: 초상 안 B(초상 전체), 자리 정리안 "그대로", 지표에서 순위 빼기(댓글).
  디자인 시스템 세션이 전한 사람 결정: 1024 미만은 티어를 지표 띠로 옮긴다("티어를 지표 띠로").
- 디자인 시스템 BrawlerHero 마크업(1796523546-2820 부터)을 그대로 쓴다(.isg-hero__title·__score·__state, isg-keys__tier).
  지표에 순위는 없다(사람 댓글 "순위는 빼고 싶어.", 디자인 시스템 1796523993-4092 반영).
- 한 보드에 머리가 여럿이라 이름은 h1 이 아닌 p 다.
"""
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent / "project"

# 캔버스 자산(/_blob/…), tools/asset_map.json 의 portrait
PORTRAIT = {"콜트": "/_blob/bd847ea44a5c4430ff2b78735eba6866", "브록": "/_blob/c982c1a20988d3cb99c2713c0fe832fd"}
# 예시 값: 콜트는 와이어프레임 BrawlerDesktop, 브록은 1단계 브롤러 목록 9행(서비스 역할 저격수). 브록의 점수·스타플레이어는 근거 값이 없어 그리지 않는다
DATA = {
    "콜트": {"meta": "대미지 딜러 · 희귀", "tier": "S", "score": "92.4", "win": "55.8%", "pick": "9.4%", "star": "스타플레이어 18.2%"},
    "브록": {"meta": "저격수 · 희귀", "tier": "A", "score": None, "win": "53.1%", "pick": "6.6%", "star": None},
}

SVG = '<svg class="isg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>'
INFO = SVG % '<circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path>'
CHEVRON = SVG % '<path d="m6 9 6 6 6-6"></path>'
CIRCLE_DASHED = SVG % ('<path d="M10.1 2.182a10 10 0 0 1 3.8 0"></path><path d="M13.9 21.818a10 10 0 0 1-3.8 0"></path>'
                       '<path d="M17.609 3.721a10 10 0 0 1 2.69 2.7"></path><path d="M2.182 13.9a10 10 0 0 1 0-3.8"></path>'
                       '<path d="M20.279 17.609a10 10 0 0 1-2.7 2.69"></path><path d="M21.818 10.1a10 10 0 0 1 0 3.8"></path>'
                       '<path d="M3.721 6.391a10 10 0 0 1 2.7-2.69"></path><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7"></path>')
META_LINE = "120,640전투 · 최근 업데이트: 2시간 전"


def tier(name):
    t = DATA[name]["tier"]
    return '<span class="isg-tier isg-tier--%s" role="img" aria-label="티어 %s">%s</span>' % (t.lower(), t, t)


def cell(label, value, sub=None, value_cls="isg-keys__value"):
    return ('<div class="isg-keys__cell"><dt class="isg-keys__label">%s</dt><dd class="%s">%s</dd>%s</div>'
            % (label, value_cls, value, '<dd class="isg-keys__sub">%s</dd>' % sub if sub else ''))


def keys(name, shape):
    """지표 띠. 순위 칸은 뺀다(사람 댓글 "순위는 빼고 싶어.", 결정 기록 17장).
    1024 미만은 첫 칸이 티어다(배지 + 점수, 디자인 시스템 KeyMetric 티어 칸)."""
    d = DATA[name]
    cells = ''
    if shape == "mobile":
        score = '<span class="isg-keys__score">%s점</span>' % d["score"] if d["score"] else ''
        cells += cell("티어", tier(name) + score, value_cls="isg-keys__value isg-keys__tier")
    cells += cell("승률", d["win"]) + cell("픽률", d["pick"], d["star"] if shape == "desktop" else None)
    return '<dl class="isg-keys" data-shape="%s">%s</dl>' % (shape, cells)


def hero(name, shape, insufficient=False):
    d = DATA[name]
    title = ('<div class="isg-hero__title"><p class="isg-hero__name">%s</p>'
             '<button class="isg-btn isg-btn--icon" type="button" aria-label="%s 정보" aria-haspopup="dialog">%s</button></div>' % (name, name, INFO))
    score = '<p class="isg-hero__score">티어 점수 %s</p>' % d["score"] if d["score"] else ''
    # 티어 면은 1024 이상에서만 보인다(1024 미만은 디자인 시스템이 숨긴다). 데이터 부족이면 넣지 않는다
    tier_block = '' if insufficient else '<div class="isg-hero__tier"><p class="isg-hero__tier-label">티어</p>%s%s</div>' % (tier(name), score)
    if insufficient:
        right = '<div class="isg-hero__state">%s<p role="status">데이터가 부족해요</p></div>' % CIRCLE_DASHED if shape == "desktop" else ''
    else:
        right = keys(name, shape) if shape == "desktop" else ''
    if shape == "desktop":  # 이벤트 셀렉트는 지표 옆(결정 기록 78장). 데이터가 부족해도 남는다
        right = select(shape, " isg-hero__event") + right
    return ('<section class="isg-hero" data-rarity="rare" data-shape="%s" aria-label="%s">' % (shape, name)
            + '<div class="isg-hero__card"><div class="isg-hero__plane">'
            + '<span class="isg-hero__art"><img src="%s" alt=""></span>' % PORTRAIT[name]
            + '<div class="isg-hero__id">%s<p class="isg-hero__meta">%s</p></div>' % (title, d["meta"])
            + '</div>%s</div>%s</section>' % (tier_block, right))


def select(shape, cls=""):
    return ('<div class="isg-filterbar%s" data-shape="%s" role="group" aria-label="지표 거르기">'
            '<button class="isg-select" type="button" aria-haspopup="listbox" aria-expanded="false">'
            '<span class="isg-sr">이벤트 </span><span class="isg-select__value">모든 이벤트</span>%s</button></div>' % (cls, shape, CHEVRON))


def toc(shape):
    items = [("overview", "개요"), ("matchups", "이기는 법"), ("maps", "이벤트"), ("build", "빌드")]
    if shape == "desktop":
        items.append(("ranking", "랭킹"))
    links = ''.join('<a class="isg-tabs__tab" href="#%s"%s><span class="isg-tabs__name" data-label="%s">%s</span></a>'
                    % (anchor, ' aria-current="location"' if i == 0 else '', label, label) for i, (anchor, label) in enumerate(items))
    return '<nav class="isg-tabs" data-shape="%s" aria-label="목차">%s</nav>' % (shape, links)


def label(text):
    return '<p class="label l-reset" style="color: var(--ink-3)">%s</p>' % text


def board():
    crumbs = ('<nav aria-label="경로"><ol class="l-row-4 small l-reset" style="list-style: none; padding: 0; color: var(--ink-2)">'
              '<li><a href="MetaDesktop.dc.html" style="color: var(--ink-2)">브롤러</a></li><li aria-hidden="true">›</li>'
              '<li><span aria-current="page">콜트</span></li></ol></nav>')
    mobile_w = 'style="width: 328px"'  # 360 폭 화면의 내용 폭(좌우 여백 16)

    def mobile(name, insufficient=False, with_toc=True):
        # 지표 카드: 이벤트 셀렉트 · 전투 수 · 지표(결정 기록 78장). 데이터가 부족해도 셀렉트는 남아 다른 이벤트로 돌아가고,
        # 띠 자리에는 핀 카드(StateView)가 아니라 같은 높이의 상태 한 줄이 선다(디자인 시스템 KeyMetric, 결정 기록 79장)
        battles, updated = META_LINE.split(" · ")
        card = '<section class="isg-keycard" data-shape="mobile" aria-label="지표"><div class="isg-keycard__top">%s%s</div>%s</section>'
        if insufficient:
            body = card % (select("mobile"), '', '<div class="isg-keycard__state">%s<p role="status">데이터가 부족해요</p></div>' % CIRCLE_DASHED)
        else:
            body = card % (select("mobile"), '<p class="isg-keycard__meta"><span>%s</span><span>%s</span></p>' % (battles, updated), keys(name, "mobile"))
        return '<div class="l-stack-12" %s>%s%s%s</div>' % (mobile_w, hero(name, "mobile", insufficient), body, toc("mobile") if with_toc and not insufficient else '')

    return f'''<div class="l-page" data-theme="{{{{theme}}}}">
  <main class="l-main-desktop l-stack-32" style="flex: 1; padding-top: var(--space-32); padding-bottom: var(--space-64)">
    <h1 class="title-2 l-reset">브롤러 상세 머리 — 결정안</h1>
    <section class="l-stack-16" aria-labelledby="desk">
      <h2 id="desk" class="title-4 l-reset">데스크탑</h2>
      <div class="l-stack-16">
        {crumbs}
        {hero("콜트", "desktop")}
        {toc("desktop")}
      </div>
      {label("초상이 큰 브롤러")}
      {hero("브록", "desktop")}
      {label("데이터 부족")}
      {hero("콜트", "desktop", insufficient=True)}
    </section>
    <section class="l-stack-16" aria-labelledby="mob">
      <h2 id="mob" class="title-4 l-reset">모바일 360</h2>
      <div class="l-row-32" style="align-items: flex-start">
        <div class="l-stack-8">{label("기본")}{mobile("콜트")}</div>
        <div class="l-stack-8">{label("초상이 큰 브롤러")}{mobile("브록", with_toc=False)}</div>
        <div class="l-stack-8">{label("데이터 부족")}{mobile("콜트", insufficient=True)}</div>
      </div>
    </section>
  </main>
</div>
'''


HEAD = '''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>브롤러 상세 머리 — 결정안</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="ds/imstargg/tokens.css">
<link rel="stylesheet" href="ds/imstargg/components/bundle.css">
<link rel="stylesheet" href="layout.css">
</head>
<body>
<x-dc>
<helmet>
<style>
/* 이벤트 셀렉트는 2026-12-27 에 디자인 시스템에서 뺐다(결정 기록 92장). 이 보드는 그 전의 비교라 옛 규칙을 여기 남긴다 */
.isg-hero:not([data-shape="desktop"]) > .isg-hero__event { display: none; }
.isg-hero[data-shape="desktop"] > .isg-hero__event { display: flex; flex: 0 1 auto; --control-bg: var(--fill); }
.isg-hero[data-shape="desktop"] .isg-hero__tier { order: 1; }
.isg-hero[data-shape="desktop"] > .isg-keys { order: 2; }
.isg-keycard__top { display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); min-width: 0; }
.isg-keycard__top > .isg-filterbar { flex: 0 1 auto; margin: 0; padding: 0; overflow: visible; }
.isg-keycard__top > .isg-keycard__meta { flex: none; text-align: right; }
.isg-keycard__meta > span { display: block; }
body{margin:0}
/* 모바일 머리의 색 면(초상 창과 비스듬한 끝만, 사람 댓글 "희귀도 색 배경이 너무 넒게")은 디자인 시스템 1796535177-27a3 BrawlerHero 의 1024 미만 모양이다(결정 기록 27 · 38 · 40장) */
</style>
</helmet>
'''

TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"theme":{"editor":"enum","options":["light","dark"],"default":"light"},"$preview":{"width":1440,"height":1400}}'>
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
    (PROJECT / "BrawlerHeroOptions.dc.html").write_text(HEAD + board() + TAIL, encoding="utf-8")
    print("BrawlerHeroOptions.dc.html")
