# 해소 1번: 작은 것 셋 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 고정 목록 `PINNED_SOURCE_RULES` 의 §7-9·§7-11·§7-12 여섯 줄을 코드를 고쳐 풀고 목록에서 지운다(47 → 41). 동작은 바꾸지 않는다.

**Architecture:** 워커 스케줄러는 새 Service 를 거쳐 스냅샷을 다시 읽는다. 배치의 알림 잡 이름 셋은 `batch.operation.implement` 의 상수 객체로 내려가고 잡 구성은 그 값을 제 `JOB_NAME` 으로 쓴다. 관리자의 미등록 조회 유형 검사는 Service 로 옮긴다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Batch, JUnit 5 · mockk · AssertJ, Gradle 9.9.1, `architecture-test`(Konsist · ArchUnit).

**Spec:** `docs/superpowers/specs/2026-12-09-resolution-small-three-design.md`(이 항목의 설계), 상위 `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §3, §7, §9.2.

## Global Constraints

- 동작은 그대로다. 알림 제목·로그 문자열, 관리자 API 의 400 과 문구 `미등록 조회는 {유형들} 유형만 받습니다.`, 다시 읽기 실패 때 이전 목록 유지가 바뀌지 않는다.
- 잡 이름 문자열은 바꾸지 않는다: `battleEventRegistrationAlertJob`, `battleEventRotationAlertJob`, `gameVersionAlertJob`(운영 CronJob 의 `--job.name` 이 부른다).
- 고정 목록은 양쪽으로 대조된다. 위반을 푼 태스크가 같은 커밋에서 그 줄을 지운다. 다른 줄은 건드리지 않는다. §7-10 두 줄은 남긴다.
- 운영 코드(`core/*/src/main`)에 새 위반을 만들지 않는다(`:architecture-test:test` 가 잡는다).
- 테스트 클래스에 `@Tag("context")` 를 달지 않는다(베이스 클래스가 이미 단다).
- 백엔드 검사는 `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`, 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 시각은 평일 09:00~18:00 KST 밖(걸리면 같은 날 07시대의 지난 시각, 미래 금지). amend·push 하지 않는다.

## Review Focus

1. 잡 이름이 한 글자라도 바뀌면 운영 CronJob 이 잡을 못 찾는다 → Task 2 의 이름 고정 테스트.
2. 관리자 미등록 조회에 대상이 아닌 유형(GADGET 등)이 오면 500 이 아니라 400 과 같은 문구 → Task 3 의 Service 단위 테스트와 기존 컨트롤러 테스트.
3. 다시 읽기가 실패하면 예외가 스케줄러 밖으로 나가지 않고 이전 목록이 남는다 → Task 1 의 스케줄러 테스트(새 Service 를 거쳐서).
4. 새 Service 가 실제로 DB 의 바뀐 목록을 반영한다(위임이 빠지면 관리자가 바꾼 모드가 반영되지 않는다) → Task 1 의 Service 테스트.
5. 고정 목록에서 엉뚱한 줄을 지우면 운영 검사가 사라진 줄로 실패한다 → 각 태스크의 `:architecture-test:test`.

---

### Task 1: 워커 — 수집 유형 다시 읽기를 Service 로 (§7-9)

**Files:**
- Create: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/application/collection/CollectionEventModeService.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/schedule/collection/CollectionEventModeReloadScheduler.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/worker/brawlstars/implement/collection/CollectionEventModeSnapshot.kt`(KDoc 의 호출자 링크만)
- Test: `imstargg-backend/core/core-worker/src/test/kotlin/com/imstargg/worker/brawlstars/application/collection/CollectionEventModeServiceTest.kt`(새)
- Modify test: `imstargg-backend/core/core-worker/src/test/kotlin/com/imstargg/worker/brawlstars/schedule/collection/CollectionEventModeReloadSchedulerTest.kt`
- Modify: `imstargg-backend/architecture-test/src/test/kotlin/com/imstargg/architecture/ProductionPinnedViolations.kt`(§7-9 한 줄 삭제)

**Interfaces:**
- Produces: `@Service class CollectionEventModeService(private val collectionEventModeSnapshot: CollectionEventModeSnapshot) { fun reload() }` — 스냅샷의 `reload()` 를 부르고, 예외는 그대로 올린다.
- `CollectionEventModeReloadScheduler(private val collectionEventModeService: CollectionEventModeService)` — `reload()` 의 try/catch 와 경고 문구 `통계 수집 모드 다시 읽기 실패, 이전 목록을 유지한다` 는 그대로.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`CollectionEventModeServiceTest`(일반 단위 테스트, 베이스 클래스 없음, mockk 저장소 + 실제 `CollectionEventModeSnapshot`):
```kotlin
@Test
fun `다시 읽으면 DB 의 바뀐 수집 유형을 반영한다`() {
    // given: findAll() 이 처음엔 [20L → RESULT_3VS3], 다음엔 [20L → RESULT_3VS3, 6L → SOLO_SHOWDOWN]
    // snapshot.reload() 로 처음 목록을 읽은 뒤
    // when
    sut.reload()
    // then
    assertThat(snapshot.find(6L)).isEqualTo(CollectionEventModeType.SOLO_SHOWDOWN)
}
```
`CollectionEventModeReloadSchedulerTest` 의 기존 테스트는 `CollectionEventModeReloadScheduler(CollectionEventModeService(snapshot))` 로 만들고 단언은 그대로 둔다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*CollectionEventMode*'`
Expected: 컴파일 실패(`CollectionEventModeService` 없음)

- [ ] **Step 3: Service 를 만들고 스케줄러가 쓰게 한다**

스냅샷 KDoc 의 "[CollectionEventModeReloadScheduler] … 가 주기적으로 다시 읽는다" 를 스케줄러가 Service 를 거쳐 다시 읽는다는 뜻으로 고친다. 고정 목록에서 `// §7-9:` 주석과 그 `Violation(…CollectionEventModeReloadScheduler.kt…)` 를 지운다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test && env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test`
Expected: 모두 BUILD SUCCESSFUL. core-worker 테스트 수는 기준선 127 에서 1 늘어난 128.

- [ ] **Step 5: 커밋**

```bash
git add imstargg-backend/core/core-worker imstargg-backend/architecture-test
git commit -m "refactor(core-worker): 수집 유형 다시 읽기를 Service 로 거쳐 부른다"
```

### Task 2: 배치 — 알림 잡 이름을 implement 로 (§7-11)

**Files:**
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/operation/implement/AlertJobNames.kt`
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/operation/job/BattleEventRegistrationAlertJobConfig.kt`, `BattleEventRotationAlertJobConfig.kt`, `GameVersionAlertJobConfig.kt`(같은 폴더)
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/operation/implement/BattleEventRegistrationAlertItemWriter.kt`, `implement/task/BattleEventRotationAlertTask.kt`, `implement/task/GameVersionAlertTask.kt`, `implement/task/UnregisteredRotationEventAlertTask.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/batch/operation/job/AlertJobNamesTest.kt`(새)
- Modify: `ProductionPinnedViolations.kt`(§7-11 네 줄 삭제)

**Interfaces:**
- Produces: `object AlertJobNames { const val BATTLE_EVENT_REGISTRATION = "battleEventRegistrationAlertJob"; const val BATTLE_EVENT_ROTATION = "battleEventRotationAlertJob"; const val GAME_VERSION = "gameVersionAlertJob" }` in `com.imstargg.batch.operation.implement`.
- 잡 구성 셋의 `companion object` 에 `const val JOB_NAME = AlertJobNames.…` 를 남긴다(다른 코드와 테스트가 `XJobConfig.JOB_NAME` 을 그대로 쓴다). 스텝·파라미터 상수는 그대로.
- 태스크 셋과 Writer 는 잡 구성 대신 `AlertJobNames` 를 import 한다. 태스크의 `private const val JOB_NAME = AlertJobNames.…` 모양을 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`AlertJobNamesTest`(일반 단위 테스트, `job` 패키지라 잡 구성을 볼 수 있다):
```kotlin
@Test
fun `알림 잡 이름은 운영 CronJob 이 부르는 이름 그대로다`() {
    assertThat(BattleEventRegistrationAlertJobConfig.JOB_NAME).isEqualTo("battleEventRegistrationAlertJob")
    assertThat(BattleEventRotationAlertJobConfig.JOB_NAME).isEqualTo("battleEventRotationAlertJob")
    assertThat(GameVersionAlertJobConfig.JOB_NAME).isEqualTo("gameVersionAlertJob")
    assertThat(AlertJobNames.BATTLE_EVENT_REGISTRATION).isEqualTo(BattleEventRegistrationAlertJobConfig.JOB_NAME)
    assertThat(AlertJobNames.BATTLE_EVENT_ROTATION).isEqualTo(BattleEventRotationAlertJobConfig.JOB_NAME)
    assertThat(AlertJobNames.GAME_VERSION).isEqualTo(GameVersionAlertJobConfig.JOB_NAME)
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*AlertJobNamesTest'`
Expected: 컴파일 실패(`AlertJobNames` 없음)

- [ ] **Step 3: 상수 객체를 만들고 잡 구성·태스크·Writer 를 바꾼다**

implement 네 파일에서 `com.imstargg.batch.operation.job.*` import 가 하나도 남지 않게 한다. 고정 목록에서 `// §7-11:` 네 줄과 그 `Violation` 넷을 지운다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test && env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test`
Expected: 모두 BUILD SUCCESSFUL. core-batch 테스트 수는 기준선 502 에서 1 늘어난 503. 기존 알림 잡 테스트 셋(`BattleEventRegistrationAlertJobTest`, `BattleEventRotationAlertJobTest`, `GameVersionAlertJobTest`)과 `GameVersionAlertMessageTest` 가 그대로 통과한다.

- [ ] **Step 5: 커밋**

```bash
git add imstargg-backend/core/core-batch imstargg-backend/architecture-test
git commit -m "refactor(core-batch): 알림 잡 이름을 implement 의 상수로 내린다"
```

### Task 3: 관리자 — 미등록 조회 유형 검사를 Service 로 (§7-12)

**Files:**
- Modify: `imstargg-backend/core/core-admin/src/main/kotlin/com/imstargg/admin/brawlstars/application/ImageService.kt`(`findUnregistered`)
- Modify: `imstargg-backend/core/core-admin/src/main/kotlin/com/imstargg/admin/brawlstars/controller/ImageController.kt`(`getUnregistered`)
- Test: `imstargg-backend/core/core-admin/src/test/kotlin/com/imstargg/admin/brawlstars/application/ImageServiceTest.kt`(테스트 하나 추가)
- Modify: `ProductionPinnedViolations.kt`(§7-12 한 줄 삭제)

**Interfaces:**
- `ImageService.findUnregistered(type: BrawlStarsImageType): UnregisteredImagesResponse` — `type !in ImageTargetReader.TARGET_TYPES` 이면 `ResponseStatusException(HttpStatus.BAD_REQUEST, "미등록 조회는 ${ImageTargetReader.TARGET_TYPES.joinToString()} 유형만 받습니다.")` 를 던진다. 그 밖은 지금과 같다.
- `ImageController.getUnregistered` 는 Service 만 부르고 `ImageTargetReader` 를 import 하지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`ImageServiceTest` 에 추가:
```kotlin
@Test
fun `미등록 조회는 등록 대상이 아닌 유형이면 400 으로 거절한다`() {
    assertThatThrownBy { sut.findUnregistered(BrawlStarsImageType.GADGET) }
        .isInstanceOf(ResponseStatusException::class.java)
        .satisfies({ assertThat((it as ResponseStatusException).statusCode).isEqualTo(HttpStatus.BAD_REQUEST) })
        .hasMessageContaining("미등록 조회는")
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test --tests '*ImageServiceTest'`
Expected: 새 테스트 FAIL(지금 Service 는 `IllegalArgumentException` 을 던진다)

- [ ] **Step 3: 검사를 Service 로 옮기고 컨트롤러에서 뺀다**

고정 목록에서 `// §7-12:` 한 줄과 그 `Violation` 을 지운다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test && env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test`
Expected: 모두 BUILD SUCCESSFUL. core-admin 테스트 수는 기준선 97 에서 1 늘어난 98. `ImageControllerTest` 의 GADGET → 400 이 그대로 통과한다.

- [ ] **Step 5: 커밋**

```bash
git add imstargg-backend/core/core-admin imstargg-backend/architecture-test
git commit -m "refactor(core-admin): 미등록 이미지 조회의 유형 검사를 Service 로 옮긴다"
```

### Task 4: 문서와 전체 확인

**Files:**
- Modify: `imstargg-backend/architecture-test/README.md`(표의 `PINNED_SOURCE_RULES` (47) → (41))
- Modify: `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md`(§7 표의 세 행 — 스케줄러, 태스크 3개와 Writer 1개, 관리자 이미지 컨트롤러 — 의 오른쪽 칸 끝과 §9.2 의 1번 줄 끝에 `해소(2026-12-09, [해소 1번](2026-12-09-resolution-small-three-design.md))`)

- [ ] **Step 1: 고정 목록의 수를 센다**

Run: `cd imstargg-backend && awk '/^val PINNED_SOURCE_RULES/,/^    \)/' architecture-test/src/test/kotlin/com/imstargg/architecture/ProductionPinnedViolations.kt | grep -c 'Violation('`
Expected: `41`(작업 전 47). 다른 목록(`PINNED_CROSS_DOMAIN` 20, `PINNED_WRITE_OWNER` 1, `PINNED_SQL_WRITE_FILES` 4)은 같은 명령으로 세어 그대로다.

- [ ] **Step 2: README 와 스펙에 반영한다**

- [ ] **Step 3: 백엔드 전체 확인**

Run: `cd imstargg-backend && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL. 테스트 수 api 295, admin 98, worker 128, batch 503, architecture-test 49.

- [ ] **Step 4: 커밋**

```bash
git add imstargg-backend/architecture-test/README.md docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md
git commit -m "docs(architecture): 해소 1번으로 고정 목록이 41 줄이 된 것을 반영한다"
```
