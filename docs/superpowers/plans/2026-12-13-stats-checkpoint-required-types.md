# 체크포인트 필수 유형만 읽기 (호환 릴리스) Implementation Plan

> **2026-12-14 바뀜(사용자 결정):** 이 변경을 따로 릴리스하지 않고 밴 통계(#193)와 한 릴리스로 낸다. Task 3 의 넘어가는 조건(옛 core-api 파드 0)은 그 릴리스의 core-api 배포 뒤 · core-batch 배포 앞에 본다.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** core-api 가 통계 체크포인트를 필수 다섯 유형만 골라 읽게 해서, 뒤에 통계 유형이 더해지거나 지워져도 패치 목록과 통계 화면이 멈추지 않게 한다.

**Architecture:** 체크포인트 조회를 "전부 읽기"에서 "유형 목록으로 읽기"로 바꾸고, 패치 선택 규칙이 enum 전체가 아니라 이름으로 적은 다섯 유형을 요구하게 한다. 밴 기능은 들어 있지 않다. 이 릴리스가 [밴 통계 백엔드 계획](2026-12-13-brawler-ban-rate-backend.md)의 모든 단계가 되돌아갈 수 있는 바닥이다.

**Tech Stack:** Kotlin, Spring Boot 4, Spring Data JPA, JUnit 5 + AssertJ. 테스트 DB 는 H2.

**Spec:** `docs/superpowers/specs/2026-12-13-brawler-ban-rate-design.md` (결정 11 · 17, 7.3장, 10장의 순서 0, 12장의 패치 선택 테스트)

## Global Constraints

- 브랜치는 `develop` 에서 딴 `feature/stats-checkpoint-required-types` 다. 이 워크트리의 브랜치 이름은 `feature-ranked-ban-rate` 이고 밴 계획의 커밋도 같은 로컬 브랜치에 이어 쌓인다. 그래서 이 계획의 마지막 커밋 해시를 적어 두고 **`<그 해시>:refs/heads/feature/stats-checkpoint-required-types`** 로 올린다(`HEAD` 로 올리면 밴 커밋이 딸려 간다). 밴 커밋을 쌓기 전에 올리면 `HEAD` 여도 된다.
- 밴 기능과 한 릴리스로 묶지 않는다(설계 10장: "0 과 2 는 한 릴리스로 묶지 않는다").
- 필수 다섯 유형은 `BRAWLER_BATTLE_RESULT`, `BRAWLER_BATTLE_RANK`, `BRAWLER_ENEMY_BATTLE_RESULT`, `BRAWLER_PAIR_BATTLE_RESULT`, `BRAWLER_TRIO_BATTLE_RESULT` 다. `StatsType.entries` 로 적지 않고 이름으로 적는다.
- 응답 모양, 캐시에 담는 타입, 캐시 키(`'v3:statsPatches'`)는 바뀌지 않는다.
- 백엔드 명령은 `imstargg-backend` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …` 로 돌린다. 같은 워크트리에서 gradlew 를 둘 동시에 돌리지 않는다.
- 커밋 · push · PR · 배포는 사용자가 그때 요청하거나 승인한 뒤에 한다. 커밋 메시지는 Conventional Commits 이고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 로 끝낸다.
- 테스트 클래스에 `@Tag("context")` 를 따로 적지 않는다(기반 클래스가 이미 갖고 있다).

## Review Focus

1. `stats_checkpoint` 에 모르는 `stats_type` 문자열이 든 줄이 있을 때 패치 목록 조회가 성공해야 한다 → Task 1 · Task 2 의 테스트.
2. 필수 다섯 중 하나라도 줄이 없거나 최근 전투 일시가 비면 그 패치는 고를 수 없어야 한다(지금 동작 그대로) → Task 2 의 기존 테스트가 고정한다.
3. 재집계의 임시 체크포인트(음수 패치 번호) 줄은 지금처럼 무시돼야 한다 → `StatsPatchesTest` 의 기존 테스트(108행 부근)가 고정한다. 픽스처만 바꾸고 단언은 그대로 둔다.
4. 필수 유형 목록을 빈 목록으로 넘기면 조회가 빈 결과를 준다(실패하지 않는다) → Task 1 의 테스트.
5. 패치가 없거나 체크포인트가 없으면 빈 목록이다 → `StatsPatchRepositoryTest` 의 기존 테스트.

---

### Task 1: 체크포인트를 유형 목록으로 읽는 조회 (db-core)

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/repository/StatsCheckpointJpaRepository.kt`
- Test: `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/repository/StatsCheckpointJpaRepositoryTest.kt`

**Interfaces:**
- Produces: `fun findAllByStatsTypeIn(statsTypes: Collection<StatsType>): List<StatsCheckpointEntity>`

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 기존 `aCheckpoint` 픽스처를 쓴다. 모르는 유형의 줄은 엔티티로 만들 수 없으므로 `EntityManager`(생성자 주입)의 네이티브 문장으로 넣는다.

```kotlin
@Test
fun `유형 목록에 든 유형의 줄만 준다`() {
    sut.saveAll(
        listOf(
            aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 1L),
            aCheckpoint(StatsType.BRAWLER_BATTLE_RANK, patchId = 1L),
            aCheckpoint(StatsType.BRAWLER_PAIR_BATTLE_RESULT, patchId = 1L),
        ),
    )

    val result = sut.findAllByStatsTypeIn(listOf(StatsType.BRAWLER_BATTLE_RESULT, StatsType.BRAWLER_BATTLE_RANK))

    assertThat(result.map { it.statsType })
        .containsExactlyInAnyOrder(StatsType.BRAWLER_BATTLE_RESULT, StatsType.BRAWLER_BATTLE_RANK)
}

@Test
fun `모르는 유형 값이 든 줄이 있어도 유형 목록으로는 읽힌다`() {
    sut.saveAndFlush(aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 1L))
    entityManager
        .createNativeQuery(
            "insert into stats_checkpoint " +
                "(stats_type, brawlstars_patch_id, last_read_battle_id, applied_start_date, version, created_at, updated_at) " +
                "values ('STATS_TYPE_FROM_THE_FUTURE', 1, 0, date '2026-11-12', 0, now(), now())",
        ).executeUpdate()
    entityManager.clear()

    val result = sut.findAllByStatsTypeIn(StatsType.entries)

    assertThat(result.map { it.statsType }).containsExactly(StatsType.BRAWLER_BATTLE_RESULT)
    assertThatThrownBy { sut.findAll() } // 전부 읽으면 실패한다는 것이 이 조회를 둔 까닭이다
}

@Test
fun `빈 유형 목록이면 빈 결과를 준다`() {
    sut.saveAndFlush(aCheckpoint(StatsType.BRAWLER_BATTLE_RESULT, patchId = 1L))

    assertThat(sut.findAllByStatsTypeIn(emptyList())).isEmpty()
}
```

- [ ] **Step 2: 실패를 확인한다.**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*StatsCheckpointJpaRepositoryTest'`
Expected: 컴파일 실패(`findAllByStatsTypeIn` 없음).

- [ ] **Step 3: `findAllByStatsTypeIn` 을 Spring Data 의 이름 규칙 메서드로 더한다.** `findAllByStatsType` 은 그대로 둔다(배치가 쓴다).

- [ ] **Step 4: 통과를 확인한다.** 같은 명령 PASS. 둘째 테스트가 걸리면 두 가지를 본다. ① 네이티브 insert 가 거부되면 H2 가 만든 스키마에 `stats_type` 의 enum 체크 제약이 붙은 것이다. 엔티티가 `columnDefinition = "varchar(45)"` 라 붙지 않는 것이 맞으므로, 붙었다면 그 사실을 보고하고 멈춘다(제약을 지우는 문장을 테스트에 넣지 않는다). ② `findAll()` 이 실패하지 않으면(H2 가 모르는 enum 문자열을 읽어 내면) 그 단언 한 줄만 지우고 까닭을 주석으로 남긴다.

- [ ] **Step 5: 커밋.** `feat(db-core): 통계 체크포인트를 유형 목록으로 읽는 조회를 더한다`

---

### Task 2: 패치 선택이 필수 다섯 유형만 본다 (core-api)

**Files:**
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/api/statistics/domain/StatsPatches.kt`
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/api/statistics/implement/StatsPatchRepository.kt`
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/api/statistics/domain/StatsPatchesTest.kt`
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/api/statistics/implement/StatsPatchRepositoryTest.kt`
- Test(픽스처만): `…/api/statistics/application/StatsPatchServiceTest.kt`, `…/api/statistics/controller/query/StatsQueryComposerTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `findAllByStatsTypeIn`
- Produces: `StatsPatches.REQUIRED_STATS_TYPES: Set<StatsType>` (companion 의 공개 상수. 밴 계획의 테스트가 쓴다)

- [ ] **Step 1: 테스트를 고치고 더한다.**

  - 네 테스트 파일에서 체크포인트 픽스처를 만드는 `StatsType.entries` 를 모두 `StatsPatches.REQUIRED_STATS_TYPES` 로 바꾼다(`StatsPatchesTest` 108 · 144행, `StatsPatchRepositoryTest` 34 · 36행, `StatsPatchServiceTest` 67행, `StatsQueryComposerTest` 101행). 단언은 고치지 않는다.
  - `StatsPatchesTest` 에 더한다:

```kotlin
@Test
fun `필수 유형은 이름으로 적은 다섯이다`() {
    assertThat(StatsPatches.REQUIRED_STATS_TYPES).containsExactlyInAnyOrder(
        StatsType.BRAWLER_BATTLE_RESULT,
        StatsType.BRAWLER_BATTLE_RANK,
        StatsType.BRAWLER_ENEMY_BATTLE_RESULT,
        StatsType.BRAWLER_PAIR_BATTLE_RESULT,
        StatsType.BRAWLER_TRIO_BATTLE_RESULT,
    )
}
```

  - `StatsPatchRepositoryTest` 에 더한다. 모르는 유형의 줄은 Task 1 과 같은 네이티브 문장으로 넣는다(`EntityManager` 와 `TransactionTemplate` 을 주입해 트랜잭션 안에서 실행한다. 이 클래스는 테스트 트랜잭션이 없다).

```kotlin
@Test
fun `모르는 유형 값이 든 체크포인트 줄이 있어도 패치 목록이 읽힌다`() {
    val ready = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(LocalDate.of(2026, 11, 11), ""))
    val lastBattleAt = Instant.parse("2026-11-20T00:10:00Z")
    statsCheckpointJpaRepository.saveAll(StatsPatches.REQUIRED_STATS_TYPES.map { checkpoint(it, ready.id!!, lastBattleAt) })
    insertCheckpointOfUnknownType(patchId = ready.id!!) // stats_type = 'STATS_TYPE_FROM_THE_FUTURE'

    val result = sut.findStatsPatches()

    assertThat(result.patches.map { it.id }).containsExactly(ready.id)
    assertThat(result.patches.single().lastBattleAt).isEqualTo(lastBattleAt)
}
```

- [ ] **Step 2: 실패를 확인한다.**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests '*StatsPatch*' --tests '*StatsQueryComposerTest'`
Expected: 컴파일 실패(`REQUIRED_STATS_TYPES` 없음).

- [ ] **Step 3: 구현한다.**

  - `StatsPatches.Companion.REQUIRED_STATS_TYPES` 를 위 다섯 이름의 `Set` 으로 둔다.
  - `StatsPatches.create` 는 맨 앞에서 `checkpoints` 를 필수 유형의 줄만 남기고, `containsAll(StatsType.entries)` 를 `containsAll(REQUIRED_STATS_TYPES)` 로 바꾼다. `lastBattleAt` 의 `min()` 은 남긴 줄에서만 나온다. KDoc 의 "다섯 통계 유형 모두"를 "필수 다섯 유형([REQUIRED_STATS_TYPES])"로 고치고, 다른 유형의 체크포인트는 선택과 최근 전투 일시에 넣지 않는다는 문장을 더한다.
  - `StatsPatchRepository.findStatsPatches` 는 `findAll()` 대신 `findAllByStatsTypeIn(StatsPatches.REQUIRED_STATS_TYPES)` 를 부른다. KDoc 의 "체크포인트 줄 전부"를 고치고, 전부 읽으면 모르는 유형 값에서 읽기가 실패한다는 까닭을 한 줄로 적는다.

- [ ] **Step 4: 통과를 확인한다.**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test :infrastructure:db-core:test :architecture-test:test ktlintFormat ktlintCheck`
Expected: 모두 PASS. `ktlintFormat` 이 고친 파일이 있으면 함께 커밋한다.

- [ ] **Step 5: 커밋.** `fix(core-api): 패치 선택이 필수 다섯 유형의 체크포인트만 읽는다`

---

### Task 3: 버전 · PR · 릴리스 · 넘어가는 조건 (사람 관문)

코드를 쓰는 태스크가 아니다. 단계마다 사용자 승인을 받는다.

- [ ] **Step 1: 버전을 올린다.** `/release` 스킬의 bump 로 core-api 를 patch 만큼 올린다(계획을 쓸 때 `develop` 은 `1.8.0` 이었고 #188 이 열려 있었다. 실제로는 #188 과 릴리스 2026.12.10(1.8.1)이 먼저 나가 2026-12-14 에 `1.8.1 → 1.8.2-SNAPSHOT` 으로 올려 따로 PR #191 로 냈다. 마감(2026-12-28 02:00 KST)까지 여유가 있어 hotfix 로 내지 않는다).
- [ ] **Step 2: PR 을 연다.** 설계 문서 · 두 계획 문서를 같은 브랜치의 `docs:` 커밋으로 함께 올린다. `develop` 대상 PR 을 열고 `pr-test.yml` 의 backend-test 통과를 본다.
- [ ] **Step 3: main 릴리스와 core-api 배포.** `/release` 스킬의 prepare → main PR → `Deploy` 워크플로(core-api).
- [ ] **Step 4: 넘어가는 조건을 확인한다(설계 10장 순서 0).**
  - 옛 core-api 파드가 하나도 없다. 배포 워크플로는 이미지 태그 커밋에서 끝나므로 클러스터에서 본다(cAdvisor 지표의 파드 이미지, ArgoCD 동기화 지표, VictoriaLogs 의 기동 버전).
  - 새 버전으로 `GET /v1/statistics/patches`(패치 목록)와 통계 화면(`/brawlers`)이 된다.
  - 둘 다 확인하기 전에는 밴 계획의 마이그레이션 뒤 단계(core-batch 배포, CronJob, 유형 없는 재집계)를 하지 않는다.

## Self-Review 메모

- 설계의 "패치의 최근 전투 일시에 밴 유형을 넣지 않는다"는 이 계획에서 코드로 들어가지만(Task 2 Step 3 의 걸러 내기), 여섯째 유형이 아직 없어 테스트로 고정하지 못한다. 그 테스트는 밴 계획 Task 3(enum 을 더하는 태스크)에 있다.
