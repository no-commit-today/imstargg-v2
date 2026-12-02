"""previews/<Comp>.html → project/components/<Comp>/preview.html

usage: uv run -q python3 -I design-system/tools/build_previews.py
원본의 <svg data-icon="NAME"></svg> 자리표시를 icons/NAME.svg 로 바꿔 넣는다.
자리표시에 class 가 있으면 isg-icon 뒤에 붙이고, aria-label 이 있으면 role="img" 로 바꾼다.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "previews"
ICONS = ROOT / "icons"
OUT = ROOT / "project" / "components"
PH = re.compile(r'<svg data-icon="([a-z0-9-]+)"([^>]*)></svg>')


def expand(m):
    name, extra = m.group(1), m.group(2)
    f = ICONS / f"{name}.svg"
    if not f.is_file():
        raise SystemExit(f"FAIL: 아이콘 없음 {name} (node design-system/tools/lucide.mjs {name})")
    svg = f.read_text().strip()
    cls = re.search(r'class="([^"]*)"', extra)
    if cls:
        svg = svg.replace('class="isg-icon"', f'class="isg-icon {cls.group(1)}"', 1)
    label = re.search(r'aria-label="([^"]*)"', extra)
    if label:
        svg = svg.replace('aria-hidden="true"', f'role="img" aria-label="{label.group(1)}"', 1)
    return svg


def main():
    n = 0
    for src in sorted(SRC.glob("*.html")):
        text = PH.sub(expand, src.read_text())
        dst = OUT / src.stem / "preview.html"
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_text(text)
        n += 1
    print(f"previews: {n}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
