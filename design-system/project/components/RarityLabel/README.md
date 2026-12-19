# RarityLabel

희귀도를 색 칸과 이름으로 보이는 표시다. 브롤러 상세 머리와 희귀도로 정렬한 목록에 쓴다.

## 넣는 것

- `<span class="isg-rarity" data-rarity="…">` 안에 `<span class="isg-rarity__swatch" aria-hidden="true">` 와 희귀도 이름을 넣는다. 이름은 기본·희귀·초희귀·영웅·신화·전설·울트라 전설이다.
- `data-rarity` 값은 `BrawlerAvatar` 와 같다.
- 울트라는 색 칸 안에 `<span class="isg-ultra" aria-hidden="true"></span>` 를 넣는다. 색 칸에는 두 줄만 보인다.

## 규칙

- 이름 글자는 `ink` 이고 면 위에 둔다. 희귀도 색 위에 글자를 얹지 않는다.
- 색 칸은 12×12, `radius-4` 다.
