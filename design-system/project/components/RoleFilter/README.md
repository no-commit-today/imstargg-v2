# RoleFilter

역할별 승률과 전투 수를 담은 토글 칸 묶음이다. 칸을 누르면 아래 표에 그 역할 브롤러만 남는다.

## 언제 쓰나

- 역할마다 승률·전투 수를 함께 보일 때만 쓴다(플레이어의 브롤러 화면).
- 역할로 거르기만 할 때는 모든 폭에서 `Select` 를 쓴다.

## 넣는 것

- `<div class="isg-roles" role="radiogroup" aria-label="역할">` 안에 칸 8개를 둔다. 순서는 역할 순서 하나로 정해 둔다: 전체 · 탱커 · 대미지 딜러 · 어쌔신 · 저격수 · 투척수 · 컨트롤러 · 서포터(`Select` 의 역할 목록과 같다).
- 칸은 `<button class="isg-roles__cell" role="radio" aria-checked>` 이고, 안에 다음을 넣는다:
  - `<img class="isg-roles__icon" alt="">`: 역할 아이콘 24px(Game 자산 묶음의 `icon_class_*.svg`). 전체 칸에는 없다. 검은 한 가지 잉크 그림이라 어두운 테마와 고른 칸에서는 뒤집어 보인다(`--mark-filter`).
  - `.isg-roles__name`: 역할 이름(`label` 스타일).
  - `.isg-roles__wr`: 승률 숫자(1024 미만 `metric-xs`, 이상 `metric-sm`). 전투가 0이면 "–".
  - `.isg-roles__n`: "238전투"(`caption`, `ink-3`).

## 모양

- 1024 미만은 4열 두 줄, 1024 이상은 8칸 한 줄이다.
- 루트에 `data-shape="mobile|desktop"` 을 달면 그 모양으로 고정된다.

## 상태

- 칸은 테두리 없이 `--control-bg` 로 채우고 모서리는 `radius-12` 다. 호버하면 `fill-hover` 다.
- 고른 칸은 `ink` 채움이고 안의 글자는 모두 `on-ink` 다. 칸은 하나만 고른다(화살표 키로 옮긴다).
- 다시 받는 중(시즌 등 조건을 바꿔 같은 통계를 받는 동안)에는 루트에 `aria-busy="true"` 를 단다. 고르지 않은 칸의 승률 · 전투 수가 `ink-3` 로 바뀐다. 아래 표(`DataTable`)와 같이 0.15초 뒤에 바뀌고 풀리면 바로 돌아간다. 고른 칸은 `on-ink` 그대로다(대비를 지킨다).
- 승률에 색을 넣지 않는다. 역할에도 색이 없다.
- 게임 그림을 불러오지 못하면(onError) `img` 를 빼고 자리만 남긴다. 깨진 그림 표시를 남기지 않는다.
