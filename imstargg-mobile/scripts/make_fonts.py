"""앱에 넣을 글꼴을 만든다. 본문 글꼴은 웹의 woff2 에서 만들어 글자 범위가 웹과 같고, 게임 글꼴은 원본을 그대로 옮긴다.

실행 (imstargg-mobile 에서):
    uv run --with fonttools==4.60.1 --with brotli==1.1.0 python scripts/make_fonts.py

React Native 는 woff2 를 읽지 못하고, iOS 는 같은 이름의 파일들에서 굵기로 고른다. 그래서 굵기마다 파일을 하나씩 만든다.
이름을 바꾸는 까닭: Pretendard 의 라이선스(OFL)는 고친 글꼴에 'Pretendard' 라는 이름을 쓰지 못하게 한다. 저작권 · 라이선스 글은 그대로 남긴다.
게임 글꼴을 줄이지 않는 까닭: 팬 키트의 사용 가이드(https://supr.cl/3QVGXqp)가 글꼴을 고치지 못하게 한다.
"""
import hashlib
import json
import shutil
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT.parent / "imstargg-frontend"
SANS_SOURCE = FRONTEND / "app" / "fonts" / "PretendardVariable-subset.woff2"
GAME_SOURCE = FRONTEND / "src" / "web" / "og" / "fonts" / "KoBrawl_Gothic40.otf"
OUT = ROOT / "src" / "ds" / "fonts"

SANS = "ImstarggSans"
WEIGHTS = {400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold"}
# 화면이 쓰는 것만 남긴다: 기본으로 켜지는 것(글자 사이 · 문맥 모양)과 숫자 폭 맞춤.
FEATURES = ["calt", "clig", "kern", "locl", "tnum"]
KEPT_NAMES = [0, 5, 8, 9, 11, 12, 13, 14]  # 저작권 · 판 · 만든 사람 · 라이선스


def save_sans(weight: int) -> None:
    font = TTFont(SANS_SOURCE, recalcTimestamp=False)
    instancer.instantiateVariableFont(font, {"wght": weight}, inplace=True)
    options = Options()
    options.layout_features = FEATURES
    options.name_IDs = KEPT_NAMES
    options.notdef_outline = True
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=list(font.getBestCmap()))
    subsetter.subset(font)
    del font["STAT"]
    style = WEIGHTS[weight]
    names = {1: f"{SANS} {style}", 2: "Regular", 3: f"{SANS}-{weight}", 4: f"{SANS} {style}", 6: f"{SANS}-{style}", 16: SANS, 17: style}
    for name_id, value in names.items():
        font["name"].setName(value, name_id, 3, 1, 0x409)
    font["OS/2"].usWeightClass = weight
    font.flavor = None
    font.save(OUT / f"{SANS}-{weight}.ttf")


def save_game() -> None:
    # 안드로이드는 파일 이름으로, iOS 는 글꼴 안의 PostScript 이름으로 부른다. 파일을 그 이름으로 옮기면 코드가 한 이름을 쓴다
    shutil.copyfile(GAME_SOURCE, OUT / "KoBrawlGothic40.otf")
    font = TTFont(GAME_SOURCE)
    # SVG 글자는 스스로 말줄임하지 못해 앱이 폭을 셈한다
    widths = {code: font["hmtx"][glyph][0] for code, glyph in font.getBestCmap().items()}
    hangul = {width for code, width in widths.items() if 0xAC00 <= code <= 0xD7A3}
    assert len(hangul) == 1, "한글의 폭이 하나가 아니다"
    assert font["head"].unitsPerEm == 1000, "폭의 단위가 1/1000 이 아니다"
    base = hangul.pop()
    write_json("gameAdvance.json", {"base": base, "other": {chr(code): width for code, width in sorted(widths.items()) if width != base}})


def sha256_of(*paths: Path) -> dict:
    return {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in paths}


def write_json(name: str, value: dict) -> None:
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    for weight in WEIGHTS:
        save_sans(weight)
    save_game()
    built = sorted(OUT.glob("*.[to]tf"))
    # check-fonts.mjs 가 견준다
    write_json("sources.json", {"sources": sha256_of(SANS_SOURCE), "built": sha256_of(*built, OUT / "gameAdvance.json")})
    for path in built:
        print(f"{path.name}: {path.stat().st_size / 1024:.0f} KB")
