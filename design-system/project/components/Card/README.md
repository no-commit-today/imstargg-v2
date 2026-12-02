# Card

P2 정보를 묶는 면이다. 기본 카드와 접는 카드(P3)가 있다.

## 넣는 것

- 기본 카드는 `<section class="isg-card">` 안에 `<header class="isg-card__head">` 와 `<div class="isg-card__body">` 를 넣는다.
  - 머리에는 `<h3 class="isg-card__title">` 을 둔다.
  - 오른쪽에 필요하면 글자 링크 하나(`isg-btn isg-btn--text`, "더 보기")를 둔다.
- 접는 카드는 `<details class="isg-card isg-card--fold">` 안에 `<summary class="isg-card__head">` 를 둔다. summary 에는 제목과 `chevron-down` 을 넣고, 그 아래 본문을 둔다. 열리면 화살표가 돈다.

## 규칙

- 바탕은 `surface`, 테두리는 `line` 1px, 모서리는 `radius-12` 다. 그림자가 없다.
- 왼쪽 색 띠, 색 머리, 그라데이션을 쓰지 않는다.
- 카드 제목은 짧은 명사구다. 제목 아래에 설명 문장을 두지 않는다.
- P3 내용(랭킹 TOP 5, 상세 수치)은 접는 카드나 탭 뒤에 둔다.
