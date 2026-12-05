# BottomTabBar

모바일 화면 아래에 고정된 주 메뉴다. 홈 · 브롤러 · 이벤트 · 랭킹 네 칸이다. 칸은 같은 폭으로 나눈다.

## 넣는 것

- 틀은 `<nav class="isg-tabbar" aria-label="주 메뉴">` 이다.
- 칸은 `<a class="isg-tabbar__item" href>` 이고, 아이콘과 이름을 넣는다. 아이콘은 `house` · `chart-column` · `calendar-days` · `trophy` 다.
- 현재 칸에는 `aria-current="page"` 를 단다.

## 규칙

- 화면 아래에 고정되고, 아이폰 홈 표시줄 높이(`safe-area-inset-bottom`)만큼 아래를 띄운다. 본문은 탭 바 높이만큼 아래 여백을 둔다.
- 칸 높이는 56px 이상이다. 이름은 `caption` 크기이고, 지금 칸은 `ink` 굵은 글자(700), 나머지는 `ink-3` 글자다. 위 가장자리 띠는 두지 않는다.
- 바탕은 `surface` 이고 위에 `line` 1px 를 긋는다(같은 색 카드가 아래로 지나갈 때 경계가 남는다).
- 1024 이상에서는 숨는다. 루트에 `data-shape="mobile"` 을 달면 데스크탑 폭에서도 보인다(시안·미리보기용).
- 칸에 숫자 배지나 점을 붙이지 않는다.
