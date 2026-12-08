# 출처별 접근 방법

확인한 날짜는 2026-11-19 다. 주소나 응답 모양이 바뀌어 스크립트가 실패하면 여기 적힌 손 절차로 대신하고, 바뀐 점을 이 파일에 고쳐 적는다.

## 목차

1. 스크립트
2. 게임 CSV (BrawlAPI)
3. 우리 공개 API
4. 팬 키트
5. Brawlify CDN
6. 그 밖의 출처
7. 계획 파일과 결과물

## 1. 스크립트

`scripts/asset.py` 하나다. Python 표준 라이브러리만 쓴다. 결과는 JSON 으로 나온다. 종료 코드 3 은 "찾지 못함", 2 는 실패다. `plan` 과 `fetch --resume` 의 2 는 일부를 확인하지 못했거나 받지 못했다는 뜻일 수 있다. 그때는 결과 JSON 과 파일(계획 파일, `manifest.json`)이 나와 있다(7.3).

| 명령 | 하는 일 |
|---|---|
| `lookup brawler <id\|이름>` | 브롤러와 그 가젯·스타파워·하이퍼차지·버피의 id 와 이름 |
| `lookup card <id>` | 가젯·스타파워·하이퍼차지 하나 |
| `lookup event <id\|맵 이름>` | 이벤트의 맵 이름과 모드 |
| `lookup mode <modeId\|이름>` | 모드 이름과 아이콘 이름, 그 모드의 이벤트 id |
| `lookup gear <id\|이름>` | 기어 이름 |
| `registered brawlers` | 등록된 브롤러 목록(최신 id 부터) |
| `registered brawler <id>` | 등록된 브롤러 하나와 아이템, 비어 있는 이름 |
| `registered rotation` | 지금 로테이션의 이벤트와 비어 있는 이름 |
| `registered event <id>` | 등록된 이벤트 하나와 그 모드 |
| `registered events <맵 이름 일부>` | 등록된 이벤트를 맵 이름으로 찾는다 |
| `registered image <종류> <id>` | 우리 CDN 에 그 이미지가 이미 올라가 있는지 |
| `fankit [--q] [--type] [--brawler]` | 팬 키트 이미지 후보 |
| `brawlify <종류> <id>` | Brawlify CDN 주소와 파일이 있는지 |
| `plan <종류> --slug <slug> (--ids … \| --first … --last …)` | Brawlify 에서 id 로 받는 종류의 묶음 계획을 만든다(7.3) |
| `fetch <계획.json> [--dry-run] [--resume]` | 내려받고 `manifest.json` 을 쓴다. `--resume` 은 묶음을 이어 받는다(7.3) |

옵션은 `python3 .claude/skills/asset-collect/scripts/asset.py <명령> --help` 로 본다.

- `registered image`, `brawlify`, `plan`, 계획 파일의 `<종류>` 값은 7.1 의 `kind` 다. `brawlify` 와 `plan` 에는 폴더가 있는 종류만 쓴다(5장).
- 게임 CSV 와 팬 키트의 필터 목록은 시스템 임시 폴더의 `asset-collect-cache` 에 6시간 캐시한다. `--refresh` 로 다시 받는다.
- `fankit` 은 이미지만 보인다. `total` 은 영상 등을 포함한 수이고, 뺀 수가 `hiddenNonImages` 다.

## 2. 게임 CSV (BrawlAPI)

`https://api.brawlapi.com/v2/raw/{경로}` 가 게임의 CSV 를 JSON 으로 준다. 키가 필요 없다. 행의 `id` 가 공식 API 의 id 와 같다.

| 경로 | 행 | id 범위 |
|---|---|---|
| `csv_logic/characters` | 브롤러(그리고 소환물·적) | 16000000~ |
| `csv_logic/cards` | 가젯·스타파워·하이퍼차지·버피 | 23000000~ |
| `csv_logic/locations` | 이벤트(맵) | 15000000~ |
| `csv_logic/game_mode_variations` | 모드 | 48000000~ |
| `csv_logic/gear_boosts` | 기어 | 62000000~ |
| `csv_logic/player_thumbnails` | 플레이어 아이콘. `lookup` 은 이 표를 보지 않는다(이름이 없다) | 28000000~ |
| `localization/texts`, `localization/kr`, `localization/texts_patch` | `TID` 별 영어·한국어 문자열 | 해당 없음 |

- 이름은 행의 `TID` 로 `localization` 에서 찾는다. `texts_patch` 에 있으면 그 값이 앞선다.
- `characters` 에서 브롤러는 `Type` 이 `Hero` 이고 `IconExportName` 이 `hero_icon_` 으로 시작하는 행이다.
- `cards` 의 `Target` 이 브롤러 행의 이름이다. `MetaType` 은 4 스타파워, 5 가젯, 6 하이퍼차지, 13·15·16 버피(가젯·스타파워·하이퍼차지)다.
- 모드는 우리 시스템과 공식 API 가 `modeId` 를 쓴다. 게임 CSV 와 Brawlify 의 모드 id 는 `modeId + 48000000` 이다.
- 이름으로 찾을 때는 이름 전체가 같아야 맞는다(대소문자와 띄어쓰기는 가리지 않는다). 일부만 맞는 것은 `candidates` 에 나온다. 거기서 id 를 골라 다시 찾는다.
- `lookup event` 의 `disabled` 는 게임 데이터에서 그 맵이 꺼져 있다는 표시다. 이름을 채우는 데는 상관없다.
- 응답의 `gameDataGeneratedAt` 이 데이터의 시점이다. 그 뒤에 게임에 추가된 것은 없다. 2026-11-19 에 본 시점은 2026-10-03 이었고, 그 뒤에 나온 브롤러 셋이 빠져 있었다.
- `lockedInGameData` 는 그 시점에 잠겨 있었다는 뜻이다. 지금 출시됐는지는 우리 공개 API 나 알림으로 판단한다.

## 3. 우리 공개 API

`https://api.imstargg.com` 은 사이트가 쓰는 공개 API 다. 이미 등록된 id 와 이름을 보여 준다.

- 게임 CSV 에 아직 없는 대상의 id 를 여기서 얻는다(등록돼 있을 때).
- `missingNames` 가 비어 있지 않은 항목이 이름을 채워야 할 곳이다.
- 모드만 따로 보는 주소는 없다. 등록된 모드 이름은 그 모드의 이벤트가 등록돼 있을 때만 `registered event <id>` 로 보인다. 이벤트 id 는 `lookup mode` 의 `eventIds` 에 있다. 보지 못했으면 "확인 필요"에 "등록된 모드 이름과 대조하지 못함"을 적는다. 아이콘이 올라갔는지는 `registered image eventMode <modeId>` 로 본다.
- `registered image` 는 올라간 파일이 있는지만 본다. 있으면 새로 받기 전에 사용자에게 알린다. 같은 키로 올리면 덮어쓴다.
- 등록된 영어 이름은 게임 표기 그대로다. 브롤러·아이템·모드는 대문자(`THUNDER FROGS`), 맵은 단어 첫 글자만 대문자(`Pinhole Punt`)다. 표기를 바꾸지 않는다.

## 4. 팬 키트

`https://fankit.supercell.com` 의 Brawl Stars > Game Assets 다. 이름은 없고 이미지만 있다.

### 4.1 찾기

스크립트는 화면이 쓰는 검색 주소(`/api/assets/search/324`)를 부른다. 로그인이 필요 없다.

- 브롤러의 것은 `--brawler` 로 거른다. 값은 팬 키트의 표기다(`Vince`, `Thunder Frogs`, `8-Bit`). 틀리면 스크립트가 비슷한 값을 알려 준다.
- 유형은 `--type` 으로 거른다. 자주 쓰는 값: `Brawler Portraits`, `Gadgets`, `Star Powers`, `Hypercharge`, `Gears`, `Buffies`, `Player Icons`, `Pins`, `Icons & Buttons`.
- 필터에 걸리지 않으면 `--q` 로 제목을 찾는다. 새로 올라온 파일은 필터 값이 비어 있을 때가 있다.
- 모드 아이콘과 기어는 브롤러 필터에 걸리지 않는다. 게임 CSV 의 `iconExportName` 에서 앞머리(`event_icon_`, `icon_gear_`)를 뗀 낱말로 `--q` 를 쓴다(`event_icon_hide_seek` → `--q hide_seek`). 안 나오면 영어 이름에서 가장 덜 흔한 낱말로 찾는다. 세 번 찾아 안 나오면 팬 키트에 없다고 본다.

### 4.2 제목 읽기

제목은 게임의 아이콘 이름과 같지 않다. 시기마다 규칙이 다르다.

| 대상 | 제목 예 |
|---|---|
| 초상화 | `Portrait_Vince`, `BS_Portrait_THUNDER-FROGS_Export_V1` |
| 가젯 | `gadget_vince_1`, `icon_item_thunder frogs_1_1` |
| 스타파워 | `starpower_vince_1`, `sp_wendy_1`, `icon_sp_thunder frogs_1_1` |
| 하이퍼차지 | `icon_oc_vince`, `hc_wendy`, `icon_overcharge_thunder frogs_1_1` |
| 모드 아이콘 | `event_icon_cooking`, `icon_game_mode_dodge_ball`, `icon_hide_seek`, `game_mode_uno_icon` |
| 기본 핀 | `edgar_pin`, `emoji_vince`, `angelo_default_pin`, `kit_base_pin`, `hank_lilt_pin`, 이름만 `doug` |

- **초상화가 여럿이면** 가로로 긴 것을 고른다. 운영 중인 초상화가 그 비율이다(1280×730 안팎). 정사각형 `FULL` 과 `clean` 은 다른 용도다. 후보를 모두 표에 올리고 고른 이유를 적는다.
- **모드 아이콘·기어의 후보**는 제목에 게임 아이콘 이름의 낱말이 들어 있으면 그것으로 정한다. 영어 이름의 낱말로만 찾은 후보는 Brawlify 의 같은 id 그림과 견준다(아래 3번의 방법). 견주지 못했으면 id 로 받는 Brawlify 것을 `image` 로 하고, 팬 키트 후보를 "확인 필요"에 적는다.
- **번호와 id 의 대응**은 다음 순서로 정한다.
  1. 게임 CSV 의 `iconExportName` 끝 번호가 제목의 번호와 같으면 그 id 다(`icon_item_vince_1` ↔ `gadget_vince_1`).
  2. 스타파워는 `iconExportName` 이 없다. id 가 작은 것이 1번이라고 보되 "확인 필요"에 적는다.
  3. 게임 CSV 에 없으면 Brawlify 의 같은 id 이미지(`brawlify gadget <id>`)와 그림을 견준다. 두 그림을 임시 폴더에 받아 열어 본다(팬 키트 것은 `previewUrl`). 확인 전에 받아도 되는 것은 이 미리보기뿐이다. 결과물 폴더에 두지 않고, 견준 뒤 지우고, 받았다고 보고한다. 그림을 볼 수 없으면 견주지 않고 "확인 필요"에 적는다.
- **기본 핀 고르기** (2026-12-02 사용자 결정 반영)
  1. `lookup brawler <id>` 의 `defaultPins` 가 기본 핀의 게임 이름이다(게임 CSV `emotes` 에서 `EmoteType` 이 `DEFAULT` 이고 스킨이 없는 행). 팬 키트 제목은 그 이름이나 그 낱말을 담는다(`emoji_lilt` → `hank_lilt_pin`, `emoji_naji`). 내부 이름이 영어 이름과 다른 브롤러가 있다(HANK `lilt`, CHARLIE `charlotte`, SAM `bronson`).
  2. 감정 접미사(`_happy`, `_sad`, `_gg`, `_angry`, `_thanks`, `_phew`, `_clap`, `_facepalm`, `_thumbsup`, `_special`), `emoji_box_*`, 스킨 이름이 붙은 것(`mico_grouch_pin`), `{브롤러}@4x`(네온 아이콘)는 기본 핀이 아니다.
  3. `defaultPins` 가 둘이면 사용자에게 묻는다. KAZE 는 게이샤 `emoji_kaze_geisha` 로 정했다(Brawlify 는 닌자라 KAZE 는 Brawlify 로 받지 않는다).
  4. 같은 제목이 둘이면(JESSIE, BROCK) 둘 다 표에 올리고 고른 이유를 적는다.
  5. 팬 키트에 없으면 `brawlify brawlerPin <id>` 로 받는다. 2026-12-02 기준 팬 키트에 없는 것은 DAMIAN·CHARLIE·SAM·STU 다.
  6. `lookup brawler` 가 `found: false` 를 내거나(게임 CSV 에 아직 없는 브롤러) `defaultPins` 가 비었으면, 팬 키트에서 `emoji_{이름}` 을 찾고 "확인 필요"에 적는다.
  7. 크기는 받은 그대로 둔다. 줄이지 않는다.
  8. `plan brawlerPin` 으로 묶어 받지 않는다(스크립트가 막는다). 팬 키트 후보와 Brawlify 로 받을 것을 계획 파일에 직접 적는다.

### 4.3 받기

받는 길이 둘이다. 둘 다 원본 크기의 webp 를 준다. **기본은 스크립트다**(2026-11-19 사용자 결정).

| 길 | 방법 | 결과 |
|---|---|---|
| 스크립트(기본) | `fetch` 가 팬 키트 CDN 주소(`media.ffycdn.net/...`)에 `format=webp` 를 붙여 받는다 | 원본 크기 webp. 화면 절차와 압축이 다르다(4.4) |
| 화면 | 에셋을 열고 **Download ▾ > Export options > File extension: WEBP, Size: Original > Export** | 화면이 주는 그대로의 파일 |

화면 절차는 스크립트가 실패하거나 사용자가 화면의 파일을 원할 때 쓴다. 화면에서 받은 파일은 계획의 `image.file` 에 경로를 적어 `fetch` 에 준다. 내려받지 않고 같은 이름 규칙으로 옮겨 적는다.

화면의 Export 요청은 스크립트로 흉내 내지 않는다. 사이트가 같은 출처의 브라우저 요청만 받게 해 두었다.

### 4.4 화면 절차와의 대조

2026-11-19 에 가젯 아이콘 하나(`icon_item_thunder frogs_1_1`, 864×909)로 대조했다.

| 길 | 형식 | 크기 | 용량 |
|---|---|---|---|
| 화면 Export(WEBP, Original) | webp | 864×909 | 30,954바이트 |
| 스크립트(`format=webp`) | webp | 864×909 | 39,562바이트 |

형식과 가로·세로는 같고 파일은 다르다. 표본은 하나다.

## 5. Brawlify CDN

`https://cdn.brawlify.com/{폴더}/{id}.png`. id 만 알면 받는다. png 로만 받는다.

이 CDN 은 webp 를 받겠다는 요청(`Accept: image/webp`)에는 png 를 손실 압축 webp 로 바꿔 준다(webp 가 더 작을 때만). 그래서 `fetch` 는 png 만 달라고 하고, 그래도 png 가 아닌 것이 오면 받지 않고 `failed` 에 적는다. png 도 CDN 이 무손실로 다시 압축해 두므로 같은 그림의 바이트 수가 요청한 때에 따라 다르다. `plan` 의 합계 바이트는 어림값이다.

| 대상 | 폴더 | 크기 |
|---|---|---|
| 맵 이미지 | `maps/regular` | 690×1050, 930×930, 1860×1860 |
| 모드 아이콘 | `game-modes/regular` (id 는 `modeId + 48000000`) | 200 이하 |
| 가젯 | `gadgets/regular` | 210~260 |
| 스타파워 | `star-powers/regular` | 210~260 |
| 기어 | `gears/regular` | 375~750 |
| 브롤러 | `brawlers/portraits` | 800 이하 |
| 플레이어 아이콘 | `profile-icons/regular` | 200×200 |
| 클럽 배지 | `club-badges/regular` | 294×330 안팎 |
| 브롤러 기본 핀 | `brawlers/emoji` | 260~400 |

- 하이퍼차지와 버피는 폴더가 없다.
- `gadgets/borderless`, `star-powers/borderless` 는 쓰지 않는다. 새 항목이 올라오지 않는다.
- 팬 키트보다 작다. 그래서 팬 키트가 먼저다.
- 맵 이미지는 Brawlify 가 그린 시점의 모습이다. 게임에서 맵의 배경(테마)이 바뀐 뒤에도 옛 그림일 수 있다. 맵 이미지에는 늘 "확인 필요"에 "게임 화면과 대조하지 않음"을 적는다.
- 이용 조건은 `source-terms.md` 에 있다.

## 6. 그 밖의 출처

게임 CSV 에도 우리 공개 API 에도 이름이 없을 때 본다.

순서대로 본다.

1. **Supercell 의 릴리스 노트.** 한국어판과 영어판이 `supercell.com/brawlstars/ko/blog/` 와 `supercell.com/brawlstars/en/blog/` 에 있다. 새 브롤러의 가젯·스타파워·하이퍼차지 이름이 나온다. 공식 글이지만 id 가 없다. 영어판의 이름을 등록된 영어 이름과 맞추고, 한국어판은 영어판과 같은 자리(가젯 1·2, 스타파워 1·2)로 짝을 맞춘다.
2. **나무위키의 브롤러 문서, 팬덤의 Brawl Stars 위키.** 릴리스 노트에 없을 때 본다.

- 여기서 본 이름은 `nameSources` 에 출처를 적고(`supercell-release-notes`, `namuwiki`, `fandom`) "확인 필요"에 "게임 CSV 로 대조하지 않음"을 올린다. 두 곳 이상에서 같으면 그렇다고 적는다.
- 영어 이름은 이 출처들의 표기(`Double Jumpers`)로 바꾸지 않는다. 등록된 값이나 게임 표기(`DOUBLE JUMPERS`)를 둔다.
- 등록된 한국어 이름과 공식 글의 표기가 다르면 덮어쓰지 않고 차이를 보고한다.
- 음역하거나 번역해서 만든 이름은 결과물에 넣지 않는다. 못 찾았으면 비워 두고 못 찾았다고 보고한다.
- 이미지는 `source-terms.md` 4장을 따른다.

## 7. 계획 파일과 결과물

### 7.1 계획 파일

확인받기 전에 쓴다. `fetch --dry-run` 으로 보여 주고, 확인받은 뒤 같은 파일로 `fetch` 한다. 임시 폴더에 쓴다.

```json
{
  "slug": "thunder-frogs",
  "items": [
    {
      "kind": "gadget",
      "brawlStarsId": 23001452,
      "names": {"ENGLISH": "HOT COFFEE", "KOREAN": "뜨거운 커피"},
      "nameSources": {"ENGLISH": "game-csv", "KOREAN": "game-csv"},
      "image": {
        "source": "fankit",
        "url": "https://media.ffycdn.net/eu/supercell/abc.png",
        "title": "gadget_vince_1"
      }
    },
    {
      "kind": "gadget",
      "brawlStarsId": 23001498,
      "names": {"ENGLISH": "DOUBLE JUMPERS"},
      "nameSources": {"ENGLISH": "registered"},
      "review": ["한국어 이름을 찾지 못함"]
    },
    {
      "kind": "event",
      "brawlStarsId": 15000026,
      "names": {"ENGLISH": "Pinhole Punt", "KOREAN": "핀홀 필드"},
      "nameSources": {"ENGLISH": "game-csv", "KOREAN": "game-csv"}
    },
    {
      "kind": "eventMap",
      "brawlStarsId": 15000026,
      "image": {"source": "brawlify", "url": "https://cdn.brawlify.com/maps/regular/15000026.png"},
      "review": ["게임 화면과 대조하지 않음"]
    }
  ],
  "notes": ["하이퍼차지 이름을 릴리스 노트에서 찾았으나 id 를 모른다"]
}
```

- `slug`: 결과물 폴더의 이름이 된다. 대상의 영어 이름이나 `종류-id` 를 소문자와 하이픈으로 적는다(`thunder-frogs`, `event-15001048`, `mode-83`). 요청 하나에 계획 하나를 쓰고, 대상이 여럿이면 하이픈으로 잇는다.
- `notes`: id 를 몰라 `items` 에 넣지 못한 것과, 요청에는 없지만 찾는 길에 본 빈 곳을 글로 적는다. `manifest.json` 에 그대로 남는다.

- `kind`: `brawler`, `gadget`, `starPower`, `hyperCharge`, `gear`, `eventMode`, `event`, `eventMap`, `playerIcon`, `clubBadge`, `buffyGadget`, `buffyStarPower`, `buffyHyperCharge`.
- `brawlStarsId`: 공식 API 의 id. `eventMode` 는 `modeId`, 버피는 브롤러 id, `eventMap` 은 이벤트 id, `playerIcon` 은 아이콘 id(28000000~), `clubBadge` 는 배지 id(8000000~)다.
- `nameSources` 의 값: `game-csv`, `registered`, 그 밖에는 출처 이름. 등록된 값과 게임 CSV 가 같으면 `game-csv` 를 적는다.
- `image` 는 이름만 찾을 때 뺀다. 이벤트는 이름(`event`)과 맵 이미지(`eventMap`)를 두 항목으로 나눈다. 허용 목록(팬 키트 CDN, Brawlify CDN) 밖의 주소는 `"allowOtherHost": true` 가 있어야 받는다.
- `image.title` 은 팬 키트의 제목이다. Brawlify 것은 뺀다.
- 화면에서 이미 받은 파일은 `image.url` 대신 `image.file` 에 경로를 적는다(4.3).

### 7.2 결과물

`fetch` 는 메인 체크아웃 루트의 `.assets/{날짜}-{slug}/` 에 쓴다. 워크트리에서 실행해도 같다. 폴더 안의 `.gitignore` 가 폴더 전체를 git 에서 뺀다.

같은 날짜와 slug 로 다시 받으면 같은 이름의 파일과 `manifest.json` 을 덮어쓴다. `--dry-run` 의 `folderExists` 가 그 폴더가 이미 있는지 알려 준다. `--dry-run` 은 받기 전에 파일의 머리만 읽어 형식·가로·세로·바이트 수를 보여 준다.

파일 이름은 스토리지 키 규칙이다.

| 종류 | 경로 | 이미지 유형 | 메시지 유형 |
|---|---|---|---|
| `brawler` | `brawler/portrait/{id}` | `BRAWLER_PORTRAIT` | `BRAWLER_NAME` |
| `gadget` | `gadget/{id}` | `GADGET` | `GADGET_NAME` |
| `starPower` | `starpower/{id}` | `STAR_POWER` | `STAR_POWER_NAME` |
| `hyperCharge` | `hypercharge/{id}` | `HYPER_CHARGE` | `HYPER_CHARGE_NAME` |
| `gear` | `gear/{id}` | `GEAR` | `GEAR_NAME` |
| `eventMode` | `event/mode/icon/{modeId}` | `BATTLE_EVENT_MODE_ICON` | `BATTLE_EVENT_MODE_NAME` |
| `event` | 이미지 없음 | 없음 | `BATTLE_EVENT_NAME` |
| `buffyGadget` 등 | `brawler/buffy_gadget/{브롤러 id}` 등 | `BUFFY_GADGET` 등 | 없음 |
| `eventMap` | `event/map/{이벤트 id}` | 수집한 참고 PNG는 유형 없음. 자체 제작 맵의 관리자 유형은 `BATTLE_EVENT_MAP` | 없음 |
| `playerIcon` | `player/icon/{id}` | `PLAYER_ICON` | 없음 |
| `clubBadge` | `club/badge/{id}` | `CLUB_BADGE` | 없음 |
| `brawlerPin` | `brawler/pin/{브롤러 id}` | `BRAWLER_PIN` | 없음 |

`manifest.json` 은 항목마다 이름과 그 출처, 이미지의 파일 경로·유형·출처 주소·크기·형식·해시, "확인 필요" 목록을 담는다. `failed` 에는 `--resume` 으로 받다가 받지 못한 항목(종류, id, 주소, 이유)이 들어간다.

### 7.3 묶음

플레이어 아이콘과 클럽 배지처럼 id 만으로 수십~수천 개를 받을 때 쓴다.

```bash
python3 .claude/skills/asset-collect/scripts/asset.py plan playerIcon --slug player-icons --first 28000000 --last 28001450
python3 .claude/skills/asset-collect/scripts/asset.py fetch <plan 이 알려 준 계획 파일> --resume
```

- `plan` 은 Brawlify 에 폴더가 있는 종류(5장)만 받는다. `--ids` 와 범위(`--first`, `--last`) 가운데 하나를 준다. id 마다 파일이 있는지 머리만 조회해, 있는 것만 계획의 `items` 에 넣는다. 한 계획에는 id 를 5,000개까지 담는다. 넘으면 범위를 나눈다. id 를 하나씩 차례로 조회하고(하나에 0.2초쯤) 계획 파일은 끝에 한 번 쓴다. 중간에 끊기면 계획 파일이 남지 않으니, 수백 개가 넘으면 백그라운드로 실행하거나 제한 시간을 넉넉히 준다.
- 응답이 404 인 id 만 없는 id(`missing`)다. 그 밖의 응답(429, 5xx)과 요청 실패(시간 초과, 끊긴 연결)는 세 번까지 다시 보고, 끝내 확인하지 못한 id 를 `unchecked`(id 와 까닭)에 적는다. 둘 다 `items` 에서 빠지고 계획의 `notes` 에 한 줄씩 따로 적힌다.
- `unchecked` 가 비어 있지 않으면 종료 코드가 2 다. 계획 파일은 쓰여 있다. 같은 명령을 그대로 다시 실행한다. 그 id 만 `--ids` 로 주면 같은 slug 의 계획 파일이 덮인다.
- `plan` 의 결과가 확인받을 요약이다: `count`(받을 개수), `bytes`(합계), `missing`(없는 id), `unchecked`(확인하지 못한 id), `plan`(계획 파일). `--out` 이 없으면 계획 파일은 시스템 임시 폴더의 `asset-collect-plan-<slug>.json` 이다.
- slug 는 묶음마다 새로 짓는다. `fetch --resume` 은 같은 slug 의 폴더를 잇고 그 폴더의 `manifest.json` 을 이번 계획의 항목만으로 다시 쓴다. 앞 묶음의 slug 를 다른 계획에 쓰면 앞 묶음의 기록이 지워진다.
- `fetch --resume` 은 세 가지를 한다. 같은 slug 의 결과물 폴더가 있으면 가장 최근 것을 잇는다(날짜가 바뀌어도 같은 폴더다). 폴더에 같은 이름의 파일이 있으면 다시 받지 않는다. 받지 못한 항목은 `failed` 에 적고 끝까지 간다.
- 파일은 임시 이름(`<이름>.part`)으로 다 쓴 뒤 제 이름으로 바꾼다. 받다가 멈춰도 제 이름의 파일은 끊긴 채로 남지 않는다. 남은 `.part` 는 무시된다. 제 이름으로 남았지만 그림이 아닌 파일(빈 파일 등)은 지우고 다시 받는다.
- 받지 못한 항목이 있으면 종료 코드가 2 다. `manifest.json` 은 쓰여 있다. 같은 명령을 다시 실행하면 받지 못한 것만 다시 받는다.
- `--resume` 없이 받으면 하나만 실패해도 `manifest.json` 없이 멈추고, 폴더 이름에 오늘 날짜를 쓴다. 묶음에는 쓰지 않는다.
- 받은 뒤 올리는 일은 `imstargg-tools/bin/asset-store` 가 한다(`imstargg-tools/AGENTS.md`).
