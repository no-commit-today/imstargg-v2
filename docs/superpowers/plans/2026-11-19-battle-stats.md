# 전투 stats·밴된 브롤러 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 공식 API 의 전투 팀원 값(`stats`, `bannedBrawler`)과 통계 원본에 없던 전투 값을 저장하고, 통계 원본의 팀원을 JSON 문서에서 팀원 테이블로 옮긴다.

**Architecture:** 응답 DTO → worker 도메인 → 전적(`battle_team_player` 의 새 컬럼)과 통계 원본(헤더 + 팀원 테이블)으로 값이 흐른다. 통계 원본의 새 행은 헤더의 `teams` 를 `NULL` 로 쓰고 팀원 행을 JDBC 묶음 insert 로 넣는다. 배치는 헤더를 지금 쿼리로 읽고, `teams` 가 `NULL` 인 헤더의 팀원 행을 쪽마다 한 번 읽어 읽기 모델로 조립한다. 집계기·봇 판정·봇 감시는 엔티티 대신 읽기 모델을 받는다.

**Tech Stack:** Kotlin, Spring Boot 4, Hibernate 7(JPA), Querydsl, JdbcTemplate, PostgreSQL 18(운영), H2(테스트), JUnit 5, AssertJ.

**Spec:** [docs/superpowers/specs/2026-11-19-battle-stats-design.md](../specs/2026-11-19-battle-stats-design.md). 5장(저장 모양)의 컬럼 이름·타입·기본값을 그대로 쓴다.

## Global Constraints

- **기본값 (스펙 2.1-1):** 값이 없으면 숫자 0, 문자열 `''` 다. 새 컬럼은 모두 `not null` 에 기본값이 있다. nullable 컬럼이나 표시 컬럼을 새로 만들지 않는다. 전환용인 헤더의 `teams` 만 예외다.
- **받은 그대로 (스펙 5.1):** 값을 바꾸지 않는다. 문자열 `null` 만 `''` 로 바꾼다. 모르는 모드 수치 유형도 그대로 저장한다.
- **엔티티 생성자의 새 인자는 DB 기본값과 같은 기본값을 가진다 (스펙 2.2-j).** 응답 DTO 의 새 필드는 모두 빠져도 된다 (스펙 2.2-i).
- **테이블을 건드리는 순서 (스펙 2.2-l):** 순위 헤더 → 순위 팀원 → 결과 헤더 → 결과 팀원. worker 의 조회와 쓰기, 파티션 함수 둘이 모두 이 순서다.
- **팀원 행은 `EntityManager` 에 넘기지 않는다 (스펙 2.2-k).** `JdbcTemplate` 으로 읽고 쓴다. 팀원 엔티티는 테스트 스키마 생성과 `CleanUp` 을 위해서만 둔다.
- **기존 테스트의 기대값을 바꾸지 않는다.** 타입이 바뀌어 고치는 것은 된다. 집계 결과가 달라지면 구현이 틀린 것이다.
- **새 테스트 픽스처에 실제 플레이어의 태그와 이름을 넣지 않는다.** `#AAA1`, `alpha1` 처럼 지어낸 값을 쓴다.
- **이름:** `docs/superglossary/glossary.md` 의 표준 영문을 쓴다(전투 수치 stats, 모드 수치 mode stat, 밴 ban, 처치 kill, 사망 death, 회복 healing, 대미지 damage, 소요 시간 duration, 변동 change, 순번 idx, 행 row, 조립 assemble).
- **마이그레이션:** `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/` 의 `V261119e`, `V261119f`. 여러 번 실행해도 같아야 한다. `schema.sql` 과 `partition-manage.sql` 도 최종 모양으로 고친다.
- **백엔드 검사:** `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다. CI 에는 Redis 가 없고 테스트 DB 는 H2 다.
- **로컬 PostgreSQL:** 컨테이너 `ranked-naming-pg`(`docker exec -i ranked-naming-pg psql -U postgres`). 확인용 DB 는 `battle_stats_check` 를 새로 만들어 쓴다. `bench` DB 는 건드리지 않는다.
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 빈 줄을 두고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 붙인다. 커밋 시각은 손대지 않는다. push 와 PR 은 하지 않는다. 서브에이전트를 띄우지 않는다.

## Review Focus

1. `stats`·`modeStat`·`bannedBrawler` 가 빠진 응답(쇼다운, 녹아웃, 밴 없는 경쟁전)으로 플레이어 갱신이 성공하고 기본값이 저장돼야 한다. → Task 1, Task 2
2. `teams` 가 `NULL` 인데 팀원 행이 없는 전투는 읽다가 실패해야 한다. 0건으로 조용히 넘어가면 안 된다. → Task 5
3. 문서 행과 팀원 행이 섞인 쪽에서, 같은 전투는 어느 모양이든 같은 읽기 모델이 되고 입력 순서가 지켜져야 한다. → Task 5, Task 8
4. 통계 원본 쓰기가 중간에 실패하면 먼저 넣은 헤더와 팀원 행이 함께 사라져야 한다. → Task 7
5. 마이그레이션을 두 번 실행해도 오류가 없고, 적용 뒤에도 옛 모양의 insert(문서 있음, 새 컬럼 없음)가 돼야 한다. → Task 2, Task 3

## 파일 구성

아래 경로는 `imstargg-backend/` 기준이다.

| 모듈 | 새 파일 | 고치는 파일 |
|---|---|---|
| `client/brawlstars-client` | `response/BattleResultPlayerStatsResponse.kt`, `BattleResultPlayerModeStatResponse.kt`, `BattleResultBannedBrawlerResponse.kt`, 테스트 리소스 `brawlstars/battlelog-team-player-stats.json` | `response/BattleResultPlayerResponse.kt`, `BrawlStarsClientTest.kt` |
| `core/core-worker` | — | `domain/Battle.kt`, `domain/BattleBuilder.kt`, `application/player/PlayerUpdater.kt`, `application/stats/StatsBattleAggregateApplier.kt`, 해당 테스트 |
| `infrastructure/db-core` | `brawlstars/battle/BattleTeamPlayerEntityStats.kt`, `BattleTeamPlayerEntityBannedBrawler.kt`, `statistics/battle/StatsResultBattleTeamPlayerEntity.kt`, `StatsRankBattleTeamPlayerEntity.kt`, `StatsBattleTeamPlayerRow.kt`, `StatsBattleTeamPlayerTable.kt`, `statistics/battle/repository/StatsBattleTeamPlayerJdbcRepository.kt`, `V261119e__add_battle_team_player_stats.sql`, `V261119f__add_stats_battle_team_player.sql` | `BattleTeamPlayerEntity.kt`, `BaseStatsBattleEntity.kt`, `StatsResultBattleEntity.kt`, `StatsRankBattleEntity.kt`, `schema.sql`, `partition-manage.sql` |
| `core/core-batch` | `domain/statistics/StatsBattle.kt`(읽기 모델), `job/statistics/StatsBattleAssembler.kt` | 집계기 다섯, `StatsBotBattlePolicy.kt`, `StatsBotBattleMonitor.kt`, `StatsBotLobbyMonitor.kt`, `job/statistics/patch/` 의 리더 둘과 `StatsBattleReader.kt`·`PatchStatsAggregation(s).kt`·`PatchStatsTask.kt`·`PatchStatsRangeAligner.kt`·`PatchStatsJobConfig.kt`, `job/statistics/playersync/` 의 둘, 테스트와 픽스처 |

---

### Task 1: 응답 DTO 와 worker 도메인이 팀원의 stats·밴된 브롤러를 가진다

**Files:**
- Create: `client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/BattleResultPlayerStatsResponse.kt`, `BattleResultPlayerModeStatResponse.kt`, `BattleResultBannedBrawlerResponse.kt`
- Create: `client/brawlstars-client/src/test/resources/brawlstars/battlelog-team-player-stats.json`
- Modify: `.../response/BattleResultPlayerResponse.kt`, `client/brawlstars-client/src/test/kotlin/com/imstargg/client/brawlstars/BrawlStarsClientTest.kt`
- Modify: `core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/Battle.kt`, `BattleBuilder.kt`
- Test: `core/core-worker/src/test/kotlin/com/imstargg/core/worker/domain/BattleBuilderTest.kt`

**Interfaces:**
- Produces (DTO):
  - `BattleResultPlayerResponse` 에 `val stats: BattleResultPlayerStatsResponse? = null`, `val bannedBrawler: BattleResultBannedBrawlerResponse? = null`
  - `data class BattleResultPlayerStatsResponse(val kills: Int = 0, val deaths: Int = 0, val damageDealt: Int = 0, val healing: Int = 0, val damageTaken: Int = 0, val modeStat: BattleResultPlayerModeStatResponse? = null)`
  - `data class BattleResultPlayerModeStatResponse(val type: String? = null, val value: Int = 0)`
  - `data class BattleResultBannedBrawlerResponse(val id: Long = 0, val name: String? = null)`
- Produces (worker 도메인, `Battle.kt`):
  - `BattleTeamPlayer` 에 `val stats: BattleTeamPlayerStats = BattleTeamPlayerStats()`, `val bannedBrawler: BattleTeamPlayerBannedBrawler = BattleTeamPlayerBannedBrawler()`
  - `class BattleTeamPlayerStats(val kills: Int = 0, val deaths: Int = 0, val damageDealt: Int = 0, val healing: Int = 0, val damageTaken: Int = 0, val modeStatType: String = "", val modeStatValue: Int = 0)`
  - `class BattleTeamPlayerBannedBrawler(val brawlStarsId: Long = 0, val name: String = "")`

- [ ] **Step 1: 픽스처와 클라이언트 테스트를 쓴다 (실패하는 테스트)**

`battlelog-team-player-stats.json` 은 기존 `battlelog.json` 의 모양을 따르고 전투 셋을 담는다. 태그와 이름은 지어낸 값이다.

| 전투 | 모양 | 단언에 쓰는 팀원 |
|---|---|---|
| 0 | `soloRanked` 브롤볼, `teams` 2×3, 모든 팀원에 `stats`(+`modeStat`)와 `bannedBrawler` | `teams[0][0]`: `stats` = kills 3, deaths 2, damageDealt 25438, healing 1200, damageTaken 18021, `modeStat` = `goals`/1. `bannedBrawler` = 16000022/`TICK` |
| 1 | `ranked` 녹아웃, `teams` 2×3, `modeStat` 과 `bannedBrawler` 없음 | `teams[0][0]`: kills 1, `modeStat` 없음. `teams[1][0]`: `"stats": {}` |
| 2 | `ranked` 솔로 쇼다운, `players` 둘, `stats` 없음 | `players[0]` |

`BrawlStarsClientTest` 에 테스트 넷을 더한다.
- `전투 팀원의 stats 와 밴된 브롤러를 읽는다`: 전투 0 의 `teams[0][0].stats` 가 `BattleResultPlayerStatsResponse(3, 2, 25438, 1200, 18021, BattleResultPlayerModeStatResponse("goals", 1))` 이고 `bannedBrawler` 가 `BattleResultBannedBrawlerResponse(16000022, "TICK")` 다.
- `modeStat 이 없는 stats 를 읽는다`: 전투 1 의 `teams[0][0].stats!!.modeStat` 이 `null`, `kills` 가 1 이다.
- `값이 빠진 stats 는 0 으로 읽는다`: 전투 1 의 `teams[1][0].stats` 가 `BattleResultPlayerStatsResponse()` 다.
- `stats 와 밴된 브롤러가 없는 팀원을 읽는다`: 전투 2 의 `players[0].stats` 와 `bannedBrawler` 가 `null` 이다.

- [ ] **Step 2: `BattleBuilderTest` 에 테스트를 더한다 (실패하는 테스트)**

- `팀원의 stats 와 밴된 브롤러를 그대로 옮긴다`: 위 전투 0 의 값으로 만든 응답 → `stats.kills == 3`, `deaths == 2`, `damageDealt == 25438`, `healing == 1200`, `damageTaken == 18021`, `modeStatType == "goals"`, `modeStatValue == 1`, `bannedBrawler.brawlStarsId == 16000022L`, `bannedBrawler.name == "TICK"`.
- `stats 와 밴된 브롤러가 없으면 기본값이다`: 다섯 값 0, `modeStatType == ""`, `modeStatValue == 0`, 밴 `0L`·`""`.
- `modeStat 이 없으면 유형은 빈 문자열이고 값은 0 이다`.
- `밴된 브롤러의 이름과 모드 수치의 유형이 null 이면 빈 문자열이다`.
- `브롤러를 여러 개 낸 플레이어는 모든 슬롯에 같은 stats 와 밴된 브롤러를 가진다`: `brawlers` 가 셋이고 `stats.kills` 가 2 인 플레이어 → 펼친 팀원 셋 모두 `stats.kills == 2` (스펙 2.2-h).

- [ ] **Step 3: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :client:brawlstars-client:test :core:core-worker:test --tests '*BrawlStarsClientTest*' --tests '*BattleBuilderTest*'`
Expected: 컴파일 실패(새 타입 없음)

- [ ] **Step 4: DTO 와 도메인을 고친다**

`BattleBuilder.buildTeams` 가 `player.stats`·`player.bannedBrawler` 를 도메인으로 옮긴다. 한 플레이어의 `brawlers` 를 펼칠 때는 슬롯마다 같은 값을 넣는다.

- [ ] **Step 5: 통과를 확인하고 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :client:brawlstars-client:test :core:core-worker:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 6: Commit**

```bash
git add imstargg-backend/client imstargg-backend/core/core-worker
git commit -m "feat(backend): 전투 응답의 팀원 stats 와 밴된 브롤러를 읽는다"
```

---

### Task 2: 전적에 팀원의 stats·밴된 브롤러를 저장한다

**Files:**
- Create: `infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/battle/BattleTeamPlayerEntityStats.kt`, `BattleTeamPlayerEntityBannedBrawler.kt`
- Create: `infrastructure/db-core/src/main/resources/db/migration/V261119e__add_battle_team_player_stats.sql`
- Modify: `.../brawlstars/battle/BattleTeamPlayerEntity.kt`, `infrastructure/db-core/src/main/resources/schema.sql`, `core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/player/PlayerUpdater.kt`
- Test: `core/core-worker/src/test/kotlin/com/imstargg/core/worker/application/player/PlayerUpdaterUpdateBattlesTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `BattleTeamPlayer.stats`, `.bannedBrawler`
- Produces:
  - `@Embeddable data class BattleTeamPlayerEntityStats(val kills: Int = 0, val deaths: Int = 0, val damageDealt: Int = 0, val healing: Int = 0, val damageTaken: Int = 0, val modeStatType: String = "", val modeStatValue: Int = 0)` — 컬럼은 스펙 5.1 의 `stats_*` 일곱 개
  - `@Embeddable data class BattleTeamPlayerEntityBannedBrawler(val brawlStarsId: Long = 0, val name: String = "")` — `banned_brawler_brawlstars_id`, `banned_brawler_name`
  - `BattleTeamPlayerEntity` 생성자에 `stats: BattleTeamPlayerEntityStats = BattleTeamPlayerEntityStats()`, `bannedBrawler: BattleTeamPlayerEntityBannedBrawler = BattleTeamPlayerEntityBannedBrawler()`

- [ ] **Step 1: 테스트를 쓴다 (실패하는 테스트)**

`PlayerUpdaterUpdateBattlesTest` 에 더한다.
- `전투의 팀원 stats 와 밴된 브롤러를 저장한다`: Task 1 전투 0 의 값을 가진 팀원 → 저장된 `BattleTeamPlayerEntity.stats == BattleTeamPlayerEntityStats(3, 2, 25438, 1200, 18021, "goals", 1)`, `bannedBrawler == BattleTeamPlayerEntityBannedBrawler(16000022, "TICK")`.
- `stats 와 밴된 브롤러가 없는 전투는 기본값으로 저장한다`: `stats == BattleTeamPlayerEntityStats()`, `bannedBrawler == BattleTeamPlayerEntityBannedBrawler()`.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*PlayerUpdaterUpdateBattlesTest*'`
Expected: 컴파일 실패

- [ ] **Step 3: 임베디드와 엔티티, `PlayerUpdater.updateBattles` 의 매핑을 고친다**

새 컬럼의 `@Column` 은 기존 컬럼처럼 `updatable = false, nullable = false` 다.

- [ ] **Step 4: 마이그레이션과 `schema.sql` 을 쓴다**

```sql
-- 적용 시점: 백엔드 배포 전. 여러 번 실행해도 같다.
alter table battle_team_player
    add column if not exists stats_kills int not null default 0,
    add column if not exists stats_deaths int not null default 0,
    add column if not exists stats_damage_dealt int not null default 0,
    add column if not exists stats_healing int not null default 0,
    add column if not exists stats_damage_taken int not null default 0,
    add column if not exists stats_mode_stat_type varchar(45) not null default '',
    add column if not exists stats_mode_stat_value int not null default 0,
    add column if not exists banned_brawler_brawlstars_id bigint not null default 0,
    add column if not exists banned_brawler_name varchar(65) not null default '';
```

`schema.sql` 의 `battle_team_player` 에 같은 아홉 컬럼을 `brawler_trophy_change` 뒤에 더한다.

- [ ] **Step 5: 로컬 PostgreSQL 에서 마이그레이션을 확인한다**

`battle_stats_check` DB 를 새로 만들고, 바꾸기 전의 `schema.sql`(`git show HEAD:imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql`)과 `partition-manage.sql` 을 적용한다. 그 위에 `V261119e` 를 두 번 실행한다.
Expected: 두 번 모두 오류 없음. 새 컬럼을 적지 않은 `insert into battle_team_player (battle_id, team_idx, player_idx, brawlstars_tag, name, brawler_brawlstars_id, brawler_power, brawler_trophies) values (...)` 뒤 새 아홉 컬럼이 0 과 `''` 다. 이 DB 는 Task 3 에서 이어 쓴다.

- [ ] **Step 6: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test :core:core-worker:test :core:core-api:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 7: Commit**

```bash
git add imstargg-backend
git commit -m "feat(backend): 전적에 팀원의 stats 와 밴된 브롤러를 저장한다"
```

---

### Task 3: 통계 원본의 스키마와 엔티티를 바꾼다

**Files:**
- Create: `infrastructure/db-core/src/main/resources/db/migration/V261119f__add_stats_battle_team_player.sql`
- Create: `.../statistics/battle/StatsResultBattleTeamPlayerEntity.kt`, `StatsRankBattleTeamPlayerEntity.kt`(공통 부분을 묶는 클래스와 복합 키 클래스는 필요한 만큼)
- Modify: `.../statistics/battle/BaseStatsBattleEntity.kt`, `StatsResultBattleEntity.kt`, `StatsRankBattleEntity.kt`, `schema.sql`, `partition-manage.sql`
- Modify(컴파일 유지, 아래 "호출처" 참고): `core/core-batch` 와 `core/core-worker` 에서 헤더 엔티티의 `teams` 를 직접 읽는 곳
- Test: `infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/battle/StatsBattleEntityMappingTest.kt`

**Interfaces:**
- Produces:
  - `BaseStatsBattleEntity`: `teams` 의 타입이 `List<List<StatsBattleEntityTeamPlayer>>?` 가 되고 컬럼이 nullable 이 된다. 생성자 인자 `eventMode: String = ""`(`event_mode`, 길이 65), `trophyChange: Int = 0`(`trophy_change`)를 더한다. `fun requireTeams(): List<List<StatsBattleEntityTeamPlayer>>` 를 더한다(`teams` 가 `null` 이면 `IllegalStateException`, 메시지에 `battleKey`). `playerTeams()`·`enemyTeams()` 는 `requireTeams()` 를 쓴다. `init` 의 중복 브롤러 검사는 `teams` 가 있을 때만 한다.
  - `StatsResultBattleEntity`: 생성자 인자 `eventMode`, `trophyChange`, `duration: Int = 0`(`duration`)
  - `StatsRankBattleEntity`: 생성자 인자 `eventMode`, `trophyChange`
  - 팀원 엔티티 둘: 테이블 `stats_result_battle_team_player`, `stats_rank_battle_team_player`. 복합 키 `(battle_date, stats_result_battle_id | stats_rank_battle_id, team_idx, player_idx)`. 컬럼은 스펙 5.3 과 5.1. `BaseTimeEntity` 를 상속하지 않는다.
- **호출처:** `teams` 가 nullable 이 되면 헤더 엔티티의 `teams` 를 직접 읽는 곳이 컴파일되지 않는다. 그런 곳을 모두 `requireTeams()` 로 바꿔 컴파일만 유지한다. 동작과 테스트의 기대값은 바꾸지 않는다. Task 8 에서 걷어낸다. 생성자에 `teams = ...` 를 넘기는 곳과 `playerTeams()`·`enemyTeams()` 를 부르는 곳은 고치지 않아도 된다. 2026-11-19 기준으로 `teams` 를 직접 읽는 파일은 아래와 같다(컴파일로 다시 확인한다).
  - `core/core-batch` main: `domain/statistics/StatsBotBattlePolicy.kt`, `StatsBotBattleMonitor.kt`, `StatsBotLobbyMonitor.kt`, `domain/statistics/patch/` 의 집계기 다섯, `job/statistics/playersync/StatsPlayerSyncJobConfig.kt`
  - `core/core-batch` test: `domain/statistics/StatsBattleFixtures.kt`, `StatsBotBattlePolicyTest.kt`, `StatsBotLobbyMonitorTest.kt`, `domain/statistics/patch/` 의 집계기 테스트 다섯
  - `core/core-worker` test: `application/stats/StatsBattleAggregateApplierTest.kt`

- [ ] **Step 1: 매핑 테스트를 쓴다 (실패하는 테스트)**

`StatsBattleEntityMappingTest`(`DbCoreContextTest` 상속)
- `teams 없이 저장한 헤더를 읽으면 teams 는 null 이고 새 값은 기본값이다`: `eventMode == ""`, `trophyChange == 0`, `duration == 0`.
- `헤더의 새 값을 저장하고 읽는다`: `eventMode = "megaShowdown"`, `trophyChange = 8`, 결과형 `duration = 95`.
- `teams 가 없는 헤더에 requireTeams 를 부르면 실패한다`: `IllegalStateException`.
- `팀원 테이블은 (전투 날짜, 헤더 id, 팀 순번, 팀 안 순번)이 겹치면 넣을 수 없다`: `JdbcTemplate` 으로 같은 키를 두 번 넣으면 `DuplicateKeyException`, `player_idx` 만 다르면 들어간다. 두 테이블 모두.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*StatsBattleEntityMappingTest*'`
Expected: 컴파일 실패

- [ ] **Step 3: 엔티티를 고치고 만든다. `teams` 를 직접 읽는 호출처를 `requireTeams()` 로 바꾼다**

- [ ] **Step 4: `V261119f` 를 쓴다**

파일 머리에 `-- 적용 시점: 백엔드 배포 전, 통계 배치가 돌지 않는 시각. 여러 번 실행해도 같다.` 와 `set lock_timeout = '3s';` 를 둔다(선례 `V261102a`). 순서는 순위형 먼저, 결과형 나중이다.

1. 헤더: `alter table stats_rank_battle alter column teams drop not null;` 뒤 `add column if not exists event_mode varchar(65) not null default ''`, `trophy_change int not null default 0`. `stats_result_battle` 도 같고 `duration int not null default 0` 을 더한다.
2. 팀원 테이블(순위형, 결과형 순서로 둘 다). 결과형은 아래와 같고, 순위형은 테이블 이름과 헤더 id 컬럼(`stats_rank_battle_id`)만 다르다.

```sql
create table if not exists stats_result_battle_team_player
(
    battle_date                  date         not null,
    stats_result_battle_id       bigint       not null,
    team_idx                     int          not null,
    player_idx                   int          not null,
    brawlstars_tag               varchar(45)  not null,
    name                         varchar(105) not null,
    brawler_brawlstars_id        bigint       not null,
    brawler_name                 varchar(65)  not null default '',
    brawler_power                int          not null,
    brawler_trophies             int          not null,
    brawler_trophy_change        int          not null default 0,
    stats_kills                  int          not null default 0,
    stats_deaths                 int          not null default 0,
    stats_damage_dealt           int          not null default 0,
    stats_healing                int          not null default 0,
    stats_damage_taken           int          not null default 0,
    stats_mode_stat_type         varchar(45)  not null default '',
    stats_mode_stat_value        int          not null default 0,
    banned_brawler_brawlstars_id bigint       not null default 0,
    banned_brawler_name          varchar(65)  not null default '',
    primary key (battle_date, stats_result_battle_id, team_idx, player_idx)
) partition by range (battle_date);
create table if not exists stats_result_battle_team_player_default partition of stats_result_battle_team_player default;
```

3. 파티션 함수 둘을 `partition-manage.sql` 과 같은 내용으로 다시 만든다. `create_partitions` 의 테이블 배열은 `ARRAY['stats_rank_battle', 'stats_rank_battle_team_player', 'stats_result_battle', 'stats_result_battle_team_player']` 다. `drop_old_partitions` 는 네 부모를 모두 다루고, 같은 순서(부모 순서, 그 안에서 파티션 이름 순)로 처리하도록 `order by` 를 둔다. 함수의 나머지 동작은 바꾸지 않는다.
4. 헤더 파티션이 있는 날짜마다 팀원 파티션을 만든다. `pg_inherits` 에서 `stats_rank_battle`·`stats_result_battle` 의 `_p_YYYYMMDD` 파티션을 찾아, 같은 날짜의 팀원 파티션(`{팀원 테이블}_p_YYYYMMDD`)이 없으면 만든다(`do $$ ... $$`).
5. 파일 끝에 되살리기 SQL 을 주석으로 둔다(스펙 7.3). 두 헤더 테이블 각각에 대해, `teams is null` 인 헤더에 팀원 행으로 옛 모양의 문서를 다시 만들어 넣는 `update` 다. 문서의 모양은 `[[{"brawlStarsTag", "name", "brawler": {"brawlStarsId", "name", "power", "trophies"}}]]` 이고, 팀은 `team_idx` 순, 팀원은 `player_idx` 순이다(`jsonb_agg(... order by ...)` 와 `jsonb_build_object`). 주석 머리에 "core-worker 를 먼저 되돌린 뒤 실행한다"를 적는다.

- [ ] **Step 5: `schema.sql` 과 `partition-manage.sql` 을 최종 모양으로 고친다**

`schema.sql`: 두 헤더의 `teams` 를 `jsonb null` 로 바꾸고 새 컬럼을 더한다. 팀원 테이블 둘과 default 파티션을 순위형, 결과형 순서로 더한다.

- [ ] **Step 6: 로컬 PostgreSQL 에서 확인한다**

Task 2 의 `battle_stats_check` DB 를 이어 쓴다(옛 스키마 + `V261119e`). 순서대로 한다.
1. 옛 함수로 헤더 파티션을 만든다: `select create_partitions(current_date - 3, 5);` 뒤, 옛 모양의 헤더 한 줄씩을 넣는다(`teams` 문서 있음, 새 컬럼 없음).
2. `V261119f` 를 두 번 실행한다. Expected: 두 번 모두 오류 없음.
3. Expected: 헤더 파티션이 있는 모든 날짜에 두 팀원 테이블의 파티션이 있다(`pg_inherits` 로 개수를 비교한다).
4. 옛 모양의 insert 를 한 번 더 한다. Expected: 성공하고 `event_mode = ''`, `trophy_change = 0`, `duration = 0`.
5. `teams` 없이 헤더를 넣고 팀원 행을 넣는다. 미래 날짜(파티션 없는 날짜)의 팀원 행은 default 파티션에 들어간다. `select create_partitions(current_date, 12);` 뒤 그 행이 날짜 파티션으로 옮겨졌다.
6. `select drop_old_partitions(current_date + 60, 45);` 뒤 네 테이블 모두 그 이전 날짜의 파티션이 없다.
7. 새 `schema.sql` + 새 `partition-manage.sql` 만 적용한 다른 DB(`battle_stats_check_fresh`)와 컬럼을 비교한다. Expected: `information_schema.columns` 에서 다섯 테이블(`battle_team_player`, 헤더 둘, 팀원 둘)의 컬럼 이름·타입·null 여부·기본값이 같다. 확인 뒤 `battle_stats_check_fresh` 는 지운다.

- [ ] **Step 7: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test :core:core-worker:test :core:core-batch:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 8: Commit**

```bash
git add imstargg-backend
git commit -m "feat(backend): 통계 전투에 팀원 테이블과 새 전투 값을 더한다"
```

---

### Task 4: 팀원 행을 묶어 넣고 범위로 읽는 저장소를 만든다

**Files:**
- Create: `infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/battle/StatsBattleTeamPlayerTable.kt`, `StatsBattleTeamPlayerRow.kt`, `repository/StatsBattleTeamPlayerJdbcRepository.kt`
- Test: `infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/battle/repository/StatsBattleTeamPlayerJdbcRepositoryTest.kt`

**Interfaces:**
- Consumes: Task 3 의 팀원 테이블
- Produces:

```kotlin
enum class StatsBattleTeamPlayerTable(val tableName: String, val battleIdColumn: String) {
    RANK("stats_rank_battle_team_player", "stats_rank_battle_id"),
    RESULT("stats_result_battle_team_player", "stats_result_battle_id"),
}

data class StatsBattleTeamPlayerRow(
    val battleDate: LocalDate, val battleId: Long, val teamIdx: Int, val playerIdx: Int,
    val brawlStarsTag: String, val name: String,
    val brawlerBrawlStarsId: Long, val brawlerName: String = "", val brawlerPower: Int, val brawlerTrophies: Int,
    val brawlerTrophyChange: Int = 0,
    val statsKills: Int = 0, val statsDeaths: Int = 0, val statsDamageDealt: Int = 0, val statsHealing: Int = 0,
    val statsDamageTaken: Int = 0, val statsModeStatType: String = "", val statsModeStatValue: Int = 0,
    val bannedBrawlerBrawlStarsId: Long = 0, val bannedBrawlerName: String = "",
)

@Repository
class StatsBattleTeamPlayerJdbcRepository(private val jdbcTemplate: JdbcTemplate) {
    /** 한 번의 묶음 insert 로 넣는다. 빈 목록이면 아무것도 하지 않는다. */
    fun saveAll(table: StatsBattleTeamPlayerTable, rows: List<StatsBattleTeamPlayerRow>)

    /** battle_date 가 battleDates 안이고 fromBattleId <= 헤더 id <= toBattleId 인 행을 기본 키 순서 (battle_date, 헤더 id, team_idx, player_idx) 로 준다. battleDates 가 비면 조회하지 않는다. */
    fun findAll(table: StatsBattleTeamPlayerTable, battleDates: Collection<LocalDate>, fromBattleId: Long, toBattleId: Long): List<StatsBattleTeamPlayerRow>
}
```

- [ ] **Step 1: 테스트를 쓴다 (실패하는 테스트)**

`DbCoreContextTest` 는 `@DataJpaTest` 라 저장소를 직접 만들거나 `@Import` 한다.
- `넣은 행을 전투 날짜, 헤더 id, 팀 순번, 팀 안 순번 순으로 읽는다`: 날짜 둘에 순서를 섞어 넣고 읽은 순서와 스무 값이 모두 같다. 기본 키 순서로 읽어야 여러 날짜 파티션을 정렬 없이 이어 읽는다(헤더 id 부터 정렬하면 쪽마다 정렬이 디스크로 넘친다. 로컬 측정: 쪽당 13~34ms 대 2.4ms).
- `전투 날짜와 헤더 id 범위로 거른다`: 날짜 밖의 행, `fromBattleId` 보다 작은 행, `toBattleId` 보다 큰 행은 빠지고 두 경계 값은 들어간다.
- `순위형과 결과형 테이블은 따로다`: `RANK` 에 넣은 행은 `RESULT` 로 읽히지 않는다.
- `필수 값만 준 행은 나머지가 0 과 빈 문자열로 저장된다`.
- `빈 목록을 넣거나 빈 날짜로 읽으면 아무 일도 없다`.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*StatsBattleTeamPlayerJdbcRepositoryTest*'`
Expected: 컴파일 실패

- [ ] **Step 3: 저장소를 만든다**

`saveAll` 은 `JdbcTemplate.batchUpdate` 한 번이다. SQL 은 H2(`MODE=PostgreSQL`)와 PostgreSQL 에서 모두 돌아야 한다.

- [ ] **Step 4: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: Commit**

```bash
git add imstargg-backend/infrastructure/db-core
git commit -m "feat(backend): 통계 전투의 팀원 행을 묶어 넣고 범위로 읽는다"
```

---

### Task 5: 읽기 모델과 조립기를 만든다

**Files:**
- Create: `core/core-batch/src/main/kotlin/com/imstargg/core/batch/domain/statistics/StatsBattle.kt`, `core/core-batch/src/main/kotlin/com/imstargg/core/batch/job/statistics/StatsBattleAssembler.kt`
- Test: `core/core-batch/src/test/kotlin/com/imstargg/core/batch/job/statistics/StatsBattleAssemblerTest.kt`

**Interfaces:**
- Consumes: Task 3 의 헤더 엔티티, Task 4 의 `StatsBattleTeamPlayerJdbcRepository`
- Produces (`StatsBattle.kt`):

```kotlin
sealed class StatsBattle(
    val id: Long, val battleKey: String, val battleAt: Instant, val battleDate: LocalDate,
    val eventBrawlStarsId: Long, val eventModeBrawlStarsId: Long, val eventMap: String, val eventMode: String,
    val mode: String, val type: String, val playerBrawlStarsTag: String, val trophyChange: Int,
    val teams: List<List<StatsBattleTeamPlayer>>,
) {
    fun playerTeams(): List<List<StatsBattleTeamPlayer>>   // 지금 엔티티의 playerTeams() 와 같은 규칙
    fun enemyTeams(): List<List<StatsBattleTeamPlayer>>    // 지금 엔티티의 enemyTeams() 와 같은 규칙
}
class StatsResultBattle(..., val result: String, val starPlayerBrawlStarsTag: String?, val duration: Int) : StatsBattle
class StatsRankBattle(..., val battleRank: Int) : StatsBattle
data class StatsBattleTeamPlayer(val brawlStarsTag: String, val name: String, val brawler: StatsBattleTeamPlayerBrawler,
    val stats: StatsBattleTeamPlayerStats = StatsBattleTeamPlayerStats(), val bannedBrawler: StatsBattleTeamPlayerBannedBrawler = StatsBattleTeamPlayerBannedBrawler())
data class StatsBattleTeamPlayerBrawler(val brawlStarsId: Long, val name: String, val power: Int, val trophies: Int, val trophyChange: Int = 0)
data class StatsBattleTeamPlayerStats(val kills: Int = 0, val deaths: Int = 0, val damageDealt: Int = 0, val healing: Int = 0, val damageTaken: Int = 0, val modeStatType: String = "", val modeStatValue: Int = 0)
data class StatsBattleTeamPlayerBannedBrawler(val brawlStarsId: Long = 0, val name: String = "")
```

- Produces (`StatsBattleAssembler.kt`, `@Component`):

```kotlin
class StatsBattleAssembler(private val teamPlayerRepository: StatsBattleTeamPlayerJdbcRepository) {
    fun assembleResult(battles: List<StatsResultBattleEntity>): List<StatsResultBattle>
    fun assembleRank(battles: List<StatsRankBattleEntity>): List<StatsRankBattle>
}
```

조립 규칙(스펙 6장 5번, 2.2-e, 2.2-f)
- 돌려주는 목록은 입력과 같은 길이, 같은 순서다.
- `teams` 가 있는 헤더는 문서에서 만든다. `stats` 와 밴 값은 기본값, 브롤러의 `trophyChange` 는 0 이다.
- `teams` 가 `null` 인 헤더가 하나라도 있으면 팀원 테이블을 한 번만 조회한다. 인자는 그 헤더들의 전투 날짜 모음, 그 헤더들의 가장 작은 id 와 가장 큰 id 다. 받은 행을 헤더 id 로 묶는다(행은 날짜가 먼저인 순서로 오므로 전투 사이의 순서에 기대지 않는다). 팀은 `team_idx` 순, 팀원은 `player_idx` 순으로 묶는다.
- `teams` 가 `null` 인데 팀원 행이 없는 헤더가 있으면 `IllegalStateException` 을 던진다. 메시지에 테이블 이름과 헤더 id 를 넣는다.
- `teams` 가 `null` 인 헤더가 없으면 팀원 테이블을 조회하지 않는다.

- [ ] **Step 1: 테스트를 쓴다 (실패하는 테스트)**

`StatsBattleAssemblerTest`(`CoreBatchContextTest` 상속, `@AfterEach` 에서 `cleanUp.all()`)
- `팀원 행으로 저장된 결과 전투를 조립한다`: 헤더 `teams = null`, 팀원 행 2×3 을 순서를 섞어 넣는다. 한 행에 `statsKills = 3`, `statsModeStatType = "goals"`, `bannedBrawlerBrawlStarsId = 16000022`, `brawlerTrophyChange = 5` 를 준다 → 팀 크기 `[3, 3]`, 순번 순서, 그 팀원의 `stats.kills == 3`, `stats.modeStatType == "goals"`, `bannedBrawler.brawlStarsId == 16000022L`, `brawler.trophyChange == 5`. 헤더의 `eventMode`, `trophyChange`, `duration` 이 읽기 모델에 그대로 있다.
- `문서로 저장된 전투는 문서에서 만들고 stats 는 기본값이다`.
- `같은 전투는 문서로 저장하든 팀원 행으로 저장하든 같은 팀 목록이 된다`: 같은 팀원 값으로 두 모양을 만들어 `teams` 가 서로 같다.
- `문서 행과 팀원 행이 섞여도 입력 순서대로 돌려준다`.
- `teams 가 없는데 팀원 행도 없으면 실패한다`: `IllegalStateException`, 메시지에 헤더 id.
- `문서 행만 있으면 팀원 테이블을 조회하지 않는다`: 저장소를 목으로 바꿔 호출이 없는지 본다.
- `문서가 있는 헤더는 팀원 행이 함께 있어도 문서에서 만든다`: 되살린 행이다(스펙 7.3). 같은 쪽에 `teams = null` 인 헤더가 있어 팀원 조회가 나가도, 문서가 있는 헤더의 `stats` 는 기본값이다.
- `순위 전투도 같은 규칙으로 조립한다`: 4×3 팀원 행.
- `playerTeams 와 enemyTeams 는 수집한 플레이어의 태그로 가른다`.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*StatsBattleAssemblerTest*'`
Expected: 컴파일 실패

- [ ] **Step 3: 읽기 모델과 조립기를 만든다**

기존 리더와 집계기는 건드리지 않는다. 이 태스크는 더하기만 한다.

- [ ] **Step 4: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: Commit**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(backend): 통계 전투를 헤더와 팀원 행에서 읽기 모델로 조립한다"
```

---

### Task 6: 읽기 시간을 잰다 (컨트롤러가 직접 한다)

스펙 8.1 의 멈추는 기준이다. 구현자에게 맡기지 않는다. 측정 코드는 커밋하지 않는다. Task 1~5 는 더하기만 하므로(집계기와 기존 테스트는 그대로다) 이 측정이 집계기를 고치기 전의 마지막 단계다. Task 1~2 는 통계 원본의 모양과 무관해 측정 결과와 상관없이 남는다.

- [ ] **Step 1: 데이터를 준비한다**

로컬 `bench` DB 의 전투 100만 건(`j0` 지금 모양, `n_battle`+`n2_member` 팀원 행 모양)을 실제 스키마의 테이블로 옮긴다. 지금 모양과 새 모양을 같은 수의 날짜(셋 이상)에 나눠 넣는다. 운영처럼 이어진 id 가 여러 날짜에 흩어지게 한다(id 에 따라 날짜를 돌려 배정한다). 날짜별로 차례로 넣으면 5,000건 한 쪽이 파티션 하나만 읽어 스펙 4.3 의 한계를 되풀이한다. 문서 행과 팀원 행이 한 쪽에 섞이는 구간과 순위형(표본의 쇼다운 전투) 데이터도 만든다. `event_mode`, `trophy_change`, `duration`, `brawler_trophy_change` 와 `stats`·밴 컬럼에는 표본의 실제 값을 채운다(기본값만 넣으면 저장 크기가 작게 나온다). `insert ... select` 는 압축된 jsonb 를 그대로 복사하므로 `(teams::text)::jsonb` 로 다시 만든다.

- [ ] **Step 2: 잰다**

같은 장비에서, 지금 리더(`StatsResultBattleReader`, 문서 행)와 새 경로(`StatsResultBattleReader` + `StatsBattleAssembler`, 팀원 행)로 결과형 100만 건을 5,000건씩 읽어 객체로 만드는 시간을 잰다. 워밍업 뒤 세 번, 중앙값을 쓴다. 섞인 쪽과 순위형도 잰다.

- [ ] **Step 3: 판정하고 기록한다**

- 새 경로의 중앙값이 지금 리더 중앙값의 1.1배를 넘으면 구현을 멈추고 사용자에게 알린다.
- 넘지 않으면 스펙 8장에 "측정 결과"로 수치와 조건을 적고 커밋한다(`docs: 통계 전투 읽기 시간 측정 결과를 적는다`). 섞인 쪽과 순위형의 값도 적는다.
- 같은 데이터로 전투당 저장 크기(인덱스 포함, 헤더와 팀원 테이블을 합쳐)를 재서 함께 적는다.

---

### Task 7: worker 가 통계 전투를 헤더와 팀원 행으로 쓴다

**Files:**
- Modify: `core/core-worker/src/main/kotlin/com/imstargg/core/worker/application/stats/StatsBattleAggregateApplier.kt`
- Test: `core/core-worker/src/test/kotlin/com/imstargg/core/worker/application/stats/StatsBattleAggregateApplierTest.kt`

**Interfaces:**
- Consumes: Task 1 도메인, Task 3 엔티티(`teams = null`, `eventMode`, `trophyChange`, `duration`), Task 4 의 `StatsBattleTeamPlayerJdbcRepository.saveAll`

쓰기 규칙(스펙 6장 4번, 2.2-l)
- 한 트랜잭션에서 순위형을 끝까지 한 뒤 결과형을 한다: 순위형 중복 키 조회 → 순위형 헤더 저장 → 순위형 팀원 행 insert → 결과형 중복 키 조회 → 결과형 헤더 저장 → 결과형 팀원 행 insert.
- 헤더: `teams = null`, `eventMode = event.modeBrawlStarsName ?: ""`, `trophyChange = battle.trophyChange ?: 0`, 결과형은 `duration = battle.duration ?: 0`.
- 팀원 행: 헤더를 저장해 받은 id 와 헤더의 `battleDate` 를 쓴다. `teamIdx`·`playerIdx` 는 도메인 `teams` 의 위치다. `brawlerName` 은 `null` 이면 `""`, `brawlerTrophyChange` 는 `null` 이면 0 이다. `stats` 와 밴 값을 그대로 넣는다.
- 테이블마다 `saveAll` 을 한 번만 부른다(전투마다 부르지 않는다).
- 통계 대상 고르기, 전투 키 중복 제거, 친선전·중복 브롤러를 거르는 지금의 규칙은 바꾸지 않는다.

- [ ] **Step 1: 테스트를 쓴다 (실패하는 테스트)**

기존 테스트는 `teams` 문서 대신 팀원 행을 보도록 고친다(기대하는 전투와 팀원 값은 그대로다). 더하는 테스트:
- `결과 전투의 헤더는 teams 없이 새 값을 가진다`: `teams == null`, `eventMode`, `trophyChange`, `duration` 이 도메인 값과 같다.
- `결과 전투의 팀원 행을 슬롯마다 한 줄씩 넣는다`: 2×3 전투 → 6행, `(team_idx, player_idx)` 가 `(0,0)…(1,2)`, 태그·브롤러·`stats`·밴 값이 도메인과 같다.
- `순위 전투의 팀원 행도 넣는다`: 10×1 전투 → 순위형 팀원 테이블에 10행.
- `이미 저장된 전투는 헤더도 팀원 행도 다시 넣지 않는다`.
- `한 묶음에 같은 전투 키가 둘이면 헤더 하나와 팀원 행 한 벌만 넣는다`: 같은 전투를 두 플레이어의 전투 기록에서 받아 함께 넘긴다 → 헤더 1행, 팀원 6행. 팀원 행은 중복을 걸러 낸 뒤의 헤더에서만 만든다.
- `결과형 저장이 실패하면 먼저 넣은 순위형 헤더와 팀원 행도 남지 않는다`: 결과형 저장에서 예외가 나게 한 뒤 네 테이블이 모두 비어 있다.
- `팀원 행은 테이블마다 한 번에 넘긴다`: 전투 여럿을 넘겨도 `saveAll` 호출이 테이블마다 한 번이다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests '*StatsBattleAggregateApplierTest*'`
Expected: FAIL

- [ ] **Step 3: `StatsBattleAggregateApplier` 를 고친다**

`convertTeams`(문서 만들기)는 지운다.

- [ ] **Step 4: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: Commit**

```bash
git add imstargg-backend/core/core-worker
git commit -m "feat(backend): 통계 전투를 헤더와 팀원 행으로 저장한다"
```

- [ ] **Step 6: worker 쓰기가 묶여 나가는지 본다 (컨트롤러가 한다. 구현자는 하지 않는다)**

스펙 8.1 의 확인이다. Task 8 전에 한다(고칠 것이 나오면 Task 4 의 저장소를 건드린다).
- 로컬 PostgreSQL 에 운영과 같은 연결 설정(`reWriteBatchedInserts=true`, `application-db.yml`)으로 붙어, 전투 25건(팀원 150행)을 한 트랜잭션으로 넣는다.
- **묶였다의 기준:** 팀원 테이블마다 JDBC 묶음 실행이 한 번이고, 서버가 받은 팀원 insert 문장 수(`pg_stat_statements` 의 `calls` 또는 `log_statement`)가 행 수보다 뚜렷이 적다(다중 `values`). 행마다 한 문장이면 묶이지 않은 것이다. 고친 뒤 다시 본다.
- 워밍업 뒤 트랜잭션 하나의 시간을 재서 스펙 4.3 의 값(3.7ms, 4.1ms)과 함께 스펙 8장 "측정 결과"에 적는다.

---

### Task 8: 배치가 읽기 모델로 집계한다

**Files:**
- Modify (`core/core-batch/src/main/kotlin/com/imstargg/core/batch/`):
  - `domain/statistics/patch/` 의 집계기 다섯, `domain/statistics/StatsBotBattlePolicy.kt`, `StatsBotBattleMonitor.kt`, `StatsBotLobbyMonitor.kt`
  - `job/statistics/patch/StatsBattleReader.kt`, `StatsResultBattleReader.kt`, `StatsRankBattleReader.kt`, `PatchStatsAggregation.kt`, `PatchStatsAggregations.kt`, `PatchStatsTask.kt`, `PatchStatsRangeAligner.kt`, `PatchStatsJobConfig.kt`
  - `job/statistics/playersync/StatsPlayerSyncJobConfig.kt`, `StatsPlayerSyncJobItemWriter.kt`
- Modify: `infrastructure/db-core/.../statistics/battle/BaseStatsBattleEntity.kt`(`requireTeams`, `playerTeams`, `enemyTeams` 를 지운다)
- Test: `core/core-batch/src/test/` 의 `StatsBattleFixtures.kt`, `PatchStatsTestSupport.kt` 와 통계 전투 엔티티를 쓰는 테스트 전부

**Interfaces:**
- Consumes: Task 5 의 읽기 모델과 `StatsBattleAssembler`
- Produces:
  - `interface StatsBattleReader<TBattle : StatsBattle>` — 메서드 셋의 이름과 인자는 그대로다. `read` 가 넘기는 것이 읽기 모델이다.
  - `StatsResultBattleReader(entityManagerFactory, pageSize, assembler)` 는 `StatsBattleReader<StatsResultBattle>`, `StatsRankBattleReader(...)` 는 `StatsBattleReader<StatsRankBattle>`
  - 집계기: `PatchStatsAggregator<StatsResultBattle>` 넷, `PatchStatsAggregator<StatsRankBattle>` 하나
  - `StatsBotBattlePolicy` 의 함수와 봇 감시 둘은 읽기 모델을 받는다
  - `PatchStatsAggregation<TBattle : StatsBattle>`, `PatchStatsTask`·`PatchStatsRangeAligner` 의 타입 인자도 같다. `PatchStatsTask.battleIdOf` 는 지우고 `battle.id` 를 쓴다.

전환 규칙
- 리더는 쪽마다 헤더를 지금 쿼리로 읽고 `StatsBattleAssembler` 로 조립해 넘긴다. 쪽 나누기, id 순서, 상한 id, 빈 쪽을 넘기지 않는 규칙은 바꾸지 않는다.
- 집계기·봇 판정·봇 감시의 규칙은 바꾸지 않는다. 받는 타입만 바꾼다.
- 플레이어 동기화 잡은 헤더 엔티티를 지금처럼 읽고, 쓰는 쪽에서 묶음(chunk)마다 `StatsBattleAssembler` 를 한 번 불러 팀원 태그를 얻는다. 문서 행과 팀원 행이 섞인 날짜에서도 모든 태그를 등록한다. `teamPlayerProcessor` 는 지우고, 쓰는 쪽은 `StatsPlayerSyncJobItemWriter<TBattle : BaseStatsBattleEntity>(statsPlayerJpaRepository, assemble: (List<TBattle>) -> List<StatsBattle>) : ItemWriter<TBattle>` 가 된다. 두 스텝이 각각 `assembler::assembleRank`, `assembler::assembleResult` 를 넘긴다.
- 이벤트 동기화 잡과 미등록 이벤트 알림은 고치지 않는다(헤더 값만 쓴다).
- 테스트 픽스처는 읽기 모델을 만든다. DB 를 거치는 테스트는 새 모양(헤더 `teams = null` + 팀원 행)으로 저장한다. 문서 모양으로 저장하는 길도 지원 코드에 남겨, 아래 더하는 테스트가 쓴다.

- [ ] **Step 1: 더하는 테스트를 쓴다 (실패하는 테스트)**

- `StatsBattleReaderTest`: `문서로 저장된 전투와 팀원 행으로 저장된 전투를 id 순으로 함께 읽는다`(쪽 크기 2, 전투 넷을 번갈아 저장 → id 순서 그대로, 팀 목록이 모두 채워져 있다).
- `PatchStatsTaskTest`: `문서 행과 팀원 행이 섞여 있어도 통계는 전투를 한 번씩 센다`(같은 팀원 구성의 전투를 두 모양으로 반씩 저장 → 통계 테이블의 값이 `expectedOf(새 집계기, 읽기 모델 전부)` 와 같다).
- `StatsPlayerSyncJobItemWriterTest`: `팀원 행으로 저장된 전투의 태그도 등록한다`, `문서 행과 팀원 행이 섞인 묶음의 태그를 모두 등록한다`.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*StatsBattleReaderTest*' --tests '*PatchStatsTaskTest*' --tests '*StatsPlayerSyncJobItemWriterTest*'`
Expected: FAIL 또는 컴파일 실패

- [ ] **Step 3: 리더, 집계기, 봇 판정·감시, 실행기, 잡 설정을 읽기 모델로 옮긴다**

- [ ] **Step 4: 테스트 픽스처와 기존 테스트를 옮긴다**

기존 테스트의 기대값은 바꾸지 않는다(Global Constraints).

- [ ] **Step 5: 엔티티에서 `requireTeams`, `playerTeams`, `enemyTeams` 를 지운다**

`BaseStatsBattleEntity.init` 의 중복 브롤러 검사도 지운다(쓰는 쪽은 `StatsBattleAggregateApplier` 가 이미 거른다). 친선전 검사는 남긴다.

- [ ] **Step 6: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 7: Commit**

```bash
git add imstargg-backend
git commit -m "refactor(backend): 통계 집계가 헤더와 팀원 행을 조립한 읽기 모델을 받는다"
```

---

### Task 9: 전체 검증과 기록

**Files:**
- Modify: `docs/superpowers/specs/2026-11-19-battle-stats-design.md`(8장 "측정 결과")

- [ ] **Step 1: 백엔드 전체 검사**

Run: `cd imstargg-backend && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test --rerun`
Expected: BUILD SUCCESSFUL, 실패 0

- [ ] **Step 2: 읽는 쪽이 바뀌지 않았는지 본다**

Run: `git diff <이 계획의 시작 커밋>..HEAD --stat -- imstargg-backend/core/core-api imstargg-backend/core/core-admin imstargg-frontend imstargg-admin-frontend`
Expected: 변경 없음

- [ ] **Step 3: 스키마, 마이그레이션, 엔티티가 맞는지 본다**

다섯 테이블(`battle_team_player`, 헤더 둘, 팀원 둘)의 새 컬럼 이름·타입·기본값이 `schema.sql`, `V261119e`·`V261119f`, 엔티티에서 같다.

- [ ] **Step 4: 되살리기 SQL 을 로컬 PostgreSQL 에서 확인한다 (컨트롤러)**

`bench` 데이터로, 같은 전투를 지금 모양(문서)과 새 모양(팀원 행)으로 실제 테이블에 넣는다. `V261119f` 주석의 SQL 을 그대로 실행한 뒤 되살린 `teams` 가 지금 모양의 문서와 전부 같은지 비교한다.
Expected: 다른 행 0

- [ ] **Step 5: 측정 결과가 스펙에 모두 있는지 본다 (컨트롤러)**

스펙 8장 "측정 결과"에 읽기 시간과 저장 크기(Task 6), worker 쓰기(Task 7 뒤의 확인), 되살리기 비교(Step 4)가 있다.

- [ ] **Step 6: 용어 검사**

`superglossary:check` 를 이 계획의 시작 커밋부터 `HEAD` 까지에 돌린다. 위반이 있으면 고친다.

- [ ] **Step 7: Commit, 확인용 DB 정리**

```bash
git add docs/superpowers/specs/2026-11-19-battle-stats-design.md
git commit -m "docs: 전투 stats 저장의 측정 결과를 적는다"
```

`battle_stats_check` DB 를 지운다. `bench` DB 와 컨테이너는 사용자에게 물은 뒤 지운다.
