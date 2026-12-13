# 플레이어 백분위 조회 API(2단계 백엔드) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** core-api 에 플레이어의 총 트로피 · 경쟁전 · 브롤러 트로피의 상위 N% 를 한 번에 내는 조회 API 를 더한다.

**Architecture:** statistics 의 조합기가 brawlstars 의 Service 에서 플레이어의 현재 값과 보유 브롤러의 트로피를 받아 statistics 의 Service 에 넘긴다. Service 는 앱 안에 들고 있는 가장 새 세대의 분포에서 "값이 같거나 높은 계정 수 ÷ 분모"를 core-enum 의 규칙으로 낸다. 세대는 정한 간격마다 번호만 확인하고, 바뀌었을 때만 분포를 다시 읽어 통째로 바꾼다.

**Tech Stack:** Kotlin 2.3 · Spring Boot 4.1 · Spring Data JPA(Hibernate 7.4, jsonb) · JUnit 5 · AssertJ · MockK/springmockk · H2(MODE=PostgreSQL, 테스트) · PostgreSQL 18(운영)

**Spec:** `docs/superpowers/specs/2026-12-13-player-percentile-stage-2-design.md` (앞 설계: `docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.6 · 3.7)

**범위:** 백엔드만이다. 프런트(`imstargg-frontend`)와 아티팩트는 이 계획에 없다. 프런트 계획은 화면의 자리가 승인된 뒤에 따로 쓴다.

## Global Constraints

- 작업 브랜치는 `feature/player-percentile-stage-2` 다. **push · PR · develop 병합을 하지 않는다**(설계 U2 "브랜치에 보류").
- 고치는 모듈은 `core/core-api` 뿐이다. `core-enum` · `db-core` · `core-batch` · `core-worker` 의 운영 코드를 고치지 않는다(판정 규칙과 저장소는 있는 것을 그대로 쓴다). 고치면 세 앱의 버전을 모두 올려야 한다.
- 판정은 core-enum 의 `PlayerEmptyAccountPolicy.isEmpty` · `RankedParticipationPolicy.isParticipant` · `PlayerPercentile.of` 만 부른다. 같은 규칙을 조회 쪽에 다시 적지 않는다. 조회 쪽에서 다시 반올림하지 않는다.
- 응답에는 표기 값만 싣는다. 분모, 창, 기준 시각, 세대 번호, 계정 수를 싣지 않는다.
- 값은 끝의 0 을 채운 문자열이다: `"8.07"`, `"84.00"`, `"0.01"`, `"100.00"`. 값이 없으면 `null`(브롤러는 싣지 않음).
- 플레이어가 없거나, 삭제된 플레이어거나, 세대가 없으면 **200** 이고 모두 값 없음이다. 404 로 답하지 않는다.
- 분포를 요청마다 DB 에서 읽지 않는다. Redis 를 쓰지 않는다(CI 에 Redis 가 없다).
- 계층: `controller` → `controller.query`(조합기) → Service → `implement`. `domain` 은 Kotlin · JDK · core-enum 만 import 한다. db-core 는 `implement` 만 import 한다. Service 는 다른 Service 를 주입받지 않는다. 다른 도메인(brawlstars)의 Service 는 `controller.query` 에서만 쓴다. `architecture-test` 에 예외를 더하지 않는다.
- 파일 하나에 클래스 하나. 인자가 셋 이상이면 이름 붙인 인자. 로그는 kotlin-logging(`private val log = KotlinLogging.logger {}`).
- 테스트: 이름은 한글 백틱, 대상 변수는 `sut`, `// given` `// when` `// then`, AssertJ. 컨텍스트 테스트는 `CoreApiContextTest` 를 상속하고 `@Tag("context")` 를 다시 적지 않는다. 내부 데이터 계층은 실제 DB(`CleanUp.all()` + `JpaRepository.save()`)로, 시간은 주입한 `Clock` 으로 본다.
- 이름은 용어 사전(`docs/superglossary/glossary.md`)의 낱말로 짓는다: 백분위 percentile, 세대 generation, 분포 distribution, 계정 account, 분모 denominator, 최신 latest, 읽기 read, 간격 interval.
- 태스크마다 끝에 `./gradlew ktlintFormat ktlintCheck` 를 돌린다. Gradle 은 한 번에 하나만 돌린다(같은 워크트리에서 둘을 함께 돌리면 KSP 가 깨진다). 셸에 `SPRING_PROFILES_ACTIVE` 가 있으면 `env -u SPRING_PROFILES_ACTIVE` 를 앞에 붙인다.
- 커밋 메시지는 Conventional Commits(한글 본문)이고 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 붙인다. `git commit --amend` 를 쓰지 않는다.
- 명령은 `imstargg-backend/` 에서 돌린다.

## Review Focus

설계가 뜻하지만 태스크의 기본 테스트가 지나치기 쉬운 입력이다. 각 줄의 테스트는 괄호 안 태스크에 들어 있다.

1. 보유 브롤러 줄이 하나도 없는 플레이어(갱신이 덜 끝난 계정). 빈 계정이 아니므로 총 트로피 값은 나오고 브롤러 목록만 빈다. (Task 6)
2. 기동 뒤 첫 읽기가 실패한 파드. 500 이 아니라 200 에 값 없음이다. (Task 5)
3. 트로피가 0 이지만 빈 계정이 아닌 플레이어. 모든 계정이 같거나 높으므로 `"100.00"` 이다. (Task 3)
4. 시작 점수를 모르는 높은 랭크(프로, 랭크 번호 22)에서 엘로와 시즌 최고가 같은 플레이어. 참가자로 보고 값을 낸다. (Task 3)
5. 꼴이 틀린 태그(`/v1/statistics/players/abc/percentile`). 같은 자리의 플레이어 통계와 같은 상태 코드다. (Task 6)

---

## File Structure

```
core/core-api/src/main/kotlin/com/imstargg/api/
├── brawlstars/
│   ├── application/PlayerService.kt                         # 고침: find, getPlayerBrawlerTrophies
│   └── implement/PlayerRepository.kt                        # 고침: findAllPlayerBrawlerTrophies
└── statistics/
    ├── domain/percentile/
    │   ├── PlayerPercentileDistribution.kt                  # 한 지표 · 한 브롤러의 분포에서 상위 N% 를 낸다
    │   ├── PlayerPercentileAccount.kt                       # 판정과 셈에 드는 플레이어의 값
    │   ├── PlayerPercentiles.kt                             # 낸 값 셋(없으면 null · 빈 묶음)
    │   └── PlayerPercentileGeneration.kt                    # 한 세대. 값 없음 규칙을 적용해 PlayerPercentiles 를 낸다
    ├── implement/percentile/
    │   ├── PlayerPercentileGenerationRepository.kt          # db-core 에서 가장 새 세대의 번호와 세대를 읽는다
    │   ├── PlayerPercentileGenerationRepositoryWithCache.kt # 세대를 앱 안에 들고, 간격마다 번호를 확인해 바꾼다
    │   └── PlayerPercentileProperties.kt                    # app.statistics.player-percentile
    ├── application/percentile/PlayerPercentileService.kt
    └── controller/
        ├── PlayerPercentileController.kt                    # GET /v1/statistics/players/{tag}/percentile
        ├── query/PlayerPercentileQueryComposer.kt
        └── response/
            ├── PlayerPercentileResponse.kt
            └── PlayerBrawlerPercentileResponse.kt
core/core-api/src/main/resources/application.yml             # 고침: 간격 60s
core/core-api/src/test/resources/application.yml             # 고침: 간격 0s(테스트는 요청마다 DB 를 본다)
docs/superglossary/glossary.md                               # 고침: 최신 · 읽기 · 간격의 설명
imstargg-backend/docs/player-percentile.md                   # 고침: 조회 절
imstargg-backend/gradle.properties                           # 고침: coreApiVersion
```

테스트는 같은 패키지 경로의 `src/test/kotlin` 에 둔다.

---

### Task 1: brawlstars 의 가벼운 읽기

조합기가 쓸 두 읽기를 brawlstars 의 Service 에 더한다. 지금의 `get` 은 없는 플레이어에 예외를 던지고, `getPlayerBrawlers` 는 아이템까지 읽느라 조회가 일곱 번이며 등록되지 않은 브롤러의 ID 를 잃는다.

**Files:**
- Modify: `core/core-api/src/main/kotlin/com/imstargg/api/brawlstars/implement/PlayerRepository.kt`
- Modify: `core/core-api/src/main/kotlin/com/imstargg/api/brawlstars/application/PlayerService.kt`
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/brawlstars/application/PlayerServiceTest.kt`(있는 파일에 더한다)

**Interfaces:**
- Produces:
  - `PlayerService.find(tag: BrawlStarsTag): Player?` — 없으면 null. 삭제된 플레이어도 돌려준다(`get` 과 같다).
  - `PlayerService.getPlayerBrawlerTrophies(tag: BrawlStarsTag): Map<BrawlStarsId, Int>` — 브롤러 ID → 지금 트로피. 플레이어가 없으면 빈 묶음. 등록되지 않은 브롤러의 줄도 든다.
  - `PlayerRepository.findAllPlayerBrawlerTrophies(tag: BrawlStarsTag): Map<BrawlStarsId, Int>`

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`PlayerServiceTest` 의 지금 준비 방식을 따른다)

```kotlin
@Test
fun `find 는 없는 플레이어에 null 을 돌려준다`() {
    assertThat(sut.find(BrawlStarsTag("#NONE"))).isNull()
}

@Test
fun `find 는 삭제된 플레이어도 돌려준다`() {
    playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#GONE").withStatus(PlayerStatus.DELETED).build())
    assertThat(sut.find(BrawlStarsTag("#GONE"))?.tag).isEqualTo(BrawlStarsTag("#GONE"))
}

@Test
fun `보유 브롤러의 트로피를 브롤러 ID 로 돌려준다 - 등록되지 않은 브롤러도 든다`() {
    val player = playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#ME").build())
    playerBrawlerJpaRepository.save(aPlayerBrawlerEntity().withPlayer(player).withBrawlerBrawlStarsId(16000000L).withTrophies(1234).build())
    playerBrawlerJpaRepository.save(aPlayerBrawlerEntity().withPlayer(player).withBrawlerBrawlStarsId(16999999L).withTrophies(7).build())

    val result = sut.getPlayerBrawlerTrophies(BrawlStarsTag("#ME"))

    assertThat(result).containsExactlyInAnyOrderEntriesOf(
        mapOf(BrawlStarsId(16000000L) to 1234, BrawlStarsId(16999999L) to 7),
    )
}

@Test
fun `없는 플레이어의 보유 브롤러 트로피는 빈 묶음이다`() {
    assertThat(sut.getPlayerBrawlerTrophies(BrawlStarsTag("#NONE"))).isEmpty()
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.api.brawlstars.application.PlayerServiceTest"`
Expected: 컴파일 실패(`find` · `getPlayerBrawlerTrophies` 없음)

- [ ] **Step 3: 구현한다**

`PlayerRepository.findAllPlayerBrawlerTrophies` 는 플레이어 한 줄과 보유 브롤러 줄만 읽는다(아이템 저장소를 부르지 않는다). `PlayerService` 의 두 메서드는 저장소에 그대로 넘긴다.

- [ ] **Step 4: 통과를 확인한다**

Run: 위와 같다. Expected: PASS

- [ ] **Step 5: 커밋**

```bash
./gradlew ktlintFormat ktlintCheck
git add core/core-api/src
git commit -m "feat(core-api): 플레이어를 예외 없이 찾고 보유 브롤러의 트로피만 읽는다"
```

---

### Task 2: 분포에서 상위 N% 내기

**Files:**
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/statistics/domain/percentile/PlayerPercentileDistribution.kt`
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/domain/percentile/PlayerPercentileDistributionTest.kt`

**Interfaces:**
- Produces:

```kotlin
class PlayerPercentileDistribution(
    denominator: Long,
    counts: Map<Int, Long>, // 값 → 그 값인 계정 수
) {
    /** 값이 같거나 높은 계정 수 ÷ 분모의 표기 값. 분모가 하한 미만이면 null. */
    fun percentileOf(value: Int): BigDecimal?
}
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
private val sut =
    PlayerPercentileDistribution(
        denominator = 1_000,
        counts = mapOf(0 to 400L, 100 to 300L, 200 to 200L, 300 to 100L),
    )

@Test fun `값이 같은 계정을 함께 센다`() { assertThat(sut.percentileOf(300)).isEqualByComparingTo("10.00") }
@Test fun `분포에 없는 값은 그 값보다 높은 계정을 센다`() { assertThat(sut.percentileOf(250)).isEqualByComparingTo("10.00") }
@Test fun `가운데 값`() { assertThat(sut.percentileOf(200)).isEqualByComparingTo("30.00") }
@Test fun `모든 계정보다 높으면 가장 작은 값이다`() { assertThat(sut.percentileOf(301)).isEqualByComparingTo("0.01") }
@Test fun `가장 낮은 값과 그 아래는 100 이다`() {
    assertThat(sut.percentileOf(0)).isEqualByComparingTo("100.00")
    assertThat(sut.percentileOf(-5)).isEqualByComparingTo("100.00")
}
@Test fun `끝의 0 이 남는다`() { assertThat(sut.percentileOf(200)!!.toPlainString()).isEqualTo("30.00") }

@Test
fun `분모가 하한 미만이면 내지 않는다`() {
    val small = PlayerPercentileDistribution(denominator = 999, counts = mapOf(10 to 999L))
    assertThat(small.percentileOf(10)).isNull()
}

@Test
fun `분모는 넘겨받은 값을 쓴다 - 계정 수의 합으로 다시 세지 않는다`() {
    val given = PlayerPercentileDistribution(denominator = 2_000, counts = mapOf(10 to 500L))
    assertThat(given.percentileOf(10)).isEqualByComparingTo("25.00")
}

@Test
fun `값이 없는 분포도 분모가 하한 이상이면 가장 작은 값을 낸다`() {
    val empty = PlayerPercentileDistribution(denominator = 1_000, counts = emptyMap())
    assertThat(empty.percentileOf(10)).isEqualByComparingTo("0.01")
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.api.statistics.domain.percentile.PlayerPercentileDistributionTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 구현한다**

생성자에서 값을 오름차순 기본형 배열(`IntArray`)과 "그 값부터 끝까지의 계정 수 합"(`LongArray`)으로 한 번 만들어 둔다. `percentileOf` 는 값이 같거나 큰 첫 자리를 이분 탐색으로 찾아 `PlayerPercentile.of(atOrAboveCount, denominator)` 를 돌려준다. 넘겨받은 `Map` 을 들고 있지 않는다(한 세대의 값 가짓수가 52만이다).

- [ ] **Step 4: 통과를 확인한다** — Run: 위와 같다. Expected: PASS

- [ ] **Step 5: 커밋**

```bash
./gradlew ktlintFormat ktlintCheck
git add core/core-api/src
git commit -m "feat(core-api): 백분위 분포에서 상위 N% 를 낸다"
```

---

### Task 3: 세대와 값 없음 규칙

**Files:**
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/statistics/domain/percentile/PlayerPercentileAccount.kt`
- Create: `.../domain/percentile/PlayerPercentiles.kt`
- Create: `.../domain/percentile/PlayerPercentileGeneration.kt`
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/domain/percentile/PlayerPercentileGenerationTest.kt`

**Interfaces:**
- Consumes: `PlayerPercentileDistribution.percentileOf(value: Int): BigDecimal?` (Task 2)
- Produces:

```kotlin
data class PlayerPercentileAccount(
    val trophies: Int,
    val highestTrophies: Int,
    val expLevel: Int,
    val victories3vs3: Int,
    val victoriesSolo: Int,
    val victoriesDuo: Int,
    val rankedSeasonId: Int,
    val rankedRank: Int,              // 랭크 번호. 받지 못한 랭크는 0
    val rankedElo: Int,
    val highestSeasonRankedElo: Int,
    val brawlerTrophies: Map<Long, Int>, // 브롤러 ID → 트로피. 보유 브롤러 수는 이 묶음의 크기다
)

data class PlayerPercentiles(
    val trophy: BigDecimal?,
    val ranked: BigDecimal?,
    val brawlerTrophies: Map<Long, BigDecimal>, // 값이 있는 브롤러만
) {
    companion object { val EMPTY = PlayerPercentiles(trophy = null, ranked = null, brawlerTrophies = emptyMap()) }
}

class PlayerPercentileGeneration(
    val id: Long,
    val rankedSeasonId: Int?,                                  // 세대의 현재 경쟁전 시즌. 없으면 null
    private val trophy: PlayerPercentileDistribution?,
    private val ranked: PlayerPercentileDistribution?,
    private val brawlerTrophies: Map<Long, PlayerPercentileDistribution>,
) {
    fun percentilesOf(account: PlayerPercentileAccount): PlayerPercentiles
}
```

규칙(설계 4.3 의 3~6):
- 빈 계정(`PlayerEmptyAccountPolicy.isEmpty`, 보유 브롤러 수 = `brawlerTrophies.size`)이면 `EMPTY`.
- 총 트로피: `trophy?.percentileOf(account.trophies)`.
- 경쟁전: `rankedSeasonId` 가 null 이 아니고 `RankedParticipationPolicy.isParticipant(rankedSeasonId = account.rankedSeasonId, currentRankedSeasonId = 세대의 시즌, rankedRank = account.rankedRank, rankedElo = account.rankedElo, highestSeasonRankedElo = account.highestSeasonRankedElo)` 일 때만 `ranked?.percentileOf(account.rankedElo)`. 랭크 번호를 조회 쪽에서 먼저 거르지 않는다.
- 브롤러: 보유 줄마다 그 브롤러의 분포에서 낸다. null 인 것은 싣지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

테스트 파일에 도우미 둘을 둔다: `distribution(vararg pairs: Pair<Int, Long>, denominator: Long = 1_000)` 과 기본값을 가진 `account(...)`(트로피 500, 최고 600, 레벨 10, 승리 1 · 0 · 0, 시즌 51, 랭크 10, 엘로 3200, 시즌 최고 3400, 브롤러 `16000000 → 300`). 세대의 기본은 시즌 51, 총 트로피 분포 `0→400, 500→600`, 경쟁전 분포 `3000→700, 3200→300`, 브롤러 `16000000` 의 분포 `0→500, 300→500`.

```kotlin
@Test
fun `세 값을 모두 낸다`() {
    val result = generation().percentilesOf(account())
    assertThat(result.trophy).isEqualByComparingTo("60.00")
    assertThat(result.ranked).isEqualByComparingTo("30.00")
    assertThat(result.brawlerTrophies).hasSize(1)
    assertThat(result.brawlerTrophies[16000000L]).isEqualByComparingTo("50.00")
}

@Test
fun `빈 계정이면 아무 값도 내지 않는다`() {
    val empty = account(trophies = 0, highestTrophies = 0, expLevel = 1, victories3vs3 = 0, brawlerTrophies = mapOf(16000000L to 0))
    assertThat(generation().percentilesOf(empty)).isEqualTo(PlayerPercentiles.EMPTY)
}

@Test
fun `트로피가 0 이어도 빈 계정이 아니면 100 이다`() { // Review Focus 3
    val result = generation().percentilesOf(account(trophies = 0))
    assertThat(result.trophy!!.toPlainString()).isEqualTo("100.00")
}

@Test fun `세대에 현재 시즌이 없으면 경쟁전을 내지 않는다`() { assertThat(generation(rankedSeasonId = null).percentilesOf(account()).ranked).isNull() }
@Test fun `플레이어의 시즌이 세대의 시즌과 다르면 경쟁전을 내지 않는다`() { assertThat(generation().percentilesOf(account(rankedSeasonId = 50)).ranked).isNull() }

@Test
fun `랭크의 시작 점수에 머문 미참가는 경쟁전을 내지 않는다`() {
    // 랭크 10 의 시작 점수는 3000 이다
    assertThat(generation().percentilesOf(account(rankedElo = 3000, highestSeasonRankedElo = 3000)).ranked).isNull()
}

@Test
fun `받지 못한 랭크는 0 으로 판정에 넘긴다 - 점수가 있으면 값을 낸다`() {
    val result = generation().percentilesOf(account(rankedRank = 0, rankedElo = 3200, highestSeasonRankedElo = 3200))
    assertThat(result.ranked).isEqualByComparingTo("30.00")
}

@Test
fun `시작 점수를 모르는 랭크는 엘로와 시즌 최고가 같아도 값을 낸다`() { // Review Focus 4
    val result = generation().percentilesOf(account(rankedRank = 22, rankedElo = 3200, highestSeasonRankedElo = 3200))
    assertThat(result.ranked).isEqualByComparingTo("30.00")
}

@Test fun `경쟁전 분포가 없으면 경쟁전을 내지 않는다`() { assertThat(generation(ranked = null).percentilesOf(account()).ranked).isNull() }
@Test fun `총 트로피 분포가 없으면 총 트로피를 내지 않는다`() { assertThat(generation(trophy = null).percentilesOf(account()).trophy).isNull() }

@Test
fun `분포가 없거나 분모가 모자란 브롤러는 싣지 않는다`() {
    val gen = generation(brawlerTrophies = mapOf(
        16000000L to distribution(0 to 500L, 300 to 500L),
        16000001L to distribution(0 to 999L, denominator = 999),
    ))
    val result = gen.percentilesOf(account(brawlerTrophies = mapOf(16000000L to 300, 16000001L to 10, 16000002L to 10)))
    assertThat(result.brawlerTrophies.keys).containsExactly(16000000L)
}

@Test
fun `보유 브롤러가 없으면 브롤러 값만 빈다`() {
    val result = generation().percentilesOf(account(brawlerTrophies = emptyMap()))
    assertThat(result.trophy).isNotNull()
    assertThat(result.brawlerTrophies).isEmpty()
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.api.statistics.domain.percentile.PlayerPercentileGenerationTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 세 파일을 구현한다** (위 Interfaces 와 규칙대로)

- [ ] **Step 4: 통과를 확인한다** — Run: 위와 같다. Expected: PASS

- [ ] **Step 5: 커밋**

```bash
./gradlew ktlintFormat ktlintCheck
git add core/core-api/src
git commit -m "feat(core-api): 백분위 세대에서 플레이어의 값을 집계와 같은 규칙으로 낸다"
```

---

### Task 4: 가장 새 세대 읽기

**Files:**
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/statistics/implement/percentile/PlayerPercentileGenerationRepository.kt`
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/implement/percentile/PlayerPercentileGenerationRepositoryTest.kt`

**Interfaces:**
- Consumes: db-core `PlayerPercentileGenerationJpaRepository.findTopByOrderByReferenceAtDescIdDesc()`, `PlayerPercentileDistributionJpaRepository.findAllByGenerationId(generationId: Long)`, 엔티티 `PlayerPercentileGenerationEntity(referenceAt, trophyWindowHours, rankedSeasonId, rankedWindowHours)` · `PlayerPercentileDistributionEntity(generationId, metric, brawlerBrawlStarsId, denominator, counts)`. 브롤러 지표가 아닌 줄의 브롤러 ID 는 0 이다.
- Produces:

```kotlin
@Repository
class PlayerPercentileGenerationRepository(/* 두 JPA 저장소 */) {
    /** 가장 새 세대(기준 시각이 가장 늦고, 같으면 번호가 큰 것)의 번호. 세대가 없으면 null. */
    fun findLatestId(): Long?

    /** 그 번호의 세대와 분포 줄 전부. 세대가 없으면 null. */
    @Transactional(readOnly = true)
    fun find(id: Long): PlayerPercentileGeneration?
}
```

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`CoreApiContextTest`, `@BeforeEach` 에서 `cleanUp.all()`)

```kotlin
@Test fun `세대가 없으면 번호도 세대도 없다`() {
    assertThat(sut.findLatestId()).isNull()
    assertThat(sut.find(1L)).isNull()
}

@Test
fun `기준 시각이 가장 늦은 세대가 가장 새 세대다 - 같으면 번호가 큰 것`() {
    val old = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T01:00:00Z"))
    val late1 = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z"))
    val late2 = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z"))
    assertThat(sut.findLatestId()).isEqualTo(late2.id).isNotEqualTo(old.id).isNotEqualTo(late1.id)
}

@Test
fun `세대의 분포 줄을 지표와 브롤러로 나눠 싣는다`() {
    val gen = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z", rankedSeasonId = 51))
    val other = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T01:00:00Z"))
    distributionJpaRepository.saveAll(listOf(
        distributionEntity(gen.id!!, PlayerPercentileMetric.TROPHY, 0L, 1_000, mapOf(0 to 400L, 500 to 600L)),
        distributionEntity(gen.id!!, PlayerPercentileMetric.RANKED, 0L, 1_000, mapOf(3000 to 700L, 3200 to 300L)),
        distributionEntity(gen.id!!, PlayerPercentileMetric.BRAWLER_TROPHY, 16000000L, 1_000, mapOf(0 to 500L, 300 to 500L)),
        distributionEntity(other.id!!, PlayerPercentileMetric.TROPHY, 0L, 1_000, mapOf(0 to 1_000L)),
    ))

    val result = sut.find(gen.id!!)!!

    assertThat(result.id).isEqualTo(gen.id)
    assertThat(result.rankedSeasonId).isEqualTo(51)
    val percentiles = result.percentilesOf(account()) // Task 3 의 기본 계정과 같은 값
    assertThat(percentiles.trophy).isEqualByComparingTo("60.00")
    assertThat(percentiles.ranked).isEqualByComparingTo("30.00")
    assertThat(percentiles.brawlerTrophies[16000000L]).isEqualByComparingTo("50.00")
}

@Test
fun `분포 줄이 없는 세대는 값 없는 세대로 읽힌다`() {
    val gen = generationJpaRepository.save(generationEntity(referenceAt = "2026-12-13T02:00:00Z", rankedSeasonId = null))
    assertThat(sut.find(gen.id!!)!!.percentilesOf(account())).isEqualTo(PlayerPercentiles.EMPTY)
}
```

`generationEntity` · `distributionEntity` · `account` 는 이 테스트 파일의 도우미다(엔티티 생성자를 이름 붙인 인자로 부른다. 창 시간은 168 · 24).

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.api.statistics.implement.percentile.PlayerPercentileGenerationRepositoryTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 구현한다** — 분포 줄을 지표로 갈라 `PlayerPercentileGeneration` 을 만든다. 같은 세대에 총 트로피 · 경쟁전 줄은 많아야 하나씩이다(유니크 키).

- [ ] **Step 4: 통과를 확인한다** — Run: 위와 같다. Expected: PASS

- [ ] **Step 5: 커밋**

```bash
./gradlew ktlintFormat ktlintCheck
git add core/core-api/src
git commit -m "feat(core-api): 백분위의 가장 새 세대를 읽는다"
```

---

### Task 5: 세대를 앱 안에 들고 있기

**Files:**
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/statistics/implement/percentile/PlayerPercentileProperties.kt`
- Create: `.../implement/percentile/PlayerPercentileGenerationRepositoryWithCache.kt`
- Modify: `core/core-api/src/main/resources/application.yml`, `core/core-api/src/test/resources/application.yml`
- Modify: `docs/superglossary/glossary.md`
- Test: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/implement/percentile/PlayerPercentileGenerationRepositoryWithCacheTest.kt`

**Interfaces:**
- Consumes: `PlayerPercentileGenerationRepository.findLatestId(): Long?`, `.find(id: Long): PlayerPercentileGeneration?` (Task 4)
- Produces:

```kotlin
@ConfigurationProperties("app.statistics.player-percentile")
data class PlayerPercentileProperties(
    val latestGenerationReadInterval: Duration = Duration.ofSeconds(60), // 음수면 기동 실패. 0 이면 요청마다 번호를 확인한다
)

@Repository
class PlayerPercentileGenerationRepositoryWithCache(
    private val playerPercentileGenerationRepository: PlayerPercentileGenerationRepository,
    private val properties: PlayerPercentileProperties,
    private val clock: Clock,
) {
    /** 들고 있는 가장 새 세대. 세대가 없거나 아직 읽지 못했으면 null. 예외를 던지지 않는다. */
    fun findLatest(): PlayerPercentileGeneration?
}
```

동작(설계 4.4. 시그니처와 테스트만으로는 정해지지 않아 적는다):
1. 마지막 확인에서 간격이 지나지 않았으면 들고 있는 세대를 돌려준다. DB 를 보지 않는다.
2. 간격이 지났으면 **한 스레드만** 확인한다. 그동안 온 다른 요청은 기다리지 않고 들고 있는 세대(없으면 null)를 돌려준다.
3. 확인은 `findLatestId()` 다. 든 세대의 번호와 같으면 그대로 둔다. 다르면 `find(id)` 로 읽어 통째로 바꾼다. 번호가 null 이면(세대가 없다) 든 것을 비운다.
4. 확인이나 읽기가 예외를 던지면 `log.warn(ex) { "[플레이어 백분위 조회] 가장 새 세대 읽기 실패" }` 를 남기고 들고 있던 세대로 답한다. 다음 확인은 간격 뒤다(실패한 때를 마지막 확인으로 적는다).
5. 시각은 `clock.instant()` 로만 본다.
6. 든 세대가 바뀔 때(처음 읽기, 번호가 바뀜, 세대가 없어 비움)에만 info 한 줄을 남긴다: `[플레이어 백분위 조회] 든 세대를 바꿨다 - generationId=…, previousGenerationId=…, readMs=…`. 읽는 데 걸린 시간은 `System.nanoTime()` 으로 잰다. 설계 결정 2 의 "서버 로그"다. 처음 계획에는 빠져 있었고 브랜치 전체 리뷰에서 더했다.

설정:
- `src/main/resources/application.yml` 의 공통 문서 `app:` 아래에 더한다.

```yaml
  # 플레이어 백분위 조회. 가장 새 세대의 번호를 이 간격마다 확인하고, 바뀌었을 때만 분포를 다시 읽는다
  statistics:
    player-percentile:
      latest-generation-read-interval: 60s
```

- `src/test/resources/application.yml` 에는 같은 키를 `0s` 로 둔다(컨텍스트 테스트가 요청마다 DB 를 본다).

용어 사전: 세 줄의 설명 끝에 덧붙인다(표의 다른 칸은 그대로).
- `최신 | latest`: "백분위의 가장 새 세대(기준 시각이 가장 늦은 세대)에도 쓴다"
- `읽기 | read`: "조회 쪽이 가장 새 세대를 DB 에서 읽어 오는 일에도 쓴다(latest-generation-read-interval)"
- `간격 | interval`: "가장 새 세대의 번호를 다시 확인하기까지 두는 시간에도 쓴다"

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`CoreApiContextTest` 다. 빈 하나를 여러 테스트가 함께 쓰면 든 세대가 남으므로, **테스트마다 `sut` 를 직접 만든다**: 주입받은 `PlayerPercentileGenerationRepository` 를 `spyk` 로 감싸고, `PlayerPercentileProperties(Duration.ofSeconds(60))`, 시각을 바꿀 수 있는 `Clock`(`mockk<Clock>()` 에 `every { clock.instant() } answers { now }`)을 넘긴다. 세대와 분포는 Task 4 의 도우미처럼 JPA 저장소로 넣는다.

```kotlin
@Test fun `세대가 없으면 null 이다`() { assertThat(sut.findLatest()).isNull() }

@Test
fun `처음 부르면 가장 새 세대를 읽어 든다`() {
    val gen = saveGeneration("2026-12-13T02:00:00Z")
    assertThat(sut.findLatest()!!.id).isEqualTo(gen.id)
}

@Test
fun `간격 안에서는 DB 를 다시 보지 않는다`() {
    saveGeneration("2026-12-13T02:00:00Z")
    sut.findLatest()
    now = now.plusSeconds(59)
    sut.findLatest()
    verify(exactly = 1) { repository.findLatestId() }
}

@Test
fun `간격이 지나도 세대가 그대로면 분포를 다시 읽지 않는다`() {
    saveGeneration("2026-12-13T02:00:00Z")
    sut.findLatest()
    now = now.plusSeconds(60)
    sut.findLatest()
    verify(exactly = 2) { repository.findLatestId() }
    verify(exactly = 1) { repository.find(any()) }
}

@Test
fun `간격이 지나 새 세대가 있으면 바꾼다`() {
    saveGeneration("2026-12-13T02:00:00Z")
    sut.findLatest()
    val next = saveGeneration("2026-12-13T03:00:00Z")
    now = now.plusSeconds(60)
    assertThat(sut.findLatest()!!.id).isEqualTo(next.id)
}

@Test
fun `세대가 모두 사라지면 든 것을 비운다`() {
    saveGeneration("2026-12-13T02:00:00Z")
    sut.findLatest()
    cleanUp.all()
    now = now.plusSeconds(60)
    assertThat(sut.findLatest()).isNull()
}

@Test
fun `읽기가 실패하면 들고 있던 세대로 답하고 다음 간격에 다시 읽는다`() {
    val gen = saveGeneration("2026-12-13T02:00:00Z")
    sut.findLatest()
    val next = saveGeneration("2026-12-13T03:00:00Z")
    every { repository.findLatestId() } throws IllegalStateException("db down") andThenAnswer { callOriginal() }

    now = now.plusSeconds(60)
    assertThat(sut.findLatest()!!.id).isEqualTo(gen.id)   // 실패: 앞 세대
    assertThat(sut.findLatest()!!.id).isEqualTo(gen.id)   // 간격 안: 다시 보지 않는다
    now = now.plusSeconds(60)
    assertThat(sut.findLatest()!!.id).isEqualTo(next.id)  // 다음 간격: 새 세대
}

@Test
fun `첫 읽기가 실패하면 예외 없이 null 이다`() { // Review Focus 2
    saveGeneration("2026-12-13T02:00:00Z")
    every { repository.findLatestId() } throws IllegalStateException("db down")
    assertThat(sut.findLatest()).isNull()
}

@Test
fun `함께 온 요청에 읽기는 한 번이고 나머지는 기다리지 않는다`() {
    saveGeneration("2026-12-13T02:00:00Z")
    val entered = CountDownLatch(1)
    val release = CountDownLatch(1)
    every { repository.find(any()) } answers { entered.countDown(); release.await(5, TimeUnit.SECONDS); callOriginal() }

    val first = CompletableFuture.supplyAsync { sut.findLatest() }
    assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue()
    val others = (1..8).map { CompletableFuture.supplyAsync { sut.findLatest() } }
    // 읽는 중인 요청을 풀기 전에 나머지가 끝난다(기다리지 않는다). 든 세대가 없으므로 null 이다
    assertThat(others.map { it.get(2, TimeUnit.SECONDS) }).containsOnlyNulls()
    release.countDown()
    assertThat(first.get(5, TimeUnit.SECONDS)).isNotNull()
    verify(exactly = 1) { repository.find(any()) }
}

@Test
fun `간격이 음수면 만들지 못한다`() {
    val thrown = catchThrowableOfType(IllegalArgumentException::class.java) { PlayerPercentileProperties(Duration.ofSeconds(-1)) }
    assertThat(thrown).isNotNull()
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.api.statistics.implement.percentile.PlayerPercentileGenerationRepositoryWithCacheTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 구현한다** — 스케줄러를 두지 않는다. 든 세대와 마지막 확인 시각은 `@Volatile` 필드나 `AtomicReference` 로, "한 스레드만"은 `ReentrantLock.tryLock()` 으로 한다. 스프링 캐시(`@Cacheable`)를 쓰지 않는다(공용 Caffeine 은 300초에 지우고 실패 때 앞 값을 남기지 못한다).

- [ ] **Step 4: 통과를 확인한다** — Run: 위와 같다. Expected: PASS. 이어서 `./gradlew :core:core-api:test --tests "com.imstargg.CoreApiApplicationTest"` 로 설정이 묶이는지(기동) 본다.

- [ ] **Step 5: 커밋**

```bash
./gradlew ktlintFormat ktlintCheck
git add core/core-api/src ../docs/superglossary/glossary.md
git commit -m "feat(core-api): 백분위의 가장 새 세대를 앱 안에 들고 간격마다 바뀌었는지 본다"
```

---

### Task 6: Service · 조합기 · 컨트롤러

**Files:**
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/statistics/application/percentile/PlayerPercentileService.kt`
- Create: `.../statistics/controller/response/PlayerPercentileResponse.kt`, `.../response/PlayerBrawlerPercentileResponse.kt`
- Create: `.../statistics/controller/query/PlayerPercentileQueryComposer.kt`
- Create: `.../statistics/controller/PlayerPercentileController.kt`
- Test: `.../statistics/controller/response/PlayerPercentileResponseTest.kt`(단위), `.../statistics/controller/query/PlayerPercentileQueryComposerTest.kt`(컨텍스트, 실제 DB), `.../statistics/controller/PlayerPercentileControllerTest.kt`(MockMvc)

**Interfaces:**
- Consumes: `PlayerService.find` · `isDeleted` · `getPlayerBrawlerTrophies`(Task 1), `PlayerPercentileGenerationRepositoryWithCache.findLatest()`(Task 5), `PlayerPercentileGeneration.percentilesOf`(Task 3)
- Produces:

```kotlin
@Service
class PlayerPercentileService(/* PlayerPercentileGenerationRepositoryWithCache */) {
    /** 세대가 없으면 PlayerPercentiles.EMPTY. */
    fun get(account: PlayerPercentileAccount): PlayerPercentiles
}

data class PlayerPercentileResponse(
    val trophy: String?,
    val ranked: String?,
    val brawlers: List<PlayerBrawlerPercentileResponse>, // 값이 있는 브롤러만, 브롤러 ID 오름차순
) {
    companion object {
        val EMPTY = PlayerPercentileResponse(trophy = null, ranked = null, brawlers = emptyList())
        fun of(percentiles: PlayerPercentiles): PlayerPercentileResponse // BigDecimal.toPlainString()
    }
}

data class PlayerBrawlerPercentileResponse(val brawlerId: Long, val trophy: String)

@Component
class PlayerPercentileQueryComposer(/* PlayerService, PlayerPercentileService */) {
    fun getPercentile(playerTag: BrawlStarsTag): PlayerPercentileResponse
}

// PlayerPercentileController
@GetMapping("/v1/statistics/players/{tag}/percentile")
fun getPercentile(@PathVariable tag: String): ResponseEntity<PlayerPercentileResponse>
```

조합기의 차례: `playerService.find(tag)` 가 null 이면 `EMPTY` → `playerService.isDeleted(tag)` 면 `EMPTY` → `getPlayerBrawlerTrophies(tag)` → `PlayerPercentileAccount`(랭크는 `player.rankedRank?.value ?: 0`, 브롤러 ID 는 `BrawlStarsId.value`) → `playerPercentileService.get(account)` → `PlayerPercentileResponse.of`. 컨트롤러는 `BrawlStarsTag(tag)` 를 만들어 조합기에 넘긴다(같은 자리의 `PlayerStatsController` 와 같다).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`PlayerPercentileResponseTest`:

```kotlin
@Test
fun `끝의 0 을 채운 문자열로 옮기고 브롤러는 ID 차례다`() {
    val result = PlayerPercentileResponse.of(PlayerPercentiles(
        trophy = BigDecimal("84.00"),
        ranked = BigDecimal("0.01"),
        brawlerTrophies = mapOf(16000002L to BigDecimal("100.00"), 16000000L to BigDecimal("4.52")),
    ))
    assertThat(result.trophy).isEqualTo("84.00")
    assertThat(result.ranked).isEqualTo("0.01")
    assertThat(result.brawlers).containsExactly(
        PlayerBrawlerPercentileResponse(brawlerId = 16000000L, trophy = "4.52"),
        PlayerBrawlerPercentileResponse(brawlerId = 16000002L, trophy = "100.00"),
    )
}

@Test fun `값이 없으면 null 과 빈 목록이다`() { assertThat(PlayerPercentileResponse.of(PlayerPercentiles.EMPTY)).isEqualTo(PlayerPercentileResponse.EMPTY) }
```

`PlayerPercentileQueryComposerTest`(`@BeforeEach` 에서 `cleanUp.all()`. 세대는 Task 4 의 값으로 넣는다: 시즌 51, 총 트로피 `0→400, 500→600`, 경쟁전 `3000→700, 3200→300`, 브롤러 `16000000` `0→500, 300→500`. 플레이어의 기본은 `#ME`, 트로피 500, 최고 600, 레벨 10, 3v3 승리 1, 시즌 51, 랭크 번호 10, 엘로 3200, 시즌 최고 3400, 보유 `16000000 → 300`):

```kotlin
@Test
fun `플레이어의 저장된 값으로 세 값을 낸다`() {
    val result = sut.getPercentile(BrawlStarsTag("#ME"))
    assertThat(result.trophy).isEqualTo("60.00")
    assertThat(result.ranked).isEqualTo("30.00")
    assertThat(result.brawlers).containsExactly(PlayerBrawlerPercentileResponse(brawlerId = 16000000L, trophy = "50.00"))
}

@Test fun `없는 플레이어는 값 없음이다`() { assertThat(sut.getPercentile(BrawlStarsTag("#NONE"))).isEqualTo(PlayerPercentileResponse.EMPTY) }
@Test fun `삭제된 플레이어는 값 없음이다`() { /* 같은 값의 플레이어를 PlayerStatus.DELETED 로 저장 */ }
@Test fun `세대가 없으면 값 없음이다`() { /* 플레이어만 저장 */ }

@Test
fun `랭크를 받지 못한 플레이어도 점수가 있으면 경쟁전 값을 낸다`() {
    // rankedRank 를 PlayerRankedRankEmbeddable()(번호 0)로 저장, 엘로 3200 · 시즌 최고 3200
    assertThat(sut.getPercentile(BrawlStarsTag("#ME")).ranked).isEqualTo("30.00")
}

@Test
fun `보유 브롤러 줄이 없어도 총 트로피 값은 낸다`() { // Review Focus 1
    // 플레이어만 저장(보유 줄 없음)
    val result = sut.getPercentile(BrawlStarsTag("#ME"))
    assertThat(result.trophy).isEqualTo("60.00")
    assertThat(result.brawlers).isEmpty()
}

@Test
fun `등록되지 않은 브롤러의 보유 줄도 분포가 있으면 싣는다`() {
    // 브롤러 테이블에 없는 16999999 의 보유 줄(트로피 300)과 그 브롤러의 분포를 넣는다
    assertThat(sut.getPercentile(BrawlStarsTag("#ME")).brawlers.map { it.brawlerId }).contains(16999999L)
}
```

주석만 있는 테스트는 구현할 때 본문을 채운다(준비 한두 줄과 `isEqualTo(PlayerPercentileResponse.EMPTY)`).

`PlayerPercentileControllerTest`(`@AutoConfigureMockMvc`, 조합기는 `@MockkBean` — `PlayerStatsControllerTest` 와 같은 방식): 경로의 태그는 URI 템플릿으로 넘긴다(글자 그대로 `%23TAG` 를 쓰면 두 번 인코딩된다). 조합기 스텁에 `any()` 를 쓰지 않는다(MockK 가 검증 있는 값 클래스의 무작위 값을 만들지 못한다). 구현 중에 고친 것이다.

```kotlin
@Test
fun `백분위를 200 으로 돌려준다`() {
    every { playerPercentileQueryComposer.getPercentile(BrawlStarsTag("#TAG")) } returns
        PlayerPercentileResponse(trophy = "8.07", ranked = null, brawlers = listOf(PlayerBrawlerPercentileResponse(16000000L, "84.00")))

    mockMvc.get("/v1/statistics/players/{tag}/percentile", "#TAG").andExpect {
        status { isOk() }
        jsonPath("$.trophy") { value("8.07") }
        jsonPath("$.ranked") { value(null) }
        jsonPath("$.brawlers[0].brawlerId") { value(16000000) }
        jsonPath("$.brawlers[0].trophy") { value("84.00") }
        jsonPath("$.length()") { value(3) } // 표기 값 밖의 필드가 없다
    }
}

@Test
fun `값이 없어도 200 이다`() {
    every { playerPercentileQueryComposer.getPercentile(BrawlStarsTag("#TAG")) } returns PlayerPercentileResponse.EMPTY
    mockMvc.get("/v1/statistics/players/{tag}/percentile", "#TAG").andExpect {
        status { isOk() }
        jsonPath("$.brawlers.length()") { value(0) }
    }
}

@Test
fun `꼴이 틀린 태그는 같은 자리의 플레이어 통계와 같은 상태 코드다`() { // Review Focus 5
    val sibling = mockMvc.get("/v1/statistics/players/abc/brawler/ranked").andReturn().response.status
    val result = mockMvc.get("/v1/statistics/players/abc/percentile").andReturn().response.status
    assertThat(result).isEqualTo(sibling)
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.api.statistics.controller.*Percentile*"`
Expected: 컴파일 실패

- [ ] **Step 3: 다섯 파일을 구현한다** (위 Interfaces 와 차례대로)

- [ ] **Step 4: 통과와 구조 검사를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.api.statistics.*"` → PASS
Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :architecture-test:test` → PASS, `ProductionPinnedViolations.kt` 는 바뀌지 않는다(`git status` 로 확인)

- [ ] **Step 5: 커밋**

```bash
./gradlew ktlintFormat ktlintCheck
git add core/core-api/src
git commit -m "feat(core-api): 플레이어 백분위 조회 API 를 더한다"
```

---

### Task 7: PostgreSQL 확인 · 운영 크기 측정 · 문서 · 버전

**Files:**
- Create: `core/core-api/src/test/kotlin/com/imstargg/api/statistics/implement/percentile/PlayerPercentileGenerationLoadMeasureTest.kt` (`@Tag("develop")`, CI 에서 돌지 않는다)
- Modify: `imstargg-backend/docs/player-percentile.md`
- Modify: `imstargg-backend/gradle.properties`

**Interfaces:**
- Consumes: Task 4 · 5 의 저장소

- [ ] **Step 1: 측정 테스트를 쓴다**

운영 풀 크기의 한 세대(값 가짓수의 합 약 52만, `docs/player-percentile-measure.md` 의 잰 값)를 JPA 로 넣는다: 총 트로피 한 줄에 값 150,000가지, 경쟁전 한 줄에 12,000가지, 브롤러 109줄에 3,300가지씩(계정 수는 1, 분모는 3,000,000). 그 뒤 `PlayerPercentileGenerationRepository.find(id)` 를 다섯 번 불러 걸린 시간(ms)을 각각 찍고, 읽은 세대를 든 채 `System.gc()` 뒤의 힙 사용량과 세대를 놓고 `System.gc()` 한 뒤의 힙 사용량의 차(MB)를 찍는다. 단언은 "읽은 세대의 번호가 넣은 번호와 같다" 하나다.

- [ ] **Step 2: 임시 PostgreSQL 에서 돌린다**

측정용 컨테이너 `percentile-measure-pg`(PostgreSQL 18.3, 포트 15432)가 떠 있다. **이 컨테이너를 지우거나 다시 만들지 않는다.** 그 안에 새 데이터베이스 하나를 만들어(`docker exec percentile-measure-pg psql -U postgres -c "create database api_read_check"`) `infrastructure/db-core/src/main/resources/schema.sql` 을 적용하고, 테스트의 데이터소스를 그 DB 로 돌려 아래 둘을 돌린다. 접속 값은 워커의 컨텍스트 테스트를 PostgreSQL 에서 돌릴 때와 같이 JVM 옵션으로 넘긴다(컨테이너의 계정은 `postgres`, 비밀번호는 `docs/player-percentile-measure.md` 의 `docker run` 줄에 있다).

```bash
export JAVA_TOOL_OPTIONS="-Dstorage.datasource.core.driver-class-name=org.postgresql.Driver \
  -Dstorage.datasource.core.jdbc-url=jdbc:postgresql://localhost:15432/api_read_check \
  -Dstorage.datasource.core.username=postgres -Dstorage.datasource.core.password=<비밀번호> \
  -Dspring.jpa.hibernate.ddl-auto=validate"
```

테스트 로그의 `Database JDBC URL` 이 postgresql 인지 본다(H2 면 옵션이 먹지 않은 것이다). `CleanUp.all()` 이 테이블을 비우므로 이 임시 DB 에만 쓴다. 끝나면 `unset JAVA_TOOL_OPTIONS` 한다.

- `./gradlew :core:core-api:test --tests "com.imstargg.api.statistics.implement.percentile.*"` → PASS (jsonb 묶음을 PostgreSQL 에서 읽는다)
- `./gradlew :core:core-api:developTest --tests "*PlayerPercentileGenerationLoadMeasureTest"` → 찍힌 시간과 힙

끝나면 만든 데이터베이스만 지운다(`drop database api_read_check`). PostgreSQL 에서 돌리지 못했으면 돌리지 못한 까닭을 보고에 적고 H2 의 값만 적는다. 잰 척하지 않는다.

- [ ] **Step 3: 운영 문서에 조회 절을 더한다**

`imstargg-backend/docs/player-percentile.md` 끝에 "7. 조회 API" 를 더한다. 담을 것:
- 경로와 응답의 모양(표기 값만, 끝의 0 을 채운 문자열, 없으면 null)과 값이 없는 경우의 목록(설계 4.3).
- core-api 가 세대를 드는 방법: 설정 키 `app.statistics.player-percentile.latest-generation-read-interval`(60초), 번호가 바뀔 때만 분포를 읽는다, 파드마다 따로 들어 길게는 간격만큼 이웃한 세대로 답한다, 배치가 멈추면 마지막 세대로 답한다.
- 값이 안 보일 때 볼 것: 세대가 있는가(1절의 요약 로그), 경고 로그 `[플레이어 백분위 조회] 가장 새 세대 읽기 실패`, 플레이어가 빈 계정 · 삭제 · 시즌이 다른가.
- Step 2 에서 잰 값(읽는 시간, 힙)과 잰 환경.

- [ ] **Step 4: 버전을 올린다**

Run(리포 루트에서): `python3 .claude/skills/release-management/scripts/bump_version.py core-api minor`
Expected: `coreApiVersion=1.8.0-SNAPSHOT`. core-batch · core-worker 는 그대로다(`git diff --stat` 에 core-enum · db-core 의 운영 코드가 없어야 한다).

- [ ] **Step 5: 전체 검사**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck test`
Expected: BUILD SUCCESSFUL. 실패 0.

- [ ] **Step 6: 커밋**

```bash
git add core/core-api/src docs/player-percentile.md gradle.properties
git commit -m "docs(core-api): 백분위 조회의 운영 문서와 읽기 측정을 더하고 버전을 올린다"
```

---

## 계획 밖(조정자가 한다)

- DOMAIN.md 의 statistics 규칙에 조회 한 줄을 더하는 일. 초안을 사용자에게 보이고 확인받은 뒤 domain 스킬로 고친다.
- 결정 기록(설계 결정 3 · 5 · 6)을 남길지 사용자에게 제안하는 일.
- 프런트 계획과 구현, 아티팩트.
- PR 을 여는 일(코드가 다 된 뒤 사용자에게 묻는다. 합치지 않는다).
