# 범위 맞추기의 하루치 메모리 줄이기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 패치 통계의 집계 결과를 목록으로 복사하지 않고 쓰기로 흘려보내고, 3인 조합 잡의 최대 힙을 60% 로 올린다.

**Architecture:** 집계기의 `toCounts()` 가 `Sequence<PatchStatsCount>` 를 주고, `PatchStatsWriter` 가 그것을 1,000개씩 꺼내 보낸다. 트랜잭션 경계와 불변식은 그대로다. 힙은 배포 값의 3인 조합 잡에만 env 로 준다.

**Tech Stack:** Kotlin, Spring Boot 4, Spring JDBC(`JdbcTemplate`·`TransactionTemplate`), JUnit 5 + AssertJ, H2(테스트), Helm 값 파일.

**Spec:** `docs/superpowers/specs/2026-11-29-patch-stats-range-align-memory-design.md`

## Global Constraints

- 하루가 트랜잭션 하나이고, 읽기와 집계는 트랜잭션 밖에서 한다. 트랜잭션의 첫 문장은 체크포인트 줄의 조건부 갱신이다.
- 빼기는 뺄 수 있을 때만 갱신되고, 갱신되지 않은 키가 있으면 실패해 트랜잭션이 되돌려진다.
- 테이블·컬럼·저장 단위(`CHECKPOINT_BATTLE_COUNT = 100_000`)·읽는 쪽 크기(`READ_PAGE_SIZE = 5000`)·쓰기 묶음(`BATCH_SIZE = 1000`)을 바꾸지 않는다.
- 다섯 집계기를 모두 같은 모양으로 바꾼다. 유형에 따라 다른 길을 두지 않는다.
- 힙 옵션은 3인 조합 잡 하나에만, `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=60` 으로 준다. 요청·한도는 그대로다.
- 백엔드 명령은 `imstargg-backend/` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...` 로 돌린다. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋 앞에 `ktlintFormat` 다음 `ktlintCheck` 를 돌린다. 테스트 클래스에 `@Tag("context")` 를 직접 달지 않는다.
- 커밋 메시지는 한국어이고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 로 끝난다. 커밋 시각은 평일 09~18시(KST) 밖이다.

## Review Focus

1. 뒤 묶음에서 실패하는 더하기: 앞 묶음에서 이미 넣은 줄까지 되돌려져야 한다(넣기가 묶음마다로 당겨졌다). → Task 1
2. 뒤 묶음에 없는 키가 있는 빼기: 앞 묶음에서 뺀 값까지 되돌려져야 한다. → Task 1
3. 없던 키만 든 묶음 다음에 있던 키만 든 묶음: 앞에서 넣은 줄이 뒤의 갱신에 걸리지 않고 끝 상태가 같아야 한다. → Task 1
4. 받은 값이 없는 더하기(맞추기가 끝 날짜만 고칠 때): 체크포인트만 고치고 0 을 돌려준다. → Task 1
5. 쓰기가 받은 `Sequence` 를 한 번만 훑는다(두 번 훑으면 집계 맵을 두 번 돈다). → Task 1 의 테스트가 `constrainOnce()` 로 고정

---

### Task 1: 쓰기가 Sequence 를 받아 묶음마다 보낸다

**Files:**
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/statistics/patch/PatchStatsWriter.kt`
- Modify: 같은 폴더의 `PatchStatsTask.kt`(`save`), `PatchStatsRebuildTask.kt`(`save`), `PatchStatsRangeAligner.kt`(`subtract`·`subtractLast`·`add`·`changeEndDate`)
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/job/statistics/patch/PatchStatsWriterTest.kt`
- Modify(입력 모양만): 같은 폴더의 `PatchStatsTaskTest.kt:820`, `PatchStatsRebuildTaskTest.kt:707`

**Interfaces:**
- Produces:
  ```kotlin
  fun add(table: PatchStatsTable, brawlStarsPatchId: Long, checkpoint: StatsCheckpointUpdate, counts: Sequence<PatchStatsCount>): Int
  fun subtract(table: PatchStatsTable, brawlStarsPatchId: Long, checkpoint: StatsCheckpointUpdate, counts: Sequence<PatchStatsCount>): Int
  fun subtractLast(table: PatchStatsTable, brawlStarsPatchId: Long, checkpointId: Long, version: Long, counts: Sequence<PatchStatsCount>): Int
  ```
  돌려주는 값은 받은 줄 수(`counts` 의 원소 수)다.
- 이 태스크가 끝났을 때 집계기의 `toCounts()` 는 아직 `List` 다. 호출하는 세 곳은 `counts.asSequence()` 로 넘기고, 로그와 합계의 `counts.size` 를 쓰기가 돌려준 값으로 바꾼다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`PatchStatsWriterTest`)

  새 테스트 여섯 개. 키는 `(1L..n).map { listOf<Any>(StatsTierRange.TROPHY_1000_PLUS.name, 15000001L, it) }` 로 만든다.

  ```kotlin
  @Test
  fun `더하기는 묶음마다 쓴다`() {
      // 1,001개를 주고, 1,001번째를 꺼내는 순간 테이블의 줄 수를 센다(쓰기의 트랜잭션 안에서 도는 조회다)
      var rowCountAtSecondChunk = -1
      val counts = sequence {
          keys.forEachIndexed { index, key ->
              if (index == 1000) rowCountAtSecondChunk = resultRowCount()
              yield(count(key, 1, 0, 0, 1, 0))
          }
      }.constrainOnce()

      val rowCount = writer.add(resultTable, patchId, update(checkpoint, 100L), counts)

      assertThat(rowCountAtSecondChunk).isEqualTo(1000)
      assertThat(rowCount).isEqualTo(1001)
      assertThat(resultStats()).hasSize(1001)
  }
  ```

  - `빼기는 묶음마다 쓴다`: 1,001개 키를 값 2 로 넣어 둔다. 1 씩 빼는 `Sequence`(`constrainOnce()`)의 1,001번째를 꺼내는 순간 `total_count = 1` 인 줄이 1,000개다. 돌려준 값 1001, 끝에 모든 줄이 `(1, 0, 0, 1, 0)`.
  - `없던 키의 묶음 다음에 있던 키의 묶음이 와도 끝 상태가 같다`: 키 1001..1500 을 먼저 넣고 키 1..1500 을 더한다. 1,500줄이고 1..1000 은 `(1, 0, 0, 1, 0)`, 1001..1500 은 `(2, 0, 0, 2, 0)`.
  - `더하다 뒤 묶음에서 실패하면 앞 묶음에서 쓴 줄도 되돌아간다`: 1,001번째를 꺼낼 때 `IllegalStateException` 을 던지는 `Sequence`. 통계 줄 0개, 체크포인트 줄의 `snapshot()` 이 그대로.
  - `빼다 뒤 묶음에서 실패하면 앞 묶음에서 뺀 값도 되돌아간다`: 1,000개 키를 넣어 두고 1,001개(마지막 키는 없는 키)를 뺀다. `IllegalStateException`, 통계 줄과 체크포인트 줄이 그대로.
  - `받은 값이 없으면 체크포인트만 고치고 0 을 돌려준다`: `emptySequence()` 로 `add`. 돌려준 값 0, 체크포인트의 `lastReadBattleId` 가 넘긴 값, 통계 줄 0개.

  도우미 `private fun resultRowCount(condition: String = "1 = 1"): Int` 를 더한다(`brawler_battle_result_stats` 에서 `brawlstars_patch_id = patchId and $condition` 인 줄 수).

  기존 호출 41곳은 목록을 `.asSequence()` 로(리터럴은 `sequenceOf(...)` 로) 바꾼다. 단언은 건드리지 않는다.

- [ ] **Step 2: 컴파일이 실패하는 것을 본다**

  Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:compileTestKotlin`
  Expected: FAIL (`Sequence` 를 받는 `add`·`subtract` 가 없다)

- [ ] **Step 3: `PatchStatsWriter` 를 고친다**

  - 세 함수의 시그니처를 위 Interfaces 대로 바꾼다. `transactionTemplate.execute { ... }` 로 줄 수를 돌려준다.
  - 더하기: `counts.chunked(BattleStatsConstants.BATCH_SIZE)` 의 묶음마다 키로 갱신하고, 그 묶음에서 갱신된 줄이 없는 키를 **바로** 넣는다. 갱신되지 않은 키를 묶음 밖으로 모으지 않는다.
  - 빼기: 묶음마다 갱신하고 `requireAllOne()` 한다. `deleteZeroRows` 와 `subtractLast` 의 남은 줄 확인은 모든 묶음 뒤에 그대로 둔다.
  - 줄 수는 묶음의 크기를 더해 센다.
  - 클래스 KDoc 의 "쓰기 순서" 2 를 "묶음(1,000개)마다 키로 갱신하고 그 묶음에서 갱신된 줄이 없는 키를 바로 넣는다"로 고치고, "받은 값을 한 번만 훑으며 목록으로 모으지 않는다. 하루치 3인 조합이 100만 줄을 넘는다"를 한 줄 더한다.

- [ ] **Step 4: 호출하는 세 곳을 맞춘다**

  `aggregator.toCounts()` 의 결과를 `.asSequence()` 로 넘기고, `counts.size` 를 쓰던 로그(`rowCount=`)와 합계를 쓰기가 돌려준 값으로 바꾼다. `PatchStatsRangeAligner.changeEndDate` 는 `emptySequence()` 를 넘긴다. `PatchStatsTaskTest.kt:820` 과 `PatchStatsRebuildTaskTest.kt:707` 의 `counts =` 도 `Sequence` 로 넘긴다.

- [ ] **Step 5: 테스트가 통과하는 것을 본다**

  Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PatchStats*'`
  Expected: PASS

- [ ] **Step 6: 커밋**

  ```bash
  env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:ktlintFormat :core:core-batch:ktlintCheck
  git add imstargg-backend/core/core-batch
  git commit -m "refactor(core-batch): 패치 통계 쓰기가 받은 값을 묶음마다 보낸다"
  ```

### Task 2: 집계기가 Sequence 를 준다

**Files:**
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/patch/PatchStatsAggregator.kt` 와 같은 폴더의 집계기 다섯(`BrawlerBattleResult…`, `BrawlerBattleRank…`, `BrawlerEnemyBattleResult…`, `BrawlerPairBattleResult…`, `BrawlerTrioBattleResult…PatchStatsAggregator.kt`)
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/ResultCountAccumulator.kt`
- Modify: `job/statistics/patch/` 의 `PatchStatsTask.kt`, `PatchStatsRebuildTask.kt`, `PatchStatsRangeAligner.kt`
- Test: `src/test/.../domain/statistics/patch/` 의 집계기 테스트 다섯과 `PatchStatsBotBattleExclusionTest.kt`, `src/test/.../job/statistics/patch/PatchStatsRebuildTaskTest.kt:798`(가짜 집계기)

**Interfaces:**
- Consumes: Task 1 의 `PatchStatsWriter.add`·`subtract`·`subtractLast`(`Sequence` 를 받고 줄 수를 돌려준다)
- Produces:
  ```kotlin
  interface PatchStatsAggregator<TBattle> {
      fun aggregate(battle: TBattle)
      fun toCounts(): Sequence<PatchStatsCount>
  }
  // ResultCountAccumulator
  fun <R> map(transform: (K, ResultCountEmbedded) -> R): Sequence<R>
  ```

- [ ] **Step 1: 테스트를 새 모양에 맞춘다**

  목록에만 있는 연산을 쓰는 자리만 고친다: `assertThat(sut.toCounts())` 는 `assertThat(sut.toCounts().toList())`, `.size` 는 `.count()`, 테스트 안의 `aggregate(...)` 도우미는 `.toCounts().toList()` 를 돌려준다. 가짜 집계기(`PatchStatsRebuildTaskTest.kt:798`)의 반환형을 `Sequence<PatchStatsCount>` 로 바꾼다. 단언 값은 건드리지 않는다.

- [ ] **Step 2: 컴파일이 실패하는 것을 본다**

  Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:compileTestKotlin`
  Expected: FAIL (가짜 집계기의 반환형이 인터페이스와 다르다)

- [ ] **Step 3: 집계기와 누적기를 고친다**

  - `ResultCountAccumulator.map` 이 `counts.asSequence()` 에서 만들어 준다.
  - 다섯 집계기의 `toCounts()` 반환형을 `Sequence<PatchStatsCount>` 로 바꾼다. 1인 순위는 `rankCounts.asSequence().map { ... }` 이다. 키와 값의 순서는 그대로다.
  - `PatchStatsAggregator` 의 KDoc 에 "`toCounts()` 는 훑을 때 키마다 한 줄을 만들어 준다. 목록으로 모아 두지 않는다. 다 훑기 전에 `aggregate` 를 부르지 않는다"를 적는다.

- [ ] **Step 4: 호출하는 세 곳에서 `.asSequence()` 를 걷어 낸다**

  `PatchStatsRangeAligner.DayRead.counts` 의 형을 `Sequence<PatchStatsCount>` 로 바꾼다. `PatchStatsRangeAligner` 의 클래스 KDoc 끝 문단에 "하루를 다 읽은 뒤 집계기를 쥔 채 쓰기를 부른다. 쥐는 것은 집계 맵 하나다"를 더한다.

- [ ] **Step 5: 테스트가 통과하는 것을 본다**

  Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test`
  Expected: PASS

- [ ] **Step 6: 커밋**

  ```bash
  env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:ktlintFormat :core:core-batch:ktlintCheck
  git add imstargg-backend/core/core-batch
  git commit -m "refactor(core-batch): 패치 통계 집계기가 키별 값을 목록으로 모으지 않고 하나씩 준다"
  ```

### Task 3: 3인 조합 잡의 최대 힙

**Files:**
- Modify: `imstargg-deploy/apps/prod/core-batch/values.yaml`(`trio-battle-result-patch-stats`)
- Modify: `imstargg-backend/docs/stats-battle-data-strategy.md`("잡 (core-batch)" 목록의 패치 통계 줄 아래)

- [ ] **Step 1: 배포 값에 env 를 둔다**

  ```yaml
    - name: trio-battle-result-patch-stats
      schedule: "40 */3 * * *"
      # 범위 맞추기가 하루치(100만 키 이상)를 한 번에 쥔다. 기본 최대 힙(한도의 25%, 512MiB)으로는 모자라 이 잡만 올린다.
      # 공통 env 에 두지 않는다 — 워킹셋이 최대 힙을 따라가 모든 잡이 오른다. 차트가 잡 env 와 공통 env 를 그대로 이어 붙이므로 같은 이름을 두 곳에 두지 않는다.
      env:
        - name: JAVA_TOOL_OPTIONS
          value: "-XX:MaxRAMPercentage=60"
      args:
        - "java -jar /app/application.jar --job.name=brawlerTrioBattleResultPatchStatsJob"
  ```

- [ ] **Step 2: 차트로 그려 확인한다**

  `no-commit-today/nct-chart` 의 `Chart.yaml`·`values.yaml`·`templates/` 를 `gh api` 로 스크래치에 받아 `helm template x <chart> -f imstargg-deploy/apps/prod/core-batch/values.yaml` 로 그린다(`helm` 이 없으면 YAML 을 읽어 `jobs[].env` 를 확인하는 것으로 갈음한다).
  Expected: `trio-battle-result-patch-stats` CronJob 의 컨테이너 env 가 `JAVA_TOOL_OPTIONS`, `SPRING_PROFILES_ACTIVE` 둘이고, 나머지 18개 CronJob 의 env 는 `SPRING_PROFILES_ACTIVE` 하나다.

- [ ] **Step 3: 운영 문서에 한 줄 적는다**

  "3인 조합 잡만 최대 힙이 한도의 60% 다(`imstargg-deploy/apps/prod/core-batch/values.yaml`). 범위 맞추기가 하루치를 한 번에 쥐기 때문이다(설계 문서 링크)."

- [ ] **Step 4: 커밋**

  ```bash
  git add imstargg-deploy/apps/prod/core-batch/values.yaml imstargg-backend/docs/stats-battle-data-strategy.md
  git commit -m "chore(deploy): 3인 조합 패치 통계 잡의 최대 힙을 한도의 60% 로 올린다"
  ```

### Task 4: 전체 검사와 메모리 다시 재기

**Files:** 없음(프로브는 리포에 두지 않는다)

- [ ] **Step 1: 전체 검사**

  Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck test` (`imstargg-backend/` 에서)
  Expected: BUILD SUCCESSFUL

- [ ] **Step 2: 프로브로 다시 잰다**

  설계 2장의 프로브를 새 모양으로 고쳐(3인 집계기에 키를 넣고 `toCounts().chunked(1000)` 을 훑어 버린다) 최대 힙 512MiB·SerialGC·상주 90MB 가정으로 돌린다. 프로브 파일은 재고 나서 지운다.
  Expected: 131만 키가 힙 부족 없이 끝난다(고치기 전에는 116만에서 실패했다). 200만 키의 결과와 훑는 동안의 사용량을 함께 적어 둔다.

- [ ] **Step 3: 잰 값을 설계 문서 5.3 아래에 적고 커밋**

  ```bash
  git add docs/superpowers/specs/2026-11-29-patch-stats-range-align-memory-design.md
  git commit -m "docs: 흘려 쓰기 뒤에 다시 잰 메모리를 설계에 적는다"
  ```
