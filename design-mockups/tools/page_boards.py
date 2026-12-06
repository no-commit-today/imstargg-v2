"""소개 · 이용약관 보드(About · Terms, 데스크탑 · 모바일)를 만든다. 계획 Task 22 · 23, 조사 notes/stage3-states-pages.md 5 · 6장.

실행: python3 -I design-mockups/tools/page_boards.py
- 본문은 develop(origin/develop 의 app/about/page.tsx · app/terms/page.tsx) 글 그대로다. 제목 아래 부연은 뺀다(와이어프레임).
- 소개는 머리글(한 줄 + 두 문단) · 면책 안내 · 문의다. 제공 기능 절은 뺐고 머리글은 새로 썼다(사람 댓글 2026-12-06
  "제공 기능 … 안넣고 싶은데 … 맨 위 소개도 좀 더 그냥 재밌게", 결정 기록 47장). 노하우(산정 · 집계 · 데이터 처리) 절은 없다.
- 글 묶음 · 목차 · 글 안 링크는 디자인 시스템에 없어 토큰으로 조립한다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import stage3_common as c  # noqa: E402

EMAIL = "nocommittoday@gmail.com"  # 서비스 공개 연락처(develop src/config/site.ts)
FAN = '<a class="l-inlink" href="#fan-content-policy">팬 콘텐츠 정책</a>'

# 머리글: 한 줄(title-2 · 모바일 title-3) + 두 문단. 해요체, 기능 목록 · 노하우 없이(결정 기록 47장)
ABOUT_LEAD = "다음 판, 조금 더 이기고 싶다면"
ABOUT_INTRO = [
    "ImStarGG는 브롤스타즈를 좋아하는 사람이 만든 비공식 팬 사이트예요. 이번 맵에서 잘 나가는 브롤러가 누군지, 내 최근 25판은 어땠는지, "
    "친구는 어떤 브롤러로 트로피를 올렸는지 태그 하나로 바로 볼 수 있어요.",
    "공략을 외울 필요는 없어요. 숫자는 ImStarGG가 챙길게요. 여러분은 다음 판만 생각하세요.",
]
DISCLAIMER = ("ImStarGG는 Supercell과 무관한 비공식 팬 사이트이며, Supercell로부터 제휴·후원·승인을 받지 않았습니다. "
              "본 사이트의 콘텐츠는 Supercell의 %s을 따릅니다. 브롤스타즈(Brawl Stars) 및 관련 명칭·이미지의 모든 권리는 Supercell에 있습니다." % FAN)
DISCLAIMER_EN = ("This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell "
                 "and Supercell is not responsible for it.")
CONTACT = ("서비스 관련 문의, 오류 제보, 데이터 정정 요청은 아래 이메일로 보내주세요. "
           "사이트의 “의견 보내기” 메뉴로도 의견을 보낼 수 있습니다.")

TERMS = [
    ("서비스 소개", ["본 약관은 ImStarGG(이하 “사이트”)가 제공하는 브롤스타즈 통계 조회 서비스의 이용 조건과 절차, 이용자와 사이트의 권리·의무를 규정합니다. "
                "이용자가 사이트를 이용함으로써 본 약관에 동의한 것으로 간주합니다."], None),
    ("서비스의 제공 및 변경", ["사이트는 브롤스타즈 공개 API를 기반으로 한 전적·통계·랭킹·이벤트 정보를 제공합니다. 사이트는 서비스의 내용을 사전 고지 없이 변경하거나 중단할 수 있으며, "
                       "무료로 제공되는 서비스의 특성상 운영상·기술상 필요에 따라 일부 기능이 제한될 수 있습니다."], None),
    ("데이터의 정확성과 면책", ["사이트가 제공하는 모든 정보는 Supercell의 공개 API에서 수집한 데이터를 가공한 것으로, 게임 데이터 반영 시점이나 외부 API 상태에 따라 실제 게임 내 정보와 차이가 있을 수 있습니다. "
                       "사이트는 정보의 정확성·완전성·적시성을 보장하지 않으며, 이용자가 본 정보를 신뢰하여 내린 판단과 그 결과에 대해 책임지지 않습니다."], None),
    ("저작권 및 팬 콘텐츠 정책", ["브롤스타즈(Brawl Stars) 및 관련 명칭, 로고, 캐릭터, 이미지 등 게임 관련 지식재산권은 모두 Supercell에 귀속됩니다. "
                         "ImStarGG는 Supercell과 무관한 비공식 팬 사이트이며, Supercell의 %s을 준수합니다. "
                         "사이트가 직접 제작한 디자인·텍스트·코드에 대한 권리는 사이트 운영자에게 있습니다." % FAN], None),
    ("금지 행위", ["이용자는 다음 행위를 해서는 안 됩니다."],
     ["자동화된 수단으로 사이트에 과도한 부하를 유발하거나 데이터를 무단으로 대량 수집(크롤링·스크래핑)하는 행위",
      "사이트의 정상적인 운영을 방해하거나 시스템에 무단으로 접근하려는 행위",
      "사이트의 콘텐츠를 무단으로 상업적 목적에 이용하는 행위",
      "관련 법령 또는 본 약관, Supercell의 팬 콘텐츠 정책을 위반하는 행위"]),
    ("약관의 변경", ["본 약관은 필요 시 개정될 수 있으며, 변경된 약관은 본 페이지에 게시함으로써 효력이 발생합니다."], None),
    ("문의", ['약관 관련 문의: <a class="l-inlink" href="mailto:%s">%s</a>' % (EMAIL, EMAIL)], None),
]
UPDATED = "최종 업데이트: 2026년 6월 17일"

CSS = '''/* 소개 · 이용약관(Task 22 · 23). 글 묶음 · 목차 · 글 안 링크는 디자인 시스템에 없어 조립한다 */
.l-article { width: 100%; max-width: 720px; }
.l-inlink { color: var(--ink); text-decoration: underline; }
.l-muted { color: var(--ink-2); }
.l-bullets { display: grid; gap: var(--space-4); margin: 0; padding-left: var(--space-20); }
/* 이용약관 목차(데스크탑): 막대 없이 글자로 가른다(디자인 시스템 탭 규칙) */
.l-terms { display: grid; grid-template-columns: 200px minmax(0, 720px); gap: var(--space-48); align-items: start; }
.l-toc { position: sticky; top: var(--space-24); display: grid; }
.l-toc > a { display: flex; align-items: center; min-height: 36px; color: var(--ink-3); text-decoration: none; }
.l-toc > a[aria-current] { color: var(--ink); }
'''


def section(sid, title, body, shape):
    h2 = "title-3" if shape == "desktop" else "title-section"
    return ('<section class="l-stack-12" aria-labelledby="%s"><h2 id="%s" class="%s l-reset">%s</h2>%s</section>'
            % (sid, sid, h2, title, body))


def para(text, shape, extra=""):
    # 글 문단은 디자인 시스템 isg-prose(1024 미만 14/22, 이상 15/22, keep-all, 요청 14)
    return '<p class="isg-prose l-reset%s">%s</p>' % (extra, text)


def lead(shape):
    cls = "title-2" if shape == "desktop" else "title-section"  # 1024 미만은 title-3(데스크탑 전용) 대신 title-section(요청 14)
    return ('<div class="l-stack-12"><p class="%s l-reset">%s</p>%s</div>'
            % (cls, ABOUT_LEAD, "".join(para(t, shape) for t in ABOUT_INTRO)))


def about(shape):
    h1 = "title-1" if shape == "desktop" else "title-2"
    gap = "l-stack-32" if shape == "desktop" else "l-stack-24"
    contact = (para(CONTACT, shape) + para('이메일: <a class="l-inlink" href="mailto:%s">%s</a>' % (EMAIL, EMAIL), shape)
               + '<div><button class="isg-btn isg-btn--secondary" type="button" aria-haspopup="dialog">의견 보내기</button></div>')
    body = ('<article class="l-article %s"><h1 class="%s l-reset">소개</h1>%s%s%s</article>'
            % (gap, h1,
               lead(shape),
               section("about-disclaimer", "면책 안내", para(DISCLAIMER, shape) + para(DISCLAIMER_EN, shape, " l-muted"), shape),
               section("about-contact", "문의", contact, shape)))
    main = "    %s\n" % body
    title = "소개 — %s" % ("데스크탑" if shape == "desktop" else "모바일")
    if shape == "desktop":
        frame = c.page_desktop("none", main, main_cls="", pad_top="var(--space-32)")
        return c.head(title, CSS) + frame + c.tail((1440, 1200))
    frame = c.page_mobile("none", main, main_cls="", pad_top="var(--space-24)")
    return c.head(title, CSS) + frame + c.tail((390, 1100))


def terms_sections(shape):
    out = []
    for i, (title, paras, bullets) in enumerate(TERMS, 1):
        body = "".join(para(p, shape) for p in paras)
        if bullets:
            body += '<ul class="l-bullets isg-prose">%s</ul>' % "".join("<li>%s</li>" % b for b in bullets)
        out.append(section("terms-%d" % i, title, body, shape))
    return "".join(out)


def terms(shape):
    if shape == "desktop":
        toc = "".join('<a class="small%s" href="#terms-%d"%s>%s</a>'
                      % ("-strong" if i == 1 else "", i, ' aria-current="location"' if i == 1 else '', t) for i, (t, _, _) in enumerate(TERMS, 1))
        main = ('    <div class="l-stack-4"><h1 class="title-1 l-reset">이용약관</h1><p class="small l-reset l-muted">%s</p></div>\n'
                '    <div class="l-terms"><nav class="l-toc" aria-label="목차">%s</nav><div class="l-stack-32">%s</div></div>\n'
                % (UPDATED, toc, terms_sections(shape)))
        frame = c.page_desktop("none", main, main_cls="l-stack-32", pad_top="var(--space-32)")
        return c.head("이용약관 — 데스크탑", CSS) + frame + c.tail((1440, 1500))
    main = ('    <div class="l-stack-4"><h1 class="title-2 l-reset">이용약관</h1><p class="caption l-reset l-muted">%s</p></div>\n'
            '    <div class="l-stack-24">%s</div>\n' % (UPDATED, terms_sections(shape)))
    frame = c.page_mobile("none", main, main_cls="l-stack-24", pad_top="var(--space-24)")
    return c.head("이용약관 — 모바일", CSS) + frame + c.tail((390, 2400))


if __name__ == "__main__":
    c.write("AboutDesktop", about("desktop"))
    c.write("AboutMobile", about("mobile"))
    c.write("TermsDesktop", terms("desktop"))
    c.write("TermsMobile", terms("mobile"))
