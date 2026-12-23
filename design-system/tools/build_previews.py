"""previews/<Comp>.html → project/components/<Comp>/preview.html

usage: uv run -q python3 -I design-system/tools/build_previews.py
원본의 <svg data-icon="NAME"></svg> 자리표시를 icons/NAME.svg 로 바꿔 넣는다.
자리표시에 class 가 있으면 isg-icon 뒤에 붙이고, aria-label 이 있으면 role="img" 로 바꾼다.
견본 그림 자리표시 src="@portrait/이름"·src="@pin/이름"(tools/samples.json), src="@sample/<키>"(tools/sample_images.json: mode/gem-grab, map/<번호>, item/gadget-1 …),
src="@role/<이름>"(Game 묶음의 역할 아이콘: tank, damage …), src="@game/<파일 이름>"(Game 묶음의 그 밖의 그림), src="@logo/<파일 이름>"(Logos 묶음)은 tools/assets.json 의 번호로 /_blob/<번호> 로 바꾼다.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "previews"
ICONS = ROOT / "icons"
OUT = ROOT / "project" / "components"
PH = re.compile(r'<svg data-icon="([a-z0-9-]+)"([^>]*)></svg>')
SAMPLE = re.compile(r'@(portrait|pin)/([^"\']+)')
OTHER = re.compile(r'@(sample|role|game|logo)/([^"\']+)')
OTHERS = json.loads((ROOT / "tools" / "sample_images.json").read_text())
ALL_ASSETS = json.loads((ROOT / "tools" / "assets.json").read_text())


def other(m):
    kind, key = m.group(1), m.group(2)
    if kind == "role":
        a = ALL_ASSETS["Game"].get(f"icon_class_{key}.svg")
    elif kind in ("game", "logo"):
        a = next((v for k, v in ALL_ASSETS["Game" if kind == "game" else "Logos"].items() if k.rsplit(".", 1)[0] == key), None)
    else:
        e = OTHERS.get(key)
        a = e and ALL_ASSETS["Samples"].get(e["file"])
    if not a:
        raise SystemExit(f"FAIL: 그림 없음 @{kind}/{key} (tools/sample_images.json, assets.json)")
    return "/_blob/" + a["blob"]

SAMPLES = {b["name"]: b for b in json.loads((ROOT / "tools" / "samples.json").read_text())}
ASSETS = json.loads((ROOT / "tools" / "assets.json").read_text())["Samples"]


def sample(m):
    kind, name = m.group(1), m.group(2)
    b = SAMPLES.get(name)
    a = b and ASSETS.get(f"brawler/{kind}/{b[kind]}")
    if not a:
        raise SystemExit(f"FAIL: 견본 그림 없음 {kind}/{name} (tools/samples.json, fetch_samples.py)")
    return "/_blob/" + a["blob"]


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
        text = OTHER.sub(other, SAMPLE.sub(sample, PH.sub(expand, src.read_text())))
        dst = OUT / src.stem / "preview.html"
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_text(text)
        n += 1
    print(f"previews: {n}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
