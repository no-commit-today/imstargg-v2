# 쇼다운 전 슬롯 집계 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 시작일 이후의 쇼다운 전투를 로비 단위로 저장하고, 봇이 없는 로비의 전 슬롯을 순위 통계에 센다.

**Architecture:** 시작일 상수 하나를 `core-enum` 에 두고 워커와 배치가 함께 본다. 워커는 통계 전투의 순위형 줄의 키만 바꾸고 전적의 키는 그대로 둔다. 배치의 순위 집계기는 전투 날짜로 갈라, 시작일 앞은 지금 규칙, 이후는 "봇 없는 로비의 전 슬롯" 규칙으로 센다. 감시 누적기에 지표 셋을 더한다.

**Tech Stack:** Kotlin 2.3, Spring Boot 4, Spring Batch, JPA·QueryDSL, JUnit 5·AssertJ·MockK, H2(MODE=PostgreSQL) 테스트 DB

**Spec:** `docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md`

## Global Constraints

- 시작일은 `StatsEventModeType.RANK_LOBBY_START_DATE` 하나다. 값은 `LocalDate.of(2026, 12, 10)`(운영 반영 예정일의 이틀 뒤 이후. 릴리즈 준비 때 다시 확인한다). 설정값으로 두지 않는다.
- 테스트는 시작일을 날짜 리터럴로 적지 않는다. `RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toInstant()` 에서 더하거나 빼서 쓴다.
- 전투 날짜는 KST 다. 워커는 `Instant.toKoreaLocalDate()`(통계 전투 엔티티의 `battle_date` 를 정하는 함수), 배치는 `StatsBattle.battleDate` 를 쓴다.
- 전적의 키(`BattleBuilder` 가 만드는 `Battle.battleKey`)는 바꾸지 않는다. 결과형 통계 전투의 키도 그대로다.
- 기본 이름은 플레이어 이름(`name`. 브롤러 이름이 아니다)이 정확히 `"Brawler"` 인 것이다. 대소문자와 공백을 구분한다.
- 순위는 팀의 순번 + 1 이다.
- 스키마, 화면, API 응답을 바꾸지 않는다.
- 명령은 `imstargg-backend` 에서 돌린다. 테스트는 `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew …` 로 돌린다(로컬 셸의 활성 프로필이 클라이언트 설정 테스트를 깨뜨린다). 같은 워크트리에서 Gradle 을 둘 동시에 돌리지 않는다.
- 커밋 전에 바꾼 모듈마다 `./gradlew :<모듈>:ktlintFormat` 을 돌리고, 따로 `./gradlew :<모듈>:ktlintCheck` 를 돌린다. 형식 정리 뒤 `git diff --stat` 에 무관한 파일이 없는지 본다.
- 새 테스트 클래스에 `@Tag("context")` 를 달지 않는다(`CoreBatchContextTest`·`CoreWorkerContextTest` 가 이미 단다). 파일당 클래스 하나다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 그대로 붙인다. push 하지 않는다.
- 이름은 용어 사전(`docs/superglossary/glossary.md`)을 따른다. 아래 인터페이스의 이름을 그대로 쓴다.

## Review Focus

- **실제 날짜가 시작일을 지나도 워커 테스트의 결과가 같아야 한다.** 워커 테스트의 시계는 실제 시계라, 지금 시각 근처의 순위형 전투 둘을 같은 로비로 만든 테스트는 시작일 뒤에 줄 수가 바뀐다. Task 1 의 Step 1 이 그런 테스트를 고친다.
- **KST 자정 경계에서 워커와 배치가 같은 날짜를 봐야 한다.** 시작일 0시 1초 전의 전투는 팀 키로 저장되고 수집자 팀만 세진다. Task 1 과 Task 3 이 같은 시각(`startAt.minusSeconds(1)`)으로 고정한다.
- **수집자 본인의 이름이 `Brawler` 인 로비는 빼지 않는다.** 사람의 0.2% 가 기본 이름이다. Task 2 가 고정한다.
- **수집자 태그가 두 팀에 있거나 없는 줄은 순위를 확인할 수 없다.** 세지 않는다. Task 2·3 이 고정한다.
- **범위 맞추기가 시작일 앞뒤가 섞인 날들을 빼도 통계가 남지 않는다.** 같은 줄은 언제 읽어도 같은 값을 내야 한다. Task 3 의 잡 테스트가 고정한다.

---

### Task 1: 시작일과 순위형 로비 키 (core-enum, core-worker)

**Files:**
- Modify: `core/core-enum/src/main/kotlin/com/imstargg/core/enums/StatsEventModeType.kt`
- Modify: `core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/stats/StatsBattleAggregateApplier.kt`
- Modify: `infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/battle/BattleKeyEmbedded.kt` (KDoc 만)
- Test: `core/core-worker/src/test/kotlin/com/imstargg/core/worker/application/stats/StatsBattleAggregateApplierTest.kt`
- Test: `core/core-worker/src/test/kotlin/com/imstargg/core/worker/domain/BattleBuilderTest.kt`

**Interfaces:**
- Produces: `StatsEventModeType.RANK_LOBBY_START_DATE: LocalDate` (companion 의 `val`). Task 3·4 가 쓴다.
- Produces: 워커가 저장하는 순위형 줄의 키. 전투 날짜 ≥ 시작일이면 `BattleKeyEmbedded.create(battle.battleAt, battle.teams.flatten().map { it.brawlStarsTag }).value`, 앞이면 `battle.battleKey`.

- [ ] **Step 1: 시계에 기대는 기존 테스트를 고친다**

`apply 헤더와 팀원 행` 의 `팀원 행은 테이블마다 한 번에 넘긴다` 에서 두 번째 순위형 전투를 다른 로비로 만든다. 두 전투가 같은 시각·같은 태그라 시작일 뒤에는 한 로비가 된다.

```kotlin
createRankBattle("rank-battle-key-1", battleAt, "#SOLO1"),
createRankBattle("rank-battle-key-2", battleAt, "#T0P0", teams = createTeams(teamCount = 10, teamSize = 1)),
```

단언(`RANK` 20줄, `RESULT` 18줄)은 그대로다. 다른 순위형 테스트는 전투가 하나이거나 로비가 서로 달라 시작일 앞뒤로 결과가 같다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`StatsBattleAggregateApplierTest` 에 `@Nested inner class \`apply 순위형 로비 키\`` 를 더한다. 시계를 고정한 적용기를 테스트 안에서 만든다(아래 `orderedApplier` 테스트처럼 생성자에 저장소를 넘긴다).

```kotlin
private val startAt: Instant = StatsEventModeType.RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toInstant()

private fun applierAt(now: Instant) =
    StatsBattleAggregateApplier(Clock.fixed(now, KOREA_ZONE), statsRankBattleRepository, statsResultBattleRepository, teamPlayerRepository, statsEventModeSnapshot)

private fun trioAt(battleKey: String, battleAt: Instant, collectorTag: String, battleRank: Int, teams: List<List<BattleTeamPlayer>>) =
    createRankBattle(battleKey, battleAt, collectorTag, modeBrawlStarsId = 38L, teams = teams, battleRank = battleRank)

@Test
fun `시작일 0시의 같은 로비를 다른 팀의 수집자가 차례로 넘기면 로비 키로 한 줄만 저장한다`() {
    val teams = createTeams(teamCount = 4, teamSize = 3)
    val applier = applierAt(startAt.plus(Duration.ofHours(12)))

    applier.apply(listOf(trioAt("team-key-0", startAt, "#T0P0", 1, teams)))
    applier.apply(listOf(trioAt("team-key-1", startAt, "#T1P0", 2, teams)))

    val saved = statsRankBattleRepository.findAll().single()
    assertThat(saved.playerBrawlStarsTag).isEqualTo("#T0P0")
    assertThat(saved.battleRank).isEqualTo(1)
    assertThat(saved.battleKey).isEqualTo(BattleKeyEmbedded.create(startAt, teams.flatten().map { it.brawlStarsTag }).value)
    assertThat(countRows(StatsBattleTeamPlayerTable.RANK)).isEqualTo(12)
}

@Test
fun `시작일 이후의 같은 로비가 한 묶음에 둘이면 한 줄만 저장한다`() {
    val teams = createTeams(teamCount = 4, teamSize = 3)

    applierAt(startAt.plus(Duration.ofHours(12)))
        .apply(listOf(trioAt("team-key-0", startAt, "#T0P0", 1, teams), trioAt("team-key-1", startAt, "#T1P0", 2, teams)))

    assertThat(statsRankBattleRepository.findAll().single().playerBrawlStarsTag).isEqualTo("#T0P0")
}

@Test
fun `시작일 0시 1초 전의 같은 로비는 팀 키로 팀마다 저장한다`() {
    val teams = createTeams(teamCount = 4, teamSize = 3)
    val battleAt = startAt.minusSeconds(1)
    val applier = applierAt(startAt.plus(Duration.ofHours(12)))

    applier.apply(listOf(trioAt("team-key-0", battleAt, "#T0P0", 1, teams)))
    applier.apply(listOf(trioAt("team-key-1", battleAt, "#T1P0", 2, teams)))

    assertThat(statsRankBattleRepository.findAll().map { it.battleKey }).containsExactlyInAnyOrder("team-key-0", "team-key-1")
}
```

`BattleBuilderTest` 에 `rank 응답은 시작일 이후에도 자기 팀 태그만으로 키를 생성한다` 를 더한다. `rank 응답은 자기 팀 태그만으로 키를 생성한다` 와 같은 응답에서 `battleTime` 만 `StatsEventModeType.RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toOffsetDateTime()` 로 바꾸고, 같은 단언(`#A`, `#B` 두 태그의 키)을 둔다.

- [ ] **Step 3: 테스트가 실패하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-worker:test --tests "com.imstargg.core.worker.application.stats.StatsBattleAggregateApplierTest" --tests "com.imstargg.core.worker.domain.BattleBuilderTest"`
Expected: `RANK_LOBBY_START_DATE` 가 없어 컴파일이 실패한다.

- [ ] **Step 4: 시작일 상수를 더한다**

`StatsEventModeType` 의 companion 에 `val RANK_LOBBY_START_DATE: LocalDate = LocalDate.of(2026, 12, 10)` 을 둔다. KDoc 에 적을 것: 이 날짜(KST 전투 날짜) 이상인 순위형 전투는 로비 단위로 저장하고(core-worker) 로비의 전 슬롯을 집계한다(core-batch). 두 앱이 함께 보므로 상수다. 운영 반영이 끝나는 날의 이틀 뒤 이후여야 하고, 한번 지난 뒤에는 옮기지 않는다(옮기면 겹치는 날짜에 두 키 방식이 섞인다). 설계 문서 경로.

- [ ] **Step 5: 순위형 줄의 키를 바꾼다**

`StatsBattleAggregateApplier` 에 `private fun rankBattleKey(battle: Battle): String` 을 두고 `toStatsRankBattle` 의 `battleKey` 에 쓴다. 한 호출 안의 중복 제거(`distinctBy`)와 기존 키 조회는 이미 엔티티의 키를 쓰므로 그대로 둔다. KDoc 에 "전적의 키(`Battle.battleKey`)는 바꾸지 않는다, 그 키는 전적 저장의 새 전투 판별에도 쓰인다"를 적는다. `BattleKeyEmbedded` 의 KDoc 에서 순위형 줄을 "시작일 앞은 수집자 팀의 태그, 이후는 모든 팀의 태그"로 고친다.

- [ ] **Step 6: 테스트가 통과하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-enum:test :core:core-worker:test`
Expected: PASS

- [ ] **Step 7: 형식을 맞추고 커밋한다**

```bash
./gradlew :core:core-enum:ktlintFormat :core:core-worker:ktlintFormat :infrastructure:db-core:ktlintFormat
./gradlew :core:core-enum:ktlintCheck :core:core-worker:ktlintCheck :infrastructure:db-core:ktlintCheck
git add -A core/core-enum core/core-worker infrastructure/db-core
git commit -m "feat(core-worker): 시작일부터 쇼다운 통계 전투를 로비 단위로 저장한다"
```

---

### Task 2: 기본 이름 판정과 순위 확인 (core-batch)

**Files:**
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/StatsBotBattlePolicy.kt`
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/StatsBattle.kt`
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/StatsBotBattleMonitor.kt`
- Modify: `core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/statistics/StatsBattleFixtures.kt`
- Test: `core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/statistics/StatsBotBattlePolicyTest.kt`
- Create: `core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/statistics/StatsRankBattleTest.kt`
- Modify: `../docs/superglossary/glossary.md`

**Interfaces:**
- Produces: `StatsBotBattlePolicy.DEFAULT_PLAYER_NAME: String = "Brawler"` (`const val`, public). `StatsBotBattleMonitor` 의 private 상수를 지우고 이것을 쓴다.
- Produces: `StatsBotBattlePolicy.hasDefaultNamePlayer(battle: StatsRankBattle): Boolean`
- Produces: `StatsRankBattle.rankMatchesTeamIndex(): Boolean`
- Produces (테스트 픽스처): `showdown(…, playerNames: Map<Int, String> = emptyMap())`. 키는 슬롯 인덱스(1 부터, `statsPlayer` 의 index 와 같다)이고, 없는 인덱스는 지금처럼 `"Player$index"` 다.

- [ ] **Step 1: 픽스처에 이름 인자를 더하고 실패하는 테스트를 쓴다**

`StatsBotBattlePolicyTest` 에 `@Nested inner class DefaultName` 을 더한다. 솔로의 나머지 아홉은 트로피를 100 씩 벌려 몰림 규칙에 걸리지 않게 한다.

```kotlin
private fun solo(names: Map<Int, String>, type: String = BattleType.RANKED.code) =
    showdown(StatsEventModeType.SOLO_SHOWDOWN, listOf(listOf(1500)) + (0 until 9).map { listOf(1500 + it * 100) }, type = type, playerNames = names)

@Test fun `수집자 본인의 이름만 Brawler 면 false 다`() { assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(solo(mapOf(1 to "Brawler")))).isFalse() }
@Test fun `다른 팀의 2000 미만 슬롯이 Brawler 면 true 다`() { assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(solo(mapOf(2 to "Brawler")))).isTrue() }
@Test fun `2000 이상 슬롯이 Brawler 여도 true 다`() { assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(solo(mapOf(7 to "Brawler")))).isTrue() } // 슬롯 7 은 2000
@Test fun `수집자의 팀원이 Brawler 면 true 다`() {
    val duo = showdown(StatsEventModeType.DUO_SHOWDOWN, listOf(listOf(1500, 1500)) + (0 until 4).map { listOf(1600 + it * 100, 1610 + it * 100) }, playerNames = mapOf(2 to "Brawler"))
    assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(duo)).isTrue()
}
@Test fun `대소문자나 공백이 다르면 false 다`() {
    assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(solo(mapOf(2 to "brawler")))).isFalse()
    assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(solo(mapOf(2 to "Brawler ")))).isFalse()
}
@Test fun `적용 범위 밖이면 false 다`() {
    assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(solo(mapOf(2 to "Brawler"), type = BattleType.SOLO_RANKED.code))).isFalse()
    val nineSolo = solo(mapOf(2 to "Brawler")).let { statsRankBattle(teams = it.teams.dropLast(1)) }
    assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(nineSolo)).isFalse()
    val noCollector = solo(mapOf(2 to "Brawler")).let { statsRankBattle(teams = it.teams, playerBrawlStarsTag = "#NONE") }
    assertThat(StatsBotBattlePolicy.hasDefaultNamePlayer(noCollector)).isFalse()
}
```

`StatsRankBattleTest` 를 만든다.

```kotlin
private val teams = showdown(StatsEventModeType.SOLO_SHOWDOWN, List(10) { listOf(2100) }).teams

@Test fun `수집자 팀의 순번 + 1 이 순위와 같으면 true 다`() {
    assertThat(statsRankBattle(teams = teams, battleRank = 1).rankMatchesTeamIndex()).isTrue()
    assertThat(statsRankBattle(teams = teams, battleRank = 3, playerBrawlStarsTag = "#TAG3").rankMatchesTeamIndex()).isTrue()
}
@Test fun `순위가 다르면 false 다`() { assertThat(statsRankBattle(teams = teams, battleRank = 2).rankMatchesTeamIndex()).isFalse() }
@Test fun `수집자가 없거나 두 팀에 있으면 false 다`() {
    assertThat(statsRankBattle(teams = teams, playerBrawlStarsTag = "#NONE").rankMatchesTeamIndex()).isFalse()
    val twice = teams.toMutableList().also { it[1] = listOf(statsPlayer(1, 2100)) }
    assertThat(statsRankBattle(teams = twice, battleRank = 1).rankMatchesTeamIndex()).isFalse()
}
```

- [ ] **Step 2: 테스트가 실패하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-batch:test --tests "com.imstargg.core.batch.domain.statistics.StatsBotBattlePolicyTest" --tests "com.imstargg.core.batch.domain.statistics.StatsRankBattleTest"`
Expected: `hasDefaultNamePlayer`·`rankMatchesTeamIndex` 가 없어 컴파일이 실패한다.

- [ ] **Step 3: 판정을 더한다**

- `hasDefaultNamePlayer`: `appliesTo(battle)` 가 참이고, 수집자 태그가 아닌 슬롯 가운데 `name == DEFAULT_PLAYER_NAME` 인 것이 하나 이상이면 참이다. 트로피를 보지 않는다. 예외를 던지지 않는다.
- `rankMatchesTeamIndex`: 수집자 태그가 든 팀이 정확히 하나이고 그 순번 + 1 이 `battleRank` 와 같으면 참이다.
- `StatsBotBattlePolicy` 의 KDoc 에 기본 이름 판정과 "봇 전투 제외 설계 결정 6 을 시작일 이후의 쇼다운 순위 집계에 한해 바꾼다"를 적는다.

- [ ] **Step 4: 용어 사전에 단어를 등록한다**

`docs/superglossary/glossary.md` 의 한글 열 코드포인트 순서 자리에 한 줄을 더한다: `| 기본 이름 | default name |  |  | 봇 판정에 쓰는 플레이어 이름 Brawler(DEFAULT_PLAYER_NAME). 아이템의 기본(base)과 다르다 |`

- [ ] **Step 5: 테스트가 통과하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-batch:test --tests "com.imstargg.core.batch.domain.statistics.*"`
Expected: PASS (3대3 감시 테스트도 그대로 통과한다)

- [ ] **Step 6: 형식을 맞추고 커밋한다**

```bash
./gradlew :core:core-batch:ktlintFormat
./gradlew :core:core-batch:ktlintCheck
git add -A core/core-batch ../docs/superglossary/glossary.md
git commit -m "feat(core-batch): 쇼다운 로비의 기본 이름 판정과 순위 확인을 더한다"
```

---

### Task 3: 시작일 이후의 전 슬롯 순위 집계 (core-batch)

**Files:**
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/patch/BrawlerBattleRankPatchStatsAggregator.kt`
- Test: `core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/statistics/patch/BrawlerBattleRankPatchStatsAggregatorTest.kt`
- Create: `core/core-batch/src/test/kotlin/com/imstargg/core/batch/job/statistics/patch/PatchStatsRankLobbyStartTest.kt`

**Interfaces:**
- Consumes: `StatsEventModeType.RANK_LOBBY_START_DATE` (Task 1), `StatsBotBattlePolicy.appliesTo(StatsRankBattle)`·`isBotLobby`·`hasDefaultNamePlayer`, `StatsRankBattle.rankMatchesTeamIndex()`, 픽스처 `showdown(…, playerNames)` (Task 2)
- Produces: 집계 결과의 모양(키·값)은 그대로다.

- [ ] **Step 1: 실패하는 집계기 테스트를 쓴다**

```kotlin
private val startAt = StatsEventModeType.RANK_LOBBY_START_DATE.atStartOfDay(KOREA_ZONE).toInstant()
private fun soloAt(at: Instant, trophies: List<Int> = List(10) { 2100 }, battleRank: Int = 1, names: Map<Int, String> = emptyMap(), type: String = BattleType.RANKED.code) =
    showdown(StatsEventModeType.SOLO_SHOWDOWN, trophies.map { listOf(it) }, battleRank = battleRank, battleAt = at, playerNames = names, type = type)
private fun ranksOf(counts: List<PatchStatsCount>, tier: String) = counts.filter { it.keys[0] == tier }.associate { it.keys[2] to it.counts }
private fun rankCounts(rank: Int) = List(10) { if (it == rank - 1) 1L else 0L } + 1L

@Test fun `시작일 이후 봇이 없는 솔로 로비는 열 슬롯을 나열 순서대로 1위부터 10위에 한 번씩 센다`() {
    assertThat(ranksOf(aggregate(soloAt(startAt)), "TROPHY_2000_PLUS")).isEqualTo((1..10).associate { it.toLong() to rankCounts(it) })
}
@Test fun `시작일 이후 듀오 로비는 같은 팀의 두 슬롯을 같은 순위로 센다`() {
    val battle = showdown(StatsEventModeType.DUO_SHOWDOWN, List(5) { listOf(2100, 2100) }, battleAt = startAt)
    assertThat(ranksOf(aggregate(battle), "TROPHY_2000_PLUS")).isEqualTo((1..10).associate { it.toLong() to rankCounts((it + 1) / 2) })
}
@Test fun `시작일 이후 한 로비의 슬롯은 각자의 트로피 구간에만 든다`() {
    val counts = aggregate(soloAt(startAt, trophies = listOf(1999, 2000, 3000) + List(7) { 2100 }))
    val tiersOf = { id: Long -> counts.filter { it.keys[2] == id }.map { it.keys[0] } }
    assertThat(tiersOf(1L)).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS")
    assertThat(tiersOf(2L)).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS")
    assertThat(tiersOf(3L)).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS", "TROPHY_2500_PLUS", "TROPHY_3000_PLUS")
}
@Test fun `시작일 이후 봇이 있거나 순위가 어긋나거나 범위 밖인 로비는 세지 않는다`() {
    val botDuo = showdown(StatsEventModeType.DUO_SHOWDOWN, listOf(listOf(1500, 2100), listOf(1000, 1010), listOf(1020, 1030), listOf(1400, 1410), listOf(1600, 1610)), battleAt = startAt)
    assertThat(aggregate(botDuo)).isEmpty()
    assertThat(aggregate(soloAt(startAt, names = mapOf(5 to "Brawler")))).isEmpty()
    assertThat(aggregate(soloAt(startAt, battleRank = 2))).isEmpty()
    assertThat(aggregate(soloAt(startAt, type = BattleType.SOLO_RANKED.code))).isEmpty()
}
@Test fun `시작일 0시 1초 전의 전투는 지금처럼 수집자 팀만 센다`() {
    assertThat(aggregate(soloAt(startAt.minusSeconds(1), names = mapOf(5 to "Brawler"))).map { it.keys[2] }).containsOnly(1L)
}
```

- [ ] **Step 2: 실패하는 잡 테스트를 쓴다**

`PatchStatsRankLobbyStartTest`(`CoreBatchContextTest`)를 만든다. 생성자 주입과 `PatchStatsTask`·`PatchStatsRebuildTask` 를 만드는 모양은 `PatchStatsRangeAlignTest`·`PatchStatsRebuildTaskTest` 를 따른다(`checkpointBattleCount = 4`, 읽기 `pageSize = 2`, 알림은 `mockk(relaxUnitFun = true)`, 재집계의 `swapAttemptInterval = Duration.ZERO`). 시계는 `now = startAt + 3일 10시간` 으로 고정한다.

- 원본: 시작일 −2일부터 +3일까지 날마다 09:00(KST, 마지막 날도 `now` 보다 앞이다)에 솔로 쇼다운 두 판을 `support.saveRankBattle(battle, createdAt = now - 1시간)` 으로 넣는다. 한 판은 열 명 모두 2100 이고 이름이 기본값이 아니다. 다른 판은 같은 트로피에 슬롯 5 의 이름이 `"Brawler"` 다. 전투 키는 판마다 다르게 한다. 저장해 돌려받은 전투를 목록에 모은다.
- `assertInvariant(patchId)`: 체크포인트의 적용한 범위 안이고 id 가 체크포인트 이하인 전투로 `support.expectedOf(aggregations.brawlerBattleRank.createAggregator(), battles)` 를 내어 `support.statsOf(…)` 와 같은지 본다(`PatchStatsRangeAlignTest.assertInvariant` 의 순위형판).

```kotlin
@Test
fun `시작일 앞뒤가 섞인 날을 범위 맞추기로 빼도 통계가 처음부터 집계한 값과 같다`() {
    val patchA = savePatch(start.minusDays(3))
    task().execute(rank)
    assertInvariant(patchA)

    val patchB = savePatch(start)
    task().execute(rank)

    assertInvariant(patchA) // 범위 [시작일 −2, 시작일 −1]
    assertInvariant(patchB) // 범위 [시작일 +1, 끝 없음]
    assertThat(statsOf(patchA).keys.map { it[2] }.toSet()).containsOnly("1")
    assertThat(statsOf(patchB).keys.map { it[2] }.toSet()).isEqualTo((1..10).map { it.toString() }.toSet())
}

@Test
fun `시작일 앞뒤가 섞인 패치를 재집계해도 평소 잡의 값과 같다`() {
    val patchA = savePatch(start.minusDays(3))
    task().execute(rank)
    val before = statsOf(patchA)

    rebuildTask().execute(rank, start.minusDays(3))

    assertThat(statsOf(patchA)).isEqualTo(before)
    assertInvariant(patchA)
}
```

- [ ] **Step 3: 테스트가 실패하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-batch:test --tests "com.imstargg.core.batch.domain.statistics.patch.BrawlerBattleRankPatchStatsAggregatorTest" --tests "com.imstargg.core.batch.job.statistics.patch.PatchStatsRankLobbyStartTest"`
Expected: 시작일 이후 테스트가 수집자 팀만 세져 FAIL. 잡 테스트의 `patchB` 슬롯 단언이 FAIL.

- [ ] **Step 4: 집계기를 전투 날짜로 가른다**

`aggregate` 를 `battle.battleDate < StatsEventModeType.RANK_LOBBY_START_DATE` 로 가른다.

- 앞: 지금 코드 그대로(수집자 팀, `battle.battleRank`, `isBotLobby` 만).
- 이후: 설계 3.4 의 순서로 `appliesTo` 가 거짓이거나, `isBotLobby` 또는 `hasDefaultNamePlayer` 가 참이거나, `rankMatchesTeamIndex()` 가 거짓이면 아무것도 세지 않는다. 통과하면 `battle.teams` 의 순번 `teamIdx` 마다 그 팀의 모든 슬롯을 순위 `teamIdx + 1` 로 센다. 구간은 슬롯마다 `StatsTierRange.resolveAll(BattleType.RANKED, player.brawler.trophies)` 다.
- 순위를 키에 더하는 부분은 두 갈래가 함께 쓰는 private 함수 하나로 둔다. 순위 10 초과는 지금처럼 실패, 1 미만은 세지 않는다.
- 클래스 KDoc 의 "아군 팀(playerTeam)만 집계" 를 두 갈래로 고치고 설계 문서 경로를 적는다.

- [ ] **Step 5: 테스트가 통과하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-batch:test`
Expected: PASS (기존 순위 집계·잡 테스트는 전투 날짜가 2026-11 이라 지금 규칙을 탄다)

- [ ] **Step 6: 형식을 맞추고 커밋한다**

```bash
./gradlew :core:core-batch:ktlintFormat
./gradlew :core:core-batch:ktlintCheck
git add -A core/core-batch
git commit -m "feat(core-batch): 시작일 이후 봇이 없는 쇼다운 로비의 전 슬롯을 순위 통계에 센다"
```

---

### Task 4: 쇼다운 감시 지표 (core-batch)

**Files:**
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/StatsBotLobbyMonitor.kt`
- Test: `core/core-batch/src/test/kotlin/com/imstargg/core/batch/domain/statistics/StatsBotLobbyMonitorTest.kt`

**Interfaces:**
- Consumes: `StatsBotBattlePolicy.appliesTo`·`isBotLobby`·`hasDefaultNamePlayer`·`DEFAULT_PLAYER_NAME`·`BOT_TROPHY_LIMIT`, `StatsRankBattle.rankMatchesTeamIndex()` (Task 2)
- Produces: 모드마다 지표 여섯 개. 이름은 `"$label 걸린 전투 1위 비율"`, `"$label 남은 전투 1위 비율"`, `"$label 걸리는 비중"`, `"$label 기본 이름 비율"`, `"$label 기본 이름으로만 걸린 비중"`, `"$label 순위 불일치 비율"` 순이다(`label` 은 솔로·듀오·트리오).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

기존 테스트 `지표는 솔로 듀오 트리오 순으로 모드마다 세 개이고 문턱은 스펙 값이다` 를 여섯 개로 고친다. 이름 목록은 위 순서의 18개다. 문턱 단언을 바꾸고 더한다.

```kotlin
assertThat(metric("솔로 남은 전투 1위 비율")).extracting("warnAbove", "minSample").containsExactly(0.125, 2000L)
assertThat(metric("듀오 남은 전투 1위 비율")).extracting("warnAbove", "minSample").containsExactly(0.24, 700L)
assertThat(metric("트리오 남은 전투 1위 비율")).extracting("warnAbove", "minSample").containsExactly(0.31, 1000L)
listOf("솔로", "듀오", "트리오").forEach { label ->
    assertThat(metric("$label 기본 이름 비율")).extracting("warnBelow", "minSample").containsExactly(0.50, 1000L)
    assertThat(metric("$label 기본 이름으로만 걸린 비중")).extracting("warnBelow", "warnAbove").containsExactly(null, null)
    assertThat(metric("$label 순위 불일치 비율")).extracting("warnAbove", "minSample").containsExactly(0.01, 300L)
}
```

걸린 전투 쪽 최소 표본(1000 / 500 / 300)과 다른 문턱의 기존 단언은 그대로 둔다. 세는 테스트를 더한다.

```kotlin
@Test fun `기본 이름 비율은 몰림 규칙에 걸린 로비의 수집자 팀 밖 2000 미만 슬롯에서 센다`() {
    // 슬롯 1·2 는 수집자 팀, 9·10 은 2000 이상이라 분모는 슬롯 3 ~ 8 이다
    monitor.record(showdown(StatsEventModeType.DUO_SHOWDOWN,
        listOf(listOf(1500, 1500), listOf(1000, 1010), listOf(1020, 1030), listOf(1400, 1410), listOf(2100, 2110)),
        playerNames = mapOf(2 to "Brawler", 3 to "Brawler", 9 to "Brawler")))
    assertThat(metric("듀오 기본 이름 비율")).extracting("count", "total").containsExactly(1L, 6L)
}
@Test fun `기본 이름으로만 걸린 비중은 몰림 규칙에 걸리지 않은 로비에서 센다`() {
    listOf(realDuo(1, mapOf(3 to "Brawler")), realDuo(1), botDuo(1, mapOf(3 to "Brawler"))).forEach { monitor.record(it) }
    assertThat(metric("듀오 기본 이름으로만 걸린 비중")).extracting("count", "total").containsExactly(1L, 2L)
}
@Test fun `순위 불일치 비율은 적용 범위 안의 로비에서 센다`() {
    listOf(realDuo(1), realDuo(3), botDuo(2)).forEach { monitor.record(it) }
    assertThat(metric("듀오 순위 불일치 비율")).extracting("count", "total").containsExactly(2L, 3L)
}
```

`botDuo`·`realDuo` 도우미에 `names: Map<Int, String> = emptyMap()` 인자를 더해 `playerNames` 로 넘긴다. 기존 테스트 `적용 범위 밖 전투는 세지 않는다`(모든 지표의 분모 0)는 그대로 통과해야 한다.

- [ ] **Step 2: 테스트가 실패하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-batch:test --tests "com.imstargg.core.batch.domain.statistics.StatsBotLobbyMonitorTest"`
Expected: FAIL (지표가 아홉 개이고 새 이름이 없다)

- [ ] **Step 3: 감시 누적기를 고친다**

- `ModeSpec` 의 `remainingMinSample` 을 솔로 2000, 듀오 700 으로 바꾼다(트리오 1000 그대로). 주석의 기준선 옆에 "로비 키가 되면 실행당 표본이 약 30% 준다(2026-11-29 설계 3.5)"를 적는다.
- `Tally` 에 셋을 센다. 대상은 지금처럼 `appliesTo` 를 만족하는 전투다. 전투 날짜로 가르지 않는다.
  - 기본 이름 비율: `isBotLobby` 인 로비에서 수집자 팀 밖이고 트로피 `< BOT_TROPHY_LIMIT` 인 슬롯이 분모, 그중 `name == DEFAULT_PLAYER_NAME` 이 분자. 문턱 `warnBelow = 0.50`, `minSample = 1000`.
  - 기본 이름으로만 걸린 비중: `isBotLobby` 가 아닌 로비가 분모, 그중 `hasDefaultNamePlayer` 가 참인 로비가 분자. 문턱 없음.
  - 순위 불일치 비율: 대상 로비 전부가 분모, `rankMatchesTeamIndex()` 가 거짓인 로비가 분자. 문턱 `warnAbove = 0.01`, `minSample = 300`.
- 클래스 KDoc 의 지표 설명에 셋을 더한다.

- [ ] **Step 4: 테스트가 통과하는지 본다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew :core:core-batch:test`
Expected: PASS

- [ ] **Step 5: 형식을 맞추고 커밋한다**

```bash
./gradlew :core:core-batch:ktlintFormat
./gradlew :core:core-batch:ktlintCheck
git add -A core/core-batch
git commit -m "feat(core-batch): 쇼다운 감시에 기본 이름·순위 불일치 지표를 더한다"
```

---

### Task 5: 문서

**Files:** (경로는 `imstargg-backend` 기준)
- Modify: `docs/stats-battle-data-strategy.md`
- Modify: `core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/statistics/patch/PatchStatsRebuildJobConfig.kt` (KDoc 만)
- Modify: `../docs/superdomain/DOMAIN.md`
- Modify: `../docs/superpowers/specs/2026-11-06-stats-bot-battle-exclusion-design.md`

- [ ] **Step 1: 전략 문서를 고친다**

설계 문서 3.6 의 목록대로 고친다. 클래스 이름은 이 문서의 기존 서술 수준을 따른다.

- 2.2: 순위형 줄은 시작일 앞이 같은 팀 관측끼리, 이후가 같은 로비끼리 한 줄이다.
- 5.5: 쇼다운 판정에 기본 이름 판정과 순위 확인을 더하고, 적용 지점 표의 순위형 행에 시작일 앞뒤를 적는다. 감시 표에 새 지표 셋과 바뀐 최소 표본(솔로 2,000, 듀오 700)을 적는다.
- 5.6 과 `PatchStatsRebuildJobConfig` 의 KDoc: "집계 규칙을 바꾸는 배포는 다시 채우기와 함께 한다"에 예외 한 줄을 더한다. 전투 날짜로 갈라 이미 쌓인 전투의 규칙을 바꾸지 않는 변경은 다시 채우지 않는다(쇼다운 전 슬롯 집계가 그 경우다).
- 9장: 생성 규칙, 순위형 줄 정책(`playerBrawlStarsTag` 는 시작일 이후 먼저 저장된 수집자), 집계 시 함의를 시작일 앞뒤로 고친다. 전적의 키는 그대로라는 것을 적는다.
- 10장: 기본 이름 비율 경고와 순위 불일치 경고를 받았을 때의 절차(설계 문서 4장)와, 시작일을 옮기거나 되돌릴 때 겹치는 날짜의 줄을 지우고 순위 유형을 재집계하는 절차를 적는다.

- [ ] **Step 2: 도메인 문서와 앞선 설계에 한 줄씩 더한다**

- `DOMAIN.md` 통계 규칙의 "순위형은 같은 팀의 관측끼리 모은다"를 "순위형은 같은 로비의 관측끼리 모은다(시작일 앞의 원본은 같은 팀끼리)"로 고친다. 구현 세부는 적지 않는다.
- 봇 전투 제외 설계의 결정 6 행 근거 칸 끝에 "시작일 이후의 쇼다운 순위 집계에서는 이름을 쓴다([쇼다운 전 슬롯 집계](2026-11-29-showdown-all-slot-stats-design.md) 결정 5)"를 더한다.

- [ ] **Step 3: 전체 검사를 돌린다**

Run: `env -u SPRING_PROFILES_ACTIVE -u BRAWLSTARS_API_KEYS ./gradlew test ktlintCheck --continue`
Expected: BUILD SUCCESSFUL

- [ ] **Step 4: 커밋한다**

```bash
git add -A docs core/core-batch ../docs/superdomain/DOMAIN.md ../docs/superpowers/specs/2026-11-06-stats-bot-battle-exclusion-design.md
git commit -m "docs: 쇼다운 전 슬롯 집계를 전략 문서와 도메인 문서에 적는다"
```

## 마무리 (계획 밖, 사람이 정한다)

- 버전은 PR 을 만들 때 release 스킬(bump)이 정한다. 바뀌는 앱은 core-worker 와 core-batch 다.
- PR 전에 커밋 시각이 평일 09 ~ 18시(KST)에 걸렸으면 옮긴다.
- 릴리즈 준비 때 `RANK_LOBBY_START_DATE` 가 운영 반영 예정일의 이틀 뒤 이후인지 확인하고, 시작일 0시 전에 두 앱이 새 이미지인지 확인한다(설계 문서 4장).
