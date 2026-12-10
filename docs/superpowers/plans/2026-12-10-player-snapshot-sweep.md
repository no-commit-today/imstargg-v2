# 플레이어 스냅샷 순회 (백분위 1단계 · brawlstars 쪽) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 워커가 수집 대상 플레이어 풀을 한 바퀴씩 돌며 `/players/{tag}` 를 받아, 풀 테이블 옆의 스냅샷 테이블에 계정마다 한 줄로 넣거나 고쳐 쓴다.

**Architecture:** core-worker 의 brawlstars 수집에 스케줄 하나를 더한다. 스케줄 틱은 일을 가상 스레드에 넘기고 바로 돌아온다. 두 파드는 커서 한 줄을 `@Version` 낙관락으로 나눠 가져가고, 받은 프로필은 플레이어 값 열과 앱이 묶어 압축한 브롤러 바이트 한 열로 저장한다. 풀 테이블과 `player` 쪽 테이블은 고치지 않는다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Data JPA(Hibernate 7.4), JUnit 5 · mockk · springmockk · AssertJ, Gradle 9.9.1, `architecture-test`

**Spec:** `docs/superpowers/specs/2026-12-03-player-percentile-design.md` (3.1~3.3, 3.9 의 "순회가 남기는 것", 3.10, 3.11, 4장, 6장, 8장)

**짝이 되는 계획:** `docs/superpowers/plans/2026-12-10-player-percentile-distribution.md` (statistics 쪽). 그 계획은 이 계획의 Task 1·2 가 만든 스냅샷 엔티티와 브롤러 코덱을 읽는다. 이 계획이 먼저다.

**실행할 브랜치:** 설계 문서와 이 계획은 `claude/ranking-system-design-144000` 에만 있다(push 전). 이 브랜치의 끝에서 `feature/player-snapshot-sweep` 을 따서 실행한다. `develop` 에서 새로 따면 설계 문서가 없다.

## 설계 문서와 달라진 사실

설계 문서의 기준 코드는 `a59df9e0` 이고, 이 계획은 `develop` `c715eb10` 을 합친 코드에 맞췄다.

- 설계 3.11 의 "전투 수집과 주기 새로고침은 Service 가 클라이언트를 직접 쓰고 있고 고정된 위반"은 이제 없다. 고정 목록에는 SQL 파일 넷만 남았다. 순회가 `implement` 로 공식 API 를 부르는 것은 그대로다.
- 전투 수집은 dev 와 prod 에 켜져 있다. 순회는 설계대로 **prod 에만** 켠다(dev 의 제한기는 초당 1회다).
- 리포에 Micrometer 를 쓰는 곳이 없다. 설계 3.9 의 "순회가 남기는 것(로그나 지표)"은 **주기 요약 로그**로 낸다.
- 리포에 `ByteArray` 열이 없었다. `columnDefinition = "bytea"` 와 키를 직접 넣는 `Persistable` 엔티티가 H2(MODE=PostgreSQL)에서 1.5MB 까지 넣고 읽히는 것을 2026-12-10 에 임시 테스트로 확인했다.
- 워커의 파드 수 2 는 `imstargg-deploy/apps/prod/core-worker/values.yaml` 의 `replicaCount: 2` 다.

## 이름표 (이 계획이 정한 것. Task 1 에서 사전에 먼저 등록한다)

| 설계 문서의 말 | 영문 | 쓰는 이름 |
|---|---|---|
| 순회 | sweep | `CollectionPlayerSweep…`, 설정 `app.schedule.collection-player-sweep` |
| 바퀴 | cycle | `cycle` |
| 풀을 나눈 묶음 | slice (조각) | `slice`, `sliceCount` |
| 자리 표시 | cursor (커서) | `CollectionPlayerSweepCursorEntity`, 테이블 `collection_player_sweep_cursor` |
| 스냅샷 | snapshot | `CollectionPlayerSnapshotEntity`, 테이블 `collection_player_snapshot` |
| 받은 시각 | received_at | `receivedAt` |
| 결과(있음 / 없는 태그) | result | `CollectionPlayerSnapshotResult { FOUND, NOT_FOUND }` |
| 브롤러 묶음 | brawlers(코덱) | 열 `brawlers`, `CollectionPlayerSnapshotBrawlersCodec` |
| 새로 받기 | refresh | `CollectionPlayerSnapshotRefresher` |

풀 테이블의 ID 를 담는 키 열은 `collection_player_id` 다(`stats_` 머리글을 쓰지 않는다, 설계 4장).

## Global Constraints

- 풀 테이블(`stats_player`)의 엔티티, 지금 있는 조회 셋, 상태 쓰기, 그 테스트를 고치지 않는다. `player` · `player_brawler` 도 쓰지 않는다.
- 쓰기는 JPA 저장소로만 한다. `org.springframework.jdbc` import, `createNativeQuery(`, `nativeQuery = true`, QueryDSL update·delete·insert 를 쓰지 않는다. `ProductionPinnedViolations.kt` 에 줄을 더하지 않는다.
- DB 전용 문장(`on conflict`, `merge`)과 DB 전용 함수를 쓰지 않는다. 테스트 DB 는 H2 다.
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

1. 두 파드가 커서의 첫 줄을 함께 넣거나 같은 버전을 함께 고칠 때 — 한쪽이 다시 읽고 서로 다른 ID 를 가져간다(Task 4).
2. 한 틱의 조회가 모두 실패할 때(키 거부, 통신 끊김) — 커서가 더 나아가지 않고 같은 태그를 다시 받는다(Task 6).
3. 틱 도중 503 이 올 때 — 그 태그를 버리지 않고 점검이 끝난 뒤 다시 받는다(Task 6).
4. 처음 받은 응답이 404 인 태그와, 값이 있던 태그가 404 로 바뀔 때 — 앞의 것은 값 없는 줄, 뒤의 것은 값이 남은 채 결과만 바뀐다(Task 2·5).
5. "새로 받기"가 끝나지 않고 있을 때 — 스케줄 틱이 바로 돌아오고, 커서를 더 가져가지 않는다(Task 6).

---

### Task 1: db-core — 용어 등록과 브롤러 코덱

**Files:**
- Modify: `docs/superglossary/glossary.md`
- Create: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/CollectionPlayerSnapshotBrawler.kt`
- Create: `…/brawlstars/collection/CollectionPlayerSnapshotGear.kt`
- Create: `…/brawlstars/collection/CollectionPlayerSnapshotBrawlersCodec.kt`
- Create: `…/brawlstars/collection/UnsupportedCollectionPlayerSnapshotVersionException.kt`
- Test: `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/CollectionPlayerSnapshotBrawlersCodecTest.kt`

**Interfaces:**
- Produces:
  ```kotlin
  data class CollectionPlayerSnapshotBrawler(
      val brawlerBrawlStarsId: Long, val power: Int, val rank: Int, val trophies: Int, val highestTrophies: Int,
      val prestigeLevel: Int, val currentWinStreak: Int, val maxWinStreak: Int, val skinBrawlStarsId: Long?,
      val buffyHyperCharge: Boolean, val buffyGadget: Boolean, val buffyStarPower: Boolean,
      val gadgetBrawlStarsIds: List<Long>, val starPowerBrawlStarsIds: List<Long>,
      val hyperChargeBrawlStarsIds: List<Long>, val gears: List<CollectionPlayerSnapshotGear>,
  )
  data class CollectionPlayerSnapshotGear(val brawlStarsId: Long, val level: Int)
  object CollectionPlayerSnapshotBrawlersCodec {
      const val VERSION: Int = 1
      fun encode(brawlers: List<CollectionPlayerSnapshotBrawler>): ByteArray
      fun decode(bytes: ByteArray): List<CollectionPlayerSnapshotBrawler>   // 모르는 판이면 UnsupportedCollectionPlayerSnapshotVersionException
  }
  class UnsupportedCollectionPlayerSnapshotVersionException(val version: Int) : RuntimeException
  ```

- [ ] **Step 1: 용어를 사전에 등록한다**

`/superglossary:glossary` 스킬로 아래를 등록한다. 이미 있는 줄은 설명만 넓힌다.

| 한글 | 영문 | 설명 |
|---|---|---|
| 순회 | sweep | 수집 대상 플레이어 풀을 차례로 돌며 프로필을 받는 일 |
| 바퀴 | cycle | 순회가 풀 전체를 한 번 도는 단위 |
| 조각 | slice | 순회가 풀을 나눈 묶음. ID 를 조각 수로 나눈 나머지가 같은 태그 |
| 커서 | cursor | 순회가 어디까지 돌았는지 적는 줄. 집계의 체크포인트와 구분한다 |
| 받음 | receive | 공식 API 에서 응답을 받음(received_at) |

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSnapshotBrawlersCodecTest {
    @Test fun `묶었다 풀면 같은 값이다`()            // 브롤러 3개(아이템 섞음) → decode(encode(x)) == x
    @Test fun `브롤러가 하나이고 아이템이 없어도 같은 값이다`()
    @Test fun `스킨이 없으면 null 로 돌아온다`()
    @Test fun `브롤러 110개를 모두 가진 계정도 같은 값이다`()   // 가젯 2·스타 파워 2·기어 6·하이퍼차지 1 씩
    @Test fun `첫 바이트는 판 번호다`()               // encode(x)[0].toInt() == 1
    @Test fun `모르는 판 번호는 읽지 않고 알린다`()      // byteArrayOf(9, …) → UnsupportedCollectionPlayerSnapshotVersionException(version = 9)
    @Test fun `빈 목록도 묶고 푼다`()
}
```

- [ ] **Step 3: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*CollectionPlayerSnapshotBrawlersCodecTest*'`
Expected: FAIL (컴파일 오류 — 타입이 없다)

- [ ] **Step 4: 코덱을 구현한다**

바이트 형식(판 1). 첫 바이트는 판 번호, 나머지는 `java.util.zip.Deflater`(기본 수준)로 압축한 본문이다. 본문은 `DataOutputStream` 으로 적는다.

```
short  브롤러 수
브롤러마다:
  int id · byte power · short rank · int trophies · int highestTrophies
  short prestigeLevel · short currentWinStreak · short maxWinStreak
  int skinId (없으면 0) · byte buffies (1=hyperCharge, 2=gadget, 4=starPower 의 합)
  byte 가젯 수 + int id…  · byte 스타 파워 수 + int id…  · byte 하이퍼차지 수 + int id…
  byte 기어 수 + (int id, byte level)…
```

ID 는 `Long` 으로 받고 `int` 로 적는다(공식 ID 는 16,000,000 대와 23,000,000 대다). 범위를 벗어나면 `require` 로 막는다.

- [ ] **Step 5: 통과를 확인한다**

Run: 위와 같음. Expected: PASS (7 tests)

- [ ] **Step 6: 커밋한다**

```bash
git add docs/superglossary/glossary.md imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 플레이어 스냅샷의 브롤러 코덱을 더한다"
```

---

### Task 2: db-core — 스냅샷 · 커서 엔티티와 DDL

**Files:**
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/CollectionPlayerSnapshotResult.kt`
- Create: `…/db/core/brawlstars/collection/CollectionPlayerSnapshotEntity.kt`
- Create: `…/db/core/brawlstars/collection/CollectionPlayerSnapshotProfileEmbeddable.kt`
- Create: `…/db/core/brawlstars/collection/CollectionPlayerSweepCursorEntity.kt`
- Create: `…/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepository.kt`
- Create: `…/db/core/brawlstars/collection/repository/CollectionPlayerSweepCursorJpaRepository.kt`
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261211__create_collection_player_snapshot.sql` (날짜는 쓰는 날로)
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql` (`stats_player` 블록 바로 아래)
- Create: `imstargg-backend/infrastructure/db-core/src/testFixtures/kotlin/com/imstargg/infrastructure/db/core/test/fixture/CollectionPlayerSnapshotEntityFixture.kt`
- Test: `…/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepositoryTest.kt`
- Test: `…/collection/repository/CollectionPlayerSweepCursorJpaRepositoryTest.kt`

**Interfaces:**
- Consumes: Task 1 의 코덱(바이트는 호출하는 쪽이 만들어 넘긴다. 엔티티는 `ByteArray` 만 안다)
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
      var brawlers: ByteArray?; protected set            // columnDefinition = "bytea"
      fun updateFound(profile: CollectionPlayerSnapshotProfileEmbeddable, brawlers: ByteArray, receivedAt: Instant)
      fun markNotFound(receivedAt: Instant)              // profile · brawlers 는 그대로 둔다
      companion object {
          fun found(collectionPlayerId: Long, profile: …, brawlers: ByteArray, receivedAt: Instant): CollectionPlayerSnapshotEntity
          fun notFound(collectionPlayerId: Long, receivedAt: Instant): CollectionPlayerSnapshotEntity
      }
  }
  interface CollectionPlayerSnapshotJpaRepository : JpaRepository<CollectionPlayerSnapshotEntity, Long>

  @Entity @Table(name = "collection_player_sweep_cursor")
  class CollectionPlayerSweepCursorEntity(cycle: Long, slice: Int, sliceOffset: Long, cycleMaxId: Long) : BaseTimeEntity(), Persistable<Long> {
      val cursorId: Long = SINGLETON_ID                  // @Id, 늘 1
      var cycle: Long; var slice: Int; var sliceOffset: Long; var cycleMaxId: Long   // protected set
      @Version val version: Long = 0
      fun moveTo(cycle: Long, slice: Int, sliceOffset: Long, cycleMaxId: Long)
      companion object { const val SINGLETON_ID: Long = 1L }
  }
  interface CollectionPlayerSweepCursorJpaRepository : JpaRepository<CollectionPlayerSweepCursorEntity, Long>
  ```

프로필 열(모두 nullable, `PlayerEntity` 의 열 이름과 타입을 그대로 따른다): `name`, `name_color`, `icon_brawlstars_id`, `trophies`, `highest_trophies`, `exp_level`, `exp_points`, `qualified_from_championship_challenge`, `victories_3vs3`, `victories_solo`, `victories_duo`, `best_robo_rumble_time`, `best_time_as_big_brawler`, `total_prestige_level`, `fame`, `fame_tier_name`, `ranked_season_id`, `ranked_rank`, `ranked_rank_name`, `ranked_elo`, `highest_season_ranked_rank`, `highest_season_ranked_rank_name`, `highest_season_ranked_elo`, `highest_all_time_ranked_rank`, `highest_all_time_ranked_rank_name`, `highest_all_time_ranked_elo`, `club_brawlstars_tag`, `club_name`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSnapshotJpaRepositoryTest(private val sut: CollectionPlayerSnapshotJpaRepository, private val entityManager: EntityManager) : DbCoreContextTest() {
    @Test fun `키를 직접 넣은 줄을 저장하고 같은 값으로 읽는다`()      // found(…) 저장 → clear → 프로필 28개 값·brawlers 바이트·receivedAt·result=FOUND
    @Test fun `브롤러 바이트 3KB 를 넣고 읽는다`()
    @Test fun `다시 받으면 같은 줄을 통째로 고친다`()                // updateFound 뒤 count() == 1, 값이 새 것
    @Test fun `없는 태그로 표시해도 앞서 받은 값이 남는다`()           // markNotFound → result=NOT_FOUND, profile·brawlers 그대로, receivedAt 만 새 값
    @Test fun `처음부터 없는 태그는 값 없이 결과와 받은 시각만 든다`()   // notFound(…) → profile == null, brawlers == null
    @Test fun `읽어 온 줄은 새 줄이 아니다`()                       // findById(…).isNew == false
}
class CollectionPlayerSweepCursorJpaRepositoryTest(private val sut: CollectionPlayerSweepCursorJpaRepository, …) : DbCoreContextTest() {
    @Test fun `커서는 한 줄이고 키는 1 이다`()
    @Test fun `같은 버전을 둘이 고치면 뒤의 것이 실패한다`()            // 두 번 읽어 둘 다 moveTo → 두 번째 saveAndFlush 가 ObjectOptimisticLockingFailureException
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*CollectionPlayerSnapshotJpaRepositoryTest*' --tests '*CollectionPlayerSweepCursorJpaRepositoryTest*'`
Expected: FAIL (컴파일 오류)

- [ ] **Step 3: 엔티티 · 저장소 · 픽스처를 구현한다**

키를 직접 넣는 엔티티는 `save()` 가 줄마다 select 를 한 번 더 하지 않도록 `Persistable<Long>` 을 구현한다. `@Transient private var persisted = false`, `isNew() = !persisted`, `@PostLoad @PostPersist fun markPersisted()`. `getId()` 는 키 값을 돌려준다.

- [ ] **Step 4: DDL 을 적는다 (마이그레이션과 `schema.sql` 에 같은 문장)**

```sql
-- collection_player_snapshot table
-- 수집 대상 플레이어의 최신 프로필. 키는 stats_player 의 ID 이고 순회만 쓴다. 지우지 않고 덮어쓴다.
create table if not exists collection_player_snapshot
(
    collection_player_id bigint primary key,
    received_at          timestamptz not null,
    result               varchar(25) not null,
    -- 프로필 열 28개 (위 목록, 모두 null 허용. 타입은 player 테이블과 같게)
    brawlers             bytea,
    created_at           timestamptz not null default now(),
    updated_at           timestamptz not null default now()
);
create index if not exists ix_collection_player_snapshot__received_at
    on collection_player_snapshot (received_at, collection_player_id);

-- collection_player_sweep_cursor table
create table if not exists collection_player_sweep_cursor
(
    collection_player_sweep_cursor_id bigint primary key,
    cycle        bigint not null,
    slice        int    not null,
    slice_offset bigint not null,
    cycle_max_id bigint not null,
    version      bigint not null,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);
```

외래 키를 걸지 않는다. 지금 있는 테이블을 고치지 않는다. 마이그레이션 머리의 `영향`: 빈 테이블 둘을 새로 만든다(쓰이고 있는 테이블을 잠그지 않는다). `롤백`: `drop table`.

- [ ] **Step 5: 통과를 확인한다**

Run: Step 2 의 명령. Expected: PASS (8 tests)
Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test`. Expected: PASS

- [ ] **Step 6: 로컬 PostgreSQL 에서 DDL 을 한 번 돌려 본다**

테스트 DB 는 H2 라 운영 DDL 을 증명하지 않는다. `docker-compose up -d` 의 `imstargg-postgresql` 에 마이그레이션 파일을 두 번 이어 돌려 오류가 없는지 본다(멱등). 다른 세션의 컨테이너는 건드리지 않는다.

- [ ] **Step 7: 커밋한다**

```bash
git add imstargg-backend/core/core-enum imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 플레이어 스냅샷 테이블과 순회 커서를 더한다"
```

---

### Task 3: core-worker — 순회 위치 계산 (순수 도메인)

**Files:**
- Create: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/domain/collection/CollectionPlayerSweepPosition.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSweepClaim.kt`
- Test: `imstargg-backend/core/core-worker/src/test/kotlin/com/imstargg/worker/brawlstars/domain/collection/CollectionPlayerSweepPositionTest.kt`

**Interfaces:**
- Produces:
  ```kotlin
  data class CollectionPlayerSweepPosition(val cycle: Long, val slice: Int, val sliceOffset: Long, val cycleMaxId: Long) {
      fun claim(count: Int, sliceCount: Int, currentMaxId: Long): CollectionPlayerSweepClaim
      fun progress(sliceCount: Int): Double            // 0.0~1.0, 이번 바퀴에서 지나온 몫
      companion object { fun start(currentMaxId: Long): CollectionPlayerSweepPosition }  // cycle=1, slice=0, sliceOffset=0
  }
  data class CollectionPlayerSweepClaim(val ids: List<Long>, val next: CollectionPlayerSweepPosition)
  ```

규칙(설계 3.2 의 권하는 방법):
- 한 자리의 ID 는 `slice + sliceOffset × sliceCount` 다. 1 이상 `cycleMaxId` 이하만 쓴다(0 은 건너뛴다).
- 차례는 조각 0 부터 `sliceCount - 1` 까지, 한 조각 안에서는 `sliceOffset` 이 작은 것부터다.
- 조각이 끝나면 다음 조각의 `sliceOffset = 0` 으로 넘어가며 같은 `claim` 안에서 이어 가져간다.
- 마지막 조각까지 끝나면 그 `claim` 은 거기서 멈추고(ID 가 `count` 보다 적을 수 있다), `next` 는 `cycle + 1`, `slice = 0`, `sliceOffset = 0`, `cycleMaxId = currentMaxId` 다.
- `cycleMaxId` 가 0 이면(풀이 비었다) ID 없이 `next = start(currentMaxId)` 다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSweepPositionTest {
    @Test fun `한 바퀴에 모든 ID 를 한 번씩 가져간다`()        // maxId=23, sliceCount=5, count=4 로 바퀴가 넘어갈 때까지 → ids 를 모으면 1..23 이 한 번씩
    @Test fun `한 조각의 ID 는 전체에 걸쳐 있다`()            // maxId=100, sliceCount=10, 조각 3 → 3,13,…,93
    @Test fun `조각 0 은 0 을 건너뛴다`()                   // 첫 claim 의 첫 ID 가 sliceCount
    @Test fun `조각의 끝을 넘으면 다음 조각에서 이어 가져간다`()
    @Test fun `바퀴의 끝에서는 남은 것만 주고 다음 바퀴로 넘긴다`()  // next.cycle == 2, next.cycleMaxId == currentMaxId
    @Test fun `바퀴 중에 늘어난 ID 는 다음 바퀴에 든다`()      // cycleMaxId=10 인 바퀴에서 currentMaxId=15 → 이번 바퀴에 11..15 없음, 다음 바퀴에 있음
    @Test fun `풀이 비어 있으면 아무것도 가져가지 않는다`()
    @Test fun `진행률은 지나온 조각의 몫이다`()               // slice=1200, sliceCount=2400 → 0.5
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSweepPositionTest*'`. Expected: FAIL (컴파일 오류)

- [ ] **Step 3: 구현한다** — `domain` 은 Kotlin · JDK 표준 라이브러리만 import 한다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령. Expected: PASS (8 tests)

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(core-worker): 플레이어 스냅샷 순회의 위치 계산을 더한다"
```

---

### Task 4: core-worker — 커서에서 대상 가져가기

**Files:**
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSweepTarget.kt`
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSweepClaimer.kt`
- Test: `…/core-worker/src/test/kotlin/com/imstargg/worker/brawlstars/implement/collection/CollectionPlayerSweepClaimerTest.kt`

**Interfaces:**
- Consumes: Task 2 의 `CollectionPlayerSweepCursorEntity` · 저장소, Task 3 의 `CollectionPlayerSweepPosition`, 지금 있는 `CollectionPlayerJpaRepository.findTopByOrderByIdDesc()` 와 `findAllById(ids)`
- Produces:
  ```kotlin
  data class CollectionPlayerSweepTarget(val collectionPlayerId: Long, val brawlStarsTag: String)
  @Component class CollectionPlayerSweepClaimer(…) {
      fun claim(count: Int, sliceCount: Int): List<CollectionPlayerSweepTarget>   // 비어 있는 ID 는 빠진다
      fun position(): CollectionPlayerSweepPosition?                              // 요약 로그용. 커서가 없으면 null
  }
  ```

지킬 것:
- 커서를 고치는 트랜잭션은 `claim` 이 돌아오기 **전에 커밋된다**(`TransactionTemplate`). 조회는 그 뒤에 시작한다.
- 버전 충돌(`OptimisticLockingFailureException`)과 첫 줄을 함께 넣다 생긴 충돌(`DataIntegrityViolationException`)은 **트랜잭션 밖에서** 다시 읽어 다시 한다. 5번까지 하고, 그래도 안 되면 빈 목록을 돌려준다(다음 틱이 다시 한다).
- 풀 테이블에는 쓰지 않는다. 상태를 거르지 않는다(`BATTLE_LOG_UNAVAILABLE` 도 가져간다).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSweepClaimerTest(private val sut: CollectionPlayerSweepClaimer, …) : CoreWorkerContextTest() {
    // 준비: TRUNCATE TABLE stats_player RESTART IDENTITY 뒤 풀에 30줄, 그중 하나는 BATTLE_LOG_UNAVAILABLE
    @Test fun `커서가 없으면 만들고 첫 대상을 준다`()
    @Test fun `이어서 가져가면 겹치지 않는다`()                  // claim(5, 4) 를 바퀴가 넘어갈 때까지 → 30개가 한 번씩
    @Test fun `상태를 가리지 않는다`()
    @Test fun `풀에 없는 ID 는 건너뛴다`()                     // 한 줄을 지운 뒤(테스트에서만) → 그 ID 가 대상에 없다
    @Test fun `가져간 자리는 돌아오기 전에 커밋돼 있다`()          // claim 뒤 다른 트랜잭션에서 읽은 커서가 나아가 있다
    @Test fun `둘이 함께 가져가면 서로 다른 대상을 받는다`()       // 스레드 둘이 CountDownLatch 로 함께 시작해, 합이 30개가 될 때까지 claim(5, 4) 를 되풀이한다(빈 결과면 다시 부른다) → 겹침 0, 빠짐 0
    @Test fun `풀 테이블의 줄이 바뀌지 않는다`()                 // 앞뒤의 status · updatedAt 이 같다
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSweepClaimerTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령. Expected: PASS (7 tests). 이어 `:architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(core-worker): 순회 커서에서 대상을 나눠 가져간다"
```

---

### Task 5: core-worker — 스냅샷 새로 받기

**Files:**
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotRefreshResult.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSnapshotWrite.kt`
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotWriter.kt`
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotRefresher.kt`
- Test: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotWriterTest.kt`
- Test: `…/worker/brawlstars/implement/collection/CollectionPlayerSnapshotRefresherTest.kt`

**Interfaces:**
- Consumes: Task 1 의 코덱, Task 2 의 엔티티 · 저장소, Task 4 의 `CollectionPlayerSweepTarget`, 지금 있는 `BrawlStarsClient.getPlayerInformation(playerTag)` · `BrawlStarsApiFailureClassifier.classify(ex)` · `Clock`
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
      fun refresh(target: CollectionPlayerSweepTarget): CollectionPlayerSnapshotRefreshResult   // 예외를 던지지 않는다
  }
  ```

매핑 규칙(`Player.kt` 의 `updateProfile` 과 같은 값): 이름 없는 `*Name` 은 `""` 가 아니라 **null 그대로** 둔다(스냅샷은 받은 그대로의 사본이다). `club` 은 태그와 이름을 받은 대로 적는다. 스킨은 ID 만(`skin?.id`). 아이템은 ID 만, 기어는 ID 와 레벨.

결과 가르기:
- 200 → `writeFound` → `Fetched`
- `classify(ex)` 가 `NotFound` → `writeNotFound` → `NotFound`
- `UnderMaintenance` → `UnderMaintenance` (분류기가 점검을 등록한다. 쓰지 않는다)
- `ResponseError` · `CommunicationError` · `null`(해석 실패, `RequestNotPermitted` 포함) → `log.warn` 뒤 `Failed(writeFailed = false)`
- 쓰기에서 난 예외 → `log.warn` 뒤 `Failed(writeFailed = true)`. 그 자리에서 다시 쓰지 않는다(다음 바퀴에 받는다).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSnapshotWriterTest(private val sut: CollectionPlayerSnapshotWriter, …) : CoreWorkerContextTest() {
    @Test fun `줄이 없으면 넣는다`()                          // inserted=true, previousReceivedAt=null. 줄의 값이 응답과 같고 brawlers 를 풀면 응답의 브롤러와 같다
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
    @Test fun `player 와 풀 테이블은 바뀌지 않는다`()            // 같은 태그의 player 줄과 stats_player 줄이 그대로
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSnapshotWriterTest*' --tests '*CollectionPlayerSnapshotRefresherTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령. Expected: PASS (12 tests). 이어 `:architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(core-worker): 수집 대상 플레이어의 스냅샷을 새로 받는다"
```

---

### Task 6: core-worker — 순회 서비스 · 스케줄 · 요약 로그

**Files:**
- Create: `…/worker/brawlstars/implement/collection/CollectionPlayerSweepScheduleProperties.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSweepTally.kt`
- Create: `…/worker/brawlstars/domain/collection/CollectionPlayerSweepTallySnapshot.kt`
- Create: `…/worker/brawlstars/application/collection/CollectionPlayerSweepService.kt`
- Create: `…/worker/brawlstars/schedule/collection/CollectionPlayerSweepScheduler.kt`
- Create: `…/worker/config/CollectionPlayerSweepExecutorConfig.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/resources/application.yml` (prod 구역에만)
- Test: `…/worker/brawlstars/domain/collection/CollectionPlayerSweepTallyTest.kt`
- Test: `…/worker/brawlstars/application/collection/CollectionPlayerSweepServiceTest.kt`
- Test: `…/worker/brawlstars/schedule/collection/CollectionPlayerSweepSchedulerTest.kt`
- Test: `…/worker/config/CollectionPlayerSweepScheduleConfigTest.kt`

**Interfaces:**
- Consumes: Task 4 의 `CollectionPlayerSweepClaimer`, Task 5 의 `CollectionPlayerSnapshotRefresher`, 지금 있는 `BrawlStarsApiMaintenanceChecker.isUnderMaintenance()` · `Clock`
- Produces:
  ```kotlin
  @ConfigurationProperties(prefix = "app.schedule.collection-player-sweep")
  data class CollectionPlayerSweepScheduleProperties(
      val enabled: Boolean = false, val interval: Duration = Duration.ofSeconds(2), val playerCount: Int = 5,
      val concurrency: Int = 2, val sliceCount: Int = 2400, val holdProbeAfter: Int = 30,
      val summaryInterval: Duration = Duration.ofMinutes(5),
  )   // init: playerCount > 0, concurrency > 0, sliceCount > 0, holdProbeAfter > 0
  class CollectionPlayerSweepTally {        // 스레드에 안전하다
      fun record(result: CollectionPlayerSnapshotRefreshResult, now: Instant)
      fun recordSkippedTick(); fun recordMaintenanceTick(); fun recordHeldBatch()
      fun drain(): CollectionPlayerSweepTallySnapshot   // 읽고 0 으로 되돌린다
  }
  data class CollectionPlayerSweepTallySnapshot(
      val fetched: Long, val notFound: Long, val underMaintenance: Long, val failed: Long, val writeFailed: Long,
      val inserted: Long, val updated: Long, val rewrittenWithin7Days: Long,
      val skippedTicks: Long, val maintenanceTicks: Long, val heldBatches: Long,
  ) { val isEmpty: Boolean }
  @Service class CollectionPlayerSweepService(…, @Qualifier("collectionPlayerSweepExecutor") executor: Executor) {
      fun sweep()        // 바로 돌아온다
      fun logSummary()   // 커서를 읽으므로 이것도 실행기로 넘기고 바로 돌아온다
  }
  ```

속도: 틱 2초에 5개면 파드당 초당 2.5회, 파드 둘이면 초당 5회다(결정 14). 조각 2,400개면 풀 1,099만에서 한 조각이 약 15분이다. `sliceCount` 는 운영에 나간 뒤 바꾸지 않는다(차례가 달라진다).

`sweep()` 의 차례:
1. `running.compareAndSet(false, true)` 가 실패하면 `tally.recordSkippedTick()` 뒤 돌아온다. 앞 틱의 일이 아직 돌고 있으면 **커서를 더 가져가지 않는다**(결정 43).
2. `executor.execute { try { runBatch() } finally { running.set(false) } }` 뒤 바로 돌아온다. 스케줄 스레드에서는 DB 와 API 를 부르지 않는다.

`runBatch()` 의 차례:
1. 점검 중이면 `tally.recordMaintenanceTick()` 뒤 끝낸다.
2. 대상은 `held`(들고 있는 대상)가 있으면 그것, 없으면 `claimer.claim(playerCount, sliceCount)`.
3. 대상마다 가상 스레드에서 `refresher.refresh(target)` 를 부르고 모두 기다린다. **함께 도는 수는 `Semaphore(concurrency)` 로 2 까지다.** 워커의 DB 연결은 파드당 5개이고(대기 한도 1.1초) 갱신과 전투 수집(동시 3)이 같은 풀을 쓴다. 결과를 `tally.record` 한다.
4. 다음 틱에 들고 갈 대상을 정한다.
   - 결과에 `UnderMaintenance` 가 하나라도 있으면: `UnderMaintenance` 와 `Failed` 였던 대상을 든다.
   - 대상이 있고 결과가 **모두** `Failed` 면: 대상 전부를 들고 `tally.recordHeldBatch()`, `log.warn`.
   - 그 밖에는 비운다. 하나씩 난 `Failed` 는 다음 바퀴에 받는다.
5. 든 대상이 `holdProbeAfter`(30번, 틱 2초면 1분) 잇달아 모두 실패하면, 다음 틱은 든 것을 버리고 **새 대상을 가져가 떠본다.** 새 대상도 모두 실패하면 그것을 든다(바깥이 막힌 것이다). 하나라도 받으면 이어 간다(버린 대상만의 문제였다). 버린 대상은 다음 바퀴에 받는다. 그래서 바깥이 막힌 동안 건너뛰는 태그는 분당 `playerCount` 개로 묶이고, 한 태그만의 실패로 순회가 영영 멈추지 않는다. 점검 중이라 건너뛴 틱은 이 수에 넣지 않는다.

`held` 는 파드의 메모리에만 있다. 파드가 죽으면 그 대상은 다음 바퀴에 받는다(설계 7장이 받아들인 것).

요약 로그(`logSummary`, `summaryInterval` 마다 한 줄, 한 줄에 `key=value`):

```
[플레이어 스냅샷 순회] 요약 fetched=… notFound=… underMaintenance=… failed=… writeFailed=… inserted=… updated=… rewrittenWithin7Days=… skippedTicks=… maintenanceTicks=… heldBatches=… cycle=… slice=… progress=0.42
```

`rewrittenWithin7Days` 는 `previousReceivedAt` 이 `now - 7일` 보다 늦은 쓰기의 수다(설계 3.9). 모든 수가 0 이고 커서가 없으면 로그를 남기지 않는다.

`application.yml`: 기본 구역에는 넣지 않고(코틀린 기본값 `enabled = false`), **prod 구역에만** 아래를 둔다.

```yaml
app:
  schedule:
    collection-player-sweep:
      enabled: true
      interval: 2s
      player-count: 5      # 파드당 초당 2.5회. 파드 수(2)와 곱한 값으로 한 바퀴의 길이를 먼저 낸다
      concurrency: 2       # DB 연결(파드당 5)을 갱신 · 전투 수집과 나눠 쓴다
      slice-count: 2400    # 나간 뒤 바꾸지 않는다
      summary-interval: 5m
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class CollectionPlayerSweepTallyTest {
    @Test fun `결과별로 센다`()
    @Test fun `넣은 것과 고쳐 쓴 것을 가른다`()
    @Test fun `앞선 받은 시각이 7일 안이면 따로 센다`()        // now-6일 → 1, now-8일 → 0, null → 0
    @Test fun `쓰기 실패는 실패와 따로 센다`()
    @Test fun `읽으면 0 으로 돌아간다`()
}
class CollectionPlayerSweepServiceTest {   // 스프링 없이 직접 만든다. claimer · refresher · maintenanceChecker 는 mockk
    @Test fun `틱은 일을 넘기고 바로 돌아온다`()               // refresher 가 CountDownLatch 로 막혀 있어도 sweep() 이 돌아온다
    @Test fun `앞 틱의 일이 돌고 있으면 커서를 가져가지 않는다`()  // 막힌 동안 sweep() 두 번 더 → claim 은 1번, skippedTicks == 2
    @Test fun `풀리면 이어서 가져간다`()                     // 래치를 푼 뒤 sweep() → claim 2번째
    @Test fun `점검 중이면 가져가지 않는다`()
    @Test fun `모두 실패하면 같은 대상을 다시 받는다`()         // 다음 틱에 claim 을 부르지 않고 같은 target 으로 refresh
    @Test fun `하나라도 받으면 실패한 것은 넘기고 이어 간다`()    // 다음 틱에 claim 을 부른다
    @Test fun `다시 받아 풀리면 커서로 돌아간다`()
    @Test fun `점검으로 받지 못한 대상은 들고 있다가 다시 받는다`() // 결과 [Fetched, UnderMaintenance, Failed] → 다음 틱은 뒤 둘만
    @Test fun `없는 태그는 실패로 치지 않는다`()               // 모두 NotFound → 들지 않는다
    @Test fun `한 대상이 계속 실패해도 순회가 이어진다`()        // 대상 하나가 holdProbeAfter 번 실패 → 다음 틱에 claim 을 부르고, 새 대상이 받아지면 든 것이 비어 있다
    @Test fun `떠본 새 대상도 모두 실패하면 그것을 든다`()
    @Test fun `함께 도는 새로 받기가 concurrency 를 넘지 않는다`() // refresher 안에서 동시에 든 수의 최댓값 <= 2 (대상 5개)
    @Test fun `요약도 스케줄 스레드에서 커서를 읽지 않는다`()     // claimer.position() 이 막혀 있어도 logSummary() 가 돌아온다
    @Test fun `요약 로그에 결과별 수와 자리가 든다`()           // ListAppender 로 한 줄을 잡아 key=value 를 본다
    @Test fun `셀 것이 없으면 요약을 남기지 않는다`()
}
class CollectionPlayerSweepSchedulerTest {
    @Test fun `틱마다 서비스의 sweep 을 부른다`()
    @Test fun `서비스가 던져도 스케줄 밖으로 새지 않는다`()      // try/catch 뒤 log.warn (CollectionEventModeReloadScheduler 와 같은 모양)
}
class CollectionPlayerSweepScheduleConfigTest {   // application.yml 을 YamlPropertySourceLoader 로 읽는다
    @Test fun `순회는 prod 구역에만 켜져 있다`()               // prod 문서: enabled=true, interval=2s, player-count=5, slice-count=2400. 그 밖의 문서에는 키가 없다
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSweep*'`. Expected: 새 테스트 FAIL

- [ ] **Step 3: 구현한다**

스케줄러는 `@ConditionalOnProperty(prefix = "app.schedule.collection-player-sweep", name = ["enabled"], havingValue = "true")` 이고 `@Scheduled(fixedRateString = "\${app.schedule.collection-player-sweep.interval}")` 의 `sweep()` 과 `@Scheduled(fixedRateString = "\${…summary-interval}")` 의 `logSummary()` 둘을 둔다. `collectionPlayerSweepExecutor` 빈은 `Executors.newVirtualThreadPerTaskExecutor()` 다(이름 머리 `collection-player-sweep-`).

- [ ] **Step 4: 통과를 확인한다**

Run: Step 2 의 명령. Expected: PASS
Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test`. Expected: PASS (전투 수집 · 갱신 · 새로고침의 테스트가 그대로 통과한다)
Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test`. Expected: PASS

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(core-worker): 수집 대상 플레이어 풀을 순회하며 스냅샷을 받는다"
```

---

### Task 7: 문서 · 버전 · 전체 검사

**Files:**
- Modify: `docs/superdomain/DOMAIN.md`
- Create: `docs/superdomain/adr/2026-12-10-player-snapshot-in-brawlstars-collection.md` (날짜는 쓰는 날로)
- Create: `imstargg-backend/docs/collection-player-snapshot.md`
- Modify: `imstargg-backend/gradle.properties`

- [ ] **Step 1: `DOMAIN.md` 를 고친다** — `superdomain` 의 `domain` 스킬로 한다. brawlstars 의 수집에 "플레이어 스냅샷(수집 대상 플레이어의 최신 프로필)"과 "순회"를 더하고, 규칙에 "스냅샷은 순회만 쓰고, 지우지 않고 덮어쓴다"를 더한다. 클래스 이름은 적지 않는다.

- [ ] **Step 2: 결정 기록을 남긴다** — `superdomain` 의 `adr` 스킬로 한다. 설계 문서의 결정 29~32(스냅샷과 순회를 brawlstars 의 수집에 둔다), 35(순회만 쓰고 갱신과 무관), 36(풀 테이블 옆의 테이블), 42(워커에서 돌린다)를 한 기록에 담는다. 결정마다 이유 · 버린 안 · 비용을 설계 문서 2.1~2.3 에서 옮긴다.

- [ ] **Step 3: 운영 문서를 쓴다** — `collection-player-snapshot.md` 에 넷을 적는다.
  1. 요약 로그의 키마다의 뜻과, 평소 값(`skippedTicks` · `heldBatches` · `rewrittenWithin7Days` 는 0 에 가깝다).
  2. 커서를 보는 SQL 과 한 바퀴의 길이를 내는 식(풀의 줄 수 ÷ (파드당 초당 수 × 파드 수)).
  3. 속도나 파드 수를 바꾸기 전에 볼 것: 한 바퀴가 7일보다 짧아지면 백분위의 뜻이 바뀐다(설계 7장). `slice-count` 는 바꾸지 않는다.
  4. 브롤러 코덱의 판을 올릴 때는 읽는 쪽(core-batch)을 워커보다 먼저 올린다.

- [ ] **Step 4: 버전을 올린다**

Run: `python3 .claude/skills/release-management/scripts/bump_version.py core-worker minor`
Expected: `coreWorkerVersion=1.4.0-SNAPSHOT`

- [ ] **Step 5: 전체 검사**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL. `ProductionPinnedViolations.kt` 가 바뀌지 않았다(`git diff --stat` 로 본다).

- [ ] **Step 6: 커밋한다**

```bash
git add docs imstargg-backend
git commit -m "docs: 플레이어 스냅샷 순회의 도메인 정의 · 결정 기록 · 운영 문서를 더한다"
```

---

## 사람 단계 (계획의 태스크가 하지 않는다)

1. 운영 DB 에 마이그레이션(`V…__create_collection_player_snapshot.sql`)을 적용한다. 옛 판의 워커는 새 테이블을 모른 채 그대로 돈다.
2. core-worker 를 배포한다. 순회가 시작되고, 스냅샷은 한 바퀴(약 25일)에 걸쳐 찬다.
3. 배포 뒤 요약 로그로 본다(설계 4장의 1·7·8): 시간당 약 1.8만 줄이 드는가, `skippedTicks` 가 0 에 가까운가, 수집 전투 저장 수가 전과 같은가, 429 가 없는가.
