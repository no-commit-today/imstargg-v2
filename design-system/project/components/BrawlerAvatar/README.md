# BrawlerAvatar

브롤러 얼굴 자리다. 희귀도 색을 배경에 깔고 서비스가 저장한 얼굴 그림을 얹는다. 플레이어 아이콘과 클럽 배지도 같은 자리 규칙을 쓴다.

## 넣는 것

- `<span class="isg-avatar isg-avatar--24|64" data-rarity="…">` 다. 수식어가 없으면 36px 이다.
- 안에는 `<img class="isg-avatar__img" alt="브롤러 이름">` 를 넣는다.
- 그림 주소가 없으면 `<span class="isg-avatar__initial" aria-hidden="true">첫 글자</span>` 만 넣고, 루트에 `role="img" aria-label="이름"` 을 단다. 첫 글자는 `badge`(36px 얼굴 14px, 24px 얼굴 12px, 64px 얼굴 24px)다.
- 그림 주소가 있어도 첫 글자를 `img` 아래에 먼저 깐다. 그림을 불러오지 못하면(onError) `img` 를 빼서 첫 글자가 드러나게 한다. 깨진 그림 표시를 남기지 않는다. 클럽 배지는 실패하면 고정 클럽 그림으로 바꾼다.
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

- 울트라 전설은 첫 자식으로 `<span class="isg-ultra" aria-hidden="true" style="--cols:6;--rows:5">` 를 넣는다.
  - 그 안에 칸 `<i style="--c:열;--r:행"></i>` 을 왼쪽 위부터 반복한다. 열·행은 0부터 센다.
  - 64px 는 6열×5행(30칸), 24·36px 는 4열×3행(12칸)이다. 칸은 소비하는 쪽(React 등)이 반복해 그린다. CSS 만으로는 칸마다 다른 시각을 줄 수 없다.
- 플레이어 아이콘·클럽 배지는 `isg-avatar--neutral` 이다.
  - 그림이 없으면 플레이어는 이름 첫 글자, 클럽은 고정 클럽 그림이다. 미리보기는 `shield` 아이콘으로 자리를 표시한다.
- 셋을 나란히 둘 때는 `<span class="isg-avatar-group">` 으로 묶고, 옆에 이름을 쉼표로 이어 쓴다.

## 핀

- 행에 덧붙는 브롤러 묶음은 초상 대신 핀이다: 브롤러 표의 상대하기 어려운 브롤러, 이벤트 상세의 함께하면 좋은 브롤러, 전투 행의 팀원·상대·밴.
- 행이나 화면의 주인 브롤러(표 행, 상세 머리, 조합의 짝, 랭킹·검색 결과)는 초상이다.
- 마크업은 `<span class="isg-avatar isg-avatar--24 isg-avatar--pin"><img class="isg-avatar__img" alt="불"></span>` 다. 크기는 `avatar-24`(묶음)와 `avatar-36`(수식어 없음) 둘이다. `data-rarity` 는 달지 않는다.
- 바탕과 모서리가 없고, 그림은 칸 안에 비율 그대로(contain) 든다.
- 그림이 없으면 `img` 대신 `<span class="isg-avatar__initial" aria-hidden="true">불</span>` 을 넣고 루트에 `role="img" aria-label="불"` 을 단다. `line` 원 테두리 안에 첫 글자(`ink-2`)가 보인다. 그림이 빠졌는지는 `:has(> .isg-avatar__img)` 로 가린다.
- 셋을 나란히 둘 때도 `isg-avatar-group` 이다.

## 규칙

- 크기는 `avatar-24`(묶음·검색 결과), `avatar-36`(표 행), `avatar-64`(상세 머리) 셋이다. 모서리는 각각 `radius-4`·`radius-6`·`radius-8` 이다.
- 첫 글자는 `on-rarity-*` 색이다. 울트라의 첫 글자는 `rarity-ultra-00` 원판 위에 둔다.
- 울트라 칸은 `background-color` 만 움직이고, 크기·위치를 바꾸거나 `will-change` 를 쓰지 않는다. 한 화면에 울트라가 여럿이어도 레이아웃을 다시 계산하지 않는다.
- 울트라 칸은 4초(두 바퀴) 돈 뒤 대각선 무지개 한 순간에서 멈춘다. 움직임을 줄이면 처음부터 그 순간에 멈춰 있다.
- 게임 그림을 시스템에 싣지 않는다. 미리보기의 사람 모양은 자리표시다.
