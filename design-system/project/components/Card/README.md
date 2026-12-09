# Card

P2 정보를 묶는 면이다. 기본 카드와 접는 카드(P3)가 있다.

## 넣는 것

- 기본 카드는 `<section class="isg-card">` 안에 `<header class="isg-card__head">` 와 `<div class="isg-card__body">` 를 넣는다.
  - 머리에는 `<h3 class="isg-card__title">` 을 둔다.
  - 오른쪽에 필요하면 둘 중 하나를 둔다.
    - 글자 링크 하나(`isg-btn isg-btn--text`, "더 보기").
    - 그 카드의 목록만 좁히는 셀렉트 하나(`Select`). 예: 플레이어 '최근 전투' 카드의 모드. 모든 폭에서 필터 줄 안처럼 작게(채운 알약 36px, 누르는 상자 44px) 보이고, 누르는 상자가 위아래 4px 씩 머리 여백에 걸쳐 머리 높이를 늘리지 않는다. 카드 위 필터 줄에서 셀렉트 한 줄을 덜어 첫 화면을 줄인다(사람 선택 '방금 한 판까지', 2026-12-07).
- 접는 카드는 `<details class="isg-card isg-card--fold">` 안에 `<summary class="isg-card__head">` 를 둔다. summary 에는 제목과 `chevron-down` 을 넣고, 그 아래 본문 `<div class="isg-card__body">` 를 둔다. 열리면 화살표가 돈다.

## 규칙

- 바탕은 `surface` 다. 테두리와 그림자가 없다. 바탕(`canvas`)과의 면 차이로 갈린다.
- 1024 미만은 모서리 `radius-16`, 제목 `title-section`(16/24), 머리 높이 48px 이다. 1024 이상은 `radius-12`, `title-3`(18/26), 56px 이다. 안쪽은 모든 폭에서 16px 이다. 루트에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.
- 카드 안의 컨트롤은 `fill` 로 채워진다(`--control-bg`).
- 왼쪽 색 띠, 색 머리, 그라데이션을 쓰지 않는다.
- 카드 제목은 짧은 명사구다. 제목 아래에 설명 문장을 두지 않는다.
- P3 내용(랭킹 TOP 5, 상세 수치)은 접는 카드나 탭 뒤에 둔다.
- 접는 카드의 머리는 누르는 동안 바탕만 `surface-hover` 로 바뀐다. 열면 꺾쇠가 0.15초에 돌고 본문이 위에서 4px 내려오며 0.18초에 나타난다(펼침). 닫힐 때와 움직임 줄이기에서는 바로 바뀐다.
