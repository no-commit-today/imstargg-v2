# BrawlerAvatar

브롤러 얼굴 자리다. 희귀도 색을 배경에 깔고 서비스가 저장한 얼굴 그림을 얹는다. 플레이어 아이콘과 클럽 배지도 같은 자리 규칙을 쓴다.

## 넣는 것

- `<span class="isg-avatar isg-avatar--24|64" data-rarity="…">` 다. 수식어가 없으면 기본 크기다: 1024 미만 32px(`avatar-32`), 이상 36px(`avatar-36`). 크기는 칸의 높이다.
- `data-rarity` 가 있으면 브롤러 초상 칸이다. 높이는 크기 그대로고 폭은 초상 그림의 비율(1000×617)로 넓다: 24 → 39, 32 → 52, 36 → 58, 64 → 104px.
- 안에는 `<img class="isg-avatar__img" alt="브롤러 이름">` 를 넣는다.
- 그림 주소가 없으면 `<span class="isg-avatar__initial" aria-hidden="true">첫 글자</span>` 만 넣고, 루트에 `role="img" aria-label="이름"` 을 단다. 첫 글자는 `badge`(기본 크기 14px, 24px 칸 12px, 64px 칸 24px)다.
- 그림 주소가 있어도 첫 글자를 `img` 아래에 먼저 깐다. 그림이 든 동안 첫 글자는 보이지 않는다(초상은 바탕이 투명하고 칸을 다 덮지 않아, 그대로 두면 글자와 울트라의 원판이 그림 옆으로 비친다). 그림을 불러오지 못하면(onError) `img` 를 빼서 첫 글자가 드러나게 한다. 깨진 그림 표시를 남기지 않는다. 클럽 배지는 실패하면 고정 클럽 그림으로 바꾼다.
- `data-rarity` 값은 서비스의 희귀도와 이렇게 맞춘다:

  | 서비스 값 | `data-rarity` |
  |---|---|
  | STARTING_BRAWLER | `starting` |
  | RARE | `rare` |
  | SUPER_RARE | `super-rare` |
  | EPIC | `epic` |
  | MYTHIC | `mythic` |
  | LEGENDARY | `legendary` |
  | ULTRA_LEGENDARY | `ultra` |

- 울트라 전설은 첫 자식으로 `<span class="isg-ultra" aria-hidden="true"></span>` 를 넣는다. 안에 아무것도 넣지 않는다.
  - 그 안에 칸 `<i style="--c:열;--r:행"></i>` 을 왼쪽 위부터 반복한다. 열·행은 0부터 센다.
  - 64px 칸은 6열×5행(30칸), 24px·기본 크기 칸은 4열×3행(12칸)이다. 칸은 소비하는 쪽(React 등)이 반복해 그린다. CSS 만으로는 칸마다 다른 시각을 줄 수 없다.
- 플레이어 아이콘·클럽 배지는 `isg-avatar--neutral` 이다. `data-rarity` 를 달지 않고, 칸은 정사각이다.
  - 그림이 없으면 플레이어는 이름 첫 글자, 클럽은 고정 클럽 그림이다. 미리보기는 `shield` 아이콘으로 자리를 표시한다.
- 셋을 나란히 둘 때는 `<span class="isg-avatar-group">` 으로 묶고, 옆에 이름을 쉼표로 이어 쓴다. 저마다 상세로 가는 링크여야 하면 묶지 않고 DataTable 의 `isg-table__members` 를 쓴다.

## 핀

- 행에 덧붙는 브롤러 묶음은 초상 대신 핀이다: 브롤러 표의 상대하기 어려운 브롤러, 이벤트 상세의 함께하면 좋은 브롤러, 전투 행의 팀원·상대·밴.
- 행이나 화면의 주인 브롤러(표 행, 상세 머리, 조합의 짝, 랭킹·검색 결과)는 초상이다.
- 마크업은 `<span class="isg-avatar isg-avatar--24 isg-avatar--pin"><img class="isg-avatar__img" alt="불"></span>` 다. 크기는 `avatar-24`(묶음)와 기본(수식어 없음: 32·36px) 둘이다. `data-rarity` 는 달지 않는다.
- 바탕과 모서리가 없는 정사각 칸이다.
- 그림이 없으면 `img` 대신 `<span class="isg-avatar__initial" aria-hidden="true">불</span>` 을 넣고 루트에 `role="img" aria-label="불"` 을 단다. `line` 원 테두리 안에 첫 글자(`ink-2`)가 보인다. 그림이 빠졌는지는 `:has(> .isg-avatar__img)` 로 가린다.
- 셋을 나란히 둘 때도 `isg-avatar-group` 이다.

## 규칙

- 크기는 `avatar-24`(묶음·검색 결과), 기본(표 행·정보 창 머리: 1024 미만 `avatar-32`, 이상 `avatar-36`), `avatar-64`(크게 보이는 자리) 셋이다. 모서리는 각각 `radius-4`·`radius-6`·`radius-8` 이다. 브롤러 상세의 머리는 얼굴 칸이 아니라 `BrawlerHero` 다.
- 초상은 자르지 않는다. 그림은 어느 칸에서도 비율 그대로 다 보이고(`object-fit: contain`), 남는 자리는 칸의 바탕이다.
  - 초상 그림은 대부분 1000×617 이다. 비율이 다른 그림(콜트 640×427)은 칸 양옆이 희귀도 바탕으로 조금 남는다.
  - 초상 칸의 폭은 `--portrait-ratio`(1000 ÷ 617)로 계산하고 정수 px 로 맞춘다. `round()` 를 모르는 브라우저에서는 소수 폭(51.86px 등)이다. 칸을 정사각이나 4:3 으로 고정해 그림을 꽉 채우지 않는다.
  - 초상 칸은 정사각 칸보다 20px 안팎 넓다. 360 폭 표에서는 이름 칸이 그만큼 줄어, 긴 이름과 역할이 말줄임된다(`DataTable`).
- 첫 글자는 `on-rarity-*` 색이다. 울트라의 첫 글자는 `rarity-ultra-00` 원판 위에 둔다. 원판의 지름은 칸 높이의 72% 다.
- 울트라의 물결은 끝없이 되풀이되는 그림 한 장이다(높이에 9칸, 정사각, 오른쪽 아래에 맞춤). 초상 크기가 달라도 게임 카드와 같은 비율이다. 요소 · 스크립트 · CSS 움직임이 없어 한 화면에 울트라가 여럿이어도 스타일과 레이아웃을 다시 계산하지 않는다.
- 움직임을 줄이면 대각선 무지개 한 순간에 멈춘 그림을 쓴다.
- 미리보기의 초상과 핀은 서비스 CDN 의 실제 그림이다(자산 묶음 Samples). 제품 화면은 서비스가 주는 그림 주소를 쓴다.
- 그림이 없는 핀은 첫 글자를 담은 원이고 테두리는 `line-control` 이다.
