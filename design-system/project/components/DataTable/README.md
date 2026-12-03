# DataTable

통계와 목록을 보이는 표다. 모든 폭에서 행 전체가 상세로 가는 링크다. 1024 미만에서 숨는 열이 있는 표는 오른쪽 끝의 펼침 단추로 그 값을 펼친다.

## 넣는 것

- 틀은 `<div class="isg-table-wrap"><table class="isg-table">` 다. 머리 `th` 는 짧은 명사다: 순위, 브롤러, 티어, 승률, 픽률, 전투, 상대하기 어려운 브롤러.
- 열 폭 클래스:
  - `isg-col-rank`(44px), `isg-col-tier`(52px), `isg-col-num`(72px, 승률·픽률처럼 짧은 숫자), `isg-col-count`(96px, 트로피·전투 수처럼 6–7자리 숫자)
  - `isg-col-wide`(96px): 1024 미만에서 숨는 숫자 열. 숨은 값은 펼친 행에 다시 보인다.
  - `isg-col-desktop`: 1024 미만에서 숨는 열. 폭은 다른 열 클래스와 함께 준다(예: 통계 표의 순위 `isg-col-rank isg-col-desktop`).
  - `isg-col-name`: 이름 열. 1024 이상에서 240px 로 묶는다. 이때 폭 클래스가 없는 열 하나가 남는 폭을 가진다(예: 상대하기 어려운 브롤러). 그래서 이름과 티어·승률이 붙어 읽힌다.
  - `isg-col-toggle`(44px): 펼침 단추 열. 1024 미만에서만 보인다. 머리 칸에는 `<span class="isg-sr">더 보기</span>` 만 둔다.
- 정렬 머리는 `<th aria-sort="descending|ascending"><button class="isg-table__sort">이름 + chevrons-up-down(.isg-table__sort-idle) + chevron-down(.isg-table__sort-on)</button></th>` 다. 정렬할 수 있는 열은 쉬는 동안에도 `ink-3` 위아래 화살표가 보이고, 정렬 중인 열만 방향 화살표가 `ink` 로 보인다. 정렬할 수 없는 열은 버튼 없이 글자만 둔다.
- 행은 `<tr class="isg-table__row">` 다. 이름 칸에 넣는 것:
  - `.isg-table__who`: `BrawlerAvatar` 36px, `.isg-table__title`(이름), `.isg-table__sub`(역할 등 작은 줄).
    - 이름이 옆에 보이므로 얼굴 그림은 `alt=""` 로 둔다. 그림이 없는 첫 글자 판에도 이름표를 달지 않는다.
    - 작은 줄에 숫자를 덧붙일 때는 글자를 `.isg-table__sub-text`, 숫자를 `.isg-table__sub-num` 으로 나눈다(예: "대미지 딜러" + "· 픽 9.4%", "#2YQ8L0CC" + "· 멤버 30/30"). 좁으면 글자만 말줄임하고 숫자는 남는다.
    - 모바일에서만 보일 숫자는 `.isg-table__sub-num.isg-table__sub-mobile` 이다.
  - `<a class="isg-table__link" href aria-label="이름">`: 행 전체를 덮는 링크. 모든 폭에서 보인다.
- 펼침 단추는 행의 마지막 칸 `<td class="isg-col-toggle"><button class="isg-table__toggle" type="button" aria-label="이름 더 보기" aria-expanded aria-controls>chevron-down</button></td>` 다. 펼치면 화살표가 위를 향한다.
- 펼침 행은 행 바로 뒤의 `<tr class="isg-table__detail" id hidden><td colspan="모바일에서 보이는 열 수">` 이다. 숨는 열까지 세면 빈 열이 생겨 표가 좁아진다.
  - 안에는 숨은 열 값을 `.isg-table__dl` 로 둔다. 두 칸을 다 쓰는 값은 `.isg-table__dl-full` 로 감싼다.
  - 상세로 가는 링크는 두지 않는다. 행이 링크다.
- 브롤러 묶음 칸(예: 상대하기 어려운 브롤러)은 `<span class="isg-table__pins">` 안에 `<a class="isg-table__pin" href>` 를 셋까지 둔다. 링크 안은 `BrawlerAvatar` 24px 핀(`alt=""`)과 이름 글자다. 펼침 행에서는 줄을 바꾸고 링크 높이가 44px 이다.
- 숫자 칸은 `td.isg-num` 이다. 줄을 바꾸지도, 자르지도 않는다. 좁으면 이름 칸이 말줄임으로 양보한다. 승률은 `.isg-table__strong`(`metric-sm`)로 굵게만 강조하고 색을 넣지 않는다.

## 모양

- 1024 미만에서는 행 높이가 `row-h-mobile`(60px)이다. `isg-col-wide`·`isg-col-desktop` 열은 숨고 펼침 단추 열이 보인다.
- 1024 이상에서는 행 높이가 `row-h-desktop`(56px)이다. 숨은 열이 보이고, 펼침 단추와 펼침 행은 쓰지 않는다. 이름 열은 240px 다.
- `isg-col-name` 을 쓰는 표는 1024 이상에서 폭이 720px 이상인 자리에 둔다. 좁은 자리에는 `data-shape="mobile"` 을 단다.
- `table` 에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다. `desktop` 은 1024 이상 화면에서만 단다(핀 링크가 24px 이다).
- 숨는 열이 없는 표(랭킹, 클럽 멤버, 플레이어의 브롤러 목록)는 펼침 단추 열과 펼침 행을 두지 않는다.
- 머리줄은 스크롤해도 화면 위에 붙어 있다. 위에 붙어 있는 머리 띠가 있는 화면은 `--table-sticky-top` 에 그 높이를 준다.

## 규칙

- 행 안의 다른 대상(펼침 단추, 핀 링크)은 행 링크 위에 놓인다. 1024 미만에서 누르는 대상은 44px 이상이다.
- 순위는 지금 정렬 순서다. 정렬을 바꾸면 다시 매긴다. 통계 표는 1024 미만에서 순위 열을 숨긴다(행 순서와 티어가 순위를 보인다).
- 이번 시즌 전투가 없는 행(플레이어의 브롤러 목록)에는 `data-dim` 을 달고 목록 끝에 둔다. 글자가 `ink-3` 로 바뀐다. 없는 값은 `<span aria-hidden="true">–</span><span class="isg-sr">기록 없음</span>` 으로 쓴다. 투명도로 흐리게 하지 않는다.
- 통계 표에는 흐린 행이 없다. 전투가 모자란 브롤러는 서비스가 빼고 보낸다.
- 필터를 바꾸는 동안에는 `table` 에 `aria-busy="true"` 를 단다. 앞 표 글자가 `ink-3` 로 바뀌고 머리줄 아래에 2px `ink` 띠가 생긴다. 투명도로 흐리게 하지 않는다.
- 긴 이름과 작은 줄의 글자는 말줄임으로 끝낸다. 표 때문에 페이지가 가로로 스크롤되면 안 된다.
- 표 안에 산정 방식이나 기준을 풀어 쓰지 않는다.
