# 랭킹 프로필 수집과 목록에서 바로 불러오기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 랭킹에 오른 플레이어와 클럽의 프로필을 배치가 미리 저장하고, 저장되지 않은 대상을 목록에서 누르면 바로 불러온다.

**Architecture:** `core-batch` 의 새 잡 `rankingProfileCollectJob` 이 최신 랭킹에서 저장되지 않은 태그를 골라 게임 API 로 프로필만 받아 넣는다(고치기 없음). 프런트는 목록 링크의 `onNavigate` 가 탭 메모리에 표시를 남기고, 없음 화면(`EntityNotFound`)이 그 표시를 한 번 읽어 갱신을 요청한다.

**Tech Stack:** Kotlin · Spring Batch · JPA, JUnit + AssertJ + MockK. Next.js 15.5 · React 19 · TanStack Query 5, Vitest + Testing Library + MSW, Playwright(픽스처 API).

**Spec:** `docs/superpowers/specs/2026-12-27-ranking-profile-collect-design.md`

## Global Constraints

- 배치는 갱신 API 와 battlelog 를 부르지 않고, `renewal` 줄을 만들지 않고, 이미 있는 `player` · `club` 줄을 고치지 않는다.
- 이름: 잡 `rankingProfileCollectJob`, 스텝 `clubProfileCollectStep` → `playerProfileCollectStep`, CronJob `ranking-profile-collect`, `10 7 * * *`(UTC), 파라미터 `date`.
- 값: 함께 처리 4, 잇단 실패 20.
- 새 문구는 하나다: `전투 기록이 없어요. 전적 갱신을 눌러 주세요`. 없음 화면의 문구와 모양, 색인 규칙은 바꾸지 않는다.
- 손대지 않는 것: `playerRankingRenewalJob`, 보유율 집계, 워커, `core-api`, DB 스키마.
- 백엔드: 인자 셋 이상은 이름을 붙인다(테스트도). 파일 하나에 클래스 하나. 로깅은 kotlin-logging. 명령은 `imstargg-backend/` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. 끝에 `ktlintFormat` 뒤 `ktlintCheck`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 프런트: 명령은 `imstargg-frontend/` 에서 `pnpm …`(멈추면 `/opt/homebrew/bin/pnpm`). 이 워크트리에는 `node_modules` 가 없으니 처음에 `pnpm install --frozen-lockfile`. `src/ds/styles` 를 손으로 고치지 않는다.
- 커밋은 태스크가 끝났다는 보고 뒤에 조정자가 한다. 커밋 시각과 push 는 사용자에게 먼저 묻는다. 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. 종료 키워드를 쓰지 않는다. `.impeccable/` 은 넣지 않는다.

## Review Focus

1. 한 번도 수집되지 않은 국가가 있어도 다른 국가의 대상은 받는다. → Task 1.
2. 클럽이 없는 플레이어(API 가 `"club": {}` 로 준다)는 '클럽 없음'으로 저장된다. → Task 2.
3. 도는 도중 API 점검(503)이 시작되면 남은 수만 번을 헛되이 부르지 않고 정상으로 끝난다. → Task 3 · 4.
4. 누른 태그를 다른 사람이 이미 갱신 중이면 다시 요청하지 않고 그 갱신을 기다린다. → Task 7.
5. Cmd · Ctrl 로 새 탭에 연 뒤, 원래 탭에서 같은 태그를 검색으로 열면 저절로 불러오지 않는다. → Task 8.

## 브랜치

| PR | 태스크 | 브랜치 |
|---|---|---|
| 배치 · 배포 설정 · 문서 | 1~5 | `feature/272-ranking-profile-preload`(지금 브랜치) |
| 프런트 · 디자인 | 6~8 | `feature/272-list-open-renewal`(`origin/develop` 에서 새로) |

두 PR 은 서로 기다리지 않는다. 본문에 `Refs #272`.

---

## 배치

패키지 뿌리는 `imstargg-backend/core/core-batch/src/{main,test}/kotlin/com/imstargg/batch/brawlstars/`. 스프링이 필요한 테스트는 `CoreBatchContextTest` 를 상속하고(`@Tag` 를 다시 달지 않는다) `@AfterEach` 에서 `cleanUp.all()`.

### Task 1: 받을 대상 고르기

**Files:**
- Create: `implement/profile/RankingProfileTargetReader.kt`
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/player/repository/{PlayerJpaRepository,ClubJpaRepository}.kt`
- Test: `implement/profile/RankingProfileTargetReaderTest.kt`

**Interfaces:**
- Produces: `@Component class RankingProfileTargetReader { fun readClubTags(): List<String>; fun readPlayerTags(): List<String> }`
- Produces: `PlayerJpaRepository.findAllByBrawlStarsTagIn(brawlStarsTags: Collection<String>): List<PlayerEntity>`, `ClubJpaRepository` 에 같은 이름(`List<ClubEntity>`).

- [ ] **Step 1: 실패하는 시험을 쓴다**

`savePlayerRanking(country, tags, collectedAt = T0)` · `saveBrawlerRanking(country, brawlerId, tags, collectedAt = T0)` · `saveClubRanking(country, tags, collectedAt = T0)` 를 시험 안에 둔다. 순위는 목록 차례대로 1부터이고 기존 `*RankingEntityFixture` 를 쓴다.

```kotlin
@Test
fun `플레이어 랭킹, 글로벌 브롤러 랭킹, 다른 국가의 브롤러 랭킹 순서로 순위가 높은 것부터 한 번씩 준다`() {
    savePlayerRanking(country = Country.KOREA, tags = listOf("#P1", "#P2"))
    saveBrawlerRanking(country = Country.KOREA, brawlerId = 16000000, tags = listOf("#K1", "#K2"))
    saveBrawlerRanking(country = Country.GLOBAL, brawlerId = 16000000, tags = listOf("#G1", "#G2"))
    saveBrawlerRanking(country = Country.GLOBAL, brawlerId = 16000001, tags = listOf("#G3", "#P1"))

    assertThat(sut.readPlayerTags()).containsExactly("#P1", "#P2", "#G1", "#G3", "#G2", "#K1", "#K2")
}
```

나머지 시험:
- `가장 최근에 수집한 랭킹만 본다`: 같은 국가(브롤러 랭킹은 같은 국가 · 브롤러)에 `T0` 의 `#OLD` 와 `T0 + 30분` 의 `#NEW` → `#NEW` 만. 플레이어 · 브롤러 · 클럽 랭킹 셋 모두.
- `이미 저장된 태그는 삭제 상태여도 뺀다`: `ACTIVE` 와 `DELETED` 로 저장된 태그 둘 + 없는 태그 하나 → 없는 태그만. 플레이어 · 클럽 모두.
- `랭킹이 하나도 없으면 빈 목록이다`: 두 메서드 모두.

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*RankingProfileTargetReaderTest"`
Expected: 컴파일 실패(`RankingProfileTargetReader` 없음)

- [ ] **Step 3: 구현한다**

- 국가는 `Country.entries` 차례(첫 값이 `GLOBAL`). 최신 랭킹이 없는 국가는 건너뛴다.
- 브롤러 랭킹의 최신은 `brawlerRankingJpaRepository.findAll()`(최대 약 1,300줄)을 (국가, 브롤러)로 묶어 `collectedAt` 이 가장 늦은 것. 항목은 국가마다 `findAllByBrawlerRankingIn` 으로 읽는다(한 국가 약 2.2만 줄, 전부를 한 번에 올리지 않는다).
- 한 묶음 안의 차례는 `compareBy({ it.rank }, { it.id })`.
- 저장된 태그는 1,000개씩 `findAllByBrawlStarsTagIn` 으로 찾아 뺀다.

- [ ] **Step 4: 통과를 확인한다**

Run: Step 2 의 명령. Expected: PASS

- [ ] **Step 5: 커밋** — `feat(batch): 랭킹에서 저장되지 않은 플레이어와 클럽을 고른다`

### Task 2: 프로필을 새로 저장하기

**Files:**
- Create: `implement/profile/PlayerProfileWriter.kt`, `implement/profile/ClubProfileWriter.kt`
- Test: `implement/profile/PlayerProfileWriterTest.kt`, `implement/profile/ClubProfileWriterTest.kt`

**Interfaces:**
- Produces: `@Component class PlayerProfileWriter { @Transactional fun write(response: PlayerResponse) }`, `@Component class ClubProfileWriter { @Transactional fun write(response: ClubResponse) }`. 같은 태그의 줄이 있으면 `DataIntegrityViolationException` 이 올라간다.

- [ ] **Step 1: 실패하는 시험을 쓴다**

`PlayerProfileWriterTest`(응답의 값은 필드마다 다른 수로 둔다. 같은 수를 쓰면 자리가 바뀐 것을 놓친다):
- `프로필의 모든 값을 저장한다`: `PlayerEntity.update` 의 인자 24개에 해당하는 값을 하나씩 단언하고, `status` 는 `ACTIVE`.
- `보유 브롤러와 아이템과 버피를 저장한다`: 브롤러 하나(기어 2 · 스타파워 1 · 가젯 2 · 하이퍼차지 1, 버피는 가젯과 하이퍼차지만) → 다섯 테이블의 ID 와 버피 `GADGET` · `HYPER_CHARGE`. 브롤러의 `power` · `rank` · `trophies` · `highestTrophies` · `prestigeLevel` · `currentWinStreak` · `maxWinStreak` · 스킨도 단언한다.
- `클럽이 없으면 클럽 없음으로 저장한다`: `club = PlayerClubResponse(null, null)` 과 `club = null` → `entity.club` 이 `null`.
- `이름이 없는 랭크와 명성과 스킨은 빈 값으로 저장한다`: `rankedRankName` · `fameTierName` 이 `null` → `""`, `skin = null` → `PlayerBrawlerSkinEmbeddable()`.
- `저장하다 실패하면 플레이어도 남지 않는다`: 한 브롤러의 기어에 같은 ID 둘 → `DataIntegrityViolationException`, `playerJpaRepository.findAll()` 이 비어 있다.

`ClubProfileWriterTest`:
- `클럽의 모든 값과 멤버를 저장한다`: `ClubEntity` 의 값 8개와 멤버 둘의 태그 · 이름 · 이름 색 · 역할 · 트로피 · 아이콘.

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*ProfileWriterTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 구현한다**

값을 옮기는 규칙은 워커의 `core-worker/.../brawlstars/implement/Player.kt`(`updateProfile` · `toEntityClub` · `toEntitySkin` · `addNewAccessories`)와 `Club.kt` 를 그대로 따른다. 기존 값과 견주는 부분은 옮기지 않는다. 엔티티는 생성자 인자로 바로 만들고 `JpaRepository.save` · `saveAll` 로 넣는다. 워커와 코드를 공유하지 않는다는 것과 그 까닭(앱마다 모델이 따로다)을 KDoc 한 줄로 적는다.

- [ ] **Step 4: 통과를 확인한다** — Step 2 의 명령, PASS

- [ ] **Step 5: 커밋** — `feat(batch): 플레이어와 클럽 프로필을 새로 저장한다`

### Task 3: 여럿을 함께 받고 멈추는 규칙

**Files:**
- Create: `implement/profile/RankingProfileCollectExecutor.kt`, `implement/profile/RankingProfileCollectOutcome.kt`
- Test: `implement/profile/RankingProfileCollectExecutorTest.kt`(스프링 없이)

**Interfaces:**
- Produces: `enum class RankingProfileCollectOutcome { SAVED, ALREADY_SAVED, NOT_FOUND }`
- Produces: `@Component class RankingProfileCollectExecutor { fun execute(stepName: String, tags: List<String>, collect: (String) -> RankingProfileCollectOutcome) }`

- [ ] **Step 1: 실패하는 시험을 쓴다**

```kotlin
@Test
fun `점검이면 새 대상을 꺼내지 않고 그 예외를 올린다`() {
    val called = ConcurrentLinkedQueue<String>()

    val ex =
        catchThrowableOfType(HttpServerErrorException.ServiceUnavailable::class.java) {
            sut.execute("step", tags(100)) {
                called += it
                throw serviceUnavailable()
            }
        }

    assertThat(ex).isNotNull()
    assertThat(called.size).isLessThanOrEqualTo(4)
}
```

나머지 시험:
- `모든 대상을 한 번씩 부르고 결과를 세어 한 줄로 남긴다`: 저장 2 · 이미 있음 1 · 없음 1 · 실패 1 → `OutputCaptureExtension` 의 출력에 `[step] 대상 5건 - 저장 2건, 이미 있음 1건, 없음 1건, 실패 1건, 남음 0건` 이 있다.
- `네 개를 함께 처리한다`: 대상 4개가 `CyclicBarrier(4)` 를 5초 안에 지난다. 대상 40개에서 동시에 도는 수의 최댓값이 4를 넘지 않는다.
- `실패해도 다음 대상으로 넘어간다`: 100개 가운데 5의 배수만 성공 → 예외 없이 100번 부른다.
- `잇달아 20번 실패하면 멈추고 실패로 끝낸다`: 100개 모두 `IllegalArgumentException` → `IllegalStateException`(원인이 그 예외), 부른 수가 20 이상 23 이하.
- `멈춘 때에도 센 결과를 남긴다`: 점검으로 멈춘 실행의 출력에 `남음` 이 0보다 크게 있다.
- `대상이 없으면 부르지 않고 끝난다`.

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*RankingProfileCollectExecutorTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 구현한다**

- 이 실행만의 `Executors.newFixedThreadPool(4)`. 공용 풀(`supplyAsync` · `parallelStream`)을 쓰지 않는다: CI 러너의 공용 풀은 일꾼이 하나다.
- 네 스레드가 목록 앞에서부터 하나씩 꺼낸다. 멈춤이 정해지면 새로 꺼내지 않고, 하던 것은 끝낸다.
- `HttpServerErrorException.ServiceUnavailable` → 멈추고, 요약을 남긴 뒤 그 예외를 올린다.
- 그 밖의 `Exception` → `log.warn(ex) { "[$stepName] 수집 실패 tag=$tag" }`, 실패로 센다. 결과가 하나라도 돌아오면 잇단 수는 0. 20이 되면 멈추고, 요약을 남긴 뒤 `IllegalStateException` 을 올린다.
- `Error` 는 잡지 않고 부른 쪽까지 올라가게 한다.
- 요약(INFO)은 시험의 글 뒤에 걸린 시간을 붙인다: `… 남음 0건 (12초)`.

- [ ] **Step 4: 통과를 확인한다** — Step 2 의 명령을 `--rerun` 으로 세 번, 모두 PASS

- [ ] **Step 5: 커밋** — `feat(batch): 프로필을 넷씩 받고 점검과 잇단 실패에서 멈춘다`

### Task 4: 잡과 CronJob

**Files:**
- Create: `implement/task/PlayerProfileCollectTask.kt`, `implement/task/ClubProfileCollectTask.kt`, `job/RankingProfileCollectJobConfig.kt`
- Modify: `implement/BrawlStarsJobNames.kt`, `imstargg-deploy/apps/prod/core-batch/values.yaml`
- Test: Create `job/RankingProfileCollectJobTest.kt`, Modify `job/BrawlStarsJobNamesTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `readClubTags` · `readPlayerTags`, Task 2 의 두 `write`, Task 3 의 `execute`, 기존 `BrawlStarsApiTasklet`, `DateJobParameter.KEY`.
- Produces: `RankingProfileCollectJobConfig.JOB_NAME = "rankingProfileCollectJob"`, `BrawlStarsJobNames.CLUB_PROFILE_COLLECT_STEP` · `PLAYER_PROFILE_COLLECT_STEP`, 두 태스크의 `fun collect()`.

- [ ] **Step 1: 실패하는 시험을 쓴다**

`BrawlStarsJobNamesTest` 에 잡 이름 하나와 스텝 이름 둘의 단언을 더한다.

`RankingProfileCollectJobTest`(같은 `date` 로 두 번 시작하면 거부되므로 시험마다 다른 `date`):
- `랭킹에 오른 클럽과 플레이어를 저장하고 전투와 갱신 기록은 만들지 않는다`: `COMPLETED`, 클럽 1 · 플레이어 1 저장, `verify(exactly = 0) { brawlStarsClient.getPlayerRecentBattles(any()) }`, `renewalJpaRepository.findAll()` 이 비어 있다.
- `이미 저장된 플레이어는 부르지도 고치지도 않는다`: 저장된 태그로 `getPlayerInformation` 이 0번.
- `게임에 없는 태그는 넘어간다`: 하나는 404, 하나는 정상 → `COMPLETED`, 정상인 것만 저장.
- `받는 사이 다른 쪽이 먼저 저장했으면 그대로 둔다`: `getPlayerInformation` 의 `answers` 안에서 같은 태그를 이름 `먼저 저장` 으로 저장하고 응답을 준다 → `COMPLETED`, 이름이 `먼저 저장` 그대로, 출력에 `이미 있음 1건`.
- `저장할 수 없는 값이면 실패로 세고 이어 간다`: 이름이 106자인 응답 하나와 정상 하나 → `COMPLETED`, 정상인 것만 저장, 출력에 `실패 1건`.
- `점검이면 정상으로 끝난다`: `getClub` 과 `getPlayerInformation` 이 503 → `COMPLETED`, 저장 0.
- `date 가 없으면 시작하지 않는다`: `jobOperator.start(job, JobParameters())` 가 `InvalidJobParametersException`.

- [ ] **Step 2: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*RankingProfileCollectJobTest" --tests "*BrawlStarsJobNamesTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 두 태스크를 구현한다**

대상 하나의 처리는 `(String) -> RankingProfileCollectOutcome` 이다: 받아서 `write` 하면 `SAVED`, `HttpClientErrorException.NotFound` 면 `NOT_FOUND`, `DataIntegrityViolationException` 이면 그 태그의 줄이 있을 때만 `ALREADY_SAVED` 이고 없으면 예외를 다시 올린다(길이를 넘는 값도 같은 예외라 가려야 한다).

- [ ] **Step 4: 잡 구성을 만든다**

`RankingCollectJobConfig` 와 같은 꼴이다: 트랜잭션 매니저를 넘기지 않은 tasklet, `BrawlStarsApiTasklet` 으로 감싸기, `DefaultJobParametersValidator(arrayOf(DateJobParameter.KEY), arrayOf())`. KDoc 에 적을 것: `date` 는 실행을 가리는 데만 쓰고 대상을 고르는 데 쓰지 않는다, 매번 없는 대상만 고르므로 중간에 끝나도 다음 실행이 이어받는다.

- [ ] **Step 5: CronJob 을 더한다** — `values.yaml` 의 `ranking-collect` 다음

```yaml
  - name: ranking-profile-collect
    # 노드 자동 업데이트(06:20 ~ 06:55 UTC)가 끝난 뒤. 저장되지 않은 대상만 받아 첫 실행만 몇 시간 걸린다.
    # 자원과 힙은 공통값 그대로다.
    schedule: "10 7 * * *" # 16:10 KST
    args:
      - "java -jar /app/application.jar --job.name=rankingProfileCollectJob date=$(date -u -d '9 hours' +%Y-%m-%d)"
```

- [ ] **Step 6: 통과와 전체 검사를 확인한다**

Run: Step 2 의 명령, 이어서 `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintFormat`, `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck :architecture-test:test :core:core-batch:test :infrastructure:db-core:test`
Expected: 모두 PASS

- [ ] **Step 7: 커밋** — `feat(batch): 랭킹에 오른 플레이어와 클럽의 프로필을 매일 받는다`

### Task 5: 도메인 정의와 결정 기록

조정자가 한다(`superdomain:domain`, `superdomain:adr` 스킬).

**Files:**
- Modify: `docs/superdomain/DOMAIN.md`
- Create: `docs/superdomain/adr/2026-12-27-ranking-profile-collected-by-batch.md`

- [ ] **Step 1: DOMAIN.md 의 brawlstars 에 더한다**
  - 기능: `랭킹 프로필 수집(랭킹에 오른 플레이어·클럽 가운데 저장된 적 없는 것의 프로필을 받는다)`
  - 규칙: `랭킹 프로필 수집은 없는 대상만 넣고, 전적과 갱신 상태에는 손대지 않는다.`
- [ ] **Step 2: 결정 기록을 쓴다** — 랭킹 대상은 갱신 요청이 아니라 배치의 프로필 수집으로 채운다. 정한 사람: 사용자(2026-12-27). 버린 안: 갱신 API 를 부른다(호출 두 번, 9만 건이 사용자의 갱신과 같은 대기열에 선다). 2026-12-11 기록 4번과 다른 까닭: 그것은 종일 흘리는 일이었고 이 잡은 첫 적재 뒤로 하루 몇 분이다. 비용: 첫 적재 8~9GB, 아이템 보유율 수치가 바뀜, 프로필 새로고침 간격이 한 달쯤으로 늘어남.
- [ ] **Step 3: 용어를 대조한다** — `superglossary:check` 로 Task 1~4 의 새 이름을 본다.
- [ ] **Step 4: 커밋** — `docs: 랭킹 프로필 수집의 도메인 규칙과 결정을 적는다`(설계 문서와 이 계획도 함께)

---

## 프런트

`origin/develop` 에서 `feature/272-list-open-renewal` 을 딴다. 경로의 뿌리는 `imstargg-frontend/`.

### Task 6: 전투가 없을 때의 문구

**Files:**
- Modify: `design-system/previews/StateView.html`, `design-system/project/components/StateView/{README.md,preview.html}`, `design-system/project/components/RecentSummary/README.md`, `design-system/project/design-system.json`(`lastChange`)
- Modify: `design-mockups/project/{PlayerDesktop,PlayerMobile}.dc.html`, `design-mockups/tools/player_boards.py`, `design-mockups/project/docs/DECISIONS.md`(91장)
- Modify: `src/ds/components/StateView.tsx`
- Test: `src/ds/components/StateView.test.tsx`, `app/players/[tag]/_components/BattlesTab.test.tsx`

- [ ] **Step 1: 디자인 원본을 고친다(조정자)** — 위 파일의 `최근 전투 기록이 없어요` 를 새 문구로 바꾼다. `design-system/project/.../preview.html` 은 `python3 design-system/tools/build_previews.py` 로 만든다. `MoreGameArt` 는 지난 비교 보드라 두고, DECISIONS 의 앞 장도 고치지 않는다. 91장에는 바꾼 문구, 사용자의 제안(2026-12-27), 갱신했는데 0건인 때도 같은 문구라는 것을 적는다.
- [ ] **Step 2: 검사한다** — `node design-system/tools/check.js StateView RecentSummary`, `pnpm ds:sync --check`. Expected: 실패 0. 360 폭의 전투 카드에서 새 문구가 두 줄이 되어도 잘리지 않는지 캡처로 본다.
- [ ] **Step 3: 두 아티팩트를 게시한다(조정자)** — 디자인 시스템과 시안 캔버스. 게시 직전에 `list_files` 의 해시를 커밋본과 대조하고, 바뀐 파일만 올리고, 색인은 마지막에 올린다. 와이어프레임에 같은 문구가 있으면 함께 고친다.
- [ ] **Step 4: 시험을 새 문구로 고치고 실패를 확인한다**

`StateView.test.tsx` 의 `battles-empty` 줄과 62행, `BattlesTab.test.tsx` 의 239 · 242 · 396행. 두 번 쓰는 글이라 `BattlesTab.test.tsx` 의 단언은 새 문구 전체로 한다(396행은 없음을 보는 단언이라, 옛 문구로 두면 늘 통과한다).

Run: `pnpm vitest run src/ds/components/StateView.test.tsx "app/players/[tag]/_components/BattlesTab.test.tsx"`
Expected: 두 시험이 FAIL

- [ ] **Step 5: `StateView.tsx` 의 `battles-empty` 문구를 바꾸고 통과를 확인한다** — 같은 명령, PASS
- [ ] **Step 6: 커밋** — `feat(frontend): 전투가 없으면 전적 갱신을 안내한다`

### Task 7: 목록에서 온 없음 화면은 저절로 불러온다

**Files:**
- Create: `src/features/renewal/listOpen.ts`
- Modify: `src/features/renewal/EntityNotFound.tsx`, `src/domains/renewal/queries.ts`(`triggered`)
- Test: Create `src/features/renewal/listOpen.test.ts`, Modify `src/features/renewal/EntityNotFound.test.tsx`

**Interfaces:**
- Produces:

```ts
/** 목록에서 이 대상을 눌렀다고 남긴다. 탭의 메모리에 마지막 하나만 둔다. */
export function markListOpen(type: RenewalType, tag: string): void;
/** 남은 표시가 이 대상의 것인가(지우지 않는다). */
export function isListOpen(type: RenewalType, tag: string): boolean;
/** 이 대상의 표시면 지우고 true. 다른 대상의 표시면 그대로 두고 false. */
export function takeListOpen(type: RenewalType, tag: string): boolean;
```

- [ ] **Step 1: 실패하는 시험을 쓴다**

`listOpen.test.ts`: 태그의 모양이 달라도(`#abc` · `%23ABC`) 같은 대상이다. 플레이어의 표시를 클럽으로 읽으면 false 이고 표시가 남는다. `takeListOpen` 은 두 번째에 false. 새로 남기면 앞의 표시는 사라진다.

`EntityNotFound.test.tsx`(각 시험 뒤 `takeListOpen("player", TAG)` · `takeListOpen("club", TAG)` 로 비운다):

```tsx
it("목록에서 눌러 왔으면 처음부터 불러오는 중이고, 한 번 요청해 완료에 refresh 한 번", async () => {
  markListOpen("player", TAG);
  // GET · POST 는 '불러오기 → running → 완료' 시험과 같은 전이, POST 수를 센다
  const { router } = renderWithRouter(<StrictMode><EntityNotFound type="player" tag={TAG} initial={null} /></StrictMode>);
  expect(screen.getByRole("button", { name: "불러오는 중…" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: `${TAG} 플레이어 불러오기` })).toBeNull();
  await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
  expect(posts).toBe(1);
  expect(isListOpen("player", TAG)).toBe(false);
});
```

나머지 시험:
- `표시가 없으면 요청하지 않는다`: 50ms 뒤 POST 0, [불러오기] 가 있다.
- `클럽도 같다`: `markListOpen("club", TAG)` → 클럽 주소로 POST 1.
- `이미 진행 중이면 다시 요청하지 않고 그 완료를 기다린다`: `initial={RUNNING}` + 표시 → POST 0, 완료에 refresh 한 번.
- `저절로 낸 요청이 실패하면 불러오지 못했어요 + 다시 시도`: POST 503 → 그 화면에 머물고 '불러오는 중…' 으로 돌아가지 않는다.
- `저절로 불러와 NOT_FOUND 면 게임에 없는 태그`.
- `앞의 요청이 실패한 태그를 목록에서 다시 눌러도 실패 화면을 거치지 않고 불러온다`: 같은 QueryClient 로 실패 → 다시 열기, 그사이 화면 글자에 실패 문구와 버튼이 한 번도 없다.
- `전에 완료 · 실패로 끝난 태그도 저절로 다시 불러온다`: `initial` 이 `COMPLETED` · `FAILED` 인 둘, 첫 그림부터 '불러오는 중…'.

- [ ] **Step 2: 실패를 확인한다**

Run: `pnpm vitest run src/features/renewal`
Expected: `listOpen` 을 찾지 못해 FAIL

- [ ] **Step 3: 구현한다**

`listOpen.ts` 는 모듈 변수 하나(`${type}:${normalizeTag(tag)}` 또는 null). 저장소(sessionStorage)와 주소에는 남기지 않는다.

`useRenewal` 은 이 화면에서 요청을 낸 적이 있는지(`triggered`)를 함께 준다. `triggering` · `triggerFailed` 는 캐시에서 읽어 앞 화면이 낸 요청도 보이므로 그것만으로는 가릴 수 없다.

`RenewableNotFound` 에 더하는 것(첫 그림에 [불러오기] 나 전에 실패한 요청의 화면이 번쩍이지 않게 상태를 첫 렌더에서 읽는다):

```tsx
const [autoStart] = useState(() => isListOpen(type, tag) && state.type !== "running");
useEffect(() => {
  if (takeListOpen(type, tag) && autoStart) trigger();
}, []); // 뜰 때 한 번만 본다. 린트가 의존성을 짚으면 그 줄에만 까닭과 함께 예외를 단다
```

`busy` 는 `(autoStart && !triggered) || (지금 조건)`. 그 밖의 갈래는 그대로다.

- [ ] **Step 4: 통과를 확인한다** — Step 2 의 명령, PASS
- [ ] **Step 5: 커밋** — `feat(frontend): 목록에서 온 없음 화면은 저절로 불러온다`

### Task 8: 목록 링크에 표시 달기

**Files:**
- Modify: `src/ds/components/DataTable.tsx`(`RowLink` · `NameCell`), `src/ds/components/TopList.tsx`(`TopListRow`)
- Modify: `app/rankings/_components/{RankingTable,RankingSide}.tsx`, `app/brawlers/[id]/_components/RankingCard.tsx`, `app/clubs/[tag]/_components/ClubMembers.tsx`, `app/players/[tag]/_components/{BattlePanel,PlayerHeader}.tsx`, `app/players/[tag]/_lib/{battleRows,headerView}.ts`
- Create: `app/players/[tag]/_components/ClubLink.tsx`(`"use client"`, `PlayerHeader` 에서 옮긴다. 머리는 서버 컴포넌트라 함수를 넘길 수 없다)
- Test: Create `app/rankings/_components/RankingLinks.listOpen.test.tsx`, `app/brawlers/[id]/_components/RankingCard.listOpen.test.tsx`, `app/clubs/[tag]/_components/ClubMembers.listOpen.test.tsx`, `app/players/[tag]/_components/PlayerLinks.listOpen.test.tsx`, Modify `tests/e2e/player.spec.ts`

**Interfaces:**
- Consumes: `markListOpen` · `isListOpen` · `takeListOpen`(Task 7).
- Produces: `RowLink` 와 `TopListRow` 의 `onNavigate?: () => void`, `NameCell` 의 `onLinkNavigate?: () => void`. 셋 다 `next/link` 의 `onNavigate` 로 넘긴다(새 탭 · 새 창으로 여는 클릭에는 불리지 않는다). `PanelPlayer.tag: string`, `ProfileView.club.tag: string`.

- [ ] **Step 1: 실패하는 시험을 쓴다**

Vitest 의 `next/link` 는 pages 라우터 Link 다. `RouterContext.Provider` 에 `{ push: vi.fn(), prefetch: vi.fn(() => Promise.resolve()) }` 를 주면 누를 때 `onNavigate` 와 `push` 가 불린다(`RankingLinks.prefetch.test.tsx` 의 방법). 자리마다 링크를 누른 뒤 단언한다:

| 화면 | 누르는 링크 | 뒤에 참이어야 하는 것 |
|---|---|---|
| 플레이어 랭킹 · 브롤러 랭킹 행 | 플레이어 이름 | `isListOpen("player", 태그)` |
| 클럽 랭킹 행 | 클럽 이름 | `isListOpen("club", 태그)` |
| 랭킹 옆 칸 두 카드 | `1위 …` | 플레이어 카드는 `player`, 클럽 카드는 `club` |
| 브롤러 상세 TOP 5 | 플레이어 이름 | `isListOpen("player", 태그)` |
| 클럽 멤버 | 멤버 이름 | `isListOpen("player", 태그)` |
| 펼친 전투의 팀 표 · 쇼다운 카드 | 선수 이름 | `isListOpen("player", 태그)` |
| 플레이어 머리의 클럽 | 클럽 이름 | `isListOpen("club", 태그)` |

그리고 `Cmd · Ctrl 을 누르고 누르면 표시를 남기지 않는다`: 랭킹 행을 `fireEvent.click(link, { metaKey: true })` · `{ ctrlKey: true }` 로 → `isListOpen` 이 false.

- [ ] **Step 2: 실패를 확인한다**

Run: `pnpm vitest run listOpen`
Expected: 새 네 파일이 FAIL(표시가 없다)

- [ ] **Step 3: 구현한다**

랭킹 행 둘(`app/rankings`, `app/brawlers/[id]`)의 `key` 는 태그다. 그 값을 쓰고 인터페이스의 `key` 에 `/** 태그. */` 를 단다. 검색(`app/search`, `src/features/search`)의 링크는 건드리지 않는다.

- [ ] **Step 4: 통과를 확인한다** — Step 2 의 명령, PASS. 이어서 `pnpm test:run`(`headerView.test.ts` 의 `club` 기대값에 `tag` 를 더한다)

- [ ] **Step 5: E2E 를 더한다** — `player.spec.ts` 의 '없음 화면과 갱신 전이'(직렬, 갱신 초기화가 있는 묶음)

- `랭킹에서 누른 저장되지 않은 플레이어는 버튼 없이 상세가 된다`: `/rankings` 를 열고 `page.route` 로 `/v1/ranking/players?country=kr` 의 응답 첫 줄 태그를 `TAGS.playerNew` 로 바꾼다. 국가를 한국으로 바꾸고 첫 줄을 누른다 → 주소가 `url(TAGS.playerNew)`, `h1#player-name` 이 보인다. [불러오기] 는 누르지 않는다.
- `주소로 바로 열면 지금처럼 [불러오기] 다`: 1초 뒤에도 `h1#player-name` 이 없고 [불러오기] 가 있다.

- [ ] **Step 6: 전체를 검사한다**

Run: `pnpm typecheck && pnpm lint && pnpm test:run && pnpm knip && pnpm test:e2e`
Expected: 모두 통과. 3100 · 4010 을 다른 세션이 쓰고 있으면 끄지 말고 임시 설정으로 3101 · 4011 에서 돌린다.

- [ ] **Step 7: 커밋** — `feat(frontend): 목록에서 누른 플레이어와 클럽을 바로 불러온다`

---

## 병합과 배포

1. 버전과 PR 은 `release-management` 스킬을 따른다(배치 · 프런트 모두 minor). push 와 PR 은 사용자의 말을 받고 한다.
2. 새 CronJob 은 `main` 병합과 함께 옛 이미지로 먼저 생긴다. 새 이미지 배포를 07:10 UTC(16:10 KST) 전에 끝낸다. 늦으면 그날 실행이 실패 알림을 내고, 이미지가 바뀐 다음 날부터 돈다.
3. 첫 적재 뒤에 본다.
   - 설계 1장의 표를 다시 세어 기록 없는 수를 이슈에 적는다.
   - 걸린 시간과 저장량을 추정(9시간 안팎, 8~9GB)과 견준다.
   - 그동안의 갱신 시간이 평소(중앙값 0.8초)와 비슷한지 본다.
   - 다음 `brawlerItemOwnershipStatsJob`(23:00 UTC)이 끝나는지 본다. 메모리로 실패하면 `BrawlerItemOwnershipStatsReader` 의 `PAGE_SIZE` 를 줄인다.
4. 이슈 #272 는 운영 확인이 끝난 뒤 손으로 닫는다.
