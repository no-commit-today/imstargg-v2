# Button

동사 하나로 할 일을 거는 버튼이다. 주 버튼, 보조 버튼, 글자 버튼, 아이콘 버튼 네 가지가 있다.

## 넣는 것

- `<button class="isg-btn isg-btn--primary|--secondary|--text|--icon" type="button">`. 글자는 동사 하나다: "전적 갱신", "다시 시도", "더 보기", "적용하기", "초기화".
- 글자 앞에 아이콘을 둘 수 있다: lucide 20px, `class="isg-icon"`. 미리보기는 `refresh-cw`, `copy`, `arrow-down-up`, `loader-circle` 을 쓴다.
- 아이콘 버튼은 글자 없이 `aria-label` 을 반드시 단다("태그 복사", "정렬 방향 바꾸기"). 켜고 끄는 버튼은 `aria-pressed` 를 단다.
- 링크로 이동하는 버튼 모양은 `<a class="isg-btn …" href>` 로 쓴다.

## 언제 쓰나

- 주 버튼(`--primary`, `ink` 채움 + `on-ink`)은 화면당 하나다. 예: 플레이어 화면의 전적 갱신.
- 보조 버튼(`--secondary`, 테두리 없이 `--control-bg` 채움)은 "더 보기", "다시 시도"처럼 주 행동 다음의 행동에 쓴다.
- 글자 버튼(`--text`, `ink-2`)은 "초기화", "지우기"처럼 가벼운 행동에 쓴다.
- 조밀(`--dense`, 36px)은 데스크탑(1024 이상)의 표 안·필터 줄에만 쓴다. 1024 미만에서는 `--dense` 를 달아도 44px 로 그려진다(미디어 쿼리가 막는다).

## 상태

- 모서리는 `radius-12`, 조밀한 버튼은 `radius-8` 이다.
- 호버: 주 버튼은 `ink-2` 채움, 보조 버튼은 `fill-hover`, 글자·아이콘 버튼은 `surface-hover` 바탕.
- 비활성: `disabled` 를 달면 `surface-hover` 바탕에 `ink-3` 글자가 된다. 투명도로 흐리게 하지 않는다.
- 진행 중: `aria-busy="true"` 와 `aria-disabled="true"` 를 함께 단다. 채움은 그대로 두고 아이콘만 돈다(비활성 회색으로 바꾸면 멈춘 것처럼 보인다). 누름은 화면이 막는다. 움직임을 줄이면 아이콘이 멈춘다.
- 켜짐: 켜고 끄는 아이콘 버튼은 `aria-pressed="true"` 이면 아이콘을 채운다(`fill: currentColor`). 색만으로 켜짐을 보이지 않는다.
- 포커스: 2px `focus-ring` 실선을 2px 띄운다.

## 하지 말 것

- 모바일에서 `width: 100%` 로 늘리지 않는다. 버튼은 글자 폭이다.
- 노란 버튼을 만들지 않는다.
- 한 화면에 주 버튼을 둘 두지 않는다.
- 버튼 글자에 느낌표나 설명 문장을 쓰지 않는다.
