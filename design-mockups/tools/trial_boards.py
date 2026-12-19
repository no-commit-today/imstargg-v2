"""실제 화면을 찍은 보드 둘을 만든다. 실행: python3 -I design-mockups/tools/trial_boards.py

- WideFrom744: '744 부터 데스크탑 모양'(2026-12-19 승인, 결정 기록 75장). 다른 보드는 1440 · 390 폭이라 744~1023 은 여기에만 있다.
- MoreGameArt: Claude 가 낸 꾸미기 제안 셋(2026-12-19, 사람이 고르기 전). 지금 화면과 나란히 둔다.
그림은 코드를 견본 데이터로 띄워 찍은 실제 화면이다(asset_map.json 의 trial · art).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT = ROOT / "project"
MAP = json.loads((ROOT / "tools" / "asset_map.json").read_text(encoding="utf-8"))
ASSET = {**MAP["trial"], **MAP["art"]}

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



# 제안 1 의 여섯 상태를 나란히 두는 줄(이 보드에만 쓴다).
ART_HEAD = HEAD.replace("</style>", """.t-states { display: grid; grid-template-columns: repeat(6, 1fr); gap: var(--space-16); }
.t-state { display: grid; justify-items: center; align-content: start; gap: var(--space-12); padding: var(--space-24) var(--space-12); border-radius: var(--radius-12); background: var(--surface); text-align: center; }
.t-state > img { width: 64px; height: 64px; object-fit: contain; }
</style>""")


def pair(name, width, label):
    return shot("now-" + name, width, "지금 · " + label) + shot("art-" + name, width, "제안 · " + label)


STATES = [("poco_sad", "기록 없음", "최근 전투 기록이 없어요"), ("shelly_phew", "찾은 결과 없음", "이 유형의 전투가 없어요"),
          ("8bit_sad", "데이터 부족", "데이터가 부족해요"), ("sandy", "준비 중", "통계를 준비하고 있어요"),
          ("mortis_facepalm", "통계 미지원 모드", "이 모드는 통계를 제공하지 않아요"), ("leon_phew", "불러오기 실패", "통계를 불러오지 못했어요")]
STATE_ROW = '<div class="t-states">' + "".join(
    '<div class="t-state"><img src="%s" alt=""><span class="body">%s</span><span class="small" style="color: var(--ink-2)">%s</span></div>' % (ASSET["pin-" + k], msg, name)
    for k, name, msg in STATES) + "</div>"
ART = ('<section class="t-block"><h2 class="title-1 l-reset">제안 1 · 빈 화면의 선 아이콘을 브롤러 표정 핀으로</h2>' + STATE_ROW + "</section>\n"
       + block("제안 1 의 실제 화면 · 데스크탑", pair("noresult-d", 720, "이름으로 찾은 결과 없음"), pair("unsupported-d", 720, "통계 미지원 모드"))
       + block("제안 1 의 실제 화면 · 모바일", pair("noresult-m", 350, "찾은 결과 없음"), pair("empty-m", 350, "기록 없음"), pair("unsupported-m", 350, "미지원 모드"))
       + block("제안 2 · 브롤러 셀렉트에 핀, 이벤트 셀렉트에 모드 그림 · 데스크탑", pair("brawler-select-d", 720, "브롤러 랭킹"), pair("event-select-d", 720, "브롤러 상세"))
       + block("제안 2 · 모바일", pair("brawler-select-m", 350, "브롤러 랭킹"), pair("event-select-m", 350, "브롤러 상세"))
       + block("제안 3 · 조합 카드 제목 앞에 이 화면의 브롤러 핀", pair("trio-d", 720, "데스크탑"), pair("trio-m", 350, "모바일")))

if __name__ == "__main__":
    (PROJECT / "WideFrom744.dc.html").write_text(HEAD % "744 부터 데스크탑 모양 — 실제 화면" + WIDE + TAIL % (3072, 2940), encoding="utf-8")
    print("WideFrom744")
    (PROJECT / "MoreGameArt.dc.html").write_text(ART_HEAD % "게임 그림 더하기 — Claude 제안" + ART + TAIL % (3072, 4010), encoding="utf-8")
    print("MoreGameArt")
