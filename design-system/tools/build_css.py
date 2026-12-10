"""css/00-base.css + css/<Comp>.css (inventory 순서) → project/components/bundle.css

usage: uv run -q python3 -I design-system/tools/build_css.py
아직 없는 컴포넌트 CSS 는 건너뛰고 개수를 알린다(컴포넌트별 존재 검사는 check.js).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / "css"
OUT = ROOT / "project" / "components" / "bundle.css"


def main():
    inv = json.loads((ROOT / "inventory.json").read_text())
    base = CSS / "00-base.css"
    if not base.is_file():
        print("FAIL: css/00-base.css 없음")
        return 1
    parts = ["/* ImStarGG 컴포넌트 스타일. 값은 tokens.json 의 CSS 변수(--이름)로만 쓴다. */", base.read_text().strip()]
    have, missing = 0, []
    for c in inv["components"]:
        f = CSS / f"{c['name']}.css"
        if f.is_file():
            parts.append(f"/* ── {c['name']} ── */\n" + f.read_text().strip())
            have += 1
        else:
            missing.append(c["name"])
    text = "\n\n".join(parts) + "\n"
    import re
    if re.search(r"clip\s*:\s*rect\(", text):
        print("FAIL: 낡은 clip: rect() 사용 (clip-path: inset(50%) 로)")
        return 1
    if "</style" in text.lower():
        print("FAIL: bundle.css 에 '</style' 문자열이 있음")
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text)
    print(f"bundle.css: base + {have}/{len(inv['components'])} components ({len(text)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
