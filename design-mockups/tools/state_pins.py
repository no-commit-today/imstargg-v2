"""목록 · 표 자리 상태의 감정 핀(디자인 시스템 StateView 의 isg-state__pin, 결정 기록 76장). 상태를 그리는 생성기가 함께 쓴다.

시안의 디자인 시스템 사본(ds/imstargg/components/bundle.css)은 옛 판이라 핀 규칙이 없다.
원본 CSS(design-system/css/StateView.css)에서 그 규칙만 ds/imstargg/components/StatePin.css 로 옮겨 보드가 함께 부른다(sync).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT.parent / "design-system" / "css" / "StateView.css"
COPY = ROOT / "project" / "ds" / "imstargg" / "components" / "StatePin.css"
LAYOUT = '<link rel="stylesheet" href="layout.css">\n'
LINK = '<link rel="stylesheet" href="ds/imstargg/components/StatePin.css">\n'
FANKIT = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))["fankit"]
NAME = {"error": "leon_phew_pin", "empty": "poco_sad_pin", "no-result": "shelly_phew_pin",
        "insufficient": "8bit_sad_pin", "preparing": "sandy_pin", "unsupported": "mortis_facepalm_pin"}


def sync():
    rules = [line for line in SOURCE.read_text(encoding="utf-8").splitlines() if line.startswith(".isg-state__pin")]
    assert len(rules) == 1, rules
    COPY.write_text(rules[0] + "\n", encoding="utf-8")


def pin(kind):
    """상태 종류(data-kind)의 핀. 글이 뜻을 전하므로 꾸밈 그림이다."""
    return '<img class="isg-state__pin" src="%s" alt="">' % FANKIT[NAME[kind]]


def link(html):
    """보드의 layout.css 앞에 StatePin.css 를 넣고 사본을 맞춘다."""
    assert html.count(LAYOUT) == 1
    sync()
    return html.replace(LAYOUT, LINK + LAYOUT)
