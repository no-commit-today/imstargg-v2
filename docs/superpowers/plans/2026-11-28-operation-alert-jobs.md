# 감지·알림 배치를 operation 으로 나누기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로테이션에 새로 나온 미등록 이벤트를 매시 알리는 잡을 더하고, `battleEventSyncJob` 의 알림을 operation 잡으로 떼어 내고, 감지만 하는 잡을 operation 으로 옮긴다.

**Architecture:** core-batch 의 `job.operation` 에 잡 둘을 새로 둔다. 매시 잡은 `window` 인자로 정한 1시간 구간의 로테이션 수집분을 바로 앞 수집분과 견준다. 08:00 잡은 지금 `battleEventSyncJob` 의 알림 세 단계를 그대로 옮긴 것이다. `battleEventSyncJob` 은 경쟁전 이벤트 저장만 남긴다. 상태 테이블은 없다.

**Tech Stack:** Kotlin, Spring Batch 6(Spring Boot 4), Spring Data JPA, QueryDSL, JUnit 5, MockK, AssertJ, H2(PostgreSQL 모드).

**Spec:** `docs/superpowers/specs/2026-11-28-operation-alert-jobs-design.md`

## Global Constraints

- 새 잡 이름: 매시 `battleEventRotationAlertJob`, 08:00 `battleEventRegistrationAlertJob`.
- 그대로 두는 잡 이름·빈 이름·일정: `battleEventSyncJob`, `battleEventRotationSyncJob`, `brawlerSyncJob`, `battleEventModeSyncJob`.
- 매시 잡의 구간: 인자 `window`(UTC epoch 초 ÷ 3600 의 몫)에서 W = `window × 3600` 초. 구간은 [W − 3000초, W + 600초)이고 시작 포함, 끝 제외다. 예: `window=498841` → [2026-11-28T00:10:00Z, 2026-11-28T01:10:00Z).
- 매시 알림 제목: `[battleEventRotationAlertJob] 미등록 배틀 이벤트 첫 등장`. 내용은 지금 미등록 알림과 같은 세 줄이다.
  ```
  eventBrawlStarsId={이벤트 id},
  modeBrawlStarsId={모드 id},
  map={맵 이름}
  ```
- 08:00 알림 제목: `[battleEventRegistrationAlertJob] 미등록 배틀 이벤트 감지`, `[battleEventRegistrationAlertJob] 배틀 이벤트 불일치`. 내용은 지금과 같다.
- 알림은 `AlertCommand.builder().warn()` 이다. 전송 예외는 잡지 않는다(잡이 실패하고 `JobFailureAlertListener` 가 알린다).
- 테스트 하위 클래스에 `@Tag("context")` 를 붙이지 않는다. `CoreBatchContextTest` 가 이미 갖고 있다.
- 백엔드 명령은 `imstargg-backend` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …` 로 돌린다. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋 전에 `:core:core-batch:ktlintFormat` 다음 `:core:core-batch:ktlintCheck` 를 돌린다. db-core 를 고쳤으면 `:infrastructure:db-core:ktlintFormat :infrastructure:db-core:ktlintCheck` 도 돌린다.
- 커밋 메시지 끝에 정확히 이 줄을 둔다: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- 평일 09~18시(KST)에 커밋하게 되면 커밋 시각을 그날 18시 이후나 08시 이전으로 옮긴다(`GIT_AUTHOR_DATE`, `GIT_COMMITTER_DATE`). 미래 시각은 쓰지 않는다. 주말은 그대로 둔다.
- CI 에 Redis 가 없고 테스트 DB 는 H2 다.

## Review Focus

1. 같은 시각의 크론 재시도(같은 `window`): 이미 끝난 인스턴스는 다시 돌지 않아야 한다 → Task 1 잡 테스트.
2. `window` 가 없는 실행: 0번 구간을 조용히 처리하지 말고 인자 검증에서 실패해야 한다 → Task 1 잡 테스트.
3. 한 수집분에 같은 이벤트가 두 슬롯에 있음: 알림은 한 건 → Task 1 태스크 테스트.
4. 로테이션 저장이 10분 넘게 늦어 다음 구간에 든 수집분: 구간 경계로 다음 실행이 처리 → Task 1 경계 테스트.
5. `battleEventSyncJob` 이 미등록 이벤트를 만나도 알리지 않고 경쟁전 이벤트는 저장 → Task 2 잡 테스트.

---

### Task 1: 매시 첫 등장 알림 잡

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/event/repository/BattleEventRotationJpaRepository.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/operation/BattleEventRotationAlertWindow.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/support/parameter/WindowJobParameter.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/operation/task/BattleEventRotationAlertTask.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/operation/BattleEventRotationAlertJobConfig.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/operation/BattleEventRotationAlertWindowTest.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/job/operation/task/BattleEventRotationAlertTaskTest.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/job/operation/BattleEventRotationAlertJobTest.kt`

**Interfaces:**
- Produces:
  - `BattleEventRotationJpaRepository.findTopByCollectedAtLessThanOrderByCollectedAtDesc(collectedAt: Instant): BattleEventRotationEntity?`
  - `data class BattleEventRotationAlertWindow(val start: Instant, val end: Instant)` with `companion fun of(window: Long): BattleEventRotationAlertWindow`
  - `open class WindowJobParameter { open var window: Long? }`, `KEY = "window"`(`DateJobParameter` 와 같은 모양)
  - `BattleEventRotationAlertTask.alert(window: Long)`
  - `BattleEventRotationAlertJobConfig.JOB_NAME = "battleEventRotationAlertJob"`, `STEP_NAME = "battleEventRotationAlertStep"`

- [ ] **Step 1: 구간 계산의 단위 테스트를 쓴다**

`BattleEventRotationAlertWindowTest`(일반 단위 테스트, 스프링 없음):
- `window 의 시각 10분 전 1시간 구간을 만든다`: `of(498841)` → `start == Instant.parse("2026-11-28T00:10:00Z")`, `end == Instant.parse("2026-11-28T01:10:00Z")`.
- `이어지는 window 의 구간은 겹치지 않고 이어진다`: `of(498841).end == of(498842).start`.

- [ ] **Step 2: 실패를 본다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.domain.operation.BattleEventRotationAlertWindowTest'`
Expected: 컴파일 실패(`BattleEventRotationAlertWindow` 없음).

- [ ] **Step 3: `BattleEventRotationAlertWindow.of` 를 만든다**

`start = Instant.ofEpochSecond(window * 3600 - 3000)`, `end = Instant.ofEpochSecond(window * 3600 + 600)`. KDoc 에 "매시 10분 실행, 앞 시각 10분부터 이번 시각 10분까지, 이어지고 겹치지 않아 수집분마다 한 번만 처리된다"를 적는다.

- [ ] **Step 4: 통과를 본다** (같은 명령, PASS)

- [ ] **Step 5: 태스크 테스트를 쓴다**

`BattleEventRotationAlertTaskTest : CoreBatchContextTest()`. 구성은 `UnregisteredRotationEventAlertTaskTest` 를 따른다(저장소 주입, `mockk<AlertManager>(relaxUnitFun = true)`, `cleanUp.all()`, `aBattleEventRotationEntity`·`aBattleEventRotationItemEntity` 픽스처). `WINDOW = 498841L`(구간 KST 09:10 ~ 10:10). 수집 시각은 모두 2026-11-28 KST.

| 테스트 | 저장(수집 시각: 이벤트) | 기대 |
|---|---|---|
| `구간의 수집분에 처음 나온 미등록 이벤트를 알린다` | 09:00: 없음, 10:00: A | 1건. 제목에 `[battleEventRotationAlertJob] 미등록 배틀 이벤트 첫 등장`, 내용에 `eventBrawlStarsId=A`, `modeBrawlStarsId=`, `map=` |
| `앞 수집분에도 있던 이벤트는 알리지 않는다` | 09:00: A, 10:00: A | 0건 |
| `등록된 이벤트는 알리지 않는다` | 09:00: 없음, 10:00: A, A 를 `battle_event` 에 등록 | 0건 |
| `한 수집분의 두 슬롯에 같은 이벤트가 있어도 한 번만 알린다` | 09:00: 없음, 10:00: A·A(슬롯 다름) | 1건 |
| `구간의 수집분이 둘이면 각자 앞 수집분과 견준다` | 09:00: 없음, 09:30: A, 10:00: A·B | 2건(A, B) |
| `한 실행에서 같은 이벤트는 한 번만 알린다` | 09:00: 없음, 09:20: A, 09:40: 없음, 10:00: A | A 1건 |
| `로테이션에서 빠졌다가 다시 나온 미등록 이벤트는 다시 알린다` | 08:00: A, 09:00: 없음, 10:00: A | 1건 |
| `구간에 수집분이 없으면 알리지 않는다` | 09:00: A | 0건 |
| `앞 수집분이 없으면 알리지 않는다` | 10:00: A(유일한 수집분) | 0건 |
| `구간 시작 시각의 수집분은 처리한다` | 09:00: 없음, 09:10:00: A | 1건 |
| `구간 끝 시각의 수집분은 처리하지 않는다` | 09:00: 없음, 10:10:00: A | 0건 |

"없음" 수집분은 다른 이벤트 하나(예: 등록된 이벤트)를 담아 저장한다.

- [ ] **Step 6: 실패를 본다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.job.operation.task.BattleEventRotationAlertTaskTest'`
Expected: 컴파일 실패.

- [ ] **Step 7: 저장소 메서드와 `BattleEventRotationAlertTask.alert(window: Long)` 를 만든다**

생성자: `alertManager`, `battleEventJpaRepository`, `battleEventRotationJpaRepository`, `battleEventRotationItemJpaRepository`. 순서:
1. `BattleEventRotationAlertWindow.of(window)` 구간의 수집분을 `findAllByCollectedAtGreaterThanEqualAndCollectedAtLessThan` 으로 읽어 `collectedAt` 순으로 둔다. 없으면 로그 후 끝.
2. 수집분마다 `findTopByCollectedAtLessThanOrderByCollectedAtDesc(rotation.collectedAt)` 로 앞 수집분을 찾는다. 없으면 로그 후 그 수집분을 건너뛴다.
3. 이번 항목 중 이벤트 id 가 앞 수집분 항목에 없는 것을 모은다. 한 실행에서 이벤트 id 마다 처음 만난 항목 하나만 남긴다.
4. `battleEventJpaRepository.findAllByBrawlStarsIdIn` 으로 등록된 것을 빼고 남은 것마다 알린다(Global Constraints 의 제목·내용, `log.warn` 도 남긴다).

KDoc 에 적는다: 직전 수집분과 견주는 이유, 구간을 인자로 정하는 이유(저장 잡이 실패해도 같은 두 수집분을 다시 견주지 않는다), 놓치는 경우는 `battleEventRegistrationAlertJob` 이 다음 날 잡는다는 것. 스텝은 트랜잭션 없이 돌므로 항목의 LAZY `battleEventRotation` 을 따라가지 않는다(수집분별로 `findAllByBattleEventRotation` 으로 읽는다).

- [ ] **Step 8: 통과를 본다** (같은 명령, PASS)

- [ ] **Step 9: 잡 테스트를 쓴다**

`BattleEventRotationAlertJobTest : CoreBatchContextTest()`. `BattleEventSyncJobTest` 처럼 `JobOperator` 와 `@Qualifier(BattleEventRotationAlertJobConfig.JOB_NAME) Job` 을 주입하고, `@MockkBean(relaxUnitFun = true) AlertManager` 를 둔다(`BrawlStarsNewsCollectJobTest` 참고).
- `실행 인자로 받은 window 구간의 첫 등장 미등록 이벤트를 알린다`: 09:00 없음 / 10:00 A 저장, `addString("window", "498841")` 로 시작 → `BatchStatus.COMPLETED`, 알림 1건.
- `window 없이 실행하면 인자 검증에서 실패한다`: 빈 인자로 `jobOperator.start` → `JobParametersInvalidException`.
- `같은 window 로 다시 실행하면 이미 끝난 실행이라 다시 돌지 않는다`: 두 번째 `start` → 이미 완료된 인스턴스 예외(`JobInstanceAlreadyCompleteException`), 알림은 처음 1건뿐.

- [ ] **Step 10: 실패를 본다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.job.operation.BattleEventRotationAlertJobTest'`
Expected: 컴파일 실패.

- [ ] **Step 11: `WindowJobParameter` 와 `BattleEventRotationAlertJobConfig` 를 만든다**

- `WindowJobParameter`: `DateJobParameter` 와 같은 모양, `@set:Value("#{jobParameters['window']}") open var window: Long?`.
- 잡: incrementer 없음(`BattleEventSyncJobConfig` 의 KDoc 이유와 같다), `DefaultJobParametersValidator(arrayOf("window"), arrayOf())`, 태스클릿 스텝 하나가 `battleEventRotationAlertTask.alert(windowJobParameter().window!!)`. `@JobScope` 빈 이름 `"battleEventRotationAlertJobWindowJobParameter"`. 공식 API 를 부르지 않으므로 `BrawlStarsApiTasklet` 을 쓰지 않는다.

- [ ] **Step 12: 통과를 보고 형식을 맞춘다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.job.operation.*' --tests 'com.imstargg.core.batch.domain.operation.*' && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:ktlintFormat :infrastructure:db-core:ktlintCheck :core:core-batch:ktlintFormat :core:core-batch:ktlintCheck`
Expected: BUILD SUCCESSFUL.

- [ ] **Step 13: 커밋**

```bash
git add imstargg-backend/infrastructure/db-core imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 로테이션에 처음 나온 미등록 이벤트를 매시 알린다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: `battleEventSyncJob` 의 알림을 08:00 operation 잡으로 떼어 내기

**Files:**
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/operation/BattleEventRegistrationAlertItemWriter.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/operation/BattleEventRegistrationAlertJobConfig.kt`
- Move: `job/brawlstars/task/UnregisteredRotationEventAlertTask.kt` → `job/operation/task/UnregisteredRotationEventAlertTask.kt` (main, `git mv`)
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/brawlstars/BattleEventSyncItemWriter.kt`
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/brawlstars/BattleEventSyncJobConfig.kt`
- Test: Create `src/test/.../job/operation/BattleEventRegistrationAlertItemWriterTest.kt`, `src/test/.../job/operation/BattleEventRegistrationAlertJobTest.kt`
- Test: Move `src/test/.../job/brawlstars/task/UnregisteredRotationEventAlertTaskTest.kt` → `src/test/.../job/operation/task/`
- Test: Modify `src/test/.../job/brawlstars/BattleEventSyncItemWriterTest.kt`, `src/test/.../job/brawlstars/BattleEventSyncJobTest.kt`

**Interfaces:**
- Consumes: 없음(Task 1 과 독립).
- Produces:
  - `open class BattleEventRegistrationAlertItemWriter<T : BaseStatsBattleEntity>(alertManager: AlertManager, battleEventJpaRepository: BattleEventJpaRepository) : ItemWriter<T>`
  - `BattleEventRegistrationAlertJobConfig.JOB_NAME = "battleEventRegistrationAlertJob"`, 스텝 `battleEventRegistrationAlertFromRankBattleStep`, `battleEventRegistrationAlertFromResultBattleStep`, `battleEventRegistrationAlertFromRotationStep`
  - `BattleEventSyncItemWriter<T>(battleEventRankedEventJpaRepository)`: 경쟁전 이벤트 저장만

- [ ] **Step 1: 테스트를 옮기고 나눈다**

- `BattleEventSyncItemWriterTest` 의 알림 테스트 9개(`등록되지 않은 이벤트를 발견하면 경고를 발송한다` ~ `같은 청크에서 앞 전투가 일치해도 뒤 전투가 다르면 불일치를 경고한다`)를 이름 그대로 `BattleEventRegistrationAlertItemWriterTest` 로 옮긴다. sut 는 `BattleEventRegistrationAlertItemWriter<StatsRankBattleEntity>(alertManager, battleEventJpaRepository)`. 미등록 테스트의 제목 단언을 `[battleEventRegistrationAlertJob] 미등록 배틀 이벤트 감지` 로, 불일치 테스트 하나에 `[battleEventRegistrationAlertJob] 배틀 이벤트 불일치` 단언을 더한다.
- `BattleEventSyncItemWriterTest` 에 남은 경쟁전 테스트 6개의 sut 를 `BattleEventSyncItemWriter<StatsRankBattleEntity>(battleEventRankedEventJpaRepository)` 로 바꾸고, `등록되지 않은 이벤트의 경쟁전 전투도 저장한다` 를 더한다: `battle_event` 에 없는 이벤트의 경쟁전 전투 → `findAllByRankedSeasonId(35)` 에 그 이벤트가 있다.
- `UnregisteredRotationEventAlertTaskTest` 를 `job.operation.task` 로 옮긴다(내용은 패키지만).
- `BattleEventRegistrationAlertJobTest`(`@MockkBean(relaxUnitFun = true) AlertManager`): `실행 인자로 받은 날짜의 미등록 이벤트를 알리고 경쟁전 이벤트는 저장하지 않는다` — 등록 안 된 이벤트의 경쟁전 결과 전투(`BattleEventSyncJobTest.soloRankedResultBattle` 과 같은 모양) 저장, `date=2025-08-01` 로 시작 → `COMPLETED`, 알림 1건(제목 `[battleEventRegistrationAlertJob] 미등록 배틀 이벤트 감지`), `findAllByRankedSeasonId(35)` 는 비어 있다.
- `BattleEventSyncJobTest` 에 `@MockkBean(relaxUnitFun = true) AlertManager` 를 두고 `미등록 이벤트가 있어도 알리지 않는다` 를 더한다: 등록 안 된 이벤트의 경쟁전 결과 전투 + 같은 날 로테이션 항목 → `COMPLETED`, 경쟁전 이벤트 저장됨, `verify(exactly = 0) { alertManager.alert(any()) }`.

- [ ] **Step 2: 실패를 본다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.job.operation.*' --tests 'com.imstargg.core.batch.job.brawlstars.BattleEventSync*'`
Expected: 컴파일 실패.

- [ ] **Step 3: 알림을 옮긴다**

- `BattleEventRegistrationAlertItemWriter`: 지금 `BattleEventSyncItemWriter` 의 `checkedEventIds`, `detectEventChanges`, `matches`, `alertUnregisteredEvent`, `alertMismatch` 와 그 KDoc 을 옮긴다. `write` 는 `detectEventChanges` 만 부른다. 제목의 잡 이름은 `BattleEventRegistrationAlertJobConfig.JOB_NAME`.
- `UnregisteredRotationEventAlertTask`: 패키지를 `job.operation.task` 로, `JOB_NAME` 을 `BattleEventRegistrationAlertJobConfig.JOB_NAME` 으로, KDoc 의 단계 이름과 `[BattleEventSyncItemWriter]` 참조를 새 이름으로 고친다.
- `BattleEventRegistrationAlertJobConfig`: 지금 `BattleEventSyncJobConfig` 의 잡 구성(검증기, 세 스텝, 1000건 리더 둘, 라이터 빈 둘, `@JobScope` 날짜 인자)을 새 이름으로 옮긴다. 빈 이름: 날짜 인자 `battleEventRegistrationAlertJobDateJobParameter`, 리더 `battleEventRegistrationAlertRankBattleReader`·`battleEventRegistrationAlertResultBattleReader`, 라이터 `battleEventRegistrationAlertFromRankBattleWriter`·`battleEventRegistrationAlertFromResultBattleWriter`. KDoc 은 지금 잡의 것을 알림 기준으로 옮기고, 매시 `battleEventRotationAlertJob` 이 먼저 알리며 이 잡은 그날 놓친 것과 아직 미등록인 것을 다시 알리는 그물이라고 적는다.
- `BattleEventSyncItemWriter`: 알림 부분과 `alertManager`·`battleEventJpaRepository` 생성자 인자를 지운다. `write` 는 `createRankedEvents` 만.
- `BattleEventSyncJobConfig`: 3단계와 `STEP_3_NAME`, `alertManager`·`battleEventJpaRepository`·`unregisteredRotationEventAlertTask` 인자를 지운다. KDoc 을 "통계 전투에서 경쟁전 맵 목록을 만든다. 등록 상태 알림은 `battleEventRegistrationAlertJob`" 으로 고친다. 잡 이름·스텝 1·2 이름·리더는 그대로.

- [ ] **Step 4: 통과를 보고 형식을 맞춘다**

Run: Step 2 의 명령, 이어서 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:ktlintFormat :core:core-batch:ktlintCheck`
Expected: BUILD SUCCESSFUL.

- [ ] **Step 5: 커밋**

```bash
git add -A imstargg-backend/core/core-batch
git commit -m "refactor(core-batch): 배틀 이벤트 등록 알림을 battleEventSyncJob 에서 operation 잡으로 떼어 낸다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: 브롤러·모드 감지 잡을 operation 으로 옮기기

**Files (모두 `git mv`, 패키지 선언과 import 만 고친다):**
- `job/brawlstars/BrawlerSyncJobConfig.kt` → `job/operation/`
- `job/brawlstars/task/BrawlerSyncTask.kt` → `job/operation/task/`
- `job/brawlstars/BattleEventModeSyncJobConfig.kt` → `job/operation/`
- `job/brawlstars/task/BattleEventModeSyncTask.kt` → `job/operation/task/`
- `domain/brawler/*.kt`(6개) → `domain/operation/`
- Test: `job/brawlstars/task/BrawlerSyncTaskTest.kt` → `job/operation/task/`, `domain/brawler/BrawlerChangeDetectorTest.kt` → `domain/operation/`

**Interfaces:**
- Consumes: `BrawlStarsApiTasklet` 은 `job.brawlstars` 에 그대로 두고 import 한다.
- Produces: 클래스 이름·잡 이름·빈 이름은 바뀌지 않는다.

- [ ] **Step 1: 옮기고 패키지·import 를 고친다**

`git grep -l "core.batch.domain.brawler\|job.brawlstars.BrawlerSync\|job.brawlstars.BattleEventModeSync\|job.brawlstars.task.BrawlerSync\|job.brawlstars.task.BattleEventModeSync"` 가 빈 결과가 될 때까지 고친다.

- [ ] **Step 2: 전체 core-batch 테스트와 형식**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test :core:core-batch:ktlintFormat :core:core-batch:ktlintCheck`
Expected: BUILD SUCCESSFUL. 테스트 수가 옮기기 전과 같다(옮긴 테스트가 사라지지 않았다).

- [ ] **Step 3: 커밋**

```bash
git add -A imstargg-backend/core/core-batch
git commit -m "refactor(core-batch): 브롤러·모드 감지 잡을 operation 으로 옮긴다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: 도메인 정의·배포·버전

**Files:**
- Modify: `docs/superdomain/DOMAIN.md`
- Modify: `imstargg-backend/AGENTS.md` (127행 `동기화 배치(\`brawlerSyncJob\`)` → `감지 알림 배치(\`brawlerSyncJob\`)`)
- Modify: `imstargg-deploy/apps/prod/core-batch/values.yaml`
- Modify: `imstargg-backend/gradle.properties` (release-management 스크립트가 고친다)

- [ ] **Step 1: DOMAIN.md 를 고친다**

`superdomain:domain` 스킬로 고친다. 바꿀 것은 spec 5.5 그대로다.
- operation 역할에 "게임 데이터의 신규·삭제·미등록·불일치를 감지해 운영자에게 알린다"를 더하고 기능·패키지를 맞춘다(core-batch 의 `job.operation`·`domain.operation`).
- brawlstars 규칙에서 "배치는 공식 API 와 비교해 신규·삭제·미등록을 알리기만 한다"를 operation 으로 옮긴다. brawlstars 패키지 목록에서 옮긴 것이 빠지지 않았는지 본다(`job.brawlstars` 는 남는다).
- 관계 표에 operation → brawlstars(데이터 읽기, 공식 API 호출), operation → statistics(통계 전투 읽기)를 더한다.

- [ ] **Step 2: 배포 크론 두 개를 더한다**

`battle-event-sync` 항목 바로 뒤에, 같은 들여쓰기로:

```yaml
  - name: battle-event-registration-alert
    schedule: "0 23 * * *" # 08:00 KST
    args:
      - "java -jar /app/application.jar --job.name=battleEventRegistrationAlertJob date=$(date -u -d '15 hours ago' +%Y-%m-%d)"
  - name: battle-event-rotation-alert
    schedule: "10 * * * *" # 매시 10분
    args:
      - "java -jar /app/application.jar --job.name=battleEventRotationAlertJob window=$(($(date +%s)/3600))"
```

- [ ] **Step 3: core-batch 버전을 올린다**

Run: `python3 .claude/skills/release-management/scripts/bump_version.py core-batch minor --dry-run`, 결과가 `1.2.3-SNAPSHOT → 1.3.0-SNAPSHOT` 이면 `--dry-run` 없이 다시 실행.

- [ ] **Step 4: 이름 검사와 전체 검사**

- `superglossary:check` 스킬로 이 브랜치에서 새로 생긴 이름(클래스·잡·빈·메서드)을 사전과 대조한다. 어긋나면 고치고 해당 테스트를 다시 돌린다.
- Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test :core:core-batch:test :core:core-batch:ktlintCheck :infrastructure:db-core:ktlintCheck`
- Expected: BUILD SUCCESSFUL.

- [ ] **Step 5: 커밋**

```bash
git add docs/superdomain/DOMAIN.md imstargg-backend/AGENTS.md imstargg-deploy/apps/prod/core-batch/values.yaml imstargg-backend/gradle.properties
git commit -m "docs: operation 이 감지 알림을 맡도록 도메인 정의와 배포 크론을 고친다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
