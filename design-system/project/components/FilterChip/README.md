# FilterChip

목록을 좁히는 알약 모양 칩이다. 배틀 유형처럼 늘 펼쳐 보이는 선택지에 쓴다.

## 넣는 것

- 칩 묶음은 `<div class="isg-chips" role="radiogroup" aria-label="…">` 이다. 줄이 넘치면 다음 줄로 내려가고 가로로 스크롤하지 않는다.
- 묶음에서 하나만 고른다. 칩은 `<button class="isg-chip" role="radio" aria-checked="true|false">짧은 명사</button>` 다. 예: 전체 · 트로피전 · 경쟁전 · 친선 · 기타. 화살표 키로 옮긴다.
- 역할은 칩으로 두지 않는다. 모든 폭에서 `Select` 하나로 고른다(사람 결정 2026-12-03). 역할마다 숫자를 함께 보일 때는 `RoleFilter` 다.

## 언제 쓰나

- 배틀 유형처럼 4개 이상을 늘 보여 줄 때 쓴다. 2–3개면 `SegmentedControl` 을 쓴다.
- 펼쳐서 고르는 값(티어 구간, 패치, 역할, 모드, 이벤트)은 `Select` 를 쓴다. 칩을 눌러 시트를 여는 요약 칩은 쓰지 않는다.

## 상태

- 고른 칩(`aria-checked="true"`)은 `ink` 채움에 `on-ink` 글자다. 나머지는 테두리 없이 `--control-bg` 채움(바탕 위는 `fill-on-canvas`, 면 안은 `fill`)에 `ink-2` 글자다. 호버하면 `fill-hover` 가 된다.
- 칩 높이는 `control-h`(44px), 모서리는 `radius-pill` 이다. 좌우 안쪽은 1024 미만 `space-12`, 이상 `space-16` 이다(모양 변수 `--chip-pad`). 360 에서 배틀 유형 다섯 칩(전체 · 트로피전 · 경쟁전 · 친선 · 기타)이 한 줄에 든다(사람 선택 '방금 한 판까지', 2026-12-07).
