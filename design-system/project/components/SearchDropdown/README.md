# SearchDropdown

통합 검색 칸 아래에 뜨는 결과 목록이다. 입력 전에는 최근 검색을, 입력하면 플레이어 · 클럽 · 브롤러 · 이벤트 묶음을 보인다.

## 넣는 것

- 틀은 `<div class="isg-searchdrop isg-float" role="region" aria-label>` 이다. 결과는 링크 목록이다(listbox·option 을 쓰지 않는다. 행이 페이지로 가는 링크이고, 묶음 머리·지우기 버튼·빈 문구가 함께 있기 때문이다).
- 묶음은 `<section class="isg-searchdrop__group" aria-labelledby>` 이다.
  - 머리 `<div class="isg-searchdrop__head">` 안의 `<h3 class="isg-searchdrop__title-h" id>` 에 묶음 이름과 `<span class="isg-searchdrop__count">2명</span>` 을 쓴다. 제목 단계는 놓인 자리에 맞춘다. 바로 위 제목이 `h1` 이면(홈 검색 칸 아래, 모바일 검색 화면의 입력 전) `h2`, `h2` 아래면 `h3` 이다. 단계를 건너뛰지 않는다(시안 디자인 검사 2026-12-07). 모양은 `isg-searchdrop__title-h` 가 정해 단계와 상관없이 같다.
  - 행은 `<ul class="isg-searchdrop__list">` 안의 `<li>` 에 넣는다.
  - 최근 검색 머리에는 오른쪽에 "모두 지우기" 글자 버튼을 둔다. 최근 검색 줄은 `<li class="isg-searchdrop__item">` 안에 행 링크와 그 줄만 지우는 아이콘 버튼 `<button class="isg-searchdrop__remove isg-btn isg-btn--icon" aria-label="이름 지우기">`(`x`)을 나란히 둔다.
- 행은 `<a class="isg-searchdrop__row" href>` 이다. 안에 넣는 것:
  - 얼굴·아이콘(`BrawlerAvatar` 기본 크기, 플레이어·클럽은 `isg-avatar--neutral`, 이벤트는 `ModeLabel` 작은 칸 `isg-mode--tile`). 이름이 옆에 있으므로 얼굴·칸은 `aria-hidden` 이다.
  - `.isg-searchdrop__main`: `.isg-searchdrop__title`(이름, 일치하는 부분은 `<mark>`)과 `.isg-searchdrop__sub`(태그 · 랭크 · 멤버 수)
  - `.isg-searchdrop__end`: 트로피(`trophy` 아이콘 + 숫자) 또는 티어 배지(`isg-tier--sm`) + 승률
- 입력에 포커스를 둔 채 화살표로 고른 행(Enter 로 열 행)에는 `data-active` 를 단다(호버 바탕 + 안쪽 2px `focus-ring`. 떠 있는 창 안의 호버는 `fill-hover` 다). Tab 으로 행에 가면 행 자신의 포커스 링이 보인다.
- 목록 안 맨 앞에 `<p class="isg-sr" aria-live="polite">` 를 두고, 고른 행이 바뀔 때마다 "콜트러버, 플레이어 1/2"처럼 이름 · 묶음 · 순번을 넣는다. 포커스가 입력에 남아 있어 화면 낭독기는 이 알림으로만 고른 행을 안다.
- 결과가 없는 묶음은 `<p class="isg-searchdrop__empty">'콜트'가 들어간 이벤트가 없어요</p>` 로 쓴다.
- 태그(#…)를 넣으면 맨 위 플레이어 행 끝에 `.isg-searchdrop__go` "불러오기"(`chevron-right`)를 둔다.

## 규칙

- 묶음 순서는 플레이어, 클럽, 브롤러, 이벤트다.
- 일치하는 부분(`<mark>`)만 `ink` · 굵게, 나머지 이름 글자는 `ink-2` 다. 노란 형광 배경을 쓰지 않는다. 통합 검색 화면의 표 이름(`DataTable` 의 `.isg-table__title`)에도 같은 규칙이다. 표 이름은 이미 굵어 굵기만으로는 일치 부분이 보이지 않는다.
- `#태그` 로 찾아 아래 줄(`.isg-searchdrop__sub` · 표의 `.isg-table__sub`)의 태그가 맞으면 그 부분도 `<mark>` 로 감싼다. 일치 글자만 `ink` · 굵게, 나머지 아래 줄 글자는 `ink-3` 그대로다. 마크업은 `<mark>#태그</mark>` 하나다.
- 긴 이름(최대 15자)과 작은 줄은 말줄임으로 끝낸다.
- 744 이상에서는 `isg-float` 로 띄운다. 목록 폭은 검색 칸과 같고 480px 을 넘지 않는다. 높이는 화면의 70% 까지이고, 넘치면 목록 안에서만 스크롤한다.
- 744 미만에서는 검색 화면의 본문 첫 줄이 `SearchField` 이고, 그 12px 아래에 `isg-float` 없이 `isg-searchdrop--page` 를 더해 전체 폭에 깐다(좌우 거터 밖까지). 높이 제한이 없고 화면이 스크롤한다.
- 행 높이는 56px 이상이다.
- 결과를 기다리는 동안(입력 직후 · 응답 전)에는 틀에 `aria-busy="true"` 를 단다. 그 검색어의 묶음 머리만 두고(수 · 빈 문구 없이), 머리마다 아래에 행 한 줄 자리(56px)의 덩어리 줄 `<div class="isg-searchdrop__wait" aria-hidden="true">` 를 하나 둔다. 안에는 `<span class="isg-skeleton isg-skeleton--avatar">` 와 `<span class="isg-skeleton">`(폭 45%)을 넣는다. 덩어리는 300ms 뒤에 보인다(`StateView`). 앞 검색어의 결과는 비추지 않는다.
- 행을 고르면(누르거나 Enter) 744 이상의 떠 있는 목록은 바로 닫힌다. 744 미만(`isg-searchdrop--page`)은 다음 쪽이 올 때까지 목록이 그대로 남는다. 다음 쪽을 기다리는 동안은 검색 칸 앞 아이콘이 진행 아이콘이 된다(`SearchField`).
- 열릴 때 움직이지 않는다(744 이상의 떠 있는 창도 바로 뜬다).
