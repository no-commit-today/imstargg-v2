# BrawlerInfoPopover

브롤러 이름이나 아이템을 누르면 뜨는 정보 창이다. 설명, 체력, 공격, 가젯·버피를 담는다.

## 넣는 것

- 틀은 `<div class="isg-popover isg-float" role="dialog" aria-labelledby>` 이다.
- 머리 `.isg-popover__head`: `BrawlerAvatar` 36px, `.isg-popover__name`(이름), `.isg-popover__lv`("Lv.11"), 닫기 아이콘 버튼(`x`).
- 설명 `<p class="isg-popover__desc">`: 게임이 주는 문장 그대로다. 강조 토막과 수치는 `<strong>` 으로 굵게 한다.
- 수치 `<dl class="isg-popover__stats">`: 이름과 값을 2열로 둔다(체력 5,600 · 이동 속도). 값을 모르면 `<dd class="isg-popover__unknown">?</dd>` 로 쓴다.
- 부분 `<section class="isg-popover__part">`: 머리 `.isg-popover__label`("일반 · 특수 공격", "가젯 · 버피") 아래에 항목들을 둔다.
  - 항목 줄 `.isg-popover__item` 에는 게임 그림 24px, `.isg-popover__item-name`, `.isg-popover__meta`("Lv.11", "재사용 대기 7초")를 넣는다.
  - 항목 줄 뒤에 그 설명과 수치를 둔다.

## 규칙

- 줄 순서는 머리, 설명, 체력 수치, 일반·특수 공격, 가젯·버피다.
- 폭은 360px 이고, 1024 미만에서는 화면 폭에서 32px 을 뺀 폭이다. 높이가 화면의 80% 를 넘으면 창 안에서만 스크롤한다.
- 그림자는 `shadow-float` 이다. 바깥을 누르거나 Esc 를 누르면 닫힌다.
- 게임 문장을 고쳐 쓰거나 해석을 덧붙이지 않는다.
- 게임 그림을 불러오지 못하면(onError) `img` 를 빼고 자리만 남긴다. 깨진 그림 표시를 남기지 않는다.
