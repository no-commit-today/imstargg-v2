# SearchField

검색어를 넣는 칸이다. 헤더의 통합 검색과 브롤러 이름 검색에 쓴다.

## 넣는 것

- `<label class="isg-search">` 안에 순서대로 넣는다:
  - `search` 아이콘
  - `<input class="isg-search__input" type="search" placeholder aria-label>`
  - 지우기 버튼 `<button class="isg-search__clear isg-btn isg-btn--icon" aria-label="지우기">` (`x` 아이콘)
- 지우기 버튼은 입력이 비면 숨는다.
- 자리표시 글은 칸 이름이다: "통합 검색". 조작 안내 문장을 넣지 않는다.
- 칸은 테두리 없이 `--control-bg` 로 채우고 모서리는 `radius-12` 다. 자리표시 글과 아이콘은 `ink-3` 다.
- 헤더 위에서는 `isg-search--onheader` 를 더한다. 바탕은 `header-field`, 글자는 `header-ink`, 자리표시 글은 `header-ink-2`, 포커스는 `focus-ring-inverse` 다.

## 규칙

- 입력 글자는 16px 이다. 그보다 작으면 iOS 가 입력할 때 화면을 확대한다.
- 포커스 표시는 입력이 아니라 칸 전체(`label`)에 두른다.
- 결과 목록이 있을 때 입력에 `aria-controls="목록 id"` 와 `aria-expanded` 를 단다.
- 데스크탑 헤더의 통합 검색은 `/` 키로 포커스가 간다(`aria-keyshortcuts="/"`). 다른 입력 칸 안에서 누른 `/` 는 가로채지 않는다. 화면에 단축키 안내를 쓰지 않는다.
- 결과는 `SearchDropdown` 이다. 1024 이상에서는 칸 바로 아래에 떠서 보이고, 1024 미만에서는 헤더의 검색 화면(`AppHeader` 의 `isg-header--search`) 아래 전체 폭에 깔린다.
