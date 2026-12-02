# ResultStrip

최근 25전투의 결과를 칸 25개로 보이는 띠다. 위에 요약 한 줄을 둔다.

## 넣는 것

- 요약은 `<p class="isg-strip__sum">최근 25전투 · <strong>15승 10패</strong> · 60%</p>` 다.
- 띠는 `<div class="isg-strip" role="img" aria-label="최근 25전투 15승 10패, 왼쪽이 최근">` 이다. 안에 `<i class="isg-strip__cell--win|loss|draw">` 를 왼쪽부터 최근 순으로 25개 넣는다.

## 규칙

- 승은 `win-bg` 로 채운 진한 칸이다.
- 패는 `loss-bg` 로 채우고 1px `loss-ink` 테두리를 두른 옅은 칸이다.
- 무는 `draw-line` 점선 칸이다.
- 셋이 명도로 갈리므로 색을 못 봐도 읽힌다. 뜻은 요약 줄과 `aria-label` 이 함께 전한다.
- 띠는 부모 폭을 채우고 448px 을 넘지 않는다. 360 폭에서도 한 줄이다.
- 25전투보다 적으면 있는 만큼만 넣는다. 빈 칸을 채우지 않는다.
