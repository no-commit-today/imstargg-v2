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


# 흐르는 줄을 손으로 다루기(결정 기록 81장): 누르거나 마우스를 올리면 멈추고, 끌면 양쪽으로 밀리고, 놓으면 그 자리에서 다시 흐른다.
# 잡을 때 흐른 거리를 스크롤로 옮기고(unfold: 스크롤은 0 아래로 못 가 그대로면 뒤로 밀리지 않는다), 놓은 뒤 스크롤을 움직임의 시각으로 되돌린다(fold)
RAIL = '''  state = { held: false };
  lap(rail) {
    const moves = [...rail.children].flatMap((list) => list.getAnimations());
    const { duration = 0, delay = 0 } = moves[0]?.effect.getComputedTiming() ?? {};
    return { moves, duration, delay, width: rail.firstElementChild.getBoundingClientRect().width };
  }
  unfold(rail) {
    const { moves, duration, delay, width } = this.lap(rail);
    if (!moves.length || !width) return;
    const gone = (rail.scrollLeft + (Math.max(0, moves[0].currentTime - delay) / duration) * width) % width;
    for (const move of moves) move.currentTime = delay;
    // 같은 목록이 둘이라 한 바퀴 뒤도 같은 그림이다: 앞이 좁으면 둘째 벌로 옮겨 앞뒤로 밀 자리를 둔다
    rail.scrollLeft = gone < (width - rail.clientWidth) / 2 ? gone + width : gone;
  }
  fold(rail) {
    const { moves, duration, delay, width } = this.lap(rail);
    if (!moves.length || !width) return;
    for (const move of moves) move.currentTime = delay + ((Math.max(0, move.currentTime - delay) + (duration * rail.scrollLeft) / width) % duration);
    rail.scrollLeft = 0;
  }
  hold(rail) {
    clearTimeout(this.timer);
    if (!this.state.held) { this.unfold(rail); this.setState({ held: true }); }
  }
  release(rail, after) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.fold(rail); this.setState({ held: false }); }, after);
  }
  rail = {
    // 마우스: 올리면 멈추고 나가면 바로 다시 흐른다. 끄는 동안은 줄 밖으로 나가도 잡고 있다
    enter: (e) => { if (e.pointerType === 'mouse') this.hold(e.currentTarget); },
    leave: (e) => { if (e.pointerType === 'mouse') { this.drag = null; this.release(e.currentTarget, 0); } },
    down: (e) => { if (e.pointerType === 'mouse' && e.button === 0) { this.drag = { x: e.clientX, from: e.currentTarget.scrollLeft }; this.moved = false; } },
    move: (e) => {
      if (!this.drag || !(e.buttons & 1)) return;
      const rail = e.currentTarget, by = e.clientX - this.drag.x, { moves, width } = this.lap(rail), to = this.drag.from - by;
      if (!this.moved && Math.abs(by) < 5) return;
      if (!this.moved) { this.moved = true; rail.setPointerCapture(e.pointerId); }
      rail.scrollLeft = moves.length ? ((to % width) + width) % width : to; // 흐르는 줄은 끝없이 이어진다. 움직임 줄이기면 끝에서 멈춘다
    },
    up: () => { this.drag = null; },
    // 끌고 놓은 것, 멈추려고 0.5초 넘게 누르고 있던 것은 누른 것이 아니다: 카드의 링크로 가지 않는다
    click: (e) => { if (this.moved && e.detail) { e.preventDefault(); e.stopPropagation(); this.moved = false; } },
    still: (e) => e.preventDefault(),
    // 손가락: 대면 멈추고 브라우저의 밀기를 그대로 쓴다. 떼고(미끄러지면 멎고) 3초 뒤 다시 흐른다
    touch: (e) => {
      const touching = e.touches.length > 0;
      if (touching && !this.touching) { this.since = e.timeStamp; this.moved = false; }
      if (!touching) this.moved = e.timeStamp - this.since > 500;
      this.touching = touching;
      if (touching) this.hold(e.currentTarget); else this.release(e.currentTarget, 3000);
    },
    menu: (e) => { if (this.touching) e.preventDefault(); },
    slide: (e) => { if (this.timer && this.state.held && !this.touching && !this.drag && !e.currentTarget.matches(':hover')) this.release(e.currentTarget, 3000); }
  };
'''
RAIL_VALS = ["held: this.state.held ? 'true' : undefined", "rail: this.rail"]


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
                 '<div class="isg-nowrail" data-paused="{{held}}" onPointerEnter="{{rail.enter}}" onPointerLeave="{{rail.leave}}" onPointerDown="{{rail.down}}" onPointerMove="{{rail.move}}"'
                 ' onPointerUp="{{rail.up}}" onPointerCancel="{{rail.up}}" onClickCapture="{{rail.click}}" onDragStart="{{rail.still}}" onContextMenu="{{rail.menu}}" onTouchStart="{{rail.touch}}" onTouchEnd="{{rail.touch}}" onTouchCancel="{{rail.touch}}"'
                 ' onScroll="{{rail.slide}}">%s%s</div>' % (cards(False), cards(True)))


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
