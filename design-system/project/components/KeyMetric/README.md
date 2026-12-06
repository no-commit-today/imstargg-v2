# KeyMetric

화면에서 가장 먼저 읽혀야 하는 숫자를 담는다. 노란 P1 띠의 칸(`isg-kpi`)과, 색이 이미 있는 화면에 쓰는 면 띠(`isg-keys`) 두 가지다. 예: 콜트 승률 55.8%.

## 넣는 것

- `<div class="isg-kpi">` 안에 순서대로 넣는다:
  - `.isg-kpi__label`: 지표 이름. 짧은 명사구다.
  - `.isg-kpi__value`: 큰 숫자.
  - `.isg-kpi__sub`: 작은 줄. 전투 수나 승패 수다.
- 둘을 나란히 둘 때는 `<div class="isg-kpi-group">` 으로 묶는다. 1024 미만은 폭을 나눠 채워 360 폭에서도 둘이 나란히 선다(한 칸이 150px 아래로 좁아지면 아래로 내려간다). 1024 이상은 한 칸이 320px 을 넘지 않고 남는 폭은 오른쪽에 둔다.

## 모양

- 1024 미만은 숫자 `metric-md`(18/24), 이름 `label`(12/16), 안쪽 `space-12`, 모서리 `radius-16` 이다. 1024 이상은 `metric-lg`(32/36), 이름 `body-strong`, `space-20`, `radius-12` 다. 숫자는 굵기 800 에 자간 -0.02em 이다.
- 루트에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.

## 규칙

- 화면당 1–2곳에만 쓴다. 나머지 숫자는 `Card` 와 `DataTable` 에 둔다.
- 숫자는 처음부터 확정값으로 보인다. 올라가는 움직임을 넣지 않는다.
- 바탕은 `p1-bg` 다. 숫자는 `p1-ink` 로, 밝은 테마는 잉크색, 어두운 테마는 노랑이다.
- 숫자 옆에 설명 문장이나 막대를 붙이지 않는다.

## 면 띠 (`isg-keys`)

- `<dl class="isg-keys">` 안에 칸 `<div class="isg-keys__cell">` 을 2–4개 넣는다. 칸에는 `<dt class="isg-keys__label">`(이름)과 `<dd class="isg-keys__value">`(값)를 넣는다. 보조 줄 `<dd class="isg-keys__sub">` 는 1024 이상에서만 보인다.
- 바탕은 `surface`, 숫자는 `ink` 다. 노랑을 쓰지 않는다.
- `BrawlerHero` 처럼 화면에 색 면이 이미 있을 때 P1 띠 대신 쓴다. 1024 미만은 머리 아래 한 줄 띠이고, 1024 이상은 머리의 오른쪽 면 안에 들어간다.
- 1024 미만에는 이름과 값만 둔다(값 `metric-md`). 칸이 좁아 긴 보조 값이 들지 않는다. 전투 수와 갱신 시각은 띠 아래 작은 줄에 둔다.
- 티어 칸(브롤러 상세, 1024 미만): 이름 "티어", 값 자리 `<dd class="isg-keys__value isg-keys__tier">` 에 `TierBadge` 와 점수 `<span class="isg-keys__score"><span class="isg-sr">점수 </span>92.4</span>`. 띠의 첫 칸이고 칸은 셋이다(티어 · 승률 · 픽률). 1024 이상에서는 티어가 머리의 오른쪽 면에 있어 이 칸을 쓰지 않는다.
- 루트에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.
