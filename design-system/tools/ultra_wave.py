# /// script
# dependencies = ["pillow==12.0.0"]
# ///
"""울트라 전설 물결의 반복 그림을 만들어 css/BrawlerAvatar.css 의 --ultra-wave · --ultra-still 과 모바일 앱의 assets/ultra_wave.webp 에 써 넣는다.

usage: uv run -q design-system/tools/ultra_wave.py [--check]

칸 하나가 1픽셀인 20×9 그림이다. 물결은 오른쪽으로 20칸마다 되풀이되어 옆으로 이어 붙는다.
- 게임 카드: 그림 높이에 9칸, 정사각 칸, 오른쪽 아래 모서리에 맞춤 (2026-12-19 사람이 보낸 게임 그림 둘에서 잼: 칸 36px · 높이 320px)
- 칸 하나의 주기 2초, 오른쪽 칸은 0.1초 늦고 아래 칸은 0.1초 빠르다 (2026-12-02 게임 영상 둘에서 잼)
- 0.05초마다 한 장, 40장, 끝없이 되풀이
- 앱의 그림은 같은 물결을 칸마다 16픽셀로 키운 것이다. React Native 는 그림을 늘리면 번진다(웹은 image-rendering: pixelated)
  앱의 검사(pnpm art:sync --check)는 파이썬 없이 돈다. 옆의 ultra_wave.sha256 에 적은 두 해시(--ultra-wave 값, 앱의 그림)로 둘이 바뀐 것을 안다
칸마다 요소를 두고 색을 움직이는 대신 그림을 쓰는 까닭: 9×15 칸을 계속 움직이면 목록에 둘만 있어도 메인 스레드를 1초에 231ms 쓴다(그림은 0.7ms, 2026-12-19 잼).
"""
import base64
import hashlib
import io
import json
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / "css" / "BrawlerAvatar.css"
APP = ROOT.parent / "imstargg-frontend" / "mobile" / "assets"
APP_CELL = 16  # 앱의 그림에서 칸 하나의 픽셀
COLS, ROWS, FRAMES, PERIOD = 20, 9, 40, 2.0
LAG = 0.1  # 옆 칸과의 시간 차(초)
START = 0.7  # 첫 장에서 왼쪽 위 칸의 시각(초): 대각선 무지개가 화면에 걸친 순간이라 멈춘 그림으로도 쓴다
# (주기의 %, rarity-ultra-NN)
STOPS = [(0, 0), (5, 1), (10, 2), (12.5, 3), (15, 4), (17.5, 5), (20, 6), (22.5, 7), (25, 8), (27.5, 9), (31, 10), (35, 11),
         (39, 10), (42.5, 9), (45, 8), (47.5, 7), (50, 6), (52.5, 5), (55, 4), (57.5, 3), (60, 2), (63, 1), (67.5, 0), (100, 0)]


def colors():
    text = (ROOT / "project" / "tokens.json").read_text()
    found = dict(re.findall(r'"name":\s*"rarity-ultra-(\d\d)",\s*"value":\s*"#([0-9a-fA-F]{6})"', text))
    if len(found) < 12:
        found = dict(re.findall(r'"rarity-ultra-(\d\d)"[^}]*?"value":\s*"#([0-9a-fA-F]{6})"', text))
    assert len(found) == 12, f"rarity-ultra-* 토큰 {len(found)}개"
    return {int(k): tuple(int(v[i:i + 2], 16) for i in (0, 2, 4)) for k, v in found.items()}


def frame(palette, t):
    def at(phase):
        p = (phase % 1) * 100
        for (a, ca), (b, cb) in zip(STOPS, STOPS[1:]):
            if a <= p <= b:
                k = (p - a) / (b - a)
                return tuple(round(x + (y - x) * k) for x, y in zip(palette[ca], palette[cb]))
        raise ValueError(p)

    im = Image.new("RGB", (COLS, ROWS))
    im.putdata([at((t + START + (r - c) * LAG) / PERIOD) for r in range(ROWS) for c in range(COLS)])
    return im


def webp(images, **kw):
    buf = io.BytesIO()
    images[0].save(buf, format="WEBP", lossless=True, quality=100, method=6, **kw)
    return buf.getvalue()


def animated(frames):
    return webp(frames, save_all=True, append_images=frames[1:], duration=round(1000 * PERIOD / FRAMES), loop=0, minimize_size=True)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def uri(data):
    return f'url("data:image/webp;base64,{base64.b64encode(data).decode()}")'


def main():
    palette = colors()
    frames = [frame(palette, PERIOD * i / FRAMES) for i in range(FRAMES)]
    wave = uri(animated(frames))
    still = uri(webp(frames[:1]))
    css = CSS.read_text()
    for name, value in (("--ultra-wave", wave), ("--ultra-still", still)):
        css, n = re.subn(rf"^  {name}: .*;$", lambda _: f"  {name}: {value};", css, flags=re.M)
        assert n == 1, f"{name} 줄이 {n}개"
    enlarged = animated([im.resize((COLS * APP_CELL, ROWS * APP_CELL), Image.Resampling.NEAREST) for im in frames])
    outputs = {
        CSS: css.encode(),
        APP / "ultra_wave.webp": enlarged,
        APP / "ultra_wave.sha256": f"{sha256(wave.encode())}\n{sha256(enlarged)}\n".encode(),
    }
    if "--check" in sys.argv:
        stale = [str(path.relative_to(ROOT.parent)) for path, data in outputs.items() if not path.exists() or path.read_bytes() != data]
        if stale:
            sys.exit(f"FAIL: 물결 그림이 토큰과 다르다: {', '.join(stale)} (tools/ultra_wave.py 를 돌린다)")
        print("OK 물결 그림")
        return
    for path, data in outputs.items():
        path.write_bytes(data)
    print(f"물결 {len(wave)}자 · 멈춘 그림 {len(still)}자 · 앱의 그림 {len(enlarged)}바이트")


if __name__ == "__main__":
    main()
