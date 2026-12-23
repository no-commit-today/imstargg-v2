"""목록 · 표 자리 상태의 감정 핀(디자인 시스템 StateView 의 isg-state__pin, 결정 기록 76장). 상태를 그리는 생성기가 함께 쓴다."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FANKIT = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))["fankit"]
NAME = {"error": "leon_phew_pin", "empty": "poco_sad_pin", "no-result": "shelly_phew_pin",
        "insufficient": "8bit_sad_pin", "preparing": "sandy_pin", "unsupported": "mortis_facepalm_pin"}


def pin(kind):
    """상태 종류(data-type)의 핀. 글이 뜻을 전하므로 꾸밈 그림이다."""
    return '<img class="isg-state__pin" src="%s" alt="">' % FANKIT[NAME[kind]]
