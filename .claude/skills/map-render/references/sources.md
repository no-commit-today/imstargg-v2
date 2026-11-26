# 데이터의 출처와 형식

## 게임 데이터

공개 리포 [tailsjs/brawl-stars-assets](https://github.com/tailsjs/brawl-stars-assets)의 커밋 하나를 고정해 받는다. 지금 기준은 70.648, 커밋 [`437af4bf141583719a77f4fc83d8763154191484`](https://github.com/tailsjs/brawl-stars-assets/tree/437af4bf141583719a77f4fc83d8763154191484/70.648)다. `get_data.py`가 받는 파일은 다음과 같다.

| 파일 | 리포의 자리(`{버전}/` 아래) | 쓰는 것 |
|---|---|---|
| `locations.csv` | `csv_logic/` | 이벤트의 모드·테마·맵 키·이름의 `TID`·비활성 여부. 이벤트 ID는 `Name`이 빈 행을 빼고 센 순서에 15000000을 더한 값이다 |
| `maps.csv` | `csv_logic/` | 맵 격자, 좌표 정보(`MetaData`), 대형 쇼다운의 영역 격자(`{맵 키}_TileThemeData`) |
| `location_themes.csv` | `csv_logic/` | 테마의 타일 세트 접두어, 미리보기 바닥색, 골대·공·젬 구멍·금고의 그림 이름 |
| `tiles.csv` | `csv_logic/` | 기호의 기능과 그림의 바탕 이름 |
| `game_mode_variations.csv` | `csv_logic/` | 모드 번호, 팀 수와 크기 |
| `map_spawn_points.csv` | `csv_logic/` | 받아서 해시만 확인한다. 지금 그림에는 쓰지 않는다 |
| `level.sc` | `sc/` | 타일 그림 |
| `texts.csv`, `texts_patch.csv` | `localization/` | 영어 이름. 서비스의 맵 이름과 대조한다. `texts_patch.csv`가 앞선다 |
| `fingerprint.json` | 바로 아래 | 게임이 적어 둔 파일별 SHA-1 |

- **한국어 이름.** 같은 커밋의 `{버전}/localization/kr.csv`에 있다. `get_data.py`는 받지 않는다. 새 이벤트를 등록할 때만 그 이벤트의 `TID`로 찾는다.
- **출처 기록.** `provenance.json`에 커밋, 게임 버전, 파일마다 주소·git blob·sha256·SHA-1 대조 결과를 적는다. `make_maps.py`는 sha256이 다르면 멈춘다.
- **SHA-1 대조와 CRLF.** 공개 리포는 일부 CSV의 줄끝을 LF로 바꿔 올린다. 70.648에서 `locations`·`maps`·`game_mode_variations`·`texts`·`texts_patch`는 줄끝을 CRLF로 바꿔야 맞고(`crlf`), 나머지는 그대로 맞는다(`raw`). 어느 쪽으로도 맞지 않으면(`none`) 받기를 멈춘다. 목록에 없는 파일은 `absent`다.
- **늦음.** 공개 데이터는 게임보다 늦을 수 있고, 66.306.1 이후의 서버 패치는 얻을 수 없다. 그 사이의 차이는 받아들인다.
- 글자 하나가 모드마다 다른 뜻일 수 있다. 모드별 해석은 `scene.py`에 있고, [BetterMapMaker의 표](https://github.com/Banaanae/BetterMapMaker/blob/main/table.js#L707-L762)도 참고한다.
- 기능을 설명하는 패치 노트만으로 특정 맵의 좌표를 정하지 않는다.
- 받은 데이터는 경로로만 넘긴다. 데이터 폴더를 현재 폴더로 두고 인터프리터를 실행하지 않는다.

## level.sc 형식

58.279 이상의 SC2 v5 한 파일 형식만 읽는다. 57.325 이하의 SC1 형식은 멈춘다. 필드 이름은 [SupercellFlash](https://github.com/sc-workshop/SupercellFlash)의 `sc2_schemas`(MIT)를 따르고, 해독은 `sc2.py`가 표준 라이브러리로만 한다.

- **파일.** `SC`, 버전(리틀엔디언 4바이트, 5), 머리 길이(리틀엔디언 4바이트), 머리(flatbuffer), zstd로 묶은 본문 순이다. 본문은 공용 저장소 하나와, 머리의 `resources_offset` 자리부터 길이가 앞에 붙은 flatbuffer 여섯 개(내보내기 이름, 글상자, 모양, 무비클립, 수정자, 텍스처)다.
- **생략된 숫자는 0이다.** 모양·무비클립·행렬 은행의 번호 0도 실제 값이다. 무비클립의 프레임 요소 시작 자리만 기본값이 0xFFFFFFFF(없음)다.
- **정밀도.** 짧은 행렬의 이동은 20, 크기는 1024로 나눈다(머리 값 2와 3). 다른 값이면 멈춘다.
- **모양.** 명령마다 텍스처 번호와 꼭짓점 수가 있다. 꼭짓점은 좌표(실수 둘)와 텍스처 좌표(0~65535 정수 둘)다. 4점이 넘으면 삼각형 띠다.
- **무비클립.** 프레임마다 요소 수가 있고 요소는 (자식, 행렬, 색) 번호 셋이다. 행렬·색의 0xFFFF는 없음이다. 색은 곱하기 RGBA와 더하기 RGB의 7바이트다. 자식마다 섞기 번호가 있다: 0 보통, 3 곱하기, 8 더하기.
- **텍스처.** KTX 1.1이고 ASTC 6×6이다(`glInternalFormat` 0x93B4). 70.648은 1024×1774이며 알파가 곱해져 있다. 1칸은 20단위이고 아틀라스에서 20px이다. macOS `sips`로 PNG로 바꾼다. `sips`가 버전마다 다른 색 프로필을 붙이므로 프로필은 무시하고 화소 값만 쓴다.
- **멈추는 경우.** 텍스처가 하나가 아님, 명령의 텍스처 번호가 벗어남, 수정자(마스크)가 있음, 프레임이 압축돼 있음, 섞기 번호가 0·3·8이 아님, 무비클립에 모르는 필드가 있거나 필드 4가 1이 아님, 행렬 은행에 긴 행렬과 짧은 행렬이 함께 있음, 같은 종류나 다른 종류 사이에 겹친 id, 같은 내보내기 이름, 머리의 개수와 실제 개수가 다름.
- **70.648의 값.** 모양 1931, 무비클립 3486, 내보내기 3479, 섞기 0·3·8이 3622·1432·13, 꼭짓점 4·5·6·8점이 1929·2·18·14, 은행 하나(짧은 행렬 1182, 색 232), 글상자 3, 본문 뒤에 남는 2바이트. 어느 프레임에서도 아무것도 그리지 않는 이름은 `katanakingdomnn_water_tile_c124_1` 하나다.

## 게임 화면의 보관

- 사용자가 준 화면만 쓴다. `.assets/` 아래에 두고 커밋하지 않는다. `references/screens.json`에는 경로·해시·숫자만 있다.
- **지우지 않는다.** 화면이 없거나 sha256이 다르면 화면 대조가 실패하고, 그러면 아무 맵도 올릴 수 없다. 지금 목록의 무손실 화면은 `2026-11-24-map-audit/screens2/15.png`~`27.png`(2556×1179)다. 손실 화면 1~14는 `2026-11-24-map-audit/screens/`에 있고 보조로만 본다.
- **옛 입력도 지우지 않는다.** 화면은 찍은 버전의 데이터로 그려 견준다. 그 버전의 데이터 폴더(`.assets/map-render-data/`)와 `decode-expected.json`의 항목이 있어야 한다. `test_live_data.py`도 70.648 데이터를 쓴다. 해독 결과(`.assets/map-render-cache/`)는 다시 만들 수 있다.
- 화면과 옛 데이터는 다시 얻지 못할 수 있다. 리포 밖의 개인 보관소에도 백업한다. 어디에 둘지는 사용자가 정한다.
- 시즌 테마가 입혀져 있을 수 있다. 화면의 게임 버전과 촬영 날짜를 함께 적는다.

## Supercell 팬 콘텐츠 정책

맵 이미지에는 게임의 타일 그림이 들어 있다. 서비스에서 쓰려면 [Supercell 팬 콘텐츠 정책](https://supercell.com/en/fan-content-policy/)의 고지와 사용 조건을 확인해야 한다. 우리 사이트에 걸리는 조항은 `.claude/skills/asset-collect/references/source-terms.md` 2장에 정리돼 있다(2023-09-27 판).

- **확인이 필요하다.** 그 문서 3장의 맵 이미지 판단은 Brawlify의 이미지를 쓰는 경우다. 게임 파일의 그림을 직접 합성해 쓰는 지금 방식은 따로 판단하지 않았다.
- 게임에 아직 나오지 않은 이벤트의 이미지를 올리지 않는다. 게임 데이터에는 출시 전 행이 들어 있을 수 있다.

## 참고 출처

2026-11-24에 확인한 내용이다. 배치·테마·그림은 게임 데이터가 앞선다. 다른 사이트의 그림은 눈으로 견줄 때만 보고, 이미지에 쓰지 않는다. 눈으로 견줄 참고 PNG를 받는 일은 `asset-collect` 스킬의 출처와 조건을 따른다. 서비스에 올리는 맵 이미지는 이 스킬로만 만든다.

| 출처 | 얻는 것 | 주의 |
|---|---|---|
| 게임의 이벤트 정보 화면 | 현재 버전의 실제 모습 | 위 "게임 화면의 보관". 로테이션에 있는 맵만 볼 수 있다. 정보 창의 배경은 `#0f5de4`, 경기장 둘레의 테두리는 (11, 75, 190)이다 |
| [BetterMapMaker](https://github.com/Banaanae/BetterMapMaker) | 모드별 지도 기호의 해석 | GPL-3.0 편집기다. 타일 그림은 `level.sc`에서 얻으므로 여기 것을 쓰지 않는다 |
| [Brawlify CDN](https://github.com/Brawlify/CDN) | 이벤트 ID별 맵 PNG | 프로그램으로 받는 것을 허용한다([안내](https://github.com/Brawlify/CDN#notice)). 따로 그린 그림이다. 테마가 옛것인 맵(15001333, 15000990)과 배치가 다른 맵(15001383의 핫존, 다른 맵인 15001323)이 있다 |
| [Brawl Stars Wiki (Fandom)](https://brawlstars.fandom.com/wiki/Brawl_Stars_Wiki) | 맵 문서와 `{맵 이름}-Map.png` | 확인한 그림(Bottom Two)이 Brawlify와 같았다. 이미지 주소는 봇 확인에 막힌다. 이미지를 받지 않는다 |
| [SeeMeta](https://seemeta.com/ko/brawl-stars/maps) | 랭크전·트로피전 맵 목록과 맵 그림 | 확인한 그림(Stroke of Luck)이 Brawlify와 같은 옛 테마였다. 이용 조건을 적은 페이지가 없다. 어떤 맵이 지금 쓰이는지 보는 데 쓴다 |
| [BrawlHub](https://brawlhub.gg/) | 맵별 문서와 그림 | [약관](https://brawlhub.gg/terms/)이 자동·대량 다운로드를 금지한다. 화면에서 눈으로만 본다 |
