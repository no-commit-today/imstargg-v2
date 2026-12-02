# DataTable

통계와 목록을 보이는 표다. 데스크탑은 행 전체가 링크이고, 모바일은 행을 눌러 펼친다.

## 넣는 것

- 틀은 `<div class="isg-table-wrap"><table class="isg-table">` 다. 머리 `th` 는 짧은 명사다: 순위, 브롤러, 티어, 승률, 픽률, 전투.
- 열 폭 클래스는 `isg-col-rank`·`isg-col-tier`·`isg-col-num`(72px, 승률·픽률처럼 짧은 숫자)·`isg-col-count`(96px, 트로피·전투 수처럼 6–7자리 숫자)·`isg-col-wide` 다.
  - `isg-col-wide` 는 1024 미만에서 숨는 열이다. 숨은 값은 펼친 행에 다시 보인다.
- 정렬 머리는 `<th aria-sort="descending|ascending"><button class="isg-table__sort">이름 + chevron-down</button></th>` 다. 정렬 중인 열만 화살표가 보인다.
- 행은 `<tr class="isg-table__row">` 다. 이름 칸에 넣는 것:
  - `.isg-table__who`: `BrawlerAvatar` 36px, `.isg-table__title`(이름), `.isg-table__sub`(역할 등 작은 줄).
    - 모바일에서만 보일 덧붙임은 `.isg-table__sub-mobile` 로 감싼다(예: " · 픽 9.4%").
  - `<a class="isg-table__link" href aria-label="이름">`: 데스크탑에서 행 전체를 덮는 링크.
  - `<button class="isg-table__expand" aria-label="이름" aria-expanded aria-controls>`: 모바일에서 행 전체를 덮는 펼침 버튼.
- 펼침 행은 행 바로 뒤의 `<tr class="isg-table__detail" id hidden><td colspan="모바일에서 보이는 열 수">` 이다. 숨는 열까지 세면 빈 열이 생겨 표가 좁아진다.
  - 안에는 숨은 열 값(`.isg-table__dl`)과 "이름 상세 보기" 글자 링크(`chevron-right`)를 둔다.
- 숫자 칸은 `td.isg-num` 이다. 줄을 바꾸지도, 자르지도 않는다. 좁으면 이름 칸이 말줄임으로 양보한다. 승률은 `.isg-table__strong`(`metric-sm`)로 굵게만 강조하고 색을 넣지 않는다.

## 모양

- 1024 미만에서는 행 높이가 `row-h-mobile`(60px)이다. 넓은 열과 링크는 숨고, 펼침 버튼이 보인다.
- 1024 이상에서는 행 높이가 `row-h-desktop`(56px)이다. 행 전체가 링크이고 펼침 행은 쓰지 않는다.
- `table` 에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.
- 숨는 열이 없는 표(랭킹, 클럽 멤버, 플레이어의 브롤러 목록)는 `isg-table--rowlink` 를 더한다. 모든 폭에서 행 전체가 링크이고 펼침 행을 쓰지 않는다.

## 규칙

- 행 안에 다른 링크나 버튼을 두지 않는다(행 전체가 한 대상이다).
- 이번 시즌 전투가 없는 행(플레이어의 브롤러 목록)에는 `data-dim` 을 달고 목록 끝에 둔다. 글자가 `ink-3` 로 바뀐다. 없는 값은 `<span aria-hidden="true">–</span><span class="isg-sr">기록 없음</span>` 으로 쓴다. 투명도로 흐리게 하지 않는다.
- 통계 표에는 흐린 행이 없다. 전투가 모자란 브롤러는 서비스가 빼고 보낸다.
- 필터를 바꾸는 동안에는 `table` 에 `aria-busy="true"` 를 달아 앞 표를 흐리게 둔다.
- 긴 이름과 작은 줄은 말줄임으로 끝낸다. 표 때문에 페이지가 가로로 스크롤되면 안 된다.
- 표 안에 산정 방식이나 기준을 풀어 쓰지 않는다.
