"""지표 설명을 한곳에 모은 보드(결정 기록 84장). 실행: python3 -I design-mockups/tools/tips_board.py

글은 tips.py 에서 그대로 가져온다. 화면의 보드에서는 마우스를 얹어야 뜨므로, 글과 넣지 않은 것을 여기서 함께 본다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I 는 스크립트 폴더를 경로에 넣지 않는다
import tips  # noqa: E402
import trial_boards as trial  # noqa: E402

SHOWN = [
    ("전체 대비", tips.DIFF, "이벤트 상세의 표 · 브롤러 상세의 잘 맞는 이벤트"),
    ("픽률", tips.PICK, "브롤러 목록 · 이벤트 상세 · 브롤러 상세의 머리"),
    ("밴률", tips.BAN, "브롤러 목록 · 이벤트 상세 · 브롤러 상세의 머리(경쟁전 구간)"),
    ("스타플레이어", tips.STAR, "브롤러 목록"),
    ("평균 순위", tips.AVG_RANK, "이벤트 상세(쇼다운)"),
    ("승률", tips.ENEMY, "브롤러 상세의 어려운 · 쉬운 상대. 다른 화면의 승률에는 넣지 않는다"),
    ("조합 승률", tips.PAIR, "브롤러 상세의 함께하면 좋은 브롤러"),
    ("조합 승률", tips.TRIO, "브롤러 상세의 함께하면 좋은 3인 조합"),
    ("보유율", tips.OWN, "브롤러 상세의 빌드"),
    ("상위 64.20%", tips.TOP_TROPHY, "플레이어 머리의 트로피"),
    ("상위 0.35%", tips.TOP_RANKED, "플레이어 머리의 경쟁전"),
    ("트로피 상위", tips.TOP_BRAWLER, "플레이어의 보유 브롤러"),
]
LEFT_OUT = [
    ("티어 · 티어 점수", "매기는 방식을 밝히지 않기로 했다. 방식을 빼면 남는 설명이 없다"),
    ("승률 · 전투 · 트로피 · 파워", "이름 그대로다"),
    ("명성 · 프레스티지 · 경쟁전 시즌", "게임 안에서 쓰는 말이다"),
    ("평소보다 승률이 높은 브롤러 · 지난 패치보다 오른 브롤러", "제목이 이미 풀어 쓴 말이다"),
]

HEAD = trial.HEAD.replace("</style>", """.k-list { display: grid; margin: 0; padding: 0; border-radius: var(--radius-12); background: var(--surface); list-style: none; }
.k-list > li { display: grid; grid-template-columns: 132px 288px minmax(0, 1fr); align-items: center; gap: var(--space-24); padding: var(--space-12) var(--space-20); }
.k-list--out > li { grid-template-columns: 444px minmax(0, 1fr); }
</style>""")


def row(name, text, where):
    return ('<li><span class="label" style="color: var(--ink-3)">%s<button class="isg-metric-btn" type="button" aria-label="%s 설명">%s</button></span>'
            '<span class="isg-metric-desc isg-float">%s</span><span class="data" style="color: var(--ink-2)">%s</span></li>' % (name, name, tips.HELP, text, where))


BODY = ('<section class="t-block"><h2 class="title-1 l-reset">얹거나 누르면 뜨는 글</h2><ul class="k-list">%s</ul></section>\n'
        '<section class="t-block"><h2 class="title-1 l-reset">넣지 않은 것</h2><ul class="k-list k-list--out">%s</ul></section>\n'
        % ("".join(row(*r) for r in SHOWN),
           "".join('<li><span class="data-strong">%s</span><span class="data" style="color: var(--ink-2)">%s</span></li>' % r for r in LEFT_OUT)))

if __name__ == "__main__":
    (trial.PROJECT / "MetricTips.dc.html").write_text(HEAD % "지표 설명 — 뜨는 글 모음" + BODY + trial.TAIL % (1040, 1340), encoding="utf-8")
    print("MetricTips")
