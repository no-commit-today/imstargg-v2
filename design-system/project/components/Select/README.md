# Select

현재 값을 보이고 눌러서 목록에서 하나를 고르는 칸이다. 모든 폭의 필터 줄(티어 구간, 패치, 역할, 모드, 시즌, 정렬, 국가)에 쓴다. 역할도 모든 폭에서 셀렉트다(칩 줄을 두지 않는다). 역할마다 숫자를 함께 보일 때는 `RoleFilter` 다. 역할 목록의 순서는 전체 · 탱커 · 대미지 딜러 · 어쌔신 · 저격수 · 투척수 · 컨트롤러 · 서포터다.

## 넣는 것

- 틀 `<div class="isg-select-wrap">` 안에 트리거와 목록을 둔다. 목록은 트리거 바로 아래(4px)에 뜬다.
- 트리거: `<button class="isg-select" role="combobox" aria-labelledby="(이름 id) (값 id)" aria-haspopup="listbox" aria-expanded>` 안에 `<span class="isg-sr">이름</span>`, `<span class="isg-select__value">현재 값</span>`, `chevron-down` 아이콘을 넣는다. 열리면 아이콘이 돈다.
- 목록: `<ul class="isg-menu isg-float" role="listbox" aria-label="이름">` 안에 `<li class="isg-menu__opt" role="option" aria-selected>`. 각 줄 앞의 `check` 아이콘(`isg-icon isg-icon--sm`)은 고른 줄에서만 보인다. 목록 폭은 트리거 폭과 200px 중 큰 쪽이다.
- 트리거는 테두리 없이 `--control-bg` 로 채우고 모서리는 `radius-12` 다. 호버하면 `fill-hover` 다. 눌린 동안 살짝 줄어든다. 열린 목록은 `surface-float` 면이다.
- 목록 위 필터 줄에서는 `FilterBar` 안에 둔다. 744 미만에서는 그 안의 트리거가 작게(36px) 보이고, 열린 목록은 줄 밖 맨 위 층에 띄운다.
- 트리거는 APG select-only combobox 다(button 역할은 `aria-activedescendant` 를 지원하지 않는다). 이름은 이름 · 값 두 span 을 `aria-labelledby` 로 잇는다.
- 키보드는 트리거에 포커스를 둔 채 `aria-activedescendant` 로 줄을 가리킨다. 그래서 줄마다 `id` 를 주고, 가리킨 줄에는 `data-active` 를 단다(`fill-hover` 바탕 + 안쪽 2px `focus-ring`).
- 값마다 게임 그림이 있으면(티어 구간: 트로피 구간은 트로피, 신화+ · 전설+ · 마스터+ 는 각 등급 I 단계 랭크 그림. 브롤러: 기본 핀, 희귀도 바탕 없이) 트리거의 값 span 앞에 `<img class="isg-select__img" alt="">`, 줄의 `check` 뒤 · 글자 앞에 `<img class="isg-menu__img" alt="">` 를 둔다. 20px 정사각 칸에 `object-fit: contain` 이라 비율이 다른 그림도 글자 줄이 맞는다. 이름은 글자가 맡는다(그림은 꾸밈). `isg-icon` 클래스를 쓰지 않는다(고르지 않은 줄의 `isg-icon` 은 숨는다). 그림이 없는 셀렉트(패치 · 역할 · 국가 등)는 그대로다. 그림이 있는 목록에서 값 하나만 그림이 없으면 그 줄은 빈 칸을 두지 않고 글자를 앞으로 당긴다.

## 언제 쓰나

- 데스크탑과 모바일이 같은 셀렉트를 쓴다. 모바일에서도 시트를 띄우지 않는다.
- 고르면 바로 반영한다. "적용하기" 버튼을 두지 않는다.
- 트리거에는 값만 보인다: "트로피 1,000+", "11월 11일 패치", "전체 역할". "티어 구간:" 같은 이름은 화면에 쓰지 않고 `isg-sr` 로만 준다.
- 목록 위의 필터 줄은 `FilterBar` 규칙을 따른다(한 줄, 넘치면 그 줄만 옆으로 민다, 순서는 티어 구간 → 역할 → 패치). 트리거는 글자 폭이다.

## 목록 위치

- 기본은 트리거 왼쪽 끝에 맞춘다.
- 왼쪽에 맞추면 목록이 내용 오른쪽 끝을 넘을 때는 틀에 `data-align="end"` 를 달아 트리거 오른쪽 끝에 맞춘다. 열 때 재서 정한다. 360 폭에서 두 번째 셀렉트가 이 경우다.

## 상태

- 고른 줄은 굵게 쓰고 `check` 를 보인다. 노랑이나 색 채움으로 표시하지 않는다.
- 줄의 게임 그림은 고른 줄 · 아닌 줄 모두 보인다. 그림을 불러오지 못하면 `img` 를 빼고 글자만 남긴다.
- 트리거 높이는 모든 폭에서 `control-h`(44px)다. 목록 줄 높이도 `control-h` 이상이다.
- 목록이 360px 을 넘으면 목록 안에서만 스크롤한다.
- 앱(`data-platform`)은 줄이 안드로이드 48px · iOS 44px 이고 목록은 400px 까지다. 여덟 줄까지는 밀지 않고 다 보인다. 더 긴 목록에는 `data-long` 을 달아 일곱 줄 반을 보인다.
