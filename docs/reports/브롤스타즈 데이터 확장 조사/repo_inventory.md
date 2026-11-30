# 저장소 데이터 수집·저장·화면 전달 조사

조사 당시 사용한 임시 JSON은 파일명으로 표기했다. 요청별 결과와 응답 발췌는 [공식 API 조사 노트](official_api.md)에 있다.

## 명성·현재/최고 경쟁전 정보는 어디에서 빠지는가?

### Takeaway

2026-11-14 현재 체크아웃은 공식 `/players/{tag}`를 이미 호출하지만, 최신 응답의 명성 2개·경쟁전 10개 필드를 클라이언트 DTO부터 받지 않는다. 실호출 JSON과 직접 대조해 확인했으므로 이 12개는 “공식 API가 주지 않는 정보”가 아니라 “현재 프로젝트가 수용하지 않은 정보”다. DB·조회 API·프론트엔드까지 모두 추가해야 한다. 실호출 원본, 2026-11-14 11:00 KST (`brawlstars-live-20261114.json`), [클라이언트 DTO](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/PlayerResponse.kt#L5), [DB](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql#L2), [조회 응답](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/PlayerResponse.kt#L5), [FE 응답 타입](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/src/api/types.ts#L14)

### Cited Findings

공식 데이터 endpoint 11개는 현재 `BrawlStarsApi` 클라이언트 계약에 모두 있다. 아래는 계약의 존재를 확인한 것이며, 각 메서드가 모두 현재 실제 호출된다는 검증은 아니다. 모든 경로는 `/v1` prefix이며, 별도로 스펙 원문 수집용 `GET /v1`도 있다. [클라이언트 전체](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L17)

| 데이터 GET 경로 (`/v1` 제외) | 확인 라인 |
|---|---|
| `/players/{playerTag}/battlelog` | [25](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L25) |
| `/players/{playerTag}` | [36](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L36) |
| `/clubs/{clubTag}/members` | [46](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L46) |
| `/clubs/{clubTag}` | [59](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L59) |
| `/rankings/{countryCode}/clubs` | [69](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L69) |
| `/rankings/{countryCode}/brawlers/{brawlerId}` | [81](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L81) |
| `/rankings/{countryCode}/players` | [92](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L92) |
| `/brawlers` | [100](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L100) |
| `/brawlers/{brawlerId}` | [106](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L106) |
| `/events/rotation` | [114](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L114) |
| `/gamemodes` | [120](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L120) |
| 별도: API 스펙 `GET /v1` | [127](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L127) |

| 데이터 | 공식 응답→현재 외부 DTO | worker→DB | core-api→화면 |
|---|---|---|---|
| `fame`, `fameTierName` | live JSON에 있음 / DTO 없음 | 없음 | 없음 |
| `rankedSeasonId`, `rankedRank`, `rankedRankName`, `rankedElo` | live JSON에 있음 / DTO 없음 | 없음 | 없음 |
| `highestSeasonRankedRank`, `highestSeasonRankedRankName`, `highestSeasonRankedElo` | live JSON에 있음 / DTO 없음 | 없음 | 없음 |
| `highestAllTimeRankedRank`, `highestAllTimeRankedRankName`, `highestAllTimeRankedElo` | live JSON에 있음 / DTO 없음 | 없음 | 없음 |
| tag, name, nameColor, icon.id, trophies, highestTrophies, expLevel, expPoints, challenge 자격, 3v3/solo/duo 승리 수, 구 PvE 최고 시간, totalPrestigeLevel, club | DTO 수용 | 저장 | API 응답 존재; 일부는 FE 모델·화면에서 미사용 |

표 근거: 실호출 JSON (`brawlstars-live-20261114.json`), [전체 외부 Player DTO](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/PlayerResponse.kt#L5), [worker 갱신·생성](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/Player.kt#L37), [PlayerEntity](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/player/PlayerEntity.kt#L27), [core-api 응답](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/PlayerResponse.kt#L5).

- 사용자 갱신은 같은 공식 클라이언트로 player와 battlelog를 받고, `BattleBuilder`를 거쳐 `PlayerUpdater.update()`에 넘긴다. 정기 player refresh 역시 같은 DTO를 받는다. 새 명성·랭크를 얻으려고 별도의 외부 제공자를 쓸 필요가 없다는 판단의 코드 근거다. [갱신 경로](../../../imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/player/PlayerRenewalService.kt#L55), [정기 refresh](../../../imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/player/PlayerRefreshService.kt#L40), [호출 계약](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/BrawlStarsApi.kt#L36)
- 외부 클라이언트에 unknown fields를 무시하는 테스트가 이미 있다. 이번 조사에서 이 테스트를 실행한 것은 아니므로 현재 배포 런타임까지 검증했다는 의미는 아니다. [테스트](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/test/kotlin/com/imstargg/client/brawlstars/BrawlStarsClientTest.kt#L57)
- `bestBossFightSpeedrunTimes`는 현재 공식 Swagger `Player`에 있지만 조사용 단일 player live JSON에는 없었다. 현재 DTO/DB에도 없다. 이를 항상 오는 필드로 단정하면 안 된다. 수집한 Swagger (`brawlstars-openapi-20261114.json`), 수집한 live JSON (`brawlstars-live-20261114.json`), [현재 PlayerResponse](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/PlayerResponse.kt#L5)
- 현재 `totalPrestigeLevel`은 전 구간 저장·전달되어 이름 옆 `PlayerPrestigeBadge`로 이미 표시된다. 이를 fame으로 혼동하면 안 된다. 용어집도 prestige를 “브롤러 트로피 누적 단계”로 정의한다. [PlayerHero](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/app/players/%5Btag%5D/_components/PlayerHero.tsx#L32), [용어집](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/docs/superglossary/glossary.md#L219)
- 현재 profile UI 숫자는 총 트로피·최고 트로피·3v3 승·합산 쇼다운 승이다. 현재/최고 경쟁전 UI는 없다. `qualifiedFromChampionshipChallenge`, `bestRoboRumbleTime`, `bestTimeAsBigBrawler`는 서버 API에는 있으나 FE `toPlayer()`에서 버린다. 경험치와 iconId는 FE 모델에는 남기지만 이 hero에서는 표시하지 않는다. [프로필 hero](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/app/players/%5Btag%5D/_components/PlayerHero.tsx#L64), [FE 매퍼](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/src/domain/player/mappers.ts#L46)

### Inferences

- 명성/경쟁전은 호출 비용을 늘리는 신규 endpoint 통합보다 DTO→worker→entity/schema→core-api→FE 확장이 핵심이다. 기존 사용자 행의 새 값은 수집 전까지 미확인 상태로 구분하고 다음 갱신 때 채우는 설계가 적합하다. 근거는 위 갱신·저장 경로와 현재 스키마다. [갱신](../../../imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/player/PlayerRenewalService.kt#L55), [현재 DB](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql#L2)
- 스키마를 바꾸는 구현 시 전체 `schema.sql`과 수동 적용용 증분 마이그레이션을 모두 준비해야 한다. core-api 계약 변경은 사용자 FE 동기화 대상이다. [백엔드 지침](../../../imstargg-backend/AGENTS.md), [루트 지침](../../../AGENTS.md)

### Gaps

- 위 결론은 현재 로컬 체크아웃과 조사 시점 공식 JSON에 대한 것이다. 운영 DB·배포 코드·과거 수집 성공 여부는 조회하지 않았다.
- 보충 표본: 0 트로피·경험치 1 계정은 `rankedSeasonId`·현재/시즌최고/역대최고 rank/Elo가 전부 0이며 모든 `*RankName`이 누락됐다. `fame=0`인데 `fameTierName="GLOBAL FAME I"`는 반환됐다. 따라서 rankName을 필수 문자열로 받거나 fameTierName의 존재만으로 명성 보유 여부를 표시하면 안 된다. 전체 계정 상태의 보장은 아니며 null/누락 정책은 이 표본과 공식 계약을 기준으로 설계해야 한다. 추가 live 원본 (`brawlstars-low-profile-live-20261114.json`)

## 이벤트 맵 이미지는 왜 없으며 기존 자산·이벤트 흐름은 무엇인가?

### Takeaway

현재 저장소에는 Brawlify/BrawlAPI 통합이 없고 공식 API 클라이언트와 자체 이미지 저장/CDN 경로만 있다. 화면의 이벤트 이미지는 실제 맵 배치 이미지가 아니라 게임 모드 아이콘이다. `BattleEvent` DTO/도메인/DB/FE에는 맵 이미지 URL이 없으며 이미지 타입에도 맵 이미지가 없다. [공식 API base URL](../../../imstargg-backend/client/brawlstars-client/src/main/resources/brawlstars-client.yml#L11), [이미지 타입](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageType.kt#L3), [이벤트 응답](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/BattleEventResponse.kt#L5), [이벤트 hero](../../../imstargg-frontend/app/events/%5Bid%5D/_components/EventHero.tsx#L15)

### Cited Findings

| 경로 | 현재 수집/보관 내용 | 빠지는 정보 |
|---|---|---|
| 공식 `/events/rotation` → 외부 DTO → rotation DB | event id/mode/modeId/map/modifiers, slotId, start/end | 맵 이미지 URL은 현재 공식 이벤트 DTO/스키마에 없음 |
| rotation DB → core-api `RotationBattleEventResponse` → FE | event, startTime, endTime | modifiers·slotId 미노출 |
| 관리자가 이벤트 등록 → `battle_event` | official id, mode 연결, 영문 map name, 별도 번역 message | 맵 이미지 미지원 |
| 관리자 mode image 업로드 → `brawlstars_image` → 자체 CDN | `BATTLE_EVENT_MODE_ICON`; `event/mode/icon/{id}.{ext}` | 맵 이미지용 타입/경로 없음 |

표 근거: [외부 rotation event DTO](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/ScheduledEventLocationResponse.kt#L3), [rotation 저장](../../../imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/brawlstars/task/BattleEventRotationSyncTask.kt#L38), [rotation DB](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql#L705), [rotation 응답](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/RotationBattleEventResponse.kt#L6), [admin 등록/업로드](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-admin/src/main/kotlin/com/imstargg/core/admin/application/BattleEventService.kt#L87), [이미지 key 규칙](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageEntity.kt#L35).

- 공식 API의 이벤트 ID와 저장된 `brawlStarsId`를 읽기 API에서 그대로 `id`로 내보낸다. 따라서 외부 맵 asset의 official id 매칭이 검증되면 그 ID를 직접 연결할 수 있다. [이벤트 repository](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BattleEventRepository.kt#L95)
- 조회 repository는 mode icon을 image table에서 찾고 `${cloudFrontProperties.baseUrl}/${storedName}`으로 URL을 만든다. 운영용 기본 CDN은 `https://cdn.imstargg.com`이다. [mode 아이콘 조립](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BattleEventRepository.kt#L80), [URL 조립](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BattleEventRepository.kt#L132), [설정](../../../imstargg-backend/core/core-api/src/main/resources/application.yml#L76)
- `BattleEventSyncItemWriter`는 미등록/불일치 이벤트를 알리고, 경쟁전 맵 목록은 수집한 `soloRanked` 통계 전투에서 시즌별로 만든다. 전수 맵 카탈로그나 이미지 동기화 배치가 아니다. 통계 허용 목록 밖 모드의 경쟁전 맵이 목록에서 빠질 수 있다고 코드 주석에 명시되어 있다. [동기화 writer](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/brawlstars/BattleEventSyncItemWriter.kt#L28), [경쟁전 맵 생성 제약](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/brawlstars/BattleEventSyncItemWriter.kt#L125)
- Brawlify CDN은 official API와 BrawlAPI ID를 직접 연결하는 `/maps/regular/{id}.png`를 문서화한다. 본 조사에서는 외부 agent가 확인한 자료이며 최신 live 이미지/사용 조건은 external_sources 노트를 함께 확인해야 한다. [Brawlify CDN 공식 README](https://github.com/Brawlify/CDN)

### Inferences

- 우선 맵 이미지 nullable URL을 조회 모델·API·FE에 추가하고 외부 CDN URL을 쓰는 경로는 자체 DB asset 저장 경로를 만들지 않고도 가능하다. 자체 CDN으로 복제·관리하려면 이미지 타입/경로와 수집·업로드 흐름까지 확장해야 한다. 어떤 선택이든 mode icon과 map image를 별도 필드로 유지하는 편이 기존 UI 의미를 보존한다. [현재 이미지 enum](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageType.kt#L3), [현재 이벤트 응답](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/BattleEventResponse.kt#L5), [현재 hero](../../../imstargg-frontend/app/events/%5Bid%5D/_components/EventHero.tsx#L15)
- modifiers는 이미 보관하므로 외부 API 추가 호출이나 DB 추가 컬럼 없이 조회 모델과 UI를 연결할 수 있다. [rotation 저장](../../../imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/brawlstars/task/BattleEventRotationSyncTask.kt#L43), [현재 rotation 응답](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/RotationBattleEventResponse.kt#L6)

### Gaps

- 전체 저장소에서 `brawlify|brawlapi`를 검색해 참조가 없었지만, 배포 환경 또는 사람이 별도로 실행하는 외부 동기화 작업의 유무까지 증명한 것은 아니다.
- 모든 게임 내 map id가 외부 이미지에 존재하는지는 전체 데이터 대조가 필요하다. 미등록/신규/삭제 맵의 이미지 부재 처리도 필요하다.

## 이미 받아서 버리는 유용한 데이터와 기존 경쟁전 표시의 의미는?

### Takeaway

현재 수집 응답에서 유실되는 실용적 후보는 명성/랭크 외에도 브롤러 현재·최고 연승, 스킨, 전투 참가자 상세 성과다. 반면 가젯·기어·스타파워·하이퍼차지·버피 소유 정보는 이미 연결되어 있다. 기존 전투의 경쟁전 배지는 프로필 랭크가 아니라 해당 전투의 참가자 `brawler.trophies` 값을 해석한 것이다. [외부 브롤러 DTO](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/BrawlerStatResponse.kt#L3), [worker 저장](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/Player.kt#L62), [전투 참가자 DTO](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/BattleResultPlayerResponse.kt#L3), [경쟁전 배지 변환](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BattleRepository.kt#L101)

### Cited Findings

| 필드/기능 | 현재 상태 | 구체적 손실 지점 |
|---|---|---|
| `brawlers[].currentWinStreak`, `maxWinStreak` | 외부 DTO 수용, 저장/응답/화면 없음 | worker `Player.update()`가 power/rank/trophies/highestTrophies/prestige만 저장 |
| `brawlers[].skin` | 외부 DTO 수용, 저장/응답/화면 없음 | 동일; 현재 카드는 기본 portrait만 사용 |
| `brawlers[].rank`, `highestTrophies`, `prestigeLevel` | DB/API/FE 모델 존재 | 현 브롤러 카드에서는 직접 숫자로 표시하지 않음; 뱃지는 `trophies` 입력으로 계산 |
| `icon.id` | DB/API/FE 모델 존재 | `PlayerAvatar`는 iconId를 받지 않고 name 이니셜 표시 |
| `gears`, `starPowers`, `gadgets`, `hyperCharges`, `buffies` | ID/소유 상태 저장, 조회 응답, 화면 있음 | `gears[].level`은 transport에는 있으나 소유 저장에는 ID만 사용 |
| battle 참가자 `stats` | 실제 JSON에 존재, DTO 없음 | `BattleResultPlayerResponse`에 tag/name/brawler/brawlers만 있음 |

표 근거: [BrawlerStatResponse](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/BrawlerStatResponse.kt#L3), [worker 업데이트](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/Player.kt#L62), [소유 아이템 저장](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/Player.kt#L105), [gear transport](../../../imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/GearStatResponse.kt#L3), [브롤러 응답](../../../imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/PlayerBrawlerResponse.kt#L5), [FE 매퍼](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/src/domain/player/mappers.ts#L64), [카드](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/app/players/%5Btag%5D/_components/PlayerBrawlerCard.tsx#L13), [소유 표시](../../../imstargg-frontend/app/players/%5Btag%5D/_components/PlayerBrawlerOwnership.tsx#L86), [아바타](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/src/components/primitives/PlayerAvatar.tsx#L9), 실호출 (`brawlstars-live-20261114.json`), [참가자 DTO](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/BattleResultPlayerResponse.kt#L3).

- live battlelog 참가자 `stats`에는 `kills`, `deaths`, `damageDealt`, `healing`, `damageTaken`, `modeStat:{type,value}`가 관찰됐다. 현재 `BattleBuilder`/`PlayerUpdater`도 이를 저장하지 않는다. 전투별 기여 지표 UI 또는 통계의 원천 후보이지만, 모든 모드/전투가 제공하는지는 별도 검증이 필요하다. live JSON (`brawlstars-live-20261114.json`), [전투 구성](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/BattleBuilder.kt#L67), [참가자 저장](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/player/PlayerUpdater.kt#L132)
- 현재 battle 참가자의 tier 경로: 외부 `brawler.trophies` → `BattleTeamPlayerEntityBrawler.trophies` → `battleType == SOLO_RANKED`일 때 `SoloRankTier.of(trophies)` → `BattlePlayer.soloRankTier` → `RankTierIcon`. 이때 트로피와 trophyChange는 API에서 null로 바꿔 UI가 트로피로 오해하지 않게 한다. [builder](https://github.com/no-commit-today/imstargg-v2/blob/8d297a818244fb4ffc20df3fc2d35371f7ca8bf9/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/BattleBuilder.kt#L77), [repository](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BattleRepository.kt#L101), [트로피 null 처리](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BattleRepository.kt#L118), [UI](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/app/players/%5Btag%5D/_components/battle/BattlePlayerRow.tsx#L62)
- `SoloRankTier`는 Bronze 1~3=1~3, Silver=4~6, Gold=7~9, Diamond=10~12, Mythic=13~15, Legendary=16~18, Master=19~21, Pro=22다. `of()`의 범위 밖 값 처리는 `<1 → BRONZE_1`, 나머지 → `PRO`다. FE에는 이 enum 및 티어 스티커 자산이 이미 있다. [서버 enum](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/SoloRankTier.kt#L3), [FE 티어](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/src/api/types.ts#L386), [티어 이미지](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-frontend/src/domain/battle/tierLabels.ts#L14)
- 용어집은 경쟁전=`solo rank`, 전투 유형=`SOLO_RANKED`, 티어=`tier`, 연승=`win streak`, 스킨=`skin`을 정의한다. fame은 현재 용어집 검색에서 발견되지 않았다. [경쟁전](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/docs/superglossary/glossary.md#L27), [연승](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/docs/superglossary/glossary.md#L141), [티어](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/docs/superglossary/glossary.md#L208)
- 공식 API 스펙 변경 수집·정규화·이전 스냅샷 비교·변경 알림 기능이 이미 존재한다. 추가 필드를 발견하는 기반은 있으나 DTO 변경을 자동 적용하는 기능은 아니다. [스펙 추적 task](../../../imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/brawlstars/task/BrawlStarsApiSpecTrackTask.kt#L14)

### Inferences

- 프로필 현재/최고 랭크는 battlelog의 최근 티어를 추정해서 쓰지 말고 공식 `ranked*`/`highest*Ranked*`를 직접 수용하는 것이 정확하다. 과거 전투 배지와 현재 프로필 정보는 시간 기준과 의미가 다르다. 직접 랭크 live JSON (`brawlstars-live-20261114.json`), [전투 경로](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BattleRepository.kt#L101)
- 기존 `SoloRankTier.of()`를 프로필에 그대로 재사용하면 실제 확인된 rank=0 표본이 브론즈1로 표시된다. 0/미등급 처리가 별도로 필요하다. 미래 새 티어 값을 모두 Pro로 바꾸는 것도 정보 손실이므로 raw 값/공식 이름을 보존하는 방식을 검토할 수 있다. [fallback](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/SoloRankTier.kt#L31), 0 표본 (`brawlstars-low-profile-live-20261114.json`)
- 구현 우선순위 후보: (1) 명성·현재/시즌최고/역대최고 랭크, (2) 이벤트 맵 이미지와 profile icon, (3) 이미 DTO에 있는 연승, (4) modifiers UI, (5) 전투 `stats` 저장·표시. 상세 전투 통계는 참가자 데이터와 집계 모델까지 설계가 필요하여 단순 프로필/이미지 확장보다 범위가 크다. [Player DTO](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/PlayerResponse.kt#L5), [참가자 저장](https://github.com/no-commit-today/imstargg-v2/blob/51e896bfd2f5fe01d61d44f110ca5d78679bc9f2/imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/player/PlayerUpdater.kt#L132)

### Gaps

- 현재·최고 승리 연속 기록, 스킨, 전투 stats를 저장하지 않았던 과거 데이터는 현재 코드/DB에 없으므로 기존 이력 전체 복원을 보장할 수 없다.
- 조회한 모든 소유 아이템 정보가 장착 여부라는 뜻은 아니다. 현재 모델은 `owned`이며, 이를 전투 장착 loadout으로 소개하면 안 된다. [조회 응답](../../../imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/PlayerBrawlerResponse.kt#L12)
- 이번 작업은 읽기 전용 코드 분석이며 실행 코드 변경·테스트 실행·DB 변경을 하지 않았다. 유일한 생성 파일은 이 조사 노트다.
