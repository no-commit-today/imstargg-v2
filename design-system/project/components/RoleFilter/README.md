# RoleFilter

역할별 승률과 전투 수를 담은 토글 칸 묶음이다. 칸을 누르면 아래 표에 그 역할 브롤러만 남는다.

## 넣는 것

- `<div class="isg-roles" role="radiogroup" aria-label="역할">` 안에 칸 8개를 둔다. 전체, 그다음 역할 7개(서비스의 역할 순서).
- 칸은 `<button class="isg-roles__cell" role="radio" aria-checked>` 이고, 안에 다음을 넣는다:
  - `<img class="isg-roles__icon" alt="">`: 게임의 역할 그림 24px. 전체 칸에는 없다.
  - `.isg-roles__name`: 역할 이름(`label` 스타일).
  - `.isg-roles__wr`: 승률 숫자(`metric-sm`). 전투가 0이면 "–".
  - `.isg-roles__n`: "238전투"(`caption`, `ink-3`).

## 모양

- 1024 미만은 4열 두 줄, 1024 이상은 8칸 한 줄이다.
- 루트에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.

## 상태

- 고른 칸은 `ink` 채움이고 안의 글자는 모두 `on-ink` 다. 칸은 하나만 고른다(화살표 키로 옮긴다).
- 승률에 색을 넣지 않는다. 역할에도 색이 없다.
- 게임 그림을 불러오지 못하면(onError) `img` 를 빼고 자리만 남긴다. 깨진 그림 표시를 남기지 않는다.
