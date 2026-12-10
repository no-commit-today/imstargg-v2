# AppHeader

모든 화면 위의 헤더다. 데스크탑은 로고 · 메뉴 · 통합 검색을 담은 막대이고, 모바일은 로고와 검색 버튼만 둔 상단 바다.

## 넣는 것

- 틀은 `<header class="isg-header">` 이고 안에 두 막대를 둔다.
- 데스크탑 막대 `<div class="isg-header__bar isg-header__desktop">` 에 넣는 것:
  - 로고 링크 `.isg-header__logo`: 흰 글자 워드마크 `logo.webp`, 높이 24px, `alt="ImStarGG"`
  - 메뉴 `nav.isg-header__nav`: `a.isg-header__nav-link` 로 브롤러 · 이벤트 · 랭킹. 이름은 `<span class="isg-header__nav-label" data-label="브롤러">브롤러</span>` 로 감싼다(굵은 글자 폭을 미리 잡는다). 현재 메뉴에 `aria-current="page"`.
  - 통합 검색: `SearchField` 에 `isg-search--onheader isg-header__search`
- 모바일 막대 `<div class="isg-header__bar isg-header__mobile">` 에 넣는 것:
  - 첫 화면은 로고, `.isg-header__spacer`, 검색 아이콘 버튼이다.
  - 하위 화면은 `isg-header--sub` 를 더하고, 뒤로 버튼(`chevron-left`), 제목 `<p class="isg-header__title">`, 검색 아이콘 버튼을 둔다. 헤더 제목은 h1 이 아니다. 화면의 h1 은 본문 머리(`title-2`)이고, 본문에 보이는 머리가 없는 첫 화면은 h1 을 `isg-sr` 로 둔다.
  - 검색 아이콘을 누르면 검색 화면이 된다: `isg-header--search` 를 더하고 뒤로 버튼과 `SearchField`(`isg-search--onheader`)가 막대를 채운다. 입력 칸에 바로 포커스가 들어간다. 결과는 헤더 아래 전체 폭의 `SearchDropdown`(`isg-searchdrop--page`)이다. 뒤로를 누르면 앞 화면으로 돌아간다. 이때 막대는 56px 다(44px 검색 칸 위아래 6px. 48px 바에서는 2px 만 남았다).

## 모양

- 1024 미만은 모바일 막대(48px), 1024 이상은 데스크탑 막대(64px, 내용 최대 `content-max`)다. 모바일 막대 안의 버튼은 44px 그대로이고, 포커스 링은 막대 밖으로 나가지 않게 안쪽에 그린다.
- `header` 에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.

## 규칙

- 바탕은 `header-bg` 다. 어두운 테마는 페이지 바탕과 같은 색이고, 밝은 테마는 흰 글자 로고를 얹는 어두운 띠다(어두운 글자 로고가 없다). 아래 선은 긋지 않는다.
- 글자는 `header-ink` 다. 꺼진 메뉴와 아이콘은 `header-ink-2` 다. 지금 메뉴는 `header-ink` 굵은 글자(700), 나머지는 보통 글자(500)다. 밑줄은 없다(아래 쪽 이동 대기만 띠를 둔다). 메뉴 글자색은 호버 · 누름에 0.15초에 바뀐다.
- 다음 쪽을 기다리는 메뉴: 화면이 메뉴 링크 안에 `<span class="isg-pending" aria-hidden="true"></span>` 를 넣으면 그 메뉴는 `header-ink` 에 아래 정적 2px 띠(`currentColor`)를 둔다. 굵기는 그대로다(페이지 탭과 같다). 0.15초 뒤에 들어가고 띠는 표지가 빠지면 바로 사라진다.
- 하위 화면의 뒤로 버튼은 `chevron-left` 를 `<span class="isg-iconswap">` 으로 감싼다. 앞 화면을 기다리는 동안 그 안에 진행 아이콘 `loader-circle`(`isg-icon isg-icon--pending`)을 더하면 0.15초 뒤에 꺾쇠와 바뀐다. 그 안에 풀리면 꺾쇠가 그대로 보인다.
- 헤더 안 포커스는 모두 `focus-ring-inverse` 다.
- 노란 장식이나 그림자를 더하지 않는다.
