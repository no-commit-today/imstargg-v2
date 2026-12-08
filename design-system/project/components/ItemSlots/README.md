# ItemSlots

브롤러 빌드를 보이는 칸 줄이다. 순서는 가젯, 스타파워, 하이퍼차지, 기어, 버피다. 칸마다 보유했는지가 보인다.

## 넣는 것

- `<div class="isg-items">` 안에 칸 `<span class="isg-item" data-type="gadget|star-power|hyper-charge|gear|buffy" data-owned="true|false" role="img" aria-label="가젯 1 보유">` 를 넣는다. 칸 안에는 서비스가 저장한 게임 그림 `<img alt="">` 를 둔다.
- 종류 사이에 `<span class="isg-items__sep">` 를 넣어 띄운다.
- 버피가 붙은 보유 칸은 서비스의 버피 상태 그림(`buffyStateImageUrl`, 테두리가 버피 색으로 바뀐 게임 그림)을 칸 그림으로 쓴다(사람 답 "버피 상태 그림 (develop)", 2026-12-06). 테두리나 표시를 더하지 않는다. `aria-label` 끝에는 "· 버피"를 붙인다. 버피 상태 그림이 없으면 기본 그림을 쓴다.
- 칸 수는 가젯 2, 스타파워 2, 하이퍼차지 0–1, 기어 3, 버피 0–3 이다. 그 브롤러에게 없는 종류는 칸을 그리지 않는다.
- 작은 줄(`isg-items--sm`)의 버피 칸은 14px 다(아이템 20px). 누르는 단위는 44px 빌드 줄이다(사람 결정 2026-12-07: 점검 뒤 지금대로 둠).
- 정보 창(`BrawlerInfoPopover`)을 열 때는 칸 줄 전체를 `<button class="isg-items-btn" type="button" aria-label="콜트 빌드 정보" aria-haspopup="dialog">` 로 감싼다. 칸 하나하나는 너무 작아 누르는 대상으로 쓰지 않는다. 줄 버튼은 44px 높이다.

## 규칙

- 칸은 22px 이다. 표 행 안에서는 `isg-items--sm` 을 더해 20px 로 둔다. 그보다 작으면 보유/미보유와 그림이 읽히지 않는다.
- 하이퍼차지는 원, 버피는 작은 원(16px / 표 안 14px)이다.
- 미보유 칸은 `line-control` 점선이고, 그림을 흐리게(35%) 둔다.
- 칸 줄이 넘치면 다음 줄로 내려가고 가로로 스크롤하지 않는다.
- 게임 그림을 불러오지 못하면(onError) `img` 를 빼고 자리만 남긴다. 깨진 그림 표시를 남기지 않는다.
