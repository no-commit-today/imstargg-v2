# RecentSummary

최근 전투(25판)를 한눈에 보이는 요약 카드다. 승률 도넛, 많이 쓴 브롤러, 역할 막대로 된다. 판마다 결과를 늘어놓는 띠를 대신한다(사람 지시 "단순히 그래프와 최근 브롤러, 역할을 나타내주는게 낫지 않을까?", 2026-12-06. op.gg 의 '최근 게임' 상자를 참고했다).

## 넣는 것

- `Card` 의 본문 안에 `<div class="isg-recent">` 를 둔다. 카드에는 `aria-label="최근 25전투 요약"` 을 단다.
  - 머리 한 줄 `<p class="isg-recent__title">최근 25전투 · <strong>15승 10패</strong></p>`.
  - `<div class="isg-recent__body">` 안에 차례로:
    - 승률 도넛 `<div class="isg-donut" role="img" aria-label="최근 25전투 승률 60%, 15승 10패">`: `<svg viewBox="0 0 36 36" aria-hidden="true">` 에 원 둘(`isg-donut__loss` 위에 `isg-donut__win`, 반지름 15.915, 승 호는 `stroke-dasharray="60 40"`)과 가운데 `<span class="isg-donut__pct" aria-hidden="true">60%</span>`.
    - 많이 쓴 브롤러(1024 이상) `<div class="isg-recent__group">`: `<p class="isg-recent__label">많이 쓴 브롤러</p>` + `<ul class="isg-recent__tops">` 에 줄 셋. 줄은 `<li class="isg-recent__top">` 에 초상(`BrawlerAvatar` 24px) · 이름 · 승률 · 승패("4승 2패") 순서다.
    - 역할 `<div class="isg-recent__group">`: `<p class="isg-recent__label">역할</p>` + `<ul class="isg-rolebars" aria-label="역할별 전투 수">` 에 일곱 칸. 칸은 `<li class="isg-rolebar" title="탱커 3전투">` 에 `isg-rolebar__track` > `isg-rolebar__fill`(높이 % 를 `style`), 역할 아이콘 `<img class="isg-mark isg-rolebar__icon" alt="">`, 화면 밖 이름 `<span class="isg-sr">탱커 3전투</span>`.
- 역할 차례는 `RoleFilter` 와 같다: 탱커 · 대미지 딜러 · 어쌔신 · 저격수 · 투척수 · 컨트롤러 · 서포터. 0전투 역할도 칸을 둔다(빈 막대).

## 모양

- 1024 미만: 도넛(64px, 가운데 승률 14/20 · 700) | 역할(막대 높이 40px, 칸이 폭을 나눈다) 두 칸. 많이 쓴 브롤러는 넣지 않는다(플레이어 화면은 탭 위 머리에 이미 있다).
- 1024 이상: 도넛(88px, 가운데 승률 15/22 · 700) | 많이 쓴 브롤러(최대 320px) | 역할(막대 높이 56px, 칸 28px) 세 칸.
- 루트에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.

## 규칙

- 도넛은 평면 색 두 가지다: 승 호 `win-bg`, 패 호 `down` 을 `surface` 에 45% 섞은 색. 그라데이션을 쓰지 않는다. 가운데 승률이 뜻을 맡고, 도넛 전체의 이름이 승률과 승패를 읽어 준다.
- 역할 막대는 트랙 `fill`, 채움 `ink-3` 이다. 역할에는 색이 없다. 높이는 가장 많은 역할에 맞춘 비율이다.
- 숫자는 막대 위에 쓰지 않고 화면 밖 이름과 마우스를 올리면 뜨는 이름(`title`)에 둔다. 설명 · 범례 문장을 두지 않는다.
- 카드가 전투 유형 · 모드 필터 아래에 있으면 그 필터로 고른 전투로 센다. 머리 줄은 고른 범위와 승패다: 전체면 '최근 25전투 · 15승 10패', 유형을 고르면 '경쟁전 · 8전투 · 5승 3패'. 필터 위의 핵심 지표(최근 25전투 승률 등)는 전체 25전투 그대로다(외부 검토 2026-12-07, 사람이 고치기로 고름).
- 이 카드를 두지 않는 때: 고른 필터에 전투가 없을 때(목록 자리는 '이 유형의 전투가 없어요'), 전투 기록을 불러오지 못했을 때, 기록이 없을 때('최근 전투 기록이 없어요'). 앞서 받은 값을 남기지 않는다.
