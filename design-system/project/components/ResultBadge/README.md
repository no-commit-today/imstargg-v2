# ResultBadge

전투 하나의 결과를 보이는 배지다. 결과형(승리·패배·무승부)과 순위형(#2)이 있다.

## 넣는 것

- 결과형은 `<span class="isg-result isg-result--win|loss|draw">` 에 "승리"·"패배"·"무승부"를 쓴다.
- 순위형은 `<span class="isg-result isg-result--rank">#2</span>` 다. 서비스가 그 순위를 승·패로 치더라도 `isg-result--win`·`--loss` 를 달지 않는다(사람 댓글 "순위는 다른 색으로 하는 것 어떨까? 승리/패배랑 헷갈릴 것 같아서.", 2026-12-06). 승·패로 세는 일은 결과 띠(`ResultStrip`) 칸이 맡는다.

## 규칙

- 승리는 `win-bg` 채움에 `win-ink` 글자다.
- 패배는 `loss-bg` 채움에 `loss-ink` 글자다.
- 무승부는 `draw-line` 점선에 `ink-2` 글자다.
- 순위형은 늘 `line-control` 테두리에 `ink` 글자다. 승리·패배의 채움 색과 갈린다.
- 색이 없어도 글자와 명도로 갈린다. 글자를 "W/L" 같은 약자로 줄이지 않는다.
