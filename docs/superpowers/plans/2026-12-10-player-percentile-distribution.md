# 플레이어 백분위 분포 (백분위 1단계 · statistics 쪽) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 배치가 한 시간마다 새 스냅샷을 statistics 의 백분위 값 테이블로 옮기고, 창 안의 줄을 통째로 다시 세어 지표 · 브롤러마다의 분포 한 세대를 낸다. 화면과 API 는 바뀌지 않는다.

**Architecture:** core-batch 에 tasklet 잡 하나(`playerPercentileJob`)를 더한다. 옮기기는 스냅샷을 (받은 시각, ID) 키셋으로 읽어 JPA 저장소로 넣거나 고쳐 쓰고, 체크포인트 한 줄을 `@Version` 으로 올린다. 다시 세기는 값 테이블을 엔티티가 아닌 프로젝션으로 쪽마다 읽어 메모리에서 값마다 세고, 세대 한 줄과 분포 약 111줄을 한 트랜잭션으로 쓴다. 판정 규칙과 백분위 계산은 core-enum 에 둔다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Batch 6, Spring Data JPA(Hibernate 7.4) · QueryDSL, JUnit 5 · mockk · springmockk · AssertJ, Gradle 9.9.1, `architecture-test`

**Spec:** `docs/superpowers/specs/2026-12-03-player-percentile-design.md` (3.4~3.6, 3.9 의 "배치가 남기는 것", 3.10, 3.11, 4장, 6장, 8장)

**먼저 있어야 하는 것:** `docs/superpowers/plans/2026-12-10-player-snapshot-sweep.md` 의 Task 1·2(스냅샷 엔티티와 브롤러 코덱). 옮기기가 그것을 읽는다.

**실행할 브랜치:** 계획 A 의 브랜치(`feature/player-snapshot-sweep`)가 합쳐진 뒤의 끝에서 `feature/player-percentile-distribution` 을 딴다. 계획 A 의 Task 1·2 만 끝나 있어도 이 계획의 Task 1~5 는 시작할 수 있다.

## 관문: Task 5 뒤에 멈춘다

설계 4장의 "먼저 잴 것"이다. Task 1~5 는 비용이 달린 것만 만들고 잰다. **Task 5 의 결과를 사용자에게 보이고 답을 받기 전에는 Task 6 이후를 시작하지 않는다.**

- 한 세대를 내는 데 5분을 넘거나 힙(512MiB)이 모자라면, 사용자가 설계 4장의 물러서는 차례(① 트로피를 덜 자주 센다 ② 값 테이블에 창 안의 줄만 둔다 ③ 증분) 가운데 고른다.
- Task 6~10 은 **물러서지 않거나 ①일 때만 그대로 유효하다.** ② · ③이면 설계 문서를 고친 뒤 이 계획의 뒤쪽을 다시 쓴다.

## 설계 문서와 달라진 사실

기준 코드는 `develop` `c715eb10` 이다(설계 문서는 `a59df9e0`).

- 잡은 `--job.name=<이름>` 으로 띄우고, 잡 인자는 `--` 없이 `key=value` 로 준다. 잡 저장소는 메모리라 같은 잡의 겹침을 Spring Batch 가 막지 않는다. 막는 것은 CronJob 의 `concurrencyPolicy: Forbid` 와 체크포인트의 `@Version` 이다.
- 잡 실패 알림은 잡마다 등록하지 않는다. 전역 리스너 하나(`JobFailureAlertListener`)가 모든 잡을 본다.
- 운영 배치에는 `-Xmx` 가 없다. 최대 힙 512MiB 는 메모리 한도 2Gi 의 25% 에서 나온 기본값이고 GC 는 SerialGC 다. 측정은 `-Xmx512m -XX:+UseSerialGC` 로 한다.
- 스냅샷이 한 줄도 없으면(워커보다 배치가 먼저 나간 때) 잡은 세대 없이 끝난다. 설계 3.5 는 "셀 것이 없어도 세대를 낸다"인데, 이때는 기준 시각으로 삼을 옮긴 지점이 없다. 스냅샷이 한 줄이라도 있으면 분모 0 이어도 세대를 낸다.
- 통계 잡은 모두 tasklet 이고, 큰 테이블은 `forEachKeysetPage`(ID 키셋, 쪽마다 `em.clear()`)로 읽는다. JDBC 흘려 읽기와 문자열 SQL 은 구조 검사에 걸린다. 그 도구는 ID 로만 넘기므로 이 계획은 (받은 시각, ID) 키셋 조회를 저장소에 따로 둔다.

## 이름표 (이 계획이 정한 것. Task 1 에서 사전에 먼저 등록한다)

설계 문서의 "랭킹 테이블"은 코드에서 `ranking` 이라 부르지 않는다. 사전의 랭킹은 공식 국가별 순위표이고 `player_ranking` 테이블이 이미 있다.

| 설계 문서의 말 | 영문 | 쓰는 이름 |
|---|---|---|
| 백분위 | percentile | `PlayerPercentile…`, 패키지 하위 `percentile` |
| 랭킹 테이블 | (백분위) 값 | `PlayerPercentileValueEntity`, 테이블 `player_percentile_value` |
| 옮기기 | sync (동기화) | `PlayerPercentileValueSyncer` |
| 옮긴 지점 | checkpoint (체크포인트) | `PlayerPercentileCheckpointEntity`, 테이블 `player_percentile_checkpoint` |
| 다시 세기 | recount | `PlayerPercentileRecounter` |
| 분포 | distribution | `PlayerPercentileDistributionEntity`, 테이블 `player_percentile_distribution` |
| 세대 | generation | `PlayerPercentileGenerationEntity`, 테이블 `player_percentile_generation` |
| 기준 시각 | reference_at | `referenceAt` |
| 창 | window | `trophyWindowDays`, `rankedWindowHours` |
| 지표 | metric | `PlayerPercentileMetric { TROPHY, RANKED, BRAWLER_TROPHY }` |
| 빈 계정 | empty account | `PlayerEmptyAccountPolicy` |
| 경쟁전 참가 | ranked participation | `RankedParticipationPolicy` |
| 시즌 기록 · 처음 보인 때 | ranked season · first_seen_at | `PlayerPercentileRankedSeasonEntity`, 테이블 `player_percentile_ranked_season` |
| 트로피 묶음 | brawler trophies(코덱) | 열 `brawler_trophies`, `PlayerPercentileBrawlerTrophiesCodec` |

## Global Constraints

- statistics 의 코드는 brawlstars 의 테이블을 **읽기만** 한다. `infrastructure.db.core.brawlstars.*` 의 저장소에서 `find…` 가 아닌 메서드를, 엔티티에서 `void` 메서드를 부르지 않는다. 풀 테이블은 읽지도 않는다.
- 쓰기는 JPA 저장소로만 한다. `org.springframework.jdbc` import, `createNativeQuery(`, `nativeQuery = true`, QueryDSL update·delete·insert 를 쓰지 않는다. `ProductionPinnedViolations.kt` 에 줄을 더하지 않는다. 재서 모자라면 목록에 더할지를 사용자에게 묻는다(설계 3.11).
- DB 전용 문장(`on conflict`, `merge`)과 DB 전용 함수 · 타입(배열, JSON 함수)을 쓰지 않는다. 테스트 DB 는 H2 다.
- 패키지: core-batch 는 `com.imstargg.batch.statistics.{job|implement|domain}.percentile`, db-core 는 `com.imstargg.infrastructure.db.core.statistics.percentile`, core-enum 은 `com.imstargg.core.enums`(하위 패키지 없이). `domain` 은 Kotlin · JDK 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 만 import 한다.
- 새 테이블 · 열 · 인덱스 이름에 `stats_` 머리글을 쓰지 않는다. 날짜 파티션을 쓰지 않는다.
- 엔티티는 `BaseTimeEntity` 를 잇고 `@Table(name = …)` 을 둔다. `schema.sql` 의 기본 키 아닌 인덱스는 `@Table` 에도 적는다. DDL 은 `schema.sql` 과 `db/migration/V{yyMMdd}__….sql` 둘 다에 멱등하게 적고, 머리에 `적용 시점` · `영향` · `롤백` · `멱등` 주석을 둔다.
- 설계가 고정한 값: 분모 하한 **1,000**, 표기는 **반올림 · 소수 둘째 자리 · 최소 0.01 · 최대 100**, 트로피 창 **7일**, 경쟁전 창은 시즌 나이(시간) ÷ **4** 를 올림해 **1~24시간**, 현재 시즌은 기준 시각에서 거슬러 **24시간** 안의 줄에서 가장 큰 시즌 ID, 옮기기의 여유 **10분**, 구간 폭 **1**.
- 테스트: 한글 백틱 이름(마침표 `.` 를 넣지 않는다), `sut`, `// given / when / then`, AssertJ. 테스트 클래스에 `@Tag("context")` 를 달지 않는다. 시간은 `Clock.fixed` 또는 `@MockkBean Clock`.
- 인자 셋 이상인 호출은 이름 붙인 인자. 로거는 `private val log = KotlinLogging.logger {}`. 한 파일에 클래스 하나.
- Gradle 은 `imstargg-backend` 에서 한 번에 하나만 돌린다. 모든 명령 앞에 `env -u SPRING_PROFILES_ACTIVE`. 커밋 전 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`.
- 커밋: Conventional Commits, 한글 `…한다`. 메시지 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. amend · push 하지 않는다. 커밋 시각 규칙을 계속 쓰는지는 실행 전에 사용자에게 확인한다.
- 운영 DDL 적용, 배포, `values.yaml` 이 `main` 에 합쳐진 직후의 배치 배포는 **사람 단계**다.

## Review Focus

1. 같은 실행의 옮기기가 방금 쓴 줄을 다시 세기가 옛 값으로 읽을 때 — 다시 세기는 프로젝션으로 읽어 옮긴 값을 본다(Task 8 의 잡 테스트).
2. 순회가 멈춰 기준 시각이 머무는 동안 실행이 이어질 때 — 세대는 실행마다 새 번호로 나고, 기준 시각이 같아도 부딪히지 않는다(Task 6·8).
3. 수동 실행과 정기 실행이 겹칠 때 — 체크포인트를 늦게 올리려는 쪽이 실패하고 세대를 내지 않는다(Task 3·8).
4. 스냅샷이 404 로 바뀐 계정 — 값은 남아 있어도 어느 지표에도 세지 않는다(Task 3·4).
5. 창 안에 줄이 하나도 없거나 분모가 1,000 에 못 미칠 때 — 세대는 나고(분모 0), 백분위는 내지 않는다(Task 1·7).

---

## 1부 — 관문 앞: 비용이 달린 것을 만들고 잰다

### Task 1: core-enum — 판정 규칙과 백분위 계산

**Files:**
- Modify: `docs/superglossary/glossary.md`
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/PlayerPercentileMetric.kt`
- Create: `…/core/enums/PlayerEmptyAccountPolicy.kt`
- Create: `…/core/enums/RankedParticipationPolicy.kt`
- Create: `…/core/enums/PlayerPercentile.kt`
- Create: `…/core/enums/RankedPercentileWindow.kt`
- Test: `imstargg-backend/core/core-enum/src/test/kotlin/com/imstargg/core/enums/` 아래 `PlayerEmptyAccountPolicyTest.kt`, `RankedParticipationPolicyTest.kt`, `PlayerPercentileTest.kt`, `RankedPercentileWindowTest.kt`

**Interfaces:**
- Produces:
  ```kotlin
  enum class PlayerPercentileMetric { TROPHY, RANKED, BRAWLER_TROPHY }
  object PlayerEmptyAccountPolicy {
      fun isEmpty(trophies: Int, highestTrophies: Int, expLevel: Int, brawlerCount: Int,
                  victories3vs3: Int, victoriesSolo: Int, victoriesDuo: Int): Boolean
  }
  object RankedParticipationPolicy {
      val RANK_START_ELOS: Set<Int>   // 0, 250, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6750, 7500, 8250
      fun isParticipant(rankedSeasonId: Int, currentRankedSeasonId: Int, rankedElo: Int, highestSeasonRankedElo: Int): Boolean
  }
  object PlayerPercentile {
      const val MIN_DENOMINATOR: Long = 1_000
      fun of(atOrAboveCount: Long, denominator: Long): BigDecimal?      // 표기 값. 분모가 하한 미만이면 null
      fun rawOf(atOrAboveCount: Long, denominator: Long): BigDecimal?   // 반올림 전, 소수 넷째 자리(요약 로그용). 분모 0 이면 null
  }
  object RankedPercentileWindow {
      fun hours(seasonAgeHours: Long?, divisor: Int, capHours: Int): Int   // null(처음 보인 때를 모름)이면 capHours
  }
  ```

- [ ] **Step 1: 용어를 사전에 등록한다** — `/superglossary:glossary` 스킬로 한다.

| 한글 | 영문 | 설명 |
|---|---|---|
| 백분위 | percentile | 표본 안에서 값이 같거나 높은 계정의 몫(상위 N%) |
| 지표 | metric | 백분위를 내는 값의 종류(총 트로피, 경쟁전, 브롤러 트로피) |
| 세대 | generation | 한 번의 다시 세기가 낸 분포 한 벌 |
| 다시 세기 | recount | 창 안의 줄을 통째로 읽어 분포를 새로 냄. 패치 통계의 재집계(rebuild)와 구분한다 |
| 빈 계정 | empty account | 만들기만 하고 한 판도 하지 않은 계정. 문서 자리의 비움(empty)과 구분한다 |
| 참가 | participation | 이번 경쟁전 시즌에 한 판 이상 함 |
| 기준 시각 | reference | 분포가 세어진 기준 일시(reference_at). 기준값(baseline)과 구분한다 |
| 처음 봄 | first seen | 값을 처음 본 일시(first_seen_at) |

이미 있는 줄은 설명을 넓힌다: 창(window)에 "백분위의 표본을 가르는 받은 시각의 범위", 동기화(sync)에 "스냅샷을 백분위 값 테이블로 옮기는 일", 체크포인트에 "백분위의 옮기기가 스냅샷을 어디까지 옮겼는지".

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```kotlin
class PlayerEmptyAccountPolicyTest {
    @Test fun `트로피 0 최고 0 레벨 1 브롤러 1 승리 0 이면 빈 계정이다`()
    @ParameterizedTest fun `하나라도 다르면 빈 계정이 아니다`()   // 트로피 1 / 최고 1 / 레벨 2 / 브롤러 2 / 3대3 승리 1 / 솔로 1 / 듀오 1
}
class RankedParticipationPolicyTest {
    @Test fun `현재 시즌이고 점수가 시작 점수가 아니면 참가다`()                 // (51, 51, 4512, 4600) → true
    @Test fun `시작 점수여도 시즌 최고가 더 높으면 참가다`()                    // (51, 51, 4500, 4700) → true
    @Test fun `시작 점수이고 시즌 최고와 같으면 참가가 아니다`()                 // (51, 51, 4500, 4500) → false, (51, 51, 0, 0) → false
    @Test fun `지난 시즌의 계정은 참가가 아니다`()                            // (50, 51, 4512, 4600) → false
    @Test fun `시즌 ID 0 은 참가가 아니다`()                                // (0, 51, 0, 0) → false
    @Test fun `표에 없는 점수는 시작 점수로 보지 않는다`()                     // (51, 51, 9100, 9100) → true
}
class PlayerPercentileTest {
    @Test fun `반올림해 소수 둘째 자리까지 낸다`()     // (167_929, 200_000) → 83.96, (167_930, 200_000) → 83.97
    @Test fun `가장 작은 값은 0점01 이다`()          // (1, 3_000_000) → 0.01
    @Test fun `전부면 100 이다`()                  // (2_000, 2_000) → 100.00 과 compareTo 로 같다
    @Test fun `분모가 1000 미만이면 내지 않는다`()    // (10, 999) → null, (10, 1_000) → 1.00
    @Test fun `반올림 전 값은 소수 넷째 자리다`()      // rawOf(167_929, 200_000) → 83.9645
    @Test fun `분모가 0 이면 반올림 전 값도 없다`()
}
class RankedPercentileWindowTest {
    @ParameterizedTest fun `시즌 나이를 4 로 나눠 올림하고 1 에서 24 사이로 둔다`()
    // (나이 0 → 1), (4 → 1), (5 → 2), (12 → 3), (24 → 6), (48 → 12), (96 → 24), (1000 → 24)   divisor=4, capHours=24
    @Test fun `처음 보인 때를 모르면 상한이다`()      // (null, 4, 24) → 24
}
```

- [ ] **Step 3: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test --tests '*PlayerEmptyAccountPolicyTest*' --tests '*RankedParticipationPolicyTest*' --tests '*PlayerPercentileTest*' --tests '*RankedPercentileWindowTest*'`. Expected: FAIL (컴파일 오류)

- [ ] **Step 4: 구현한다** — 백분위는 `BigDecimal(atOrAboveCount) × 100 ÷ denominator` 를 `RoundingMode.HALF_UP` 으로 자른다. `Double` 로 셈하지 않는다(경계가 뒤집힌다). 0.01 에 못 미치면 0.01 이다.

- [ ] **Step 5: 통과를 확인한다** — 같은 명령. Expected: PASS

- [ ] **Step 6: 커밋한다**

```bash
git add docs/superglossary/glossary.md imstargg-backend/core/core-enum
git commit -m "feat(core-enum): 빈 계정 · 경쟁전 참가 판정과 백분위 계산을 더한다"
```

---

### Task 2: db-core — 백분위 값 테이블 · 체크포인트 · 트로피 코덱 · 키셋 조회

**Files:**
- Create: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/percentile/` 아래
  `PlayerPercentileValueEntity.kt`, `PlayerPercentileCheckpointEntity.kt`, `PlayerPercentileBrawlerTrophiesCodec.kt`, `PlayerPercentileCountsCodec.kt`, `UnsupportedPlayerPercentileVersionException.kt`, `PlayerPercentileValueRow.kt`
- Create: `…/statistics/percentile/repository/` 아래 `PlayerPercentileValueJpaRepository.kt`, `PlayerPercentileValueJpaRepositoryCustom.kt`, `PlayerPercentileValueJpaRepositoryCustomImpl.kt`, `PlayerPercentileCheckpointJpaRepository.kt`
- Modify: `…/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepository.kt` (Custom 을 잇게)
- Create: `…/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepositoryCustom.kt`, `CollectionPlayerSnapshotJpaRepositoryCustomImpl.kt`
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261212__create_player_percentile_value.sql` (날짜는 쓰는 날로)
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql`
- Create: `…/db-core/src/testFixtures/kotlin/com/imstargg/infrastructure/db/core/test/fixture/PlayerPercentileValueEntityFixture.kt`
- Test: `…/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/percentile/` 아래 `PlayerPercentileBrawlerTrophiesCodecTest.kt`, `PlayerPercentileCountsCodecTest.kt`, `repository/PlayerPercentileValueJpaRepositoryTest.kt`, `repository/PlayerPercentileCheckpointJpaRepositoryTest.kt`
- Test: `…/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepositoryCustomTest.kt`

**Interfaces:**
- Consumes: 계획 A 의 `CollectionPlayerSnapshotEntity`, `CollectionPlayerSnapshotResult`
- Produces:
  ```kotlin
  object PlayerPercentileBrawlerTrophiesCodec {
      const val VERSION: Int = 1
      fun encode(trophiesByBrawlerId: Map<Long, Int>): ByteArray     // 가진 브롤러만. 가진 채 0 은 0 으로 든다
      fun decode(bytes: ByteArray): Map<Long, Int>                   // 모르는 판이면 UnsupportedPlayerPercentileVersionException
  }
  object PlayerPercentileCountsCodec {            // 분포 한 줄의 "값 → 계정 수". 판 1: 판 바이트, LEB128 로 쌍의 수, 값이 작은 순으로 (앞 값과의 차이, 계정 수)
      fun encode(countsByValue: SortedMap<Int, Long>): ByteArray
      fun decode(bytes: ByteArray): SortedMap<Int, Long>
  }
  @Entity @Table(name = "player_percentile_value",
      indexes = [Index(name = "ix_player_percentile_value__received_at", columnList = "received_at, collection_player_id")])
  class PlayerPercentileValueEntity : BaseTimeEntity(), Persistable<Long> {
      val collectionPlayerId: Long                    // @Id, 직접 넣는다
      var receivedAt: Instant; var result: CollectionPlayerSnapshotResult      // protected set
      var trophies: Int?; var highestTrophies: Int?; var expLevel: Int?; var brawlerCount: Int?
      var victories3vs3: Int?; var victoriesSolo: Int?; var victoriesDuo: Int?
      var rankedSeasonId: Int?; var rankedRank: Int?; var rankedElo: Int?; var highestSeasonRankedElo: Int?
      var brawlerTrophies: ByteArray?                 // columnDefinition = "bytea", 압축하지 않는다
      fun update(values: PlayerPercentileValueRow)
      companion object { fun from(values: PlayerPercentileValueRow): PlayerPercentileValueEntity }
  }
  data class PlayerPercentileValueRow(/* 위 열 14개를 같은 이름으로. 엔티티가 아니다 */)
  interface PlayerPercentileValueJpaRepository : JpaRepository<PlayerPercentileValueEntity, Long>, PlayerPercentileValueJpaRepositoryCustom
  interface PlayerPercentileValueJpaRepositoryCustom {
      // received_at > receivedAt 이거나 (received_at = receivedAt 이고 id > collectionPlayerId) 인 줄을 (received_at, id) 순으로
      fun findAllRowsAfter(receivedAt: Instant, collectionPlayerId: Long, limit: Long): List<PlayerPercentileValueRow>
  }
  interface CollectionPlayerSnapshotJpaRepositoryCustom {
      fun findAllAfter(receivedAt: Instant, collectionPlayerId: Long, limit: Long): List<CollectionPlayerSnapshotEntity>   // 같은 조건과 순서
  }
  @Entity @Table(name = "player_percentile_checkpoint")
  class PlayerPercentileCheckpointEntity : BaseTimeEntity(), Persistable<Long> {
      val checkpointId: Long = SINGLETON_ID           // @Id, 늘 1
      var syncedReceivedAt: Instant?; var runCount: Long   // protected set
      @Version val version: Long = 0
      fun advance(syncedReceivedAt: Instant?)         // runCount 를 1 올린다. 지점이 그대로여도 줄이 바뀐다
      companion object { const val SINGLETON_ID: Long = 1L }
  }
  ```

트로피 코덱의 바이트 형식(판 1, 압축 없음): 첫 바이트는 판 번호, 이어 가변 길이 정수(LEB128)로 브롤러 수, 그리고 브롤러 ID 가 작은 순으로 (앞 브롤러 ID 와의 차이, 트로피) 쌍이다. 첫 브롤러의 차이는 ID 그 자체다.

`findAllRowsAfter` 는 QueryDSL `Projections.constructor(PlayerPercentileValueRow::class.java, …)` 로 낸다. 엔티티를 영속성 컨텍스트에 올리지 않는다.

DDL (마이그레이션과 `schema.sql` 에 같은 문장):

```sql
-- player_percentile_value table
-- 백분위에 쓰는 값. 수집 대상 플레이어마다 한 줄이고 키는 stats_player 의 ID 다. 지우지 않는다.
create table if not exists player_percentile_value
(
    collection_player_id      bigint primary key,
    received_at               timestamptz not null,
    result                    varchar(25) not null,
    trophies                  int, highest_trophies int, exp_level int, brawler_count int,
    victories_3vs3            int, victories_solo   int, victories_duo int,
    ranked_season_id          int, ranked_rank      int, ranked_elo    int, highest_season_ranked_elo int,
    brawler_trophies          bytea,
    created_at                timestamptz not null default now(),
    updated_at                timestamptz not null default now()
);
create index if not exists ix_player_percentile_value__received_at
    on player_percentile_value (received_at, collection_player_id);

-- player_percentile_checkpoint table
create table if not exists player_percentile_checkpoint
(
    player_percentile_checkpoint_id bigint primary key,
    synced_received_at timestamptz,
    run_count          bigint not null,
    version            bigint not null,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now()
);
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileBrawlerTrophiesCodecTest {
    @Test fun `묶었다 풀면 같은 값이다`()
    @Test fun `가진 채 0 인 브롤러와 갖지 않은 브롤러가 갈린다`()   // {16000000 to 0} 을 풀면 키가 있고 값이 0. 16000001 은 키가 없다
    @Test fun `브롤러 110개의 묶음은 700바이트를 넘지 않는다`()     // ID 16000000..16000109, 트로피 0..3300
    @Test fun `모르는 판 번호는 읽지 않고 알린다`()
    @Test fun `빈 묶음도 묶고 푼다`()
}
class PlayerPercentileCountsCodecTest {
    @Test fun `묶었다 풀면 같은 값이다`()
    @Test fun `빈 분포도 묶고 푼다`()
    @Test fun `계정 수가 21억을 넘어도 같은 값이다`()
    @Test fun `모르는 판 번호는 읽지 않고 알린다`()
}
class PlayerPercentileValueJpaRepositoryTest(private val sut: PlayerPercentileValueJpaRepository, …) : DbCoreContextTest() {
    @Test fun `키를 직접 넣은 줄을 저장하고 같은 값으로 읽는다`()
    @Test fun `받은 시각과 ID 순으로 다음 쪽을 준다`()              // 같은 받은 시각의 줄 셋 + 늦은 줄 둘, limit 2 로 끝까지 → 빠짐 · 겹침 없이 다섯
    @Test fun `시작 시각과 같은 줄도 든다`()                      // findAllRowsAfter(t, 0, …) 에 received_at == t 인 줄이 있다
    @Test fun `쪽으로 읽은 줄은 영속성 컨텍스트에 남지 않는다`()     // 읽은 뒤 entityManager.contains 가 아닌, 세션의 엔티티 수가 0
}
class PlayerPercentileCheckpointJpaRepositoryTest(…) : DbCoreContextTest() {
    @Test fun `지점이 그대로여도 올릴 때마다 줄이 바뀐다`()          // advance(같은 값) 두 번 → runCount 2, version 2
    @Test fun `같은 버전을 둘이 올리면 뒤의 것이 실패한다`()         // ObjectOptimisticLockingFailureException
}
class CollectionPlayerSnapshotJpaRepositoryCustomTest(…) : DbCoreContextTest() {
    @Test fun `받은 시각과 ID 순으로 다음 쪽을 준다`()
    @Test fun `없는 태그로 표시된 줄도 준다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*PlayerPercentile*' --tests '*CollectionPlayerSnapshotJpaRepositoryCustomTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다** — 키를 직접 넣는 엔티티는 계획 A 의 Task 2 와 같은 `Persistable` 모양이다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `:architecture-test:test` PASS. 로컬 PostgreSQL(`imstargg-postgresql`)에 마이그레이션을 두 번 이어 돌려 멱등을 본다.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 백분위 값 테이블과 체크포인트, 트로피 코덱을 더한다"
```

---

### Task 3: core-batch — 옮기기

**Files:**
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/statistics/implement/percentile/` 아래
  `PlayerPercentileProperties.kt`, `PlayerPercentileValueMapper.kt`, `PlayerPercentileValueSyncer.kt`, `PlayerPercentileSyncResult.kt`
- Modify: `imstargg-backend/core/core-batch/src/main/resources/application.yml`
- Test: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/implement/percentile/` 아래 `PlayerPercentileValueMapperTest.kt`, `PlayerPercentileValueSyncerTest.kt`

**Interfaces:**
- Consumes: Task 2 의 저장소 · 엔티티 · 코덱, 계획 A 의 `CollectionPlayerSnapshotBrawlersCodec`, 지금 있는 `JpaBatchTransactionRunner.run { em, qf -> }`
- Produces:
  ```kotlin
  @ConfigurationProperties(prefix = "app.statistics.player-percentile")
  data class PlayerPercentileProperties(
      val syncMargin: Duration = Duration.ofMinutes(10), val syncPageSize: Long = 1_000,
      val trophyWindowDays: Int = 7, val rankedWindowDivisor: Int = 4, val rankedWindowCapHours: Int = 24,   // trophyWindowDays 는 1..7
      val recountPageSize: Long = 5_000, val keepGenerations: Int = 48,
  )
  object PlayerPercentileValueMapper {
      fun toRow(snapshot: CollectionPlayerSnapshotEntity): PlayerPercentileValueRow   // 브롤러 바이트를 풀어 트로피만 다시 묶는다. brawlerCount 는 푼 브롤러 수
  }
  @Component class PlayerPercentileValueSyncer(…) {
      fun sync(syncFrom: Instant?, overwrite: Boolean): PlayerPercentileSyncResult
  }
  data class PlayerPercentileSyncResult(
      val readCount: Long, val insertedCount: Long, val updatedCount: Long, val skippedCount: Long,
      val foundCount: Long, val notFoundCount: Long, val emptyAccountCount: Long,
      val brawlersByteSum: Long, val brawlerCountSum: Long,
      val previousSyncedReceivedAt: Instant?, val syncedReceivedAt: Instant?, val elapsedMillis: Long,
  )
  ```

`sync` 의 차례(설계 3.5 의 옮기기):
1. 체크포인트를 읽는다. 없으면 `syncedReceivedAt = null` 인 줄을 넣는다. 읽은 인스턴스를 끝까지 들고 있는다.
2. 시작 시각은 `syncFrom` 이 있으면 그것, 없으면 `syncedReceivedAt - syncMargin`, 지점이 없으면 `Instant.EPOCH` 다.
3. `findAllAfter(시작 시각, 0, syncPageSize)` 부터 쪽마다, `JpaBatchTransactionRunner` 의 트랜잭션 하나에서:
   - 쪽의 ID 로 `findAllById` 를 한 번 불러 있는 줄을 얻는다.
   - 줄이 없으면 `from(row)` 를 모아 `saveAll` 한다.
   - 줄이 있으면: 값 테이블의 받은 시각이 스냅샷보다 **늦으면** 쓰지 않는다. **같으면** `overwrite` 일 때만 `update(row)` 한다. **이르면** `update(row)` 한다.
   - 쪽이 끝나면 `flush` 뒤 `clear` 한다.
4. 끝까지 읽은 뒤 체크포인트를 `advance(max(앞 지점, 읽은 줄의 가장 늦은 받은 시각))` 하고 `saveAndFlush` 한다. 읽은 줄이 없어도 한다(겹친 실행을 가르기 위해서다). `syncFrom` 으로 되돌린 실행도 지점을 앞 지점보다 이르게 내리지 않는다.
5. 버전 충돌(`ObjectOptimisticLockingFailureException`)은 잡지 않고 던진다. 모르는 판(`Unsupported…VersionException`)도 던진다. 둘 다 지점이 나아가지 않는다.

스냅샷이 `NOT_FOUND` 여도 옮긴다. 프로필이 없으면 값 열은 null 이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileValueMapperTest {
    @Test fun `스냅샷의 값을 같은 이름의 열로 옮긴다`()
    @Test fun `브롤러 묶음에서 트로피만 다시 묶는다`()              // 풀면 {브롤러 ID → 트로피}, brawlerCount == 브롤러 수
    @Test fun `가진 채 0 인 브롤러가 0 으로 남는다`()
    @Test fun `값이 없는 스냅샷은 값 없이 결과만 옮긴다`()
}
class PlayerPercentileValueSyncerTest(private val sut: PlayerPercentileValueSyncer, …) : CoreBatchContextTest() {
    @Test fun `지점이 없으면 처음부터 모두 옮긴다`()
    @Test fun `지점 뒤에 받은 줄만 넣거나 고친다`()                 // 한 ID 에 줄이 하나다
    @Test fun `여유 안의 줄을 다시 읽어도 결과가 같다`()             // 두 번 돌려 값 · count 가 같고 두 번째는 skippedCount 만 는다
    @Test fun `받은 시각이 같거나 늦은 줄은 덮지 않는다`()
    @Test fun `덮어쓰기로 되돌려 옮기면 받은 시각이 같은 줄을 고친다`()  // 값 테이블의 값을 테스트에서 틀어 둔 뒤 sync(EPOCH, overwrite=true) → 스냅샷 값으로
    @Test fun `덮어쓰기여도 받은 시각이 더 늦은 줄은 덮지 않는다`()
    @Test fun `여러 번 건너뛴 뒤에도 그 사이의 줄을 모두 옮긴다`()
    @Test fun `경계 앞뒤에 두 번 받아진 태그는 마지막 것이 남는다`()
    @Test fun `없는 태그로 바뀐 스냅샷을 옮기면 결과가 바뀐다`()
    @Test fun `모르는 판의 묶음을 만나면 던지고 지점이 나아가지 않는다`()
    @Test fun `옮긴 줄이 없어도 체크포인트의 줄은 바뀐다`()          // runCount 가 1 는다
    @Test fun `그 사이 다른 실행이 체크포인트를 올렸으면 실패한다`()   // 스냅샷 저장소를 @SpykBean 으로 두고 첫 findAllAfter 가 불릴 때 새 트랜잭션으로 체크포인트를 advance → ObjectOptimisticLockingFailureException
    @Test fun `되돌려 옮겨도 지점은 뒤로 가지 않는다`()
    @Test fun `스냅샷 테이블과 풀 테이블은 바뀌지 않는다`()
    @Test fun `결과에 넣은 수 고친 수 건너뛴 수와 구성이 든다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileValueMapperTest*' --tests '*PlayerPercentileValueSyncerTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다** — `application.yml` 의 기본 구역에 `app.statistics.player-percentile` 의 키를 기본값 그대로 적는다(운영에서 바꿀 자리를 보이려는 것이다). 배치의 설정 클래스가 지금 등록되는 방식(`@ConfigurationPropertiesScan` 인지 `@EnableConfigurationProperties` 인지)을 보고 같은 방식으로 등록한다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `:architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 플레이어 스냅샷을 백분위 값 테이블로 옮긴다"
```

---

### Task 4: core-batch — 다시 세기의 읽기와 세기

**Files:**
- Create: `…/batch/statistics/domain/percentile/` 아래 `PlayerPercentileAccount.kt`, `PlayerPercentileCounter.kt`, `PlayerPercentileCounts.kt`, `PlayerPercentileDistribution.kt`
- Create: `…/batch/statistics/implement/percentile/PlayerPercentileValueReader.kt`
- Test: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/domain/percentile/` 아래 `PlayerPercentileCounterTest.kt`, `PlayerPercentileDistributionTest.kt`
- Test: `…/batch/statistics/implement/percentile/PlayerPercentileValueReaderTest.kt`

**Interfaces:**
- Consumes: Task 1 의 판정 규칙, Task 2 의 `findAllRowsAfter` · 트로피 코덱
- Produces:
  ```kotlin
  class PlayerPercentileAccount(
      val receivedAt: Instant, val found: Boolean,
      val trophies: Int, val highestTrophies: Int, val expLevel: Int, val brawlerCount: Int,
      val victories3vs3: Int, val victoriesSolo: Int, val victoriesDuo: Int,
      val rankedSeasonId: Int, val rankedElo: Int, val highestSeasonRankedElo: Int,
      val trophiesByBrawlerId: Map<Long, Int>,
  )
  class PlayerPercentileCounter(private val referenceAt: Instant) {
      fun add(account: PlayerPercentileAccount)
      fun counts(): PlayerPercentileCounts
      companion object { const val MAX_TROPHY_WINDOW_DAYS = 7; const val MAX_RANKED_WINDOW_HOURS = 168 }
  }
  class PlayerPercentileCounts {
      val readCount: Long; val notFoundCount: Long; val emptyAccountCount: Long
      fun trophyDistribution(windowDays: Int): PlayerPercentileDistribution
      fun brawlerTrophyDistributions(windowDays: Int): Map<Long, PlayerPercentileDistribution>
      fun brawlerDenominators(windowDays: Int): Map<Long, Long>
      fun rankedSeasonCounts(withinHours: Int): Map<Int, Long>                                   // 시즌 ID 별 줄 수(빈 계정 제외)
      fun rankedDistribution(rankedSeasonId: Int, windowHours: Int): PlayerPercentileDistribution
      fun rankedNonParticipantCount(rankedSeasonId: Int, windowHours: Int): Long
  }
  class PlayerPercentileDistribution(val countsByValue: SortedMap<Int, Long>) {
      val denominator: Long
      fun atOrAboveCount(value: Int): Long
      fun valueAtTopPercent(percent: Double): Int?    // 분위수(요약 로그용). 분모 0 이면 null
  }
  @Component class PlayerPercentileValueReader(…) {
      fun read(from: Instant, consume: (PlayerPercentileAccount) -> Unit): Long   // 읽은 줄 수
  }
  ```

세는 규칙(설계 3.5 의 다시 세기):
- 줄의 나이는 `referenceAt - receivedAt` 이다. 나이가 음수면 0 으로 본다. 날 칸은 `나이 ÷ 24시간`, 시간 칸은 `나이 ÷ 1시간` 의 내림이다. 창 `N일`은 날 칸 `0..N-1`, 창 `N시간`은 시간 칸 `0..N-1` 이다.
- `found` 가 아닌 줄은 `notFoundCount` 에만 들고 어느 지표에도 세지 않는다. 빈 계정(`PlayerEmptyAccountPolicy`)은 `emptyAccountCount` 에만 든다.
- 총 트로피는 날 칸마다 값별로 센다. 브롤러 트로피도 가진 브롤러 · 날 칸마다 값별로 센다(트로피 창이 설정값이라 1~7일 어느 창으로도 낼 수 있어야 한다).
- 경쟁전은 **현재 시즌이 정해지기 전에** 센다. (시즌 ID, 시간 칸)마다 "점수가 시작 점수이면서 시즌 최고와 같다"가 아닌 줄을 점수별로, 그런 줄은 미참가 수로 센다. 시즌 ID 0 은 미참가다. `rankedDistribution(seasonId, hours)` 가 그 시즌의 칸을 합친다.
- 값을 인덱스로 하는 늘어나는 `IntArray` 로 센다. `HashMap<Int, Int>` 에 칸마다 담으면 힙이 모자란다(경쟁전은 168칸 × 시즌 수다).

`PlayerPercentileValueReader.read` 는 `findAllRowsAfter(from, 0, recountPageSize)` 부터 마지막 줄의 (받은 시각, ID)로 넘기며 빈 쪽이 올 때까지 읽는다. 쪽마다 트로피 묶음을 풀어 `PlayerPercentileAccount` 로 넘긴다. null 인 정수 열은 0 으로 넘긴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileCounterTest {
    @Test fun `받은 시각이 창 안인 줄만 센다`()                     // 6일 23시간 전은 7일 창에 들고 7일 1시간 전은 들지 않는다
    @Test fun `없는 태그와 빈 계정은 어느 지표에도 들지 않는다`()
    @Test fun `브롤러를 갖지 않은 계정은 그 브롤러의 분모에 들지 않는다`()
    @Test fun `가진 채 0 인 계정은 그 브롤러의 분모에 든다`()
    @Test fun `분포로 낸 같거나 높은 계정 수가 값 그대로 센 수와 같다`()   // 계정 200개를 난수(고정 시드)로 만들어 세 지표 모두 값마다 견준다
    @Test fun `창을 줄이면 그 안의 줄만 든다`()                     // trophyDistribution(1) · (3) · (7) 의 분모
    @Test fun `지난 시즌의 계정은 현재 시즌의 분포에 들지 않는다`()
    @Test fun `시작 점수에 머문 계정은 미참가로 센다`()
    @Test fun `시즌 ID 0 은 미참가다`()
    @Test fun `경쟁전의 창은 시간 칸으로 가른다`()                   // rankedDistribution(51, 1) · (6) · (24)
    @Test fun `셀 것이 없어도 분모 0 의 분포를 준다`()
}
class PlayerPercentileDistributionTest {
    @Test fun `이웃한 값은 세지 않고 같은 값은 센다`()                // {10→2, 11→3}: atOrAbove(11)=3, (10)=5, (12)=0
    @Test fun `분위수는 위에서부터 그 몫에 처음 닿는 값이다`()
}
class PlayerPercentileValueReaderTest(…) : CoreBatchContextTest() {
    @Test fun `시작 시각부터 받은 줄을 모두 한 번씩 준다`()           // 12줄, recountPageSize 를 5 로 둔 sut
    @Test fun `시작 시각보다 이른 줄은 주지 않는다`()
    @Test fun `값이 없는 줄은 0 과 빈 묶음으로 준다`()
    @Test fun `읽은 줄이 영속성 컨텍스트에 쌓이지 않는다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileCounterTest*' --tests '*PlayerPercentileDistributionTest*' --tests '*PlayerPercentileValueReaderTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `:architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 백분위 값 테이블을 창으로 읽어 값마다 센다"
```

---

### Task 5: 측정 — 옮기기와 한 세대의 비용 (관문)

**Files:**
- Modify: `imstargg-backend/core/core-batch/build.gradle.kts`
- Create: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/batch/statistics/measure/PlayerPercentileMeasureSeedDevelopTest.kt`
- Create: `…/batch/statistics/measure/PlayerPercentileMeasureDevelopTest.kt`
- Create: `imstargg-backend/core/core-batch/src/test/resources/measure/player-percentile-churn.sql`
- Create: `imstargg-backend/docs/player-percentile-measure.md`

**Interfaces:**
- Consumes: Task 2~4 의 실제 코드(코덱, 엔티티, `PlayerPercentileValueSyncer`, `PlayerPercentileValueReader`, `PlayerPercentileCounter`), 계획 A 의 스냅샷 엔티티와 브롤러 코덱
- Produces: 잰 값의 표(`player-percentile-measure.md`). 뒤 태스크가 쓰는 코드는 없다.

두 테스트는 `@Tag("develop")` 이라 CI 에서 돌지 않는다. `@SpringBootTest(properties = […])` 로 측정용 PostgreSQL 을 가리킨다: `storage.datasource.core.driver-class-name=org.postgresql.Driver`, `storage.datasource.core.jdbc-url=jdbc:postgresql://localhost:15432/measure`, 사용자 · 비밀번호, `storage.datasource.core.data-source-properties.socketTimeout=600`, `spring.jpa.hibernate.ddl-auto=none`.

- [ ] **Step 1: 측정용 JVM 을 운영과 같게 둔다**

`core-batch/build.gradle.kts` 에 더한다. 운영 배치의 최대 힙은 2Gi 의 25% 인 512MiB 이고 SerialGC 다.

```kotlin
tasks.named<Test>("developTest") {
    maxHeapSize = "512m"
    jvmArgs("-XX:+UseSerialGC")
}
```

- [ ] **Step 2: 측정용 PostgreSQL 을 따로 띄운다**

다른 세션과 `imstargg-postgresql` 을 건드리지 않게 이름과 포트를 따로 둔다. 자동 정리는 켠 채로 둔다(기본값).

```bash
docker run -d --name percentile-measure-pg -e POSTGRES_PASSWORD=measure -e POSTGRES_DB=measure -p 15432:5432 postgres:18.3
```

이어 계획 A 와 이 계획의 마이그레이션 두 파일을 적용한다.

- [ ] **Step 3: 시드 테스트를 쓴다** (`PlayerPercentileMeasureSeedDevelopTest`)

- 값 테이블에 **1,099만 줄**을 넣는다. 묶음은 실제 코덱이 낸 바이트다. 계정마다 브롤러 60~110개, 트로피는 `(난수² × 3300)` 이고 9% 는 0, 총 트로피 0~150,000, 경쟁전은 30% 가 시즌 51 · 점수 0~12,000, 나머지는 시즌 0. 3% 는 빈 계정, 2% 는 `NOT_FOUND`. 받은 시각은 Step 4 가 다시 적으므로 아무 값이나 둔다.
- 스냅샷 테이블에는 가장 늦은 **1.8만 줄**(한 시간치)과 그 앞 한 시간치 1.8만 줄을 넣는다. 브롤러 묶음은 실제 브롤러 코덱이 낸 바이트다(아이템을 채운다).
- 1만 줄씩 `saveAll` · `flush` · `clear` 한다.

- [ ] **Step 4: 고쳐 쓰기 SQL 을 쓴다** (`player-percentile-churn.sql`)

순회가 한 바퀴 넘게 돈 것처럼 값 테이블을 4% 씩 32번 고쳐 쓴다. r번째(0~31)는 `collection_player_id % 25 = r % 25` 인 줄의 `trophies` 를 고치고 `received_at` 을 `기준 시각 - (31 - r)일` 안의 고른 시각으로 적는다. 끝나면 7일 창에 마지막 일곱 번의 줄(28%, 약 300만)이 들고, 그 줄이 본체 전체에 흩어져 있다. 스냅샷에 넣은 두 시간치는 그보다 늦은 시각으로 둔다. 문장 사이에 정리 명령을 넣지 않는다. 끝난 뒤 `pg_stat_user_tables` 의 `n_dead_tup`, `last_autovacuum`, `autovacuum_count` 와 `pg_relation_size` · `pg_indexes_size` 를 읽는 문장을 둔다.

**자동 정리가 실제로 돈 뒤에 잰다.** 설계 부록 A.10 의 앞선 측정은 자동 정리가 한 번도 돌지 않은 채였다. 고쳐 쓰기가 끝난 뒤 `autovacuum_count` 가 1 이상이 될 때까지 기다린다(1분마다 읽어 30분까지). 돌았으면 그때의 크기 · 죽은 줄과 함께 Step 5 를 잰다. 30분 안에 돌지 않으면 죽은 줄의 몫과 문턱(`autovacuum_vacuum_scale_factor`)을 적고 "돌지 않은 채 쟀다"고 밝힌 뒤 잰다.

- [ ] **Step 5: 측정 테스트를 쓴다** (`PlayerPercentileMeasureDevelopTest`)

재는 것마다 걸린 시간, 실행 앞뒤의 `pg_stat_database.blks_read` · `blks_hit` 차이, `Runtime` 의 최대 사용 힙(쪽마다 읽어 가장 큰 값)을 `log.info` 로 남긴다. Hibernate 의 `Statistics.prepareStatementCount` 로 SQL 수를 센다.

```kotlin
@Tag("develop") @SpringBootTest(properties = […])
class PlayerPercentileMeasureDevelopTest(…) {
    @Test fun `옮기기 1만8천 줄 - 모두 고쳐 쓰기`()        // 값 테이블에 이미 있는 ID. sync(syncFrom = 한 시간 전, overwrite = false)
    @Test fun `옮기기 1만8천 줄 - 모두 넣기`()            // 그 ID 의 값 줄을 지운 뒤(테스트에서만)
    @Test fun `한 세대 - 7일 창 약 300만 줄`()           // reader.read(지금 - 7일) + counter.add + counts() + 세 지표의 분포를 꺼내 PlayerPercentileCountsCodec 으로 묶기(줄 수와 바이트 합도 남긴다)
    @Test fun `한 세대 - 창에 풀 전체`()                 // reader.read(EPOCH) (세는 쪽은 7일 창 그대로, 읽는 양만 전체)
    @Test fun `읽는 차례 견줌 - ID 키셋에 받은 시각 조건`()  // 테스트 안의 QueryDSL 조회로 같은 300만 줄을 ID 순으로 읽어 시간과 읽은 쪽 수를 견준다
}
```

- [ ] **Step 6: 돌린다**

```bash
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureSeedDevelopTest*'
docker exec -i percentile-measure-pg psql -U postgres -d measure < core/core-batch/src/test/resources/measure/player-percentile-churn.sql
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureDevelopTest*'
```

`OutOfMemoryError` 가 나면 그것이 결과다. 힙을 올려 다시 돌리지 않고 적는다.

- [ ] **Step 7: 잰 값을 문서에 적는다** (`player-percentile-measure.md`)

잰 날, 기계, PostgreSQL 판, 줄 수, 테이블 · 인덱스 크기, 죽은 줄과 자동 정리가 돌았는지, 그리고 Step 5 의 다섯 줄마다 시간 · SQL 수 · 읽은 쪽 수 · 최대 힙을 표로 적는다. 재지 못한 것(운영의 디스크 속도, 전투 수집이 함께 도는 조건, 세대 줄 약 111개를 DB 에 쓰는 시간 — 묶는 시간과 바이트까지만 쟀다)도 적는다.

- [ ] **Step 8: 커밋한다**

```bash
git add imstargg-backend/core/core-batch imstargg-backend/docs/player-percentile-measure.md
git commit -m "test(core-batch): 백분위의 옮기기와 다시 세기 비용을 풀 크기로 잰다"
```

- [ ] **Step 9: 멈추고 사용자에게 보인다**

표를 그대로 보이고, 한 세대가 5분을 넘는지와 힙이 모자랐는지를 한 줄로 말한다. 넘거나 모자라면 물러서는 차례 셋을 보이고 사용자가 고르게 한다. **답을 받기 전에는 Task 6 을 시작하지 않는다.** 측정용 컨테이너는 사용자가 지우라고 할 때까지 둔다.

---

## 2부 — 관문 뒤 (물러서지 않거나 ①일 때만 그대로 유효)

### Task 6: db-core — 세대 · 분포 · 시즌 기록

**Files:**
- Create: `…/db/core/statistics/percentile/` 아래 `PlayerPercentileGenerationEntity.kt`, `PlayerPercentileDistributionEntity.kt`, `PlayerPercentileRankedSeasonEntity.kt`
- Create: `…/statistics/percentile/repository/` 아래 `PlayerPercentileGenerationJpaRepository.kt`, `PlayerPercentileDistributionJpaRepository.kt`, `PlayerPercentileRankedSeasonJpaRepository.kt`
- Create: `…/db/migration/V261213__create_player_percentile_distribution.sql` (날짜는 쓰는 날로)
- Modify: `…/resources/schema.sql`
- Test: `…/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/percentile/` 아래 `repository/PlayerPercentileGenerationJpaRepositoryTest.kt`, `repository/PlayerPercentileRankedSeasonJpaRepositoryTest.kt`

**Interfaces:**
- Consumes: Task 2 의 `PlayerPercentileCountsCodec`(분포 줄의 `counts` 는 그 코덱이 낸 바이트다)
- Produces:
  ```kotlin
  @Entity @Table(name = "player_percentile_generation")
  class PlayerPercentileGenerationEntity(
      val referenceAt: Instant, val trophyWindowHours: Int,
      val rankedSeasonId: Int?, val rankedWindowHours: Int?,      // 현재 시즌이 없으면 둘 다 null
  ) : BaseTimeEntity() { val id: Long? }          // IDENTITY. 세대의 번호이고 기준 시각과 따로다
  @Entity @Table(name = "player_percentile_distribution", uniqueConstraints = [UniqueConstraint(
      name = "uk_player_percentile_distribution__1", columnNames = ["player_percentile_generation_id", "metric", "brawler_brawlstars_id"])])
  class PlayerPercentileDistributionEntity(
      val generationId: Long, val metric: PlayerPercentileMetric,
      val brawlerBrawlStarsId: Long,              // 브롤러 지표가 아니면 0
      val denominator: Long, val counts: ByteArray,               // columnDefinition = "bytea"
  ) : BaseTimeEntity() { val id: Long? }          // SEQUENCE player_percentile_distribution_seq, allocationSize 100
  @Entity @Table(name = "player_percentile_ranked_season")
  class PlayerPercentileRankedSeasonEntity(
      val rankedSeasonId: Int,                    // @Id, 직접 넣는다(Persistable)
      val firstSeenAt: Instant?,                  // 기록이 하나도 없던 첫 실행에서 본 시즌은 null
  ) : BaseTimeEntity(), Persistable<Int>
  interface PlayerPercentileGenerationJpaRepository : JpaRepository<…, Long> {
      fun findTopByOrderByIdDesc(): PlayerPercentileGenerationEntity?
      fun findAllByOrderByIdDesc(): List<PlayerPercentileGenerationEntity>   // 남길 수가 작아(48) 통째로 읽는다
  }
  interface PlayerPercentileDistributionJpaRepository : JpaRepository<…, Long> {
      fun findAllByGenerationId(generationId: Long): List<PlayerPercentileDistributionEntity>
      fun deleteAllByGenerationIdIn(generationIds: Collection<Long>)
  }
  interface PlayerPercentileRankedSeasonJpaRepository : JpaRepository<PlayerPercentileRankedSeasonEntity, Int>
  ```

"다 쓰인 가장 새 세대"는 `findTopByOrderByIdDesc()` 다. 세대 줄과 그 분포 줄을 **한 트랜잭션**으로 쓰므로 반쯤 쓰인 세대는 보이지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileGenerationJpaRepositoryTest(…) : DbCoreContextTest() {
    @Test fun `기준 시각이 같은 세대를 둘 넣을 수 있다`()
    @Test fun `가장 새 세대는 번호가 가장 큰 것이다`()
    @Test fun `한 세대의 분포 줄을 모두 읽는다`()
    @Test fun `한 세대에 같은 지표와 브롤러를 두 번 넣지 못한다`()      // DataIntegrityViolationException
    @Test fun `분포의 묶음 1MB 를 넣고 읽는다`()
}
class PlayerPercentileRankedSeasonJpaRepositoryTest(…) : DbCoreContextTest() {
    @Test fun `처음 보인 때가 없는 시즌을 저장하고 읽는다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*PlayerPercentileGenerationJpaRepositoryTest*' --tests '*PlayerPercentileRankedSeasonJpaRepositoryTest*'`. Expected: FAIL

- [ ] **Step 3: 엔티티 · 저장소 · DDL 을 구현한다** — 테이블 셋과 시퀀스 하나(`create sequence if not exists player_percentile_distribution_seq increment by 100`)를 마이그레이션과 `schema.sql` 에 같은 문장으로 적는다. 분포의 유일 인덱스 이름은 `uk_player_percentile_distribution__1` 이다. 외래 키를 걸지 않는다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS, `:architecture-test:test` PASS, 로컬 PostgreSQL 에서 마이그레이션 두 번.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 백분위 분포의 세대와 경쟁전 시즌 기록을 더한다"
```

---

### Task 7: core-batch — 현재 시즌과 창, 세대의 초안 (순수 도메인)

**Files:**
- Create: `…/batch/statistics/domain/percentile/` 아래 `PlayerPercentileRankedWindow.kt`, `PlayerPercentileGenerationDraft.kt`, `PlayerPercentileGenerationPlanner.kt`
- Test: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/domain/percentile/PlayerPercentileGenerationPlannerTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `RankedPercentileWindow` · `PlayerPercentile.MIN_DENOMINATOR`, Task 4 의 `PlayerPercentileCounts` · `PlayerPercentileDistribution`
- Produces:
  ```kotlin
  data class PlayerPercentileRankedWindow(val rankedSeasonId: Int, val seasonAgeHours: Long?, val windowHours: Int, val firstSeen: Boolean)
  //   firstSeen: 이 실행이 그 시즌을 처음 봤다(시즌 기록에 줄을 넣어야 한다)
  data class PlayerPercentileGenerationDraft(
      val referenceAt: Instant, val trophyWindowHours: Int, val rankedWindow: PlayerPercentileRankedWindow?,
      val trophy: PlayerPercentileDistribution, val ranked: PlayerPercentileDistribution?,
      val brawlerTrophies: Map<Long, PlayerPercentileDistribution>,
  )
  object PlayerPercentileGenerationPlanner {
      fun plan(
          referenceAt: Instant, counts: PlayerPercentileCounts,
          firstSeenAtBySeasonId: Map<Int, Instant?>,      // 시즌 기록. 값이 null 이면 처음 보인 때를 모르는 시즌
          trophyWindowDays: Int, rankedWindowDivisor: Int, rankedWindowCapHours: Int,
      ): PlayerPercentileGenerationDraft
  }
  ```

규칙(설계 3.4 · 3.6):
- 현재 시즌은 `counts.rankedSeasonCounts(withinHours = 24)` 의 시즌 ID 가운데 0 을 뺀 가장 큰 값이다. 없으면 경쟁전을 내지 않는다(`rankedWindow = null`, `ranked = null`).
- 시즌이 처음 보인 때: 기록에 있으면 그 값(null 이면 모름), 기록에 그 시즌이 없으면 `firstSeen = true` 이고 — 기록이 **하나도 없었으면** 모름(null), 그 밖에는 `referenceAt`(나이 0).
- 창은 `RankedPercentileWindow.hours(나이, divisor, capHours)` 에서 시작해, 그 창의 분모가 1,000 에 못 미치면 한 시간씩 넓힌다. 시즌 나이(올림)와 상한 가운데 작은 쪽에서 멈춘다. 나이를 모르면 상한까지다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileGenerationPlannerTest {
    @Test fun `현재 시즌은 24시간 안의 줄에서 가장 큰 시즌 ID 다`()        // 30시간 전에만 있는 52 는 고르지 않는다
    @Test fun `시즌 ID 0 뿐이면 경쟁전을 내지 않는다`()
    @Test fun `처음 본 시즌은 나이 0 으로 시작한다`()                    // 기록에 50 만 있고 51 이 보임 → firstSeen, 창 1시간
    @Test fun `기록이 하나도 없던 첫 실행의 시즌은 창이 상한이다`()         // 빈 기록 → seasonAgeHours == null, windowHours == 24
    @ParameterizedTest fun `시즌 나이에 따라 창이 넓어진다`()             // 4시간 → 1, 5시간 → 2, 하루 → 6, 나흘 → 24, 열흘 → 24
    @Test fun `분모가 하한에 못 미치면 한 시간씩 넓힌다`()                // 1시간 창 400, 2시간 800, 3시간 1,200 → windowHours == 3
    @Test fun `넓혀도 시즌이 처음 보인 때를 넘지 않는다`()                // 나이 2시간, 분모 부족 → windowHours == 2
    @Test fun `넓혀도 상한을 넘지 않는다`()
    @Test fun `지난 시즌의 계정은 분포에 없다`()
    @Test fun `트로피와 브롤러의 분포는 트로피 창의 것이다`()
    @Test fun `셀 것이 없어도 초안이 나온다`()                          // 분모 0 의 총 트로피, 브롤러 줄 없음, 경쟁전 없음
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileGenerationPlannerTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 백분위의 현재 시즌과 경쟁전 창을 정한다"
```

---

### Task 8: core-batch — 세대 쓰기와 잡

**Files:**
- Create: `…/batch/statistics/implement/percentile/` 아래 `PlayerPercentileGenerationWriter.kt`, `PlayerPercentileRecounter.kt`, `PlayerPercentileRecountResult.kt`, `PlayerPercentileTask.kt`, `PlayerPercentileJobParameter.kt`
- Create: `…/batch/statistics/job/percentile/PlayerPercentileJobConfig.kt`
- Modify: `…/batch/statistics/implement/StatsJobNames.kt` (`const val PLAYER_PERCENTILE_JOB = "playerPercentileJob"`)
- Modify: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/job/ownership/StatsJobNamesTest.kt` (새 이름을 문자열과 견준다)
- Test: `…/batch/statistics/implement/percentile/PlayerPercentileGenerationWriterTest.kt`
- Test: `…/batch/statistics/job/percentile/PlayerPercentileJobConfigTest.kt`

**Interfaces:**
- Consumes: Task 3 의 `PlayerPercentileValueSyncer.sync`, Task 4 의 리더 · 카운터, Task 6 의 엔티티 · 저장소 · 코덱, Task 7 의 `PlayerPercentileGenerationPlanner.plan`
- Produces:
  ```kotlin
  @Component class PlayerPercentileRecounter(…) {
      fun recount(referenceAt: Instant): PlayerPercentileRecountResult
  }
  class PlayerPercentileRecountResult(
      val generationId: Long, val counts: PlayerPercentileCounts, val draft: PlayerPercentileGenerationDraft,
      val distributionBytes: Long, val elapsedMillis: Long,
  )
  @Component class PlayerPercentileGenerationWriter(…) {
      fun write(draft: PlayerPercentileGenerationDraft): Long            // 세대 번호. 한 트랜잭션
  }
  @Component class PlayerPercentileTask(…) { fun execute(syncFrom: Instant?, overwrite: Boolean) }
  ```
- 잡 이름 `playerPercentileJob`, 스텝 `playerPercentileStep`(tasklet). 잡 인자는 둘이고 둘 다 없어도 된다: `syncFrom=<ISO-8601 일시>`(지점 대신 여기서부터 옮긴다), `overwrite=true`(받은 시각이 같은 줄도 고쳐 쓴다). 모르는 인자는 거부한다(`PatchStatsRebuildJobConfig` 의 검증기 모양). 인자가 없어도 되는 잡이라 `RunIdIncrementer()` 를 둔다.

`execute` 의 차례:
1. `syncer.sync(syncFrom, overwrite)`. 던지면 그대로 던진다(다시 세지 않는다. 앞 세대가 그대로 읽힌다).
2. 기준 시각은 `syncResult.syncedReceivedAt` 이다. null 이면(스냅샷이 한 줄도 없다) 세대를 내지 않고 로그만 남긴 뒤 끝낸다.
3. `recounter.recount(referenceAt)`: `reader.read(referenceAt - 7일)`(트로피 창 설정과 상관없이 가장 긴 창이다. 창별 견줌에 쓴다) 로 `PlayerPercentileCounter(referenceAt)` 에 넣고, 시즌 기록을 읽어 `plan(…)` 하고, `writer.write(draft)` 한다.

`write` 는 한 트랜잭션에서: 세대 줄을 넣고, 분포 줄(총 트로피 1, 경쟁전 0~1, 브롤러마다 1)을 넣고, `rankedWindow.firstSeen` 이면 시즌 기록 한 줄을 넣고, 번호가 큰 순으로 `keepGenerations` 개를 남기고 나머지 세대와 그 분포 줄을 지운다. 지울 때는 저장소의 `delete…` 를 쓴다.

수동 실행과 정기 실행이 겹쳐 둘 다 옮기기를 지나간 경우(뒤의 것이 앞의 것의 체크포인트 커밋 뒤에 시작한 경우)에는 세대가 둘 난다. 둘 다 한 번의 읽기에서 나온 온전한 세대라 받아들인다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileGenerationWriterTest(private val sut: PlayerPercentileGenerationWriter, …) : CoreBatchContextTest() {
    @Test fun `세대 한 줄과 지표마다의 분포 줄을 쓴다`()               // 브롤러 둘이면 분포 4줄, 분모와 풀어 본 계정 수가 초안과 같다
    @Test fun `경쟁전이 없으면 경쟁전 줄을 쓰지 않는다`()
    @Test fun `셀 것이 없어도 세대가 난다`()                         // 분모 0 의 총 트로피 한 줄
    @Test fun `처음 본 시즌을 기록한다`()
    @Test fun `이미 기록된 시즌의 처음 보인 때를 바꾸지 않는다`()
    @Test fun `남길 수를 넘은 세대와 그 분포를 지운다`()               // keepGenerations=2 인 sut 로 3번 → 세대 2개
    @Test fun `분포 줄을 쓰다 실패하면 세대 줄도 남지 않는다`()         // 같은 브롤러가 두 번 든 초안 → 예외, 세대 0
}
class PlayerPercentileJobConfigTest(private val jobOperator: JobOperator, @Qualifier("playerPercentileJob") private val job: Job, …) : CoreBatchContextTest() {
    // 준비: 스냅샷 픽스처를 넣는다. Clock 은 @MockkBean(relaxed = true)
    @Test fun `스냅샷을 옮기고 한 세대를 낸다`()                      // COMPLETED, 값 줄 수 == 스냅샷 줄 수, 세대 1
    @Test fun `기준 시각은 배치의 시계가 아니라 옮긴 지점이다`()         // clock 을 하루 뒤로 두어도 세대의 referenceAt == 가장 늦은 받은 시각
    @Test fun `같은 실행이 옮긴 값을 다시 세기가 본다`()               // 1차 실행 뒤 스냅샷의 트로피를 바꿔 다시 받은 것으로 두고 2차 실행 → 새 세대의 분포가 새 값
    @Test fun `순회가 멈춰 기준 시각이 같아도 세대는 실행마다 난다`()    // 스냅샷을 그대로 두고 두 번 → 세대 2, referenceAt 같음
    @Test fun `규칙에 걸리는 줄이 바뀌면 옮기지 않고도 결과가 바뀐다`()  // 값 줄 하나를 빈 계정 값으로 틀고 다시 → 분모가 1 준다
    @Test fun `옮기기가 실패하면 세대를 내지 않는다`()                 // 모르는 판의 스냅샷 한 줄 → FAILED, 세대 수 그대로, 지점 그대로
    @Test fun `체크포인트가 그 사이 올라가 있으면 실패하고 세대를 내지 않는다`()   // Task 3 의 같은 테스트와 같은 자리(@SpykBean 의 첫 findAllAfter)에서 끼어든다 → FAILED, 세대 0
    @Test fun `스냅샷이 한 줄도 없으면 세대 없이 끝난다`()             // COMPLETED, 세대 0
    @Test fun `되돌려 덮어쓰는 인자를 받는다`()                      // syncFrom=1970-01-01T00:00:00Z overwrite=true → 틀어 둔 값 줄이 스냅샷 값으로
    @Test fun `모르는 인자는 거부한다`()
    @Test fun `풀 테이블과 스냅샷 테이블이 바뀌지 않는다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileGenerationWriterTest*' --tests '*PlayerPercentileJobConfigTest*' --tests '*StatsJobNamesTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다** — 잡 설정은 `BrawlerItemOwnershipStatsJobConfig` 의 모양(`JobBuilder` · `StepBuilder(...).tasklet { }`)을 따른다. 잡 인자는 `@JobScope` 빈(`PlayerPercentileJobParameter`, `@set:Value("#{jobParameters['syncFrom']}")`)으로 받는다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test` 와 `:architecture-test:test` PASS (`JobParametersIncrementerGuardTest` 포함).

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 플레이어 백분위 잡이 옮기고 다시 세어 한 세대를 낸다"
```

---

### Task 9: core-batch — 요약 로그

**Files:**
- Create: `…/batch/statistics/domain/percentile/PlayerPercentileSummary.kt`
- Create: `…/batch/statistics/implement/percentile/PlayerPercentileSummaryLogger.kt`
- Modify: `…/batch/statistics/implement/percentile/PlayerPercentileTask.kt` (끝에서 부른다)
- Test: `…/batch/statistics/domain/percentile/PlayerPercentileSummaryTest.kt`
- Test: `…/batch/statistics/implement/percentile/PlayerPercentileSummaryLoggerTest.kt`

**Interfaces:**
- Consumes: Task 3 의 `PlayerPercentileSyncResult`, Task 8 의 `PlayerPercentileRecountResult`, Task 1 의 `PlayerPercentile.rawOf` · `RankedParticipationPolicy.RANK_START_ELOS`
- Produces:
  ```kotlin
  object PlayerPercentileSummary {
      val TROPHY_PROBES = listOf(10_000, 30_000, 50_000, 80_000)             // 표기의 흔들림을 볼 총 트로피 값
      val RANKED_PROBES = listOf(3_000, 4_500, 6_000, 7_500)                // 랭크 시작 점수
      val BRAWLER_TROPHY_PROBES = listOf(500, 1_000, 1_500)
      val RANKED_WINDOW_HOURS = listOf(1, 3, 6, 12, 24, 72, 168)
      val TROPHY_WINDOW_DAYS = listOf(1, 3, 7)
      fun lines(sync: PlayerPercentileSyncResult, recount: PlayerPercentileRecountResult): List<String>
  }
  @Component class PlayerPercentileSummaryLogger { fun log(sync: …, recount: …) }   // 줄마다 log.info
  ```

줄은 여덟 가지이고 모두 `[playerPercentileJob] <갈래> key=value …` 모양이다(설계 3.9 의 "배치가 실행마다 남기는 것"을 차례로).

| 갈래 | 키 |
|---|---|
| `옮기기` | `read inserted updated skipped previousCheckpoint checkpoint elapsedMs` |
| `옮긴 구성` | `found notFound emptyAccount avgBrawlersBytes avgBrawlerCount` |
| `다시 세기` | `generation referenceAt read elapsedMs trophyDenominator rankedDenominator brawlerCount minBrawlerDenominator maxBrawlerDenominator distributionBytes` |
| `경쟁전` | `seasonCounts(24시간 안, 시즌 ID 별) participants nonParticipants currentSeason seasonAgeHours windowHours` |
| `분위수` | `trophyMedian trophyTop10 trophyTop1 rankedMedian rankedTop10 rankedTop1` |
| `경쟁전 창별` | 창 `1 3 6 12 24 72 168` 마다 `participants` 와 `RANKED_PROBES` 의 반올림 전 백분위 |
| `트로피 창별` | 창 `1 3 7` 일마다 `trophyDenominator trophyMedian trophyTop10 trophyTop1 minBrawlerDenominator` |
| `표기 흔들림` | `TROPHY_PROBES` · `RANKED_PROBES` 와, 분모가 가장 큰 브롤러 · 가장 작은 브롤러의 `BRAWLER_TROPHY_PROBES` 마다 반올림 전 백분위(소수 넷째 자리) |

값이 없는 자리는 `-` 로 적는다. 경쟁전이 없으면 `경쟁전` 줄은 `currentSeason=-` 로 남기고 `경쟁전 창별` 줄은 남기지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileSummaryTest {
    @Test fun `갈래 여덟 줄을 차례로 낸다`()
    @Test fun `옮기기 줄에 넣은 수 고친 수 건너뛴 수와 지점이 든다`()
    @Test fun `옮긴 구성의 평균은 옮긴 것이 없으면 줄표다`()
    @Test fun `경쟁전 창별 줄에 창 일곱의 참가자 수가 든다`()
    @Test fun `트로피 창별 줄에 창 셋의 분모가 든다`()
    @Test fun `표기 흔들림 줄의 백분위는 반올림하지 않은 소수 넷째 자리다`()   // 83.9645 처럼
    @Test fun `경쟁전이 없으면 경쟁전 창별 줄이 없다`()
    @Test fun `분모가 0 이면 분위수와 백분위는 줄표다`()
}
class PlayerPercentileSummaryLoggerTest {
    @Test fun `줄마다 info 로 남긴다`()      // ListAppender
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileSummary*'`. Expected: FAIL

- [ ] **Step 3: 구현하고 `PlayerPercentileTask` 의 끝에서 부른다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS, `*PlayerPercentileJobConfigTest*` 도 그대로 PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 플레이어 백분위 잡이 실행마다 요약 로그를 남긴다"
```

---

### Task 10: 배포 값 · 문서 · 버전 · 전체 검사

**Files:**
- Modify: `imstargg-deploy/apps/prod/core-batch/values.yaml`
- Modify: `docs/superdomain/DOMAIN.md`
- Create: `docs/superdomain/adr/2026-12-10-player-percentile-recount-from-value-table.md` (날짜는 쓰는 날로)
- Create: `imstargg-backend/docs/player-percentile.md`
- Modify: `imstargg-backend/gradle.properties`

- [ ] **Step 1: CronJob 을 더한다**

매시 50분이다. 지금 잡들은 0 · 10 · 20 · 30 · 40분에 돌고 200m 배치 파드는 동시에 셋까지만 뜬다.

```yaml
  - name: player-percentile
    schedule: "50 * * * *" # 매시 50분
    args: "java -jar /app/application.jar --job.name=playerPercentileJob"
```

- [ ] **Step 2: `DOMAIN.md` 를 고친다** — `superdomain` 의 `domain` 스킬로 한다. statistics 의 기능 · 개념 · 규칙에 플레이어 백분위(백분위 값, 옮기기, 다시 세기, 분포, 세대, 창)를 더하고, 관계 표의 statistics → brawlstars 설명에 "스냅샷을 읽어 백분위의 표본으로 쓴다"를 더한다. 클래스 이름은 적지 않는다.

- [ ] **Step 3: 결정 기록을 남긴다** — `superdomain` 의 `adr` 스킬로 한다. 설계 문서의 결정 45~49(분포를 statistics 의 값 테이블에서 매시간 통째로 다시 세어 낸다, 값 테이블은 statistics 의 것이다, 증분을 두지 않는다)와 54(표기)를 담는다. 이유 · 버린 안 · 비용은 설계 문서 2.2 · 2.3 과 Task 5 의 측정값에서 옮긴다.

- [ ] **Step 4: 운영 문서를 쓴다** — `player-percentile.md` 에 넷을 적는다.
  1. 요약 로그 여덟 줄의 키와 뜻, 설계 4장의 확인 항목(2 · 3 · 4 · 6 · 10 · 12 · 14 · 15)이 어느 줄로 보는 것인지.
  2. 되돌려 다시 옮기는 법: `java -jar … --job.name=playerPercentileJob syncFrom=1970-01-01T00:00:00Z overwrite=true`. 인자는 `--` 없이 준다. 정기 실행과 겹치면 한쪽이 실패하고, 다시 돌리면 된다.
  3. 옮기기가 빠뜨리지 않았는지 보는 SQL(설계 4장의 13): 스냅샷과 값 테이블을 `collection_player_id` 로 맞대어 한쪽에만 있는 줄과 받은 시각이 다른 줄을 센다.
  4. 한 세대를 골라 총 트로피와 경쟁전 점수를 값 테이블에서 같은 창으로 값 그대로 세어 분포와 견주는 SQL(설계 4장의 12).

- [ ] **Step 5: 버전을 올린다**

Run: `python3 .claude/skills/release-management/scripts/bump_version.py core-batch minor`
Expected: `coreBatchVersion=1.6.0-SNAPSHOT`

- [ ] **Step 6: 전체 검사**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL. `ProductionPinnedViolations.kt` 가 바뀌지 않았다.

- [ ] **Step 7: 커밋한다**

```bash
git add imstargg-deploy docs imstargg-backend
git commit -m "docs: 플레이어 백분위 잡의 배포 값 · 도메인 정의 · 결정 기록 · 운영 문서를 더한다"
```

---

## 사람 단계 (계획의 태스크가 하지 않는다)

1. 운영 DB 에 이 계획의 마이그레이션 둘을 적용한다.
2. `values.yaml` 이 `main` 에 합쳐지면 ArgoCD 가 CronJob 을 바로 만든다. **합친 직후에 core-batch 를 배포한다.** 늦으면 새 CronJob 이 옛 이미지로 먼저 뜬다(옛 이미지에는 `playerPercentileJob` 이 없어 실패 알림이 온다).
3. 첫 실행은 워커가 그때까지 받은 스냅샷을 모두 옮긴다. 며칠치가 쌓여 있으면 오래 걸리므로 첫 실행의 `옮기기` 줄을 본다.
4. 며칠 돌린 뒤 설계 4장의 확인 항목 15개를 요약 로그와 SQL 로 보고, 결과를 사용자에게 보고한다. 2단계(API · 화면)를 여는 것은 사용자가 정한다.
