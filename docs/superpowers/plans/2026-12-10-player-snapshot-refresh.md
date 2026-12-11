# 플레이어 스냅샷 수집 (백분위 1단계 · brawlstars 쪽) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 워커가 수집 대상 플레이어 풀에서 계정을 무작위로 골라 `/players/{tag}` 를 받아, 풀 테이블 옆의 스냅샷 테이블에 계정마다 한 줄로 넣거나 고쳐 쓴다.

**Architecture:** core-worker 의 brawlstars 수집에 스케줄 하나를 더한다. 스케줄 틱은 일을 가상 스레드에 넘기고 바로 돌아온다. 틱마다 풀에서 후보를 받을 수의 10배 뽑아 스냅샷이 없거나 가장 오래 받지 않은 것부터 받는다. 어디까지 돌았는지를 적지 않고, 두 파드가 서로 맞추는 것이 없다. 받은 프로필은 플레이어 값 열과 브롤러 묶음의 JSON 한 열(jsonb)로 저장한다. 풀 테이블과 `player` 쪽 테이블은 고치지 않는다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Data JPA(Hibernate 7.4), JUnit 5 · mockk · springmockk · AssertJ, Gradle 9.9.1, `architecture-test`

**Spec:** `docs/superpowers/specs/2026-12-03-player-percentile-design.md` (결정 56, 3.1~3.3, 3.9 의 "순회가 남기는 것", 3.10, 3.11, 4장, 6장, 8장, A.11). 설계 문서의 "순회"가 이 계획의 스냅샷 수집이다. 2026-12-10 에 차례로 도는 대신 무작위로 고르게 바뀌어 코드 이름에는 sweep 을 쓰지 않는다

**구현 뒤 바뀐 것 (2026-12-11):** 아래 본문은 구현 앞의 계획이고, 구현 뒤 검토로 넷이 바뀌었다. 코드와 설계(3.2 · 3.3, A.11)가 기준이다.
1. 동률(스냅샷이 없는 것끼리, 받은 시각이 같은 것끼리)은 ID 가 아니라 후보를 섞은 차례로 푼다. ID 로 풀면 배포 직후 몇 주의 표본이 ID 아래쪽으로 몰린다. 후보 읽기는 ID 로 놓은 뒤 섞어서 준다.
2. 한 틱에서 점검(503)을 받으면 아직 시작하지 않은 후보는 부르지도 세지도 않는다. 이미 돌던 것은 끝까지 센다.
3. 받은 시각은 응답(404 포함)이 온 뒤에 잰다. 호출 전에 재면 제한기 대기(최대 600초)가 받은 시각과 커밋 사이에 끼어 옮기는 쪽이 줄을 놓칠 수 있다.
4. 503 에서 점검 등록(DB 쓰기)이 던져도 점검으로 돌려준다. 뽑은 ID 가 모두 풀에 없으면 스냅샷을 조회하지 않는다.

**짝이 되는 계획:** `docs/superpowers/plans/2026-12-10-player-percentile-distribution.md` (statistics 쪽). 그 계획은 이 계획의 Task 1·2 가 만든 스냅샷 엔티티와 브롤러 묶음의 타입을 읽는다. 이 계획이 먼저다.

**실행할 브랜치:** 설계 문서와 이 계획은 `claude/ranking-system-design-144000` 에만 있다(push 전). 이 브랜치의 끝에서 `feature/player-snapshot-refresh` 을 따서 실행한다. `develop` 에서 새로 따면 설계 문서가 없다.

## 설계 문서와 달라진 사실

설계 문서의 기준 코드는 `a59df9e0` 이고, 이 계획은 `develop` `c715eb10` 을 합친 코드에 맞췄다.

- 설계 3.11 의 "전투 수집과 주기 새로고침은 Service 가 클라이언트를 직접 쓰고 있고 고정된 위반"은 이제 없다. 고정 목록에는 SQL 파일 넷만 남았다. 순회가 `implement` 로 공식 API 를 부르는 것은 그대로다.
- 전투 수집은 dev 와 prod 에 켜져 있다. 스냅샷 수집은 설계대로 **prod 에만** 켠다(dev 의 제한기는 초당 1회다).
- 리포에 Micrometer 를 쓰는 곳이 없다. 설계 3.9 의 "순회가 남기는 것(로그나 지표)"은 **주기 요약 로그**로 낸다.
- 브롤러 묶음은 JSON 한 열(jsonb)이다(설계 결정 55, 2026-12-10 에 사용자가 바이트 대신 골랐다). 리포의 다른 jsonb 열(`BaseCollectionBattleEntity.teams`)과 같은 `@JdbcTypeCode(SqlTypes.JSON)` 매핑이다. 이 리포에서 Hibernate 는 JSON 열을 Jackson 2(`com.fasterxml`)로 읽고 쓴다. 키를 직접 넣는 `Persistable` 엔티티가 H2(MODE=PostgreSQL)에서 되는 것은 2026-12-10 에 임시 테스트로 확인했다.
- 워커의 파드 수 2 는 `imstargg-deploy/apps/prod/core-worker/values.yaml` 의 `replicaCount: 2` 다.

## 이름표 (이 계획이 정한 것. Task 1 에서 사전에 먼저 등록한다)

| 설계 문서의 말 | 영문 | 쓰는 이름 |
|---|---|---|
| 순회 | (snapshot) refresh | `CollectionPlayerSnapshotRefresh…`, 설정 `app.schedule.collection-player-snapshot-refresh` |
| 후보 | candidate | `CollectionPlayerSnapshotCandidate` |
| 스냅샷 | snapshot | `CollectionPlayerSnapshotEntity`, 테이블 `collection_player_snapshot` |
| 받은 시각 | received_at | `receivedAt` |
| 결과(있음 / 없는 태그) | result | `CollectionPlayerSnapshotResult { FOUND, NOT_FOUND }` |
| 브롤러 묶음 | brawlers | 열 `brawlers`(jsonb), `CollectionPlayerSnapshotBrawler` |
| 새로 받기 | refresh | `CollectionPlayerSnapshotRefresher` |

풀 테이블의 ID 를 담는 키 열은 `collection_player_id` 다(`stats_` 머리글을 쓰지 않는다, 설계 4장).

## Global Constraints

- 풀 테이블(`stats_player`)의 엔티티, 지금 있는 조회 셋, 상태 쓰기, 그 테스트를 고치지 않는다. `player` · `player_brawler` 도 쓰지 않는다.
- 쓰기는 JPA 저장소로만 한다. `org.springframework.jdbc` import, `createNativeQuery(`, `nativeQuery = true`, QueryDSL update·delete·insert 를 쓰지 않는다. `ProductionPinnedViolations.kt` 에 줄을 더하지 않는다.
- DB 전용 문장(`on conflict`, `merge`)과 DB 전용 함수(JSON 함수 포함)를 쓰지 않는다. 테스트 DB 는 H2 다. jsonb 열은 `@JdbcTypeCode(SqlTypes.JSON)` 으로 매핑해 앱이 객체로 읽고 쓴다.
- 패키지는 `com.imstargg.worker.brawlstars.{schedule|application|implement|domain}.collection`, db-core 는 `com.imstargg.infrastructure.db.core.brawlstars.collection`. 공식 API 클라이언트는 `implement` 만 쓴다. `schedule` 은 `implement` 를 쓰지 않는다.
- 엔티티는 `BaseTimeEntity` 를 잇고 `@Table(name = …)` 을 둔다. 바뀌는 열은 `var … protected set`. `schema.sql` 의 기본 키 아닌 인덱스는 `@Table` 에도 적는다.
- DDL 은 `schema.sql` 과 `db/migration/V{yyMMdd}__….sql` 둘 다에, 멱등하게(`create … if not exists`) 적는다. 마이그레이션 머리에 `적용 시점` · `영향` · `롤백` · `멱등` 주석을 둔다.
- 테스트: 한글 백틱 이름(마침표 `.` 를 넣지 않는다), `sut`, `// given / when / then`, AssertJ. 테스트 클래스에 `@Tag("context")` 를 달지 않는다(베이스 클래스에 있다). 시간은 `Clock.fixed`.
- 인자 셋 이상인 호출은 이름 붙인 인자. 로거는 `private val log = KotlinLogging.logger {}`. 한 파일에 클래스 하나.
- Gradle 은 `imstargg-backend` 에서 한 번에 하나만 돌린다. 모든 명령 앞에 `env -u SPRING_PROFILES_ACTIVE`. 커밋 전 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`.
- 커밋: Conventional Commits, 한글 `…한다`. 메시지 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. amend · push 하지 않는다. 커밋 시각 규칙(평일 09~18시 KST 밖)을 계속 쓰는지는 실행 전에 사용자에게 확인한다.
- 운영 DDL 적용, 배포는 **사람 단계**다. 계획의 태스크가 하지 않는다.

## Review Focus

설계가 암시하지만 테스트 없이는 빠지기 쉬운 것 다섯이다. 각 줄의 테스트는 적힌 태스크에 있다.

1. 후보가 받을 수보다 적거나 없을 때(풀이 비었거나 뽑은 ID 가 풀에 없을 때) — 있는 만큼만 받고 던지지 않는다(Task 3).
2. 한 틱의 조회가 모두 실패할 때(키 거부, 통신 끊김) — 다음 틱은 평소처럼 새로 뽑고, 실패한 태그의 스냅샷은 바뀌지 않아 뒤에 다시 뽑힌다(Task 5).
3. 두 파드가 같은 계정을 함께 받아 첫 줄을 함께 넣을 때 — 진 쪽은 쓰기 실패로 세고 던지지 않는다(Task 4).
4. 처음 받은 응답이 404 인 태그와, 값이 있던 태그가 404 로 바뀔 때 — 앞의 것은 값 없는 줄, 뒤의 것은 값이 남은 채 결과만 바뀐다(Task 2·4).
5. "새로 받기"가 끝나지 않고 있을 때 — 스케줄 틱이 바로 돌아오고, 새로 고르지 않는다(Task 5).

---

### Task 1: db-core — 용어 등록과 브롤러 묶음의 타입

**Files:**
- Modify: `docs/superglossary/glossary.md`
- Create: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/CollectionPlayerSnapshotBrawler.kt`
- Create: `…/brawlstars/collection/CollectionPlayerSnapshotGear.kt`
- Test: `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/CollectionPlayerSnapshotBrawlerJsonTest.kt`

**Interfaces:**
- Produces (스냅샷의 `brawlers` 열에 JSON 배열로 들어가는 타입이다. 필드 이름이 곧 JSON 의 키다):
  ```kotlin
  @JsonIgnoreProperties(ignoreUnknown = true)
  data class CollectionPlayerSnapshotBrawler(
      val brawlerBrawlStarsId: Long, val power: Int, val rank: Int, val trophies: Int, val highestTrophies: Int,
      val prestigeLevel: Int = 0, val currentWinStreak: Int = 0, val maxWinStreak: Int = 0, val skinBrawlStarsId: Long? = null,
      val buffyHyperCharge: Boolean = false, val buffyGadget: Boolean = false, val buffyStarPower: Boolean = false,
      val gadgetBrawlStarsIds: List<Long> = emptyList(), val starPowerBrawlStarsIds: List<Long> = emptyList(),
      val hyperChargeBrawlStarsIds: List<Long> = emptyList(), val gears: List<CollectionPlayerSnapshotGear> = emptyList(),
  )
  @JsonIgnoreProperties(ignoreUnknown = true)
  data class CollectionPlayerSnapshotGear(val brawlStarsId: Long, val level: Int)
  ```

판 번호를 두지 않는다(설계 3.3). 게임이 값을 더하면 기본값이 있는 필드를 더한다. 읽는 쪽은 모르는 필드를 무시하고 없는 필드를 기본값으로 읽는다. 그래서 워커와 배치의 배포 순서가 필드를 더할 때에는 상관없다.

- [ ] **Step 1: 용어를 사전에 등록한다**

`/superglossary:glossary` 스킬로 아래를 등록한다. 이미 있는 줄은 설명만 넓힌다.

| 한글 | 영문 | 설명 |
|---|---|---|
| 받음 | receive | 공식 API 에서 응답을 받음(received_at) |
| 후보 | candidate | 고르기 전에 뽑아 둔 것(스냅샷을 새로 받을 계정의 후보) |

- [ ] **Step 2: 실패하는 테스트를 쓴다**

Hibernate 가 JSON 열에 쓰는 것과 같은 Jackson 2 매퍼(`com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules()`)로 본다.

```kotlin
class CollectionPlayerSnapshotBrawlerJsonTest {
    @Test fun `JSON 으로 적었다 읽으면 같은 값이다`()            // 브롤러 3개(아이템 섞음)
    @Test fun `모르는 필드가 있어도 읽는다`()                    // {"brawlerBrawlStarsId":…, …, "someNewField": 1} → 읽힌다
    @Test fun `없는 필드는 기본값으로 읽는다`()                  // 필수 다섯(ID, power, rank, trophies, highestTrophies)만 든 JSON → 연승 0, 스킨 null, 아이템 빈 목록
    @Test fun `기어도 모르는 필드를 무시한다`()
    @Test fun `키 이름은 필드 이름 그대로다`()                  // 적은 JSON 에 "brawlerBrawlStarsId", "gadgetBrawlStarsIds", "gears" 가 있다
}
```

- [ ] **Step 3: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*CollectionPlayerSnapshotBrawlerJsonTest*'`
Expected: FAIL (컴파일 오류 — 타입이 없다)

- [ ] **Step 4: 타입을 구현한다**

- [ ] **Step 5: 통과를 확인한다**

Run: 위와 같음. Expected: PASS (5 tests)

- [ ] **Step 6: 커밋한다**

```bash
git add docs/superglossary/glossary.md imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 플레이어 스냅샷의 브롤러 묶음 타입을 더한다"
```

---

### Task 2: db-core — 스냅샷 엔티티와 DDL

**Files:**
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/CollectionPlayerSnapshotResult.kt`
- Create: `…/db/core/brawlstars/collection/CollectionPlayerSnapshotEntity.kt`
- Create: `…/db/core/brawlstars/collection/CollectionPlayerSnapshotProfileEmbeddable.kt`
- Create: `…/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepository.kt`
- Create: `…/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotReceivedAt.kt`
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261211__create_collection_player_snapshot.sql` (날짜는 쓰는 날로)
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql` (`stats_player` 블록 바로 아래)
- Create: `imstargg-backend/infrastructure/db-core/src/testFixtures/kotlin/com/imstargg/infrastructure/db/core/test/fixture/CollectionPlayerSnapshotEntityFixture.kt`
- Test: `…/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepositoryTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `CollectionPlayerSnapshotBrawler`
- Produces:
  ```kotlin
  enum class CollectionPlayerSnapshotResult { FOUND, NOT_FOUND }

  @Embeddable class CollectionPlayerSnapshotProfileEmbeddable(/* 아래 열 28개, 모두 nullable */)

  @Entity @Table(name = "collection_player_snapshot",
      indexes = [Index(name = "ix_collection_player_snapshot__received_at", columnList = "received_at, collection_player_id")])
  class CollectionPlayerSnapshotEntity : BaseTimeEntity(), Persistable<Long> {
      val collectionPlayerId: Long                       // @Id, 직접 넣는다
      var receivedAt: Instant; protected set
      var result: CollectionPlayerSnapshotResult; protected set
      var profile: CollectionPlayerSnapshotProfileEmbeddable?; protected set
      var brawlers: List<CollectionPlayerSnapshotBrawler>?; protected set   // @JdbcTypeCode(SqlTypes.JSON), 열은 jsonb
      fun updateFound(profile: CollectionPlayerSnapshotProfileEmbeddable, brawlers: List<CollectionPlayerSnapshotBrawler>, receivedAt: Instant)
      fun markNotFound(receivedAt: Instant)              // profile · brawlers 는 그대로 둔다
      companion object {
          fun found(collectionPlayerId: Long, profile: …, brawlers: List<CollectionPlayerSnapshotBrawler>, receivedAt: Instant): CollectionPlayerSnapshotEntity
          fun notFound(collectionPlayerId: Long, receivedAt: Instant): CollectionPlayerSnapshotEntity
      }
  }
  interface CollectionPlayerSnapshotJpaRepository : JpaRepository<CollectionPlayerSnapshotEntity, Long> {
      // 키와 받은 시각만 읽는다. 묶음(brawlers)을 읽지 않는다
      fun findAllByCollectionPlayerIdIn(collectionPlayerIds: Collection<Long>): List<CollectionPlayerSnapshotReceivedAt>
  }
  interface CollectionPlayerSnapshotReceivedAt { val collectionPlayerId: Long; val receivedAt: Instant }   // 인터페이스 프로젝션
  ```

프로필 열(모두 nullable, `PlayerEntity` 의 열 이름과 타입을 그대로 따른다): `name`, `name_color`, `icon_brawlstars_id`, `trophies`, `highest_trophies`, `exp_level`, `exp_points`, `qualified_from_championship_challenge`, `victories_3vs3`, `victories_solo`, `victories_duo`, `best_robo_rumble_time`, `best_time_as_big_brawler`, `total_prestige_level`, `fame`, `fame_tier_name`, `ranked_season_id`, `ranked_rank`, `ranked_rank_name`, `ranked_elo`, `highest_season_ranked_rank`, `highest_season_ranked_rank_name`, `highest_season_ranked_elo`, `highest_all_time_ranked_rank`, `highest_all_time_ranked_rank_name`, `highest_all_time_ranked_elo`, `club_brawlstars_tag`, `club_name`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSnapshotJpaRepositoryTest(private val sut: CollectionPlayerSnapshotJpaRepository, private val entityManager: EntityManager) : DbCoreContextTest() {
    @Test fun `키를 직접 넣은 줄을 저장하고 같은 값으로 읽는다`()      // found(…) 저장 → clear → 프로필 28개 값·brawlers·receivedAt·result=FOUND
    @Test fun `브롤러 110개의 묶음을 넣고 같은 값으로 읽는다`()        // 가젯 2·스타 파워 2·기어 6·하이퍼차지 1 씩
    @Test fun `다시 받으면 같은 줄을 통째로 고친다`()                // updateFound 뒤 count() == 1, 값이 새 것
    @Test fun `없는 태그로 표시해도 앞서 받은 값이 남는다`()           // markNotFound → result=NOT_FOUND, profile·brawlers 그대로, receivedAt 만 새 값
    @Test fun `처음부터 없는 태그는 값 없이 결과와 받은 시각만 든다`()   // notFound(…) → profile == null, brawlers == null
    @Test fun `읽어 온 줄은 새 줄이 아니다`()                       // findById(…).isNew == false
    @Test fun `ID 여럿의 받은 시각을 읽는다`()                      // 셋 가운데 줄이 있는 둘만, 받은 시각이 저장한 값
    @Test fun `받은 시각만 읽을 때 묶음을 읽지 않는다`()             // Hibernate Statistics 나 SQL 로그로 select 절에 brawlers 가 없는지 본다
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*CollectionPlayerSnapshotJpaRepositoryTest*'`
Expected: FAIL (컴파일 오류)

- [ ] **Step 3: 엔티티 · 저장소 · 픽스처를 구현한다**

키를 직접 넣는 엔티티는 `save()` 가 줄마다 select 를 한 번 더 하지 않도록 `Persistable<Long>` 을 구현한다. `@Transient private var persisted = false`, `isNew() = !persisted`, `@PostLoad @PostPersist fun markPersisted()`. `getId()` 는 키 값을 돌려준다.

- [ ] **Step 4: DDL 을 적는다 (마이그레이션과 `schema.sql` 에 같은 문장)**

```sql
-- collection_player_snapshot table
-- 수집 대상 플레이어의 최신 프로필. 키는 stats_player 의 ID 이고 스냅샷 수집만 쓴다. 지우지 않고 덮어쓴다.
create table if not exists collection_player_snapshot
(
    collection_player_id bigint primary key,
    received_at          timestamptz not null,
    result               varchar(25) not null,
    -- 프로필 열 28개 (위 목록, 모두 null 허용. 타입은 player 테이블과 같게)
    brawlers             jsonb,
    created_at           timestamptz not null default now(),
    updated_at           timestamptz not null default now()
);
create index if not exists ix_collection_player_snapshot__received_at
    on collection_player_snapshot (received_at, collection_player_id);

```

외래 키를 걸지 않는다. 지금 있는 테이블을 고치지 않는다. 마이그레이션 머리의 `영향`: 빈 테이블 하나를 새로 만든다(쓰이고 있는 테이블을 잠그지 않는다). `롤백`: `drop table`.

- [ ] **Step 5: 통과를 확인한다**

Run: Step 2 의 명령. Expected: PASS (8 tests)
Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test`. Expected: PASS

- [ ] **Step 6: 로컬 PostgreSQL 에서 DDL 을 한 번 돌려 본다**

테스트 DB 는 H2 라 운영 DDL 을 증명하지 않는다. `docker-compose up -d` 의 `imstargg-postgresql` 에 마이그레이션 파일을 두 번 이어 돌려 오류가 없는지 본다(멱등). 다른 세션의 컨테이너는 건드리지 않는다.

- [ ] **Step 7: 커밋한다**

```bash
git add imstargg-backend/core/core-enum imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 플레이어 스냅샷 테이블을 더한다"
```

---

### Task 3: core-worker — 후보를 뽑아 고르기

**Files:**
- Create: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/domain/collection/CollectionPlayerSnapshotCandidate.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotCandidates.kt`
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotCandidateReader.kt`
- Test: `imstargg-backend/core/core-worker/src/test/kotlin/com/imstargg/worker/brawlstars/domain/collection/CollectionPlayerSnapshotCandidatesTest.kt`
- Test: `…/core-worker/src/test/kotlin/com/imstargg/worker/brawlstars/implement/collection/CollectionPlayerSnapshotCandidateReaderTest.kt`

**Interfaces:**
- Consumes: Task 2 의 `findAllByCollectionPlayerIdIn`, 지금 있는 `CollectionPlayerJpaRepository.findTopByOrderByIdDesc()` · `findAllById(ids)`, 워커의 `kotlin.random.Random` 빈
- Produces:
  ```kotlin
  data class CollectionPlayerSnapshotCandidate(val collectionPlayerId: Long, val brawlStarsTag: String, val receivedAt: Instant?)   // receivedAt 이 null 이면 아직 받지 않았다
  object CollectionPlayerSnapshotCandidates {
      // 스냅샷이 없는 것을 먼저, 그다음 받은 시각이 이른 것부터 count 개. 같으면 ID 가 작은 것부터(구현 뒤 바뀜: 후보를 섞은 차례 — 머리의 "구현 뒤 바뀐 것" 1)
      fun pick(candidates: List<CollectionPlayerSnapshotCandidate>, count: Int): List<CollectionPlayerSnapshotCandidate>
  }
  @Component class CollectionPlayerSnapshotCandidateReader(…) {
      fun read(count: Int): List<CollectionPlayerSnapshotCandidate>   // 풀에 없는 ID 는 빠져 count 보다 적을 수 있다
  }
  ```

`read` 의 차례(설계 3.2 의 고르는 방법):
1. `findTopByOrderByIdDesc()` 로 가장 큰 ID 를 얻는다. 없으면 빈 목록이다.
2. `random.nextLong(1, maxId + 1)` 을 `count` 번 뽑아 겹친 것을 지운다.
3. `collectionPlayerJpaRepository.findAllById(ids)` 로 풀의 줄(ID 와 태그)을 읽는다. 상태를 거르지 않는다.
4. 그 ID 로 `findAllByCollectionPlayerIdIn` 을 불러 받은 시각을 붙인다. 줄이 없으면 null 이다.

풀 테이블에는 쓰지 않는다. 조회는 틱마다 두 번(풀, 스냅샷)에 가장 큰 ID 한 번이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSnapshotCandidatesTest {
    @Test fun `스냅샷이 없는 후보를 먼저 고른다`()
    @Test fun `그다음은 받은 시각이 이른 것부터다`()
    @Test fun `같으면 ID 가 작은 것부터다`()          // 구현 뒤 바뀜: 같으면 후보의 차례를 따른다
    @Test fun `후보가 모자라면 있는 만큼만 준다`()
    @Test fun `후보가 없으면 빈 목록이다`()
}
class CollectionPlayerSnapshotCandidateReaderTest(…) : CoreWorkerContextTest() {   // Random 은 뽑을 값을 정해 둔 것으로 직접 만든 sut 에 넘긴다(PlayerRefreshServiceTest 의 방식)
    // 준비: TRUNCATE TABLE stats_player RESTART IDENTITY 뒤 풀에 30줄, 그중 하나는 BATTLE_LOG_UNAVAILABLE. 스냅샷은 셋에만 있다
    @Test fun `뽑은 ID 의 태그와 받은 시각을 준다`()
    @Test fun `스냅샷이 없는 후보는 받은 시각이 없다`()
    @Test fun `상태를 가리지 않는다`()
    @Test fun `풀에 없는 ID 는 빠진다`()                      // 한 줄을 지운 뒤(테스트에서만) 그 ID 를 뽑게 한다
    @Test fun `같은 ID 를 두 번 뽑아도 후보는 하나다`()
    @Test fun `풀이 비어 있으면 빈 목록이다`()
    @Test fun `풀 테이블의 줄이 바뀌지 않는다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSnapshotCandidatesTest*' --tests '*CollectionPlayerSnapshotCandidateReaderTest*'`. Expected: FAIL (컴파일 오류)

- [ ] **Step 3: 구현한다** — `domain` 은 Kotlin · JDK 표준 라이브러리만 import 한다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령. Expected: PASS (12 tests). 이어 `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(core-worker): 스냅샷을 새로 받을 계정의 후보를 뽑아 고른다"
```

---

### Task 4: core-worker — 스냅샷 새로 받기

**Files:**
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotRefreshResult.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotWrite.kt`
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotWriter.kt`
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotRefresher.kt`
- Test: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotWriterTest.kt`
- Test: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotRefresherTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `CollectionPlayerSnapshotBrawler`, Task 2 의 엔티티 · 저장소, Task 3 의 `CollectionPlayerSnapshotCandidate`, 지금 있는 `BrawlStarsClient.getPlayerInformation(playerTag)` · `BrawlStarsApiFailureClassifier.classify(ex)` · `Clock`
- Produces:
  ```kotlin
  data class CollectionPlayerSnapshotWrite(val inserted: Boolean, val previousReceivedAt: Instant?)
  sealed interface CollectionPlayerSnapshotRefreshResult {
      data class Fetched(val write: CollectionPlayerSnapshotWrite) : CollectionPlayerSnapshotRefreshResult
      data class NotFound(val write: CollectionPlayerSnapshotWrite) : CollectionPlayerSnapshotRefreshResult
      data object UnderMaintenance : CollectionPlayerSnapshotRefreshResult
      data class Failed(val writeFailed: Boolean) : CollectionPlayerSnapshotRefreshResult
  }
  @Component class CollectionPlayerSnapshotWriter(…) {
      @Transactional fun writeFound(collectionPlayerId: Long, response: PlayerResponse, receivedAt: Instant): CollectionPlayerSnapshotWrite
      @Transactional fun writeNotFound(collectionPlayerId: Long, receivedAt: Instant): CollectionPlayerSnapshotWrite
  }
  @Component class CollectionPlayerSnapshotRefresher(…) {
      fun refresh(candidate: CollectionPlayerSnapshotCandidate): CollectionPlayerSnapshotRefreshResult   // 예외를 던지지 않는다
  }
  ```

매핑 규칙(`Player.kt` 의 `updateProfile` 과 같은 값): 이름 없는 `*Name` 은 `""` 가 아니라 **null 그대로** 둔다(스냅샷은 받은 그대로의 사본이다). `club` 은 태그와 이름을 받은 대로 적는다. 스킨은 ID 만(`skin?.id`). 아이템은 ID 만, 기어는 ID 와 레벨.

결과 가르기:
- 200 → `writeFound` → `Fetched`
- `classify(ex)` 가 `NotFound` → `writeNotFound` → `NotFound`
- `UnderMaintenance` → `UnderMaintenance` (분류기가 점검을 등록한다. 쓰지 않는다. 구현 뒤 더함: 등록이 던져도 `UnderMaintenance`)
- `ResponseError` · `CommunicationError` · `null`(해석 실패, `RequestNotPermitted` 포함) → `log.warn` 뒤 `Failed(writeFailed = false)`
- 쓰기에서 난 예외 → `log.warn` 뒤 `Failed(writeFailed = true)`. 그 자리에서 다시 쓰지 않는다(뒤에 다시 뽑힐 때 받는다). 두 파드가 같은 계정의 첫 줄을 함께 넣다 진 쪽도 여기에 든다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSnapshotWriterTest(private val sut: CollectionPlayerSnapshotWriter, …) : CoreWorkerContextTest() {
    @Test fun `줄이 없으면 넣는다`()                          // inserted=true, previousReceivedAt=null. 줄의 값이 응답과 같고 brawlers 가 응답의 브롤러와 같다(아이템은 ID 만)
    @Test fun `줄이 있으면 통째로 고치고 앞선 받은 시각을 돌려준다`()  // inserted=false, previousReceivedAt=앞 값. count()==1
    @Test fun `없는 태그는 결과만 바꾸고 값은 남긴다`()
    @Test fun `처음부터 없는 태그는 값 없는 줄을 넣는다`()
    @Test fun `경쟁전 값이 없는 응답은 0 과 null 로 적는다`()     // 픽스처 player-no-ranked.json 모양
}
class CollectionPlayerSnapshotRefresherTest(private val sut: CollectionPlayerSnapshotRefresher, private val brawlStarsClient: BrawlStarsClient, …) : CoreWorkerContextTest() {
    @Test fun `받으면 스냅샷을 쓰고 받음을 돌려준다`()
    @Test fun `404 면 없는 태그로 적는다`()                    // HttpClientErrorException.NotFound
    @Test fun `503 이면 점검을 등록하고 쓰지 않는다`()            // 점검 줄이 생기고 스냅샷 줄은 없다
    @Test fun `통신 실패는 실패로 돌려주고 던지지 않는다`()        // ResourceAccessException → Failed(writeFailed=false)
    @Test fun `응답을 해석하지 못해도 실패로 돌려준다`()          // RestClientException("parse")
    @Test fun `제한기에서 밀려도 실패로 돌려준다`()              // RequestNotPermitted
    @Test fun `쓰기가 던지면 쓰기 실패로 돌려주고 던지지 않는다`()   // 같은 키의 줄을 함께 넣다 진 경우. DataIntegrityViolationException → Failed(writeFailed=true)
    @Test fun `player 와 풀 테이블은 바뀌지 않는다`()            // 같은 태그의 player 줄과 stats_player 줄이 그대로
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSnapshotWriterTest*' --tests '*CollectionPlayerSnapshotRefresherTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령. Expected: PASS (13 tests). 이어 `:architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(core-worker): 수집 대상 플레이어의 스냅샷을 새로 받는다"
```

---

### Task 5: core-worker — 스냅샷 수집 서비스 · 스케줄 · 요약 로그

**Files:**
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotRefreshScheduleProperties.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotRefreshTally.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotRefreshTallySnapshot.kt`
- Create: `…/worker/brawlstars/application/collection/CollectionPlayerSnapshotRefreshService.kt`
- Create: `…/worker/brawlstars/schedule/collection/CollectionPlayerSnapshotRefreshScheduler.kt`
- Create: `…/worker/config/CollectionPlayerSnapshotRefreshExecutorConfig.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/resources/application.yml` (prod 구역에만)
- Test: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotRefreshTallyTest.kt`
- Test: `…/worker/brawlstars/application/collection/CollectionPlayerSnapshotRefreshServiceTest.kt`
- Test: `…/worker/brawlstars/schedule/collection/CollectionPlayerSnapshotRefreshSchedulerTest.kt`
- Test: `…/worker/config/CollectionPlayerSnapshotRefreshScheduleConfigTest.kt`

**Interfaces:**
- Consumes: Task 3 의 `CollectionPlayerSnapshotCandidateReader.read` · `CollectionPlayerSnapshotCandidates.pick`, Task 4 의 `CollectionPlayerSnapshotRefresher.refresh`, 지금 있는 `BrawlStarsApiMaintenanceChecker.isUnderMaintenance()` · `Clock`
- Produces:
  ```kotlin
  @ConfigurationProperties(prefix = "app.schedule.collection-player-snapshot-refresh")
  data class CollectionPlayerSnapshotRefreshScheduleProperties(
      val enabled: Boolean = false, val interval: Duration = Duration.ofSeconds(2), val playerCount: Int = 5,
      val candidateMultiplier: Int = 10, val concurrency: Int = 2, val summaryInterval: Duration = Duration.ofMinutes(5),
  )   // init: playerCount > 0, candidateMultiplier > 0, concurrency > 0
  class CollectionPlayerSnapshotRefreshTally {        // 스레드에 안전하다
      fun record(result: CollectionPlayerSnapshotRefreshResult, now: Instant)
      fun recordCandidates(candidateCount: Int, unfetchedCount: Int)
      fun recordSkippedTick(); fun recordMaintenanceTick()
      fun drain(): CollectionPlayerSnapshotRefreshTallySnapshot   // 읽고 0 으로 되돌린다
  }
  data class CollectionPlayerSnapshotRefreshTallySnapshot(
      val fetched: Long, val notFound: Long, val underMaintenance: Long, val failed: Long, val writeFailed: Long,
      val inserted: Long, val updated: Long, val rewrittenWithin7Days: Long,
      val candidates: Long, val unfetchedCandidates: Long, val skippedTicks: Long, val maintenanceTicks: Long,
  ) { val isEmpty: Boolean }
  @Service class CollectionPlayerSnapshotRefreshService(…, @Qualifier("collectionPlayerSnapshotRefreshExecutor") executor: Executor) {
      fun refresh()      // 바로 돌아온다
      fun logSummary()
  }
  ```

속도: 틱 2초에 5개면 파드당 초당 2.5회, 파드 둘이면 초당 5회다(결정 14). 후보는 틱마다 50개다(받을 수의 10배, 설계 A.11).

`refresh()` 의 차례:
1. `running.compareAndSet(false, true)` 가 실패하면 `tally.recordSkippedTick()` 뒤 돌아온다. 앞 틱의 일이 아직 돌고 있으면 **새로 고르지 않는다**(결정 43).
2. `executor.execute { try { runBatch() } finally { running.set(false) } }` 뒤 바로 돌아온다. 스케줄 스레드에서는 DB 와 API 를 부르지 않는다.

`runBatch()` 의 차례:
1. 점검 중이면 `tally.recordMaintenanceTick()` 뒤 끝낸다.
2. `candidateReader.read(playerCount * candidateMultiplier)` 로 후보를 얻고 `tally.recordCandidates(후보 수, 받은 시각이 없는 후보 수)` 한다.
3. `CollectionPlayerSnapshotCandidates.pick(candidates, playerCount)` 로 받을 것을 고른다.
4. 고른 것마다 가상 스레드에서 `refresher.refresh(candidate)` 를 부르고 모두 기다린다. **함께 도는 수는 `Semaphore(concurrency)` 로 2 까지다.** 워커의 DB 연결은 파드당 5개이고(대기 한도 1.1초) 갱신과 전투 수집(동시 3)이 같은 풀을 쓴다. 결과를 `tally.record` 한다. (구현 뒤 더함: 하나라도 점검을 받으면 아직 시작하지 않은 것은 부르지 않는다)

실패한 태그를 들고 있거나 다시 받지 않는다. 그 태그의 스냅샷은 그대로라 오래 받지 않은 것으로 남고, 뒤에 후보에 들면 받아진다(설계 3.2).

요약 로그(`logSummary`, `summaryInterval` 마다 한 줄, 한 줄에 `key=value`):

```
[플레이어 스냅샷 수집] 요약 fetched=… notFound=… underMaintenance=… failed=… writeFailed=… inserted=… updated=… rewrittenWithin7Days=… candidates=… unfetchedCandidates=… unfetchedShare=0.42 skippedTicks=… maintenanceTicks=…
```

- `unfetchedShare` 는 `unfetchedCandidates ÷ candidates` 다. 고르게 뽑으므로 풀에서 아직 스냅샷이 없는 계정의 몫을 어림한다. 0 에 가까워지면 풀이 다 찬 것이다.
- `rewrittenWithin7Days` 는 `previousReceivedAt` 이 `now - 7일` 보다 늦은 쓰기의 수다(설계 3.9). 평소에는 0 에 가깝다.
- 모든 수가 0 이면 로그를 남기지 않는다. `logSummary` 는 DB 를 읽지 않는다.

`application.yml`: 기본 구역에는 넣지 않고(코틀린 기본값 `enabled = false`), **prod 구역에만** 아래를 둔다.

```yaml
app:
  schedule:
    collection-player-snapshot-refresh:
      enabled: true
      interval: 2s
      player-count: 5            # 파드당 초당 2.5회. 파드 수(2)와 곱한 값으로 한 바퀴의 길이를 먼저 낸다
      candidate-multiplier: 10   # 후보는 받을 수의 10배. 올리면 풀이 더 빨리 찬다
      concurrency: 2             # DB 연결(파드당 5)을 갱신 · 전투 수집과 나눠 쓴다
      summary-interval: 5m
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSnapshotRefreshTallyTest {
    @Test fun `결과별로 센다`()
    @Test fun `넣은 것과 고쳐 쓴 것을 가른다`()
    @Test fun `앞선 받은 시각이 7일 안이면 따로 센다`()        // now-6일 → 1, now-8일 → 0, null → 0
    @Test fun `쓰기 실패는 실패와 따로 센다`()
    @Test fun `후보와 아직 받지 않은 후보를 센다`()
    @Test fun `읽으면 0 으로 돌아간다`()
}
class CollectionPlayerSnapshotRefreshServiceTest {   // 스프링 없이 직접 만든다. candidateReader · refresher · maintenanceChecker 는 mockk
    @Test fun `틱은 일을 넘기고 바로 돌아온다`()               // refresher 가 CountDownLatch 로 막혀 있어도 refresh() 가 돌아온다
    @Test fun `앞 틱의 일이 돌고 있으면 새로 고르지 않는다`()     // 막힌 동안 refresh() 두 번 더 → read 는 1번, skippedTicks == 2
    @Test fun `풀리면 다시 고른다`()
    @Test fun `점검 중이면 고르지 않는다`()
    @Test fun `후보를 받을 수의 10배 뽑는다`()                // read(50)
    @Test fun `후보 가운데 아직 받지 않은 것과 오래된 것부터 받는다`()
    @Test fun `후보가 모자라면 있는 만큼만 받는다`()
    @Test fun `후보가 없으면 아무것도 받지 않는다`()
    @Test fun `모두 실패해도 다음 틱은 새로 고른다`()          // 실패한 것을 들고 있지 않는다. read 가 다시 불린다
    @Test fun `함께 도는 새로 받기가 concurrency 를 넘지 않는다`() // refresher 안에서 동시에 든 수의 최댓값 <= 2 (고른 것 5개)
    @Test fun `요약 로그에 결과별 수와 아직 받지 않은 몫이 든다`()  // ListAppender 로 한 줄을 잡아 key=value 를 본다
    @Test fun `셀 것이 없으면 요약을 남기지 않는다`()
}
class CollectionPlayerSnapshotRefreshSchedulerTest {
    @Test fun `틱마다 서비스의 refresh 를 부른다`()
    @Test fun `서비스가 던져도 스케줄 밖으로 새지 않는다`()      // try/catch 뒤 log.warn (CollectionEventModeReloadScheduler 와 같은 모양)
}
class CollectionPlayerSnapshotRefreshScheduleConfigTest {   // application.yml 을 YamlPropertySourceLoader 로 읽는다
    @Test fun `스냅샷 수집은 prod 구역에만 켜져 있다`()         // prod 문서: enabled=true, interval=2s, player-count=5, candidate-multiplier=10, concurrency=2. 그 밖의 문서에는 키가 없다
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSnapshotRefresh*'`. Expected: 새 테스트 FAIL

- [ ] **Step 3: 구현한다**

스케줄러는 `@ConditionalOnProperty(prefix = "app.schedule.collection-player-snapshot-refresh", name = ["enabled"], havingValue = "true")` 이고 `@Scheduled(fixedRateString = "\${app.schedule.collection-player-snapshot-refresh.interval}")` 의 `refresh()` 와 `@Scheduled(fixedRateString = "\${…summary-interval}")` 의 `logSummary()` 둘을 둔다. `collectionPlayerSnapshotRefreshExecutor` 빈은 `Executors.newVirtualThreadPerTaskExecutor()` 다.

- [ ] **Step 4: 통과를 확인한다**

Run: Step 2 의 명령. Expected: PASS
Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test`. Expected: PASS (전투 수집 · 갱신 · 새로고침의 테스트가 그대로 통과한다)
Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test`. Expected: PASS

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(core-worker): 수집 대상 플레이어 풀에서 계정을 골라 스냅샷을 받는다"
```

---

### Task 6: 문서 · 버전 · 전체 검사

**Files:**
- Modify: `docs/superdomain/DOMAIN.md`
- Create: `docs/superdomain/adr/2026-12-10-player-snapshot-in-brawlstars-collection.md` (날짜는 쓰는 날로)
- Create: `imstargg-backend/docs/collection-player-snapshot.md`
- Modify: `imstargg-backend/gradle.properties`

- [ ] **Step 1: `DOMAIN.md` 를 고친다** — `superdomain` 의 `domain` 스킬로 한다. brawlstars 의 수집에 "플레이어 스냅샷(수집 대상 플레이어의 최신 프로필)"과 그 수집을 더하고, 규칙에 "스냅샷은 스냅샷 수집만 쓰고, 지우지 않고 덮어쓴다"를 더한다. 클래스 이름은 적지 않는다.

- [ ] **Step 2: 결정 기록을 남긴다** — `superdomain` 의 `adr` 스킬로 한다. 설계 문서의 결정 29~32(스냅샷과 순회를 brawlstars 의 수집에 둔다), 35(순회만 쓰고 갱신과 무관), 36(풀 테이블 옆의 테이블), 42(워커에서 돌린다), 55(묶음은 jsonb), 56(차례로 돌지 않고 무작위로 고른다)을 한 기록에 담는다. 결정마다 이유 · 버린 안 · 비용을 설계 문서 2.1~2.3 에서 옮긴다.

- [ ] **Step 3: 운영 문서를 쓴다** — `collection-player-snapshot.md` 에 넷을 적는다.
  1. 요약 로그의 키마다의 뜻과, 평소 값(`skippedTicks` · `rewrittenWithin7Days` 는 0 에 가깝다. `unfetchedShare` 는 배포 뒤 한 달쯤에 걸쳐 0 으로 간다).
  2. 풀이 얼마나 찼는지 보는 SQL(스냅샷 줄 수 ÷ 풀의 줄 수)과 한 바퀴의 길이를 내는 식(풀의 줄 수 ÷ (파드당 초당 수 × 파드 수)).
  3. 속도나 파드 수를 바꾸기 전에 볼 것: 한 바퀴가 7일보다 짧아지면 백분위의 뜻이 바뀐다(설계 7장).
  4. 브롤러 묶음에 필드를 더하는 배포는 순서를 가리지 않는다. 필드의 뜻을 바꾸거나 지울 때는 읽는 쪽(core-batch)을 워커보다 먼저 올린다. 묶음의 크기를 보는 SQL(`avg(pg_column_size(brawlers))`)도 적는다.

- [ ] **Step 4: 버전을 올린다**

Run: `python3 .claude/skills/release-management/scripts/bump_version.py core-worker minor`
Expected: `coreWorkerVersion=1.4.0-SNAPSHOT`

- [ ] **Step 5: 전체 검사**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL. `ProductionPinnedViolations.kt` 가 바뀌지 않았다(`git diff --stat` 로 본다).

- [ ] **Step 6: 커밋한다**

```bash
git add docs imstargg-backend
git commit -m "docs: 플레이어 스냅샷 수집의 도메인 정의 · 결정 기록 · 운영 문서를 더한다"
```

---

## 사람 단계 (계획의 태스크가 하지 않는다)

1. 운영 DB 에 마이그레이션(`V…__create_collection_player_snapshot.sql`)을 적용한다. 옛 판의 워커는 새 테이블을 모른 채 그대로 돈다.
2. core-worker 를 배포한다. 스냅샷 수집이 시작되고, 25일쯤에 풀의 약 94%, 30일쯤에 99% 가 찬다(모의 실험, 설계 A.11).
3. 배포 뒤 요약 로그로 본다(설계 4장의 1·7·8): 시간당 약 1.8만 줄이 드는가, `skippedTicks` 가 0 에 가까운가, 수집 전투 저장 수가 전과 같은가, 429 가 없는가.
