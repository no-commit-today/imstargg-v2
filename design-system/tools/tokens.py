"""tokens.json 문법 검사 → out/tokens.css 컴파일 → 대비 계산 → project/contrast.md.

usage: uv run -q python3 -I design-system/tools/tokens.py check
실패가 하나라도 있으면 종료 코드 1.
"""
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent  # design-system/
PROJECT = ROOT / "project"
TOKENS = PROJECT / "tokens.json"
PAIRS = ROOT / "tools" / "pairs.json"
OUT_CSS = ROOT / "out" / "tokens.css"
CONTRAST_MD = PROJECT / "contrast.md"

NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
HEX_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")
FUNC_RE = re.compile(r"^(rgba?|hsla?|oklch|oklab|lab|lch|color)\(([0-9a-z.,%/ +-]*)\)$")
ALIAS_RE = re.compile(r"^\{([A-Za-z0-9][A-Za-z0-9_.-]{0,63})\}$")
LENGTH_RE = re.compile(r"^(?:0|-?\d+(?:\.\d+)?(?:px|rem|em|%))$")
OTHER_RE = re.compile(r"^[A-Za-z0-9 #%(),./+_-]{1,200}$")
SHADOW_BAD = re.compile(r"var\(|url\(")
FAMILY_BAD = re.compile(r"[;{}<>\\()]")
CORE = {"name", "version", "color", "type", "meta"}


class Check:
    def __init__(self):
        self.errors = []

    def fail(self, msg):
        self.errors.append(msg)


def parse_color(v):
    """색 값 → (r, g, b, a) 0–1, 별칭·해석 불가는 None."""
    v = v.strip()
    if HEX_RE.match(v):
        h = v[1:]
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return (r, g, b, a)
    m = FUNC_RE.match(v)
    if m and m.group(1) in ("rgb", "rgba"):
        parts = [p for p in re.split(r"[ ,/]+", m.group(2).strip()) if p]
        if len(parts) not in (3, 4):
            return None
        rgb = []
        for p in parts[:3]:
            rgb.append(float(p[:-1]) / 100 if p.endswith("%") else float(p) / 255)
        a = 1.0
        if len(parts) == 4:
            p = parts[3]
            a = float(p[:-1]) / 100 if p.endswith("%") else float(p)
        return (*rgb, a)
    return None


def valid_color_literal(v):
    return bool(HEX_RE.match(v) or FUNC_RE.match(v))


def lum(c):
    def ch(x):
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(x) for x in c[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def blend(fg, bg):
    a = fg[3]
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3)) + (1.0,)


def ratio(fg, bg):
    l1, l2 = lum(fg), lum(bg)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def check_tokens(c, t):
    if not isinstance(t, dict):
        c.fail("tokens.json 최상위가 객체가 아님")
        return None
    seen = {}

    def claim(name, fam):
        if not NAME_RE.match(name):
            c.fail(f"{fam}: 이름 규칙 위반 '{name}'")
        if name in seen:
            c.fail(f"{fam}: 이름 중복 '{name}' (이미 {seen[name]})")
        seen[name] = fam

    # color
    color = t.get("color")
    if not isinstance(color, dict) or not isinstance(color.get("tokens"), list):
        c.fail("color: {themes, tokens:[…]} 모양이 아님")
        return None
    themes = [th.get("id") for th in color.get("themes", [])]
    if themes[:2] != ["light", "dark"]:
        c.fail(f"color.themes 순서가 light, dark 가 아님: {themes}")
    ctoks = {}
    for tok in color["tokens"]:
        name = tok.get("name", "")
        claim(name, "color")
        if not str(tok.get("usage", "")).strip():
            c.fail(f"color: '{name}' 에 usage 없음")
        val = tok.get("value")
        vals = {th: val for th in themes} if isinstance(val, str) else dict(val or {})
        if not isinstance(val, (str, dict)):
            c.fail(f"color: '{name}' 값 모양이 틀림")
        for th, v in list(vals.items()):
            if th not in themes:
                c.fail(f"color: '{name}' 에 모르는 테마 '{th}'")
            if not isinstance(v, str) or not (valid_color_literal(v) or ALIAS_RE.match(v)):
                c.fail(f"color: '{name}' [{th}] 값이 형식 밖 '{v}'")
        ctoks[name] = vals
    # 별칭 해석
    resolved = {th: {} for th in themes}

    def resolve(name, th, depth=0, stack=()):
        if name not in ctoks:
            return None
        if name in stack or depth > 16:
            c.fail(f"color: 별칭 순환/깊이 초과 '{name}'")
            return None
        vals = ctoks[name]
        v = vals.get(th, vals.get(themes[0]))
        m = ALIAS_RE.match(v or "")
        if m:
            if m.group(1) not in ctoks:
                c.fail(f"color: '{name}' 이 없는 토큰 '{m.group(1)}' 을 가리킴")
                return None
            return resolve(m.group(1), th, depth + 1, stack + (name,))
        return parse_color(v) if v else None

    for th in themes:
        for name in ctoks:
            col = resolve(name, th)
            if col is None:
                c.fail(f"color: '{name}' [{th}] 해석 불가")
            resolved[th][name] = col

    # 다른 계열
    for fam in ("spacing", "radius"):
        f = t.get(fam)
        if not isinstance(f, dict) or not isinstance(f.get("tokens"), list):
            c.fail(f"{fam}: {{tokens:[…]}} 모양이 아님")
            continue
        for tok in f["tokens"]:
            claim(tok.get("name", ""), fam)
            v = tok.get("value")
            if not (isinstance(v, (int, float)) or (isinstance(v, str) and LENGTH_RE.match(v))):
                c.fail(f"{fam}: '{tok.get('name')}' 길이 형식 밖 '{v}'")
            if not str(tok.get("usage", "")).strip():
                c.fail(f"{fam}: '{tok.get('name')}' 에 usage 없음")
    sh = t.get("shadow")
    if sh is not None:
        for tok in sh.get("tokens", []):
            claim(tok.get("name", ""), "shadow")
            v = tok.get("value")
            vals = [v] if isinstance(v, str) else list((v or {}).values())
            for x in vals:
                if not isinstance(x, str) or SHADOW_BAD.search(x) or len(x) > 400:
                    c.fail(f"shadow: '{tok.get('name')}' 값 형식 밖")
            if not str(tok.get("usage", "")).strip():
                c.fail(f"shadow: '{tok.get('name')}' 에 usage 없음")
    others = [k for k in t if k not in CORE | {"spacing", "radius", "shadow"}]
    if len(others) > 12:
        c.fail("추가 계열이 12개를 넘음")
    for fam in others:
        f = t[fam]
        if not isinstance(f, dict) or not isinstance(f.get("tokens"), list):
            c.fail(f"{fam}: {{tokens:[…]}} 모양이 아님")
            continue
        if len(f["tokens"]) > 60:
            c.fail(f"{fam}: 토큰이 60개를 넘음")
        for tok in f["tokens"]:
            claim(tok.get("name", ""), fam)
            v = str(tok.get("value", ""))
            if not OTHER_RE.match(v) or "url(" in v or "var(" in v:
                c.fail(f"{fam}: '{tok.get('name')}' 값 형식 밖 '{v}'")
            if not str(tok.get("usage", "")).strip():
                c.fail(f"{fam}: '{tok.get('name')}' 에 usage 없음")

    # type
    ty = t.get("type")
    if not isinstance(ty, dict):
        c.fail("type: 객체가 아님")
    else:
        for fnt in ty.get("fonts", []):
            fp = fnt.get("file", "")
            p = PROJECT / (fp if "/" in fp else f"fonts/{fp}")
            if not p.is_file():
                c.fail(f"type.fonts: 파일 없음 '{fp}'")
            if not re.match(r"^\d{1,4}( \d{1,4})?$", str(fnt.get("weight", ""))):
                c.fail(f"type.fonts: weight 형식 밖 '{fnt.get('weight')}'")
        fams = ty.get("families", {})
        for k, v in fams.items():
            if FAMILY_BAD.search(v) or len(v) > 200 or v.count('"') % 2:
                c.fail(f"type.families: '{k}' 형식 밖")
        snames = set()
        for g in ty.get("groups", []):
            if g.get("family") not in fams:
                c.fail(f"type.groups: '{g.get('name')}' family 없음")
            for s in g.get("styles", []):
                n = s.get("name", "")
                if not NAME_RE.match(n) or n in snames:
                    c.fail(f"type: 스타일 이름 문제 '{n}'")
                snames.add(n)
                if not LENGTH_RE.match(str(s.get("fontSize", ""))):
                    c.fail(f"type: '{n}' fontSize 형식 밖")
                if not str(s.get("usage", "")).strip():
                    c.fail(f"type: '{n}' 에 usage 없음")
    if len(ctoks) > 600:
        c.fail("color 가 600개를 넘음")
    return themes, ctoks, resolved


def css_value(v):
    m = ALIAS_RE.match(v)
    return f"var(--{m.group(1)})" if m else v.lower() if v.startswith("#") else v


def px(v):
    return f"{v}px" if isinstance(v, (int, float)) else v


def compile_css(t, themes, ctoks):
    first = themes[0]
    lines = ["/* ImStarGG — generated from tokens.json */"]
    shadows = (t.get("shadow") or {}).get("tokens", [])
    for i, th in enumerate(themes):
        sel = f':root, [data-theme="{th}"]' if i == 0 else f'[data-theme="{th}"]'
        lines.append(sel + " {")
        for name, vals in ctoks.items():
            v = vals.get(th, vals.get(first))
            lines.append(f"  --{name}: {css_value(v)};")
        for s in shadows:
            v = s["value"] if isinstance(s["value"], str) else s["value"].get(th, s["value"].get(first))
            lines.append(f"  --{s['name']}: {v};")
        lines.append("}")
    lines.append(":root {")
    for fam in [k for k in t if k not in CORE | {"shadow"}]:
        for tok in t[fam]["tokens"]:
            lines.append(f"  --{tok['name']}: {px(tok['value'])};")
    for k, v in t["type"].get("families", {}).items():
        lines.append(f"  --font-{k}: {v};")
    lines.append("}")
    for g in t["type"].get("groups", []):
        for s in g["styles"]:
            fam = s.get("family", g["family"])
            decl = [f"font-family: var(--font-{fam})", f"font-size: {px(s['fontSize'])}"]
            if "lineHeight" in s:
                decl.append(f"line-height: {px(s['lineHeight'])}")
            if "fontWeight" in s:
                decl.append(f"font-weight: {s['fontWeight']}")
            if "letterSpacing" in s:
                decl.append(f"letter-spacing: {px(s['letterSpacing'])}")
            lines.append(f".{s['name']} {{ {'; '.join(decl)}; }}")
    for f in t["type"].get("fonts", []):
        fp = f["file"] if "/" in f["file"] else f"fonts/{f['file']}"
        lines.append(
            "@font-face { "
            f"font-family: \"{f['family']}\"; src: url(\"../project/{fp}\") format(\"woff2\"); "
            f"font-weight: {f['weight']}; font-style: {f.get('style', 'normal')}; font-display: swap; }}"
        )
    return "\n".join(lines) + "\n"


def run_pairs(c, themes, resolved):
    pairs = json.loads(PAIRS.read_text())
    rows = {th: [] for th in themes}
    for p in pairs:
        for bg in p["bg"]:
            for th in themes:
                fg_c, bg_c = resolved[th].get(p["fg"]), resolved[th].get(bg)
                if fg_c is None or bg_c is None:
                    c.fail(f"pairs: 없는 토큰 {p['fg']} / {bg}")
                    continue
                if bg_c[3] < 1:
                    bg_c = blend(bg_c, resolved[th]["canvas"])
                r = ratio(blend(fg_c, bg_c), bg_c)
                ok = r >= p["min"]
                rows[th].append((p["fg"], bg, r, p["min"], ok, p.get("what", "")))
                if not ok:
                    c.fail(f"대비 [{th}] {p['fg']} / {bg} = {math.floor(r * 100) / 100} < {p['min']}")
    return rows


def write_md(rows, themes):
    names = {"light": "밝은 테마", "dark": "어두운 테마"}
    out = [
        "# 대비",
        "",
        "글자는 4.5:1, 24px 이상이거나 굵은 19px 이상 글자는 3:1, 의미 있는 테두리·포커스 표시·아이콘은 3:1 을 넘는다. "
        "포커스 표시는 2px 실선 `focus-ring` 을 2px 띄워 두르고, `header-bg` 띠 위에서는 `focus-ring-inverse` 를 쓴다.",
        "",
    ]
    for th in themes:
        out += [f"## {names.get(th, th)}", "", "| 전경 | 바탕 | 비율 | 기준 | 쓰는 곳 |", "|---|---|---|---|---|"]
        for fg, bg, r, mn, ok, what in rows[th]:
            out.append(f"| `{fg}` | `{bg}` | {math.floor(r * 100) / 100:.2f} | {mn:g} | {what} |")
        out.append("")
    return "\n".join(out)


def main():
    if len(sys.argv) < 2 or sys.argv[1] != "check":
        print(__doc__)
        return 2
    c = Check()
    if not TOKENS.is_file():
        print(f"FAIL: tokens.json 없음 ({TOKENS})")
        return 1
    try:
        t = json.loads(TOKENS.read_text())
    except json.JSONDecodeError as e:
        print(f"FAIL: tokens.json JSON 오류 {e}")
        return 1
    res = check_tokens(c, t)
    if res is None or c.errors:
        for e in c.errors:
            print("FAIL:", e)
        return 1
    themes, ctoks, resolved = res
    rows = run_pairs(c, themes, resolved)
    OUT_CSS.parent.mkdir(parents=True, exist_ok=True)
    OUT_CSS.write_text(compile_css(t, themes, ctoks))
    CONTRAST_MD.write_text(write_md(rows, themes))
    if c.errors:
        for e in c.errors:
            print("FAIL:", e)
        return 1
    summary = " · ".join(f"{th} {sum(r[4] for r in rows[th])}/{len(rows[th])}" for th in themes)
    print(f"tokens ok: {len(ctoks)} colors · {summary}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
