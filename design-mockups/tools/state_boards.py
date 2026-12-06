"""쪽 전체 상태 보드 여섯(404 · 플레이어·클럽 없음 · 오류, 데스크탑 · 모바일)을 만든다. 계획 Task 19 · 20 · 21.
조사: notes/stage3-states-pages.md 1~4 · 7장.

실행: python3 -I design-mockups/tools/state_boards.py
- 디자인 시스템 StateView 의 쪽 전체 상태(isg-state--page, 요청 10 반영판 1796568105-26a2)를 쓴다: 그림 → (404 · 태그) → 제목 → 버튼 줄 → 상태 줄.
- 헤더 · 하단 탭은 켜지 않는다(none). 모바일 여섯 보드 모두 하단을 둔다(결정 기록 3장).
- 그림은 팬 키트의 브롤러 감정 핀이다(사람 댓글 2026-12-06 "팬킷에서 … 거스가 우는 모습? 등 고려해봐", 결정 기록 47장).
  사람 댓글 2026-12-07 "에드거나 오티스나 … 사람들이 좋아하는 브롤러들의 이미지를 섞어서"로 거스 하나에서 화면마다 다른 브롤러로 바꿨다(결정 기록 59장).
  감정은 그대로다: 404 는 에드거 우는 핀, 아직 모으지 않음 · 불러오는 중은 오티스 기본 핀, 불러오기 실패는 레온 식은땀 핀,
  게임에 없는 태그는 스파이크 이마 짚는 핀, 오류는 크로우 식은땀 핀.
- 게임에 없는 태그는 태그 줄 대신 제목 아래에 입력한 태그를 채운 검색 칸(isg-state__search) + 주 버튼 '다시 검색', 버튼 줄은 보조 '홈으로' 하나다
  (디자인 시스템 1796607963-8ea0 StateView, 2026-12-07 점검 F17: 태그 글자 + '홈으로' 로는 오타를 고칠 길이 없었다).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import stage3_common as c  # noqa: E402

TAG = "#2PQ9L8YV"
QUESTION = '<circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><path d="M12 17h.01"></path>'
LOADER = '<path d="M21 12a9 9 0 1 1-6.219-8.56"></path>'
PIN = c.ASSETS["fankit"]  # 팬 키트 Pins, 캔버스 자산. 이름은 팬 키트 제목 그대로
# 태그 찾는 법 단계(TagGuide.dc.html 과 같은 그림 · 문구 · alt)
GUIDE = {
    "player": [("1", "로비 왼쪽 위 프로필을 눌러요", "/_blob/5e47be151a83f812712ce364ccafa0a0", 800, 400, "브롤스타즈 로비 왼쪽 위의 프로필 버튼"),
               ("2", "프로필 사진 아래가 플레이어 태그예요", "/_blob/631f8ea0643f38f8f8307270cf13b403", 600, 300, "프로필 화면의 프로필 사진 아래에 있는 플레이어 태그")],
    "club": [("1", "로비 오른쪽 클럽을 눌러요", "/_blob/cfc49c046ed9674ad096c2a9b7ae6f5c", 760, 380, "브롤스타즈 로비 오른쪽의 클럽 버튼"),
             ("2", "오른쪽 위 인원수를 눌러요", "/_blob/148a3d85e8aad7542bca9c485888304b", 680, 340, "클럽 채팅 화면 오른쪽 위의 인원수 버튼"),
             ("3", "클럽 태그를 확인해요", "/_blob/afb591dfb8dc907f71711048330c58ad", 600, 300, "클럽 정보 화면의 클럽 태그")],
}

CSS = '''/* 쪽 전체 상태는 디자인 시스템 StateView(isg-state--page)다. 조절에 따라 한 가지만 보인다 */
[data-kind="player"] .l-k-club, [data-kind="club"] .l-k-player { display: none; }
[data-state="ready"] .l-s:not(.l-s-ready), [data-state="running"] .l-s:not(.l-s-running),
[data-state="failed"] .l-s:not(.l-s-failed), [data-state="missing"] .l-s:not(.l-s-missing) { display: none; }
[data-guide="closed"] .l-guide { display: none; }
'''


def home(shape):
    return "Main.dc.html" if shape == "desktop" else "HomeMobile.dc.html"


def art(*pins):
    """pins: (핀 이름, 붙일 클래스) 여럿. 클래스로 조절 상태마다 하나만 보인다."""
    imgs = "".join('<img class="%s" src="%s" alt="" width="128" height="128">' % (cls, PIN[name]) for name, cls in pins)
    return '      <span class="isg-state__art">%s</span>\n' % imgs


def page(shape, title, main, attrs, kind, extra=None, computed=None, size=None, after=""):
    """kind: 쪽 상태의 data-kind. after: 가운데 정렬 묶음 밖에 둘 것(대화상자). 묶음 안에 두면 text-align 을 물려받는다(새 눈 검토 1)."""
    body = '    <div class="isg-state isg-state--page" data-kind="%s" data-shape="%s">\n%s    </div>\n%s' % (kind, shape, main, after)
    if shape == "desktop":
        frame = c.page_desktop("none", body, attrs=attrs, main_cls="", pad_top="var(--space-32)")
    else:
        frame = c.page_mobile("none", body, attrs=attrs, main_cls="", pad_top="var(--space-16)")
    return c.head(title, CSS) + frame + c.tail(size, extra, computed)


# ── 404 ──

def notfound(shape):
    s = "Desktop" if shape == "desktop" else "Mobile"
    main = (art(("edgar_sad_pin", ""))
            + '      <p class="isg-state__code" aria-hidden="true">404</p>\n'
            '      <h1 class="isg-state__title">{{nfTitle}}</h1>\n'
            '      <div class="isg-state__actions"><a class="isg-btn isg-btn--primary" href="{{nfHref}}">{{nfButton}}</a></div>\n')
    kind = "(this.props.kind ?? 'page')"
    computed = [
        "nfTitle: ({page: '페이지를 찾을 수 없어요', brawler: '브롤러를 찾을 수 없어요', event: '이벤트를 찾을 수 없어요'})[%s]" % kind,
        "nfButton: ({page: '홈으로', brawler: '브롤러 목록', event: '이벤트 목록'})[%s]" % kind,
        "nfHref: ({page: '%s', brawler: 'Meta%s.dc.html', event: 'Maps%s.dc.html'})[%s]" % (home(shape), s, s, kind),
    ]
    return page(shape, "404 — %s" % ("데스크탑" if shape == "desktop" else "모바일"), main, "", "not-found",
                [("kind", ["page", "brawler", "event"], "page", "page 없는 주소 · brawler 없는 브롤러 ID · event 없는 이벤트 ID")], computed,
                (1440, 900) if shape == "desktop" else (390, 1100))


# ── 플레이어·클럽 없음 ──

def guide_dialog():
    def steps(kind):
        return "".join('<li class="isg-guide__step"><p class="isg-guide__cap"><span class="isg-guide__num" aria-hidden="true">%s</span>%s</p>'
                       '<img class="isg-guide__img" src="%s" width="%d" height="%d" alt="%s"></li>' % s for s in GUIDE[kind])
    return ('      <div class="isg-scrim l-guide">\n'
            '        <section class="isg-dialog isg-float" role="dialog" aria-modal="true" aria-labelledby="tag-guide-title">\n'
            '          <header class="isg-dialog__head"><h2 class="isg-dialog__title" id="tag-guide-title">태그 찾는 법</h2>'
            '<button class="isg-btn isg-btn--icon" type="button" aria-label="닫기">%s</button></header>\n'
            '          <div class="isg-dialog__body" tabindex="0" role="region" aria-labelledby="tag-guide-title"><div class="isg-guide">'
            '<div class="isg-seg" role="radiogroup" aria-label="태그 종류">'
            '<button class="isg-seg__opt" type="button" role="radio" aria-checked="{{playerChecked}}">플레이어 태그</button>'
            '<button class="isg-seg__opt" type="button" role="radio" aria-checked="{{clubChecked}}">클럽 태그</button></div>'
            '<ol class="isg-guide__steps l-k-player">%s</ol><ol class="isg-guide__steps l-k-club">%s</ol></div></div>\n'
            '        </section>\n      </div>\n') % (c.icon(c.X), steps("player"), steps("club"))


def player_notfound(shape):
    home_btn = '<a class="isg-btn isg-btn--secondary" href="%s">홈으로</a>' % home(shape)
    main = (
        art(("otis_pin", "l-s l-s-ready l-s-running"), ("leon_phew_pin", "l-s l-s-failed"), ("spike_facepalm_pin", "l-s l-s-missing"))
        + '      <p class="isg-state__tag l-s l-s-ready l-s-running l-s-failed">%s</p>\n' % TAG
        + '      <div role="status"><h1 class="isg-state__title">{{pnTitle}}</h1></div>\n'
        # 게임에 없는 태그: 입력한 태그를 채운 검색 칸(지우기 버튼 없이) + 주 버튼 '다시 검색'. 칸 폭은 1024 미만 쪽 폭, 이상 최대 400px(디자인 시스템 규칙)
        + '      <form class="isg-state__search l-s l-s-missing" role="search" action="#"><label class="isg-search">%s'
          '<input class="isg-search__input" type="search" aria-label="{{tagLabel}}" value="%s"></label>'
          '<button class="isg-btn isg-btn--primary" type="submit">다시 검색</button></form>\n' % (c.icon(c.SEARCH), TAG)
        + '      <div class="isg-state__actions l-s l-s-ready"><button class="isg-btn isg-btn--primary" type="button" aria-label="{{loadLabel}}">%s불러오기</button>%s</div>\n'
        % (c.icon(c.REFRESH), home_btn)
        + '      <div class="isg-state__actions l-s l-s-running"><button class="isg-btn isg-btn--primary" type="button" aria-busy="true" aria-disabled="true">%s불러오는 중…</button>%s</div>\n'
        % (c.icon(LOADER), home_btn)
        + '      <div class="isg-state__actions l-s l-s-failed"><button class="isg-btn isg-btn--primary" type="button">%s다시 시도</button>%s</div>\n'
        % (c.icon(c.REFRESH), home_btn)
        + '      <p class="isg-state__status l-s l-s-failed" role="status">%s불러오지 못했어요</p>\n' % c.icon(c.ALERT, "isg-icon isg-icon--sm")
        + '      <div class="isg-state__actions l-s l-s-missing">%s</div>\n' % home_btn
        + '      <div class="isg-state__actions"><button class="isg-btn isg-btn--text" type="button" aria-haspopup="dialog">%s태그 찾는 법</button></div>\n' % c.icon(QUESTION)
    )
    kind = "(this.props.kind ?? 'player')"
    state = "(this.props.state ?? '%s')" % ("ready" if shape == "desktop" else "missing")
    computed = [
        "pnTitle: %s === 'missing' ? (%s === 'club' ? '게임에 없는 클럽 태그예요' : '게임에 없는 플레이어 태그예요') : (%s === 'club' ? '클럽 기록이 아직 없어요' : '플레이어 기록이 아직 없어요')"
        % (state, kind, kind),
        "loadLabel: '%s ' + (%s === 'club' ? '클럽' : '플레이어') + ' 불러오기'" % (TAG, kind),
        "tagLabel: %s === 'club' ? '클럽 태그' : '플레이어 태그'" % kind,
        "playerChecked: %s === 'club' ? 'false' : 'true'" % kind,
        "clubChecked: %s === 'club' ? 'true' : 'false'" % kind,
    ]
    extra = [("kind", ["player", "club"], "player", "player 플레이어 · club 클럽"),
             ("state", ["ready", "running", "failed", "missing"], "ready" if shape == "desktop" else "missing",
              "ready 아직 모으지 않음 · running 불러오는 중 · failed 갱신 실패 · missing 게임에 없는 태그"),
             ("guide", ["closed", "open"], "closed", "태그 찾는 법 대화상자")]
    attrs = ' data-kind="{{kind}}" data-state="{{state}}" data-guide="{{guide}}"'
    return page(shape, "플레이어·클럽 없음 — %s" % ("데스크탑" if shape == "desktop" else "모바일"), main, attrs, "no-record", extra, computed,
                (1440, 900) if shape == "desktop" else (390, 1100), after=guide_dialog())


# ── 오류 ──

def error(shape):
    main = (art(("crow_phew_pin", ""))
            + '      <h1 class="isg-state__title">문제가 발생했어요</h1>\n'
            + '      <div class="isg-state__actions"><button class="isg-btn isg-btn--primary" type="button">%s다시 시도</button>'
              '<a class="isg-btn isg-btn--secondary" href="%s">홈으로</a></div>\n' % (c.icon(c.REFRESH), home(shape)))
    return page(shape, "오류 — %s" % ("데스크탑" if shape == "desktop" else "모바일"), main, "", "error", None, None,
                (1440, 900) if shape == "desktop" else (390, 1100))


if __name__ == "__main__":
    for shape, s in (("desktop", "Desktop"), ("mobile", "Mobile")):
        c.write("NotFound" + s, notfound(shape))
        c.write("PlayerNotFound" + s, player_notfound(shape))
        c.write("Error" + s, error(shape))
