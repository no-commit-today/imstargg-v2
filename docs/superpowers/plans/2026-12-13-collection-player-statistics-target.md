# 수집 대상 플레이어의 통계 대상 표시 (계획 A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 풀(수집 대상 플레이어)에 통계 대상 표시를 더하고, 통계 수집 · 스냅샷 수집 · 등록 잡 · 아이템 보유 통계가 표시를 따르게 한다. 이 계획이 끝나도 수집되는 전투와 스냅샷의 대상은 바뀌지 않는다(모든 줄이 표시된 채 시작한다).

**Architecture:** 풀 테이블에 불리언 열 하나를 더한다. 워커의 세 수집이 함께 쓰는 후보 읽기(ID 를 무작위로 뽑아 정확히 일치하는 줄만 읽는다)를 하나 두고, 수집마다 자기 조건으로 거른다. 조건에 맞는 비율은 수집마다 따로 추정해 뽑는 ID 의 수를 맞춘다. 통계 수집에 5분 요약 로그를 새로 만든다. 등록 잡은 인자 날짜와 그 7일 전을 읽고 표시를 켠다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Data JPA(Hibernate 7.4), Spring Batch 6, QueryDSL, JUnit Jupiter · mockk · springmockk · AssertJ, Gradle, `architecture-test`

**Spec:** `docs/superpowers/specs/2026-12-13-collection-battle-full-design.md` (결정 5 · 8 · 20 ~ 24, 2.3, 3.3, 4.2 ~ 4.5, 5.1 · 5.2, 6.1 · 6.3, 7장의 뽑기 · 표시와 404 · 등록 잡 · 보유 통계 줄). 설계의 "표시"가 이 계획의 `statsTarget` 이다

**짝이 되는 계획:** `docs/superpowers/plans/2026-12-13-collection-full-battle.md` (계획 B, 전체 수집 전투). 계획 B 는 이 계획의 Task 2(후보 읽기 · 비율)와 Task 5(등록 잡의 쓰기)를 쓴다. 이 계획이 먼저 운영에 반영되고 7일을 본 뒤(설계 5.2)에 계획 B 를 배포한다.

**실행할 브랜치:** 설계 문서 · 용어 사전의 새 행 · 이 계획은 워크트리 `tetra` 에 커밋되지 않은 채 있다. `develop` 의 끝에서 `feature/collection-player-statistics-target` 을 따고, 그 셋을 첫 커밋으로 얹은 뒤 실행한다(어느 브랜치에 커밋할지는 사용자가 정한다).

## Global Constraints

- 모든 명령은 `imstargg-backend` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …` 로 돌린다(셸의 프로필 변수가 테스트를 깨뜨린다). 같은 워크트리에서 Gradle 을 둘 이상 동시에 돌리지 않는다.
- 태스크마다 커밋 전에 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck` 를 돌린다.
- 구조 검사(`:architecture-test:test`)의 고정 목록을 늘리지 않는다. 새 문자열 SQL 파일, QueryDSL 쓰기(update · delete)를 만들지 않는다. JPQL(`@Query`)을 쓰지 않는다.
- DB 전용 문장(`on conflict` 등)을 쓰지 않는다. 테스트 DB 는 H2(MODE=PostgreSQL)이고 스키마는 엔티티에서 만들어진다. `schema.sql` 과 마이그레이션은 테스트가 지나지 않는다.
- 값 규칙은 DB 체크 제약이 아니라 엔티티 · 값 클래스의 `init` `require` 로 지킨다.
- 테스트 클래스에 `@Tag("context")` 를 적지 않는다(베이스 클래스가 이미 갖고 있다).
- 파일 하나에 클래스 하나(`imstargg-backend/AGENTS.md`). 아래 Interfaces 의 코드 블록에 클래스가 여럿 보여도 파일은 클래스마다 따로다.
- `domain` 패키지의 클래스는 `implement` 와 db-core 의 타입을 import 하지 못한다(구조 검사의 `DOMAIN_PURITY`). 셈(`…Tally`)과 비율은 수(`Int`)만 받는다.
- 컴파일 확인은 테스트 소스까지 한다: `./gradlew compileTestKotlin`(`build -x test` 는 테스트 소스의 깨진 호출을 잡지 못한다).
- 이름: 컬럼은 `statistics_target`, 코드의 필드는 `statsTarget`. 표를 켜는 메서드는 `markStatsTarget()`. 새 이름을 짓기 전에 `docs/superglossary/glossary.md` 를 읽는다. 후보는 candidate, 대상은 target, 셈은 tally, 요약은 summary, 여유는 margin, 상한은 cap, 모자람은 shortage, 비율은 ratio 가 아니라 **rate** 다. `draw`(무승부)를 뽑기의 뜻으로 쓰지 않는다. `lookback` 은 기존 코드(`PartitionRetentionLookbackTest`)의 관례를 따른다.
- 통계 수집의 필터, 저장, 호출량(`interval` 600ms, `player-count` 5, `concurrency` 3)을 바꾸지 않는다.
- 스냅샷 수집은 상태(`status`)를 가리지 않는다. 통계 수집은 `ACTIVE` 만 뽑는다. 둘 다 표시된 줄만 쓴다.
- 통계 수집은 하나뿐인 스케줄 스레드에서 돈다. 뽑기는 **끝이 정해져 있어야 한다**: 한 틱에 후보 읽기는 3번까지다.
- 커밋 메시지는 Conventional Commits, 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. `--amend` 하지 않는다.

## 이름표

| 설계 문서의 말 | 쓰는 이름 |
|---|---|
| 표시 | 컬럼 `statistics_target`, `CollectionPlayerEntity.statsTarget`, `markStatsTarget()` |
| 뽑기(ID 를 무작위로 골라 정확히 일치) | `CollectionPlayerCandidateReader.read(idCount)`, 결과 `CollectionPlayerCandidates`. 사전의 `draw` 는 무승부라 쓰지 않는다 |
| 조건에 맞는 플레이어(대상)를 채우기 | `CollectionPlayerTargetReader.read(neededCount, rate, isTarget)`, 결과 `CollectionPlayerTargets` |
| 모자란 틱 | `shortageTicks`(사전에 '모자람 shortage' 등록) |
| 조건에 맞은 비율의 추정 | `CollectionPlayerCandidateRate` |
| 통계 수집의 요약 로그 | `CollectionBattleAccumulationTally`, `…TallySnapshot`, 설정 `app.schedule.collection-battle.summary-interval` |
| 등록 잡의 `d−7` | `LOOKBACK_DAYS = 7`, 스텝 이름 끝 `LookbackStep` |

## 이 계획이 정한 숫자 (설계 11장이 맡긴 것)

| 무엇 | 값 | 까닭 |
|---|---|---|
| 한 틱의 후보 읽기 횟수 상한 | 3 (처음 1 + 다시 뽑기 2) | 읽기 한 번이 인터넷 너머 DB 왕복 2번(최대 ID, ID 목록)이다. 지금은 틱마다 6번 왕복한다 |
| 통계 수집의 여유 배수 | 2.0 | 비율 0.85 에서 5명에 12개(모자랄 확률 0.01% 아래), 0.5 에서 20개(0.59%)이고 나머지는 다시 뽑기가 메운다 |
| 스냅샷 수집이 고르는 ID 의 수 | `ceil(player-count × candidate-multiplier × 0.87 ÷ 비율)`, 비율의 처음 값 0.87 | 설계 4.3: 쓸 수 있는 후보가 **지금과 같은 수**(ID 50개에 평균 43.5)가 되게. 첫날 고르는 ID 는 51개다(지금 50개). 50으로 올리는 안은 받지 않은 계정을 먼저 고르는 경쟁을 약 15% 바꿔 고르지 않았다 |
| 한 번에 고르는 ID 의 상한 | 틱에 필요한 수의 40배(통계 수집 200). 스냅샷은 500 | 바닥 비율 0.05 에서 여유 2.0 을 지키려면 `5 / 0.05 × 2.0 = 200` 이다. 20배면 여유가 1.0 으로 줄어 비율 0.05 에서 모자란 틱이 7 ~ 8% 가 된다(4차 검토의 계산) |
| 다시 읽을 때 쓰는 비율 | 추정값과 **이 틱에서 본 비율** 가운데 작은 쪽 | 파드가 막 떴을 때 추정값은 0.85 인데 실제가 0.2 면, 추정값만 쓰는 첫 틱들의 약 45% 가 모자란 채 끝난다(4차 검토의 계산). 평활 0.05 는 따라가는 데 수십 틱이 걸린다 |
| 비율의 처음 값 · 하한 · 평활 | 0.85 · 0.05 · 지수 평활 0.05 | 2026-12-13 의 풀: 줄 1,227.8만 / 최대 ID 1,411.9만 = 0.87, 그 가운데 `ACTIVE` 0.85. 파드가 막 떴을 때 이 값으로 시작한다 |

## Review Focus

1. **풀이 비었거나 조건에 맞는 줄이 하나도 없다.** 뽑기가 3번 안에 끝나고 틱이 예외 없이 끝나야 한다(스케줄 스레드가 멈추면 워커의 모든 스케줄이 멈춘다). → Task 2(대상 읽기)와 Task 3 의 테스트.
2. **404 처리와 표시 켜기가 같은 줄을 동시에 고친다.** 어느 쪽이 먼저 커밋해도 "표시됨 + 전투 기록 없음"이어야 한다. 차례로 부르는 테스트는 지금 코드로도 통과하므로, 두 트랜잭션이 같은 옛 상태를 읽은 뒤 엇갈려 커밋하게 짠다. → Task 1.
3. **표시 없는 줄이 스냅샷 후보에 든다.** 계획 B 가 표시 없는 줄을 넣기 시작하면 백분위의 분모가 바뀐다. 이 계획에서는 표시 없는 줄이 없으므로 테스트로만 드러난다. → Task 4.
4. **등록 잡을 같은 날짜로 두 번 돌린다.** 운영은 실행마다 새 프로세스라 막히지 않는다. 두 번째 실행이 줄을 더 만들거나 표시를 끄면 안 된다. → Task 5 의 쓰기 테스트.
5. **등록된 플레이어의 태그가 풀에는 있지만 표시가 없다.** 보유 통계에 세면 안 된다. → Task 6.

---

### Task 1: 표시 열과 엔티티 (db-core)

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql` (`stats_player` 블록)
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261213__add_stats_player_statistics_target.sql`
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/CollectionPlayerEntity.kt`
- Modify: `imstargg-backend/infrastructure/db-core/src/testFixtures/kotlin/com/imstargg/infrastructure/db/core/test/fixture/CollectionPlayerEntityFixture.kt`
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/brawlstars/implement/collection/CollectionPlayerSyncJobItemWriter.kt` (생성자 호출만. 동작은 Task 5)
- Modify (생성자 호출만, `statsTarget = true`): core-batch 테스트의 `support/querydsl/KeysetItemReaderTest.kt`, `support/querydsl/KeysetPagesTest.kt`, `statistics/implement/ownership/BrawlerItemOwnershipStatsReaderTest.kt`. 이 태스크에서 Task 6 의 단언은 바꾸지 않는다
- Test: `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/CollectionPlayerEntityColumnWriteTest.kt`

**Interfaces:**
- Produces:
  - `CollectionPlayerEntity(brawlStarsTag: String, statsTarget: Boolean)` — `statsTarget` 은 **기본값 없는** 생성자 인자다. 넣는 쪽이 늘 밝혀 적는다(설계 3.3: 열의 기본값에 기대지 않는다).
  - `var statsTarget: Boolean` (`protected set`), `fun markStatsTarget()` — 참으로만 바꾼다. 끄는 메서드는 없다(결정 21).
  - `CollectionPlayerEntity.from(teamPlayer)` 는 지운다(운영 코드에 부르는 곳이 없으면). 있으면 `statsTarget = true` 로 고친다.
  - `CollectionPlayerEntityFixture.withStatsTarget(value: Boolean)` — 기본값 `true`.
  - 엔티티에 `@DynamicUpdate`(`org.hibernate.annotations`). 바뀐 열만 UPDATE 에 실린다.

- `@DynamicUpdate` 는 **영속 상태의 엔티티**를 고칠 때만 바뀐 열만 쓴다. 분리된 엔티티를 `save` · `merge` 하면 모든 열이 다시 쓰인다. 그렇게 쓰는 곳을 만들지 않는다고 KDoc 에 적는다.
- 테스트는 결과 값뿐 아니라 **실제 UPDATE 에 실린 열**도 본다(db-core 테스트의 `SelectCapturingStatementInspector` 와 같은 방식으로 문장을 잡는다): 상태를 바꾸면 `status` 와 `updated_at` 만, 표시를 켜면 `statistics_target` 과 `updated_at` 만.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`CollectionPlayerEntityColumnWriteTest : DbCoreContextTest()`. `@DataJpaTest` 는 테스트를 트랜잭션으로 감싸므로 클래스에 `@Transactional(propagation = Propagation.NOT_SUPPORTED)` 를 달고, `TransactionTemplate`(전파 `REQUIRES_NEW`)으로 트랜잭션을 직접 연다. `@AfterEach` 에서 `collectionPlayerRepository.deleteAllInBatch()`.

```kotlin
@Test
fun `404 처리가 옛 상태를 읽은 뒤 표시가 켜져도 표시를 되돌리지 않는다`() {
    val id = tx { repository.save(CollectionPlayerEntity("#A", statsTarget = false)).id!! }

    tx {
        val stale = repository.findById(id).get()          // statsTarget=false, ACTIVE 를 읽는다
        tx { repository.findById(id).get().markStatsTarget() } // 다른 트랜잭션이 표시를 켜고 커밋한다
        stale.markBattleLogUnavailable()                    // 옛 상태 위에서 상태만 바꾼다
    }

    val saved = tx { repository.findById(id).get() }
    assertThat(saved.statsTarget).isTrue()
    assertThat(saved.status).isEqualTo(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
}

@Test
fun `표시 켜기가 옛 상태를 읽은 뒤 404 처리가 끝나도 상태를 되돌리지 않는다`() {
    // 위와 대칭: 바깥이 markStatsTarget, 안쪽이 markBattleLogUnavailable. 단언은 같다
}

@Test
fun `표시를 켜면 수정 시각이 바뀐다`() { /* updatedAt 이 저장 때보다 뒤 */ }
```

- [ ] **Step 2: 돌려서 실패를 본다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests "*CollectionPlayerEntityColumnWriteTest"`
Expected: 컴파일 실패(`statsTarget` 없음). 필드만 더하고 `@DynamicUpdate` 없이 돌리면 앞의 두 테스트가 FAIL 한다(모든 열을 다시 써서 서로를 덮는다). 이 실패를 한 번 눈으로 확인한다.

- [ ] **Step 3: 스키마와 마이그레이션**

`schema.sql` 의 `stats_player` 에 `statistics_target boolean not null default true` 를 `status` 다음 줄에 더한다. 마이그레이션은 한 문장이다(PostgreSQL 은 상수 기본값의 열 추가에 테이블을 다시 쓰지 않는다):

```sql
-- 풀의 통계 대상 표시. 기존 줄은 모두 참으로 시작한다(설계 2026-12-13 결정 21).
-- 기본값 참은 지우지 않는다: 계획 A 를 되돌렸을 때 옛 등록 잡이 넣는 줄이 표시된 줄이 된다(설계 6.1).
alter table stats_player add column if not exists statistics_target boolean not null default true;
```

- [ ] **Step 4: 엔티티 · 픽스처 · 호출처를 고친다**

`@DynamicUpdate` 를 달고 KDoc 에 까닭을 한 줄로 적는다("워커의 404 처리와 배치의 표시 켜기가 서로의 열을 다시 쓰지 않게"). 생성자 호출처는 `grep -rn "CollectionPlayerEntity(" imstargg-backend --include="*.kt"` 로 모두 찾는다. `CollectionPlayerSyncJobItemWriter` 는 `statsTarget = true` 로만 맞춘다.

- [ ] **Step 5: 통과를 본다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests "*CollectionPlayerEntityColumnWriteTest" && env -u SPRING_PROFILES_ACTIVE ./gradlew compileTestKotlin`
Expected: PASS, 운영 · 테스트 소스 모두 컴파일 성공.

- [ ] **Step 6: 로컬 PostgreSQL 18 에 마이그레이션을 적용해 본다**

로컬 컨테이너의 `stats_player` 에 줄을 몇 개 넣고 마이그레이션을 돌린 뒤 `select statistics_target, count(*) from stats_player group by 1` 이 `t` 한 줄인지 본다. 두 번 돌려도 실패하지 않는지 본다. 운영 DB 에는 적용하지 않는다(사람이 한다. 설계 6.1 의 차례 1).

- [ ] **Step 7: 커밋** — `feat(db-core): 수집 대상 플레이어에 통계 대상 표시를 더한다`

---

### Task 2: 후보 읽기 · 비율 추정 · 대상 읽기 (core-worker)

**Files:**
- Create (모두 `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/`): `implement/collection/CollectionPlayerCandidateReader.kt`, `implement/collection/CollectionPlayerCandidates.kt`, `implement/collection/CollectionPlayerTargetReader.kt`, `implement/collection/CollectionPlayerTargets.kt`, `domain/collection/CollectionPlayerCandidateRate.kt`
- Test: 같은 경로의 `src/test` 에 `CollectionPlayerCandidateReaderTest.kt`(컨텍스트), `CollectionPlayerTargetReaderTest.kt`(단위, 후보 읽기를 mockk), `CollectionPlayerCandidateRateTest.kt`(단위)

**Interfaces:**
- Produces:

```kotlin
/** 풀에서 ID 를 무작위로 골라 정확히 일치하는 줄만 읽는다. 조건(표시 · 상태)은 걸지 않는다. */
@Component
class CollectionPlayerCandidateReader(
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val random: Random,
) {
    /** ID 를 [idCount] 번 고른다. 같은 ID 가 두 번 나오면 한 번으로 친다. 풀이 비었으면 idCount 0. */
    fun read(idCount: Int): CollectionPlayerCandidates
}

/** @property idCount 고른 ID 의 수(중복을 뺀 뒤) @property players 그 가운데 줄이 있던 것. ID 로 놓은 뒤 random 으로 섞은 차례 */
data class CollectionPlayerCandidates(val idCount: Int, val players: List<CollectionPlayerEntity>)

/** 고른 ID 가운데 조건에 맞은 몫의 추정. 스레드에 안전하다. 요약 로그의 셈과 따로다(셈은 5분마다 0 이 된다). */
class CollectionPlayerCandidateRate(initial: Double = 0.85) {
    fun record(idCount: Int, targetCount: Int)             // idCount 가 0 이면 아무것도 하지 않는다
    fun idCountFor(neededCount: Int, margin: Double, cap: Int): Int
    val value: Double
}

/**
 * 조건에 맞는 플레이어를 [neededCount] 명 채우려 한다. 후보 읽기는 [MAX_READ_COUNT] 번까지만 한다 —
 * 통계 수집은 하나뿐인 스케줄 스레드에서 돌아, 끝없이 다시 읽으면 워커의 모든 스케줄이 멈춘다.
 */
@Component
class CollectionPlayerTargetReader(private val candidateReader: CollectionPlayerCandidateReader) {
    fun read(
        neededCount: Int,
        rate: CollectionPlayerCandidateRate,
        isTarget: (CollectionPlayerEntity) -> Boolean,
    ): CollectionPlayerTargets

    companion object {
        const val MAX_READ_COUNT = 3
        const val MARGIN = 2.0
        const val ID_COUNT_CAP_MULTIPLIER = 40
    }
}

/** @property players 조건에 맞은 플레이어(많아야 neededCount, ID 중복 없음) @property idCount · candidateCount · targetCount 읽기들의 합(고른 ID, 줄이 있던 것, 조건에 맞은 것) */
data class CollectionPlayerTargets(
    val players: List<CollectionPlayerEntity>,
    val idCount: Int,
    val candidateCount: Int,
    val targetCount: Int,
    val readCount: Int,          // 후보 읽기를 몇 번 했는지(1 ~ 3)
)
```

- `record`: `value = value × 0.95 + (targetCount / idCount) × 0.05`, 그 뒤 `[0.05, 1.0]` 으로 자른다.
- `idCountFor`: `ceil(neededCount / value × margin)` 을 `[neededCount, cap]` 으로 자른다. `neededCount ≤ 0` 이면 0.
- 후보 읽기는 지금의 `CollectionPlayerSnapshotCandidateReader.read` 의 앞 절반(최대 ID → 무작위 ID 집합 → `findAllById` → ID 정렬 → `shuffled(random)`)과 같다.
- 대상 읽기의 한 번: 남은 수 `needed` 에 대해 ID 를 `ceil(needed ÷ r × MARGIN)` 개(`[needed, neededCount × ID_COUNT_CAP_MULTIPLIER]` 로 자른다) 고른다. `r` 은 첫 읽기에서는 `rate.value`, 다시 읽을 때는 `min(rate.value, 이 틱에서 지금까지 맞은 수 ÷ 고른 ID 수)` 이고 하한은 0.05 다 → `isTarget` 으로 거름 → `rate.record(idCount, 거른 수)`(자르기 전의 맞은 수) → 아직 고르지 않은 ID 만 `needed` 명까지 더한다. `needed` 가 0 이 되거나 3번 읽으면 끝낸다.
- 하한 0.05 와 여유 2.0 에서 식의 최댓값은 남은 수의 40배다. 상한(`neededCount × ID_COUNT_CAP_MULTIPLIER`)은 그보다 작아지지 않는 안전판이다.
- 비율은 통계 수집의 스케줄 스레드와 다른 수집의 실행기가 따로 쓰지만 인스턴스가 수집마다 하나라 다투지 않는다. 그래도 `record` 는 원자적으로 고친다(읽고 쓰는 사이에 다른 기록이 끼어도 값이 깨지지 않게). 나눗셈은 실수로 한다(`targetCount.toDouble() / idCount`).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`CollectionPlayerCandidateRateTest`:

```kotlin
@Test fun `처음 값 0_85 에서 다섯에 여유 2배면 ID 를 12개 고른다`() {
    assertThat(CollectionPlayerCandidateRate().idCountFor(neededCount = 5, margin = 2.0, cap = 200)).isEqualTo(12)
}
@Test fun `비율이 내려가면 고르는 수가 는다`() {
    val rate = CollectionPlayerCandidateRate()
    repeat(200) { rate.record(idCount = 20, targetCount = 10) }      // 0.5 로 모인다
    assertThat(rate.value).isCloseTo(0.5, within(0.01))
    assertThat(rate.idCountFor(5, 2.0, 200)).isEqualTo(20)
}
@Test fun `하나도 맞지 않아도 하한 아래로 내려가지 않고 상한을 넘지 않는다`() {
    val rate = CollectionPlayerCandidateRate()
    repeat(500) { rate.record(20, 0) }
    assertThat(rate.value).isEqualTo(0.05)
    assertThat(rate.idCountFor(5, 2.0, 200)).isEqualTo(200)
}
@Test fun `고른 것이 없으면 값을 바꾸지 않는다`() { /* record(0, 0) 뒤 value == 0.85 */ }
@Test fun `필요한 수보다 적게 고르지 않는다`() { /* 비율 1.0, margin 0.5 여도 neededCount */ }
```

`CollectionPlayerCandidateReaderTest : CoreWorkerContextTest()` — 지금의 `CollectionPlayerSnapshotCandidateReaderTest` 의 준비(`TRUNCATE TABLE stats_player RESTART IDENTITY`, 주입한 `Random`)를 그대로 따른다:

```kotlin
@Test fun `고른 ID 와 정확히 일치하는 줄만 준다`()         // ID 1·3 만 있고 2·3 을 고르면 players 는 3 하나, idCount 2
@Test fun `빈 구간 뒤의 줄을 대신 주지 않는다`()           // ID 1·10 만 있고 5 를 고르면 players 가 비어 있다
@Test fun `같은 ID 를 두 번 고르면 한 번으로 친다`()       // idCount 1
@Test fun `풀이 비었으면 고른 것도 없다`()                 // idCount 0, players 빈 목록
@Test fun `표시와 상태를 가리지 않고 준다`()               // statsTarget=false, BATTLE_LOG_UNAVAILABLE 줄도 온다
@Test fun `ID 차례가 아니라 주입한 Random 으로 섞은 차례로 준다`()
```

`CollectionPlayerTargetReaderTest`:

```kotlin
@Test fun `조건에 맞지 않는 줄은 주지 않는다`()
@Test fun `모자라면 두 번까지 다시 읽어 채운다`()                 // 첫 읽기가 2명, 둘째가 3명 → players 5, 후보 읽기 2번
@Test fun `세 번 읽고도 모자라면 모자란 채 돌려준다`()            // 후보 읽기 정확히 3번, players 는 받은 만큼
@Test fun `풀이 비었으면 세 번 읽고 빈 목록을 준다`()             // idCount 0 만 돌려주는 후보 읽기. 예외 없음
@Test fun `조건에 맞는 줄이 하나도 없어도 세 번 읽고 끝난다`()
@Test fun `같은 플레이어가 두 읽기에 나와도 한 번만 준다`()
@Test fun `필요한 수를 넘겨 주지 않는다`()                        // 한 읽기에 8명이 맞아도 5명
@Test fun `읽기마다 고른 수와 맞은 수를 비율에 적는다`()           // rate.value 가 읽기 뒤에 바뀐다
@Test fun `추정값이 실제보다 높아도 다시 읽을 때는 이 틱에서 본 비율로 고른다`() // 추정 0.85, 첫 읽기 12개에 2명 → 둘째 읽기의 idCount 는 ceil(3 ÷ (2/12) × 2.0) = 36
@Test fun `읽은 횟수를 돌려준다`()                                 // 한 번에 찼으면 1, 두 번 읽었으면 2
@Test fun `고른 ID 와 줄이 있던 수와 맞은 수는 읽기들의 합이다`()
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-worker:test --tests "*CollectionPlayerCandidate*" --tests "*CollectionPlayerTargetReaderTest"` → 컴파일 실패
- [ ] **Step 3: 다섯 파일을 만든다**
- [ ] **Step 4: 통과를 본다** — 같은 명령 → PASS
- [ ] **Step 5: 커밋** — `feat(worker): 풀에서 후보를 정확 일치로 읽고 조건에 맞는 플레이어를 정해진 횟수 안에 채운다`

---

### Task 3: 통계 수집 — 표시된 풀에서 뽑기와 요약 로그 (core-worker)

**Files:**
- Modify: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/application/collection/CollectionBattleAccumulationService.kt`
- Modify: `…/implement/collection/CollectionBattleScheduleProperties.kt` (`summaryInterval: Duration = Duration.ofMinutes(5)`)
- Modify: `…/schedule/collection/CollectionBattleAccumulationScheduler.kt` (`logSummary()` 스케줄)
- Modify: `…/implement/collection/CollectionBattleAggregateApplier.kt`, `CollectionBattleRetryableAggregator.kt`, `CollectionBattleAggregator.kt` (넣은 전투 수를 돌려준다)
- Create: `…/domain/collection/CollectionBattleAccumulationTally.kt`, `CollectionBattleAccumulationTallySnapshot.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/resources/application.yml` (기본 프로필의 `collection-battle` 에 `summary-interval: 5m`)
- Modify: `imstargg-backend/infrastructure/db-core/…/repository/CollectionPlayerJpaRepository.kt` (`findFirstByIdGreaterThanEqualAndStatusOrderByIdAsc` 삭제. 부르는 곳이 없어진다)
- Test: `CollectionBattleAccumulationServiceTest.kt`(고침), `CollectionBattleAccumulationTallyTest.kt`(새로), `CollectionBattleAggregateApplierTest.kt`(돌려주는 수 한 건)

**Interfaces:**
- Consumes: Task 2 의 `CollectionPlayerTargetReader.read(neededCount, rate, isTarget): CollectionPlayerTargets`, `CollectionPlayerCandidateRate`. Task 1 의 `statsTarget`.
- Produces:
  - `CollectionBattleAggregateApplier.apply(battles: List<Battle>): Int`, `CollectionBattleRetryableAggregator.aggregate(battles): Int`, `CollectionBattleAggregator.aggregate(battles): Int` — 새로 넣은 헤더 수(결과형 + 순위형). `asyncAggregate` 는 그대로 `Unit`.
  - `CollectionBattleAccumulationService.logSummary()` — 스냅샷 수집의 것과 같은 모양(셈을 비우고, 비어 있으면 남기지 않는다).
  - `CollectionBattleAccumulationTally` — 스냅샷 수집의 `CollectionPlayerSnapshotRefreshTally` 와 같은 구조(잠금 하나, `drain()`)다. 기록 메서드:

```kotlin
fun recordTick(idCount: Int, candidateCount: Int, targetCount: Int, readCount: Int, shortage: Boolean)   // 수만 받는다(domain 은 implement 의 타입을 import 하지 못한다)
fun recordMaintenanceTick()
fun recordRequest(outcome: Outcome, insertedBattleCount: Int = 0)
enum class Outcome { SUCCEEDED, NOT_FOUND, TOO_MANY_REQUESTS, UNDER_MAINTENANCE, FAILED }
```

  - 요약 로그 한 줄(키 이름은 고정한다. 설계 5.2 의 관문이 이 키로 계산한다):
    `[배틀 통계 축적] 요약 ticks= firstReadShortageTicks= shortageTicks= maintenanceTicks= requests= notFound= tooManyRequests= underMaintenance= failed= insertedBattles= candidateIds= candidatePlayers= targetPlayers= targetRate=`
    `targetRate` 는 `targetPlayers / candidateIds` 를 소수 둘째 자리로(분모 0 이면 `-`). `requests` 는 실제로 보낸 요청의 수다. `firstReadShortageTicks` 는 첫 읽기로 차지 않아 다시 읽은 틱(`readCount > 1`), `shortageTicks` 는 세 번 읽고도 모자란 틱이다. 앞의 것은 비율이 내려가면 뽑기가 멀쩡해도 는다(계산: 비율 0.5 에 0.59%, 0.2 에 1.85%). 설계 2.4 의 순번 열 전환 조건이 이 키를 본다.

**뽑기** (`findRandomPlayers` 를 갈아 끼운다): `targetReader.read(properties.playerCount, rate) { it.statsTarget && it.status == CollectionPlayerStatus.ACTIVE }` 를 한 번 부른다. 비율(`CollectionPlayerCandidateRate`)은 이 서비스가 하나 든다. 돌려받은 플레이어가 `playerCount` 보다 적으면 모자란 틱이다. 받은 만큼만 부르고, 하나도 없으면 호출 없이 끝낸다.

- 429 는 `BrawlStarsApiFailure.ResponseError` 가운데 상태 코드가 429 인 것이다. 분류기와 `BrawlStarsApiFailure` 는 고치지 않는다(다른 경로의 `when` 이 함께 바뀐다). 로그 문구는 지금 그대로 두고 셈만 가른다.
- 503 의 동작은 지금 그대로다(분류기가 점검을 등록하고 다음 틱부터 사전 확인이 막는다).
- 저장이 던지면(재시도 소진) `FAILED` 로 센다.

**기존 테스트의 사실**
- `CollectionBattleAccumulationServiceTest` 는 `CoreWorkerContextTest` 를 잇는 컨텍스트 테스트다. H2 의 `stats_player` 에 200줄을 넣고 **실제 뽑기**를 돌린다. 모킹한 것은 `@MockkBean(relaxUnitFun = true) collectionBattleAggregator` 하나다.
- `aggregate` 가 `Int` 를 돌려주게 되면 `relaxUnitFun` 이 답을 주지 않아 기존 테스트가 모두 실패한다. `@BeforeEach` 에 `every { collectionBattleAggregator.aggregate(any()) } returns 0` 을 둔다.
- 서비스는 싱글턴이고 셈을 든다. `@AfterEach` 에서 `sut.logSummary()` 로 비운다(안 그러면 앞 테스트의 수가 뒤 테스트의 요약에 섞인다).
- 이 컨텍스트 테스트는 실제 뽑기를 그대로 둔다(`targetReader` 를 모킹하지 않는다). 여기에는 "표시 없는 줄은 뽑지 않는다"(풀의 절반을 `statsTarget = false` 로 넣는다)와 "`accumulate` 뒤 `logSummary` 가 남긴 한 줄"(지금 테스트의 `ListAppender`)을 더한다.
- `targetReader` 를 mockk 로 쥐고 가르는 것(모자란 틱, 받은 플레이어가 없음, 결과별 셈)은 새 단위 테스트 클래스 `CollectionBattleAccumulationServiceTallyTest`(컨텍스트 없음, 의존을 모두 mockk)에 둔다. 스냅샷 수집의 `CollectionPlayerSnapshotRefreshServiceTest` 가 같은 모양이다.
- 스케줄러의 `logSummary()` 는 스냅샷 스케줄러처럼 예외를 삼키고 경고만 남긴다(스케줄 스레드가 하나다).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`CollectionBattleAccumulationTallyTest` — 기록한 수가 `drain()` 의 값과 같고, 비운 뒤 `isEmpty` 다.

`CollectionBattleAccumulationServiceTest` 에 더하고, 다시 읽기와 3번 상한은 Task 2 의 테스트가 고정한다. 아래는 두 테스트 클래스로 나눈다(바로 아래 "기존 테스트의 사실"):

```kotlin
@Test fun `표시되고 ACTIVE 인 것만 대상이라는 조건으로 뽑는다`()   // targetReader 에 넘긴 isTarget 에 네 조합(표시 · 상태)의 엔티티를 넣어 본다
@Test fun `받은 플레이어가 모자라면 받은 만큼만 부르고 모자란 틱으로 센다`()
@Test fun `받은 플레이어가 없으면 호출 없이 예외 없이 끝난다`()    // Review Focus 1. 풀이 빈 경우와 조건에 맞는 줄이 없는 경우
@Test fun `요약에 요청과 결과와 넣은 전투 수가 실린다`()           // 성공 3(넣은 전투 7) · 404 1 · 429 1 → requests=5 notFound=1 tooManyRequests=1 insertedBattles=7
@Test fun `요약에 고른 ID 와 맞은 수와 그 비율이 실린다`()
@Test fun `점검 중인 틱은 호출하지 않고 점검 틱으로 센다`()
@Test fun `모은 것이 없으면 요약을 남기지 않는다`()
```

로그 문구는 `logSummary()` 가 만든 문자열을 돌려주는 내부 함수(스냅샷 수집의 `summaryMessage` 와 같은 자리)를 테스트가 볼 수 있게 `internal` 로 두고 단언한다.

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-worker:test --tests "*CollectionBattleAccumulation*"` → FAIL
- [ ] **Step 3: 저장 쪽이 넣은 수를 돌려주게 고친다** (`apply` 의 `newRankBattles.size + newResultBattles.size`)
- [ ] **Step 4: 셈과 서비스 · 스케줄러 · 설정을 고친다.** 서비스의 `findRandomPlayers` 와 그 KDoc 은 지운다(연속 ID 를 읽지 않는다는 까닭은 새 읽기에도 맞으므로 새 읽기의 KDoc 으로 옮긴다)
- [ ] **Step 5: 통과를 본다** — `./gradlew :core:core-worker:test` → PASS (워커 전체. 스케줄 설정 테스트가 `summary-interval` 을 요구할 수 있다). 이어서 `./gradlew :architecture-test:test` → PASS (셈이 domain 에 있어 이 태스크에서 구조 검사를 본다)
- [ ] **Step 6: 커밋** — `feat(worker): 통계 수집이 표시된 풀에서 정확 일치로 뽑고 요약 로그를 남긴다`

---

### Task 4: 스냅샷 수집 — 표시된 플레이어만 (core-worker)

**Files:**
- Modify: `…/implement/collection/CollectionPlayerSnapshotCandidateReader.kt`
- Modify: `…/application/collection/CollectionPlayerSnapshotRefreshService.kt`
- Modify: `…/domain/collection/CollectionPlayerSnapshotRefreshTally.kt`, `CollectionPlayerSnapshotRefreshTallySnapshot.kt`
- Test: `CollectionPlayerSnapshotCandidateReaderTest.kt`, `CollectionPlayerSnapshotRefreshServiceTest.kt`, `CollectionPlayerSnapshotRefreshTallyTest.kt`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `CollectionPlayerSnapshotCandidateReader.read(idCount: Int): CollectionPlayerSnapshotCandidateRead` — `data class CollectionPlayerSnapshotCandidateRead(val idCount: Int, val candidates: List<CollectionPlayerSnapshotCandidate>)`. 후보는 **표시된 줄만**이다. 상태는 가리지 않는다. 읽기는 `CollectionPlayerCandidateReader` 에 맡기고, 스냅샷의 받은 시각 조회는 표시된 줄의 ID 로만 한다.
  - `CollectionPlayerSnapshotRefreshTally.recordCandidates(idCount: Int, candidateCount: Int, unfetchedCount: Int)`, 스냅샷 값에 `candidateIds`. 요약 로그에 `candidateIds=` 를 `candidates=` 앞에 더한다(다른 키는 그대로. `candidates` 는 이제 표시된 후보의 수다).
- 서비스: `CollectionPlayerCandidateRate(initial = 0.87)` 하나를 들고, 한 틱에 `read(rate.idCountFor(neededCount = ceil(playerCount × candidateMultiplier × CANDIDATE_BASELINE_RATE), margin = 1.0, cap = playerCount × candidateMultiplier × 10))` 을 **한 번** 부른다(다시 읽지 않는다. `CollectionPlayerTargetReader` 는 쓰지 않는다). `CANDIDATE_BASELINE_RATE = 0.87` 은 2026-12-13 의 풀에서 고른 ID 가운데 줄이 있던 몫이다. 그 뒤 `rate.record(idCount, candidates.size)`.
- 처음 값 0.87 에서 고르는 ID 는 `ceil(44 ÷ 0.87) = 51` 개다(지금 50개). 쓸 수 있는 후보는 평균 43.5 → 44.4 로 사실상 그대로다(설계 4.3 의 "지금과 같은 수"). 표시 없는 줄이 늘어 비율이 내려가면 고르는 ID 가 는다.

**기존 테스트의 사실**
- `CollectionPlayerSnapshotRefreshServiceTest` 와 `CollectionPlayerSnapshotCandidateReaderTest` 의 기존 테스트는 모두 `read(...)` 가 `List` 를 돌려준다고 적혀 있다. 반환형이 바뀌므로 스텁과 호출을 이 태스크에서 함께 고친다.
- `…RefreshServiceTest` 의 `후보를 받을 수의 10배 뽑는다` 는 `candidateReader.read(50)` 을 정확히 단언한다. 새 식의 첫 틱은 51 이다. 단언을 51 로 고치고 테스트 이름을 뜻에 맞게 바꾼다.
- 같은 파일의 요약 로그 테스트는 문자열 전체를 `isEqualTo` 로 고정한다. `candidateIds=` 를 넣어 고친다.
- "표시 없는 줄의 스냅샷은 조회하지 않는다"는 결과에서 빠졌다는 단언으로는 모자란다. 스냅샷 저장소에 넘어간 ID 목록을 잡아(mockk 의 `slot` 또는 문장 가로채기) 표시 없는 줄의 ID 가 없음을 본다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
// CollectionPlayerSnapshotCandidateReaderTest
@Test fun `표시 없는 줄은 후보가 아니다`()            // 표시 없는 줄만 나오면 candidates 가 비고 idCount 는 고른 수
@Test fun `표시 없는 줄의 스냅샷은 조회하지 않는다`()  // SelectCapturing 대신: 표시 없는 줄에 스냅샷이 있어도 후보에 없다
@Test fun `상태를 가리지 않는다`()                    // 기존 테스트 유지
// CollectionPlayerSnapshotRefreshServiceTest
@Test fun `쓸 수 있는 후보가 줄면 다음 틱에 더 많이 뽑는다`() // reader 가 절반만 돌려주는 틱을 되풀이하면 read 의 idCount 인자가 커진다
@Test fun `뽑는 수는 후보 목표의 10배를 넘지 않는다`()
@Test fun `요약에 고른 ID 의 수가 실린다`()
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-worker:test --tests "*CollectionPlayerSnapshot*"` → FAIL
- [ ] **Step 3: 고친다**
- [ ] **Step 4: 통과를 본다** — 같은 명령 → PASS
- [ ] **Step 5: 커밋** — `feat(worker): 스냅샷 수집이 표시된 플레이어에서만 후보를 뽑는다`

---

### Task 5: 등록 잡 — 두 날짜 읽기와 표시 켜기 (core-batch)

**Files:**
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/brawlstars/job/collection/CollectionPlayerSyncJobConfig.kt`
- Modify: `…/implement/collection/CollectionPlayerSyncJobItemWriter.kt`
- Modify: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/batch/brawlstars/implement/collection/CollectionBattleTestSupport.kt` (`saveRankBattle` 에 `battleAt: Instant = BATTLE_AT`. 지금은 결과형만 날짜를 받는다)
- Test: `CollectionPlayerSyncJobItemWriterTest.kt`(고침), `…/job/collection/CollectionPlayerSyncJobConfigTest.kt`(새로, 컨텍스트)

**Interfaces:**
- Consumes: Task 1.
- Produces:

```kotlin
/** @param statsTarget 참이면 통계 원본의 태그다: 없는 태그는 표시해서 넣고, 있는데 표시가 꺼진 태그는 켠다.
 *  거짓이면(계획 B) 없는 태그만 표시 없이 넣고, 있는 줄은 건드리지 않는다. */
open class CollectionPlayerSyncJobItemWriter<TBattle : Any>(
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val tagsOf: (List<TBattle>) -> Collection<String>,
    private val statsTarget: Boolean,
    private val stepLabel: String,
    private val date: LocalDate,          // 이 스텝이 읽는 전투 날짜(d 또는 d−7). 요약에 적는다
) : ItemWriter<TBattle>, StepExecutionListener
```

  - 타입 인자의 상한을 `BaseCollectionBattleEntity` 에서 `Any` 로 넓힌다(계획 B 의 헤더는 그 클래스를 잇지 않는다).
  - `afterStep` 이 스텝마다 한 줄을 남긴다: `[statsPlayerSyncJob] 요약 step= date= tags= inserted= marked= tagReadMs= existingReadMs= writeMs=`. `tagReadMs` 는 `tagsOf`, `existingReadMs` 는 `findAllByBrawlStarsTagIn`, `writeMs` 는 `saveAll` 과 flush 에 든 시간의 합이다(설계 5.2 가 읽기와 넣기의 몫을 이 값으로 잰다). Spring Batch 6 의 `ChunkOrientedStepBuilder` 는 쓰기가 `StepExecutionListener` 면 저절로 붙인다. `.listener(…)` 를 따로 적지 않는다(적으면 요약이 두 번 남는다). 아래 잡 테스트가 줄 수로 고정한다.
  - 표시만 켜고 새로 넣은 것이 없는 청크에서도 `flush()` 를 부른다(안 부르면 UPDATE 가 커밋 때 나가 `writeMs` 에 잡히지 않는다). `@DynamicUpdate` 의 UPDATE 는 JDBC 묶음에 실리지 않을 수 있다. 이 계획의 7일 동안은 모든 줄이 표시돼 있어 켜는 일이 0건이다. 켠 수가 많은 날의 `writeMs` 는 설계 5.4(전체 수집을 켠 뒤)에서 본다. 묶음에 실리는지는 두 검토자의 말이 갈렸고 그 측정이 답이다.
  - 표시 켜기는 읽은 엔티티의 `markStatsTarget()` 이다(같은 청크 트랜잭션에서 커밋 때 UPDATE 가 나간다. Task 1 의 `@DynamicUpdate` 로 표시와 수정 시각만 실린다).
- 잡의 스텝은 넷이고 이 차례다: 순위형 `d` → 결과형 `d` → 순위형 `d−7` → 결과형 `d−7`. `const val LOOKBACK_DAYS = 7L` 을 `companion object` 에 공개로 둔다(계획 B 의 보관 일수 가드 테스트가 읽는다). 새 스텝 이름은 `collectionPlayerSyncFromRankBattleLookbackStep`, `collectionPlayerSyncFromResultBattleLookbackStep`. 리더는 날짜를 인자로 받는 사설 함수 하나로 만들고 빈 넷이 부른다.
- **한 날짜만 다시 돌리기:** 잡 저장소가 메모리이고 실행마다 새 프로세스라, 같은 `date` 로 다시 돌릴 수 있다. `date=Y` 로 돌리면 `Y` 와 `Y−7` 을 읽는다. 등록은 여러 번 돌려도 결과가 같으므로 새 인자를 만들지 않는다. 운영 문서에 적는다(Task 7).
- 배치의 CronJob 은 `concurrencyPolicy: Forbid` 라 두 실행이 겹치지 않는다. 같은 태그를 두 실행이 함께 넣는 경우는 다루지 않는다(유니크 충돌로 그 스텝이 실패하고, 다시 돌리면 된다).

**기존 테스트의 사실**
- `CollectionPlayerSyncJobItemWriterTest` 는 쓰기를 직접 부른다. 운영의 청크 트랜잭션이 없으므로 `TransactionTemplate` 안에서 `write` 를 부르고, 단언은 **다른 트랜잭션**에서 다시 읽은 값으로 한다(표시 켜기는 커밋 때 나간다). `CoreBatchContextTest` 는 테스트를 트랜잭션으로 감싸지 않는다.
- 잡 테스트는 한 JVM 에서 돈다. 잡 저장소에 끝난 실행이 남아, 같은 `date` 로 두 번 시작하면 `JobInstanceAlreadyCompleteException` 이다(운영은 실행마다 새 프로세스라 막히지 않는다). **테스트마다 다른 `date` 를 쓴다.** 같은 날짜를 두 번 돌려도 결과가 같다는 것은 쓰기 테스트(`같은 묶음을 두 번 써도…`)가 고정한다.
- 잡을 돌리는 법은 `PlayerPercentileJobConfigTest` 를 본뜬다(`JobOperator`, `@Qualifier(JOB_NAME)`).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
// CollectionPlayerSyncJobItemWriterTest (statsTarget = true)
@Test fun `없는 태그는 표시해서 넣는다`()
@Test fun `있는데 표시가 꺼진 태그는 표시를 켠다`()            // 상태가 BATTLE_LOG_UNAVAILABLE 이면 상태는 그대로
@Test fun `이미 표시된 태그는 건드리지 않는다`()               // updatedAt 이 그대로
@Test fun `같은 묶음을 두 번 써도 줄 수와 표시가 같다`()        // Review Focus 4
// (statsTarget = false)
@Test fun `표시 없이 넣는 쓰기는 없는 태그만 표시 없이 넣는다`()
@Test fun `표시 없이 넣는 쓰기는 있는 줄의 표시를 끄지도 켜지도 않는다`()
@Test fun `요약에 읽은 태그와 넣은 수와 켠 수가 실린다`()

// CollectionPlayerSyncJobConfigTest : CoreBatchContextTest()
@Test fun `인자 날짜와 7일 전 날짜의 전투에서 태그를 등록한다`() {
    // d, d-7, d-3 의 결과형 · 순위형 전투를 하나씩 넣고(CollectionBattleTestSupport) date=d 로 잡을 돌린다
    // d 와 d-7 의 태그는 풀에 표시된 채 있고, d-3 의 태그는 없다
}
@Test fun `7일 전 날짜에만 있는 표시 없는 태그의 표시를 켠다`()
@Test fun `잡을 돌리면 스텝마다 요약이 한 줄씩 남고 날짜가 그 스텝의 날짜다`()   // OutputCaptureExtension. 네 줄, date= 가 d 둘 · d−7 둘
```

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-batch:test --tests "*CollectionPlayerSync*"` → FAIL
- [ ] **Step 3: 쓰기와 잡 설정을 고친다**
- [ ] **Step 4: 통과를 본다** — 같은 명령 → PASS
- [ ] **Step 5: 커밋** — `feat(batch): 등록 잡이 7일 전 날짜를 다시 읽고 통계 대상 표시를 켠다`

---

### Task 6: 아이템 보유 통계 — 등록된 플레이어에서 시작 (core-batch)

**Files:**
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/statistics/implement/ownership/BrawlerItemOwnershipStatsReader.kt`
- Modify: `…/ownership/BrawlerItemOwnershipStatsTask.kt` (로그의 "플레이어" 문구만, 뜻이 바뀌면)
- Test: `BrawlerItemOwnershipStatsReaderTest.kt`

**Interfaces:**
- Produces: `BrawlerItemOwnershipStatsReader.read(consume): Long` 의 시그니처는 그대로다. 바뀌는 것:
  - 키셋으로 도는 테이블이 `stats_player` 에서 `player`(`status = ACTIVE`)로 바뀐다. 쪽마다 태그(최대 1,000)를 얻고, 그 가운데 **풀에 있고 표시된** 태그만 남겨(`collectionPlayerEntity.brawlStarsTag.in(tags)`, `statsTarget.isTrue` 의 select) `findSnapshots` 에 넘긴다.
  - 풀의 상태(`status`)로는 거르지 않는다(지금과 같다. KDoc 의 까닭을 남긴다).
  - 돌려주는 수는 "표시된 풀에 있는 등록 플레이어의 수"다(지금은 풀 전체의 줄 수).
  - `findSnapshots` 는 고치지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
@Test fun `풀에 있어도 표시가 없는 플레이어의 브롤러는 읽지 않는다`()   // Review Focus 5
@Test fun `풀에 없는 등록 플레이어의 브롤러는 읽지 않는다`()
@Test fun `풀의 상태가 전투 기록 없음이어도 표시됐으면 읽는다`()
@Test fun `읽은 수는 표시된 풀에 있는 등록 플레이어의 수다`()           // 기존 두 테스트의 totalRead 단언을 이 뜻으로 고친다(1, 1)
@Test fun `등록 플레이어가 한 쪽(1000)을 넘어도 모두 읽는다`()          // 1,001명. 스냅샷 1,001건
@Test fun `한 쪽이 모두 표시 없는 플레이어여도 다음 쪽을 읽는다`()       // 앞 1,000명은 표시 없음, 1,001번째만 표시됨 → 스냅샷 1건
```

기존 테스트의 스냅샷 단언(브롤러 · 아이템 값)은 그대로 통과해야 한다. 그것이 "결과가 고치기 전과 같다"의 고정이다.

- [ ] **Step 2: 실패를 본다** — `./gradlew :core:core-batch:test --tests "*BrawlerItemOwnershipStatsReaderTest"` → FAIL
- [ ] **Step 3: 리더를 고친다**
- [ ] **Step 4: 통과를 본다** — `./gradlew :core:core-batch:test --tests "*BrawlerItemOwnership*"` → PASS
- [ ] **Step 5: 커밋** — `perf(batch): 아이템 보유 통계가 등록된 플레이어에서 시작해 표시된 풀만 남긴다`

---

### Task 7: 운영 문서와 전체 검사

**Files:**
- Modify: `imstargg-backend/docs/stats-battle-data-strategy.md` (풀의 표시, 통계 수집의 뽑기와 틱마다의 DB 왕복 수 6 → 2 ~ 6, 요약 로그의 키, 등록 잡의 두 날짜와 다시 돌리는 법)
- Modify: `imstargg-backend/docs/collection-player-snapshot.md` (대상이 표시된 플레이어, 뽑는 ID 수가 비율을 따른다, `candidateIds`)
- Modify: `imstargg-backend/docs/player-percentile.md` (분모가 "표시된 풀"이라는 한 문단. 지금은 풀 전체와 같다)

**문서에 꼭 들어갈 것:**
- 표시의 뜻(설계 3.3)과 "켜기만 한다". 끄는 규칙은 없다.
- 요약 로그 두 줄의 키와, 설계 5.2 의 기준을 그 키로 내는 식: 호출 수 = `requests`, 예정 호출 수 = (요약 주기 ÷ `interval` − `maintenanceTicks`) × `player-count`(점검이 없으면 5분에 2,500. 공식 API 점검 동안의 틱은 분모에서 뺀다), 모자란 틱의 몫 = `shortageTicks / ticks`, 적중률 = `targetRate`.
- 등록 잡: `date=Y` 가 `Y` 와 `Y−7` 을 읽는다. 실패 알림을 받으면 그 `date` 로 다시 돌린다. 여러 번 돌려도 된다.
- 되돌리기: 이 계획만 나간 때는 여느 릴리스처럼 되돌린다. 표시 열과 기본값은 남긴다(설계 6.3).
- 5.2 의 일곱 기준을 표로 옮긴다(운영 반영 뒤 7일). 그 가운데 사람이 SQL 로 보는 것 하나는 문장으로 적는다: 쓰기가 끝난 날짜(`d−7`)의 통계 원본 팀원 태그 가운데 풀에 없거나 표시가 꺼진 것이 0건. 달력으로는 **09시 등록 잡이 끝난 뒤의 `오늘 − 8`** 이다(잡의 `d` 가 어제다). `오늘 − 7` 을 보면 다음 날 잡이 읽을 태그가 아직 없어 거짓으로 실패한다.
- 등록 잡은 정기 실행(CronJob, 겹쳐 돌지 않음) 말고 사람이 손으로 돌릴 때 정기 실행과 겹치지 않게 한다. 겹쳐서 같은 태그를 함께 넣으면 한쪽 스텝이 유니크 충돌로 실패하고, 다시 돌리면 결과가 같다.

- [ ] **Step 1: 문서를 고친다**
- [ ] **Step 2: 전체 검사**

Run:
```bash
env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintFormat ktlintCheck
env -u SPRING_PROFILES_ACTIVE ./gradlew test
env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test
```
Expected: 셋 다 성공. 구조 검사의 고정 목록(`ProductionPinnedViolations.kt`)은 그대로다.

- [ ] **Step 3: 용어 검사** — `/superglossary:check` 로 이 브랜치의 새 이름을 본다. 사전에 없는 단어가 나오면 등록하고 알린다.
- [ ] **Step 4: 커밋** — `docs(backend): 통계 대상 표시와 수집의 요약 로그를 운영 문서에 적는다`

---

## 구현 뒤 조정자가 하는 것 (구현 서브에이전트에게 맡기지 않는다)

- `docs/superdomain/DOMAIN.md` 를 domain 스킬로 고친다: 수집 대상 플레이어의 통계 대상 표시, 스냅샷 · 백분위 · 보유 통계의 대상이 표시된 플레이어라는 것.
- 결정 기록(ADR)을 남길지 사용자에게 제안한다: 풀 하나에 표시(결정 5 · 21), 스냅샷과 백분위의 대상(결정 8, 2026-12-11 기록의 뒤를 잇는다).

## 배포 (사람이 한다. 이 계획의 태스크가 아니다)

1. 설계 5.1 의 기준선을 일주일 치 적는다.
2. 운영 DB 에 `V261213__add_stats_player_statistics_target.sql` 을 적용한다. 옛 코드가 그대로 돈다. 워커가 그 순간 한 번 실패할 수 있다(캐시된 실행 계획). 로그를 본다.
3. core-worker 와 core-batch 를 릴리스한다.
4. 7일 동안 설계 5.2 의 기준을 본다. 이 7일의 요약 로그가 계획 B 의 기준선이다.
