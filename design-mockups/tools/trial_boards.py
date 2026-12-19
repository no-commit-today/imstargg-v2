"""구현을 찍은 보드 WideFrom744('744 부터 데스크탑 모양', 2026-12-19 승인)를 만든다. 결정 기록 75장.

실행: python3 -I design-mockups/tools/trial_boards.py
그림은 구현을 견본 데이터로 띄워 찍은 실제 화면이다(asset_map.json 의 trial). 다른 보드는 1440 · 390 폭이라 744~1023 은 여기에만 있다.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
ASSET = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))["trial"]

HEAD = '''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
<link rel="stylesheet" href="ds/imstargg/tokens.css">
<link rel="stylesheet" href="ds/imstargg/components/bundle.css">
<link rel="stylesheet" href="layout.css">
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
.t-page { display: grid; gap: var(--space-48); padding: var(--space-48); background: var(--canvas); color: var(--ink); font-family: var(--font-sans); }
.t-block { display: grid; gap: var(--space-16); }
.t-row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--space-24); }
.t-shot { display: grid; gap: var(--space-8); margin: 0; }
.t-shot > img { display: block; height: auto; border-radius: var(--radius-12); outline: 1px solid var(--line); }
</style>
</helmet>
<div class="t-page">
'''
TAIL = '''</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
  renderVals() {
    return {};
  }
}
</script>
</body>
</html>
'''


def shot(key, width, label):
    return '<figure class="t-shot"><figcaption class="small" style="color: var(--ink-2)">%s</figcaption><img src="%s" width="%d" alt="%s"></figure>' % (label, ASSET[key], width, label)


def block(title, *shots):
    return '<section class="t-block"><h2 class="title-1 l-reset">%s</h2><div class="t-row">%s</div></section>\n' % (title, "".join(shots))


NAMES = [("brawlers", "브롤러"), ("brawler", "브롤러 상세"), ("events", "이벤트"), ("player", "플레이어")]
WIDE = (block("창 폭 1000 · 지금(1024 부터 데스크탑)", *[shot("now-1000-" + k, 720, n) for k, n in NAMES])
        + block("창 폭 1000 · 바꾼 뒤(744 부터 데스크탑)", *[shot("new-1000-" + k, 720, n) for k, n in NAMES])
        + block("iPad 세로 744 · 바꾼 뒤", *[shot("new-744-" + k, 472, n) for k, n in NAMES + [("playerBrawlers", "플레이어 브롤러"), ("club", "클럽")]])
        + block("이벤트를 고른 때의 상대 카드 · 제목과 '모든 이벤트'", shot("matchups-1440", 1044, "데스크탑"), shot("matchups-390", 390, "모바일")))

if __name__ == "__main__":
    (PROJECT / "WideFrom744.dc.html").write_text(HEAD % "744 부터 데스크탑 모양 — 실제 화면" + WIDE + TAIL % (3072, 2940), encoding="utf-8")
    print("WideFrom744")
