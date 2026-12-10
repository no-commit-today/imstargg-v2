# SegmentedControl

둘이나 셋 중 하나만 고르는 칸 묶음이다. 예: 전투 유형 트로피전·경쟁전.

## 넣는 것

- `<div class="isg-seg" role="radiogroup" aria-label="…">` 안에 `<button class="isg-seg__opt" role="radio" aria-checked="true|false">`.
- 각 칸의 글자는 짧은 명사 하나다.
- 1024 미만에서 줄 폭을 채우고 칸을 똑같이 나누려면 `isg-seg--fill` 을 더한다(클럽 · 플레이어 브롤러 탭의 모바일 세그먼트).

## 언제 쓰나

- 고를 것이 2–3개이고, 바꾸면 바로 아래 내용이 바뀔 때 쓴다.
- 4개 이상이면 `FilterChip` 을 쓴다(칩도 하나만 고른다). 긴 목록은 `Select` 를 쓴다.

## 상태

- 묶음은 테두리 없이 `--control-bg` 로 채운 트랙이고 칸 사이 선이 없다. 모서리는 `radius-12` 다.
- 고른 칸은 `ink` 채움에 `on-ink` 글자다. 나머지는 `ink-2` 글자다.
- 호버하면 `fill-hover` 바탕이 된다.
- 칸 높이는 `control-h`(44px)다. 1024 미만에서도 줄이지 않는다.

## 하지 말 것

- 노랑으로 고른 칸을 칠하지 않는다.
- 페이지 이동에는 쓰지 않는다. 주소가 바뀌면 `Tabs` 를 쓴다.
