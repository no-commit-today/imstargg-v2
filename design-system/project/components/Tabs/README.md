# Tabs

같은 대상의 다른 보기로 옮기는 페이지 탭이다. 예: 플레이어의 배틀 · 브롤러, 랭킹의 플레이어 · 클럽 · 브롤러별.

## 넣는 것

- `<nav class="isg-tabs" aria-label="…">` 안에 `<a class="isg-tabs__tab" href>`. 탭마다 주소가 있어 새로 고쳐도 같은 탭이 열린다.
- 현재 탭에는 `aria-current="page"` 를 단다.
- 개수 같은 덧붙임은 `<span class="isg-tabs__count">107/108</span>` 으로 넣는다(`ink-3`).

## 언제 쓰나

- 탭은 2–4개다. 탭 이름은 짧은 명사다.
- 주소가 바뀌지 않는 보기 전환은 `SegmentedControl` 을 쓴다.

## 상태

- 현재 탭은 `ink` 글자에 `ink` 3px 밑줄이다. 나머지는 `ink-2` 글자다.
- 글자 굵기는 모든 탭이 같다(바꿀 때 폭이 흔들리지 않는다).
- 탭 높이는 `control-h`(44px)다.
