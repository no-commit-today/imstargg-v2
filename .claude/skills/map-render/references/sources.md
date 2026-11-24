# 입력과 검증 근거

공개 CSV의 `locations.Map`으로 `maps.Data` 행을 찾는다. `tiles`의 기능과 모드별 표식, 맵별 `map_spawn_points`, `MetaData`의 좌표를 함께 확인한다. `LocationTheme`와 대형 맵의 `TileThemeData`는 외형을 판단하는 근거다. 맵에서 쓰인 글자 하나가 여러 모드에서 다른 역할을 할 수 있다. [70.648 공개 원본](https://github.com/tailsjs/brawl-stars-assets/tree/437af4bf141583719a77f4fc83d8763154191484/70.648/csv_logic) · [모드별 지도 기호의 공개 구현](https://github.com/Banaanae/BetterMapMaker/blob/main/table.js#L707-L762)

Brawlify는 프로그램을 통한 파일 다운로드를 허용한다. 기존 PNG의 장식·그림은 렌더러에 넣지 않는다. BrawlHub는 자동·대량 다운로드를 금지한다. 나무위키 등에서 이미지의 원출처가 Brawlify이면 독립 대조로 기록할 수 없다. 사용자가 제공한 게임 화면과 공식 모드 설명으로 보완한다. 기능을 설명하는 패치 노트만으로 특정 맵의 좌표를 확정하지 않는다. [Brawlify CDN 안내](https://github.com/Brawlify/CDN#notice) · [BrawlHub 약관](https://brawlhub.gg/terms/) · [Supercell 팬 콘텐츠 정책](https://supercell.com/en/fan-content-policy/)

## 근거의 순서

타일 세트의 그림은 다음 순서로 근거를 삼는다.

1. 게임 화면.
2. 게임 타일 폴더에 있는 그림.
3. 같은 테마로 확인된 Brawlify.

앞의 근거가 있으면 뒤의 것으로 바꾸지 않는다. 시험판과 나란히 놓고 요소마다 대조한다.

## 참고 출처

2026-11-24에 확인한 내용이다. 배치와 요소는 게임 데이터가 우선이다. 그림을 싣는 사이트는 눈으로 대조하는 데만 쓰고, 그 픽셀을 결과물에 넣지 않는다.

| 출처 | 얻는 것 | 독립 근거 | 주의 |
|---|---|---|---|
| [게임 CSV](https://github.com/tailsjs/brawl-stars-assets) | 맵 격자, 타일 기능, 모드 설정, 맵별 테마, 테마별 타일 세트와 미리보기 바닥색. 새 버전에서 테마가 바뀐 맵은 이전 매니페스트와 견줘 찾는다 | 1차 근거 | 공개 시점 이후의 변경은 없다. 버전과 커밋을 고정해 쓴다 |
| 게임의 이벤트 정보 화면 | 현재 버전의 실제 모습. 경기장 밖 영역, 목표물의 모양, 요소의 생김새 | 예 (`game-screen`) | 사용자가 준 화면만 쓴다. 로테이션에 있는 맵만 볼 수 있고, 시즌 테마가 입혀져 있을 수 있다. 정보 창의 배경은 `#0f5de4`다. 21×33 맵의 경기장 밖은 칠해지지 않아 이 색이 비친다 |
| [BetterMapMaker](https://github.com/Banaanae/BetterMapMaker) | 모드별 지도 기호의 해석, 테마별 타일 그림 폴더 | 예 (기호 해석) | GPL-3.0 편집기다. 타일 그림은 게임의 것이므로 생김새를 보는 데만 쓴다. 테마 폴더는 `location_themes.csv`의 `TileSetPrefix`와 짝이다. 폴더에 그림이 없으면 Default로 대신 그리므로 근거가 아니다 |
| [Brawlify CDN](https://github.com/Brawlify/CDN) | 이벤트 id 별 맵 PNG | 아니오 (`brawlify`) | 직접 그린 그림이다. 테마가 옛것으로 남아 있고(15001333, 15000990), 배치가 게임과 다른 맵이 있다(15001383의 핫존, 15001323은 다른 맵) |
| [Brawl Stars Wiki (Fandom)](https://brawlstars.fandom.com/wiki/Brawl_Stars_Wiki) | 맵 문서와 `{맵 이름}-Map.png`. API로 파일 목록과 수정일을 볼 수 있다 | 아니오 | 확인한 그림(Bottom Two)이 Brawlify와 같았다. 이미지 주소는 봇 확인에 막힌다. 이미지를 받지 않는다 |
| [SeeMeta](https://seemeta.com/ko/brawl-stars/maps) | 랭크전·트로피전 맵 목록과 맵 그림 | 아니오 | 확인한 그림(Stroke of Luck)이 Brawlify와 같은 옛 테마였다. 이용 조건을 적은 페이지가 없다. 어떤 맵이 지금 쓰이는지 보는 데 쓴다 |
| [BrawlHub](https://brawlhub.gg/) | 맵별 문서와 그림 | 맵마다 확인 | 약관이 자동·대량 다운로드를 금지한다. 화면에서 눈으로만 대조한다 |
| [Supercell 팬 콘텐츠 정책](https://supercell.com/en/fan-content-policy/) | 게임 자료를 쓰는 조건 | 해당 없음 | 결과물이 따라야 할 기준이다 |

## 맵별 근거 파일

`--checks`는 선택 사항이다. 각 행에는 이벤트와 모드 ID, 정확히 확인한 게임 버전, UTF-8로 행을 줄바꿈 하나씩 이어 붙인 격자의 SHA-256, 출처와 확인 범위, 미해결 사항을 기록한다. 같은 버전의 격자와 모드에만 적용된다. 시각 자료의 출처는 처음 게시한 쪽으로 기록한다. 사용자가 제공한 게임 화면은 `origin`에 `game-screen`, `reference`에 다시 찾을 수 있는 파일명 또는 그 해시를 사용한다. Brawlify 계열 자료에는 `brawlify`, 공개 게임 데이터에는 `game-csv`를 사용한다. Fandom(`fandom.com`, `wikia.nocookie.net`)과 SeeMeta(`seemeta.com`)는 출처로 적어도 독립 근거로 세지 않고 Brawlify 계열로 본다.

```json
[
  {
    "id": 15000852,
    "modeId": 45,
    "version": "70.648",
    "gridHash": "00eaf630b66e571daf1fe2bd27535241c200c5bf0a4a16ffd892ad5bdf4c95d3",
    "sources": [
      {"origin":"brawlify","reference":"https://cdn.brawlify.com/maps/regular/15000852.png"},
      {"origin":"brawlhub","reference":"https://brawlhub.gg/resources/maps/bouncy-bowl/"}
    ],
    "scope": "양쪽 골라인과 중앙 (10,16)의 퍽을 육안 대조",
    "unresolved": []
  }
]
```

잼 그랩·브롤볼·녹아웃·하이스트·핫존·바운티·일반 솔로 및 듀오 쇼다운 이외의 모드는 맵별 독립 근거가 필요하다. `unresolved`에는 남은 쟁점을 넣는다. 표본 맵의 검증을 같은 모드 전체에 적용할 수 없다. 판독기 자체가 탐지한 새 기호나 모드 이슈는 출처가 있어도 검토 상태를 유지한다.

## 70.648 모드별 판독

- **5대5 브롤볼.** 모드 설정에는 `MultiLaserBall` 한 개가 있다. 서비스의 60×60 맵 9개 모두 중앙 네 칸에 공 기호 `8`이 없고, 정렬한 1860×1860 참고 그림에서는 두 중앙 열 사이에 공을 그렸다. 골대는 테마가 아니라 모드로 고른다. 검증한 격자에서만 `placement: preview-anchor`와 칸 단위 그리기 보정을 쓴다. 이 좌표로 실제 경기의 시작 칸을 판정할 수 없다. [게임 모드 설정](https://github.com/tailsjs/brawl-stars-assets/blob/437af4bf141583719a77f4fc83d8763154191484/70.648/csv_logic/game_mode_variations.csv) · [검증한 격자](center-anchors.json)
- **바스켓 브롤.** 21×33 Rooftop 맵 11개에서 같은 좌우 점선과 골대 도식을 확인했다. Ball Hog의 두 지도 대조 기록에서도 양쪽 반원과 골대가 보인다. 골대는 경기 중 움직인다. `placement: court-marking`은 각 변 중앙을 도식의 기준점으로 삼고, 골대의 실제 시작 위치는 검토 항목으로 남긴다. [득점선 게임 설명](https://github.com/tailsjs/brawl-stars-assets/blob/437af4bf141583719a77f4fc83d8763154191484/70.648/localization/texts.csv) · [Ball Hog 참고 그림](https://cdn.brawlify.com/maps/regular/15000384.png)
- **선물 훔치기와 페이로드.** 팀마다 선물 기지 또는 수레가 하나씩 있다. 원본 격자에서 한 목표물이 한 팀의 출발점 모두와 가깝고 다른 목표물은 상대 팀 쪽에 있을 때만 팀 색을 붙인다. 11개 선물 맵과 16개 수레 맵이 이 조건을 충족했다. [게임 모드 설명](https://github.com/tailsjs/brawl-stars-assets/blob/437af4bf141583719a77f4fc83d8763154191484/70.648/localization/texts.csv)
- **트로피 탈출.** 편집기의 트로피 탈출 규칙에서 `8`은 트로피를 가지고 탈출하는 포털이다. 4개 격자에 총 8개가 있고 Bounce Bazaar의 좌표는 (16, 27), (40, 29)다. 각 격자의 `g` 10곳은 전용 스폰 표에서 대상을 확인할 수 없어 개별 검토 대상으로 남긴다. [모드별 기호 처리](https://github.com/Banaanae/BetterMapMaker/blob/main/table.js#L728-L756)
- **발리 브롤과 페인트 브롤.** 모드 설정의 `ModeHasSecondaryRespawnPoints`가 켜져 있고 공개 편집기도 `6`과 `7`을 팀별 부활점으로 구분한다. 초기 출발점 `1`·`2`와 부활점을 모두 그린다. 페인트 브롤 8개 맵의 `MetaData.c`는 물과 벽을 포함해 팀 쪽 행 전체를 덮는다. 3,738개 좌표를 메타데이터에 보존하고, 실제 시작 시 칠해지는 칸에 대한 검토 이슈를 남긴다. [출발점과 부활점](https://github.com/Banaanae/BetterMapMaker/blob/main/table.js#L698-L715) · [페인트 브롤 공식 소개](https://supercell.com/en/games/brawlstars/blog/game-updates/patch-notes-classic-brawl-update)
