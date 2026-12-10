"""견본 그림(서비스 CDN 의 브롤러 초상·핀)을 project/assets/Samples/ 로 내려받는다.

usage: uv run -q python3 -I design-system/tools/fetch_samples.py
목록은 tools/samples.json(브롤러: 번호·이름·희귀도·역할은 서비스 목록 화면의 값)과
tools/sample_images.json(모드 아이콘·맵·아이템: file 이 CDN 경로)이다. 그림 파일은 리포에 넣지 않는다.
핀은 webp 가 없으면 png 를 받는다. 받은 파일 이름은 samples.json 의 pin 에 적는다.
"""
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIST = ROOT / "tools" / "samples.json"
OTHERS = ROOT / "tools" / "sample_images.json"
OUT = ROOT / "project" / "assets" / "Samples" / "brawler"
CDN = "https://cdn.imstargg.com/brawler"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "design-system-samples"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read() if r.status == 200 else None
    except Exception:
        return None


def main():
    rows = json.loads(LIST.read_text())
    n = 0
    for r in rows:
        p = OUT / "portrait" / r["portrait"]
        if not p.is_file():
            b = get(f"{CDN}/portrait/{r['portrait']}")
            if not b:
                print(f"FAIL: 초상 없음 {r['name']} {r['portrait']}")
                return 1
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(b)
            n += 1
        pin = r.get("pin")
        if not pin or not (OUT / "pin" / pin).is_file():
            for ext in ("webp", "png"):
                b = get(f"{CDN}/pin/{r['id']}.{ext}")
                if b:
                    pin = f"{r['id']}.{ext}"
                    q = OUT / "pin" / pin
                    q.parent.mkdir(parents=True, exist_ok=True)
                    q.write_bytes(b)
                    r["pin"] = pin
                    n += 1
                    break
            else:
                print(f"FAIL: 핀 없음 {r['name']} {r['id']}")
                return 1
    LIST.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n")
    # 모드 아이콘·맵·아이템: tools/sample_images.json 의 file 이 CDN 경로 그대로다
    others = json.loads(OTHERS.read_text())
    for key, e in others.items():
        q = ROOT / "project" / "assets" / "Samples" / e["file"]
        if q.is_file():
            continue
        b = get(f"https://cdn.imstargg.com/{e['file']}")
        if not b:
            print(f"FAIL: 그림 없음 {key} {e['file']}")
            return 1
        q.parent.mkdir(parents=True, exist_ok=True)
        q.write_bytes(b)
        n += 1
    print(f"samples: {len(rows)} brawlers + {len(others)} others, {n} files fetched")
    return 0


if __name__ == "__main__":
    sys.exit(main())
