"""3단계 생성기(ranking · club · search · state · page)가 함께 쓰는 조각. 계획 3단계 공통.

- 보드 틀(HEAD · TAIL · 데스크탑/모바일 쪽 틀)은 1 · 2단계 생성기(maps_boards · map_boards)와 같은 모양이다.
- 그림 주소는 tools/asset_map.json, 아이콘은 lucide 선 아이콘(인라인 SVG)이다.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import parts  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
ASSETS = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))

SVG = ('<svg class="%s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
       'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>')

# lucide 아이콘의 path 묶음
CHEVRON_DOWN = '<path d="m6 9 6 6 6-6"></path>'
CHEVRON_RIGHT = '<path d="m9 18 6-6-6-6"></path>'
CHEVRONS_UP_DOWN = '<path d="m7 15 5 5 5-5"></path><path d="m7 9 5-5 5 5"></path>'
SEARCH = '<path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle>'
X = '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'
PAUSE = '<rect x="14" y="3" width="5" height="18" rx="1"></rect><rect x="5" y="3" width="5" height="18" rx="1"></rect>'
PLAY = '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"></path>'
ALERT = '<circle cx="12" cy="12" r="10"></circle><line x1="12" x2="12" y1="8" y2="12"></line><line x1="12" x2="12.01" y1="16" y2="16"></line>'
USER = '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>'
USERS = ('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle>'
         '<path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>')
COPY = ('<rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect>'
        '<path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>')
REFRESH = ('<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path>'
           '<path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path>')
INBOX = ('<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline>'
         '<path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>')
CLOCK = '<circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path>'
ARROW_UP = '<path d="m5 12 7-7 7 7"></path><path d="M12 19V5"></path>'
ARROW_DOWN = '<path d="M12 5v14"></path><path d="m19 12-7 7-7-7"></path>'
MINUS = '<path d="M5 12h14"></path>'


def icon(paths, cls="isg-icon"):
    return SVG % (cls, paths)


def num(n):
    return "{:,}".format(n)


def select(name, value, cls=""):
    """디자인 시스템 Select: 값만 보이고 이름은 isg-sr 이다(결정 기록 3장)."""
    extra = " " + cls if cls else ""
    return ('<button class="isg-select%s" type="button" aria-haspopup="listbox" aria-expanded="false">'
            '<span class="isg-sr">%s </span><span class="isg-select__value">%s</span>%s</button>' % (extra, name, value, icon(CHEVRON_DOWN)))


def search(placeholder, label, value=""):
    """디자인 시스템 SearchField. value 가 있으면 지우기 단추가 보이는 입력 상태다."""
    val = ' value="%s"' % value if value else ''
    return ('<label class="isg-search">%s<input class="isg-search__input" type="search" placeholder="%s" aria-label="%s"%s>'
            '<button class="isg-search__clear isg-btn isg-btn--icon" type="button" aria-label="지우기">%s</button></label>'
            % (icon(SEARCH), placeholder, label, val, icon(X)))


def head(title, css=""):
    return ('<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<title>%s</title>\n'
            '<script src="./support.js"></script>\n'
            '<link rel="stylesheet" href="ds/imstargg/tokens.css">\n'
            '<link rel="stylesheet" href="ds/imstargg/components/bundle.css">\n'
            '<link rel="stylesheet" href="layout.css">\n'
            '</head>\n<body>\n<x-dc>\n<helmet>\n<style>\nbody{margin:0}\n%s</style>\n</helmet>\n' % (title, css))


def tail(size, extra=None, computed=None, members=""):
    """조절: 테마와 와이어프레임이 그린 상태만(설계 3장). extra = [(이름, 선택지 목록, 기본값, 주석)].
    computed = ["이름: JS 식"] 은 조절 값으로 계산해 넘기는 값이다(예: aria-checked).
    members 는 renderVals 앞에 넣는 클래스 본문이다(보드에서 실제로 눌리는 것: 홈의 흐르는 줄)."""
    extra = extra or []
    props = {"theme": {"editor": "enum", "options": ["light", "dark"], "default": "light"}}
    vals = ["theme: this.props.theme ?? 'light'"]
    notes = []
    for name, options, default, note in extra:
        props[name] = {"editor": "enum", "options": options, "default": default}
        vals.append("%s: this.props.%s ?? '%s'" % (name, name, default))
        if note:
            notes.append("    // %s: %s\n" % (name, note))
    vals += computed or []
    props["$preview"] = {"width": size[0], "height": size[1]}
    return ("</x-dc>\n<script type=\"text/x-dc\" data-dc-script data-props='%s'>\n"
            "class Component extends DCLogic {\n%s  renderVals() {\n%s    return { %s };\n  }\n}\n</script>\n</body>\n</html>\n"
            % (json.dumps(props, ensure_ascii=False, separators=(",", ":")), members, "".join(notes), ", ".join(vals)))


def _main(shape, main_cls, pad_top, pad_bottom, main, hero):
    """(여는 쪽, 본문, 닫는 쪽). hero 가 있으면 main 은 폭을 묶지 않고 머리 아래 내용만 묶는다(ProfileHero 는 화면 폭을 다 쓴다)."""
    box = 'class="l-main-%s %s" style="%spadding-top: %s; padding-bottom: %s"' % (shape, main_cls, "" if hero else "flex: 1; ", pad_top, pad_bottom)
    if hero:
        return '  <main class="l-grow">\n  %s\n  <div %s>\n' % (hero, box), main, "</div>\n  </main>"
    return '  <main %s>\n' % box, main, "</main>"


def page_desktop(current, main, attrs="", main_cls="l-stack-32", pad_top="var(--space-32)", hero="", detail=False):
    """데스크탑 쪽 틀: 헤더(현재 메뉴) · 본문 · 하단. hero 는 화면 폭을 다 쓰는 머리(플레이어 · 클럽 · 목록 머리)다. detail 은 부모 메뉴를 켜는 상세 화면이다."""
    return ('<div class="l-page" data-theme="{{theme}}"%s>\n'
            '  <dc-import name="HeaderDesktop" current="%s"%s hint-size="100%%,64px"></dc-import>\n'
            '%s%s'
            '  %s\n'
            '  <dc-import name="FooterDesktop" hint-size="100%%,140px"></dc-import>\n'
            '</div>\n') % (attrs, current, parts.DETAIL if detail else '', *_main("desktop", main_cls, pad_top, "var(--space-48)", main, hero))


def page_mobile(current, main, attrs="", main_cls="l-stack-24", pad_top="var(--space-16)", hero="", detail=False):
    """모바일 쪽 틀: 위 한 줄(지금 메뉴) · 본문 · 하단."""
    return ('<div class="l-page" data-theme="{{theme}}" data-board="mobile"%s>\n'
            '  %s\n'
            '%s%s'
            '  %s\n'
            '  <dc-import name="FooterMobile" hint-size="100%%,260px"></dc-import>\n'
            '</div>\n') % (attrs, parts.topbar(current, detail=detail), *_main("mobile", main_cls, pad_top, "var(--space-32)", main, hero))


def write(name, html):
    (PROJECT / ("%s.dc.html" % name)).write_text(html, encoding="utf-8")
    print("%s.dc.html" % name)


def add_row(row_key, row_title, boards, note_key, note_text):
    """canvas.json 에 줄 하나를 더하거나 고친다(계획 2단계 공통 차례 5).
    - 처음이면 맨 아래 보드 밑 120 에 제목 메모, 그 밑 300 에 보드를 둔다. 이미 있으면 자리는 그대로 두고 크기 · 제목 · 글만 고친다.
    - boards: [(파일 이름, 보드 제목, 폭, 높이, x)]. 메모는 마지막 보드 오른쪽 70 에 둔다(2단계 줄과 같은 꼴)."""
    path = PROJECT / "canvas.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    b, n = data["boards"], data["notes"]
    first = boards[0][0]
    if first in b:
        y = b[first]["y"]
    else:
        y = max(v["y"] + v["h"] for v in b.values()) + 120 + 300
        n[row_key] = {"kind": "title1", "maxW": 2500, "w": 240, "x": 0, "y": y - 300, "text": row_title}
        data["noteOrder"].append(row_key)
    n[row_key]["text"] = row_title
    right = 0
    for name, title, w, h, x in boards:
        b[name] = {"expand": "fill", "h": h, "title": title, "w": w, "x": x, "y": y}
        if name not in data["order"]:
            data["order"].append(name)
        right = max(right, x + w)
    if note_key not in n:
        data["noteOrder"].append(note_key)
    n[note_key] = {"w": 460, "x": right + 70, "y": y, "text": note_text}
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print("canvas.json: %s y=%d" % (row_key, y))
