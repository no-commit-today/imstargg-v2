# ResultBadge

전투 하나의 결과를 보이는 배지다. 결과형(승리·패배·무승부)과 순위형(#2)이 있다.

## 넣는 것

- 결과형은 `<span class="isg-result isg-result--win|loss|draw">` 에 "승리"·"패배"·"무승부"를 쓴다.
- 순위형은 `<span class="isg-result isg-result--rank">#2</span>` 다. 서비스가 그 순위를 승·패로 친다면 `isg-result--win` 이나 `--loss` 를 함께 단다.

## 규칙

- 승리는 `win-bg` 채움에 `win-ink` 글자다.
- 패배는 `loss-bg` 채움에 `loss-ink` 글자다.
- 무승부는 `draw-line` 점선에 `ink-2` 글자다.
- 순위형은 결과 수식어가 없으면 `line-control` 테두리에 `ink` 글자다.
- 색이 없어도 글자와 명도로 갈린다. 글자를 "W/L" 같은 약자로 줄이지 않는다.
