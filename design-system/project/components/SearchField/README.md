# SearchField

검색어를 넣는 칸이다. 헤더의 통합 검색과 브롤러 이름 검색에 쓴다.

## 넣는 것

- `<label class="isg-search">` 안에 순서대로 넣는다:
  - `search` 아이콘. 대기를 보이지 않는 칸(이름 거르기)도 늘 `<span class="isg-iconswap">` 으로 감싼다. 대기가 바뀌어도 칸 마크업은 그대로이고 진행 아이콘만 들고 난다.
  - `<input class="isg-search__input" type="search" placeholder aria-label>`
  - 지우기 버튼 `<button class="isg-search__clear isg-btn isg-btn--icon" aria-label="지우기">` (`x` 아이콘)
- 지우기 버튼은 입력이 비면 숨는다.
- 자리표시 글은 그 칸에서 찾을 수 있는 것이다. 헤더 통합 검색은 "#태그 · 플레이어 · 클럽 · 브롤러 · 맵", 이름 거르기 칸은 "브롤러 이름" · "맵 이름" 이다. `aria-label` 은 칸 이름("통합 검색")이다. 조작 안내 문장을 넣지 않는다(시안의 승인된 글로 맞춤(외부 검토 2026-12-07)).
- 칸은 테두리 없이 `--control-bg` 로 채우고 모서리는 `radius-12` 다. 자리표시 글과 아이콘은 `ink-3` 다.
- 헤더 위에서는 `isg-search--onheader` 를 더한다. 바탕은 `header-field`, 글자는 `header-ink`, 자리표시 글은 `header-ink-2`, 포커스는 `focus-ring-inverse` 다.

## 규칙

- 입력 글자는 16px 이다. 그보다 작으면 iOS 가 입력할 때 화면을 확대한다.
- 포커스 표시는 입력이 아니라 칸 전체(`label`)에 두른다.
- 결과 목록이 있을 때 입력에 `aria-controls="목록 id"` 와 `aria-expanded` 를 단다.
- 데스크탑 헤더의 통합 검색은 `/` 키로 포커스가 간다(`aria-keyshortcuts="/"`). 다른 입력 칸 안에서 누른 `/` 는 가로채지 않는다. 화면에 단축키 안내를 쓰지 않는다.
- 검색을 보내거나 결과를 고른 뒤 다음 쪽을 기다리는 동안에는 칸(`label`)에 `aria-busy="true"` 를 달고, `isg-iconswap` 안의 `search` 아이콘 뒤에 진행 아이콘 `loader-circle`(`isg-icon isg-icon--pending`)을 더한다. 두 아이콘은 같은 20px 칸에 겹친다. 0.15초가 지나면 `search` 아이콘이 숨고 진행 아이콘이 나타나 돈다(움직임 줄이기에서는 멈춘 채 보인다). 그 안에 풀리면 `search` 아이콘이 그대로 보인다. 입력은 그대로 받는다.
- 결과는 `SearchDropdown` 이다. 1024 이상에서는 칸 바로 아래에 떠서 보이고, 1024 미만에서는 헤더의 검색 화면(`AppHeader` 의 `isg-header--search`) 아래 전체 폭에 깔린다.
