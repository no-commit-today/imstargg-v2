# 새 게임 버전 알림 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 게임 데이터 공개 리포에 새 게임 버전 폴더가 올라오면, 다음 날 09:40 KST 실행이 디스코드로 한 번 알리는 operation 배치 잡을 더한다.

**Architecture:** core-batch 의 `job.operation` 에 잡 하나를 둔다. 실행 인자 `window`(UTC epoch 일)로 정한 24시간 구간에 커밋 시각이 든 `master` 커밋마다, 최상위 폴더를 첫째 부모의 것과 견줘 새로 생긴 게임 버전 폴더를 찾는다. GitHub 은 `support.github` 의 클라이언트로 인증 없이 읽는다. 상태 테이블은 없다.

**Tech Stack:** Kotlin, Spring Batch 6(Spring Boot 4), Spring `RestClient`, Jackson 3(`tools.jackson`), JUnit 5, MockK, AssertJ, `MockRestServiceServer`.

**Spec:** `docs/superpowers/specs/2026-11-30-brawler-info-update-automation-design.md`

## Global Constraints

- 잡 이름 `gameVersionAlertJob`, 스텝 `gameVersionAlertStep`, window 인자 빈 `gameVersionAlertJobWindowJobParameter`, CronJob `game-version-alert`. 이름은 Task 1 에서 용어 사전과 대조한 뒤 확정한다. 바뀌면 이 계획의 모든 자리를 함께 바꾼다.
- 리포 `tailsjs/brawl-stars-assets`, 브랜치 `master`.
- 구간: W = `window × 86400 + 2400` 초. 구간은 [W − 86400초, W)이고 시작 포함, 끝 제외다. 예: `window=20762` → [2026-11-04T00:40:00Z, 2026-11-05T00:40:00Z).
- 커밋 시각은 committer 시각(`commit.committer.date`)이다. GitHub 커밋 목록의 `since`·`until` 이 committer 시각으로 거른다(2026-11-30 확인: 병합 커밋 `a4b1d06` 은 author 03:25:08, committer 03:29:19 UTC 이고 03:26~03:30 으로 거를 때만 나온다). `until` 이 끝을 포함할 수 있으므로 받은 뒤 [start, end) 로 다시 거른다.
- 게임 버전 폴더: 최상위 폴더(트리 항목의 `type` 이 `tree`) 가운데 이름이 `^\d+(\.\d+)+$` 인 것. `CN-…`, `.github`, `.vscode` 는 아니다.
- 견주는 대상은 첫째 부모(`parents[0]`)다. 부모가 없는 커밋은 견주지 않고 넘어간다(로그만).
- 알림 제목 `[gameVersionAlertJob] 새 게임 버전`. `AlertCommand(title, content, ex = null)` 로 만든다(`warn()` 을 쓰지 않는다. 문제가 아니라 소식이다). 내용(게임 버전이 하나일 때):
  ```
  게임 버전 70.648
  커밋 437af4bf141583719a77f4fc83d8763154191484
  커밋 시각 2026-11-05 03:22 KST
  https://github.com/tailsjs/brawl-stars-assets/tree/437af4bf141583719a77f4fc83d8763154191484/70.648
  ```
  여럿이면 `게임 버전` 줄을 모두 먼저, 이어서 `커밋`·`커밋 시각`, 끝에 주소 줄을 버전마다 적는다. 버전은 숫자 마디 순(`71.9` < `71.10`). 시각 형식은 `NewsArticleAlertMessage` 와 같은 `yyyy-MM-dd HH:mm 'KST'`(`KOREA_ZONE`)다.
- 알림에 스킬 명령을 싣지 않는다.
- GitHub 요청: `https://api.github.com` 아래, 헤더 `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`, `User-Agent: core-batch`. 인증 토큰을 쓰지 않는다. 새 비밀 값과 설정 키를 더하지 않는다.
- 200 이 아닌 응답은 `RestClient` 의 예외를 그대로 둔다. 모양이 다른 응답은 `GitHubResponseException` 이다. 잡은 예외를 잡지 않는다(잡이 실패하고 `JobFailureAlertListener` 가 알린다).
- 테스트 하위 클래스에 `@Tag("context")` 를 붙이지 않는다. `CoreBatchContextTest` 가 이미 갖고 있다. 시험은 네트워크 없이 돈다.
- 백엔드 명령은 `imstargg-backend` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …` 로 돌린다. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋 전에 `:core:core-batch:ktlintFormat` 다음 `:core:core-batch:ktlintCheck` 를 돌린다.
- 커밋 메시지 끝에 정확히 이 줄을 둔다: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- 평일 09~18시(KST)에 커밋하게 되면 커밋 시각을 그날 18시 이후나 08시 이전으로 옮긴다(`GIT_AUTHOR_DATE`, `GIT_COMMITTER_DATE`). 미래 시각은 쓰지 않는다. 주말은 그대로 둔다.

## Review Focus

1. GitHub 의 `until` 이 끝을 포함해 구간 끝 시각(00:40:00)의 커밋이 두 구간에 다 나옴: 이 구간에서는 보지 않고 다음 구간에서 한 번만 → Task 3 태스크 테스트.
2. 같은 날 크론 재시도(같은 `window`): 끝난 인스턴스는 다시 돌지 않아 알림이 두 번 가지 않음 → Task 3 잡 테스트.
3. 하루에 커밋이 100개 이상(리포 정리·이력 다시 쓰기): 쪽을 넘기지 않으므로 조용히 일부만 보지 말고 실패 → Task 2 클라이언트 테스트.
4. 최상위 트리가 잘림(`truncated: true`): 폴더를 다 못 본 채 "새 폴더"를 판정하지 말고 실패 → Task 2 클라이언트 테스트.
5. 이력을 다시 써서 부모 없는 커밋이 구간에 듦: 지난 버전 폴더 수백 개를 새 버전으로 알리지 않음 → Task 3 태스크 테스트.

---

### Task 1: 용어 등록과 구간·판정·알림 문구

**Files:**
- Modify: `docs/superglossary/glossary.md`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/operation/GameVersionAlertWindow.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/operation/GameVersionDetector.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/operation/GameVersionAlertMessage.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/operation/GameVersionAlertWindowTest.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/operation/GameVersionDetectorTest.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/operation/GameVersionAlertMessageTest.kt`

**Interfaces:**
- Produces:
  - `data class GameVersionAlertWindow(val start: Instant, val end: Instant)`, `GameVersionAlertWindow.of(window: Long): GameVersionAlertWindow`
  - `object GameVersionDetector { fun detect(folderNames: Set<String>, parentFolderNames: Set<String>): List<String> }` — 새로 생긴 게임 버전 폴더 이름을 숫자 마디 순으로
  - `object GameVersionAlertMessage { fun of(repository: String, commitSha: String, committedAt: Instant, gameVersions: List<String>): AlertCommand }`

- [ ] **Step 1: 용어 사전에 낱말을 더한다**

`superglossary:glossary` 스킬로 더한다. 커밋(commit, Git 의 커밋 하나), 폴더(folder, 저장소의 디렉터리. 게임 데이터 공개 리포의 버전 폴더), 부모(parent, 커밋의 바로 앞 커밋)다. 이미 있는 게임 버전(game version)·알림(alert)·감지(detect)·창(window)은 그대로 쓴다. 스킬이 다른 영문을 정하면 이 계획의 이름을 그에 맞춘다.

- [ ] **Step 2: 실패하는 시험을 쓴다**

`GameVersionAlertWindowTest`(`BattleEventRotationAlertWindowTest` 의 모양):
- `window 의 하루 전 00시 40분부터 그날 00시 40분까지의 구간을 만든다`: `of(20762L)` → start `2026-11-04T00:40:00Z`, end `2026-11-05T00:40:00Z`.
- `이어지는 window 의 구간은 겹치지 않고 이어진다`: `of(20762L).end == of(20763L).start`.

`GameVersionDetectorTest`:
- `부모에 없던 게임 버전 폴더를 찾는다`: `detect(setOf(".github", ".vscode", "CN-55.100", "69.230", "70.648"), setOf(".github", ".vscode", "CN-55.100", "69.230"))` == `listOf("70.648")`.
- `게임 버전 꼴이 아닌 새 폴더는 빼낸다`: `detect(setOf("69.230", "CN-56.1", "tools"), setOf("69.230"))` == `emptyList()`.
- `같은 버전을 고친 커밋은 폴더가 같아 없다`: `detect(setOf("69.230", "70.648"), setOf("69.230", "70.648"))` == `emptyList()`.

판정 시험의 사례는 spec 3.2 에서 16개 커밋에 돌려 본 결과(버전 커밋, 같은 버전의 병합 커밋, 폴더가 이미 있던 커밋, 정리 커밋)를 줄인 것이다. 커밋마다 250개 남짓인 실제 폴더 목록은 시험 자료로 두지 않는다(작성자가 정한 것).
- `여럿이면 숫자 마디 순이다`: `detect(setOf("71.10", "71.9", "62.250"), emptySet())` == `listOf("62.250", "71.9", "71.10")`.
- `마디가 셋인 버전도 게임 버전이다`: `detect(setOf("62.250.0"), emptySet())` == `listOf("62.250.0")`.

`GameVersionAlertMessageTest`:
- `게임 버전 하나의 알림`: `of("tailsjs/brawl-stars-assets", "437af4bf141583719a77f4fc83d8763154191484", Instant.parse("2026-11-04T18:22:32Z"), listOf("70.648"))` 의 `title` 이 `[gameVersionAlertJob] 새 게임 버전`, `content` 가 Global Constraints 의 네 줄과 같고 `ex` 는 null.
- `게임 버전이 여럿이면 버전 줄을 먼저, 주소 줄을 끝에 적는다`: `listOf("71.1", "71.2")` 로 `content` 가 `게임 버전 71.1\n게임 버전 71.2\n커밋 …\n커밋 시각 …\n…/71.1\n…/71.2` 와 같다.

- [ ] **Step 3: 시험이 실패하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.domain.operation.GameVersion*'`
Expected: 컴파일 실패(클래스 없음).

- [ ] **Step 4: 세 파일을 만든다**

- `GameVersionAlertWindow.of`: 상수 `SECONDS_PER_DAY = 86400L`, `END_OFFSET_SECONDS = 40 * 60L`. KDoc 은 `BattleEventRotationAlertWindow` 처럼 구간과 실행 시각(매일 00:40 UTC)을 적는다.
- `GameVersionDetector`: 정규식 `^\d+(\.\d+)+$`, 정렬은 `.` 로 나눈 마디를 수로 견준다(마디 수가 다르면 짧은 쪽이 먼저).
- `GameVersionAlertMessage`: 제목은 `"[${GameVersionAlertJobConfig.JOB_NAME}] 새 게임 버전"` 이 되게 하되, Task 3 전에는 잡 구성이 없으므로 이 파일 안의 상수 `JOB_NAME = "gameVersionAlertJob"` 로 두고 Task 3 에서 잡 구성의 상수를 가리키게 바꾼다. 주소는 `https://github.com/{repository}/tree/{commitSha}/{gameVersion}`.

- [ ] **Step 5: 시험이 통과하는지 본다**

Run: Step 3 의 명령. Expected: PASS.

- [ ] **Step 6: 커밋**

```bash
git add docs/superglossary/glossary.md imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/operation/GameVersion*.kt imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/operation/GameVersion*Test.kt
git commit -m "feat: 새 게임 버전 알림의 구간·판정·문구를 더한다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: GitHub 클라이언트

**Files:**
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/support/github/GitHubClient.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/support/github/GitHubCommit.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/support/github/GitHubResponseException.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/support/github/GitHubClientTest.kt`

**Interfaces:**
- Produces:
  - `data class GitHubCommit(val sha: String, val committedAt: Instant, val parentShas: List<String>)`
  - `class GitHubResponseException(message: String) : RuntimeException(message)`
  - `@Component class GitHubClient(restClientBuilder: RestClient.Builder)`:
    - `fun getCommits(repository: String, branch: String, since: Instant, until: Instant): List<GitHubCommit>` — `GET /repos/{repository}/commits?sha={branch}&since={since}&until={until}&per_page=100`. 시각은 `Instant.toString()`(`2026-11-04T00:40:00Z`).
    - `fun getFolderNames(repository: String, sha: String): Set<String>` — `GET /repos/{repository}/git/trees/{sha}`(재귀 없이) 의 `tree` 가운데 `type == "tree"` 인 항목의 `path`.

- [ ] **Step 1: 실패하는 시험을 쓴다**

`BrawlStarsBlogClientTest` 처럼 `MockRestServiceServer.bindTo(builder)` 로 쓴다. 응답 JSON 은 시험 안의 문자열로 둔다(실제 응답의 필요한 키만).
- `구간의 커밋을 읽는다`: 요청 주소 `https://api.github.com/repos/tailsjs/brawl-stars-assets/commits?sha=master&since=2026-11-04T00:40:00Z&until=2026-11-05T00:40:00Z&per_page=100`, 헤더 셋(Global Constraints)을 `header(...)` 로 본다. 응답 `[{"sha":"437af4bf141583719a77f4fc83d8763154191484","commit":{"committer":{"date":"2026-11-04T18:22:32Z"}},"parents":[{"sha":"cc307ff…"}]}]` → `GitHubCommit("437af4bf…", Instant.parse("2026-11-04T18:22:32Z"), listOf("cc307ff…"))`.
- `병합 커밋은 부모를 순서대로 담는다`: `parents` 둘 → `parentShas` 가 응답 순서 그대로.
- `커밋이 100개면 예외다`: 100개 배열 → `GitHubResponseException`.
- `커밋에 sha 나 committer 시각이 없으면 예외다` → `GitHubResponseException`.
- `최상위 폴더 이름을 읽는다`: 요청 `https://api.github.com/repos/tailsjs/brawl-stars-assets/git/trees/437af4bf141583719a77f4fc83d8763154191484`, 응답 `{"tree":[{"path":".github","type":"tree"},{"path":"70.648","type":"tree"},{"path":"README.md","type":"blob"}],"truncated":false}` → `setOf(".github", "70.648")`.
- `트리가 잘렸으면 예외다`: `"truncated":true` → `GitHubResponseException`.
- `200 이 아니면 RestClient 의 예외가 그대로 나온다`: 403 → `HttpClientErrorException`.

- [ ] **Step 2: 시험이 실패하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.support.github.*'`
Expected: 컴파일 실패.

- [ ] **Step 3: 클라이언트를 만든다**

`BrawlStarsBlogClient` 의 관례를 따른다: 주입받은 빌더로 클래스 안에서 `RestClient` 를 만들고(빈으로 등록하지 않는다), `JsonMapper.builder().build()` 로 읽는다. 헤더 셋은 빌더의 `defaultHeader` 로 둔다. KDoc 에 인증 없이 부르는 것(시간에 60번), 쪽을 넘기지 않아 100개면 예외인 것, 트리가 잘리면 예외인 것을 적는다.

- [ ] **Step 4: 시험이 통과하는지 본다**

Run: Step 2 의 명령. Expected: PASS.

- [ ] **Step 5: 커밋**

```bash
git add imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/support/github imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/support/github
git commit -m "feat: 공개 리포의 커밋과 최상위 폴더를 읽는 GitHub 클라이언트를 더한다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: 알림 태스크와 잡

**Files:**
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/operation/task/GameVersionAlertTask.kt`
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/operation/GameVersionAlertJobConfig.kt`
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/operation/GameVersionAlertMessage.kt` (제목 상수를 잡 구성의 `JOB_NAME` 으로)
- Modify: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch/support/parameter/WindowJobParameter.kt` (KDoc 만)
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/job/operation/task/GameVersionAlertTaskTest.kt`
- Test: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch/job/operation/GameVersionAlertJobTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `GameVersionAlertWindow.of`, `GameVersionDetector.detect`, `GameVersionAlertMessage.of`. Task 2 의 `GitHubClient.getCommits`, `GitHubClient.getFolderNames`, `GitHubCommit`.
- Produces:
  - `@Component class GameVersionAlertTask(gitHubClient: GitHubClient, alertManager: AlertManager) { fun alert(window: Long) }`. 상수 `REPOSITORY = "tailsjs/brawl-stars-assets"`, `BRANCH = "master"`.
  - `@Configuration class GameVersionAlertJobConfig` 의 `JOB_NAME = "gameVersionAlertJob"`, `STEP_NAME = "gameVersionAlertStep"`, `WINDOW_PARAMETER_NAME = "gameVersionAlertJobWindowJobParameter"`.

- [ ] **Step 1: 실패하는 태스크 시험을 쓴다**

스프링 없이 MockK 로 쓴다: `gitHubClient = mockk<GitHubClient>()`, `alertManager = mockk<AlertManager>(relaxUnitFun = true)`, `sut = GameVersionAlertTask(gitHubClient, alertManager)`. 구간은 `window = 20762L` → [2026-11-04T00:40:00Z, 2026-11-05T00:40:00Z).
- `구간의 커밋이 더한 새 게임 버전을 알린다`: `getCommits("tailsjs/brawl-stars-assets", "master", 2026-11-04T00:40:00Z, 2026-11-05T00:40:00Z)` 가 `GitHubCommit("437af4b…", 2026-11-04T18:22:32Z, listOf("cc307ff…"))` 하나, `getFolderNames(_, "437af4b…")` 가 `{".github", "CN-55.100", "69.230", "70.648"}`, `getFolderNames(_, "cc307ff…")` 가 `{".github", "CN-55.100", "69.230"}` → `alertManager.alert` 한 번, 잡은 값이 `GameVersionAlertMessage.of(REPOSITORY, "437af4b…", 2026-11-04T18:22:32Z, listOf("70.648"))` 와 같다.
- `새 게임 버전 폴더가 없는 커밋은 알리지 않는다`: 두 폴더 목록이 같다 → `alert` 0번.
- `병합 커밋은 첫째 부모와 견준다`: `parentShas = listOf("p1", "p2")` → `getFolderNames(_, "p1")` 만 부르고 `"p2"` 는 부르지 않는다.
- `구간 끝 시각의 커밋은 이 구간에서 보지 않는다`: `getCommits` 가 committedAt `2026-11-05T00:40:00Z` 커밋을 준다 → `getFolderNames` 0번, `alert` 0번.
- `부모가 없는 커밋은 견주지 않는다`: `parentShas = emptyList()` → `getFolderNames` 0번, `alert` 0번.
- `커밋마다 따로 알린다`: 새 버전을 더한 커밋 둘 → `alert` 두 번, 커밋 시각 순.
- `구간에 커밋이 없으면 알리지 않는다`: `getCommits` 가 빈 목록 → `alert` 0번.
- `GitHub 을 읽지 못하면 예외가 그대로 나온다`: `getCommits` 가 `GitHubResponseException` → `alert(1L)` 이 그 예외를 던진다.

- [ ] **Step 2: 실패하는 잡 시험을 쓴다**

`BattleEventRotationAlertJobTest` 의 모양으로 `CoreBatchContextTest` 를 잇는다. `@MockkBean(relaxUnitFun = true) alertManager`, `@MockkBean gitHubClient`(`every { getCommits(any(), any(), any(), any()) } returns emptyList()`). 클래스 KDoc 에 운영 CronJob 의 실행 줄(`--job.name=gameVersionAlertJob window=<UTC epoch 초 / 86400>`)을 적는다.
- `실행 인자로 받은 window 의 구간을 읽고 끝난다`: `window=20762` → `BatchStatus.COMPLETED`, `getCommits("tailsjs/brawl-stars-assets", "master", 2026-11-04T00:40:00Z, 2026-11-05T00:40:00Z)` 한 번.
- `window 없이 실행하면 인자 검증에서 실패한다` → `InvalidJobParametersException`.
- `같은 window 로 다시 실행하면 이미 끝난 실행이라 다시 돌지 않는다` → 둘째 실행이 `JobInstanceAlreadyCompleteException`, `getCommits` 는 한 번.

- [ ] **Step 3: 시험이 실패하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.job.operation.GameVersionAlertJobTest' --tests 'com.imstargg.core.batch.job.operation.task.GameVersionAlertTaskTest'`
Expected: 컴파일 실패.

- [ ] **Step 4: 태스크와 잡 구성을 만든다**

- `GameVersionAlertTask.alert(window)`: 구간을 만들고 `getCommits` 로 받은 커밋을 [start, end) 로 다시 거른 뒤 커밋 시각 순으로, 부모가 있는 커밋마다 커밋과 첫째 부모의 폴더 목록을 읽어 `detect` 하고, 하나라도 있으면 알린다. 시작·끝에 `[gameVersionAlertJob]` 로그(구간, 본 커밋 수, 알림 수), 부모 없는 커밋은 경고 로그. KDoc 에 spec 4.4 의 놓치는 경우 둘을 적는다.
- `GameVersionAlertJobConfig`: `BattleEventRotationAlertJobConfig` 와 같은 모양(window 인자 빈은 `@JobScope` 의 `WindowJobParameter()`, `DefaultJobParametersValidator(arrayOf(WindowJobParameter.KEY), arrayOf())`, incrementer 없음, 태스클릿 한 스텝). 공식 API 를 부르지 않으므로 `BrawlStarsApiTasklet` 을 쓰지 않는다.
- `GameVersionAlertMessage` 의 제목이 `GameVersionAlertJobConfig.JOB_NAME` 을 쓰게 바꾼다.
- `WindowJobParameter` 의 KDoc 을 "실행 시각의 UTC epoch 초를 잡이 정한 길이로 나눈 몫. 매시 알림은 3600, 새 게임 버전 알림은 86400" 으로 바꾼다.

- [ ] **Step 5: 시험이 통과하는지 본다**

Run: Step 3 의 명령, 이어서 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests 'com.imstargg.core.batch.domain.operation.GameVersion*'`.
Expected: PASS.

- [ ] **Step 6: 커밋**

```bash
git add imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/core/batch imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/core/batch
git commit -m "feat: 새 게임 버전을 하루 한 번 알리는 gameVersionAlertJob 을 더한다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: 도메인 정의·스킬·배포·버전

**Files:**
- Modify: `docs/superdomain/DOMAIN.md`
- Modify: `.claude/skills/brawler-info/SKILL.md` ("게임 버전이 바뀔 때")
- Modify: `docs/superpowers/specs/2026-11-28-brawler-info-design.md` (8장 마지막 줄)
- Modify: `imstargg-backend/gradle.properties` (release-management 스크립트가 고칠 때만)
- 배포 크론(`imstargg-deploy/apps/prod/core-batch/values.yaml`)은 이 태스크에서 고치지 않는다. 맨 끝의 "배포 뒤"를 본다.

- [ ] **Step 1: DOMAIN.md 를 고친다**

`superdomain:domain` 스킬로 고친다. operation 의 기능에 "게임 데이터 공개 리포의 새 게임 버전 알림"을, 외부에 "게임 데이터 공개 리포(GitHub) — 커밋과 최상위 폴더 목록을 읽는다"를 더한다. 패키지 줄에 core-batch 의 `support.github` 가 operation 쪽임이 드러나게 맞춘다. 클래스 이름은 적지 않는다.

- [ ] **Step 2: 스킬과 첫 설계에 계기를 적는다**

- `SKILL.md` 의 "게임 버전이 바뀔 때" 첫머리에: 계기는 디스코드의 `[gameVersionAlertJob] 새 게임 버전` 알림이고, 알림의 게임 버전과 커밋으로 1단계를 시작한다. 알림이 늦거나 오지 않을 수 있으니(하루 한 번, 놓치는 경우가 있다) 릴리스 노트 [새 글] 알림을 받았는데 이 알림이 없으면 리포를 직접 본다.
- 브롤러 정보 설계 8장의 "알림과 수집을 잇는 자동화는 다음 설계다" 뒤에 `[게임 업데이트 때 브롤러 정보 반영의 자동화 범위](2026-11-30-brawler-info-update-automation-design.md)` 를 잇는다.

- [ ] **Step 3: core-batch 버전을 본다**

Run: `python3 .claude/skills/release-management/scripts/bump_version.py core-batch minor --dry-run`
Expected: `"current": "1.3.0-SNAPSHOT"`, `"changed": false`(이미 minor SNAPSHOT). `"changed": true` 로 나오면 결과를 보고 `--dry-run` 없이 다시 실행한다.

- [ ] **Step 4: 이름 검사와 전체 검사**

- `superglossary:check` 스킬로 이 브랜치에서 새로 생긴 이름(클래스·잡·빈·메서드)을 사전과 대조한다. 어긋나면 고치고 해당 테스트를 다시 돌린다.
- Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test :core:core-batch:ktlintCheck`
- Expected: BUILD SUCCESSFUL.

- [ ] **Step 5: 커밋**

```bash
git add docs/superdomain/DOMAIN.md .claude/skills/brawler-info/SKILL.md docs/superpowers/specs/2026-11-28-brawler-info-design.md imstargg-backend/gradle.properties
git commit -m "docs: 새 게임 버전 알림을 도메인 정의와 스킬에 반영한다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

## 배포 뒤 (이 계획의 브랜치 밖)

spec 4.7 의 순서대로, 잡이 든 core-batch 이미지가 운영에 뜬 것을 확인한 뒤에(`reference_deploy_verification` 의 방식) 따로 커밋한다. 먼저 더하면 옛 이미지가 모르는 잡 이름으로 뜬다.

1. `imstargg-deploy/apps/prod/core-batch/values.yaml` 의 `brawler-sync` 항목 바로 뒤에, 같은 들여쓰기로:

   ```yaml
     - name: game-version-alert
       schedule: "40 0 * * *" # 09:40 KST
       args:
         - "java -jar /app/application.jar --job.name=gameVersionAlertJob window=$(($(date +%s)/86400))"
   ```

2. spec 7장의 확인: `window=20762` 로 한 번 돌려 70.648 알림이 오는지 본다. 운영 디스코드에 알림 한 건을 보내므로 사용자가 정한 때에 한다.
