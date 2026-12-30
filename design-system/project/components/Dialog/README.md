# Dialog

화면 가운데에 뜨는 창이다. 긴 목록의 전체 보기와 태그 찾는 법처럼, 지금 화면을 떠나지 않고 잠깐 보는 내용을 담는다.

## 넣는 것

- 막 `<div class="isg-scrim">` 안에 창 `<section class="isg-dialog isg-float" role="dialog" aria-modal="true" aria-labelledby="제목 id">` 를 넣는다.
- 머리 `<header class="isg-dialog__head">`: 제목 `<h2 class="isg-dialog__title" id>` 과 닫기 버튼(`isg-btn isg-btn--icon`, `x`, `aria-label="닫기"`).
- 본문 `<div class="isg-dialog__body">`. 표를 담을 때는 `isg-dialog__body--flush` 를 더해 표가 창의 좌우 끝까지 닿게 한다.
- 넓은 창(긴 목록)은 `isg-dialog--wide` 다.

## 규칙

- 모든 폭에서 가운데 뜨는 한 가지 모양이다. 아래에서 올라오는 시트를 쓰지 않는다.
- 폭은 448px 까지, 넓은 창은 640px 까지다. 화면이 좁으면 좌우 16px 를 남기고 화면 폭을 따른다.
- 높이는 화면을 넘지 않는다(위아래 16px 를 남긴다). 내용이 넘치면 본문만 민다. 머리는 붙어 있다.
- 창은 떠 있는 면이다(`surface-float`, 그림자). 안의 컨트롤과 중립 아바타는 `fill-on-float` 로 채운다.
- 뒤 화면은 `scrim` 으로 덮는다. 뒤 화면은 눌리지 않고 밀리지 않는다.
- 제목은 한 줄이고 넘치면 말줄임으로 끝낸다. 제목 아래에 설명 문장을 두지 않는다.
- 모바일 앱에서는 얼굴이 없는 창의 제목이 두 줄까지다. 글자를 키운 좁은 화면에서만 두 줄이 되고, 기본 크기에서는 같다.
- 닫는 길은 셋이다: 닫기 버튼, Esc, 막을 누르기.
- 나타날 때 움직이지 않는다.

## 동작 (구현은 Radix Dialog 위에 얹는다)

- 열면 포커스가 창 안으로 들어가고, 열려 있는 동안 창 밖으로 나가지 않는다.
- 닫으면 포커스가 연 버튼으로 돌아간다.
- 연 버튼에는 `aria-haspopup="dialog"` 를 단다.
- 본문이 밀릴 때는 본문에 `tabindex="0"` 과 이름(`role="region"` + `aria-labelledby`)을 주어 키보드로 밀 수 있게 한다.

## 쓰는 곳

- 브롤러 상세의 상대·조합 목록 [전체 보기].
- 태그 찾는 법(`TagGuide`).
- 브롤러 설명·수치는 이 창이 아니라 `BrawlerInfoPopover` 를 쓴다.
