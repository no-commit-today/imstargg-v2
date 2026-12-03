# KeyMetric

화면에서 가장 먼저 읽혀야 하는 숫자를 담는 P1 띠다. 예: 콜트 승률 55.8%.

## 넣는 것

- `<div class="isg-kpi">` 안에 순서대로 넣는다:
  - `.isg-kpi__label`: 지표 이름. 짧은 명사구다.
  - `.isg-kpi__value`: 큰 숫자.
  - `.isg-kpi__sub`: 작은 줄. 전투 수나 승패 수다.
- 둘을 나란히 둘 때는 `<div class="isg-kpi-group">` 으로 묶는다. 좁으면 아래로 내려간다. 한 칸은 320px 을 넘지 않고, 남는 폭은 오른쪽에 둔다.

## 모양

- 1024 미만은 숫자 `metric-md`(24px), 안쪽 `space-16`, 모서리 `radius-16` 이다. 1024 이상은 `metric-lg`(32px), `space-20`, `radius-12` 다.
- 루트에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.

## 규칙

- 화면당 1–2곳에만 쓴다. 나머지 숫자는 `Card` 와 `DataTable` 에 둔다.
- 바탕은 `p1-bg` 다. 숫자는 `p1-ink` 로, 밝은 테마는 잉크색, 어두운 테마는 노랑이다.
- 숫자 옆에 설명 문장이나 막대를 붙이지 않는다.
