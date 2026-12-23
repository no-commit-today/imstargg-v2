"""지표 설명(결정 기록 84 · 85장, 디자인 시스템 MetricDescription): 이름만으로 헷갈리는 지표의 이름 뒤에 물음표를 두고, 얹거나 누르면 한두 문장이 뜬다.

- 글은 여기 한 곳에서 정한다. 같은 이름은 어느 화면에서나 같은 글이고, 디자인 시스템 README 의 표와 같다.
- 744 미만의 목록 표 머리(픽률)의 물음표는 디자인 시스템이 숨긴다. 숨은 열의 지표는 펼친 행의 항목 이름에 있다.
- 티어와 티어 점수를 매기는 방식은 쓰지 않는다(디자인 시스템 TierBadge). 상자의 자리는 보드가 정한다(layout.css 의 l-desc): 실제 화면에서는 코드가 자리를 고른다.
"""
from itertools import count

DIFF = "모든 이벤트에서의 승률과 견준 차이예요. +면 이 이벤트에서 평소보다 더 잘 이겨요."
PICK = "전투 100판에 이 브롤러가 나온 횟수예요."
BAN = "경쟁전에서 이 브롤러가 밴된 비율이에요."
STAR = "스타플레이어로 뽑힌 비율이에요."
AVG_RANK = "전투를 마친 순위의 평균이에요. 작을수록 좋아요."
ENEMY = "이 브롤러를 상대한 콜트의 승률이에요."
PAIR = "이 브롤러와 한 팀일 때의 승률이에요."
TRIO = "세 브롤러가 한 팀일 때의 승률이에요."
OWN = "이 브롤러를 가진 플레이어 가운데 이 아이템도 가진 비율이에요. 전투에서 쓴 비율은 아니에요."
TOP_TROPHY = "ImStarGG에 기록된 플레이어 가운데 트로피가 위에서 몇&nbsp;%&nbsp;안인지예요. 작을수록 높은 순위예요."
TOP_RANKED = "ImStarGG에 기록된 플레이어 가운데 경쟁전 점수가 위에서 몇&nbsp;%&nbsp;안인지예요. 작을수록 높은 순위예요."
TOP_BRAWLER = "이 브롤러를 가진 플레이어 가운데 트로피가 위에서 몇&nbsp;%&nbsp;안인지예요. 작을수록 높은 순위예요."

_ids = count(1)
HELP = ('<svg class="isg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><path d="M12 17h.01"></path></svg>')


def split(label, text, side="", tag="dd"):
    """(물음표, 설명 상자). 글자가 잘리는 칸에서는 상자를 잘리지 않는 바깥 칸(l-help)에 둔다.
    side: 상자가 붙는 쪽. 비우면 칸의 가운데, start 는 칸의 왼쪽 끝, end 는 오른쪽 끝(화면 끝의 칸에서 밖으로 나가지 않게)."""
    tid = "tip-%d" % next(_ids)
    return ('<button class="isg-metric-btn" type="button" aria-label="%s 설명" aria-describedby="%s">%s</button>' % (label, tid, HELP),
            '<%s class="isg-metric-desc isg-float l-desc%s" id="%s" role="tooltip">%s</%s>' % (tag, " l-desc--" + side if side else "", tid, text, tag))


def sort(button, label, text):
    """정렬 머리: 정렬 버튼 뒤에 물음표. 머리 칸(th)이 자리의 기준이다."""
    assert button.count(">" + label) == 1, label
    return button + "".join(split(label, text, tag="span"))


def word(label, text, side=""):
    """이름 뒤에 물음표. 감싼 요소가 th 나 l-help 다."""
    return label + "".join(split(label, text, side, "span"))
