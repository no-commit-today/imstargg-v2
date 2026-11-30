# 공식 Brawl Stars API 문서와 실응답

## 명성 및 경쟁전 정보를 공식 API로 직접 받을 수 있는가

### Takeaway
가능하다. 2026-11-14 11:00 KST에 사용자가 제공한 API 키로 `GET /v1/players/%2388J8Q9RPV`를 호출했고 HTTP 200 응답에서 명성 점수·명성 이름, 현재 경쟁전 티어·ELO, 시즌 최고 및 역대 최고 경쟁전 티어·ELO를 모두 확인했다. 로그인된 공식 Swagger 문서에도 이 필드들이 이미 정의되어 있다.

### Cited Findings
- 실제 조회 시각은 `2026-11-14T02:00:14.461Z` = 2026-11-14 11:00:14 KST이다. 별도 시계 도구 결과 `2026-11-14 02:01:09 UTC`와도 맞는다. 아래는 제공 키로 받은 응답 중 필요한 필드만 추린 것이다. — [공식 플레이어 API](https://api.brawlstars.com/v1/players/%2388J8Q9RPV), [공식 문서](https://developer.brawlstars.com/#/documentation)

```json
{
  "tag": "#88J8Q9RPV",
  "fame": 42020,
  "fameTierName": "SATURNIAN FAME II",
  "rankedSeasonId": 50,
  "rankedRank": 9,
  "rankedRankName": "GOLD III",
  "rankedElo": 2896,
  "highestSeasonRankedRank": 9,
  "highestSeasonRankedRankName": "GOLD III",
  "highestSeasonRankedElo": 2896,
  "highestAllTimeRankedRank": 15,
  "highestAllTimeRankedRankName": "MYTHIC III",
  "highestAllTimeRankedElo": 7159
}
```

- Swagger `Player.properties`의 정확한 스키마 타입은 다음과 같다. 각 필드의 별도 설명, 기본값, enum은 없고 `Player`에도 `required` 배열은 없다. 따라서 필드명과 실제 응답 이상의 상세 보장은 문서에 없다. — [공식 Swagger UI](https://developer.brawlstars.com/api-docs/index.html), [UI가 로드한 스키마](https://api.brawlstars.com/v1/)

| JSON 경로 | Swagger 타입 | 실제 예시 | 의미 |
|---|---|---|---|
| `fame` | integer | 42020 | 명성 점수 |
| `fameTierName` | `$ref: #/definitions/JsonLocalizedName` | `SATURNIAN FAME II` | 명성 등급 이름 |
| `rankedSeasonId` | integer | 50 | 경쟁전 시즌 식별자 |
| `rankedRank` | integer | 9 | 현재 경쟁전 티어 값 |
| `rankedRankName` | JsonLocalizedName | `GOLD III` | 현재 티어 이름 |
| `rankedElo` | integer | 2896 | 현재 ELO |
| `highestSeasonRankedRank` | integer | 9 | 현 시즌 최고 티어 값 |
| `highestSeasonRankedRankName` | JsonLocalizedName | `GOLD III` | 현 시즌 최고 티어 이름 |
| `highestSeasonRankedElo` | integer | 2896 | 현 시즌 최고 ELO |
| `highestAllTimeRankedRank` | integer | 15 | 역대 최고 티어 값 |
| `highestAllTimeRankedRankName` | JsonLocalizedName | `MYTHIC III` | 역대 최고 티어 이름 |
| `highestAllTimeRankedElo` | integer | 7159 | 역대 최고 ELO |

- `JsonLocalizedName`의 문서 정의는 단지 `{"type":"object"}`이나 실제 위 응답은 영어 문자열이다. 프로필의 `brawlers[].name`, `skin.name`, 이벤트의 `map`도 실제 문자열이었다. 문서의 객체 타입만 믿어 객체 DTO로 구현하면 안 된다. 한국어 응답을 요청하는 옵션은 이번 조사에서 확인하지 못했다. — [공식 Swagger 스키마](https://api.brawlstars.com/v1/), [실제 플레이어 API](https://api.brawlstars.com/v1/players/%2388J8Q9RPV)
- 두 번째 정상 플레이어 `#2GG9QPPLQV`는 11:01:28 KST에 HTTP 200, 현재 `rankedRank=11`, `DIAMOND II`, `rankedElo=3985`, 역대 최고 `rankedRank=14`, `MYTHIC II`, `highestAllTimeRankedElo=5248`, `fame=26857`, `MARTIAN FAME III`였다. 이 추가 호출은 로그인된 공식 문서가 자체 Try-it-out에 사용하는 토큰으로 수행했다. — [두 번째 프로필](https://api.brawlstars.com/v1/players/%232GG9QPPLQV)
- 미등급 경계값도 실확인했다. 전투에 등장한 태그 `#2R09Y2J0VP`를 11:02:10 KST에 공식 문서의 테스트 토큰으로 조회하니 HTTP 200, `expLevel=1`, `trophies=0`이고 아래 값을 반환했다. `rankedRankName`, `highestSeasonRankedRankName`, `highestAllTimeRankedRankName`은 null이 아니라 키 자체가 없었다. 같은 응답은 `fame=0`인데 `fameTierName="GLOBAL FAME I"`를 반환했다. — [0 값 프로필](https://api.brawlstars.com/v1/players/%232R09Y2J0VP)

```json
{
  "fame": 0,
  "fameTierName": "GLOBAL FAME I",
  "rankedSeasonId": 0,
  "rankedRank": 0,
  "rankedElo": 0,
  "highestSeasonRankedRank": 0,
  "highestSeasonRankedElo": 0,
  "highestAllTimeRankedRank": 0,
  "highestAllTimeRankedElo": 0
}
```

### Inferences
- 현재 경쟁전 티어를 배틀로그에서 추정할 필요가 없다. 프로필 API의 명시 필드를 우선 사용하고 시즌 최고와 역대 최고를 별도로 표시하는 편이 정확하다.
- `rankedRank=0`은 정상 티어와 구분해 미등급/기록 없음으로 처리해야 한다. 기존 코드가 0을 Bronze I로 강제 매핑한다면 프로필에 그대로 재사용해서는 안 된다. 공식 문서에는 0의 용어상 정의가 없으므로 “미배치”라는 정확한 게임 상태까지 단정하지 않는다.
- `fameTierName`만 보고 명성 해금/보유 여부를 결정하면 `fame=0` 사용자에게도 Global Fame I을 표시할 수 있다. 점수와 게임의 해금 조건을 함께 고려해야 한다.
- 티어 이름은 API의 해당 rank/name을 그대로 근거로 삼고, 역대 최고 ELO를 현재 시즌의 임계값으로 환산해 티어를 덮어쓰면 안 된다. 점수 체계 변경 여부 및 최고 점수와 최고 티어의 획득 시점은 이 응답이 설명하지 않는다.

### Gaps
- 플레이어 3명에 대한 표본 조사이며 모든 신규/복귀/시즌 전환 상태의 누락 패턴을 보장하지 않는다.
- `fameTierName`에 대응하는 공식 numeric fame tier ID, 다음 명성 단계 필요 점수, 명성 진행률, 티어 아이콘 URL은 공식 Player 스키마와 표본에 없었다. 별도 정적 메타데이터와 이미지가 필요하다.
- 현재/최고 경쟁전 필드가 어느 업데이트부터 제공됐는지는 이번 조사 범위에서 확인하지 않았다.

## 기존 정보 외에 실제 응답에서 활용할 수 있는 필드는 무엇인가

### Takeaway
플레이어 프로필 외에 전투별 K/D·피해량·회복량·모드별 성과가 실응답에 들어 있다. 게임모드 목록, 이벤트 modeId 및 modifiers도 직접 사용 가능하다. 반면 공식 이벤트 응답에 맵 이미지 URL은 없다.

### Cited Findings
- 제공 키의 `GET /v1/players/%2388J8Q9RPV/battlelog`는 11:00:14 KST HTTP 200, 20건을 반환했다. `soloRanked` 3건, `ranked` 17건이었다. 최신 배틀 시각은 `20261106T072653.000Z`로, API 조회 시각의 현재 등급과 배틀 당시 정보를 혼동하면 안 된다. — [공식 배틀로그](https://api.brawlstars.com/v1/players/%2388J8Q9RPV/battlelog)
- 최신 `soloRanked` 바운티 전투에서 `items[].battle.teams[][].stats`가 아래처럼 들어왔다. 같은 `stats`의 `modeStat.type`은 관측한 다른 모드에서 `goals`, `gemsHeld` 등이었다. — [공식 배틀로그](https://api.brawlstars.com/v1/players/%2388J8Q9RPV/battlelog)

```json
{
  "event": {"id":15000005,"mode":"bounty","modeId":3,"map":"Shooting Star"},
  "battle": {
    "mode": "bounty",
    "type": "soloRanked",
    "result": "victory",
    "duration": 116,
    "teams": [[{
      "tag": "#88J8Q9RPV",
      "brawler": {"id":16000042,"name":"BYRON","power":11,"trophies":9},
      "stats": {
        "kills": 1,
        "deaths": 1,
        "damageDealt": 32661,
        "healing": 22196,
        "damageTaken": 24096,
        "modeStat": {"type":"bountyStars","value":2}
      }
    }]]
  }
}
```

- 일반 트로피 전투의 `battle.type="ranked"`에서도 동일한 stats가 있었다. 예를 들어 gemGrab 전투의 EMZ는 `brawler.trophies=547`, `kills=5`, `deaths=0`, `damageDealt=82281`, `healing=15856`, `damageTaken=15856`, `modeStat={type:"gemsHeld",value:0}`이었다. 즉 type 문자열 `ranked`를 경쟁전 의미로 읽으면 안 된다. — [공식 배틀로그](https://api.brawlstars.com/v1/players/%2388J8Q9RPV/battlelog)
- `soloRanked` 표본에서 `battle.teams[][].brawler.trophies=9`는 GOLD III인 플레이어와 일치했고 같은 전투 다른 참여자도 9였다. 그 다른 참여자 `#2GG9QPPLQV`의 조회 시점 프로필은 rank 11이었다. 이 값은 관측상 당시 티어 코드처럼 쓰이며 브롤러 트로피나 현재 ELO로 표시해서는 안 된다. 다만 공식 `BattleResult` 스키마가 빈 object라서 이 해석은 값의 비교에 근거한다. — [배틀로그](https://api.brawlstars.com/v1/players/%2388J8Q9RPV/battlelog), [다른 참여자의 현재 프로필](https://api.brawlstars.com/v1/players/%232GG9QPPLQV), [공식 스키마](https://api.brawlstars.com/v1/)
- `battle.rank`는 표본의 soloShowdown 결과 순위이고, 프로필 `brawlers[].rank`는 브롤러 트로피 등급이다. `rankedRank`는 별도의 플레이어 경쟁전 티어다. 샘플 SHELLY의 프로필은 `rank=3`, `trophies=567`인 반면 플레이어 `rankedRank=9`다. — [프로필](https://api.brawlstars.com/v1/players/%2388J8Q9RPV), [배틀로그](https://api.brawlstars.com/v1/players/%2388J8Q9RPV/battlelog)
- 프로필 `brawlers[]`에서 다음 필드를 확인했다: `prestigeLevel`, `currentWinStreak`, `maxWinStreak`, `skin{id,name}`, `gadgets[]`, `gears[]{id,name,level}`, `starPowers[]`, `hyperCharges[]`, `buffies{gadget,starPower,hyperCharge}`. SHELLY 예시에서 `currentWinStreak=1`, `maxWinStreak=5`, `skin.id=29000786`, gadgets 2개, starPowers 2개, hyperCharges 1개를 반환했다. 이 배열은 전투에서 사용한 장비를 의미하는 데이터와 구분해야 한다. — [공식 프로필](https://api.brawlstars.com/v1/players/%2388J8Q9RPV)
- `GET /v1/brawlers/16000000` HTTP 200에서는 브롤러의 `starPowers`, `hyperCharges`, `gears`, `gadgets` 카탈로그를 확인했다. SHELLY 공식 카탈로그 gears는 6개였지만 같은 플레이어의 프로필 gears는 2개였다. 카탈로그/플레이어 보유 또는 선택 정보를 서로 바꿔 사용하면 안 된다. — [공식 브롤러 API](https://api.brawlstars.com/v1/brawlers/16000000)
- `GET /v1/events/rotation` HTTP 200, 18개 이벤트. 예시 `event={id:15000025,mode:"brawlBall",modeId:5,map:"Triple Dribble"}`, `slotId=1`, 시작 `20261113T080000.000Z`, 종료 `20261114T080000.000Z`. 다른 이벤트는 `id=15001229`, `mode="megaShowdown"`, `modeId=75`, `map="Patchwork Peril"`, `modifiers=["meteorShower"]`였다. 맵 이미지 URL은 공식 `Event`, `ScheduledEventLocation` 스키마 및 실제 응답에 없었다. — [공식 이벤트 로테이션](https://api.brawlstars.com/v1/events/rotation), [공식 스키마](https://api.brawlstars.com/v1/)
- `GET /v1/gamemodes` HTTP 200, 72개 항목. `items[]={id,name}`와 `paging.cursors` 구조. 예시 `0/GEM GRAB`, `5/BRAWL BALL`, `75/MEGA SHOWDOWN`. id 71은 `name=null`이었다. 이름이 같은 ID도 여러 개였다(예: BRAWL HOCKEY id 45와 57). 공식 모드 ID를 조인 키로 유지하고 이름만으로 동일시하지 않는 편이 안전하다. — [공식 게임모드 API](https://api.brawlstars.com/v1/gamemodes)
- 문서에는 `Player.bestBossFightSpeedrunTimes[]`도 있다. 각 항목은 `event{mode,modeId,id,map}`, `bestTimeInSeconds`, `difficulty`, `difficultyName` 구조다. 조사한 정상 프로필과 0 프로필에는 이 키가 없어 값 실확인까지는 못했다. — [공식 스키마](https://api.brawlstars.com/v1/)

### Inferences
- 활용 우선순위 후보는 (1) 명성 및 경쟁전 프로필, (2) 전투 성과 상세 및 K/D, 피해량·회복량 집계, (3) 브롤러 보유/성장 정보 노출, (4) 모드 카탈로그 및 이벤트 modifier 표시다. 실제 코드에 이미 반영된 항목과의 차이는 저장소 조사 노트를 따른다.
- stats는 선택 필드로 받아 관측한 키만 저장하고 알려지지 않은 `modeStat.type`을 보존하는 것이 좋다. 임의로 모든 모드의 type 목록과 값의 단위를 확정하지 않는다.
- 맵 이미지는 공식 `event.id`를 외부 맵 메타데이터 및 CDN에 조인하면 된다. 이미지 정보의 출처는 별도 외부 자료 노트가 검증한다.

### Gaps
- 일반 배틀로그에서 전투에 장착한 스타파워·가젯·기어·하이퍼차지는 이번 표본에 없었다. 프로필 배열로 전투 당시 장비를 추정해서는 안 된다.
- 공식 `BattleResult`는 `{"type":"object"}`뿐이다. Swagger에 따로 있는 `Stats`는 `healingDone`/`damageReceived` 같은 필드를 가지지만 실제 공개 battlelog는 `healing`/`damageTaken`을 썼다. 다른 객체의 모델명을 보고 public battlelog 구조로 가정하면 안 된다.
- kill/death가 없는 모드, bot 등 특수 참여자, null/누락 stats, 모드별 전체 modeStat 종류, 피해량/치유량의 세부 산식은 이번 표본만으로 확정할 수 없다.
- `skin`이 전체 보유 스킨 목록이라는 증거는 없다. 한 개의 객체였으며 전체 컬렉션으로 표시하면 안 된다.

## 사용 가능한 공식 엔드포인트와 시험 범위는 무엇인가

### Takeaway
현재 로그인 공식 문서가 공개한 경로는 아래 11개이며 모두 GET이다. 플레이어 경쟁전 데이터는 기존 프로필 경로의 필드로 제공된다. 별도 경쟁전 랭킹·시즌 이력 엔드포인트는 해당 문서 경로 목록에 없다.

### Cited Findings
- 2026-11-14 로그인 세션으로 공식 Swagger UI가 로드한 스키마의 `paths` 전체 목록이다. — [공식 Swagger UI](https://developer.brawlstars.com/api-docs/index.html), [공식 스키마](https://api.brawlstars.com/v1/)

| 메서드 | `/v1` 하위 경로 | 용도 |
|---|---|---|
| GET | `/players/{playerTag}` | 프로필 및 브롤러, 명성, 경쟁전 현재/최고 |
| GET | `/players/{playerTag}/battlelog` | 최근 전투 |
| GET | `/clubs/{clubTag}` | 클럽 상세 |
| GET | `/clubs/{clubTag}/members` | 클럽 멤버 |
| GET | `/rankings/{countryCode}/players` | 국가/글로벌 트로피 플레이어 랭킹 |
| GET | `/rankings/{countryCode}/clubs` | 국가/글로벌 클럽 랭킹 |
| GET | `/rankings/{countryCode}/brawlers/{brawlerId}` | 국가/글로벌 브롤러별 플레이어 랭킹 |
| GET | `/brawlers` | 브롤러 카탈로그 목록 |
| GET | `/brawlers/{brawlerId}` | 브롤러 카탈로그 단건 |
| GET | `/gamemodes` | 게임모드 ID/이름 목록 |
| GET | `/events/rotation` | 현재 이벤트 로테이션 |

- 플레이어·클럽·브롤러 랭킹은 `countryCode`에 2자리 국가코드 또는 `global`, 목록 계열은 `limit`, `after`, `before`를 문서화했다. `before`와 `after`를 동시에 사용하지 않는다고 명시한다. 배틀로그는 새 전투 반영까지 최대 30분 지연 가능하다고 명시했다. — [공식 문서](https://developer.brawlstars.com/#/documentation)
- 실제 랭킹 `GET /v1/rankings/global/players?limit=1`도 11:01:28 KST HTTP 200. 첫 항목은 `tag`, `name`, `nameColor`, `icon`, `trophies=330403`, `rank=1`, `club.name`이었으며 rankedElo/경쟁전 티어는 없었다. — [공식 글로벌 플레이어 랭킹](https://api.brawlstars.com/v1/rankings/global/players?limit=1)
- 문서 definitions에는 `RegisterMatchRequest`, `Match`, `Stats`, `SetEsportsNotificationRequest` 등도 있지만 이 모델을 사용하는 공개 path는 위 11개 목록에 없다. 따라서 모델 존재만으로 일반 개발자 키의 e-sports 매치 생성/상세 통계 API 이용 가능성을 결론 내리지 않는다. — [공식 스키마](https://api.brawlstars.com/v1/)

| 시험 시각 (2026-11-14 KST) | GET 경로 | 인증 | 결과 |
|---|---|---|---|
| 11:00:14 | `/players/%2388J8Q9RPV` | 사용자 제공 키 | 200 |
| 11:00:14 | `/players/%2388J8Q9RPV/battlelog` | 사용자 제공 키 | 200, 20건 |
| 11:00:14 | `/events/rotation` | 사용자 제공 키 | 200, 18건 |
| 11:00:14 | `/gamemodes` | 사용자 제공 키 | 200, 72건 |
| 11:00:15 | `/brawlers/16000000` | 사용자 제공 키 | 200 |
| 11:01:28 | `/players/%232GG9QPPLQV` | 공식 문서 테스트 토큰 | 200 |
| 11:01:28 | `/rankings/global/players?limit=1` | 공식 문서 테스트 토큰 | 200 |
| 11:02:09 | `/players/%232RJYUV9G9R` | 공식 문서 테스트 토큰 | 404 `notFound` |
| 11:02:10 | `/players/%232R09Y2J0VP` | 공식 문서 테스트 토큰 | 200, rank/ELO 0 표본 |

- 위 시험은 모두 읽기 요청이다. 키/계정/IP 허용 목록 설정은 변경하지 않았다. 키는 공식 호스트 인증 헤더에만 사용했고 노트/증거 파일에는 저장하지 않았다. 이번 환경에서는 제공 키의 IP 제한 때문에 막히지 않았다. — 위 실제 공식 API 응답 관측.

### Inferences
- 경쟁전 시즌별 장기 이력이나 트로피 변화 차트는 매번 조회한 스냅샷을 자체 축적해야 한다. 현재 `rankedSeasonId`와 최고값으로 전체 과거 시즌 이력이 반환되는 것은 아니다.
- 공개 path 목록에 없는 기능은 “이 API에서 사용할 수 없다”라는 전역 단정보다 “현재 계정의 공식 문서에서 제공 경로를 확인하지 못했다”로 표현한다.

### Gaps
- 클럽 상세/멤버와 다른 랭킹 두 종류는 문서로 확인했고 이번 실호출에서는 생략했다.
- 공식 문서가 보장하는 필드별 업데이트 주기, 캐싱 TTL, 각 경쟁전 최고값의 세부 리셋 규칙은 확인하지 못했다.
- 인증 없는 사람은 링크를 눌러도 API JSON을 볼 수 없다. 문서와 위 선택 JSON/시험 결과가 이번 확인의 재현 근거다.

조사 당시 사용한 임시 JSON 파일은 저장소에 보관하지 않았다. 당시 파일명은 `brawlstars-openapi-20261114.json`, `brawlstars-live-20261114.json`, `brawlstars-extra-live-20261114.json`, `brawlstars-low-profile-live-20261114.json`이다. 브라우저 space 3은 다른 연구자의 외부 자료 조회까지 완료된 뒤 `finish({keep:[]})`로 정리했고 기존 사용자 로그인 탭은 건드리지 않았다.
