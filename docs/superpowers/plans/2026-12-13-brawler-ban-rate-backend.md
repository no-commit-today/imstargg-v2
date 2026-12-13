# 브롤러 밴률 통계 (백엔드) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 경쟁전 티어 구간에서 브롤러마다 밴률을 집계해 1인 통계 응답(`GET /v1/statistics/brawler/result`)의 항목에 `banRate` 로 내려 준다.

**Architecture:** 통계 유형 하나(`BRAWLER_BATTLE_BAN`)와 테이블 하나(`brawler_battle_ban_stats`)를 지금의 패치 통계 틀(유형 정의 = 테이블 모양 + 리더 + 집계기)에 꽂는다. core-api 는 1인 통계를 읽는 자리에서 밴 줄을 함께 읽어 밴률까지 든 한 값으로 만들고 지금의 캐시 항목 하나에 둔다. 화면은 이 계획에 없다(디자인 승인 뒤 따로 계획한다). 프런트는 DTO · 모델의 필드만 맞춘다.

**Tech Stack:** Kotlin, Spring Boot 4, Spring Batch 6, Spring Data JPA, PostgreSQL(테스트는 H2), Redis 캐시(CI 에는 없음), Next.js + TypeScript + Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-brawler-ban-rate-design.md`. 측정 관문(결정 15)은 2026-12-13 에 통과했다(11장).

**먼저 끝나 있어야 하는 것:** [호환 릴리스 계획](2026-12-13-stats-checkpoint-required-types.md). 코드는 그 계획의 커밋 위에 쌓고(`StatsPatches.REQUIRED_STATS_TYPES` 를 쓴다), 배포는 그 계획 Task 3 Step 4 의 조건(옛 core-api 파드 0)이 채워진 뒤에 한다.

## Global Constraints

- 밴 전투 = 여섯 팀원 모두에게 밴 값이 있는 경쟁전(`soloRanked`) 2 × 3 전투. 일부만 있으면 전투째로 뺀다.
- 티어 구간은 로비 최저 랭크(여섯 팀원의 랭크 중 가장 낮은 값)로 정한다. `StatsTierRange.resolveAll(BattleType.SOLO_RANKED, 최저 랭크)` 를 그대로 쓴다.
- 한 전투가 한 구간에 더하는 값: 밴된 브롤러마다 `battle_count` +1, `total_count` + 그 브롤러를 밴한 슬롯 수. 한 전투의 `total_count` 합은 구간마다 6 이다.
- `밴 전투 수 = 범위 안 모든 줄의 total_count 합 ÷ 6`, `밴률(X) = X 줄의 battle_count 합 ÷ 밴 전투 수`. 6 은 `CollectionEventModeType.RESULT_SLOTS_PER_GAME` 이다.
- `banRate` 는 `Double?`, 0.0 ~ 1.0. 범위의 밴 전투 수가 0 이면 null, 밴 전투가 있는데 그 브롤러가 밴된 적이 없으면 0.0 이다.
- 밴 전용 캐시를 두지 않는다. 1인 통계의 캐시 항목 하나에 두고 키를 `v8` → `v9` 로 올린다.
- 통계 유형 이름 `BRAWLER_BATTLE_BAN`, 테이블 `brawler_battle_ban_stats`, 유니크 `uk_brawler_battle_ban_stats__1`, 잡 `brawlerBattleBanPatchStatsJob`, 스텝 `brawlerBattleBanPatchStatsStep`, CronJob `battle-ban-patch-stats`.
- 값 규칙을 DB 체크 제약으로 걸지 않는다. 외래 키를 걸지 않는다.
- 집계 기준(로비 최저 랭크 등)을 공개 화면 · 소개 문장에 적지 않는다.
- 전투 수치(피해량 등) 통계, 티어 점수 변경, 전적의 밴 표시는 넣지 않는다.
- 브랜치: 호환 릴리스 브랜치 위에 이어 커밋하고 `HEAD:refs/heads/feature/brawler-ban-rate` 로 올린다.
- 백엔드 명령은 `imstargg-backend` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. gradlew 를 둘 동시에 돌리지 않는다. 태스크마다 `ktlintFormat` 뒤 `ktlintCheck` 를 돌린다.
- 프런트 명령은 `imstargg-frontend` 에서 `/opt/homebrew/bin/pnpm …`.
- 커밋 · push · PR · 마이그레이션 적용 · 배포는 사용자가 그때 요청하거나 승인한 뒤에 한다. 커밋 메시지는 Conventional Commits 이고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 로 끝낸다. 구현 서브에이전트는 커밋을 amend 하지 않는다.
- 테스트 클래스에 `@Tag("context")` 를 따로 적지 않는다.

## Review Focus

1. **밴만 되고 픽이 없는 브롤러**가 있을 때: 그 브롤러는 응답 항목에 없지만 그 슬롯은 분모에 들어야 한다. 빠지면 다른 브롤러의 밴률이 100% 를 넘는다 → Task 4.
2. **경쟁전 구간인데 밴 줄이 하나도 없는 범위**(밴 저장 전 패치, 밴 잡이 아직 안 읽은 패치, 마스터+ × 맵 하나): 모든 항목이 0.0 이 아니라 null 이어야 한다 → Task 4 · Task 5.
3. **밴 값이 일부만 있는 전투, 2 × 3 이 아닌 전투, 경쟁전이 아닌 전투**: 전투째로 건너뛰어 어느 줄에도 들지 않아야 한다 → Task 2.
4. **트로피 구간 조회**: 밴 테이블을 읽지 않고 null 이어야 한다(밴 테이블에 그 구간 이름의 줄이 있더라도) → Task 5.
5. **새 프런트가 `banRate` 없는 옛 응답을 만날 때**: null 로 받고, 0 은 0 으로 남아야 한다 → Task 6.

## File Structure

| 파일 | 하는 일 |
|---|---|
| `infrastructure/db-core/.../statistics/BrawlerBattleBanStatsEntity.kt` (새로) | 밴 통계 줄의 엔티티 |
| `infrastructure/db-core/.../statistics/repository/BrawlerBattleBanStatsJpaRepository.kt` (새로) | 범위(패치 × 구간 × 이벤트?)의 밴 줄 조회 |
| `infrastructure/db-core/src/main/resources/schema.sql`, `db/migration/V261214__create_brawler_battle_ban_stats.sql` (새로) | 테이블 정의 |
| `core/core-enum/.../StatsType.kt`, `StatsTierRange.kt` | 유형 추가, 경쟁전 구간 판정 |
| `core/core-batch/.../statistics/domain/patch/BrawlerBattleBanPatchStatsAggregator.kt` (새로) | 집계 규칙 |
| `core/core-batch/.../statistics/job/patch/PatchStatsAggregations.kt`, `PatchStatsJobConfig.kt`, `PatchStatsRebuildJobConfig.kt`, `PatchStatsRebuildJobParameter.kt` | 유형 정의 · 잡 · 재집계 분기 |
| `core/core-api/.../statistics/domain/BrawlerBanCount.kt` (새로), `BrawlerResultStats.kt`, `StatsRate.kt` | 밴률 계산 |
| `core/core-api/.../statistics/implement/BattleResultStatsRepository.kt`, `BattleResultStatsRepositoryWithCache.kt` | 밴 줄 읽기, 캐시 키 |
| `core/core-api/.../statistics/controller/response/BrawlerResultStatsResponse.kt` | 응답 필드 |
| `imstargg-frontend/src/domains/statistics/dto.ts`, `model.ts` | 필드 동기화 |

경로의 `…` 는 `src/main/kotlin/com/imstargg/{infrastructure/db/core | core/enums | batch | api}` 다. 모두 `imstargg-backend/` 아래다.

---

### Task 1: 밴 통계 테이블 · 엔티티 · 조회 (db-core)

**Files:**
- Create: `infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/BrawlerBattleBanStatsEntity.kt`
- Create: `infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/repository/BrawlerBattleBanStatsJpaRepository.kt`
- Create: `infrastructure/db-core/src/main/resources/db/migration/V261214__create_brawler_battle_ban_stats.sql`
- Modify: `infrastructure/db-core/src/main/resources/schema.sql` (`brawler_battle_result_stats` 정의 바로 뒤)
- Test: `infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/PatchStatsEntityTest.kt`, `…/statistics/repository/PatchStatsJpaRepositoryTest.kt`

**Interfaces:**
- Produces:

```kotlin
class BrawlerBattleBanStatsEntity(
    val brawlStarsPatchId: Long,
    val tierRange: StatsTierRange,
    val eventBrawlStarsId: Long,
    val brawlerBrawlStarsId: Long,   // 밴된 브롤러
    val battleCount: Long,           // 그 브롤러가 밴된 밴 전투 수
    val totalCount: Long,            // 그 브롤러를 밴한 슬롯 수
) : BaseTimeEntity()                 // id: brawler_battle_ban_stats_id

interface BrawlerBattleBanStatsJpaRepository : JpaRepository<BrawlerBattleBanStatsEntity, Long> {
    fun findAllByBrawlStarsPatchIdAndTierRange(brawlStarsPatchId: Long, tierRange: StatsTierRange): List<BrawlerBattleBanStatsEntity>
    fun findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(
        brawlStarsPatchId: Long, tierRange: StatsTierRange, eventBrawlStarsId: Long,
    ): List<BrawlerBattleBanStatsEntity>
}
```

DDL (마이그레이션과 `schema.sql` 에 같은 문장):

```sql
-- 패치별 브롤러 밴 통계. 경쟁전 구간만 있다. 한 줄의 키는 패치 × 티어 구간 × 이벤트 × 밴된 브롤러.
-- battle_count 는 그 브롤러가 밴된 밴 전투 수(전투당 1), total_count 는 그 브롤러를 밴한 슬롯 수다.
-- 범위의 밴 전투 수는 total_count 합 ÷ 6 이다.
create table if not exists brawler_battle_ban_stats
(
    brawler_battle_ban_stats_id bigint generated always as identity primary key,
    brawlstars_patch_id         bigint      not null,
    tier_range                  varchar(45) not null,
    event_brawlstars_id         bigint      not null,
    brawler_brawlstars_id       bigint      not null,
    battle_count                bigint      not null,
    total_count                 bigint      not null,
    created_at                  timestamptz not null default now(),
    updated_at                  timestamptz not null default now()
);
create unique index if not exists uk_brawler_battle_ban_stats__1
    on brawler_battle_ban_stats (brawlstars_patch_id, tier_range, event_brawlstars_id, brawler_brawlstars_id);
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

`PatchStatsEntityTest`:

```kotlin
@Test
fun `밴 통계는 밴된 전투 수가 1 보다 작거나 슬롯 수보다 크면 만들 수 없다`() {
    assertThatThrownBy { aBan(battleCount = 0L, totalCount = 0L) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { aBan(battleCount = 3L, totalCount = 2L) }.isInstanceOf(IllegalArgumentException::class.java)
}

@Test
fun `밴 통계는 두 팀이 같은 브롤러를 밴한 줄(전투 1, 슬롯 2)을 만들 수 있다`() {
    val sut = aBan(battleCount = 1L, totalCount = 2L)
    assertThat(sut.battleCount).isEqualTo(1L)
    assertThat(sut.totalCount).isEqualTo(2L)
}
```

`PatchStatsJpaRepositoryTest`(생성자에 `banRepository: BrawlerBattleBanStatsJpaRepository` 를 더한다. `rankedTierRange = StatsTierRange.RANKED_MYTHIC_PLUS`):

```kotlin
@Test
fun `밴 통계는 패치와 티어 구간이 같은 모든 이벤트의 줄을 준다`() {
    banRepository.saveAll(
        listOf(
            aBan(patchId = 1L, tierRange = rankedTierRange, eventId = 100L, brawlerId = 10L),
            aBan(patchId = 1L, tierRange = rankedTierRange, eventId = 200L, brawlerId = 10L),
            aBan(patchId = 2L, tierRange = rankedTierRange, eventId = 100L, brawlerId = 11L),
            aBan(patchId = 1L, tierRange = StatsTierRange.RANKED_MASTERS_PLUS, eventId = 100L, brawlerId = 12L),
        ),
    )

    val result = banRepository.findAllByBrawlStarsPatchIdAndTierRange(1L, rankedTierRange)

    assertThat(result.map { it.eventBrawlStarsId to it.brawlerBrawlStarsId })
        .containsExactlyInAnyOrder(100L to 10L, 200L to 10L)
}

@Test
fun `밴 통계는 이벤트를 주면 그 이벤트의 줄만 준다`() {
    // 위와 같은 줄을 넣고
    val result = banRepository.findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(1L, rankedTierRange, 200L)

    assertThat(result.map { it.eventBrawlStarsId to it.brawlerBrawlStarsId }).containsExactly(200L to 10L)
}

@Test
fun `밴 통계는 같은 키의 줄을 두 번 넣으면 실패한다`() { /* 같은 (패치, 구간, 이벤트, 브롤러) 둘을 saveAllAndFlush → DataIntegrityViolationException */ }
```

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*PatchStats*'` → 컴파일 실패.

- [ ] **Step 3: 구현한다.**
  - 엔티티는 `BrawlerBattleResultStatsEntity` 의 꼴을 따른다(`@Table` 에 유니크 `uk_brawler_battle_ban_stats__1` 과 네 컬럼, 키 컬럼은 `updatable = false`, `tier_range` 는 `@Enumerated(EnumType.STRING)` · `columnDefinition = "varchar(45)"`). `init` 에서 `require(battleCount in 1..totalCount)` 를 건다. KDoc 에 한 줄의 키, 두 값의 뜻, "잡이 SQL 로 직접 쓴다"를 적는다.
  - 마이그레이션 머리에 `적용 시점: core-api · core-batch 배포 전` · `영향: 빈 테이블 하나를 새로 만든다. 옛 앱에 영향 없다` · `롤백: 첫 집계 전(밴 체크포인트 줄이 없을 때)에만 drop table if exists brawler_battle_ban_stats; 그 뒤는 계획의 되돌리기` · `멱등: 여러 번 실행해도 같다` 주석을 둔다(`V261212__create_player_percentile_distribution.sql` 의 머리와 같은 꼴).

- [ ] **Step 4: 통과를 확인한다.** 같은 명령 PASS, `:architecture-test:test` PASS.

- [ ] **Step 5: PostgreSQL 에서 마이그레이션 파일과 매핑을 확인한다.** H2 는 `schema.sql` 도 마이그레이션도 돌리지 않고, 운영에는 마이그레이션 파일만 적용된다. 그래서 **테이블이 없는 DB 에 마이그레이션 파일부터** 돌린다(`schema.sql` 을 먼저 넣으면 `if not exists` 때문에 마이그레이션이 아무 일도 하지 않아 파일의 오타를 잡지 못한다).

```bash
docker run -d --name ban-validate-pg -e POSTGRES_PASSWORD=validate -e POSTGRES_DB=validate -p 15434:5432 postgres:18.3
# ① 빈 DB 에 마이그레이션만 두 번(둘째는 멱등 확인)
for i in 1 2; do docker exec -i ban-validate-pg psql -U postgres -d validate -v ON_ERROR_STOP=1 < infrastructure/db-core/src/main/resources/db/migration/V261214__create_brawler_battle_ban_stats.sql; done
docker exec ban-validate-pg psql -U postgres -d validate -c '\d brawler_battle_ban_stats'
# ② 그 위에 전체 스키마(밴 테이블은 이미 있어 건너뛴다) → 엔티티 검증은 마이그레이션이 만든 테이블에 대고 돈다
docker exec -i ban-validate-pg psql -U postgres -d validate -v ON_ERROR_STOP=1 < infrastructure/db-core/src/main/resources/schema.sql
```

Expected: 오류 없이 끝나고 ① 의 `\d` 출력에 위 DDL 의 아홉 컬럼과 유니크 인덱스 `uk_brawler_battle_ban_stats__1` 이 보인다. 이어 `DbCoreContextTest` 에 `@AutoConfigureTestDatabase(replace = NONE)` 을 잠깐 달고 `JAVA_TOOL_OPTIONS="-Dspring.datasource.driver-class-name=org.postgresql.Driver -Dspring.datasource.url=jdbc:postgresql://localhost:15434/validate -Dspring.datasource.username=postgres -Dspring.datasource.password=validate -Dspring.jpa.hibernate.ddl-auto=validate"` 로 `:infrastructure:db-core:test --tests '*PatchStats*'` 를 돌린다. Expected: PASS 이고 `Schema-validation` 오류가 없다(로그의 JDBC URL 이 postgresql 이어야 한다). `schema.sql` 쪽 정의는 둘째 컨테이너를 띄우지 않고 두 파일의 `create table` · `create unique index` 문장을 눈으로 견줘 글자까지 같은지 본다. 끝나면 기반 클래스 수정을 되돌리고(`git status` 에 `DbCoreContextTest.kt` 가 없어야 한다) `docker rm -f ban-validate-pg` 로 지운다.

- [ ] **Step 6: 커밋.** `feat(db-core): 브롤러 밴 통계 테이블과 엔티티를 더한다`

---

### Task 2: 밴 집계기 (core-batch, 순수 도메인)

**Files:**
- Create: `core/core-batch/src/main/kotlin/com/imstargg/batch/statistics/domain/patch/BrawlerBattleBanPatchStatsAggregator.kt`
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/batch/statistics/domain/patch/BrawlerEventBattleStatsKey.kt` (KDoc 만: 밴 통계도 이 키를 쓴다)
- Modify: `core/core-batch/src/test/kotlin/com/imstargg/batch/statistics/domain/StatsBattleFixtures.kt`
- Test: `core/core-batch/src/test/kotlin/com/imstargg/batch/statistics/domain/patch/BrawlerBattleBanPatchStatsAggregatorTest.kt` (새로), `PatchStatsAggregatorTest.kt`

**Interfaces:**
- Produces:

```kotlin
class BrawlerBattleBanPatchStatsAggregator : PatchStatsAggregator<StatsResultBattle>
// toCounts(): keys = [tierRange.name, eventBrawlStarsId, 밴된 브롤러 id], counts = [battleCount, totalCount]

// StatsBattleFixtures.kt
/** 경쟁전 2×3. ranks · bans 는 슬롯 1 ~ 6 순서(앞 셋이 수집자 팀, 수집자는 #TAG1). 브롤러 id 는 슬롯 번호. bans 의 null 은 밴 값 없음. */
internal fun rankedThreeVsThree(
    ranks: List<Int>,
    bans: List<Long?>,
    type: String = BattleType.SOLO_RANKED.code,
    result: String = BattleResult.VICTORY.code,
    eventBrawlStarsId: Long = 1L,
    battleKey: String = "battle-key",
    battleAt: Instant = BATTLE_AT,
): StatsResultBattle
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `MYTHIC = RankedRank.MYTHIC_1.value`(13), `LEGENDARY = RankedRank.LEGENDARY_1.value`(16), `MASTERS = RankedRank.MASTERS_1.value`(19), `sixBans = listOf(100L, 101L, 102L, 103L, 104L, 105L)`, `aggregate(battle)` 은 새 집계기에 한 전투를 넣고 `toCounts().toList()` 를 준다. 픽스처 `rankedThreeVsThree` 는 `collectionPlayer` 에 밴된 브롤러 인자(`bannedBrawlerId: Long? = null`, 이름은 `"Banned$id"`)를 더해 만든다.

```kotlin
@Test
fun `로비 최저 랭크의 구간에 밴된 브롤러마다 전투 1 과 밴한 슬롯 수를 더한다`() {
    // 설계 5장의 예: 전설 4 + 마스터 2, 두 팀이 모두 100 을 밴
    val counts = aggregate(
        rankedThreeVsThree(
            ranks = listOf(LEGENDARY, LEGENDARY, LEGENDARY, LEGENDARY, MASTERS, MASTERS),
            bans = listOf(100L, 101L, 102L, 100L, 103L, 104L),
        ),
    )

    assertThat(counts).containsExactlyInAnyOrder(
        PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 100L), listOf(1L, 2L)),
        PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 101L), listOf(1L, 1L)),
        PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 102L), listOf(1L, 1L)),
        PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 103L), listOf(1L, 1L)),
        PatchStatsCount(listOf("RANKED_MYTHIC_PLUS", 1L, 104L), listOf(1L, 1L)),
        PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 100L), listOf(1L, 2L)),
        PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 101L), listOf(1L, 1L)),
        PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 102L), listOf(1L, 1L)),
        PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 103L), listOf(1L, 1L)),
        PatchStatsCount(listOf("RANKED_LEGENDARY_PLUS", 1L, 104L), listOf(1L, 1L)),
    )
}

@Test
fun `여섯 명이 모두 마스터면 세 구간에 들고 구간마다 슬롯 수의 합은 6 이다`() {
    val counts = aggregate(rankedThreeVsThree(List(6) { MASTERS }, listOf(100L, 101L, 102L, 103L, 104L, 105L)))

    assertThat(counts.groupBy({ it.keys[0] }, { it.counts[1] }).mapValues { it.value.sum() }).isEqualTo(
        mapOf("RANKED_MYTHIC_PLUS" to 6L, "RANKED_LEGENDARY_PLUS" to 6L, "RANKED_MASTERS_PLUS" to 6L),
    )
}

@Test
fun `한 명만 신화여도 로비 최저가 신화라 신화 구간에만 든다`() {
    val counts = aggregate(rankedThreeVsThree(listOf(MYTHIC, MASTERS, MASTERS, MASTERS, MASTERS, MASTERS), sixBans))

    assertThat(counts.map { it.keys[0] }.distinct()).containsExactly("RANKED_MYTHIC_PLUS")
}

@Test
fun `한 팀 안에서 같은 브롤러를 둘이 밴해도 전투는 1, 슬롯은 센 대로다`() {
    val counts = aggregate(rankedThreeVsThree(List(6) { MYTHIC }, listOf(100L, 100L, 101L, 102L, 103L, 104L)))

    assertThat(counts.single { it.keys[2] == 100L }.counts).containsExactly(1L, 2L)
    assertThat(counts.sumOf { it.counts[1] }).isEqualTo(6L)
}

@Test
fun `밴 값이 없는 팀원이 한 명이라도 있으면 전투째로 건너뛴다`() {
    assertThat(aggregate(rankedThreeVsThree(List(6) { MYTHIC }, listOf(100L, 101L, 102L, 103L, 104L, null)))).isEmpty()
    assertThat(aggregate(rankedThreeVsThree(List(6) { MYTHIC }, List(6) { null }))).isEmpty()
}

@Test
fun `경쟁전이 아닌 전투는 밴 값이 있어도 건너뛴다`() {
    assertThat(aggregate(rankedThreeVsThree(List(6) { 1000 }, sixBans, type = BattleType.RANKED.code))).isEmpty()
}

@Test
fun `2 대 3 이 아닌 전투는 건너뛴다`() {
    val battle = rankedThreeVsThree(List(6) { MYTHIC }, sixBans)
    assertThat(aggregate(battle.copy(teams = battle.teams.map { it.take(2) }))).isEmpty()          // 2 × 2
    assertThat(aggregate(battle.copy(teams = battle.teams + listOf(battle.teams[0])))).isEmpty()   // 세 팀
}

@Test
fun `유형이나 결과가 알 수 없는 코드면 건너뛴다`() {
    assertThat(aggregate(rankedThreeVsThree(List(6) { MYTHIC }, sixBans, type = "unknown"))).isEmpty()
    assertThat(aggregate(rankedThreeVsThree(List(6) { MYTHIC }, sixBans, result = "unknown"))).isEmpty()
}

@Test
fun `여러 전투와 이벤트는 키별로 합쳐진다`() {
    val sut = BrawlerBattleBanPatchStatsAggregator()
    sut.aggregate(rankedThreeVsThree(List(6) { MYTHIC }, sixBans, battleKey = "a"))
    sut.aggregate(rankedThreeVsThree(List(6) { MYTHIC }, sixBans, battleKey = "b"))
    sut.aggregate(rankedThreeVsThree(List(6) { MYTHIC }, sixBans, battleKey = "c", eventBrawlStarsId = 2L))

    val counts = sut.toCounts().toList()
    assertThat(counts.single { it.keys == listOf("RANKED_MYTHIC_PLUS", 1L, 100L) }.counts).containsExactly(2L, 2L)
    assertThat(counts.single { it.keys == listOf("RANKED_MYTHIC_PLUS", 2L, 100L) }.counts).containsExactly(1L, 1L)
}
```

`PatchStatsAggregatorTest` 에 더한다(기존 결과형 테스트의 전투는 트로피전이라 밴 집계기가 빈 값을 내므로 따로 둔다):

```kotlin
@Test
fun `밴 집계기의 toCounts 는 훑을 때마다 줄을 새로 만든다`() {
    val sut = BrawlerBattleBanPatchStatsAggregator()
    sut.aggregate(rankedThreeVsThree(List(6) { RankedRank.MYTHIC_1.value }, listOf(100L, 101L, 102L, 103L, 104L, 105L)))
    val counts = sut.toCounts()

    assertThat(counts.first()).isEqualTo(counts.first()).isNotSameAs(counts.first())
}
```

- [ ] **Step 2: 실패를 확인한다.** `./gradlew :core:core-batch:test --tests '*BrawlerBattleBanPatchStatsAggregatorTest' --tests '*PatchStatsAggregatorTest'` → 컴파일 실패.

- [ ] **Step 3: 구현한다.** `aggregate` 의 차례는 설계 5장 그대로다.
  1. `EnumCodeType.findByCode<BattleType>(battle.type)` 와 `findByCode<BattleResult>(battle.result)` 가 null 이면 끝낸다(다른 결과형 집계기와 같다).
  2. 유형이 `BattleType.SOLO_RANKED` 가 아니면 끝낸다.
  3. `battle.teams` 가 두 팀이고 팀마다 세 명이 아니면 끝낸다.
  4. 여섯 팀원 중 `bannedBrawler` 가 null 인 사람이 있으면 끝낸다.
  5. 여섯 팀원의 `brawler.trophies`(경쟁전에서는 랭크 값) 중 최솟값으로 `StatsTierRange.resolveAll` 을 부른다.
  6. 구간마다, 밴된 브롤러 id 로 묶어 `BrawlerEventBattleStatsKey(tierRange, battle.eventBrawlStarsId, 밴된 브롤러 id)` 에 `battleCount += 1`, `totalCount += 묶음의 크기`.
  - 봇 판정(`StatsBotBattlePolicy`)은 부르지 않는다(트로피전에만 적용된다).
  - `toCounts()` 는 맵을 `asSequence().map { … }` 으로 낸다(목록으로 모으지 않는다).
  - KDoc 에 집계 키, 두 값의 뜻, "티어 구간은 로비 최저 랭크", "밴 전투 = 여섯 슬롯이 모두 찬 전투"를 적는다.

- [ ] **Step 4: 통과를 확인한다.** 같은 명령 PASS, `ktlintFormat ktlintCheck` PASS.

- [ ] **Step 5: 커밋.** `feat(core-batch): 밴 통계 집계기를 더한다`

---

### Task 3: 통계 유형을 더하고 잡 · 재집계에 꽂는다 (core-enum · core-batch · core-api 테스트)

enum 값을 더하면 재집계 잡의 `when`(식)과 재집계 테스트의 `when` 이 함께 컴파일에서 걸린다. 그래서 유형 추가와 그 유형을 다루는 모든 자리를 한 태스크로 묶는다.

**Files:**
- Modify: `core/core-enum/src/main/kotlin/com/imstargg/core/enums/StatsType.kt`
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/batch/statistics/job/patch/PatchStatsAggregations.kt`, `PatchStatsJobConfig.kt`, `PatchStatsRebuildJobConfig.kt`, `PatchStatsRebuildJobParameter.kt`(KDoc)
- Test: `core/core-batch/src/test/kotlin/com/imstargg/batch/statistics/job/patch/PatchStatsAggregationsTest.kt`, `PatchStatsJobConfigTest.kt`, `PatchStatsRebuildJobConfigTest.kt`
- Test: `core/core-batch/src/test/kotlin/com/imstargg/batch/statistics/implement/patch/PatchStatsRangeAlignTest.kt`
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/domain/StatsPatchesTest.kt`

**Interfaces:**
- Consumes: Task 1 의 테이블, Task 2 의 `BrawlerBattleBanPatchStatsAggregator` · `rankedThreeVsThree`, 호환 릴리스의 `StatsPatches.REQUIRED_STATS_TYPES`
- Produces: `StatsType.BRAWLER_BATTLE_BAN`(맨 끝에 더한다), `PatchStatsAggregations.brawlerBattleBan: PatchStatsAggregation<StatsResultBattle>`, `PatchStatsJobConfig.BRAWLER_BATTLE_BAN_JOB_NAME = "brawlerBattleBanPatchStatsJob"`, `BRAWLER_BATTLE_BAN_STEP_NAME = "brawlerBattleBanPatchStatsStep"`

유형 정의의 값:

```kotlin
PatchStatsTable(
    name = "brawler_battle_ban_stats",
    keyColumns = listOf("tier_range", "event_brawlstars_id", "brawler_brawlstars_id"),
    countColumns = listOf("battle_count", "total_count"),
)
// reader = resultBattleReader, createAggregator = ::BrawlerBattleBanPatchStatsAggregator, createBotMonitor 는 주지 않는다
```

- [ ] **Step 1: 테스트를 고치고 더한다.**
  - `PatchStatsAggregationsTest`: `상대, 2인, 3인은 봇 감시를 달지 않는다` 의 목록에 `sut.brawlerBattleBan.createBotMonitor` 를 더하고 `hasSize(4)`, 이름을 `상대, 2인, 3인, 밴은 …` 으로 고친다. 더한다:

    ```kotlin
    @Test
    fun `밴 유형은 결과형 리더로 밴 통계 테이블에 쓴다`() {
        assertThat(sut.brawlerBattleBan.statsType).isEqualTo(StatsType.BRAWLER_BATTLE_BAN)
        assertThat(sut.brawlerBattleBan.jobName).isEqualTo("brawlerBattleBanPatchStatsJob")
        assertThat(sut.brawlerBattleBan.table.name).isEqualTo("brawler_battle_ban_stats")
        assertThat(sut.brawlerBattleBan.table.keyColumns).containsExactly("tier_range", "event_brawlstars_id", "brawler_brawlstars_id")
        assertThat(sut.brawlerBattleBan.table.countColumns).containsExactly("battle_count", "total_count")
        assertThat(sut.brawlerBattleBan.createAggregator()).isInstanceOf(BrawlerBattleBanPatchStatsAggregator::class.java)
    }
    ```
  - `PatchStatsJobConfigTest`: `jobNames` 에 `"brawlerBattleBanPatchStatsJob"` 을 더하고 테스트 이름의 "다섯"을 "여섯"으로 고친다.
  - `PatchStatsRebuildJobConfigTest`. 여섯째 유형에서 걸리는 자리는 여섯이다.
    1. `tableOf` 의 `when` 에 `StatsType.BRAWLER_BATTLE_BAN -> aggregations.brawlerBattleBan.table`.
    2. `assertRebuiltFromScratch` 의 `when` 에 `StatsType.BRAWLER_BATTLE_BAN -> assertStats(statsType, BrawlerBattleBanPatchStatsAggregator(), savedResults, patchId)`. 기대값은 `savedResults`(결과형 전투 목록)에서 낸다.
    3. `fillAllTypes` 에 `task.execute(aggregations.brawlerBattleBan)`.
    4. `saveBattles` 에 패치 범위의 첫 날(2026-11-12)의 경쟁전 전투 하나를 더한다. 도우미 `saveRankedBan(date)` 를 두어 `rankedThreeVsThree(List(6) { RankedRank.MYTHIC_1.value }, listOf(100L, 101L, 102L, 103L, 104L, 105L), battleKey = "k${++battleKeySeq}", battleAt = noonOf(date))` 를 `savedResults.add(support.saveResultBattle(battle, createdAt))` 로 저장한다. 이 전투가 없으면 `fillAllTypes` 의 "유형마다 통계 줄이 있다"와 `assertStats` 의 `isNotEmpty` 가 밴에서 실패한다. 이 전투는 나머지 결과형 네 유형에도 `RANKED_MYTHIC_PLUS` 줄로 들지만, 그 기대값도 같은 `savedResults` 에서 나오므로 맞는다. KDoc 의 "결과형 넷"을 "결과형 다섯(경쟁전 밴 전투 하나 포함)"으로 고친다.
    5. `한 유형이 실패하면 잡이 실패하고 앞선 유형은 바뀐 채 남는다`: 상대 유형에서 실패하면 그 뒤 유형은 돌지 않는다. "수정 번호가 그대로"인 목록(상대 · 2인 · 3인)에 `StatsType.BRAWLER_BATTLE_BAN` 을 더한다.
    6. 이름과 주석: `유형을 주지 않으면 다섯 유형을 모두 재집계한다` → `여섯 유형을`, `fillAllTypes` · `breakStats` 의 KDoc 과 186행 주석의 "다섯"을 "여섯"으로.
    - 손대지 않아도 되는 자리(확인만 한다): `StatsType.entries` 로 도는 단언(`유형을 주지 않으면…`, `유형을 주면 그 유형만…`, `진짜 체크포인트가 없는 유형은…`, `assertNoStaging`, `checkpointsOf`)은 위 넷이 들어가면 밴에서도 성립한다. `breakStats` 는 `total_count` 를 고치는데 밴 테이블에도 그 컬럼이 있다.
  - `PatchStatsRangeAlignTest`: 밴 유형으로 더하기와 빼기가 맞는지 하나를 더한다. 기존 `패치를 등록하면 앞 패치에서 그날부터의 전투가 빠지고 새 패치가 채워진다`(66행)와 같은 차례를 `aggregations.brawlerBattleBan` 과 경쟁전 밴 전투로 돈다. 단언:

    ```kotlin
    // 패치 11-03 의 범위(11-04 ~ 11-10)와 패치 11-11 의 범위(11-12 ~) 각각에서
    assertThat(support.statsOf(table.name, table.keyColumns, table.countColumns, patchId))
        .isEqualTo(support.expectedOf(BrawlerBattleBanPatchStatsAggregator(), 그 범위의 저장한 전투))
        .isNotEmpty
    ```
  - `StatsPatchesTest`(core-api): 더한다.

    ```kotlin
    @Test
    fun `밴 유형의 체크포인트가 없어도 필수 다섯이 있으면 선택할 수 있다`() {
        val result = StatsPatches.create(mapOf(1L to LocalDate.of(2026, 11, 11)), allTypes(1L, Instant.parse("2026-11-20T00:00:00Z")))

        assertThat(result.patches.map { it.id }).containsExactly(1L)
    }

    @Test
    fun `밴 유형의 체크포인트만 있고 필수 다섯 중 하나가 없으면 선택할 수 없다`() {
        val at = Instant.parse("2026-11-20T00:00:00Z")
        val checkpoints = allTypes(1L, at).drop(1) + StatsPatchCheckpoint(1L, StatsType.BRAWLER_BATTLE_BAN, at)

        assertThat(StatsPatches.create(mapOf(1L to LocalDate.of(2026, 11, 11)), checkpoints).patches).isEmpty()
    }

    @Test
    fun `밴 유형의 최근 전투 일시가 더 일러도 최근 업데이트는 필수 다섯 중 가장 이른 값이다`() {
        val at = Instant.parse("2026-12-13T00:00:00Z")
        val checkpoints = allTypes(1L, at) + StatsPatchCheckpoint(1L, StatsType.BRAWLER_BATTLE_BAN, Instant.parse("2026-11-13T00:00:00Z"))

        val result = StatsPatches.create(mapOf(1L to LocalDate.of(2026, 11, 11)), checkpoints)

        assertThat(result.patches.single().lastBattleAt).isEqualTo(at)
    }

    @Test
    fun `필수 유형에 밴은 없다`() {
        assertThat(StatsPatches.REQUIRED_STATS_TYPES).doesNotContain(StatsType.BRAWLER_BATTLE_BAN)
    }
    ```
    (`allTypes` 는 호환 릴리스에서 `REQUIRED_STATS_TYPES` 로 만들게 바뀌어 있다.)

- [ ] **Step 2: 실패를 확인한다.** `./gradlew :core:core-batch:compileTestKotlin :core:core-api:compileTestKotlin` → `BRAWLER_BATTLE_BAN` · `brawlerBattleBan` 이 없어 컴파일 실패.

- [ ] **Step 3: 구현한다.**
  - `StatsType` 맨 끝에 `BRAWLER_BATTLE_BAN` 을 더한다.
  - `PatchStatsAggregations.brawlerBattleBan` 을 위 값으로 더하고 클래스 KDoc 의 "다섯 유형"을 "여섯 유형"으로 고친다.
  - `PatchStatsJobConfig` 에 두 상수와 잡 · 스텝 빈(`brawlerBattleBanPatchStatsJob`, `brawlerBattleBanPatchStatsStep`)을 다른 유형과 같은 꼴로 더한다.
  - `PatchStatsRebuildJobConfig.rebuild` 의 `when` 에 `StatsType.BRAWLER_BATTLE_BAN -> task.execute(aggregations.brawlerBattleBan, patchDate)` 를 더한다. 이 클래스와 `PatchStatsRebuildJobParameter` 의 KDoc 에서 유형 수를 적은 "다섯"을 "여섯"으로 고치고(평소 CronJob 수도 여섯), "유형을 주지 않으면 밴 유형도 돈다. 호환 릴리스 이전의 core-api 가 떠 있으면 돌리지 않는다"를 한 줄 더한다.

- [ ] **Step 4: 통과를 확인한다.**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test :core:core-batch:test :core:core-api:test :architecture-test:test ktlintFormat ktlintCheck`
Expected: 모두 PASS. 이어 `./gradlew compileKotlin compileTestKotlin` 으로 다른 모듈(core-worker, core-admin)에 `StatsType` 을 빠짐없이 다루는 `when` 이 더 없는지 본다.

- [ ] **Step 5: 커밋.** `feat(core-batch): 밴 통계 유형과 잡을 더한다`

---

### Task 4: 밴률 계산과 응답 필드 (core-api, 순수 도메인)

**Files:**
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/statistics/domain/BrawlerBanCount.kt`
- Modify: `…/api/statistics/domain/BrawlerResultStats.kt`, `StatsRate.kt`
- Modify: `…/api/statistics/controller/response/BrawlerResultStatsResponse.kt`
- Modify: `…/api/statistics/implement/BattleResultStatsRepository.kt` (호출만: `banCounts = emptyList()`. Task 5 가 바꾼다)
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/domain/BrawlerResultStatsTest.kt`, `StatsRateTest.kt`, `…/controller/response/BrawlerResultStatsResponseTest.kt`, `…/api/config/CacheConfigSerializerTest.kt`

**Interfaces:**
- Produces:

```kotlin
/** 밴 통계 줄 하나(이벤트 × 밴된 브롤러). 범위의 줄을 거르지 않고 모두 넘긴다. */
data class BrawlerBanCount(val brawlerId: BrawlStarsId, val battleCount: Long, val totalCount: Long)

object StatsRate {
    /** 밴 슬롯 합 ÷ 6. 정수 나눗셈. */
    fun banBattleCount(banSlotSum: Long): Long
    /** 밴 전투 수가 0 이면 null. */
    fun banRate(bannedBattleCount: Long, banBattleCount: Long): Double?
}

data class BrawlerResultStatsItem(…, val tierScore: BrawlerTierScore, val banRate: Double?)   // 맨 끝에 더한다. 기본값 없음

BrawlerResultStats.create(rows: List<BrawlerEventResultCount>, banCounts: List<BrawlerBanCount>): BrawlerResultStats   // 기본값 없음

data class BrawlerResultStatsItemResponse(…, val tier: String?, val banRate: Double?)
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `BrawlerResultStatsTest` 에 `밴률` 묶음을 더한다. 픽 줄은 기존 도우미로 브롤러 A(10) · B(11) · C(12)를 만들고, Z(99)는 픽 줄이 없다.

```kotlin
@Test
fun `밴 줄이 없으면 모든 항목의 밴률이 null 이다`() {
    val result = BrawlerResultStats.create(rows = rowsOfABC, banCounts = emptyList())

    assertThat(result.items.map { it.banRate }).containsOnlyNulls()
}

@Test
fun `밴만 되고 픽이 없는 브롤러는 항목에 없지만 그 슬롯은 분모에 든다`() {
    // 슬롯 합 3 + 3 + 6 = 12 → 밴 전투 2
    val banCounts = listOf(
        BrawlerBanCount(A, battleCount = 2L, totalCount = 3L),
        BrawlerBanCount(B, battleCount = 1L, totalCount = 3L),
        BrawlerBanCount(Z, battleCount = 2L, totalCount = 6L),
    )

    val result = BrawlerResultStats.create(rows = rowsOfABC, banCounts = banCounts)

    assertThat(result.items.associate { it.brawlerId to it.banRate })
        .isEqualTo(mapOf(A to 1.0, B to 0.5, C to 0.0))   // Z 는 없다. C 는 밴된 적이 없어 0.0 이다(null 이 아니다)
}

@Test
fun `여러 이벤트의 밴 줄은 합친 뒤 한 번 나눈다`() {
    // 이벤트 둘에 나뉜 A 의 줄: 전투 1 + 2, 슬롯 1 + 2. 다른 브롤러 슬롯 15 → 합 18 → 밴 전투 3
    val banCounts = listOf(
        BrawlerBanCount(A, battleCount = 1L, totalCount = 1L),
        BrawlerBanCount(A, battleCount = 2L, totalCount = 2L),
        BrawlerBanCount(Z, battleCount = 3L, totalCount = 15L),
    )

    val result = BrawlerResultStats.create(rows = rowsOfABC, banCounts = banCounts)

    assertThat(result.items.single { it.brawlerId == A }.banRate).isEqualTo(1.0)
}

@Test
fun `밴 줄은 정렬과 티어 점수와 픽률을 바꾸지 않는다`() {
    val without = BrawlerResultStats.create(rows = rowsOfABC, banCounts = emptyList())
    val with = BrawlerResultStats.create(rows = rowsOfABC, banCounts = listOf(BrawlerBanCount(C, 6L, 6L)))

    assertThat(with.items.map { it.copy(banRate = null) }).isEqualTo(without.items)
    assertThat(with.totalBattleCount).isEqualTo(without.totalBattleCount)
}

@Test
fun `픽 줄이 없으면 밴 줄이 있어도 항목이 없다`() {
    val result = BrawlerResultStats.create(rows = emptyList(), banCounts = listOf(BrawlerBanCount(Z, 1L, 6L)))

    assertThat(result.items).isEmpty()
}
```

`StatsRateTest`:

```kotlin
@Test
fun `밴 전투 수는 밴 슬롯 합을 6 으로 나눈 값이다`() {
    assertThat(StatsRate.banBattleCount(12L)).isEqualTo(2L)
    assertThat(StatsRate.banBattleCount(0L)).isZero()
}

@Test
fun `밴률은 밴 전투 수가 0 이면 null, 아니면 밴된 전투 수를 나눈 값이다`() {
    assertThat(StatsRate.banRate(bannedBattleCount = 0L, banBattleCount = 0L)).isNull()
    assertThat(StatsRate.banRate(bannedBattleCount = 0L, banBattleCount = 4L)).isEqualTo(0.0)
    assertThat(StatsRate.banRate(bannedBattleCount = 1L, banBattleCount = 4L)).isEqualTo(0.25)
}
```

`BrawlerResultStatsResponseTest`: 항목의 `banRate` 가 null · 0.0 · 0.35 일 때 응답의 `banRate` 가 그대로다. `CacheConfigSerializerTest` 의 `BrawlerResultStats 직렬화 라운드트립` 두 항목에 `banRate = 0.35`, `banRate = null` 을 주고, 0.0 인 항목 하나를 더한다(라운드트립 뒤 같아야 한다). 그 밖에 `BrawlerResultStatsItem(` 을 만드는 테스트는 `banRate = null` 을 더한다.

- [ ] **Step 2: 실패를 확인한다.** `./gradlew :core:core-api:test --tests '*BrawlerResultStats*' --tests '*StatsRateTest' --tests '*CacheConfigSerializerTest'` → 컴파일 실패.

- [ ] **Step 3: 구현한다.** `BrawlerResultStats.create` 는 설계 8장의 차례를 지킨다.
  - 분모는 **넘겨받은 `banCounts` 전부**의 `totalCount` 합으로 낸다. 픽이 있는 브롤러로 먼저 거르지 않는다.
  - 분자는 `banCounts` 를 브롤러로 묶어 `battleCount` 를 더한 값이다. 항목마다 `StatsRate.banRate(분자[brawlerId] ?: 0L, 분모)` 를 붙인다.
  - 정렬(티어 → 점수 → 전투 수)과 티어 점수 계산은 건드리지 않는다. 빈 `rows` 의 이른 반환도 그대로다.
  - `StatsRate` 의 두 함수에 KDoc 을 단다: 분모는 범위의 밴 줄 전부의 슬롯 합이고 거르기 전에 낸다, 6 은 `RESULT_SLOTS_PER_GAME` 이다, 밴 전투 = 여섯 슬롯이 모두 찬 경쟁전 전투.
  - `BattleResultStatsRepository.findBrawlerResultStats` 는 이 태스크에서 `banCounts = emptyList()` 를 넘긴다.

- [ ] **Step 4: 통과를 확인한다.** `./gradlew :core:core-api:test :architecture-test:test ktlintFormat ktlintCheck` PASS.

- [ ] **Step 5: 커밋.** `feat(core-api): 1인 통계 항목에 밴률을 더한다`

---

### Task 5: 밴 줄 읽기와 캐시 키 (core-enum · core-api)

**Files:**
- Modify: `core/core-enum/src/main/kotlin/com/imstargg/core/enums/StatsTierRange.kt`
- Modify: `core/core-api/src/main/kotlin/com/imstargg/api/statistics/implement/BattleResultStatsRepository.kt`, `BattleResultStatsRepositoryWithCache.kt`
- Test: `core/core-enum/src/test/kotlin/com/imstargg/core/enums/StatsTierRangeTest.kt`
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/implement/BattleResultStatsRepositoryTest.kt`, `StatisticsCacheKeyTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `BrawlerBattleBanStatsJpaRepository`, Task 4 의 `BrawlerResultStats.create(rows, banCounts)`
- Produces: `fun StatsTierRange.isRanked(): Boolean` (`RANKED_*` 셋이 true, `TROPHY_*` 다섯이 false. enum 생성자 인자로 두어 새 구간을 더할 때 빠뜨릴 수 없게 한다), 캐시 키 `'v9:brawlerResultStats:' + #eventId + ':' + #tierRange + ':' + #patchId`

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

`StatsTierRangeTest`:

```kotlin
@Test
fun `경쟁전 구간 셋만 경쟁전이다`() {
    assertThat(StatsTierRange.entries.filter { it.isRanked() }).containsExactly(
        StatsTierRange.RANKED_MYTHIC_PLUS, StatsTierRange.RANKED_LEGENDARY_PLUS, StatsTierRange.RANKED_MASTERS_PLUS,
    )
}
```

`BattleResultStatsRepositoryTest`(생성자에 `banStatsJpaRepository: BrawlerBattleBanStatsJpaRepository` 를 더한다. `ranked = StatsTierRange.RANKED_MYTHIC_PLUS`. `saveResult` 도우미에 `tierRange` 인자가 없으면 기본값이 지금 값인 인자로 더하고, `saveBan(patchId, tierRange, eventId, brawlerId, battleCount, totalCount)` 도우미를 둔다):

```kotlin
@Test
fun `findBrawlerResultStats - 경쟁전 구간은 범위의 밴 줄로 밴률을 붙인다`() {
    // 픽: 브롤러 10 · 11. 밴: 이벤트 100 에 10(전투 1, 슬롯 2) · 99(전투 1, 슬롯 4) → 슬롯 6 → 밴 전투 1
    saveResult(patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)
    saveResult(patchId, tierRange = ranked, eventId = 100L, brawlerId = 11L, victoryCount = 3, defeatCount = 3)
    saveBan(patchId, ranked, eventId = 100L, brawlerId = 10L, battleCount = 1, totalCount = 2)
    saveBan(patchId, ranked, eventId = 100L, brawlerId = 99L, battleCount = 1, totalCount = 4)

    val result = sut.findBrawlerResultStats(eventId = null, tierRange = ranked, patchId = patchId)

    assertThat(result.items.associate { it.brawlerId.value to it.banRate }).isEqualTo(mapOf(10L to 1.0, 11L to 0.0))
}

@Test
fun `findBrawlerResultStats - 이벤트를 주면 그 이벤트의 밴 줄만, 다른 패치와 다른 구간의 밴 줄은 넣지 않는다`() {
    saveResult(patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)
    saveBan(patchId, ranked, eventId = 100L, brawlerId = 10L, battleCount = 1, totalCount = 6)
    saveBan(patchId, ranked, eventId = 200L, brawlerId = 99L, battleCount = 9, totalCount = 54)
    saveBan(otherPatchId, ranked, eventId = 100L, brawlerId = 99L, battleCount = 9, totalCount = 54)
    saveBan(patchId, StatsTierRange.RANKED_MASTERS_PLUS, eventId = 100L, brawlerId = 99L, battleCount = 9, totalCount = 54)

    val result = sut.findBrawlerResultStats(eventId = BrawlStarsId(100L), tierRange = ranked, patchId = patchId)

    assertThat(result.items.single().banRate).isEqualTo(1.0)
}

@Test
fun `findBrawlerResultStats - 경쟁전 구간에 밴 줄이 없으면 밴률이 null 이다`() {
    saveResult(patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)

    assertThat(sut.findBrawlerResultStats(null, ranked, patchId).items.single().banRate).isNull()
}

@Test
fun `findBrawlerResultStats - 트로피 구간은 밴 테이블을 읽지 않아 밴률이 null 이다`() {
    saveResult(patchId, tierRange = tierRange, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)
    saveBan(patchId, tierRange, eventId = 100L, brawlerId = 10L, battleCount = 1, totalCount = 6)   // 있을 수 없는 줄. 읽지 않음을 고정한다

    assertThat(sut.findBrawlerResultStats(null, tierRange, patchId).items.single().banRate).isNull()
}
```

`StatisticsCacheKeyTest` 의 스냅샷에서 `findBrawlerResultStats` 의 값을 `'v9:brawlerResultStats:' + #eventId + ':' + #tierRange + ':' + #patchId` 로 고친다.

- [ ] **Step 2: 실패를 확인한다.** `./gradlew :core:core-enum:test :core:core-api:test --tests '*StatsTierRangeTest' --tests '*BattleResultStatsRepositoryTest' --tests '*StatisticsCacheKeyTest'` → 컴파일 실패 또는 FAIL.

- [ ] **Step 3: 구현한다.**
  - `StatsTierRange` 에 `isRanked()` 를 더한다.
  - `BattleResultStatsRepository` 에 `BrawlerBattleBanStatsJpaRepository` 를 주입한다. `findBrawlerResultStats` 는 `tierRange.isRanked()` 가 아니면 밴을 읽지 않고 빈 목록을, 맞으면 `eventId` 가 null 일 때 `findAllByBrawlStarsPatchIdAndTierRange`, 아니면 `…AndEventBrawlStarsId` 로 **한 번에** 읽어 `BrawlerBanCount` 로 옮긴다. 브롤러로 거르지 않는다. 픽 줄과 밴 줄은 같은 읽기 전용 트랜잭션 안에서 읽는다(클래스에 이미 `@Transactional(readOnly = true)` 가 있다).
  - `BattleResultStatsRepositoryWithCache.findBrawlerResultStats` 의 키를 `v9` 로 올린다. 밴 전용 `@Cacheable` 메서드를 만들지 않는다(통계 캐시는 null 을 담지 못한다. `CacheConfig` 의 `disableCachingNullValues`).
  - 서비스(`BattleResultStatsService`)는 바꾸지 않는다. 다른 `*Service` 를 주입하지 않는다(아키텍처 테스트).

- [ ] **Step 4: 통과를 확인한다.** `./gradlew :core:core-enum:test :core:core-api:test :architecture-test:test ktlintFormat ktlintCheck` PASS.

- [ ] **Step 5: 커밋.** `feat(core-api): 경쟁전 구간의 1인 통계에 밴 줄을 읽어 밴률을 붙인다`

---

### Task 6: 프런트 DTO · 모델 동기화 (화면 없음)

**Files:**
- Modify: `imstargg-frontend/src/domains/statistics/dto.ts`, `model.ts`
- Test: `imstargg-frontend/src/domains/statistics/model.test.ts`

**Interfaces:**
- Produces: `BrawlerResultStatsItemResponse.banRate?: number | null`(옛 API 에는 없다), `BrawlerResultStatsItem.banRate: number | null`

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `toBrawlerResultStats` 묶음에 더한다(항목의 나머지 필드는 기존 테스트의 값을 쓴다).

```ts
it("banRate 가 없는 옛 응답은 null 로 받는다", () => {
  const result = toBrawlerResultStats({ totalBattleCount: 10, items: [itemWithout("banRate")] });
  expect(result.items[0].banRate).toBeNull();
});

it("banRate 0 은 0 으로, 값은 그대로, null 은 null 로 둔다", () => {
  const result = toBrawlerResultStats({
    totalBattleCount: 10,
    items: [{ ...item, banRate: 0 }, { ...item, banRate: 0.35 }, { ...item, banRate: null }],
  });
  expect(result.items.map((it) => it.banRate)).toEqual([0, 0.35, null]);
});
```

- [ ] **Step 2: 실패를 확인한다.** `/opt/homebrew/bin/pnpm exec vitest run src/domains/statistics/model.test.ts` → FAIL.

- [ ] **Step 3: 구현한다.** DTO 에 `banRate?: number | null; // 0.0 ~ 1.0. 밴 전투가 없는 범위면 null` 을, 모델에 `banRate: number | null` 을 더하고 `toBrawlerResultStatsItem` 이 `dto.banRate ?? null` 을 넣는다(`||` 를 쓰지 않는다. 0 이 null 이 된다). 화면 컴포넌트는 건드리지 않는다.

- [ ] **Step 4: 통과를 확인한다.** `/opt/homebrew/bin/pnpm exec vitest run` PASS, `/opt/homebrew/bin/pnpm typecheck` PASS(모델 객체를 손으로 만드는 테스트 · 픽스처가 걸리면 `banRate: null` 을 더한다), `/opt/homebrew/bin/pnpm lint` PASS.

- [ ] **Step 5: 커밋.** `feat(frontend): 1인 통계 모델에 밴률 필드를 더한다`

---

### Task 7: 문서 · 버전 · PR

- [ ] **Step 1: `imstargg-backend/docs/stats-battle-data-strategy.md`** 를 고친다. 2.1 의 "패치 기준 통계 테이블 다섯 개", 5.1 의 테이블 표, 5.3 의 잡 목록, 6 의 보관 표, 8 의 엔티티 · 잡 목록에 밴 유형(테이블, 잡 이름, 집계 키, "경쟁전만 · 로비 최저 랭크 · 여섯 슬롯이 모두 찬 전투")을 더하고 "다섯"을 "여섯"으로 고친다. 5.6(다시 채우기)에 "밴 통계를 버릴 때는 체크포인트와 통계 줄을 한 트랜잭션에서 함께 지운다"(설계 10장)를 더한다.
- [ ] **Step 2: `docs/superdomain/DOMAIN.md`** 의 statistics 기능 목록에 밴률을 더한다. superdomain 의 `domain` 스킬로 고친다. 클래스 이름과 구현 세부는 넣지 않는다.
- [ ] **Step 3: 용어 검사.** `/superglossary:check` 로 새 이름(`BrawlerBattleBan…`, `banRate`, `banBattleCount`, `isRanked`)이 사전의 밴 · 비율 · 전투 · 경쟁전과 맞는지 본다. 사전에 "밴률"을 따로 더하지 않는다.
- [ ] **Step 4: 전체 검사.** `env -u SPRING_PROFILES_ACTIVE ./gradlew test ktlintCheck`(백엔드 전체), 프런트 `vitest run` · `typecheck` · `lint`. 모두 PASS 여야 한다.
- [ ] **Step 5: 버전.** `/release` 스킬의 bump 로 core-api(minor: 응답 필드 추가), core-batch(minor: 새 잡), frontend(patch)를 올린다.
- [ ] **Step 6: PR.** 사용자 승인 뒤 `HEAD:refs/heads/feature/brawler-ban-rate` 로 올리고 `develop` 대상 PR 을 연다. 본문에 배포 순서(Task 8)를 적는다.
- [ ] **Step 7: 결정 기록을 제안한다.** 작업을 마치면 superdomain 의 `adr` 스킬로 "밴 통계는 별도 유형 · 별도 테이블, 구간은 로비 최저 랭크, 분모는 밴 슬롯 합"을 기록할지 사용자에게 묻는다.

---

### Task 8: 배포와 확인 (사람 관문. 단계마다 승인을 받는다)

**마감: 지금 패치(11-11)의 밴률을 내려면 Step 4 의 처음 실행이 2026-12-28 02:00(KST) 전에 체크포인트 줄을 만들어야 한다.** 처음 집계와 Step 5 의 확인, 한 번의 재시도까지 그 전에 마치도록 **Step 4 의 CronJob PR 은 늦어도 2026-12-24 까지 병합한다**(그 앞의 호환 릴리스 · 마이그레이션 · core-api · core-batch 배포는 그 전에 끝나 있어야 한다). 놓치면 그 패치의 밴률은 null 로 두고 다음 패치부터 낸다(결정 13). 계획을 실행하는 날 운영의 지금 패치일과 가장 이른 원본 파티션을 다시 본다(2026-12-13: 패치 11-11, 파티션 11-05 ~, 기본 파티션 0줄).

- [ ] **Step 0: 호환 릴리스의 조건을 확인한다.** 옛 core-api 파드 0, 새 버전으로 패치 목록 조회가 된다(호환 릴리스 계획 Task 3 Step 4). 안 되어 있으면 여기서 멈춘다.
  - **2026-12-14 바뀜(사용자 결정):** 호환 PR(#191)과 밴 PR(#193)을 한 릴리스로 낸다. 차례는 마이그레이션 → core-api(호환 변경 포함) 배포 → **옛 core-api 파드 0 확인** → core-batch 배포 → CronJob PR. 그 확인 전에는 밴 잡과 유형 없는 재집계를 손으로도 돌리지 않는다.
- [ ] **Step 1: 마이그레이션을 적용한다.** 사용자가 요청하면 메인 체크아웃의 DB 도구로 한 트랜잭션에 적용한다: `bin/db live-admin -c "begin read write" -c "set local lock_timeout = '3s'" -f …/V261214__create_brawler_battle_ban_stats.sql -c "commit"`. 확인: `select to_regclass('brawler_battle_ban_stats')` 가 null 이 아니고 `\d` 가 Task 1 의 정의와 같다.
- [ ] **Step 2: main 릴리스 뒤 core-api 를 배포한다.** 확인: 새 파드만 있고, 경쟁전 구간 조회의 항목에 `banRate: null` 이 온다(밴 줄이 아직 없다). 트로피 구간도 null 이다. Redis 가 있는 운영에서 캐시 쓰기 오류 로그가 없다.
- [ ] **Step 3: core-batch 를 배포한다.** 이때부터 재집계 잡을 유형 없이 돌리면 밴 유형도 돈다. 확인: 다음 평소 패치 통계 잡 다섯이 새 이미지로 성공한다.
- [ ] **Step 4: CronJob 을 따로 더한다.** Step 3 의 이미지가 클러스터에 반영된 것을 본 뒤, `imstargg-deploy/apps/prod/core-batch/values.yaml` 의 `trio-battle-result-patch-stats` 뒤에 더하는 PR 을 `main` 으로 낸다(values 를 Step 3 과 함께 내면 옛 이미지로 CronJob 이 먼저 생겨 모르는 잡 이름으로 한 번 실패한다).

  ```yaml
    - name: battle-ban-patch-stats
      # 다른 패치 통계 잡(매 3시간 00 ~ 40분, 한 번에 35 ~ 75초)과 백분위 잡(매시 50분) 사이의 05분.
      # 6시(UTC)의 실행은 노드 자동 업데이트(06:20 ~ 06:55) 전에 끝난다.
      schedule: "5 */3 * * *"
      args:
        - "java -jar /app/application.jar --job.name=brawlerBattleBanPatchStatsJob"
  ```

  - 분 자리를 정하기 전에 VictoriaLogs 에서 평소 잡 다섯의 최근 소요 시간이 지금도 5분 안쪽인지 본다(2026-11-29 기준 35 ~ 75초). 아니면 분 자리를 다시 고른다.
  - **처음 실행의 시작 시각.** 처음 실행은 패치 범위의 결과형 원본 전부(약 8천만 줄)를 읽어 2 ~ 4시간이 걸릴 것으로 본다(평소 잡의 속도에서 계산한 값이고 재지 않았다). 노드 자동 업데이트(06:20 ~ 06:55 UTC), 파티션 잡(17:00 UTC), DB 호스트 자동 업데이트(19:50 UTC)와 겹치지 않게 **첫 트리거가 00:05 UTC(09:05 KST) 또는 09:05 UTC(18:05 KST)** 가 되도록 PR 을 병합한다. 곧 06:05 ~ 09:05 KST 사이나 15:05 ~ 18:05 KST 사이에 병합한다.
  - 도중에 끊기면 다음 트리거가 체크포인트에서 잇는다. 도는 동안의 트리거는 `concurrencyPolicy: Forbid` 로 건너뛴다.
  - 첫 실행 전에 새 패치가 등록돼 체크포인트를 새로 만들 패치가 둘 이상이면, 첫 패치를 몇 시간 읽는 동안 스텝이 쥔 DB 연결이 쉬다가 끊겨 둘째 패치의 체크포인트를 다시 읽을 때 실행이 한 번 실패할 수 있다(평소 잡의 체크포인트 읽기는 재집계와 달리 새 트랜잭션을 열지 않는다). 통계와 둘째 패치의 체크포인트는 이미 커밋돼 있어 다음 트리거가 이어서 끝낸다. 이 실패 알림은 장애로 보지 않고 다음 실행의 완료 로그를 본다.
- [ ] **Step 5: 처음 실행이 끝난 것과 값을 확인한다.**
  - 끝났는지는 최근 전투 일시가 아니라 그 실행이 상한 id 까지 읽었다는 완료 로그로 본다(VictoriaLogs, 컨테이너 이름 `battle-ban-patch-stats`).
  - **원본과 맞춘다(주된 확인).** 밴 잡의 두 실행 사이에 한다. ① 한 문장으로 밴 유형 체크포인트의 `last_read_battle_id` · `applied_start_date` 와 패치의 `brawler_battle_ban_stats` 줄 전부를 받는다. ② 원본을 날짜마다(`applied_start_date` 부터, 다음 패치가 등록돼 `applied_end_date` 가 있으면 그날까지) 전투 id 8조각으로 나눠 아래 문장으로 센다(조각마다 30초 안. `.superpowers/ban-rate-review-2026-12-13/measure.sh` 의 조각 나누기를 쓴다). ③ 조각을 합쳐 신화+ = Y + L + M, 전설+ = L + M, 마스터+ = M 으로 만든 (구간, 이벤트, 브롤러) → (전투 수, 슬롯 수)가 ① 의 줄과 **정확히** 같아야 한다.

    ```sql
    select case when min_rank >= 19 then 'M' when min_rank >= 16 then 'L' else 'Y' end as lobby,
           event_brawlstars_id, banned, count(*) as battle_count, sum(slots) as total_count
    from (select b.stats_result_battle_id, b.event_brawlstars_id, p.banned_brawler_brawlstars_id as banned,
                 count(*) as slots,
                 min(min(p.brawler_trophies)) over w as min_rank,
                 sum(count(*)) over w as player_count,
                 sum(count(p.banned_brawler_brawlstars_id)) over w as ban_count,
                 max(max(p.team_idx)) over w as max_team_idx,
                 sum(count(*) filter (where p.team_idx = 0)) over w as team0_count
          from stats_result_battle b
          join stats_result_battle_team_player p
            on p.battle_date = b.battle_date and p.stats_result_battle_id = b.stats_result_battle_id
          where b.battle_date = :날짜 and b.type = 'soloRanked'
            and b.result in ('victory', 'defeat', 'draw')
            and b.teams is null
            and b.stats_result_battle_id between :조각_시작 and :조각_끝
            and b.stats_result_battle_id <= :last_read_battle_id
          group by b.stats_result_battle_id, b.event_brawlstars_id, p.banned_brawler_brawlstars_id
          window w as (partition by b.stats_result_battle_id)) t
    where player_count = 6 and ban_count = 6 and max_team_idx = 1 and team0_count = 3 and min_rank >= 13
    group by 1, 2, 3
    ```

  - 구간 × 이벤트마다 `total_count` 합이 6 으로 나누어떨어진다. 어느 브롤러도 밴률이 1 을 넘지 않는다.
  - 마스터+ 상위 밴률이 2026-12-13 측정(빈스 64.6%, 선더 프로그 56.2%, 에드거 35%, 루 34.6%. 11-27 ~ 12-09)과 차례 · 크기가 비슷하다.
  - API: 경쟁전 구간 조회에 `banRate` 값이 오고 트로피 구간은 null 이다. 통계 캐시가 30분이라 첫 실행이 끝나고 30분이 지난 뒤에 본다(그 전에는 진행 중의 값이나 null 이 남아 있을 수 있다).
- [ ] **Step 6: 화면으로 넘어간다.** 디자인 단계(와이어프레임 → 시안 → 디자인 시스템)를 시작하고 승인 뒤 프런트 계획을 따로 쓴다(설계 9장).

**되돌리기** (설계 10장 그대로)

- 밴 기능만 되돌린다: ~~core-api 를 호환 릴리스 버전으로 내린다. DB 는 손대지 않는다.~~ 2026-12-14 부터 호환 변경이 따로 릴리스되지 않아 앞 릴리스(core-api 1.8.1)는 호환 앞이다. 밴 잡이 한 번이라도 돌았으면 아래의 '호환 릴리스 앞으로 내릴 때' 차례대로 내린다. 먼저 고쳐서 다시 내는 쪽을 본다.
- 밴 잡을 멈춘다: values 에서 CronJob 을 빼서 낸다. 이미 뜬 Job 파드가 끝났는지 따로 본다.
- 밴 통계를 버린다(호환 릴리스 앞으로 내릴 때, 집계가 틀렸을 때): 밴 잡과 재집계를 멈추고 끝난 것을 확인한 뒤 **한 트랜잭션에서** `delete from stats_checkpoint where stats_type = 'BRAWLER_BATTLE_BAN'`(재집계의 음수 패치 번호 줄 포함) → `delete from brawler_battle_ban_stats`. 체크포인트만 지우고 통계 줄을 남기지 않는다(다시 켜면 두 번 더한다).
- 호환 릴리스 앞으로 내릴 때는 위의 지우기 전에 core-batch 를 밴 유형이 없는 버전(1.6.0)으로 먼저 내린다. 밴 유형을 아는 core-batch 가 남아 있으면 유형 없는 재집계가 진짜 체크포인트를 보기 전에 밴 유형의 임시 체크포인트 줄부터 넣어, 내린 core-api 의 패치 목록이 다시 멈춘다. 차례: 밴 잡 · 재집계 멈춤 확인 → core-batch 내림 → 한 트랜잭션 지우기 → core-api 내림.
- 지운 직후에도 통계 캐시(30분)에 지우기 전의 밴률이 남는다. 30분 뒤에 확인한다.
- 마이그레이션 머리의 `drop table` 은 첫 집계 전(밴 체크포인트 줄이 없을 때)에만 쓴다. 체크포인트 줄이 남은 채 테이블만 지웠다 다시 만들면 잡이 체크포인트 뒤부터 읽어 과거 전투가 빠진다.
- 밴 잡을 오래 멈췄다가 다시 켤 때: 그 사이 패치가 등록 · 삭제되거나 패치일이 바뀌었으면, 다시 켜기 전에 바뀐 경계 날짜의 원본 파티션이 아직 있는지 본다(보관 45일). 원본이 지워진 날짜는 범위 맞추기가 빼지 못한 채 범위만 옮겨 통계에 그날의 밴이 남는다. 지워졌으면 그 패치의 밴 통계를 위처럼 버린다(그 패치는 다시 쌓이지 않는다).
