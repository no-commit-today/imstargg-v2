# 전체 수집 전투 (계획 B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 워커가 풀 전체에서 플레이어를 뽑아 전투 기록의 7일 안 전투를 필터 없이 새 테이블 둘(`collection_full_battle`, `collection_full_battle_team_player`)에 저장하고, 등록 잡이 그 참가자 태그를 풀에 표시 없이 등록한다. **꺼진 채로 배포한다.**

**Architecture:** 통계 수집과 따로 도는 스케줄 하나를 core-worker 에 더한다. 틱은 일을 전용 실행기에 넘기고 바로 돌아오며 한 번에 하나만 돈다. 공식 API 응답에서 바로 헤더와 팀원 줄을 만든다(지금의 전투 모델과 `BattleBuilder` 를 거치지도 고치지도 않는다). 팀원 줄은 줄 하나가 브롤러 하나(`brawler_idx`)다. 헤더는 시퀀스로 ID 를 받아 묶어 넣는다. 새 테이블 둘은 자기 파티션 함수 둘을 갖고, 기존 함수 둘은 건드리지 않는다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Data JPA(Hibernate 7.4), Spring Batch 6, PostgreSQL 18(일 파티션), JUnit Jupiter · mockk · springmockk · AssertJ, Gradle, `architecture-test`

**Spec:** `docs/superpowers/specs/2026-12-13-collection-battle-full-design.md` (결정 2 · 3 · 6 · 7 · 13 ~ 19 · 25 ~ 30, 3.1 · 3.2 · 3.4, 4.1 · 4.4, 5.3 · 5.4, 6.1 ~ 6.3, 7장, 8장)

**먼저 있어야 하는 것:** 계획 A(`docs/superpowers/plans/2026-12-13-collection-player-statistics-target.md`)가 `develop` 에 들어가 있고 운영에서 7일을 본 뒤다. 이 계획은 계획 A 의 다음을 쓴다.
- `CollectionPlayerEntity(brawlStarsTag, statsTarget)`, `@DynamicUpdate`
- `CollectionPlayerTargetReader.read(neededCount: Int, rate: CollectionPlayerCandidateRate, isTarget: (CollectionPlayerEntity) -> Boolean): CollectionPlayerTargets` — 조건에 맞는 플레이어를 후보 읽기 3번 안에 채운다. `CollectionPlayerTargets(players, idCount, candidateCount, targetCount, readCount)`
- `CollectionPlayerCandidateRate()` — 처음 값 0.85
- `CollectionPlayerSyncJobItemWriter<TBattle : Any>(repository, tagsOf, statsTarget, stepLabel, date)`
- `CollectionPlayerSyncJobConfig.LOOKBACK_DAYS`(7)
- `CollectionPlayerStatusUpdater.markBattleLogUnavailable(id)`

**기준 가정 (쓰는 시점 2026-12-13. 실행 전에 다시 본다):**
- 통계 원본 테이블의 이름은 아직 `stats_*` 다. 이름 변경 설계가 먼저 나갔으면 이 계획이 기존 것을 가리키는 이름(테이블, `TRUNCATE` 문, 잡 이름, 문서의 SQL)을 그때의 이름으로 바꿔 읽는다.
- 전적 설계(`brawler_idx` · 응답 · 프런트)는 나가지 않았다. 나갔더라도 이 계획은 전투 모델을 쓰지 않으므로 그대로다. `BattleResultResponse` 에 필드가 더 생겼으면 Task 1 의 `level` 을 그 뒤에 더한다.
- 등록 잡의 묶어 넣기는 설계 5.2 의 측정에서 넣기가 병목으로 나왔을 때만 이 계획 앞에 따로 한다. 이 계획에는 없다.

**실행할 브랜치:** 계획 A 가 들어간 `develop` 에서 `feature/collection-full-battle` 을 딴다.

## Global Constraints

- 모든 명령은 `imstargg-backend` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …` 로 돌린다. 같은 워크트리에서 Gradle 을 둘 이상 동시에 돌리지 않는다.
- 태스크마다 커밋 전에 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`.
- 구조 검사의 고정 목록(`ProductionPinnedViolations.kt`)을 늘리지 않는다. 문자열 SQL 은 이미 목록에 있는 두 파일(`CollectionBattleTeamPlayerJdbcRepository.kt`, `PartitionManageJobConfig.kt`) 안에만 더한다. QueryDSL 쓰기와 JPQL 을 쓰지 않는다.
- DB 전용 문장(`on conflict`, `?::jsonb`)을 쓰지 않는다. 테스트 DB 는 H2 이고 스키마는 엔티티에서 만들어진다. **새 테이블 둘 모두 `@Entity` 가 있어야 한다**(팀원 줄은 JDBC 로 쓰지만 테이블 생성과 `CleanUp.all()` 에 필요하다).
- 값 규칙은 DB 제약이 아니라 `init` `require` 로 지킨다. 유니크 인덱스는 둔다.
- 테스트 클래스에 `@Tag("context")` 를 적지 않는다.
- 파일 하나에 클래스 하나. 아래 Interfaces 의 코드 블록에 클래스가 여럿 보여도 파일은 클래스마다 따로다(`CollectionFullBattlePlayerTag`, `CollectionFullBattleTeamPlayer`, `…TeamPlayerStats`, `…BannedBrawler`, `…WriteResult` 등).
- `domain` 패키지의 클래스는 `implement` 와 db-core 의 타입을 import 하지 못한다(구조 검사의 `DOMAIN_PURITY`). 셈은 수만 받는다.
- 컴파일 확인은 테스트 소스까지 한다(`./gradlew compileTestKotlin`).
- 컬럼 이름은 엔티티에 `@Column(name = …)` 으로 밝혀 적는다(`brawlstars_tag` 처럼 자동 이름과 다른 것이 있다).
- **기존 것을 고치지 않는다:** `Battle` · `BattleBuilder` · `BattleLogReader` · `CollectionBattleAggregateApplier` · `PlayerUpdater`, `create_partitions` · `drop_old_partitions` 의 함수 블록(한 글자도), `CollectionBattleTeamPlayerTable` enum · `CollectionBattleTeamPlayerRow`, `BrawlStarsApiFailure` · 분류기. 통계 원본 쓰기의 0 · 빈 문자열 규칙을 고정한 테스트를 바꾸지 않는다.
- 응답에 없는 값은 NULL 이다. 0 이나 빈 문자열로 바꾸지 않는다.
- 이름: 테이블 `collection_full_battle` · `collection_full_battle_team_player`, ID 열 `collection_full_battle_id`, 시퀀스 `collection_full_battle_seq`(증가 폭 100), 코드의 머리 `CollectionFullBattle`, 설정 `app.schedule.collection-full-battle`. `stats_` 머리를 쓰지 않는다. 새 이름을 짓기 전에 `docs/superglossary/glossary.md` 를 읽는다.
- 전체 수집의 설정 기본값은 꺼짐이고, 이 계획은 어느 프로필에서도 켜지 않는다.
- 커밋 메시지는 Conventional Commits, 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. `--amend` 하지 않는다.

## 이 계획이 정한 것 (설계가 맡겼거나 비워 둔 것)

| 무엇 | 정한 것 | 까닭 |
|---|---|---|
| 팀원 줄을 넣는 길 | 기존 JDBC 저장소 파일 안에 새 함수와 새 줄 클래스. enum 에는 넣지 않는다 | 그 파일은 이미 문자열 SQL 고정 목록에 있다. enum 과 기존 줄 클래스는 통계 원본의 필수 열에 묶여 있다 |
| 파티션 함수 | 새 함수 둘(`create_collection_full_battle_partitions`, `drop_old_collection_full_battle_partitions`). 본문은 기존 함수의 사본에서 테이블 배열만 다르다 | 기존 블록을 건드리지 않으면 옛 배치 이미지의 호출과 `PartitionFunctionSqlTest` 의 기존 단언이 그대로 듣는다 |
| 보관 | `FULL_BATTLE_RETENTION_DAYS = 14` | 결정 25. 등록 잡이 `d−7` 을 읽으므로 9 이상이어야 한다(가드 테스트) |
| 빈 밴 객체(번호 0), 종류 없는 모드 수치 | 없는 것으로 본다(NULL) | `BattleBuilder` 와 같은 규칙. 표본 142,911판에 없었다 |
| 만들 수 없는 전투(팀도 플레이어도 없거나 비었다, 브롤러가 없거나 빈 배열이다) | **그 전투만 건너뛰고** 요약 로그에 `unbuildableBattles` 로 센다. 같은 호출의 나머지 전투는 저장한다 | 4차 검토에서 두 검토자가 같았다. 필터가 없어 새 모드의 낯선 응답을 통계 수집보다 먼저 만난다. 한 판 때문에 나머지 24판을 버리면 표본이 조용히 빠진다. 응답 자체를 읽지 못한 호출(역직렬화 실패)은 지금처럼 그 호출이 실패다. 팀원 줄이 없는 헤더는 절대 저장하지 않는다(다음 날 등록 잡이 그 헤더에서 실패한다) |
| `has_brawler_list` 의 뜻 | 어느 플레이어든 `brawler` 가 없으면(= 배열로 왔으면) 참 | 지금의 `brawlersExpanded` 와 같은 술어 |
| 유니크 충돌의 재시도 | 3번까지(처음 1 + 다시 2), 사이 100ms. 손으로 돈다(`@Retryable` 을 쓰지 않는다) | 다시 한 수를 요약 로그에 세야 한다 |
| 429 | `ResponseError` 가운데 상태 코드 429. 따로 세고, 그 틱의 남은 플레이어를 부르지 않는다(지금 설정은 한 틱에 한 명이라 남은 호출이 없다. `player-count` 를 올렸을 때를 위해 둔다) | 결정 27 |
| 켜고 끄는 법 | 조건부 빈(`enabled`). 운영은 배포 값의 환경 변수 `APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED` | 이미지 빌드 없이 파드만 바뀐다 |
| 시작 호출량 | `interval: 12s`, `player-count: 1` (파드 둘에 하루 14,400 호출) | 결정 9 |

## Review Focus

1. **한 플레이어가 브롤러를 배열로 냈는데 길이가 1 이다.** 한 줄로 저장되고 `has_brawler_list` 가 참이어야 한다(배열로 왔다는 사실을 잃지 않는다). → Task 4.
2. **응답에 `trophyChange` 가 0 으로 온 전투와 아예 없는 전투.** 0 과 NULL 로 갈려 저장돼야 한다. → Task 4.
3. **두 파드가 같은 전투를 동시에 넣는다.** 헤더는 하나만 남고, 팀원 줄 없는 헤더와 헤더 없는 팀원 줄이 없어야 한다. → Task 5(H2 의 롤백 테스트)와 Task 8(로컬 PostgreSQL 의 두 세션).
4. **켜는 날, 전투 날짜가 6일 전인 전투.** 날짜 파티션에 들어가야 하고 기본 파티션에 쌓이면 안 된다. H2 에서는 드러나지 않으므로 로컬 PostgreSQL 에서 본다. → Task 3.
5. **전체 수집이 넣은 태그가 이미 표시된 줄로 풀에 있다.** 표시가 꺼지면 안 된다. → Task 7.

---

### Task 1: 응답 클래스에 `level` (brawlstars-client)

**Files:**
- Create: `imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/BattleResultLevelResponse.kt`
- Modify: `…/response/BattleResultResponse.kt`
- Test: `imstargg-backend/client/brawlstars-client/src/test/kotlin/com/imstargg/client/brawlstars/BrawlStarsClientTest.kt` 에 더한다. 이 테스트는 `RestClient` + `MockRestServiceServer` 로 운영과 같은 HTTP 변환기를 지난다. 리포에 Jackson 2 와 3 이 함께 있어 `ObjectMapper` 를 직접 만들면 운영과 다른 것으로 읽게 된다

**Interfaces:**
- Produces:

```kotlin
data class BattleResultLevelResponse(val id: Int? = null, val name: String? = null)
// BattleResultResponse 의 **맨 끝**에: val level: BattleResultLevelResponse? = null
```

  맨 끝 · 기본값이어야 워커 테스트의 기존 생성자 호출이 깨지지 않는다.

- [ ] **Step 1: 실패하는 테스트** — 프로젝트의 JSON 매퍼(클라이언트가 쓰는 것)로 읽는다:

```kotlin
@Test fun `난이도가 있으면 읽는다`()             // "level":{"name":"Impossible VI","id":10} → id 10, name "Impossible VI"
@Test fun `난이도가 없으면 null 이다`()
@Test fun `난이도의 키가 하나만 와도 읽기가 깨지지 않는다`() // {"name":"X"} → id null · {"id":3} → name null · {} → 둘 다 null
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :client:brawlstars-client:test --tests "*BrawlStarsClientTest"`
- [ ] **Step 3: 두 파일을 고친다**
- [ ] **Step 4: 통과와 전체 컴파일** — 같은 명령 + `./gradlew compileTestKotlin`
- [ ] **Step 5: 커밋** — `feat(client): 전투 응답의 난이도(level)를 받는다`

---

### Task 2: 새 테이블 둘과 저장소 (db-core)

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql` (통계 원본 블록 뒤, `stats_player` 앞)
- Create: `…/resources/db/migration/V261214__create_collection_full_battle.sql` (계획 A 의 `V261213__…` 뒤. 파티션 함수는 Task 3 이 같은 파일에 더한다)
- Create (모두 `…/db/core/brawlstars/collection/`): `CollectionFullBattleEntity.kt`, `CollectionFullBattleTeamPlayerEntity.kt`, `CollectionFullBattleTeamPlayerEntityKey.kt`, `CollectionFullBattleTeamPlayerRow.kt`, `repository/CollectionFullBattleJpaRepository.kt`, `repository/CollectionFullBattleJpaRepositoryCustom.kt`, `repository/CollectionFullBattleJpaRepositoryCustomImpl.kt`, `repository/CollectionFullBattlePlayerTag.kt`
- Modify: `…/repository/CollectionBattleTeamPlayerJdbcRepository.kt`
- Test: `CollectionFullBattleEntityMappingTest.kt`, `repository/CollectionFullBattleJpaRepositoryCustomTest.kt`, `repository/CollectionBattleTeamPlayerJdbcRepositoryTest.kt`(더함), `CollectionFullBattleTeamPlayerRowTest.kt`

**Interfaces:**
- Produces:

```kotlin
@Entity @Table(name = "collection_full_battle", indexes = [Index(name = "uk_collection_full_battle__battle_date_battle_key", columnList = "battle_date, battle_key", unique = true)])
class CollectionFullBattleEntity(
    val battleKey: String, val battleAt: Instant,
    val eventBrawlStarsId: Long, val eventModeBrawlStarsId: Long, val eventMode: String, val eventMap: String?,
    val mode: String?, val type: String?, val result: String?, val battleRank: Int?,
    val duration: Int?, val trophyChange: Int?, val starPlayerBrawlStarsTag: String?,
    val levelBrawlStarsId: Int?, val levelName: String?,
    val hasBrawlerList: Boolean, val playerBrawlStarsTag: String,
) : BaseTimeEntity() {
    val battleDate: LocalDate = battleAt.toKoreaLocalDate()   // 기존 헤더와 같은 식
    val id: Long? = null  // @Id @GeneratedValue(SEQUENCE) @SequenceGenerator(sequenceName = "collection_full_battle_seq", allocationSize = 100), 열 collection_full_battle_id
}

data class CollectionFullBattleTeamPlayerRow(
    val battleDate: LocalDate, val battleId: Long, val teamIdx: Int, val playerIdx: Int, val brawlerIdx: Int,
    val brawlStarsTag: String, val name: String,
    val brawlerBrawlStarsId: Long, val brawlerName: String?, val brawlerPower: Int, val brawlerTrophies: Int, val brawlerTrophyChange: Int?,
    val stats: CollectionBattleTeamPlayerStatsEmbeddable? = null,
    val bannedBrawlerBrawlStarsId: Long? = null, val bannedBrawlerName: String? = null,
) { init { require(brawlerIdx >= 0); require(brawlerIdx == 0 || (stats == null && bannedBrawlerBrawlStarsId == null && bannedBrawlerName == null)) { "플레이어 값은 순번 0 줄에만 둔다" }; require(bannedBrawlerBrawlStarsId != null || bannedBrawlerName == null) { "번호 없는 밴 이름은 없다" } } }

interface CollectionFullBattleJpaRepositoryCustom {
    fun findAllBattleKeys(battleDates: Collection<LocalDate>, battleKeys: Collection<String>): Set<String>
}

// CollectionBattleTeamPlayerJdbcRepository 에 더한다
fun saveAllFullBattleTeamPlayers(rows: List<CollectionFullBattleTeamPlayerRow>)
/** 순번 0 줄(플레이어마다 한 줄)의 태그. battleId 로 묶음에 든 전투를 가릴 수 있게 함께 준다 */
fun findAllFullBattlePlayerTags(battleDates: Collection<LocalDate>, fromBattleId: Long, toBattleId: Long): List<CollectionFullBattlePlayerTag>
data class CollectionFullBattlePlayerTag(val battleId: Long, val brawlStarsTag: String)
```

- 헤더의 모든 열은 `updatable = false` 다. 열의 빈 값 허용은 설계 3.1 의 표를 그대로 따른다(`event_map`, `mode`, `type`, `result`, `battle_rank`, `duration`, `trophy_change`, `star_player_brawlstars_tag`, `level_*` 가 NULL 허용). 길이는 통계 원본 헤더와 같다. `level_name` 은 `varchar(65)`.
- 팀원 테이블의 열은 통계 원본 팀원 테이블에 `brawler_idx int not null` 을 더한 것이고, `brawler_name` · `brawler_trophy_change` 는 NULL 허용 · 기본값 없음이다. 기본 키는 `(battle_date, collection_full_battle_id, team_idx, player_idx, brawler_idx)`.
- `CollectionFullBattleTeamPlayerEntity` 는 H2 스키마용이다(`@IdClass`, 열 정의는 위 표). 운영 코드는 이 엔티티로 쓰지 않는다. KDoc 에 적는다. **`BaseCollectionBattleTeamPlayerEntity` 를 잇지 않는다**(그 클래스는 브롤러 이름과 트로피 변화가 `nullable = false` 라 H2 에 NOT NULL 이 걸린다).
- 헤더는 날짜가 달라도 ID 가 겹치지 않는다(시퀀스 하나). ID 를 손으로 넣거나 시퀀스를 되돌리지 않는다. 읽을 때는 지금의 수집 헤더처럼 날짜와 ID 를 함께 건다.
- 스키마(운영): 두 테이블 모두 `partition by range (battle_date)` + `_default` 파티션. 헤더의 기본 키는 `(collection_full_battle_id, battle_date)`, ID 기본값은 `nextval('collection_full_battle_seq')`, 시퀀스는 `increment by 100`. `created_at` · `updated_at` 은 `timestamptz not null default now()`. `teams` 열은 없다.
- 밴은 기존 `CollectionBattleTeamPlayerBannedBrawlerEmbeddable` 을 쓰지 않는다(그 이름 필드는 널을 받지 않는다). 수치는 기존 `CollectionBattleTeamPlayerStatsEmbeddable` 을 쓴다(종류 없는 모드 수치는 Task 4 가 없는 것으로 만들어 넘긴다).
- 기존 JDBC 저장소의 널 도우미(`setIntOrNull` 등)를 그대로 쓴다.

- db-core 의 컨텍스트 테스트(`@DataJpaTest`)는 테스트를 트랜잭션으로 감싼다. 시퀀스 ID 는 `save` 때 SQL 이 나가지 않으므로, 유니크 충돌은 `flush()` 에서 기대하고, 저장한 값을 다시 읽는 단언은 `flush()` 와 `clear()` 뒤에 한다.

- [ ] **Step 1: 실패하는 테스트**

```kotlin
// CollectionFullBattleEntityMappingTest : DbCoreContextTest()
@Test fun `없는 값은 NULL 로 저장된다`()                   // type · eventMap · result · trophyChange · level 을 null 로 저장하고 다시 읽는다
@Test fun `트로피 변화 0 과 없음이 갈린다`()               // 0 을 넣은 줄은 0, null 을 넣은 줄은 null
@Test fun `헤더 여럿을 저장하면 ID 가 서로 다르다`()        // saveAll 150건(할당 크기 100 을 넘긴다)
@Test fun `같은 날짜와 키의 헤더를 두 번 넣으면 실패한다`() // DataIntegrityViolationException
@Test fun `전투 날짜는 전투 시각의 한국 날짜다`()           // 2026-12-12T15:30:00Z → 2026-12-13
// CollectionFullBattleJpaRepositoryCustomTest
@Test fun `날짜와 키가 모두 맞는 키만 준다`()               // 같은 키 · 다른 날짜는 빠진다. 빈 입력은 빈 집합
// CollectionBattleTeamPlayerJdbcRepositoryTest
@Test fun `전체 수집의 팀원 줄을 넣고 순번 0 줄의 태그를 읽는다`() // 듀얼 한 플레이어 3줄 → 태그 1건. ID 범위 밖 · 다른 날짜는 빠진다
@Test fun `전체 수집의 팀원 줄은 없는 값을 NULL 로 넣는다`()       // brawlerName · brawlerTrophyChange · stats · 밴. jdbcTemplate 로 다시 읽어 단언한다
// CollectionFullBattleTeamPlayerRowTest
@Test fun `순번 1 이상에 수치나 밴을 두면 만들 수 없다`()
@Test fun `순번이 음수면 만들 수 없다`()
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :infrastructure:db-core:test --tests "*CollectionFullBattle*" --tests "*CollectionBattleTeamPlayerJdbcRepositoryTest"`
- [ ] **Step 3: 엔티티 · 줄 클래스 · 저장소를 만든다**
- [ ] **Step 4: `schema.sql` 과 마이그레이션의 테이블 부분을 쓴다** (둘의 DDL 은 글자까지 같다)
- [ ] **Step 5: 통과** — 같은 명령 → PASS
- [ ] **Step 6: 커밋** — `feat(db-core): 전체 수집 전투의 헤더와 팀원 줄 테이블을 더한다`

---

### Task 3: 파티션 함수와 파티션 잡

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/partition-manage.sql` (끝에 새 함수 둘. 기존 블록은 그대로)
- Modify: `…/db/migration/V261214__create_collection_full_battle.sql` (새 함수 둘과 첫 파티션 만들기)
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/brawlstars/job/collection/PartitionManageJobConfig.kt`
- Test: `…/db-core/src/test/…/collection/PartitionFunctionSqlTest.kt`, `…/core-batch/src/test/…/job/collection/PartitionManageJobConfigTest.kt`, `PartitionRetentionLookbackTest.kt`

**Interfaces:**
- Produces:
  - SQL 함수 `create_collection_full_battle_partitions(base_date date, days_ahead int)`, `drop_old_collection_full_battle_partitions(base_date date, retention_days int)`. 본문은 기존 함수의 사본이고 `tables_in_lock_order` 만 `ARRAY['collection_full_battle', 'collection_full_battle_team_player']` 다(워커가 쓰는 차례: 헤더 → 팀원 줄).
  - `PartitionManageJobConfig.FULL_BATTLE_RETENTION_DAYS = 14`. 기존 두 스텝 뒤에 새 스텝 둘(`collectionFullBattlePartitionCreateStep`, `collectionFullBattlePartitionDropStep`)을 잇는다. 만들기는 `(date, DAYS_AHEAD)`, 지우기는 `(date, FULL_BATTLE_RETENTION_DAYS)`.
  - 마이그레이션 끝의 첫 파티션 만들기(설계 3.4). DB 세션이 UTC 여도 맞게 한국 날짜로 준다:

```sql
-- 켜는 날의 지난 7일과 앞 7일(15개). 기존 테이블은 지난 날짜의 파티션이 이미 있지만 새 테이블에는 없다.
-- 배포가 하루 넘게 밀리면 이 문장을 다시 돌린다(있는 파티션은 건너뛴다).
select create_collection_full_battle_partitions(((now() at time zone 'Asia/Seoul')::date - 7), 14);
```

- [ ] **Step 1: 실패하는 테스트**

```kotlin
// PartitionFunctionSqlTest — 기존 테스트 둘은 고치지 않는다(`V261119f…` 를 읽는다). 새 함수 둘은 새 마이그레이션 파일을 따로 읽는다
@ParameterizedTest @ValueSource(strings = ["create_collection_full_battle_partitions", "drop_old_collection_full_battle_partitions"])
fun `전체 수집 전투의 파티션 함수는 마이그레이션과 partition-manage_sql 이 같다`(functionName: String)
@ParameterizedTest /* 같은 둘 */
fun `전체 수집 전투의 파티션 함수는 헤더 다음 팀원 줄의 차례로 테이블을 다룬다`(functionName: String)
@Test fun `기존 파티션 함수는 전체 수집 전투의 테이블을 다루지 않는다`()   // 기존 두 블록의 배열이 테이블 넷 그대로
@Test fun `전체 수집 전투의 파티션 함수는 테이블 배열만 빼면 기존 함수와 본문이 같다`() // 함수 이름과 배열 줄을 지운 뒤 비교. 사본이 따로 흘러가지 않게
// PartitionRetentionLookbackTest 옆에
@Test fun `전체 수집 전투의 보관은 등록 잡이 다시 읽는 날짜보다 길다`()   // FULL_BATTLE_RETENTION_DAYS >= CollectionPlayerSyncJobConfig.LOOKBACK_DAYS + 2
// PartitionManageJobConfigTest
@Test fun `잡은 기존 스텝 둘 뒤에 전체 수집 전투의 스텝 둘을 돈다`()   // 기존 테스트 `원본 전투의 일 파티션만 관리한다` 의 containsExactly(둘)를 넷으로 **바꾼다**(더하기만 하면 기존 테스트가 실패한다). 테스트 이름도 뜻에 맞게 바꾼다
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :infrastructure:db-core:test --tests "*PartitionFunctionSqlTest" && ./gradlew :core:core-batch:test --tests "*Partition*"`
- [ ] **Step 3: 함수 · 마이그레이션 · 잡을 고친다**
- [ ] **Step 4: 통과** — 같은 명령 → PASS
- [ ] **Step 5: 로컬 PostgreSQL 18 에서 본다** (H2 는 파티션 · 함수를 지나지 않는다)

  1. **계획 A 까지의 스키마**(이 브랜치를 따기 전의 `schema.sql` · `partition-manage.sql`)를 올린 DB 에 마이그레이션 파일을 돌린다(두 번 돌려도 성공해야 한다). 새 테이블이 이미 든 `schema.sql` 을 먼저 올리면 마이그레이션에서 테이블 만들기가 빠져도 통과한다. 따로, 빈 DB 에 이 브랜치의 `schema.sql` · `partition-manage.sql` 만 올린 뒤 첫 파티션 문장을 돌려 같은 결과인지도 본다.
  2. `select count(*) from pg_inherits i join pg_class p on p.oid = i.inhparent where p.relname = 'collection_full_battle'` → 16(날짜 15 + 기본 1). 팀원 테이블도 16.
  3. 전투 날짜가 오늘 − 6 인 헤더와 팀원 줄을 넣는다 → `select count(*) from collection_full_battle_default` 가 0.
  4. `select drop_old_collection_full_battle_partitions(<오늘 + 9>, 14)` → 오늘 − 7, − 6 의 파티션이 사라지고 오늘 − 5 는 남는다.
  5. `select drop_old_partitions(<오늘>, 45)` 와 `select create_partitions(<오늘>, 7)` 이 새 테이블의 파티션 수를 바꾸지 않는다.
  6. 기본 파티션에 줄을 넣어 둔 뒤 그 날짜의 파티션을 만들면 줄이 옮겨지고 ID 가 그대로다.

  결과를 커밋 메시지 본문에 적는다.

- [ ] **Step 6: 커밋** — `feat(batch): 전체 수집 전투의 일 파티션을 만들고 14일 뒤 지운다`

---

### Task 4: 응답에서 전투 만들기 (core-worker)

**Files:**
- Create (domain, 파일마다 클래스 하나): `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/domain/collection/CollectionFullBattle.kt`, 같은 폴더의 `CollectionFullBattleTeamPlayer.kt`, `CollectionFullBattleTeamPlayerStats.kt`, `CollectionFullBattleBannedBrawler.kt`, `CollectionFullBattleLog.kt`
- Create: `…/implement/collection/CollectionFullBattleBuilder.kt`
- Create: `…/implement/collection/CollectionFullBattleLogReader.kt`
- Test: `CollectionFullBattleBuilderTest.kt`(단위), `CollectionFullBattleLogReaderTest.kt`(단위)

**Interfaces:**
- Consumes: Task 1 의 `level`. `BattleKeyEmbedded.create(battleTime, playerTags)`.
- Produces:

```kotlin
// domain — JPA 를 모른다. 값은 응답에서 읽은 그대로이고 없는 값은 null
data class CollectionFullBattle(
    val battleKey: String, val battleAt: Instant,
    val eventBrawlStarsId: Long, val eventModeBrawlStarsId: Long, val eventMode: String, val eventMap: String?,
    val mode: String?, val type: String?, val result: String?, val battleRank: Int?,
    val duration: Int?, val trophyChange: Int?, val starPlayerBrawlStarsTag: String?,
    val levelBrawlStarsId: Int?, val levelName: String?,
    val hasBrawlerList: Boolean, val playerBrawlStarsTag: String,
    val teamPlayers: List<CollectionFullBattleTeamPlayer>,
)
data class CollectionFullBattleTeamPlayer(
    val teamIdx: Int, val playerIdx: Int, val brawlerIdx: Int,
    val brawlStarsTag: String, val name: String,
    val brawlerBrawlStarsId: Long, val brawlerName: String?, val brawlerPower: Int, val brawlerTrophies: Int, val brawlerTrophyChange: Int?,
    val stats: CollectionFullBattleTeamPlayerStats?,      // kills, deaths, damageDealt, healing, damageTaken, modeStatType: String?, modeStatValue: Int?
    val bannedBrawler: CollectionFullBattleBannedBrawler?, // brawlStarsId: Long, name: String?
)

class CollectionFullBattleBuilder(private val playerBrawlStarsTag: String, private val battleResponse: BattleResponse) {
    fun build(): CollectionFullBattle
}

@Component
class CollectionFullBattleLogReader(private val brawlStarsClient: BrawlStarsClient) {
    /** 공식 API 의 예외(404 포함)는 그대로 올린다. 만들 수 없는 전투(`IllegalArgumentException`)는 그 전투만 건너뛰고 센다 */
    fun read(tag: String): CollectionFullBattleLog
}
data class CollectionFullBattleLog(val battles: List<CollectionFullBattle>, val unbuildableCount: Int)
```

**읽는 규칙** (`BattleBuilder` 와 같아야 하는 것은 ★)
- 팀: `battle.teams`, 없으면 `battle.players` 를 한 명짜리 팀으로. 둘 다 없으면 `IllegalArgumentException` ★. **빈 목록도 없는 것으로 본다**: `teams` 가 비었거나, 어느 팀이 비었거나, `players` 가 비었으면 만들지 못한다(`BattleBuilder` 는 빈 목록을 조용히 지나간다. 여기서는 팀원 줄 없는 헤더가 생기지 않게 막는다).
- 브롤러: `player.brawler` 하나, 없으면 `player.brawlers`. 둘 다 없거나 `brawlers` 가 비었으면 `IllegalArgumentException`. `brawlerIdx` 는 응답의 순서로 0부터.
- 다 만든 뒤 한 번 더 본다: 팀원 줄이 하나 이상이고, 플레이어마다 순번이 0부터 빈틈없다.
- `playerIdx` 는 팀 안에서 **응답의 플레이어 순서**다(브롤러 수만큼 늘지 않는다).
- 전투 키: `BattleKeyEmbedded.create(battleTime, 모든 팀의 모든 플레이어 태그 — 플레이어마다 한 번)`. 순위형도 같다(자기 팀만 쓰지 않는다).
- 수치 · 밴은 그 플레이어의 순번 0 줄에만. 밴은 번호가 0 이면 없음 ★, 모드 수치는 종류가 없거나 빈 문자열이면 종류 · 값 둘 다 없음 ★. 밴의 이름은 없으면 null(빈 문자열로 바꾸지 않는다).
- `hasBrawlerList`: 어느 플레이어든 `brawler == null` 이면 참 ★.
- 헤더의 `trophyChange` · `duration` · `eventMap` · `mode` · `type` · `result` · `rank` · 스타 플레이어 태그 · `level` 은 없으면 null. 브롤러의 `name` · `trophyChange` 도 없으면 null.

- [ ] **Step 1: 실패하는 테스트** — 응답 객체를 직접 만들어 넣는다(지금의 `BattleLogReaderTest` · `CollectionBattleAggregateApplierTest` 의 응답 만들기 도우미가 있으면 쓴다)

```kotlin
@Test fun `결과형 3대3 은 팀 둘에 플레이어마다 한 줄이다`()            // 6줄, brawlerIdx 모두 0, 좌표가 응답의 순서
@Test fun `팀 없는 응답은 플레이어마다 한 명짜리 팀이다`()              // players 10명 → teamIdx 0..9, playerIdx 0
@Test fun `듀얼은 플레이어 둘에 브롤러 셋씩 여섯 줄이다`()              // teamIdx 0·1, playerIdx 0, brawlerIdx 0·1·2, hasBrawlerList 참
@Test fun `길이 1 배열로 온 플레이어는 한 줄이고 브롤러 목록 표시가 참이다`() // Review Focus 1
@Test fun `브롤러를 하나로 받은 전투는 브롤러 목록 표시가 거짓이다`()
@Test fun `전투 키의 태그는 플레이어마다 한 번이다`()                   // 듀얼의 키 == create(시각, [태그 둘])
@Test fun `순위형의 전투 키는 모든 팀의 태그로 만든다`()                // 어느 참가자의 태그로 만들어도 같은 키
@Test fun `결과형의 전투 키는 통계 원본의 키와 같다`()                  // 같은 응답을 BattleBuilder 에 넣은 battleKey 와 같다
@Test fun `수치와 밴은 순번 0 줄에만 있다`()                           // 배열 플레이어에 stats 를 준 가짜 응답
@Test fun `트로피 변화가 0 이면 0 이고 없으면 null 이다`()              // Review Focus 2. 헤더와 브롤러 둘 다
@Test fun `타입과 맵과 결과가 없는 전투도 만든다`()                     // lastStand 모양: type null, level 있음
@Test fun `난이도를 번호와 이름으로 옮긴다`()
@Test fun `번호가 0 인 밴과 종류 없는 모드 수치는 없는 것으로 본다`()
@Test fun `수치가 없는 플레이어는 수치가 null 이다`()
@Test fun `팀도 플레이어도 없으면 만들지 못한다`()                      // IllegalArgumentException
@Test fun `팀이나 플레이어나 브롤러 목록이 비어 있으면 만들지 못한다`()   // teams=[], teams=[[]], players=[], brawlers=[] 넷 모두
@Test fun `필터를 통과하는 전투의 값은 지금의 전투 만들기가 읽은 값과 같다`() // 같은 응답으로 BattleBuilder 와 견준다: 태그 · 이름 · 브롤러 값 · 수치 · 밴 · 스타 플레이어 · 이벤트
@Test fun `순위형의 전투 키는 통계 원본이 2026-12-10 부터 쓰는 키와 같다`()   // CollectionBattleAggregateApplier 의 로비 키와 같은 식(모든 팀의 태그). 12-10 당일 포함
// CollectionFullBattleLogReaderTest
@Test fun `응답의 전투마다 수집자 태그로 전투를 만든다`()
@Test fun `만들 수 없는 전투는 건너뛰고 나머지를 주며 건너뛴 수를 센다`()   // 3판 가운데 1판이 빈 팀 → battles 2, unbuildableCount 1
@Test fun `공식 API 의 예외는 그대로 올린다`()
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-worker:test --tests "*CollectionFullBattleBuilderTest" --tests "*CollectionFullBattleLogReaderTest"`
- [ ] **Step 3: 세 파일을 만든다**
- [ ] **Step 4: 통과** — 같은 명령
- [ ] **Step 5: 커밋** — `feat(worker): 공식 API 응답에서 전체 수집 전투를 만든다`

---

### Task 5: 전체 수집 전투 저장 (core-worker)

**Files:**
- Create: `…/implement/collection/CollectionFullBattleWriter.kt`
- Create: `…/implement/collection/CollectionFullBattleRetryingWriter.kt`, `CollectionFullBattleWriteResult.kt`, `CollectionFullBattleWriteFailedException.kt`
- Test: `CollectionFullBattleWriterTest.kt`(컨텍스트), `CollectionFullBattleRetryingWriterTest.kt`(단위)

**Interfaces:**
- Consumes: Task 2 의 엔티티 · 저장소, Task 4 의 `CollectionFullBattle`.
- Produces:

```kotlin
@Component
class CollectionFullBattleWriter(private val clock: Clock, private val repository: CollectionFullBattleJpaRepository, private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository) {
    /** 7일 안의 새 전투만 넣고 넣은 헤더 수를 돌려준다. 한 호출의 헤더와 팀원 줄은 한 트랜잭션이다. */
    @Transactional fun write(battles: List<CollectionFullBattle>): Int
}

@Component
class CollectionFullBattleRetryingWriter(private val writer: CollectionFullBattleWriter) {
    /** DataIntegrityViolationException · TransientDataAccessException 이면 100ms 뒤 다시 한다(시도마다 `write` 가 새 트랜잭션이다). 3번째도 실패하면 `CollectionFullBattleWriteFailedException(retryCount = 2, cause)` 를 던진다 — 다 쓴 재시도의 수를 부르는 쪽이 셀 수 있게. */
    fun write(battles: List<CollectionFullBattle>): CollectionFullBattleWriteResult
}
data class CollectionFullBattleWriteResult(val insertedCount: Int, val retryCount: Int)
```

**쓰는 차례** (`write`)
1. `battleAt` 이 `now − 7일` 보다 뒤가 아닌 전투를 버린다(정확히 7일 전도 버린다. 지금의 수집과 같은 경계).
2. 같은 호출 안의 같은 키는 처음 것만 남긴다.
3. `findAllBattleKeys(날짜들, 키들)` 에 있는 키를 버린다.
4. 헤더를 `saveAll` 하고 **`flush()` 한다**. 시퀀스 ID 는 insert 가 flush 까지 밀리므로, 유니크 충돌이 팀원 줄을 넣기 전에 여기서 나게 한다.
5. 팀원 줄을 `saveAllFullBattleTeamPlayers` 로 넣는다.

- 재시도 클래스는 `@Retryable` 을 쓰지 않는다(다시 한 수를 돌려줘야 한다). 쉬는 것은 `Thread.sleep(100)`. 가상 스레드 실행기에서 돈다.

- [ ] **Step 1: 실패하는 테스트**

```kotlin
// CollectionFullBattleWriterTest : CoreWorkerContextTest()
@Test fun `통계 수집의 필터에 걸리는 전투도 저장한다`() // 친선전 · 미러 · 트로피 1000 미만 · 경쟁전 신화 미만 · 수집 유형 없는 모드 · type 없는 전투 · 맵 없는 전투 — 일곱 판 모두 헤더가 있다
@Test fun `7일이 지난 전투는 저장하지 않는다`()          // 7일 + 1초 전, 정확히 7일 전 → 0건. 7일 − 1초 전 → 1건
@Test fun `이미 있는 전투는 다시 넣지 않는다`()          // 다른 수집자가 같은 전투를 넘겨도 헤더 1, playerBrawlStarsTag 는 처음 것
@Test fun `한 호출에 같은 전투가 두 번 있어도 한 줄이다`()
@Test fun `듀얼 한 판은 팀원 줄 여섯으로 저장된다`()     // jdbcTemplate 로 좌표를 읽어 (0,0,0)(0,0,1)(0,0,2)(1,0,0)(1,0,1)(1,0,2)
@Test fun `넣은 헤더 수를 돌려준다`()
@Test fun `팀원 줄을 넣다 실패하면 그 호출의 헤더도 남지 않는다`()   // Review Focus 3. 팀원 저장소는 클래스라 `@MockkSpyBean` 을 걸 수 있다: `saveAllFullBattleTeamPlayers` 가 던지게 한다 → 헤더 0
// 두 요청이 같은 전투를 동시에 넣는 겹침은 H2 에서 믿을 만하게 만들기 어렵다. Task 8 의 로컬 PostgreSQL 확인이 맡는다. Spring Data 저장소는 JDK 프록시라 `@MockkSpyBean` 을 걸지 못한다(걸면 컨텍스트가 뜨지 않는다)
@Test fun `통계 원본 테이블에는 아무것도 넣지 않는다`()  // stats_result_battle · stats_rank_battle 의 줄 수가 그대로
// CollectionFullBattleRetryingWriterTest (writer 를 mockk)
@Test fun `유니크 충돌이면 다시 해서 성공한 결과와 다시 한 수를 준다`() // 1번 실패 뒤 성공 → retryCount 1
@Test fun `세 번 모두 실패하면 재시도 수 2 를 담은 예외를 던진다`()     // write 는 정확히 3번, cause 는 마지막 예외
@Test fun `다른 예외는 다시 하지 않는다`()
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-worker:test --tests "*CollectionFullBattle*Writer*"`
- [ ] **Step 3: 두 파일을 만든다**
- [ ] **Step 4: 통과** — 같은 명령
- [ ] **Step 5: 커밋** — `feat(worker): 전체 수집 전투를 7일 안의 새 전투만 묶어 넣는다`

---

### Task 6: 전체 수집 루프 (core-worker)

**Files:**
- Create: `…/application/collection/CollectionFullBattleAccumulationService.kt`
- Create: `…/implement/collection/CollectionFullBattleScheduleProperties.kt`
- Create: `…/schedule/collection/CollectionFullBattleAccumulationScheduler.kt`
- Create: `…/worker/config/CollectionFullBattleAccumulationExecutorConfig.kt`
- Create: `…/domain/collection/CollectionFullBattleAccumulationTally.kt`, `CollectionFullBattleAccumulationTallySnapshot.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/resources/application.yml` (기본 프로필에 꺼진 값)
- Test: `CollectionFullBattleAccumulationServiceTest.kt`, `CollectionFullBattleAccumulationTallyTest.kt`, `CollectionFullBattleAccumulationSchedulerTest.kt`, `…/config/CollectionFullBattleScheduleConfigTest.kt`

**Interfaces:**
- Consumes: 계획 A 의 `CollectionPlayerTargetReader.read` · `CollectionPlayerCandidateRate` · `CollectionPlayerStatusUpdater.markBattleLogUnavailable`, Task 4 의 `CollectionFullBattleLogReader.read`, Task 5 의 `CollectionFullBattleRetryingWriter.write`.
- Produces:

```kotlin
@ConfigurationProperties(prefix = "app.schedule.collection-full-battle")
data class CollectionFullBattleScheduleProperties(
    val enabled: Boolean = false,
    val interval: Duration = Duration.ofSeconds(12),
    val playerCount: Int = 1,
    val summaryInterval: Duration = Duration.ofMinutes(5),
)   // init: playerCount > 0

@Service
class CollectionFullBattleAccumulationService(/* properties, targetReader, logReader, retryingWriter, statusUpdater, maintenanceChecker, failureClassifier, @Qualifier("collectionFullBattleAccumulationExecutor") executor */) {
    fun accumulate()   // 바로 돌아온다. 앞 틱이 돌고 있으면 넘긴 틱으로 세고 돌아온다
    fun logSummary()
}
```

- 뼈대는 `CollectionPlayerSnapshotRefreshService` 와 같다(`running` 깃발, 실행기에 넘기기, 넘기지 못했을 때 깃발 되돌리기, 스케줄러의 두 `@Scheduled` 와 예외 삼키기, 실행기 빈의 `destroyMethod = "shutdown"`). 스케줄러는 `@ConditionalOnProperty(prefix = "app.schedule.collection-full-battle", name = ["enabled"], havingValue = "true")`.
- 한 틱의 일
  1. 점검 중이면 점검 틱으로 세고 끝낸다.
  2. `targetReader.read(properties.playerCount, rate) { it.status == CollectionPlayerStatus.ACTIVE }` 로 뽑는다(**표시를 가리지 않는다**). 비율(`CollectionPlayerCandidateRate`)은 이 서비스가 하나 든다. 받은 플레이어가 `playerCount` 보다 적으면 모자란 틱으로 세고 받은 만큼만 돈다.
  3. 뽑은 플레이어를 **차례로** 한 명씩: `logReader.read(tag)` → `retryingWriter.write(log.battles)`. 함께 도는 요청은 없다(결정 18). 공식 API 호출과 재시도 사이의 쉼은 트랜잭션 밖이다(DB 연결을 쥐지 않는다).
  4. 실패는 분류기로 가른다: 404 → `markBattleLogUnavailable`, 503 → 분류기가 점검을 등록한다, 429 → 따로 센다. **503 과 429 는 이 틱의 남은 플레이어를 부르지 않는다.** 그 밖 → 실패. 저장이 던지면 쓰기 실패로 세고(예외가 담은 재시도 수도 더한다) 그 호출의 전투를 버린다.
  5. 틱 전체가 던지면(뽑기의 DB 오류 등) `failedTicks` 로 센다. 세지 않으면 DB 연결이 모자란 구간이 요약에서 사라진다.
- 셈(`CollectionFullBattleAccumulationTally`)은 domain 에 있다. 기록 메서드는 수와 enum 만 받는다(`CollectionPlayerTargets` 를 받지 않는다).
- 요약 로그 한 줄(키 고정): `[전체 전투 수집] 요약 ticks= skippedTicks= maintenanceTicks= firstReadShortageTicks= shortageTicks= failedTicks= requests= notFound= tooManyRequests= underMaintenance= failed= writeFailed= receivedBattles= unbuildableBattles= insertedBattles= retries= candidateIds= candidatePlayers= targetPlayers= targetRate=`
- `application.yml` 의 기본 프로필(`app.schedule` 아래)에 더한다. 다른 프로필에는 적지 않는다:

```yaml
    collection-full-battle:
      enabled: false
      # 파드당 12초에 한 명. 파드 둘에 하루 14,400 호출 = 통계 수집(하루 144만)의 1%
      interval: 12s
      player-count: 1
      summary-interval: 5m
```

- [ ] **Step 1: 실패하는 테스트**

```kotlin
// CollectionFullBattleAccumulationServiceTest — 실행기는 바로 도는 것(Executor { it.run() })과 붙잡아 두는 것 둘을 쓴다
@Test fun `ACTIVE 이기만 하면 대상이라는 조건으로 뽑는다`()        // targetReader 에 넘긴 isTarget: 표시 없는 ACTIVE 는 참, 표시된 BATTLE_LOG_UNAVAILABLE 은 거짓
@Test fun `받은 전투를 저장기에 넘기고 받은 수와 넣은 수를 센다`()
@Test fun `404 면 전투 기록 없음으로 표시하고 404 로 센다`()
@Test fun `429 면 따로 세고 상태를 바꾸지 않으며 남은 플레이어를 부르지 않는다`()   // playerCount 2
@Test fun `만들 수 없던 전투의 수를 센다`()
@Test fun `뽑기가 던지면 실패한 틱으로 세고 다음 틱이 돈다`()
@Test fun `점검을 받으면 남은 플레이어를 부르지 않는다`()             // playerCount 2
@Test fun `저장이 던지면 쓰기 실패로 세고 틱이 끝난다`()
@Test fun `앞 틱이 돌고 있으면 그 틱은 넘기고 넘긴 틱으로 센다`()
@Test fun `틱이 끝나면 다음 틱이 돈다`()                              // 예외로 끝난 틱 뒤에도
@Test fun `실행기가 일을 받지 못하면 다음 틱이 막히지 않는다`()        // RejectedExecutionException
@Test fun `받은 플레이어가 없으면 호출 없이 끝난다`()
@Test fun `통계 수집의 저장기를 부르지 않는다`()                      // CollectionBattleAggregator 는 이 서비스의 의존이 아니다(생성자에 없다)
// CollectionFullBattleScheduleConfigTest — 지금의 CollectionPlayerSnapshotRefreshScheduleConfigTest 는 컨텍스트 없이 YamlPropertySourceLoader 로 application.yml 을 읽는 테스트다. 같은 방식으로:
@Test fun `기본 문서에서 꺼져 있다`()                                  // app.schedule.collection-full-battle.enabled == false
@Test fun `다른 프로필 문서는 이 설정을 적지 않는다`()                   // 프로필 문서는 local · local-dev · prod 셋이다(dev 는 없다)
// 조건부 빈은 ApplicationContextRunner 로 스케줄러와 그 의존(mockk)만 올려 본다
@Test fun `enabled 가 없으면 스케줄러 빈이 없다`()
@Test fun `enabled 가 참이면 스케줄러 빈이 있다`()
@Test fun `환경 변수 이름으로 켜도 스케줄러 빈이 있다`()                 // SystemEnvironmentPropertySource 에 APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED=true 를 넣고 ConfigurationPropertySources.attach(environment) 를 붙인다. attach 가 없으면 하이픈을 뺀 이름이 풀리지 않는다
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-worker:test --tests "*CollectionFullBattle*"`
- [ ] **Step 3: 여섯 파일과 설정을 만든다**
- [ ] **Step 4: 통과** — `./gradlew :core:core-worker:test` (워커 전체)
- [ ] **Step 5: 커밋** — `feat(worker): 풀 전체에서 뽑아 전체 수집 전투를 쌓는 스케줄을 더한다(기본은 꺼짐)`

---

### Task 7: 등록 잡 — 전체 수집 전투의 태그 (core-batch)

**Files:**
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/brawlstars/job/collection/CollectionPlayerSyncJobConfig.kt`
- Modify: `…/implement/collection/CollectionBattlePlayerTagReader.kt`
- Test: `CollectionBattlePlayerTagReaderTest.kt`, `CollectionPlayerSyncJobConfigTest.kt`

**Interfaces:**
- Consumes: 계획 A 의 쓰기(`statsTarget = false`), Task 2 의 `findAllFullBattlePlayerTags`.
- Produces:
  - 계획 A 의 리더 함수 `battleReader<T : BaseCollectionBattleEntity>` 는 새 헤더(그 클래스를 잇지 않는다)에 쓰지 못한다. 전체 수집 전투의 리더는 `KeysetItemReader<CollectionFullBattleEntity>` 를 날짜 인자로 만드는 사설 함수를 따로 둔다.
  - 요약 한 줄에는 표시 여부가 없다. 스텝 이름으로 갈린다(통계 원본 스텝 넷은 표시해서 넣고, 전체 수집 스텝 둘은 표시 없이 넣는다). 운영 문서의 등록 잡 표에 이 대응을 적는다(Task 8).
  - `CollectionBattlePlayerTagReader.fullTagsOf(battles: List<CollectionFullBattleEntity>): Set<String>` — 묶음의 날짜들과 ID 범위로 순번 0 줄의 태그를 읽고, 묶음에 든 전투의 것만 남긴다. 팀원 줄이 하나도 없는 헤더가 있으면 지금의 다른 둘처럼 `check` 로 실패한다.
  - 잡의 스텝은 여섯이고 이 차례다: 계획 A 의 넷(통계 원본 `d`, `d−7`) → `collectionPlayerSyncFromFullBattleStep`(`d`) → `collectionPlayerSyncFromFullBattleLookbackStep`(`d−7`). 통계 원본이 먼저여야 같은 실행에서 둘 다에 있는 태그가 표시된 채 들어간다.
  - 새 두 스텝의 쓰기는 `statsTarget = false` 다: 없는 태그만 표시 없이 넣고 있는 줄은 건드리지 않는다.

- 잡 테스트는 계획 A 와 같은 사실을 따른다: 테스트마다 다른 `date`, `CollectionBattleTestSupport` 로 날짜를 준 전투. 전체 수집 전투를 넣는 도우미를 `CollectionBattleTestSupport` 에 더한다(헤더는 저장소, 팀원 줄은 `saveAllFullBattleTeamPlayers`).

- [ ] **Step 1: 실패하는 테스트**

```kotlin
// CollectionBattlePlayerTagReaderTest
@Test fun `전체 수집 전투의 태그는 플레이어마다 한 번 읽는다`()          // 듀얼(3줄씩) → 태그 둘
@Test fun `묶음에 없는 전투의 태그는 읽지 않는다`()                      // ID 범위 안의 다른 날짜 · 묶음에 없는 ID
// CollectionPlayerSyncJobConfigTest
@Test fun `전체 수집 전투에만 나온 태그는 표시 없이 등록된다`()
@Test fun `통계 원본과 전체 수집 전투에 모두 나온 태그는 표시된 채 등록된다`()
@Test fun `전체 수집 전투에 나온 태그가 이미 표시된 줄이면 표시가 그대로다`() // Review Focus 5
@Test fun `전체 수집 전투의 7일 전 날짜도 읽는다`()
@Test fun `전체 수집 전투가 한 건도 없어도 잡이 성공한다`()              // 꺼진 채 배포된 동안
@Test fun `잡을 돌리면 요약이 스텝마다 한 줄씩 여섯 줄 남는다`()         // 계획 A 의 네 줄 단언을 여섯 줄로 바꾼다. date= 가 d 셋 · d−7 셋
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-batch:test --tests "*CollectionBattlePlayerTagReaderTest" --tests "*CollectionPlayerSyncJobConfigTest"`
- [ ] **Step 3: 고친다**
- [ ] **Step 4: 통과** — `./gradlew :core:core-batch:test`
- [ ] **Step 5: 커밋** — `feat(batch): 등록 잡이 전체 수집 전투의 참가자 태그를 표시 없이 등록한다`

---

### Task 8: 운영 문서와 전체 검사

**Files:**
- Create: `imstargg-backend/docs/collection-full-battle.md`
- Modify: `imstargg-backend/docs/stats-battle-data-strategy.md`(새 문서로 가는 한 문단). 호출 예산은 `core-worker/src/main/resources/application.yml` 의 제한기 주석(통계 축적 · 스냅샷 순회를 뺀 나머지가 갱신 몫이라는 줄)에 초당 0.08회(파드당)를 더한다

- `stats-battle-data-strategy.md` 11.1 의 "이 판에는 표시 없이 넣는 경로가 없다"를 이 계획의 경로(전체 수집 전투의 태그는 표시 없이 들어간다)로 고친다. 11.5 의 등록 잡 표에 스텝 여섯과 표시 여부를 적는다.

**`collection-full-battle.md` 에 꼭 들어갈 것** (설계의 절 번호를 옮겨 적지 말고 내용을 적는다)
- 무엇이고 무엇이 아닌지: 표본이고 전수가 아니다. 통계 배치는 읽지 않는다. 풀에 있는 플레이어의 전투 기록에서 나오므로 참가자가 많은 전투와 적게 하는 사람의 전투가 더 잘 잡힌다. 봇 전투가 섞여 있다(설계 8장).
- 읽는 법: 플레이어 단위는 `brawler_idx = 0`, 브롤러 단위는 모든 줄. `result` · `battle_rank` · `trophy_change` 는 수집자가 본 값이고, 다른 팀의 값을 팀 순서로 내는 규칙은 확인한 모드(쇼다운 솔로 · 듀오 · 트리오, 두 팀 결과형)에만 쓴다. NULL 의 뜻. 순위형을 통계 원본과 키로 이으려면 2026-12-10 뒤 날짜만.
- 켜고 끄기: 배포 값에 `APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED=true`. 켠 뒤 5분 안에 `[전체 전투 수집] 요약` 이 나오는지 본다. 끄면 새 호출이 멈추고 테이블은 15일 뒤 빈다.
- 켜기 전 확인: 계획 A 의 기준이 통과했다. 새 테이블 둘의 파티션이 오늘 − 7 부터 있다(없으면 마이그레이션 끝의 문장을 다시 돌린다). 기본 파티션이 0줄이다.
- 켠 뒤 사흘 동안 보는 표(설계 5.4 를 옮긴다)와 각 값을 내는 로그 키 · SQL. 그 가운데 SQL 둘은 문장으로 적는다: 스냅샷 테이블에 표시 없는 플레이어가 0건(풀과 조인), 새 테이블 둘의 기본 파티션이 0줄.
- 되돌리기(설계 6.3). 셋을 갈라 적는다.
  - **끄기**: 환경 변수를 빼고 워커를 다시 띄운다. 두 파드가 모두 바뀐 것을 본다. **배치는 계획 B 판 그대로 둔다.** 마지막으로 받은 전투 날짜 `D` 의 태그 등록은 `D + 8` 의 09시 잡까지 가고, 새 테이블의 파티션은 `D + 15` 에 지워진다.
  - **배치를 계획 A 판으로 내리기**: 위의 `D + 8` 등록이 끝난 뒤에 한다. 그 전에 내리면 늦은 태그 등록이 사라지고 새 테이블의 파티션을 지우는 잡도 사라진다(테이블이 저절로 비지 않는다). 급해서 먼저 내렸다면 못 읽은 날짜를 적어 두고, 계획 B 판으로 돌아왔을 때 그 날짜로 등록 잡을 돌리고 파티션 지우기를 확인한다.
  - **계획 A 보다 앞으로는 되돌리지 않는다.** 꼭 내려야 할 때의 차례: ① 전체 수집을 끈다 → ② **등록 잡을 멈춘다**(CronJob 을 중단하거나 배치를 계획 A 판으로 내린다. 안 멈추면 새 테이블에 남은 전투에서 표시 없는 줄이 다시 들어온다) → ③ 표시 없는 줄이 스냅샷 · 백분위 값 테이블에 없음을 확인한다. 있으면 여기서 멈추고 그 값과 그 뒤에 센 분포를 대조한다 → ④ 표시 없는 줄을 다른 테이블로 옮기고 풀에서 지운다 → ⑤ 내린다. 상태를 한꺼번에 바꿔 막지 않는다는 것과 그 까닭.
- 등록 잡: 전체 수집 전투의 태그는 표시 없이 들어간다. 실패한 날짜는 그 `date` 로 다시 돌린다. 전투 날짜 `D` 의 늦은 태그는 `D + 8` 의 09시 잡이 읽고 그 파티션은 `D + 15` 의 02시에 지워지므로, 그 잡이 실패했을 때 다시 돌릴 수 있는 시간은 **6일 17시간**이다.
- 켠 뒤에 "넣고 있다"를 먼저 본다: `insertedBattles` 가 0 이면 넘긴 틱 0 · 기본 파티션 0줄은 아무 뜻이 없다. 요약 로그가 없는 구간을 0 으로 치지 않는다.
- `unbuildableBattles` 가 0 이 아니면 새 응답 모양이 나온 것이다. 그 전투의 응답을 받아 읽는 규칙을 고친다.

- [ ] **Step 1: 문서를 쓴다**
- [ ] **Step 2: 전체 검사**

```bash
env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintFormat ktlintCheck
env -u SPRING_PROFILES_ACTIVE ./gradlew test
env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test
```
Expected: 셋 다 성공. `ProductionPinnedViolations.kt` 는 그대로다.

- [ ] **Step 3: 로컬 PostgreSQL 18 에서 두 세션의 겹침을 본다** — 저장기를 두 스레드에서 겹쳐 부른다(선조회를 둘 다 끝낸 뒤 넣게 `CountDownLatch` 로 맞춘다): 함께 가진 전투 1판과 저마다의 전투 1판씩. 재시도 뒤 헤더가 셋이고, 팀원 줄의 좌표가 맞고, 팀원 줄 없는 헤더와 헤더 없는 팀원 줄이 0 이다. 헤더 150건 넘게(시퀀스 할당 크기를 넘겨) 넣어 ID 와 팀원 줄의 짝이 맞는지도 본다. `ddl-auto=validate` 로 엔티티와 운영 스키마가 맞는지 본다.
- [ ] **Step 3-2: 로컬에서 끝에서 끝까지 한 번** — 로컬 PostgreSQL 18(Task 3 의 DB)에 워커를 `enabled=true` 로 띄우고 풀에 실제 태그를 몇 개 넣어 몇 분 돌린다. 실제 태그로는 듀얼과 오늘 전투가 보장되지 않으므로, 듀얼 한 판이 든 고정 응답으로도 한 번 돌린다(공식 API 를 가짜 서버로 바꾼다). 본다: 헤더와 팀원 줄이 날짜 파티션에 들어간다, `brawler_idx > 0` 인 줄의 수치 · 밴이 NULL 이다, 통계 원본 테이블은 그 수집으로 늘지 않는다, 요약 로그가 나온다. 그 뒤 등록 잡을 `date=<오늘>` 로 돌려 표시 없는 줄이 생기는지 본다. 공식 API 키는 로컬 환경의 것을 쓰고 문서 · 커밋에 적지 않는다.
- [ ] **Step 4: 용어 검사** — `/superglossary:check`
- [ ] **Step 5: 커밋** — `docs(backend): 전체 수집 전투의 운영 문서를 더한다`

---

## 구현 뒤 조정자가 하는 것 (구현 서브에이전트에게 맡기지 않는다)

- `docs/superdomain/DOMAIN.md` 를 domain 스킬로 고친다. 지금 문서는 "수집 필터를 통과한 전투만 수집 전투로 저장한다", "수집 전투는 45일 보관한다"고 적혀 있어 이 계획이 들어가면 코드와 어긋난다: 통계에 쓰는 수집 전투와 전체 수집 전투의 구분(읽는 곳, 보관, 팀원 줄의 단위).
- 결정 기록(ADR)을 남길지 사용자에게 제안한다: 통계 원본과 전체 수집의 분리(결정 1 · 2 · 4 · 29), 전체 수집 전투의 받는 나이 · 한 전투 한 줄 · 보관(결정 7 · 25), 한 플레이어의 여러 브롤러를 담는 모양(결정 28), 켠 뒤의 되돌리기 하한(결정 30). 코드 이름과 절차는 적지 않는다.

## 배포 (사람이 한다. 이 계획의 태스크가 아니다)

1. 운영 DB 에 `V261214__create_collection_full_battle.sql` 을 적용한다. 기본 파티션이 비었는지 본다.
2. core-worker 와 core-batch 를 릴리스한다. 전체 수집은 꺼져 있다. 다음 날 02시의 파티션 잡이 새 테이블의 파티션을 만드는지 본다.
3. 1 과 켜는 날 사이가 하루를 넘으면 마이그레이션 끝의 첫 파티션 문장을 다시 돌린다.
4. 배포 값으로 켠다. 사흘 뒤 운영 문서의 표로 계속할지 정한다. 호출량을 올리는 것은 켠 뒤 8일째의 등록 잡을 확인한 뒤 사용자가 정한다.
