# SearchField

검색어를 넣는 칸이다. 헤더의 통합 검색과 브롤러 이름 검색에 쓴다.

## 넣는 것

- `<label class="isg-search">` 안에 순서대로 넣는다:
  - `search` 아이콘
  - `<input class="isg-search__input" type="search" placeholder aria-label>`
  - 지우기 버튼 `<button class="isg-search__clear isg-btn isg-btn--icon" aria-label="지우기">` (`x` 아이콘)
- 지우기 버튼은 입력이 비면 숨는다.
- 자리표시 글은 칸 이름이다: "통합 검색". 조작 안내 문장을 넣지 않는다.
- 헤더 띠 위에서는 `isg-search--onheader` 를 더한다. 바탕은 `header-field`, 테두리는 `header-line`, 글자는 `header-ink`, 자리표시 글은 `header-ink-2`, 포커스는 `focus-ring-inverse` 다.

## 규칙

- 입력 글자는 16px 이다. 그보다 작으면 iOS 가 입력할 때 화면을 확대한다.
- 포커스 표시는 입력이 아니라 칸 전체(`label`)에 두른다.
- 결과는 `SearchDropdown` 으로 칸 바로 아래에 보인다.
