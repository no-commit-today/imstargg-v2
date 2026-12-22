# 플레이어 백분위 등록 시기 가중 · 표시 없는 플레이어 포함 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 백분위가 풀 전체(통계 대상 표시를 가리지 않는다)의 유효 계정을 모집단으로 삼고, 표본에 어느 등록 시기의 계정이 많이 들었는지가 값을 바꾸지 않게 한다.

**Architecture:** core-worker 의 스냅샷 수집에서 표시 조건을 뺀다. core-batch 의 다시 세기는 풀 ID 를 50만 개씩 나눈 층마다 풀과 표본의 줄 수를 먼저 세고, 값 줄을 한 번 읽으며 `풀 ÷ 표본`을 곱해 센다. 가중한 수는 위에서부터 누적해 반올림한 정수로 지금의 분포 묶음에 담고, 표본의 계정 수를 새 열에 둔다. core-api 는 1,000 하한을 그 열로 따진다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Batch 6, Spring Data JPA(Hibernate 7.4) · QueryDSL 7.7, PostgreSQL 18.3(운영) · H2(테스트), JUnit 5 · mockk · AssertJ, `architecture-test`

**Spec:** `docs/superpowers/specs/2026-12-22-player-percentile-registration-weight-design.md`

**실행할 브랜치:** GitHub 이슈(`Feature`)를 만들고 `origin/develop` 에서 `feature/<이슈 번호>-percentile-registration-weight` 를 딴다. 첫 커밋은 설계 문서와 이 계획이다(`docs:`).

## 이름

설계의 "ID 구간"은 코드에서 **층(stratum, 복수 strata)** 이라 부른다. 사전의 구간(range)은 통계 필터의 말이라 쓰지 않는다. 표본이 모자라 합친 층의 모임은 묶음(group)이다.

| 말 | 코드 |
|---|---|
| 층 | `PlayerPercentileStratum` (`SIZE = 500_000L`), 값은 `Int` |
| 가중치 | `PlayerPercentileWeights`, `weightOf(stratum)` |
| 합친 묶음 | `PlayerPercentileWeightGroup` |
| 표본의 계정 수 | `sampleCount`, 열 `sample_count` |

## Global Constraints

- 층의 크기 **500,000**(`ID ÷ 500,000` 의 몫), 묶음의 표본 하한 **100**, 백분위를 내는 표본의 계정 수 하한 **1,000**(`PlayerPercentile.MIN_DENOMINATOR`), 옛 층의 경고 문턱 **1,000**.
- 풀을 셀 때 표시와 상태를 가리지 않는다. 풀과 표본의 줄 수에는 없는 태그와 빈 계정도 든다. 값에는 들지 않는다.
- 스냅샷을 고르는 차례(`CollectionPlayerSnapshotCandidates.pick`), 틱 설정, 통계 수집과 아이템 보유 통계의 대상, 창의 길이, 참가 · 빈 계정 판정, 표기 자릿수, API 응답 모양을 바꾸지 않는다.
- 값 줄은 한 번만 읽는다. 힙이 층의 수에 비례해 늘지 않는다(층마다 값 배열을 두지 않는다). 최대 힙은 512MiB 다.
- statistics 는 brawlstars 의 테이블을 읽기만 한다. 저장소의 읽기 메서드 이름은 `find` · `exists` · `count` · `get` · `aggregate` 로 시작한다(구조 검사). `ProductionPinnedViolations.kt` 에 줄을 더하지 않는다.
- 문자열 SQL 과 DB 전용 함수를 쓰지 않는다. CI 의 DB 는 H2 다.
- `domain` 은 Kotlin · JDK 표준 라이브러리, core-enum, 같은 앱의 `domain` 만 import 한다. 한 파일에 클래스 하나. 인자 셋 이상은 이름 붙인 인자(테스트도).
- 테스트: 한글 백틱 이름(마침표 없이), `sut`, `// given / when / then`, AssertJ. 테스트 클래스에 `@Tag("context")` 를 달지 않는다.
- Gradle 은 `imstargg-backend` 에서 한 번에 하나만 돌린다. 명령 앞에 `env -u SPRING_PROFILES_ACTIVE`. 커밋 전 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`.
- 커밋: Conventional Commits, 한글 `…한다`, 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. amend · push 하지 않는다. 커밋 시각은 09~18시(KST) 밖이어야 한다.
- 이슈 발행, push, PR, 운영 DDL, 배포는 사용자 승인 뒤에 한다.

## Review Focus

1. 등록 잡 직후처럼 가장 새 층에 표본이 하나도 없을 때 — 바로 앞 층과 합쳐 세대가 난다(Task 2).
2. 시즌 첫 시간처럼 참가자 표본은 1,000 미만인데 가중한 분모는 수만일 때 — 창을 넓히고(Task 5), 그래도 모자라면 화면에 값이 없다(Task 1).
3. 이 판 앞에서 쓴 세대(`sample_count` 가 null)를 새 core-api 가 읽을 때 — 지금과 같은 값이 나온다(Task 1).
4. 수동 되돌려 옮기기가 겹쳐 세는 사이 값 줄이 바뀔 때 — 세대를 쓰지 않고 실패하며 앞 세대가 읽힌다(Task 4).
5. 풀의 줄이 표본보다 적을 때(풀의 줄을 옮기거나 지운 사고) — 1 보다 작은 가중치로 조용히 세지 않고 실패한다(Task 2).

## File Structure

| 파일 | 하는 일 |
|---|---|
| `core-enum` `PlayerPercentile.kt` | 하한을 표본의 계정 수로 따진다 |
| `db-core` `PlayerPercentileDistributionEntity.kt`, `schema.sql`, `V261223__…sql` | `sample_count` 열 |
| `db-core` `CollectionPlayerJpaRepositoryCustom(Impl).kt` (새로), `PlayerPercentileValueJpaRepositoryCustom(Impl).kt` | 층마다 세는 쿼리 둘 |
| `core-batch` `domain/percentile/` 의 `PlayerPercentileStratum.kt` · `PlayerPercentileWeightGroup.kt` · `PlayerPercentileWeights.kt` (새로) | 층과 가중치 |
| 같은 곳 `PlayerPercentileRankedAccounts.kt` (새로) | 경쟁전 창이 정해질 때까지 참가 줄을 원시 배열로 든다 |
| 같은 곳 `PlayerPercentileDistribution` · `Account` · `Counter` · `Counts` · `GenerationDraft` · `GenerationPlanner` | 가중한 분포를 낸다 |
| `core-batch` `implement/percentile/PlayerPercentileStratumCountReader.kt` (새로) | 층마다의 풀 · 표본 줄 수를 읽는다 |
| 같은 곳 `Recounter` · `RecountResult` · `ValueReader` · `GenerationWriter` · `Summary` · `SummaryLogger` | 흐름, 쓰기, 로그 |
| `core-api` `PlayerPercentileDistribution.kt` · `PlayerPercentileGenerationRepository.kt` | 하한을 표본으로 |
| `core-worker` `CollectionPlayerSnapshotCandidateReader.kt` | 표시 조건을 뺀다 |

경로의 머리는 `imstargg-backend/` 이고, 패키지는 `com.imstargg.batch.statistics.{domain|implement}.percentile`, `com.imstargg.infrastructure.db.core.{statistics.percentile|brawlstars.collection}`, `com.imstargg.api.statistics.{domain|implement}.percentile` 이다.

---

### Task 1: 표본의 계정 수를 저장하고 하한을 그것으로 따진다

이 태스크 뒤에는 배치가 `sample_count` 에 지금의 분모를 그대로 쓴다. 화면의 값은 바뀌지 않는다.

**Files:**
- Modify: `core/core-enum/src/main/kotlin/com/imstargg/core/enums/PlayerPercentile.kt`
- Modify: `infrastructure/db-core/src/main/kotlin/…/statistics/percentile/PlayerPercentileDistributionEntity.kt`, `infrastructure/db-core/src/main/resources/schema.sql`
- Create: `infrastructure/db-core/src/main/resources/db/migration/V261223__add_player_percentile_distribution_sample_count.sql`
- Modify: `core/core-api/src/main/kotlin/…/domain/percentile/PlayerPercentileDistribution.kt`, `…/implement/percentile/PlayerPercentileGenerationRepository.kt`
- Modify: `core/core-batch/src/main/kotlin/…/implement/percentile/PlayerPercentileGenerationWriter.kt`
- Test: `PlayerPercentileTest`(core-enum), `PlayerPercentileDistributionTest` · `PlayerPercentileGenerationRepositoryTest`(core-api), `PlayerPercentileGenerationWriterTest`(core-batch). 엔티티나 분포를 만드는 나머지 테스트 셋(`PlayerPercentileGenerationTest`, `PlayerPercentileQueryComposerTest`, `PlayerPercentileGenerationLoadMeasureTest`)과 `PlayerPercentileGenerationJpaRepositoryTest` 도 새 인자를 넘기게 고친다

**Interfaces:**
- Produces:
  ```kotlin
  // core-enum
  fun PlayerPercentile.of(atOrAboveCount: Long, denominator: Long, sampleCount: Long): BigDecimal?  // sampleCount < 1,000 이면 null. 두 인자 판은 지운다
  // db-core. 열 sample_count bigint null, updatable = false. denominator 바로 뒤에 둔다
  class PlayerPercentileDistributionEntity(…, denominator: Long, sampleCount: Long?, counts: Map<Int, Long>)
  // core-api
  class PlayerPercentileDistribution(denominator: Long, sampleCount: Long, counts: Map<Int, Long>)
  ```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`PlayerPercentileTest`: 있던 `of` 호출은 `sampleCount` 에 분모와 같은 값을 넘긴다. 하한 테스트를 아래로 바꾼다.

```kotlin
@Test
fun `표본이 1000 미만이면 분모가 커도 내지 않는다`() {
    assertThat(sut.of(atOrAboveCount = 100_000, denominator = 10_000_000, sampleCount = 999)).isNull()
    assertThat(sut.of(atOrAboveCount = 100_000, denominator = 10_000_000, sampleCount = 1_000)).isEqualTo(BigDecimal("1.00"))
}
```

`PlayerPercentileGenerationRepositoryTest`: `distributionEntity` 에 `sampleCount: Long? = denominator` 를 더하고, 총 트로피 한 줄(`counts = mapOf(0 to 4_000_000L, 500 to 6_000_000L)`, 분모 10,000,000)로 본다.

```kotlin
@Test
fun `표본의 계정 수가 하한 미만이면 분모가 커도 값이 없다`()          // sampleCount = 999 → percentilesOf(account()).trophy 가 null
@Test
fun `표본의 계정 수가 없는 옛 세대는 분모로 하한을 따진다`()          // sampleCount = null → trophy 가 "60.00"
```

`PlayerPercentileGenerationWriterTest` 의 `distributionStates` 에 `sampleCount` 를 더하고, 첫 테스트에서 줄마다 분모와 같은 값을 기대한다.

- [ ] **Step 2: 실패를 본다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test --tests '*PlayerPercentileTest'`
Expected: 컴파일 실패(`sampleCount` 인자가 없다)

- [ ] **Step 3: 고친다**

- 위 서명대로 고친다. `PlayerPercentileGenerationRepository.toDomain` 은 `sampleCount = sampleCount ?: denominator` 다.
- `PlayerPercentileGenerationWriter.distributionOf` 는 이 태스크에서 `sampleCount = distribution.denominator` 를 넘긴다.
- 엔티티의 KDoc: `denominator` 와 `counts` 는 가중한 계정 수(추정한 풀의 계정 수)이고, `sampleCount` 가 null 인 줄은 이 열이 생기기 전의 세대라 분모가 곧 표본의 계정 수다.
- `schema.sql` 의 `denominator` 다음 줄에 `sample_count bigint null,` 을 더한다. 마이그레이션은 이것이다.

```sql
-- 플레이어 백분위 분포에 표본의 계정 수(sample_count)를 더한다.
-- 대상: player_percentile_distribution
--
-- 배경: 분모와 counts 가 가중한 수(추정한 풀의 계정 수)로 바뀌어, "1,000 미만이면 내지 않는다"를 표본의 수로 따로 따진다
--   (설계 2026-12-22 결정 D6). null 은 이 열이 생기기 전의 세대이고, 읽는 쪽이 분모를 대신 쓴다.
--
-- 적용 시점: core-api · core-batch 배포 전. 옛 앱은 열을 모르고 그대로 돈다.
-- 영향: 기본값 없는 null 열이라 테이블을 다시 쓰지 않는다. 잠깐 ACCESS EXCLUSIVE 락을 잡는다.
-- 롤백: 열을 남겨도 옛 앱에 해가 없다.
-- 멱등: add column if not exists.

set lock_timeout = '3s';

alter table player_percentile_distribution add column if not exists sample_count bigint null;
```

- [ ] **Step 4: 통과를 본다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test :infrastructure:db-core:test --tests '*PlayerPercentile*' :core:core-api:test --tests '*PlayerPercentile*' :core:core-batch:test --tests '*PlayerPercentile*'`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: 커밋** — `feat(percentile): 분포에 표본의 계정 수를 두고 하한을 그것으로 따진다`

---

### Task 2: 층과 가중치, 누적 반올림

**Files:**
- Modify: `docs/superglossary/glossary.md`(superglossary:glossary 스킬로)
- Create: `core/core-batch/src/main/kotlin/…/domain/percentile/PlayerPercentileStratum.kt`, `PlayerPercentileWeightGroup.kt`, `PlayerPercentileWeights.kt`
- Modify: 같은 곳 `PlayerPercentileDistribution.kt`
- Test: `core/core-batch/src/test/kotlin/…/domain/percentile/PlayerPercentileStratumTest.kt`, `PlayerPercentileWeightsTest.kt`(새로), `PlayerPercentileDistributionTest.kt`

**Interfaces:**
- Produces:
  ```kotlin
  object PlayerPercentileStratum {
      const val SIZE = 500_000L
      fun of(collectionPlayerId: Long): Int            // collectionPlayerId / SIZE
  }
  data class PlayerPercentileWeightGroup(val strata: IntRange, val poolCount: Long, val sampleCount: Long) {
      val weight: Double                               // poolCount ÷ sampleCount
  }
  class PlayerPercentileWeights private constructor(val groups: List<PlayerPercentileWeightGroup>) {  // 새 묶음부터
      fun weightOf(stratum: Int): Double               // 어느 묶음에도 없으면 IllegalArgumentException
      companion object {
          const val MIN_GROUP_SAMPLE_COUNT = 100L
          fun of(poolCounts: Map<Int, Long>, sampleCounts: Map<Int, Long>): PlayerPercentileWeights
      }
  }
  class PlayerPercentileDistribution(
      val countsByValue: SortedMap<Int, Long>,
      val sampleCount: Long = countsByValue.values.sum(),   // 그대로 센 분포는 분모와 같다
  ) {
      companion object { fun ofWeighted(weightedCounts: DoubleArray, sampleCount: Long): PlayerPercentileDistribution }  // 인덱스가 값
  }
  ```

- [ ] **Step 1: 용어를 정한다** — 사전에 `층 | stratum`(풀 ID 를 50만 개씩 나눈 것. 등록 시기가 비슷한 계정의 모임. 복수는 strata)을 더한다. `분모`는 "백분위를 셀 때 나누는 수. 가중한 계정 수(추정한 풀의 계정 수)다"로, `표본`은 "판정에 쓴 전투 수. 백분위에서는 창 안에 받은 계정이고 그 수가 하한 미만이면 백분위를 내지 않는다"로, `가중치`는 "점수 산정 가중치. 백분위에서는 표본 한 줄이 대표하는 풀의 줄 수"로 고친다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`PlayerPercentileStratumTest`: ID 1 과 499,999 는 0, 500,000 은 1, 16,303,353 은 32.

`PlayerPercentileWeightsTest`(풀은 층마다 1,000줄):

| 테스트 이름 | 표본 | 기대하는 묶음(새것부터, 층 · 가중치) |
|---|---|---|
| `층마다 풀을 표본으로 나눈다` | 0:500, 1:100 | `1..1` 10.0, `0..0` 2.0 |
| `표본이 100줄 미만인 층은 바로 앞 층과 합친다` | 0:500, 1:99 | `0..1` 2000/599 |
| `가운데 층에 표본이 없으면 앞 층과 합친다` | 0:200, 2:200 | `2..2` 5.0, `0..1` 10.0 |
| `가장 새 층에 표본이 없어도 앞 층과 합쳐 낸다` | 0:200, 1:200 (풀은 0~2) | `1..2` 10.0, `0..0` 5.0 |
| `가장 옛 층이 모자라면 바로 뒤 묶음에 합친다` | 0:50, 1:200, 2:200 | `2..2` 5.0, `0..1` 8.0 |
| `모두 합쳐도 모자라면 묶음 하나다` | 0:10, 1:20 | `0..1` 2000/30 |
| `표본이 하나도 없으면 묶음이 없다` | 없음 | `groups` 가 비었다 |

그리고 `표본이 풀보다 많은 층이 있으면 던진다`(풀 0:100, 표본 0:101)와 `풀에 없는 층의 표본이 있으면 던진다`(풀 0:1000, 표본 1:5)는 `IllegalStateException`, `weightOf` 는 묶음 안의 모든 층에 같은 값을 준다.

`PlayerPercentileDistributionTest`:

```kotlin
@Test
fun `가중한 수는 높은 값부터 누적한 합을 반올림한다`() {
    // when
    val actual = PlayerPercentileDistribution.ofWeighted(weightedCounts = doubleArrayOf(1.5, 1.5, 0.0, 1.5), sampleCount = 3)

    // then
    // 누적 1.5 → 2, 3.0 → 3, 4.5 → 5
    assertThat(actual.countsByValue).isEqualTo(mapOf(0 to 2L, 1 to 1L, 3 to 2L))
    assertThat(actual.denominator).isEqualTo(5)
    assertThat(actual.sampleCount).isEqualTo(3)
}

@Test
fun `가중한 분포의 같거나 높은 수는 어느 값에서도 반 명 넘게 어긋나지 않는다`() {
    // given
    val random = Random(20261222)
    val weights = doubleArrayOf(1.0, 4.55, 7.21, 162.99)
    val weighted = DoubleArray(5_000) { if (random.nextInt(4) == 0) 0.0 else weights[random.nextInt(4)] * random.nextInt(1, 4) }

    // when
    val actual = PlayerPercentileDistribution.ofWeighted(weightedCounts = weighted, sampleCount = 1)

    // then
    var exact = 0.0
    for (value in weighted.indices.reversed()) {
        exact += weighted[value]
        assertThat(actual.atOrAboveCount(value).toDouble()).isCloseTo(exact, within(0.500001))
        if (weighted[value] > 0.0) assertThat(actual.countsByValue[value]).isGreaterThanOrEqualTo(1L)
    }
}
```

- [ ] **Step 3: 실패를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*domain.percentile.*'` · Expected: 컴파일 실패

- [ ] **Step 4: 구현한다**

- `of`: 풀의 층을 새것부터 훑으며 모은 표본이 100줄 이상이 되면 묶음을 닫는다. 끝에 남은 층은 마지막으로 닫은 묶음에 더하고, 닫은 묶음이 없으면 그것으로 하나를 만든다. 표본의 합이 0 이면 빈 목록이다. 합치기 전에 층마다 `표본 ≤ 풀` 을 `check` 로 본다.
- `weightOf` 는 줄마다 불리므로 배열로 찾는다.
- `ofWeighted`: 높은 값부터 누적 합을 `Math.round` 하고 바로 위 값까지의 반올림 합을 뺀다. 수가 0.0 인 값은 넣지 않는다.

- [ ] **Step 5: 통과를 본다** — 같은 명령, Expected: BUILD SUCCESSFUL

- [ ] **Step 6: 커밋** — `feat(percentile): 풀 ID 층의 가중치와 누적 반올림을 더한다`

---

### Task 3: 층마다 풀과 표본의 줄 수를 센다

**Files:**
- Create: `infrastructure/db-core/src/main/kotlin/…/brawlstars/collection/repository/CollectionPlayerJpaRepositoryCustom.kt`, `CollectionPlayerJpaRepositoryCustomImpl.kt`
- Modify: 같은 곳 `CollectionPlayerJpaRepository.kt`, `…/statistics/percentile/repository/PlayerPercentileValueJpaRepositoryCustom.kt` · `…CustomImpl.kt`
- Create: `core/core-batch/src/main/kotlin/…/implement/percentile/PlayerPercentileStratumCountReader.kt`
- Test: `CollectionPlayerJpaRepositoryCustomTest.kt`(새로), `PlayerPercentileValueJpaRepositoryTest.kt`, `PlayerPercentileStratumCountReaderTest.kt`(새로)

**Interfaces:**
- Consumes: `PlayerPercentileStratum.SIZE`(Task 2)
- Produces:
  ```kotlin
  // db-core. 층(id ÷ stratumSize 의 몫) → 줄 수. 줄이 없는 층은 키가 없다
  fun CollectionPlayerJpaRepository.countAllByStratum(stratumSize: Long): Map<Long, Long>            // 표시와 상태를 가리지 않는다
  fun PlayerPercentileValueJpaRepository.countAllByStratum(receivedAfter: Instant, receivedAtOrBefore: Instant, stratumSize: Long): Map<Long, Long>  // (after, atOrBefore]
  // core-batch
  @Component class PlayerPercentileStratumCountReader(valueRepository, collectionPlayerRepository, transactionRunner: JpaBatchTransactionRunner) {
      fun readSampleCounts(receivedAfter: Instant, receivedAtOrBefore: Instant): Map<Int, Long>
      fun readPoolCounts(): Map<Int, Long>
  }
  ```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

- `CollectionPlayerJpaRepositoryCustomTest` · `표시와 상태를 가리지 않고 층마다 센다`: 표시된 줄 셋, 표시 없는 줄 둘, 그 가운데 하나는 `BATTLE_LOG_UNAVAILABLE`. `stratumSize = 2` 로 센 결과가 저장한 ID 를 `it / 2` 로 묶어 센 것과 같다.
- `PlayerPercentileValueJpaRepositoryTest` · `창 안의 줄을 층마다 센다`: ID 1 · 2 · 3 · 4 를 받은 시각 `t`(시작과 같음, 빠진다) · `t+1µs` · `later`(끝과 같음, 든다) · `later+1µs`(빠진다)로 넣고 `stratumSize = 2` → `mapOf(1L to 2L)`. 결과가 `NOT_FOUND` 인 줄도 센다(ID 2 를 `NOT_FOUND` 로 둔다).
- `PlayerPercentileStratumCountReaderTest`(`CoreBatchContextTest`): 값 줄을 ID 1 · 499,999 · 500,000 으로 넣으면 표본이 `mapOf(0 to 2L, 1 to 1L)`, 풀 셋을 넣으면 풀이 `mapOf(0 to 3L)`.

- [ ] **Step 2: 실패를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*CollectionPlayerJpaRepositoryCustomTest' --tests '*PlayerPercentileValueJpaRepositoryTest'` · Expected: 컴파일 실패

- [ ] **Step 3: 구현한다**

층의 식은 크기를 **상수로 박는다.** 바인드 변수로 넘기면 `select` 와 `group by` 의 매개변수가 서로 다른 것으로 보여 PostgreSQL 이 거절하는데 H2 에서는 드러나지 않는다.

```kotlin
val stratum = Expressions.numberTemplate(Long::class.javaObjectType, "({0} / ${stratumSize}L)", collectionPlayerEntity.id)
```

`PlayerPercentileStratumCountReader` 는 메서드마다 `transactionRunner.run` 하나에서 읽고, 층을 `Math.toIntExact` 로 바꾼다.

- [ ] **Step 4: 통과를 본다** — Step 2 의 명령과 `./gradlew :core:core-batch:test --tests '*StratumCountReaderTest'`, `./gradlew :architecture-test:test`(statistics 가 brawlstars 의 풀을 읽기만 하는지) · Expected: 모두 BUILD SUCCESSFUL

- [ ] **Step 5: PostgreSQL 에서도 본다**

```bash
docker run -d --name percentile-weight-pg -e POSTGRES_PASSWORD=weight -e POSTGRES_DB=weight -p 15433:5432 postgres:18.3
docker exec -i percentile-weight-pg psql -v ON_ERROR_STOP=1 -U postgres -d weight < infrastructure/db-core/src/main/resources/schema.sql
JAVA_TOOL_OPTIONS="-Dstorage.datasource.core.driver-class-name=org.postgresql.Driver -Dstorage.datasource.core.jdbc-url=jdbc:postgresql://localhost:15433/weight -Dstorage.datasource.core.username=postgres -Dstorage.datasource.core.password=weight -Dspring.jpa.hibernate.ddl-auto=validate" \
  env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*StratumCountReaderTest' --rerun
```

Expected: BUILD SUCCESSFUL, 로그의 `Database JDBC URL` 이 postgresql 이다. `ddl-auto=validate` 라 Task 1 의 열과 `schema.sql` 도 함께 맞춰진다. 끝나면 이 컨테이너를 지운다(`docker rm -f percentile-weight-pg`). 이름이 다른 컨테이너는 건드리지 않는다.

- [ ] **Step 6: 커밋** — `feat(percentile): 풀과 표본의 줄 수를 층마다 센다`

---

### Task 4: 값 줄을 읽으며 가중해 센다

이 태스크 뒤에도 세대에는 그대로 센 분포가 쓰인다. 가중한 분포는 `PlayerPercentileCounts` 에서 낼 수 있게만 된다.

**Files:**
- Modify: `core/core-batch/src/main/kotlin/…/domain/percentile/PlayerPercentileAccount.kt`, `PlayerPercentileCounter.kt`, `PlayerPercentileCounts.kt`
- Create: 같은 곳 `PlayerPercentileRankedAccounts.kt`
- Modify: `…/implement/percentile/PlayerPercentileValueReader.kt`, `PlayerPercentileRecounter.kt`, `PlayerPercentileRecountResult.kt`
- Test: `PlayerPercentileCounterTest`, `PlayerPercentileRecounterTest`(새로), `PlayerPercentileJobConfigTest`, `PlayerPercentileValueReaderTest`. 생성자가 바뀌어 `PlayerPercentileGenerationPlannerTest` · `PlayerPercentileSummaryTest` · `PlayerPercentileSummaryLoggerTest` · `measure/PlayerPercentileMeasureDevelopTest` 도 고친다

**Interfaces:**
- Consumes: Task 2 의 가중치, Task 3 의 `PlayerPercentileStratumCountReader`
- Produces:
  ```kotlin
  class PlayerPercentileAccount(val collectionPlayerId: Long, val receivedAt: Instant, …)   // 첫 인자로 더한다
  class PlayerPercentileCounter(
      referenceAt: Instant,
      trophyWindowDays: Int,            // 1~7. 벗어나면 IllegalArgumentException
      rankedWindowCapHours: Int,        // 1~168. 벗어나면 IllegalArgumentException
      trophyWeights: PlayerPercentileWeights,
  )
  // PlayerPercentileCounts 에 더하는 것. 그대로 센 메서드들은 남긴다
  val trophyWindowDays: Int
  val trophyWeights: PlayerPercentileWeights
  fun sampleCountsByStratum(windowHours: Int): Map<Int, Long>      // 창 안의 모든 줄(없는 태그 · 빈 계정도). 0 인 층은 없다
  fun weightedTrophyDistribution(): PlayerPercentileDistribution
  fun weightedBrawlerTrophyDistributions(): Map<Long, PlayerPercentileDistribution>   // 브롤러 ID 차례
  fun weightedRankedDistribution(rankedSeasonId: Int, windowHours: Int, weights: PlayerPercentileWeights): PlayerPercentileDistribution  // windowHours 는 상한까지
  // PlayerPercentileRecountResult 에 더하는 것
  val stratumCountElapsedMillis: Long
  ```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

테스트가 함께 쓰는 가중치 1 은 `PlayerPercentileWeights.of(poolCounts = mapOf(0 to 1L), sampleCounts = mapOf(0 to 1L))` 다. 계정을 만드는 도우미들의 `collectionPlayerId` 기본값은 `1L`(층 0)이다. 그러면 있던 테스트의 기대값이 그대로다.

`PlayerPercentileCounterTest` 에 더한다.

```kotlin
@Test
fun `층마다 표본 비율이 달라도 가중한 분포는 풀의 분포와 같다`() {
    // given
    // 풀: 층 0 은 1,000명 가운데 600명이 60,000, 층 1 은 1,000명 가운데 200명이 60,000 이다. 층 1 을 다섯 배로 많이 받았다
    val sut = counter(weights(pool = mapOf(0 to 1_000L, 1 to 1_000L), sample = mapOf(0 to 100L, 1 to 500L)))
    repeat(60) { sut.add(account(collectionPlayerId = 1L, trophies = 60_000, brawlers = mapOf(BRAWLER_A to 700))) }
    repeat(40) { sut.add(account(collectionPlayerId = 1L, trophies = 10_000, brawlers = emptyMap())) }
    repeat(100) { sut.add(account(collectionPlayerId = 500_000L, trophies = 60_000, brawlers = mapOf(BRAWLER_A to 700))) }
    repeat(400) { sut.add(account(collectionPlayerId = 500_000L, trophies = 10_000, brawlers = emptyMap())) }

    // when
    val counts = sut.counts()

    // then
    val trophy = counts.weightedTrophyDistribution()
    assertThat(trophy.countsByValue).isEqualTo(mapOf(10_000 to 1_200L, 60_000 to 800L))
    assertThat(trophy.sampleCount).isEqualTo(600)
    val brawler = counts.weightedBrawlerTrophyDistributions().getValue(BRAWLER_A)
    assertThat(brawler.countsByValue).isEqualTo(mapOf(700 to 800L))
    assertThat(brawler.sampleCount).isEqualTo(160)
    assertThat(counts.trophyDistribution(7).countsByValue).isEqualTo(mapOf(10_000 to 440L, 60_000 to 160L))
}
```

같은 파일에 더할 나머지:

| 테스트 이름 | 보는 것 |
|---|---|
| `가중치가 모두 1 이면 가중한 분포가 그대로 센 분포와 같다` | 있던 난수 테스트의 자료로 트로피 · 브롤러 · 경쟁전 셋 모두 |
| `없는 태그와 빈 계정은 층의 표본 수에만 든다` | 있는 계정 · 없는 태그 · 빈 계정 하나씩 → `sampleCountsByStratum(168)` 은 `mapOf(0 to 3L)`, 가중한 트로피의 `sampleCount` 는 1 |
| `층의 표본 수는 창의 시간으로 가른다` | 나이 0 · 59분 · 60분 → `sampleCountsByStratum(1)` 은 2, `(2)` 는 3 |
| `경쟁전은 넘겨받은 창과 가중치로 센다` | 층 0(가중치 3)에 나이 0 · 2시간, 층 1(가중치 10)에 나이 0. 창 1시간 → 분모 13 · `sampleCount` 2, 창 3시간 → 분모 16 · 3. 다른 시즌과 미참가 줄은 들지 않는다 |
| `트로피 창 밖의 줄은 가중한 트로피에 들지 않는다` | `trophyWindowDays = 3` 에 나이 2일 · 4일 → `sampleCount` 1 |
| `상한보다 긴 경쟁전 창은 가중해 셀 수 없다` | 상한 24 에 25 → `IllegalArgumentException` |
| `창의 설정이 범위 밖이면 만들 수 없다` | 트로피 창 0 · 8일, 경쟁전 상한 0 · 169시간 → `IllegalArgumentException` |

`PlayerPercentileRecounterTest`(mockk 단위 테스트. 세는 사이에 줄이 바뀌는 때는 실 DB 로 만들 수 없다):

```kotlin
@Test
fun `먼저 센 표본과 읽은 줄이 다르면 세대를 쓰지 않고 실패한다`()
// readSampleCounts 는 mapOf(0 to 1L), readPoolCounts 는 mapOf(0 to 10L), reader.read 는 층 0 의 줄 둘을 넘긴다
// → IllegalStateException, writer.write 가 불리지 않는다
@Test
fun `표본을 센 뒤에 풀을 센다`()                     // verifyOrder { readSampleCounts(…); readPoolCounts() }
```

- [ ] **Step 2: 실패를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*domain.percentile.*'` · Expected: 컴파일 실패

- [ ] **Step 3: 카운터와 센 수를 고친다**

- 표본 수: 시간 칸 168개 × 층의 `LongArray`. 창 안이면 없는 태그 · 빈 계정을 거르기 **앞에서** 센다.
- 가중한 총 트로피: 값을 인덱스로 하는 `DoubleArray` 하나. 브롤러는 브롤러마다 하나. 트로피 창 안의 줄만 `trophyWeights.weightOf(층)` 을 더한다. `sampleCount` 는 그대로 센 수의 분모를 쓴다.
- 경쟁전: 상한 시간 안의 **참가** 줄만 `PlayerPercentileRankedAccounts`(시즌 · 점수 · 층 · 시간 칸의 `IntArray` 넷, 모자라면 두 배로)에 모으고, `weightedRankedDistribution` 이 창과 가중치를 받아 센다.
- 있던 날 · 시간 칸의 수는 그대로 둔다. 경쟁전 창과 요약 로그가 쓴다.

- [ ] **Step 4: 다시 세기를 잇는다**

`PlayerPercentileRecounter.recount` 의 차례: ① `readSampleCounts(referenceAt − trophyWindowDays일, referenceAt)` ② `readPoolCounts()` ③ `PlayerPercentileWeights.of` ④ 카운터를 만들어 지금처럼 읽는다 ⑤ `counts.sampleCountsByStratum(trophyWindowDays × 24)` 가 ①과 같은지 `check` 로 본다 ⑥ 계획 · 쓰기는 그대로. ①②에 걸린 시간을 `stratumCountElapsedMillis` 로 넘긴다. `ValueReader.toAccount` 는 줄의 `collectionPlayerId` 를 넘긴다.

- [ ] **Step 5: 잡 테스트에 풀을 넣는다**

`PlayerPercentileJobConfigTest.saveSnapshot` 이 태그 `#P<ID>` 의 풀 줄도 하나씩 넣게 한다(ID 는 매겨지는 대로 두어도 층 0 이다). 기대값은 이 태스크에서 바뀌지 않는다. `풀에 없는 스냅샷이 있으면 실패하고 세대를 내지 않는다`를 더한다(풀 줄 없이 스냅샷만 → `BatchStatus.FAILED`, 세대 0줄).

- [ ] **Step 6: 통과를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*ercentile*'` · Expected: BUILD SUCCESSFUL

- [ ] **Step 7: 커밋** — `feat(percentile): 값 줄을 읽으며 층의 가중치로 센다`

---

### Task 5: 세대를 가중한 분포로 낸다

여기서 백분위의 값이 바뀐다.

**Files:**
- Modify: `core/core-batch/src/main/kotlin/…/domain/percentile/PlayerPercentileGenerationDraft.kt`, `PlayerPercentileGenerationPlanner.kt`
- Modify: `…/implement/percentile/PlayerPercentileRecounter.kt`, `PlayerPercentileGenerationWriter.kt`
- Test: `PlayerPercentileGenerationPlannerTest`, `PlayerPercentileGenerationWriterTest`, `PlayerPercentileJobConfigTest`. 요약 테스트 둘의 `plan` 호출과 초안 생성도 고친다

**Interfaces:**
- Consumes: Task 4 의 `PlayerPercentileCounts`
- Produces:
  ```kotlin
  fun PlayerPercentileGenerationPlanner.plan(
      referenceAt: Instant,
      counts: PlayerPercentileCounts,
      firstSeenAtBySeasonId: Map<Int, Instant?>,
      rankedWindowDivisor: Int,
      rankedWindowCapHours: Int,
      rankedWeightsOf: (windowHours: Int) -> PlayerPercentileWeights,   // 창이 정해진 뒤 한 번 부른다
  ): PlayerPercentileGenerationDraft                                    // trophyWindowDays 인자는 지운다. counts 의 것을 쓴다
  // PlayerPercentileGenerationDraft 에 더하는 것
  val trophyWeights: PlayerPercentileWeights
  val rankedWeights: PlayerPercentileWeights?                            // rankedWindow 가 null 이면 null
  ```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`PlayerPercentileGenerationPlannerTest`: 도우미 `plan` 은 `rankedWeightsOf = { UNIT_WEIGHTS }` 를 기본으로 넘긴다. 트로피 창을 3일로 보던 테스트는 카운터를 3일로 만든다. `trophyWindowDays` 의 범위 검사는 Task 4 의 카운터 테스트로 옮긴다. 둘을 더한다.

```kotlin
@Test
fun `창을 넓힐지는 가중한 수가 아니라 표본의 참가자 수로 정한다`() {
    // given
    // 1시간 안의 참가자는 999명이다. 가중치 10 을 곱하면 9,990명이라 하한을 넘지만 창은 넓어져야 한다
    addRanked(age = Duration.ZERO, count = 999)
    addRanked(age = Duration.ofMinutes(90))
    val requestedHours = mutableListOf<Int>()

    // when
    val draft =
        plan(firstSeenAtBySeasonId = mapOf(51 to ago(Duration.ofHours(4)))) { windowHours ->
            requestedHours += windowHours
            weights(pool = mapOf(0 to 1_000L), sample = mapOf(0 to 100L))
        }

    // then
    assertThat(draft.rankedWindow?.windowHours).isEqualTo(2)
    assertThat(requestedHours).containsExactly(2)
    assertThat(draft.ranked?.sampleCount).isEqualTo(1_000)
    assertThat(draft.ranked?.denominator).isEqualTo(10_000)
}

@Test
fun `현재 시즌이 없으면 경쟁전의 가중치도 없다`()   // rankedWeightsOf 가 불리지 않고 draft.rankedWeights 가 null
```

`PlayerPercentileGenerationWriterTest`: 첫 테스트의 총 트로피를 `PlayerPercentileDistribution(sortedMapOf(54000 to 20L, 61000 to 10L), sampleCount = 3)` 으로 바꿔 분모 30 · `sampleCount` 3 이 따로 저장되는 것을 본다.

`PlayerPercentileJobConfigTest`:

```kotlin
@Test
fun `등록 시기마다 받은 비율이 달라도 풀의 비율로 낸다`()
// 풀: 층 0 에 100줄, `alter table stats_player alter column stats_player_id restart with 500001` 뒤 층 1 에 300줄(표시 없음)
// 스냅샷: 층 0 의 100명(트로피 60,000), 층 1 의 100명(트로피 10,000)
// → 총 트로피의 counts 가 mapOf(10_000 to 300L, 60_000 to 100L), 분모 400, sampleCount 200
```

`CleanUp.all()` 은 ID 를 되돌리지 않고 H2 는 컨텍스트가 함께 쓴다. 이 테스트는 `TRUNCATE TABLE stats_player RESTART IDENTITY` 로 시작하고, `finally` 에서 `restart with 1` 로 되돌린다. 되돌리지 않으면 뒤의 테스트가 층 0 에 풀이 없어 실패한다.

- [ ] **Step 2: 실패를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*GenerationPlannerTest'` · Expected: 컴파일 실패

- [ ] **Step 3: 구현한다**

- 계획: 현재 시즌과 창을 고르는 코드는 그대로다(그대로 센 `rankedDistribution(…).denominator` 가 표본의 참가자 수다). 분포만 가중한 것으로 바꾼다.
- `Recounter`: `rankedWeightsOf = { hours -> PlayerPercentileWeights.of(poolCounts = poolCounts, sampleCounts = counts.sampleCountsByStratum(hours)) }`.
- `GenerationWriter`: `sampleCount = distribution.sampleCount`.

- [ ] **Step 4: 잡 테스트의 기대값을 고친다** — 창 밖에 받은 줄이 있는 테스트는 분모가 "창 안의 수"에서 "풀의 줄 수"로 바뀐다(표본 100줄 미만이라 층이 하나로 합쳐진다). 그 테스트들은 `denominator` 대신 `sampleCount` 를 보게 고친다. 다른 까닭으로 기대값이 달라지면 멈추고 원인을 본다.

- [ ] **Step 5: 통과를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*ercentile*'` 다음 `./gradlew :architecture-test:test` · Expected: 둘 다 BUILD SUCCESSFUL

- [ ] **Step 6: 커밋** — `feat(percentile): 등록 시기로 가중한 분포로 세대를 낸다`

---

### Task 6: 힙 관문

**최대 힙 512MiB 에서 끝까지 세지 못하면 멈추고 사용자에게 보인다. 뒤의 태스크로 넘어가지 않는다.**

**Files:**
- Modify: `core/core-batch/src/test/kotlin/…/measure/PlayerPercentileMeasureDevelopTest.kt`, `imstargg-backend/docs/player-percentile-measure.md`

- [ ] **Step 1: 측정 테스트를 더한다** — `한 흐름 - 가중해 세기 300만 줄`(`@Order` 는 끝). `reader.read(REFERENCE_AT − 7일)` 로 읽은 계정마다 ID 를 `× 11` 로 바꿔 새 카운터에 넣는다(ID 1~300만이 층 0~66 으로 퍼진다). 표본 수는 `select collection_player_id * 11 / 500000, count(*) … group by 1` 로 먼저 내고, 풀 수는 표본의 5배로 넣는다. `counts()` 뒤 `PlayerPercentileGenerationPlanner.plan` 까지 돌려 초안을 들고 있는 채로 `recorder.liveHeapAfterGc("가중한 초안 뒤")` 를 부른다. 읽은 줄 수가 시드한 줄 수와 같고 `draft.brawlerTrophies` 가 109개인지 본다.

- [ ] **Step 2: 자료를 넣는다**(`imstargg-backend` 에서)

```bash
docker run -d --name percentile-measure-pg -e POSTGRES_PASSWORD=measure -e POSTGRES_DB=measure -p 15432:5432 postgres:18.3
for f in infrastructure/db-core/src/main/resources/db/migration/V261211__create_collection_player_snapshot.sql \
         infrastructure/db-core/src/main/resources/db/migration/V261211a__create_player_percentile_value.sql \
         core/core-batch/src/test/resources/measure/player-percentile-measure-distribution.sql; do
  docker exec -i percentile-measure-pg psql -v ON_ERROR_STOP=1 -U postgres -d measure < "$f"
done
MEASURE_SEED_ROWS=3000000 env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureSeedDevelopTest*'
# 받은 시각을 기준 시각(2026-12-10 01:59:59.8 UTC) 앞 7일 안에 고르게 편다
docker exec -i percentile-measure-pg psql -U postgres -d measure -c \
  "update player_percentile_value set received_at = timestamptz '2026-12-10 01:00:00+00' - (collection_player_id % 600000) * interval '1 second'"
```

- [ ] **Step 3: 잰다**

Run: `MEASURE_SEED_ROWS=3000000 env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureDevelopTest.한 흐름 - 가중해 세기*'`
Expected: 통과하고 `core/core-batch/build/measure/player-percentile-measure.log` 에 단계의 힙 · GC 줄이 있다. `build.gradle.kts` 의 `developTest` 에는 힙 설정이 없다. 재는 동안만 그 태스크에 `jvmArgs("-Xmx512m", "-XX:+UseSerialGC", "-XX:ActiveProcessorCount=1")` 를 더하고 끝나면 되돌린다(커밋하지 않는다). 로그의 최대 힙이 약 519MB 인지 본다.

- [ ] **Step 4: 적는다** — `player-percentile-measure.md` 끝에 "7. 가중해 세기의 힙(2026-12)" 절을 더해 잰 때 · 자료 · 산 힙 · GC 몫을 적는다. 시간은 운영의 값이 아니라고 적는다(고쳐 쓰기를 하지 않은 작은 테이블이다).

- [ ] **Step 5: 커밋** — `test(percentile): 가중해 세기의 힙을 운영 크기로 잰다`

---

### Task 7: 요약 로그와 경고

**Files:**
- Modify: `core/core-batch/src/main/kotlin/…/implement/percentile/PlayerPercentileSummary.kt`, `PlayerPercentileSummaryLogger.kt`
- Test: `PlayerPercentileSummaryTest`, `PlayerPercentileSummaryLoggerTest`

**Interfaces:**
- Produces: `fun PlayerPercentileSummary.lowSampleStrata(recount: PlayerPercentileRecountResult): Map<Int, Long>` — 트로피 창에서 가장 새 층을 뺀 층 가운데 표본이 1,000줄 미만인 것(층 → 표본 줄 수, 층 차례). 층의 범위는 `counts.trophyWeights.groups` 에서 얻는다. 표본이 0 인 층도 든다

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`갈래 여덟 줄을 차례로 낸다`를 `갈래 아홉 줄을 차례로 낸다`로 바꾼다. 가중치 1, `stratumCountElapsedMillis = 40` 에서 달라지는 줄은 둘이다.

```text
[playerPercentileJob] 다시 세기 … distributionValueCount=12 trophySampleCount=5 rankedSampleCount=2 minBrawlerSampleCount=1
[playerPercentileJob] 가중 trophyStrata=1 trophyGroups=1 trophyMinGroupSample=1 trophyMinWeight=1.00 trophyMaxWeight=1.00 rankedGroups=1 rankedMinGroupSample=1 rankedMinWeight=1.00 rankedMaxWeight=1.00 unweighted50000=40.0000 weighted50000=40.0000 unweighted100000=0.0000 weighted100000=0.0000 countElapsedMs=40
```

`가중` 줄은 `다시 세기` 바로 뒤다. 가중치는 소수 둘째 자리(반올림), 백분위는 `PlayerPercentile.rawOf` 그대로다. 묶음이 없거나 현재 시즌이 없으면 그 키의 값은 `-` 다. 더할 테스트:

- `가중한 백분위와 그대로 센 백분위를 함께 적는다`: 층 0(가중치 3)에 60,000 하나, 층 1(가중치 1)에 10,000 하나 → `unweighted50000=50.0000 weighted50000=75.0000`.
- `가장 새 층을 뺀 층의 표본이 1000줄 미만이면 낸다`: 층 0 에 999줄, 층 1 에 1,000줄, 층 2 에 5줄 → `mapOf(0 to 999L)`.
- `PlayerPercentileSummaryLoggerTest`: 위의 때 warn 한 줄 `[playerPercentileJob] 표본이 적은 층이 있다. 옛 계정을 거의 받지 못하고 있을 수 있다 - strata=0:999`, 없으면 warn 이 없다.

- [ ] **Step 2: 실패를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileSummary*'` · Expected: FAIL

- [ ] **Step 3: 구현한다** — `분위수` · `표기 흔들림` 은 초안(가중한 분포)에서, `경쟁전` · `경쟁전 창별` · `트로피 창별` 은 그대로 센 수에서 낸다. `경쟁전` 의 `participants` 는 `draft.ranked?.sampleCount` 다. `PlayerPercentileSummary` 의 KDoc 에 줄의 모양과 어느 줄이 가중한 값인지를 적는다.

- [ ] **Step 4: 통과를 본다** — 같은 명령, Expected: BUILD SUCCESSFUL

- [ ] **Step 5: 커밋** — `feat(percentile): 요약 로그에 가중치와 표본 수를 남긴다`

---

### Task 8: 스냅샷 수집이 표시를 가리지 않는다

**Files:**
- Modify: `core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/implement/collection/CollectionPlayerSnapshotCandidateReader.kt`, `…/application/collection/CollectionPlayerSnapshotRefreshService.kt`(KDoc 만)
- Test: `CollectionPlayerSnapshotCandidateReaderTest`

- [ ] **Step 1: 실패하는 테스트를 쓴다** — 표시 없는 줄을 거르던 테스트 넷(`표시 없는 줄은 후보가 아니다`, `표시된 줄과 표시 없는 줄이 섞이면 …`, `표시 없는 줄의 스냅샷은 조회하지 않는다`, `표시된 줄이 없으면 …`)을 지우고 하나를 더한다.

```kotlin
@Test
fun `통계 대상 표시를 가리지 않는다`() {
    // given
    collectionPlayerSnapshotRepository.save(
        aCollectionPlayerSnapshotEntity().withCollectionPlayerId(31L).withReceivedAt(receivedAt).build(),
    )
    val sut = sut(listOf(31L, 32L, 14L))

    // when
    val actual = sut.read(3)

    // then
    assertThat(actual.candidates.associate { it.collectionPlayerId to it.receivedAt })
        .isEqualTo(mapOf(31L to receivedAt, 32L to null, 14L to null))
}
```

- [ ] **Step 2: 실패를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionPlayerSnapshotCandidateReaderTest'` · Expected: 새 테스트 FAIL(후보가 14 하나뿐이다)

- [ ] **Step 3: 고친다** — `filter { it.statsTarget }` 을 뺀다. KDoc 에 "표시를 가리지 않는다. 백분위의 모집단은 풀 전체이고, 표시에 따라 받는 규칙이 다르면 표시가 켜진 계정이 창에 몰려 가중으로도 풀리지 않는다"를 적는다. 서비스의 KDoc 에서 "표시된"을 지운다. 비율의 처음 값 0.87 은 둔다.

- [ ] **Step 4: 통과를 본다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*collection*'` · Expected: BUILD SUCCESSFUL(통계 수집과 전체 수집의 테스트가 그대로 통과한다)

- [ ] **Step 5: 커밋** — `feat(collection): 스냅샷 수집이 통계 대상 표시를 가리지 않는다`

---

### Task 9: 운영 문서 · 도메인 정의 · 결정 기록

**Files:**
- Modify: `imstargg-backend/docs/collection-full-battle.md`, `player-percentile.md`, `collection-player-snapshot.md`, `stats-battle-data-strategy.md`, `docs/superdomain/DOMAIN.md`(superdomain:domain 스킬로)
- Create: `docs/superdomain/adr/2026-12-22-percentile-whole-pool-weighted-by-registration.md`(superdomain:adr 스킬로)

- [ ] **Step 1: 전체 수집 문서에서 이제 틀린 기준을 지운다** — `collection-full-battle.md` 5절의 "스냅샷에 든 표시 없는 플레이어" 줄 · 설명 · SQL 을 지운다. 7절의 "이전 판으로 되돌리기"는 "표시를 모르는 판(core-worker 1.4.0 · core-batch 1.7.0 과 그 앞)으로는 되돌리지 않는다. 스냅샷과 백분위 값에 표시 없는 플레이어가 있다"로 줄인다. 전체 수집만 끄는 절차는 남긴다. `stats-battle-data-strategy.md` 11.1 의 표와 11.6 의 되돌리기도 같게 고친다.

- [ ] **Step 2: 백분위 운영 문서를 고친다** — `player-percentile.md` 의 모집단 문단(풀 전체의 유효 계정), 1절의 로그 줄과 키(Task 7), 표시 흔들림 · 분위수가 가중한 값이라는 것, warn 의 뜻과 다음 행동(신규 등록과 호출 수를 견주고, 호출을 늘릴지 받는 차례를 바꿀지 사용자가 정한다), 7절의 하한(표본의 계정 수). 4절의 총 트로피 SQL 은 아래로 바꾼다. 층의 표본이 모두 100줄 이상일 때만 맞는다.

```sql
with g as (
    select player_percentile_generation_id as generation_id, reference_at,
           reference_at - make_interval(hours => trophy_window_hours) as window_from
    from player_percentile_generation
    order by reference_at desc, player_percentile_generation_id desc
    limit 1
),
sample as (
    select v.collection_player_id / 500000 as stratum, count(*) as sample_rows
    from player_percentile_value v, g
    where v.received_at > g.window_from and v.received_at <= g.reference_at
    group by 1
),
pool as (
    select stats_player_id / 500000 as stratum, count(*) as pool_rows from stats_player group by 1
),
weight as (
    select stratum, coalesce(sample_rows, 0) as sample_rows, pool_rows::float8 / nullif(sample_rows, 0) as weight
    from pool left join sample using (stratum)
),
counted as (
    select count(*) as sample_count, round(sum(w.weight)) as denominator,
           round(sum(w.weight) filter (where v.trophies >= 50000)) as at_or_above_50000,
           round(sum(w.weight) filter (where v.trophies >= 100000)) as at_or_above_100000,
           round(sum(w.weight) filter (where v.trophies >= 150000)) as at_or_above_150000
    from player_percentile_value v
    join g on v.received_at > g.window_from and v.received_at <= g.reference_at
    join weight w on w.stratum = v.collection_player_id / 500000
    where v.result = 'FOUND'
      and not (coalesce(v.trophies, 0) = 0 and coalesce(v.highest_trophies, 0) = 0 and coalesce(v.exp_level, 0) = 1
               and coalesce(v.brawler_count, 0) = 1 and coalesce(v.victories_3vs3, 0) = 0
               and coalesce(v.victories_solo, 0) = 0 and coalesce(v.victories_duo, 0) = 0)
),
stored as (
    select d.sample_count, d.denominator,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 50000) as at_or_above_50000,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 100000) as at_or_above_100000,
           (select sum(e.value::bigint) from jsonb_each_text(d.counts) e where e.key::int >= 150000) as at_or_above_150000
    from player_percentile_distribution d join g on d.player_percentile_generation_id = g.generation_id
    where d.metric = 'TROPHY'
)
select (select min(sample_rows) from weight) as min_sample_rows, 'counted' as source, counted.* from counted
union all
select null, 'stored', stored.* from stored;
```

등록 잡(09:00 KST)이 풀에 줄을 넣는 동안 돌리면 풀의 수가 세대 때와 달라 어긋난다고 함께 적는다. 경쟁전의 견줌 SQL 은 `sample_count` 와 견주게만 고친다.

- [ ] **Step 3: 스냅샷 문서를 고친다** — 대상(풀 전체), 채워진 몫의 SQL 에서 `where statistics_target` 을 뺀다, 한 바퀴의 식(풀의 줄 수), `candidates ÷ candidateIds` 의 평소 값(2026-12-22 의 풀에서 0.89), "표시" 문단.

- [ ] **Step 4: 도메인 정의를 고친다** — brawlstars: 통계 대상 표시는 "수집 전투를 모으는 전투 수집이 고르는 플레이어"이고, 스냅샷 수집은 표시를 가리지 않는다. statistics: 백분위의 모집단은 수집 대상 플레이어 전체의 유효 계정이고 등록 시기로 가중한다, 분모는 가중한 계정 수다, 표본의 계정 수가 1,000 미만이면 내지 않는다. 관계 표의 statistics → brawlstars 에 "수집 대상 플레이어의 줄 수를 읽어 백분위를 가중한다"를 더한다.

- [ ] **Step 5: 결정 기록을 쓴다** — 결정 셋: ① 백분위의 모집단을 풀 전체로 두고 스냅샷 수집이 표시를 가리지 않는다(사용자, 2026-12-22) ② 풀 ID 층으로 가중한다 ③ 하한을 표본의 계정 수로 따진다. 버린 안과 비용은 설계 2.2 · 2.3 · 7장에서 옮긴다. `2026-12-14-full-battle-sample-apart-from-stats-source.md` 의 2와 6, `2026-12-12-player-percentile-recount-from-value-table.md` 의 6에 "바뀜(2026-12-22)" 한 줄과 링크를 단다.

- [ ] **Step 6: 남은 말을 찾는다** — Run: `grep -rnE "표시된 (줄|플레이어)|표시 없는" imstargg-backend/docs docs/superdomain/DOMAIN.md` · Expected: 남은 줄이 모두 통계 수집 · 보유 통계 · 등록 잡에 관한 것이다

- [ ] **Step 7: 전체 검사를 돌린다** — Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck test` · Expected: BUILD SUCCESSFUL

- [ ] **Step 8: 커밋** — `docs(percentile): 백분위의 모집단과 가중을 운영 문서와 결정 기록에 적는다`

---

## 구현 뒤 (사용자 승인이 필요한 단계)

1. `develop` 으로 PR(`Refs #<이슈>`). 병합 뒤 release-management 스킬로 core-api · core-batch · core-worker 의 버전과 `main` PR 을 준비한다.
2. 운영 DB 에 `V261223__add_player_percentile_distribution_sample_count.sql` 을 적용한다.
3. **core-api → core-batch → core-worker** 차례로 같은 날 배포한다. 배치보다 워커를 먼저 내지 않는다.
4. 확인한다.

| 때 | 볼 것 | 기대 |
|---|---|---|
| 배치의 첫 세대 | Task 9 의 SQL | `min_sample_rows` ≥ 100, 두 줄의 차이가 값마다 1 이하 |
| 배치의 첫 세대 | `가중` 줄 | `weighted50000` 이 48.3 안팎(2026-12-22 의 값으로 미리 셈. B 가 늘면 더 낮다), `countElapsedMs` 가 10초 안 |
| 배치의 첫 세대 | `다시 세기` 의 `elapsedMs` | 앞 실행들보다 30초 넘게 늘지 않는다(2026-12-22 에 기준 시각에서 세대 저장까지 585~611초였다) |
| 워커 배포 뒤 이틀 | `weighted50000` | 0.5%p 안팎 더 내려가 자리를 잡는다 |
| 7일 | warn `표본이 적은 층이 있다` | 없다 |

되돌리기는 설계 6장을 따른다. 배치를 되돌리면 워커도, core-api 를 되돌리면 배치도 함께 되돌린다.
