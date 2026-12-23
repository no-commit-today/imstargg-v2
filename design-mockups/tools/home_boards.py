"""홈 보드(Main · HomeMobile)와 모바일 위 한 줄(TopBarMobile)을 만든다. 사람 결정 2026-12-23, 결정 기록 78 · 80 · 81장.

실행: python3 -I design-mockups/tools/home_boards.py
- 홈: 로고 · 한 줄 · 검색 양옆에 팬 키트 전신 그림(쉘리 · 스파이크, 스킨 없는 기본 모습) → 지금 진행 중(왼쪽으로 흐르는 한 줄) → 이번 패치 티어 상위(데스크탑 여섯, 모바일 셋).
- 지금 진행 중은 이벤트 목록(maps_boards.ROTATION)의 모두다. 끊김 없이 돌게 같은 목록 둘을 잇는다(DS README HomeStrip). 누르면 멈추고 밀면 밀리는 것이 보드에서 실제로 된다(결정 기록 81장). 티어 상위는 브롤러 표(meta_boards)의 위 여섯과 같은 값이다.
- 검색 칸 포커스의 입력 전 목록(drop)은 통합 검색 보드의 최근 검색과 같은 마크업이다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import maps_boards as maps  # noqa: E402
import parts  # noqa: E402
import search_boards  # noqa: E402
import stage3_common as c  # noqa: E402

A = c.ASSETS
# (이름, 번호, 희귀도, 티어, 승률): 브롤러 표의 위 여섯
BEST = [("콜트", "16000001", "rare", "S", "55.8%"), ("팸", "16000016", "epic", "S", "55.4%"), ("프랭크", "16000020", "epic", "S", "55.1%"),
        ("게일", "16000035", "epic", "S", "54.9%"), ("파이퍼", "16000015", "epic", "A", "54.6%"), ("바이런", "16000042", "mythic", "A", "54.2%")]


# 흐르는 줄을 손으로 다루기: 누르거나 마우스를 올리면 멈추고, 밀거나 끌면 양쪽으로 밀리고, 놓으면 제 빠르기로 이어진다(결정 기록 81 · 86장).
# 자리는 움직임의 시각 하나로만 옮긴다. 먼저 멈추고 나서 옮긴다: 스크롤과 나누어 두면 Chrome 이 되감은 자리를 다시 그리지 않아 카드가 튄다(83장)
RAIL = '''  rail = (rail) => {
    if (!rail) return;
    const moving = () => {
      const moves = [...rail.children].flatMap((list) => list.getAnimations()), width = rail.firstElementChild.getBoundingClientRect().width;
      if (!moves.length || !width) return null; // 움직임 줄이기: 스크롤로 민다
      const { duration, delay = 0 } = moves[0].effect.getComputedTiming();
      return { moves, width, delay, lap: Number(duration) };
    };
    const flow = (to) => {
      const m = moving();
      if (!m) return false;
      const at = ((to((Math.max(0, m.moves[0].currentTime - m.delay) / m.lap) * m.width) % m.width) + m.width) % m.width;
      for (const move of m.moves) move.currentTime = m.delay + (at / m.width) * m.lap;
      return true;
    };
    const flowBy = (by) => flow((flowed) => flowed + by);
    let mouse = null, finger = null, frame = 0, glidingUntil = 0, ignoreClickUntil = 0;
    const pause = () => { rail.dataset.paused = 'true'; }, resume = () => { delete rail.dataset.paused; };
    // 놓은 빠르기에서 스스로 흐르는 빠르기로 서서히 이어 간다: 서 있다가 다시 떠나지 않는다. CSS 가 멈춰 두면(올린 마우스 · 포커스) 그대로 멎는다
    const coast = (from) => {
      resume();
      const m = moving(), own = m && m.moves[0].playState !== 'paused' ? m.width / m.lap : 0, extra = from - own;
      pause();
      const decay = Math.min(325, rail.clientWidth / Math.abs(extra)), until = (rest) => Math.max(0, decay * Math.log(Math.abs(extra) / rest));
      const start = performance.now(), duration = until(0.002);
      let gone = 0;
      glidingUntil = start + until(0.1);
      const step = () => {
        const t = Math.min(performance.now() - start, duration), distance = own * t + extra * decay * (1 - Math.exp(-t / decay));
        flowBy(distance - gone); gone = distance;
        if (t < duration) frame = requestAnimationFrame(step); else resume();
      };
      frame = requestAnimationFrame(step);
    };
    const press = (id, x, y, t) => {
      const caught = performance.now() < glidingUntil;
      cancelAnimationFrame(frame); glidingUntil = 0; pause();
      return { id, x, y, at: t, caught, dragging: false, trail: [{ t, x }] };
    };
    const drag = (p, x, t) => {
      const by = p.x - x;
      p.dragging = true; p.x = x; p.trail = [...p.trail.filter((q) => t - q.t <= 100), { t, x }];
      if (!flowBy(by)) rail.scrollLeft += by;
    };
    // 밀었거나, 미끄러지는 줄을 잡았거나, 0.5초 넘게 누르고 있던 것은 누른 것이 아니다: 카드의 링크로 가지 않는다
    const released = (p, held) => { if (p.dragging || p.caught || held) ignoreClickUntil = performance.now() + 500; };
    const on = (type, act, options) => rail.addEventListener(type, act, options);
    // 마우스: 놓으면 바로 다시 흐른다(줄 위면 올린 것으로 멈춰 있다)
    on('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) mouse = press(e.pointerId, e.clientX, e.clientY, e.timeStamp); });
    on('pointermove', (e) => {
      if (!mouse || mouse.id !== e.pointerId || (!mouse.dragging && Math.abs(e.clientX - mouse.x) < 5)) return;
      if (!mouse.dragging) rail.setPointerCapture(e.pointerId);
      drag(mouse, e.clientX, e.timeStamp);
    });
    const releaseMouse = (e) => { if (mouse && mouse.id === e.pointerId) { released(mouse); mouse = null; resume(); } };
    on('pointerup', releaseMouse); on('pointercancel', releaseMouse);
    on('pointerleave', (e) => { if (mouse && !mouse.dragging) releaseMouse(e); });
    // 손가락: 터치 이벤트로 듣는다. iOS 의 포인터 이벤트는 세로로 조금만 흔들려도 취소되고, 처음 움직일 때 막지 않으면 쪽 스크롤이 손가락을 가져간다
    const touchOf = (e) => [...e.changedTouches].find((touch) => finger && touch.identifier === finger.id);
    const letGo = (speed) => { finger = null; coast(speed); };
    on('touchstart', (e) => {
      if (e.touches.length > 1) { if (finger) letGo(0); return; }
      const touch = e.changedTouches[0];
      if (moving()) finger = press(touch.identifier, touch.clientX, touch.clientY, e.timeStamp);
    }, { passive: true });
    on('touchmove', (e) => {
      const touch = touchOf(e);
      if (!touch) return;
      if (!finger.dragging) {
        const x = Math.abs(touch.clientX - finger.x), y = Math.abs(touch.clientY - finger.y);
        if (Math.max(x, y) < 5) return;
        if (y >= x) { letGo(0); return; }
      }
      if (e.cancelable) e.preventDefault();
      drag(finger, touch.clientX, e.timeStamp);
    }, { passive: false });
    on('touchend', (e) => {
      if (!touchOf(e)) return;
      const p = finger, recent = p.trail.filter((q) => e.timeStamp - q.t <= 100), a = recent[0], b = recent[recent.length - 1];
      released(p, e.timeStamp - p.at > 500);
      letGo(p.dragging && a && b.t > a.t ? (a.x - b.x) / (b.t - a.t) : 0);
    });
    on('touchcancel', (e) => { if (touchOf(e)) letGo(0); });
    // 트랙패드의 옆 밀기
    on('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && flowBy(e.deltaX)) e.preventDefault(); }, { passive: false });
    on('click', (e) => { if (e.detail && performance.now() < ignoreClickUntil) { ignoreClickUntil = 0; e.preventDefault(); e.stopPropagation(); } }, true);
    on('dragstart', (e) => e.preventDefault());
    on('contextmenu', (e) => { if (finger) e.preventDefault(); });
  };
'''
RAIL_VALS = ["rail: this.rail"]


def strip(shape, key, title, more, href, inner):
    return ('<section class="isg-strip" data-shape="%s" aria-labelledby="%s"><div class="isg-strip__head"><h2 id="%s">%s</h2>'
            '<a class="isg-btn isg-btn--text" href="%s">%s</a></div>%s</section>' % (shape, key, key, title, href, more, inner))


def now(shape):
    detail = "MapDesktop.dc.html" if shape == "desktop" else "MapMobile.dc.html"

    def card(mode_id, name, end, copy):
        mode_name, data_mode = maps.MODE[mode_id]
        # 744 미만은 남은 시간만 보이고 모드 이름은 그림이 맡는다(화면 낭독기에는 읽힌다). 마크업은 두 폭이 같다
        sub = '<span class="isg-sr isg-now__mode-name">%s · </span><span class="isg-now__left">%s</span>' % (mode_name, maps.left(end))
        return ('<li><a class="isg-now__card isg-mode"%s href="%s"%s><span class="isg-now__mode"><img src="%s" alt=""></span>'
                '<span><span class="isg-now__name">%s</span><span class="isg-now__sub">%s</span></span></a></li>'
                % (' data-mode="%s"' % data_mode if data_mode else '', detail, ' tabindex="-1"' if copy else '', A["mode"][str(mode_id)], name, sub))

    def cards(copy):  # 둘째 목록은 이어 붙인 사본이다: 화면 낭독기와 키보드에는 한 벌만 있다
        return ('<ul class="isg-now" %s style="--n: %d">%s</ul>'
                % ('aria-hidden="true"' if copy else 'role="list"', len(maps.ROTATION), "".join(card(m, n, e, copy) for _, m, n, e in maps.ROTATION)))

    return strip(shape, "now", "지금 진행 중", "이벤트 전체", "MapsDesktop.dc.html" if shape == "desktop" else "MapsMobile.dc.html",
                 '<div class="isg-nowrail" ref="{{rail}}">%s%s</div>' % (cards(False), cards(True)))


def best(shape):
    detail = "BrawlerDesktop.dc.html" if shape == "desktop" else "BrawlerMobile.dc.html"
    cards = "".join(
        '<li><a class="isg-best__card" href="%s"><span class="isg-avatar" data-rarity="%s"><span class="isg-avatar__initial" aria-hidden="true">%s</span><img class="isg-avatar__img" src="%s" alt=""></span>'
        '<span class="isg-best__name">%s</span><span class="isg-best__stat"><span class="isg-tier isg-tier--%s isg-tier--sm" role="img" aria-label="티어 %s">%s</span><span><span class="isg-sr">승률 </span>%s</span></span></a></li>'
        % (detail, rarity, name[0], A["portrait"][bid], name, tier.lower(), tier, tier, win) for name, bid, rarity, tier, win in BEST)  # 늘 여섯을 넣고 744 미만은 부품이 넷째부터 감춘다
    return strip(shape, "best", "이번 패치 티어 상위", "브롤러 전체", "MetaDesktop.dc.html" if shape == "desktop" else "MetaMobile.dc.html",
                 '<ul class="isg-best" role="list">%s</ul>' % cards)


def hero(shape):
    desk = shape == "desktop"
    drop = ''
    if desk:
        drop = ('<sc-if value="{{dropRecent}}" hint-placeholder-val="{{false}}"><div class="isg-home__drop">%s</div></sc-if>'
                '<sc-if value="{{dropEmpty}}" hint-placeholder-val="{{false}}"><div class="isg-home__drop">%s</div></sc-if>'
                % (search_boards.recent_drop("desktop", False), search_boards.recent_drop("desktop", True)))
    return ('<section class="isg-home" data-shape="%s" aria-labelledby="home-title">'
            '<img class="isg-home__art isg-home__art--left" src="%s" alt=""><img class="isg-home__art isg-home__art--right" src="%s" alt="">'
            '<div class="isg-home__in"><img class="isg-home__logo" src="%s" alt="ImStarGG"><h1 id="home-title" class="isg-home__say">브롤스타즈 전적 · 브롤러 통계</h1>'
            '<div class="isg-home__box"><form class="isg-home__form" role="search" action="%s"><label class="isg-search"><span class="isg-iconswap">%s</span>'
            '<input class="isg-search__input" type="search" name="q" placeholder="%s" aria-label="통합 검색"%s>'
            '<button class="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기">%s</button></label>'
            '<button class="isg-btn isg-btn--primary" type="submit">검색</button></form>%s'
            '<div class="isg-home__guide"><button class="isg-btn isg-btn--text" type="button" aria-haspopup="dialog">%s태그 찾는 법</button></div></div></div></section>'
            % (shape, A["fankit"]["shelly_default"], A["fankit"]["spike_default"], A["logo"]["full"],
               "SearchDesktop.dc.html" if desk else "SearchMobile.dc.html", c.icon(c.SEARCH),
               "#태그 · 플레이어 · 클럽 · 브롤러 · 맵" if desk else "#태그 또는 이름", ' aria-keyshortcuts="/"' if desk else '', c.icon(c.X), drop,
               c.icon(search_boards.QUESTION)))


def desktop():
    body = ('<div class="l-page" data-theme="{{theme}}">\n'
            '  <dc-import name="HeaderDesktop" current="none" home="{{true}}" hint-size="100%%,64px"></dc-import>\n'
            '  %s\n'
            '  <main class="l-main-desktop l-stack-32" style="flex: 1; padding-top: var(--space-32); padding-bottom: var(--space-64)">\n'
            '    %s\n    %s\n  </main>\n'
            '  <dc-import name="FooterDesktop" hint-size="100%%,140px"></dc-import>\n'
            '</div>\n') % (hero("desktop"), now("desktop"), best("desktop"))
    return c.head("홈 — 데스크탑") + body + c.tail((1440, 1080), [
        ("drop", ["none", "recent", "recent-empty"], "none", "검색 칸 포커스의 입력 전 목록(점검 F16). none 닫힘(기본) · recent 최근 검색 · recent-empty 최근 검색 0건")],
        ["dropRecent: this.props.drop === 'recent'", "dropEmpty: this.props.drop === 'recent-empty'", *RAIL_VALS], RAIL)


def mobile():
    body = ('<div class="l-page" data-theme="{{theme}}" data-board="mobile">\n'
            '  %s\n  %s\n'
            '  <main class="l-main-mobile l-stack-24" style="flex: 1; padding-top: var(--space-20); padding-bottom: var(--space-40)">\n'
            '    %s\n    %s\n  </main>\n'
            '  <dc-import name="FooterMobile" hint-size="100%%,260px"></dc-import>\n'
            '</div>\n') % (parts.topbar("none", home=True), hero("mobile"), now("mobile"), best("mobile"))
    return c.head("홈 — 모바일") + body + c.tail((390, 1000), None, RAIL_VALS, RAIL)


TOP_SCRIPT = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"current":{"editor":"enum","options":["brawlers","events","ranking","none"],"default":"none"},"detail":{"editor":"boolean","default":false},"home":{"editor":"boolean","default":false},"search":{"editor":"boolean","default":true},"hidden":{"editor":"boolean","default":false},"$preview":{"width":390,"height":48}}'>
class Component extends DCLogic {
  renderVals() {
    // current: 켜진 메뉴. 플레이어 · 문서 화면은 아무것도 켜지 않는다.
    // detail: 상세 화면(브롤러 상세 · 이벤트 상세 · 클럽)이 켜는 부모 메뉴. 지금 쪽이 아니라 목록으로 가므로 aria-current="true" 다. 모양은 같다.
    // home: 홈은 로고와 검색이 히어로에 있어 메뉴만 둔다(첫 글자의 시작선은 디자인 시스템 AppHeader 가 맞춘다). search: 검색 결과 화면은 검색 칸이 본문 첫 줄이라 아이콘을 뺀다.
    // hidden: 아래로 읽는 동안 숨은 모양. 위로 올리면 바로 나온다(0.2초, 움직임 줄이기면 움직임 없이).
    const current = this.props.current ?? 'none';
    const home = this.props.home === true;
    const page = (k) => (current === k ? (this.props.detail === true ? 'true' : 'page') : undefined);
    return {
      cur: { brawlers: page('brawlers'), events: page('events'), ranking: page('ranking') },
      showLogo: !home, showSearch: !home && this.props.search !== false,
      hidden: this.props.hidden === true ? 'true' : undefined
    };
  }
}
</script>
</body>
</html>
'''


def top_bar():
    link = ('    <a class="isg-header__nav-link" href="%s" aria-current="{{cur.%s}}"><span class="isg-header__nav-label" data-label="%s">%s</span></a>\n')
    menu = "".join(link % (href, key, name, name) for key, name, href in (
        ("brawlers", "브롤러", "MetaMobile.dc.html"), ("events", "이벤트", "MapsMobile.dc.html"), ("ranking", "랭킹", "RankingMobile.dc.html")))
    return (c.head("모바일 위 한 줄")
            + '<header class="isg-header" data-shape="mobile" data-hidden="{{hidden}}" style="font-family: var(--font-sans)">\n'
              '  <div class="isg-header__bar isg-header__mobile">\n'
              '    <sc-if value="{{showLogo}}" hint-placeholder-val="{{true}}"><a class="isg-header__logo" href="HomeMobile.dc.html"><img src="%s" alt="ImStarGG"></a></sc-if>\n'
              '    <nav class="isg-header__nav" aria-label="주 메뉴">\n%s    </nav>\n'
              '    <sc-if value="{{showSearch}}" hint-placeholder-val="{{true}}"><a class="isg-btn isg-btn--icon" href="SearchMobile.dc.html" aria-label="통합 검색">%s</a></sc-if>\n'
              '  </div>\n</header>\n' % (A["logo"]["icon"], menu, c.icon(c.SEARCH)) + TOP_SCRIPT)


if __name__ == "__main__":
    c.write("Main", desktop())
    c.write("HomeMobile", mobile())
    c.write("TopBarMobile", top_bar())
