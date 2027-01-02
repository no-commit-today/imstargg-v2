# BrawlerInfoPopover

브롤러 정보 버튼이나 아이템 줄을 누르면 뜨는 정보 창이다. 설명, 체력, 공격, 가젯·버피를 담는다.

## 여는 자리

- 상세 화면 머리의 정보 아이콘 버튼(`isg-btn isg-btn--icon`, `info`, `aria-label="콜트 정보"`, `aria-haspopup="dialog"`).
- 아이템 칸 줄 전체를 감싼 버튼(`ItemSlots` 의 `isg-items-btn`). 이때는 가젯·버피 부분이 보이게 연다.
- 표 행의 이름 칸은 상세로 가는 링크라 정보 창을 열지 않는다.

## 넣는 것

- 틀은 `<div class="isg-popover isg-float" role="dialog" aria-labelledby>` 이다.
- 머리 `.isg-popover__head`: `BrawlerAvatar` 기본 크기, `.isg-popover__name`(이름), `.isg-popover__lv`("Lv.11"), 닫기 아이콘 버튼(`x`).
- 설명 `<p class="isg-popover__desc">`: 게임이 주는 문장 그대로다. 강조 토막과 수치는 `<strong>` 으로 굵게 한다.
- 수치 `<dl class="isg-popover__stats">`: 이름과 값을 2열로 둔다(체력 5,600 · 이동 속도). 값을 모르면 `<dd class="isg-popover__unknown"><span aria-hidden="true">–</span><span class="isg-sr">알 수 없음</span></dd>` 로 쓴다(표의 빈 값과 같은 줄표).
- 부분 `<section class="isg-popover__part">`: 머리 `.isg-popover__label`("일반 · 특수 공격", "가젯 · 버피") 아래에 항목들을 둔다.
  - 항목 줄 `.isg-popover__item` 에는 게임 그림 24px, `.isg-popover__item-name`, `.isg-popover__meta`("Lv.11", "재사용 대기 7초")를 넣는다.
  - 공격 줄의 그림은 프런트의 흰 한 가지 잉크 그림(`icon_info_attack.png`·`icon_info_super.png`)이다. `class="isg-mark isg-mark--white"` 를 달아 밝은 테마에서 검게 보이게 한다. 가젯·버피 같은 색 그림에는 달지 않는다.
  - 항목 줄 뒤에 그 설명과 수치를 둔다.

## 규칙

- 줄 순서는 머리, 설명, 체력 수치, 일반·특수 공격, 가젯·버피다.
- 폭은 360px 이고, 744 미만에서는 화면 폭에서 32px 을 뺀 폭이다. 높이가 화면의 80% 를 넘으면 창 안에서만 스크롤한다.
- 744 이상에서는 누른 자리 바로 아래에 연다. 744 미만에서는 화면 아래에 붙여 연다: 아래 16px + `env(safe-area-inset-bottom)`, 좌우 16px.
- 모바일 앱에서는 화면 아래에 붙이지 않고 가운데 대화상자(`Dialog`)로 연다. 머리는 밀어도 남는다.
- 744 미만에서 하단에 붙어 열릴 때는 아래에서 4px 올라오며 0.18초에 나타난다(펼침, `--reveal-y: 4px`). 누른 자리와 떨어져 뜨므로 어디서 왔는지 잇는다. 744 이상에서는 누른 자리 아래에 움직임 없이 바로 연다. 닫힐 때와 움직임 줄이기에서는 바로 바뀐다.
- 그림자는 `shadow-float` 이다. 바깥을 누르거나 Esc 를 누르면 닫힌다.
- 열면 닫기 버튼으로 포커스를 옮기고, 닫히면 연 버튼으로 포커스를 되돌린다. 화면을 막지 않는 창이라 `aria-modal` 을 달지 않는다.
- 게임 문장을 고쳐 쓰거나 해석을 덧붙이지 않는다.
- 게임 그림을 불러오지 못하면(onError) `img` 를 빼고 자리만 남긴다. 깨진 그림 표시를 남기지 않는다.
