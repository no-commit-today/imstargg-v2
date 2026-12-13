# 플레이어 백분위 분포 (백분위 1단계 · statistics 쪽) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 배치가 한 시간마다 새 스냅샷을 statistics 의 백분위 값 테이블로 옮기고, 창 안의 줄을 통째로 다시 세어 지표 · 브롤러마다의 분포 한 세대를 낸다. 화면과 API 는 바뀌지 않는다.

**Architecture:** core-batch 에 tasklet 잡 하나(`playerPercentileJob`)를 더한다. 옮기기는 스냅샷을 (받은 시각, ID) 키셋으로 읽어 JPA 저장소로 넣거나 고쳐 쓰고, 체크포인트 한 줄을 `@Version` 으로 올린다. 묶음은 모두 JSON 한 열(jsonb)이다. 다시 세기는 값 테이블을 엔티티가 아닌 프로젝션으로 쪽마다 읽어 메모리에서 값마다 세고, 세대 한 줄과 분포 약 111줄을 한 트랜잭션으로 쓴다. 판정 규칙과 백분위 계산은 core-enum 에 둔다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, Spring Batch 6, Spring Data JPA(Hibernate 7.4) · QueryDSL, JUnit 5 · mockk · springmockk · AssertJ, Gradle 9.9.1, `architecture-test`

**Spec:** `docs/superpowers/specs/2026-12-03-player-percentile-design.md` (3.4~3.6, 3.9 의 "배치가 남기는 것", 3.10, 3.11, 4장, 6장, 8장)

**먼저 있어야 하는 것:** `docs/superpowers/plans/2026-12-10-player-snapshot-refresh.md`(계획 A)의 스냅샷 엔티티와 브롤러 묶음의 타입. 옮기기가 그것을 읽는다. 계획 A 는 `develop` 에 합쳐졌다(#179, `1e52c2f7`).

**실행할 브랜치:** `develop` 의 끝에서 `feature/player-percentile-distribution` 을 딴다.

**계획 A 의 실제 코드** (2026-12-11 에 대조했다. 이 계획의 이름은 여기에 맞춘다)

- 엔티티 `CollectionPlayerSnapshotEntity`(`infrastructure.db.core.brawlstars.collection`, 테이블 `collection_player_snapshot`): 키 `collectionPlayerId`, `receivedAt: Instant`, `result: CollectionPlayerSnapshotResult`(core-enum, `FOUND` · `NOT_FOUND`), 프로필은 nullable 임베더블 하나 `profile: CollectionPlayerSnapshotProfileEmbeddable?`, 브롤러 묶음은 `brawlers: List<CollectionPlayerSnapshotBrawler>?`(jsonb).
- 프로필의 값 열은 모두 nullable 이고 이름이 값 테이블의 열과 같다(`trophies`, `highest_trophies`, `exp_level`, `victories_3vs3`, `victories_solo`, `victories_duo`, `ranked_season_id`, `ranked_rank`, `ranked_elo`, `highest_season_ranked_elo`).
- 브롤러 묶음의 원소 `CollectionPlayerSnapshotBrawler` 는 `brawlerBrawlStarsId: Long` 과 `trophies: Int` 를 갖는다. 보유 브롤러 수 열은 없다. 묶음의 원소 수로 낸다.
- 없는 태그로 바뀐 줄(`markNotFound`)은 결과와 받은 시각만 바뀌고 앞서 받은 `profile` · `brawlers` 가 남는다.
- 저장소 `CollectionPlayerSnapshotJpaRepository` 에는 `findAllByCollectionPlayerIdIn`(키와 받은 시각만 읽는 프로젝션)이 이미 있다. 받은 시각의 인덱스는 `ix_collection_player_snapshot__received_at (received_at, collection_player_id)` 다.
- 테스트 픽스처 `CollectionPlayerSnapshotEntityFixture`(db-core `testFixtures`)가 있다. 마이그레이션은 `V261211__create_collection_player_snapshot.sql` 이다.

## 관문: Task 5 뒤에 멈춘다

설계 4장의 "먼저 잴 것"이다. Task 1~5 는 비용이 달린 것만 만들고 잰다. **Task 5 의 결과를 사용자에게 보이고 답을 받기 전에는 Task 6 이후를 시작하지 않는다.**

- 한 실행의 흐름(옮기기 → 읽기 → 세기 → 세대 쓰기 · 앞 세대 정리 → 요약)이 5분을 넘거나 힙(512MiB)이 모자라면, 사용자가 설계 4장의 물러서는 차례(① 트로피를 덜 자주 센다 ② 값 테이블에 창 안의 줄만 둔다 ③ 증분) 가운데 고른다.
- Task 6~10 은 **물러서지 않거나 ①일 때만 그대로 유효하다.** ② · ③이면 설계 문서를 고친 뒤 이 계획의 뒤쪽을 다시 쓴다.

## 설계 문서와 달라진 사실

기준 코드는 `develop` `c715eb10` 이다(설계 문서는 `a59df9e0`).

- 잡은 `--job.name=<이름>` 으로 띄우고, 잡 인자는 `--` 없이 `key=value` 로 준다. 잡 저장소는 메모리라 같은 잡의 겹침을 Spring Batch 가 막지 않는다. 정기 실행끼리는 CronJob 의 `concurrencyPolicy: Forbid` 가 막는다. 수동 실행과 정기 실행의 겹침은 운영 절차로 막는다(CronJob 을 멈춘 뒤 수동 실행, Task 10). 체크포인트의 `@Version` 은 겹침을 알릴 뿐 값 줄을 지키지 못한다. 옮기기는 쪽마다 커밋하고 버전 충돌은 끝에서만 나므로, 진 실행이 이미 커밋한 값 줄은 남는다.
- 잡에 incrementer 를 달면 Spring Batch 6 의 `JobOperator.start(job, params)` 가 넘긴 인자를 버린다(`JobParametersIncrementerGuardTest` 의 주석). 이 잡은 `syncFrom` · `overwrite` 를 받아야 하므로 `RunIdIncrementer` 를 달지 않고, `PatchStatsRebuildJobConfig` 처럼 `run.id` 를 선택 키로 받는다. 테스트는 컨텍스트가 잡 저장소를 함께 쓰므로 실행마다 서로 다른 `run.id` 를 준다(`PatchStatsRebuildJobConfigTest` 처럼 `addLong("run.id", System.nanoTime())`).
- 잡 실패 알림은 잡마다 등록하지 않는다. 전역 리스너 하나(`JobFailureAlertListener`)가 모든 잡을 본다.
- 운영 배치에는 `-Xmx` 가 없다. 최대 힙 512MiB 는 메모리 한도 2Gi 의 25% 에서 나온 기본값이고 GC 는 SerialGC 다. CPU 는 요청 200m · 한도 1000m 다. 측정은 `-Xmx512m -XX:+UseSerialGC -XX:ActiveProcessorCount=1` 로 한다.
- 스냅샷이 한 줄도 없으면(워커보다 배치가 먼저 나간 때) 잡은 세대 없이 끝난다. 이때는 기준 시각으로 삼을 옮긴 지점이 없다. 설계 3.5 에 이 예외를 적었다(2026-12-11). 스냅샷이 한 줄이라도 있으면 분모 0 이어도 세대를 낸다.
- 가장 새 세대는 번호가 아니라 **기준 시각이 가장 늦은 세대**다(같으면 번호가 큰 것). 겹친 실행이 옛 기준의 세대를 더 큰 번호로 나중에 낼 수 있기 때문이다(설계 결정 26 · 50).
- 통계 잡은 모두 tasklet 이고, 큰 테이블은 `forEachKeysetPage`(ID 키셋, 쪽마다 `em.clear()`)로 읽는다. JDBC 흘려 읽기와 문자열 SQL 은 구조 검사에 걸린다. 그 도구는 ID 로만 넘기므로 이 계획은 (받은 시각, ID) 키셋 조회를 저장소에 따로 둔다.

## 이름표 (이 계획이 정한 것. Task 1 에서 사전에 먼저 등록한다)

설계 문서의 "랭킹 테이블"은 코드에서 `ranking` 이라 부르지 않는다. 사전의 랭킹은 공식 국가별 순위표이고 `player_ranking` 테이블이 이미 있다.

| 설계 문서의 말 | 영문 | 쓰는 이름 |
|---|---|---|
| 백분위 | percentile | `PlayerPercentile…`, 패키지 하위 `percentile` |
| 랭킹 테이블 | (백분위) 값 | `PlayerPercentileValueEntity`, 테이블 `player_percentile_value` |
| 옮기기 | sync (동기화) | `PlayerPercentileValueSyncer` |
| 옮긴 지점 | checkpoint (체크포인트) | `PlayerPercentileCheckpointEntity`, 테이블 `player_percentile_checkpoint` |
| 다시 세기 | recount | `PlayerPercentileRecounter` |
| 분포 | distribution | `PlayerPercentileDistributionEntity`, 테이블 `player_percentile_distribution` |
| 세대 | generation | `PlayerPercentileGenerationEntity`, 테이블 `player_percentile_generation` |
| 기준 시각 | reference_at | `referenceAt` |
| 창 | window | `trophyWindowDays`, `rankedWindowHours` |
| 지표 | metric | `PlayerPercentileMetric { TROPHY, RANKED, BRAWLER_TROPHY }` |
| 빈 계정 | empty account | `PlayerEmptyAccountPolicy` |
| 경쟁전 참가 | ranked participation | `RankedParticipationPolicy` |
| 시즌 기록 · 처음 보인 때 | ranked season · first_seen_at | `PlayerPercentileRankedSeasonEntity`, 테이블 `player_percentile_ranked_season` |
| 트로피 묶음 | brawler trophies | 열 `brawler_trophies`(jsonb, `Map<Long, Int>`) |
| 분포의 묶음 | counts | 열 `counts`(jsonb, `Map<Int, Long>`) |

## Global Constraints

- statistics 의 코드는 brawlstars 의 테이블을 **읽기만** 한다. `infrastructure.db.core.brawlstars.*` 의 저장소에서 `find…` 가 아닌 메서드를, 엔티티에서 `void` 메서드를 부르지 않는다. 풀 테이블은 읽지도 않는다.
- 쓰기는 JPA 저장소로만 한다. `org.springframework.jdbc` import, `createNativeQuery(`, `nativeQuery = true`, QueryDSL update·delete·insert 를 쓰지 않는다. `ProductionPinnedViolations.kt` 에 줄을 더하지 않는다. 재서 모자라면 목록에 더할지를 사용자에게 묻는다(설계 3.11).
- DB 전용 문장(`on conflict`, `merge`)과 DB 전용 함수(JSON 함수 포함) · 배열 타입을 쓰지 않는다. 테스트 DB 는 H2 다. jsonb 열은 `@JdbcTypeCode(SqlTypes.JSON)` 으로 매핑해 앱이 객체로 읽고 쓴다(설계 결정 55).
- 패키지: core-batch 는 `com.imstargg.batch.statistics.{job|implement|domain}.percentile`, db-core 는 `com.imstargg.infrastructure.db.core.statistics.percentile`, core-enum 은 `com.imstargg.core.enums`(하위 패키지 없이). `domain` 은 Kotlin · JDK 표준 라이브러리, core-enum, `support:datetime`, 같은 앱의 `domain` 만 import 한다.
- 새 테이블 · 열 · 인덱스 이름에 `stats_` 머리글을 쓰지 않는다. 날짜 파티션을 쓰지 않는다.
- 엔티티는 `BaseTimeEntity` 를 잇고 `@Table(name = …)` 을 둔다. `schema.sql` 의 기본 키 아닌 인덱스는 `@Table` 에도 적는다. DDL 은 `schema.sql` 과 `db/migration/V{yyMMdd}__….sql` 둘 다에 멱등하게 적고, 머리에 `적용 시점` · `영향` · `롤백` · `멱등` 주석을 둔다.
- 설계가 고정한 값: 분모 하한 **1,000**, 표기는 **반올림 · 소수 둘째 자리 · 최소 0.01 · 최대 100**, 트로피 창 **7일**, 경쟁전 창은 시즌 나이(시간 단위로 올림) ÷ **4** 를 올림해 **1~24시간**, 창은 `(referenceAt − 창, referenceAt]`, 현재 시즌은 기준 시각에서 거슬러 **24시간** 안의 줄에서 가장 큰 시즌 ID, 옮기기의 여유 **10분**, 구간 폭 **1**.
- 테스트: 한글 백틱 이름(마침표 `.` 를 넣지 않는다), `sut`, `// given / when / then`, AssertJ. 테스트 클래스에 `@Tag("context")` 를 달지 않는다. 시간은 `Clock.fixed` 또는 `@MockkBean Clock`.
- 인자 셋 이상인 호출은 이름 붙인 인자. 로거는 `private val log = KotlinLogging.logger {}`. 한 파일에 클래스 하나.
- Gradle 은 `imstargg-backend` 에서 한 번에 하나만 돌린다. 모든 명령 앞에 `env -u SPRING_PROFILES_ACTIVE`. 커밋 전 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`.
- 커밋: Conventional Commits, 한글 `…한다`. 메시지 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. amend · push 하지 않는다. 커밋 시각 규칙을 계속 쓰는지는 실행 전에 사용자에게 확인한다.
- 운영 DDL 적용, 배포, `values.yaml` 에 CronJob 을 더하는 커밋은 **사람 단계**다. 이 계획의 커밋은 `imstargg-deploy` 를 고치지 않는다(새 이미지가 반영되기 전에 CronJob 이 생기면 옛 이미지로 뜬다).

## Review Focus

1. 같은 실행의 옮기기가 방금 쓴 줄을 다시 세기가 옛 값으로 읽을 때 — 다시 세기는 프로젝션으로 읽어 옮긴 값을 본다(Task 8 의 잡 테스트).
2. 스냅샷 수집이 멈춰 기준 시각이 머무는 동안 실행이 이어질 때 — 세대는 실행마다 새 번호로 나고, 기준 시각이 같아도 부딪히지 않는다(Task 6·8).
3. 수동 실행과 정기 실행이 겹칠 때 — 겹치지 않게 하는 것은 운영 절차다(Task 10 의 운영 문서). 체크포인트의 낙관락은 지점을 늦게 올리려는 쪽을 실패시켜 겹침을 알릴 뿐이고, 진 실행이 커밋한 값 줄과 세는 도중의 중복은 막지 못한다(Task 3·8). 옛 기준의 세대가 큰 번호로 나중에 나도 읽는 쪽은 기준 시각으로 가장 새 세대를 고른다(Task 6·8).
4. 스냅샷이 404 로 바뀐 계정 — 값은 남아 있어도 어느 지표에도 세지 않는다(Task 3·4).
5. 창 안에 줄이 하나도 없거나 분모가 1,000 에 못 미칠 때 — 세대는 나고(분모 0), 백분위는 내지 않는다(Task 1·7).

---

## 1부 — 관문 앞: 비용이 달린 것을 만들고 잰다

### Task 1: core-enum — 판정 규칙과 백분위 계산

**Files:**
- Modify: `docs/superglossary/glossary.md`
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/PlayerPercentileMetric.kt`
- Create: `…/core/enums/PlayerEmptyAccountPolicy.kt`
- Create: `…/core/enums/RankedParticipationPolicy.kt`
- Create: `…/core/enums/PlayerPercentile.kt`
- Create: `…/core/enums/RankedPercentileWindow.kt`
- Test: `imstargg-backend/core/core-enum/src/test/kotlin/com/imstargg/core/enums/` 아래 `PlayerEmptyAccountPolicyTest.kt`, `RankedParticipationPolicyTest.kt`, `PlayerPercentileTest.kt`, `RankedPercentileWindowTest.kt`

**Interfaces:**
- Produces:
  ```kotlin
  enum class PlayerPercentileMetric { TROPHY, RANKED, BRAWLER_TROPHY }
  object PlayerEmptyAccountPolicy {
      fun isEmpty(trophies: Int, highestTrophies: Int, expLevel: Int, brawlerCount: Int,
                  victories3vs3: Int, victoriesSolo: Int, victoriesDuo: Int): Boolean
  }
  object RankedParticipationPolicy {
      val START_ELO_BY_RANK: Map<Int, Int>   // 랭크 번호(RankedRank.value) → 그 랭크의 시작 점수. 1 → 0, 2 → 250, 3 → 500, 4 → 750, 5 → 1000, 6 → 1250, 7 → 1500,
                                             // 8 → 2000, 9 → 2500, 10 → 3000, 11 → 3500, 12 → 4000, 13 → 4500, 14 → 5000, 15 → 5500, 16 → 6000, 17 → 6750, 18 → 7500, 19 → 8250
      fun isParticipant(rankedSeasonId: Int, currentRankedSeasonId: Int, rankedRank: Int, rankedElo: Int, highestSeasonRankedElo: Int): Boolean
  }
  object PlayerPercentile {
      const val MIN_DENOMINATOR: Long = 1_000
      fun of(atOrAboveCount: Long, denominator: Long): BigDecimal?      // 표기 값. 분모가 하한 미만이면 null
      fun rawOf(atOrAboveCount: Long, denominator: Long): BigDecimal?   // 소수 넷째 자리까지, 그 아래는 버린다(RoundingMode.DOWN, scale 4. 요약 로그용). 분모 0 이면 null
  }
  object RankedPercentileWindow {
      fun hours(seasonAgeHours: Long?, divisor: Int, capHours: Int): Int   // seasonAgeHours 는 시간 단위로 올린 시즌 나이. null(처음 보인 때를 모름)이면 capHours
  }
  ```

경쟁전 참가는 "그 계정의 랭크의 시작 점수이면서 시즌 최고와 같다"가 아닌 것이다. 다른 랭크의 시작 점수와 견주지 않는다.
- `START_ELO_BY_RANK` 의 짝은 **잠정**이다. 탐침에서 본 19개 값을 랭크 1~19 에 차례로 짝지었고, 확인한 것은 설계 A.2 의 한 예(랭크 15 → 5500)뿐이다. 1단계 스냅샷의 랭크와 점수로 짝을 확인한 뒤 고정한다(설계 4장의 4).
- 표에 없는 랭크(20 마스터 II, 21 마스터 III, 22 프로처럼 시작 점수를 모르는 랭크)는 지금처럼 참가로 본다. 1단계는 화면에 내지 않으므로 요약 로그에만 닿는다.
- 랭크 번호는 `RankedRank.of` 로 맞춰 본다(1 미만은 브론즈 I). 값이 비어 0 으로 넘어온 랭크가 "모르는 랭크"로 참가에 들지 않게 하려는 것이다.
- 이 규칙의 한계 둘은 설계 결정 11 에 적었다. 시작 점수를 모르는 랭크의 쉬는 계정이 참가로 들고, 승급해 그 랭크의 시작 점수에 딱 멈춘 참가자는 미참가로 빠진다.

- [ ] **Step 1: 용어를 사전에 등록한다** — `/superglossary:glossary` 스킬로 한다.

| 한글 | 영문 | 설명 |
|---|---|---|
| 백분위 | percentile | 표본 안에서 값이 같거나 높은 계정의 몫(상위 N%) |
| 지표 | metric | 백분위를 내는 값의 종류(총 트로피, 경쟁전, 브롤러 트로피) |
| 세대 | generation | 한 번의 다시 세기가 낸 분포 한 벌 |
| 다시 세기 | recount | 창 안의 줄을 통째로 읽어 분포를 새로 냄. 패치 통계의 재집계(rebuild)와 구분한다 |
| 빈 계정 | empty account | 만들기만 하고 한 판도 하지 않은 계정. 문서 자리의 비움(empty)과 구분한다 |
| 참가 | participation | 이번 경쟁전 시즌에 한 판 이상 함 |
| 기준 시각 | reference | 분포가 세어진 기준 일시(reference_at). 기준값(baseline)과 구분한다 |
| 처음 봄 | first seen | 값을 처음 본 일시(first_seen_at) |

이미 있는 줄은 설명을 넓힌다: 창(window)에 "백분위의 표본을 가르는 받은 시각의 범위", 동기화(sync)에 "스냅샷을 백분위 값 테이블로 옮기는 일", 체크포인트에 "백분위의 옮기기가 스냅샷을 어디까지 옮겼는지".

- [ ] **Step 2: 실패하는 테스트를 쓴다**

```kotlin
class PlayerEmptyAccountPolicyTest {
    @Test fun `트로피 0 최고 0 레벨 1 브롤러 1 승리 0 이면 빈 계정이다`()
    @ParameterizedTest fun `하나라도 다르면 빈 계정이 아니다`()   // 트로피 1 / 최고 1 / 레벨 2 / 브롤러 2 / 3대3 승리 1 / 솔로 1 / 듀오 1
}
class RankedParticipationPolicyTest {
    // 인자 차례: (시즌 ID, 현재 시즌 ID, 랭크, 점수, 시즌 최고)
    @Test fun `현재 시즌이고 점수가 그 랭크의 시작 점수가 아니면 참가다`()         // (51, 51, 13, 4512, 4600) → true
    @Test fun `시작 점수여도 시즌 최고가 더 높으면 참가다`()                    // (51, 51, 13, 4500, 4700) → true
    @Test fun `그 랭크의 시작 점수이고 시즌 최고와 같으면 참가가 아니다`()         // (51, 51, 13, 4500, 4500) → false, (51, 51, 1, 0, 0) → false
    @Test fun `승급해 그 랭크의 시작 점수에 멈춘 참가자는 미참가로 본다`()       // (51, 51, 14, 5000, 5000) → false. 알려진 한계를 고정한다
    @Test fun `시작 점수를 모르는 랭크는 참가로 본다`()                        // (51, 51, 20, 9100, 9100) → true, (51, 51, 22, 9500, 9500) → true
    @Test fun `랭크가 0 이면 브론즈 I 로 본다`()                              // (51, 51, 0, 0, 0) → false
    @Test fun `지난 시즌의 계정은 참가가 아니다`()                            // (50, 51, 13, 4512, 4600) → false
    @Test fun `시즌 ID 0 은 참가가 아니다`()                                // (0, 51, 0, 0, 0) → false
}
class PlayerPercentileTest {
    @Test fun `반올림해 소수 둘째 자리까지 낸다`()     // (167_929, 200_000) → 83.96, (167_930, 200_000) → 83.97
    @Test fun `가장 작은 값은 0점01 이다`()          // (1, 3_000_000) → 0.01
    @Test fun `표본 최댓값보다 높은 점수도 0점01 이다`()   // (0, 3_000) → 0.01. 같거나 높은 계정이 없다
    @Test fun `전부면 100 이다`()                  // (2_000, 2_000) → 100.00 과 compareTo 로 같다
    @Test fun `분모가 1000 미만이면 내지 않는다`()    // (10, 999) → null, (10, 1_000) → 1.00
    @Test fun `반올림 전 값은 소수 넷째 자리다`()      // rawOf(167_929, 200_000) → 83.9645
    @Test fun `반올림 전 값은 넷째 자리 아래를 버린다`()   // rawOf(1, 3_000) → 0.0333, rawOf(2, 3_000) → 0.0666. 나눠떨어지지 않아도 던지지 않는다
    @Test fun `분모가 0 이면 반올림 전 값도 없다`()
}
class RankedPercentileWindowTest {
    @ParameterizedTest fun `시즌 나이를 4 로 나눠 올림하고 1 에서 24 사이로 둔다`()
    // (나이 0 → 1), (4 → 1), (5 → 2), (12 → 3), (24 → 6), (48 → 12), (96 → 24), (1000 → 24)   divisor=4, capHours=24
    @Test fun `처음 보인 때를 모르면 상한이다`()      // (null, 4, 24) → 24
}
```

- [ ] **Step 3: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test --tests '*PlayerEmptyAccountPolicyTest*' --tests '*RankedParticipationPolicyTest*' --tests '*PlayerPercentileTest*' --tests '*RankedPercentileWindowTest*'`. Expected: FAIL (컴파일 오류)

- [ ] **Step 4: 구현한다** — 백분위는 `BigDecimal(atOrAboveCount) × 100 ÷ denominator` 를 scale 2 · `RoundingMode.HALF_UP` 으로 자른다. 반올림 전 값은 같은 식을 scale 4 · `RoundingMode.DOWN` 으로 자른다. 나눗셈에는 늘 scale 과 자르는 방식을 준다(주지 않으면 1/3,000 처럼 나눠떨어지지 않는 분모에서 `ArithmeticException` 이 난다). `Double` 로 셈하지 않는다(경계가 뒤집힌다). 0.01 에 못 미치면 0.01 이다.

- [ ] **Step 5: 통과를 확인한다** — 같은 명령. Expected: PASS

- [ ] **Step 6: 커밋한다**

```bash
git add docs/superglossary/glossary.md imstargg-backend/core/core-enum
git commit -m "feat(core-enum): 빈 계정 · 경쟁전 참가 판정과 백분위 계산을 더한다"
```

---

### Task 2: db-core — 백분위 값 테이블 · 체크포인트 · 키셋 조회

**Files:**
- Create: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/percentile/` 아래
  `PlayerPercentileValueEntity.kt`, `PlayerPercentileCheckpointEntity.kt`, `PlayerPercentileValueRow.kt`
- Create: `…/statistics/percentile/repository/` 아래 `PlayerPercentileValueJpaRepository.kt`, `PlayerPercentileValueJpaRepositoryCustom.kt`, `PlayerPercentileValueJpaRepositoryCustomImpl.kt`, `PlayerPercentileCheckpointJpaRepository.kt`
- Modify: `…/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepository.kt` (Custom 을 잇게)
- Create: `…/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepositoryCustom.kt`, `CollectionPlayerSnapshotJpaRepositoryCustomImpl.kt`
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261212__create_player_percentile_value.sql` (날짜는 쓰는 날로)
- Modify: `imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql`
- Create: `…/db-core/src/testFixtures/kotlin/com/imstargg/infrastructure/db/core/test/fixture/PlayerPercentileValueEntityFixture.kt`
- Test: `…/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/percentile/` 아래 `repository/PlayerPercentileValueJpaRepositoryTest.kt`, `repository/PlayerPercentileCheckpointJpaRepositoryTest.kt`
- Test: `…/db/core/brawlstars/collection/repository/CollectionPlayerSnapshotJpaRepositoryCustomTest.kt`

**Interfaces:**
- Consumes: 계획 A 의 `CollectionPlayerSnapshotEntity`, `CollectionPlayerSnapshotResult`
- Produces:
  ```kotlin
  @Entity @Table(name = "player_percentile_value",
      indexes = [Index(name = "ix_player_percentile_value__received_at", columnList = "received_at, collection_player_id")])
  class PlayerPercentileValueEntity : BaseTimeEntity(), Persistable<Long> {
      val collectionPlayerId: Long                    // @Id, 직접 넣는다
      var receivedAt: Instant; var result: CollectionPlayerSnapshotResult      // protected set
      var trophies: Int?; var highestTrophies: Int?; var expLevel: Int?; var brawlerCount: Int?
      var victories3vs3: Int?; var victoriesSolo: Int?; var victoriesDuo: Int?
      var rankedSeasonId: Int?; var rankedRank: Int?; var rankedElo: Int?; var highestSeasonRankedElo: Int?
      var brawlerTrophies: Map<Long, Int>?            // @JdbcTypeCode(SqlTypes.JSON), 열은 jsonb. 가진 브롤러만 키가 있고 가진 채 0 은 0 이다
      fun update(values: PlayerPercentileValueRow)
      companion object { fun from(values: PlayerPercentileValueRow): PlayerPercentileValueEntity }
  }
  data class PlayerPercentileValueRow(/* 위 필드 15개(키 collectionPlayerId 포함)를 같은 이름으로. 엔티티가 아니다 */)
  interface PlayerPercentileValueJpaRepository : JpaRepository<PlayerPercentileValueEntity, Long>, PlayerPercentileValueJpaRepositoryCustom
  interface PlayerPercentileValueJpaRepositoryCustom {
      // received_at >= receivedAt 이고 (received_at > receivedAt 이거나 id > collectionPlayerId) 인 줄을 (received_at, id) 순으로
      fun findAllRowsAfter(receivedAt: Instant, collectionPlayerId: Long, limit: Long): List<PlayerPercentileValueRow>
  }
  interface CollectionPlayerSnapshotJpaRepositoryCustom {
      fun findAllAfter(receivedAt: Instant, collectionPlayerId: Long, limit: Long): List<CollectionPlayerSnapshotEntity>   // 같은 조건과 순서
  }
  @Entity @Table(name = "player_percentile_checkpoint")
  class PlayerPercentileCheckpointEntity : BaseTimeEntity(), Persistable<Long> {
      val checkpointId: Long = SINGLETON_ID           // @Id @Column(name = "player_percentile_checkpoint_id"), 늘 1
      var syncedReceivedAt: Instant?; var runCount: Long   // protected set
      @Version val version: Long = 0
      fun advance(syncedReceivedAt: Instant?)         // runCount 를 1 올린다. 지점이 그대로여도 줄이 바뀐다
      companion object { const val SINGLETON_ID: Long = 1L }
  }
  ```

엔티티의 열마다 `@Column(name = …)` 을 밝힌다(리포의 관례. 계획 A 의 엔티티도 그렇다). 이름 규칙에 맡기면 `victories3vs3` 가 `victories_3vs3` 이 되지 않고, `checkpointId` 는 `player_percentile_checkpoint_id` 가 되지 않는다. H2 는 `ddl-auto: create` 라 어긋나도 테스트가 통과하므로 Task 10 의 PostgreSQL 검사가 본다. `result` 는 `@Enumerated(EnumType.STRING)` 이다.

**키셋 조건**: `received_at >= t and (received_at > t or id > i)` 로 쓴다(QueryDSL 로 쓸 수 있다). `received_at > t or (received_at = t and id > i)` 로 쓰면 PostgreSQL 이 `(received_at, id)` 인덱스의 범위로 시작하지 못해, 쪽이 뒤로 갈수록 인덱스 앞부분을 다시 훑는다(임시 PostgreSQL 18.3, 200만 줄의 가운데 쪽에서 1.1초 · 버퍼 121만 대 2.4ms · 버퍼 5천). 두 조회 모두 같다. Task 5 가 실행 계획으로 확인한다.

트로피 묶음은 JSON 객체 하나다(`{"16000000": 512, "16000001": 0}`). 갖지 않은 브롤러는 키가 없다.

`findAllRowsAfter` 는 QueryDSL `Projections.constructor(PlayerPercentileValueRow::class.java, …)` 로 낸다. 엔티티를 영속성 컨텍스트에 올리지 않는다. JSON 열이 프로젝션에서 `Map<Long, Int>` 로 오는지를 Step 1 의 테스트가 본다. 오지 않으면 그 열만 문자열로 받아 저장소 구현 안에서 Jackson 2 로 푼다(`PlayerPercentileValueRow` 의 모양은 그대로 둔다).

DDL (마이그레이션과 `schema.sql` 에 같은 문장):

```sql
-- player_percentile_value table
-- 백분위에 쓰는 값. 수집 대상 플레이어마다 한 줄이고 키는 stats_player 의 ID 다. 지우지 않는다.
create table if not exists player_percentile_value
(
    collection_player_id      bigint primary key,
    received_at               timestamptz not null,
    result                    varchar(25) not null,
    trophies                  int, highest_trophies int, exp_level int, brawler_count int,
    victories_3vs3            int, victories_solo   int, victories_duo int,
    ranked_season_id          int, ranked_rank      int, ranked_elo    int, highest_season_ranked_elo int,
    brawler_trophies          jsonb,
    created_at                timestamptz not null default now(),
    updated_at                timestamptz not null default now()
);
create index if not exists ix_player_percentile_value__received_at
    on player_percentile_value (received_at, collection_player_id);

-- player_percentile_checkpoint table
create table if not exists player_percentile_checkpoint
(
    player_percentile_checkpoint_id bigint primary key,
    synced_received_at timestamptz,
    run_count          bigint not null,
    version            bigint not null,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now()
);
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileValueJpaRepositoryTest(private val sut: PlayerPercentileValueJpaRepository, …) : DbCoreContextTest() {
    @Test fun `키를 직접 넣은 줄을 저장하고 같은 값으로 읽는다`()
    @Test fun `브롤러 110개의 트로피를 넣고 같은 값으로 읽는다`()
    @Test fun `가진 채 0 인 브롤러와 갖지 않은 브롤러가 갈린다`()   // {16000000 to 0} 을 읽으면 키가 있고 값이 0, 16000001 은 키가 없다
    @Test fun `쪽으로 읽은 줄의 트로피 묶음이 저장한 값과 같다`()    // findAllRowsAfter 의 brawlerTrophies
    @Test fun `받은 시각과 ID 순으로 다음 쪽을 준다`()              // 같은 받은 시각의 줄 셋 + 늦은 줄 둘, limit 2 로 끝까지 → 빠짐 · 겹침 없이 다섯
    @Test fun `시작 시각과 같고 ID 가 시작 ID 이하인 줄은 주지 않는다`()   // (t, 5) 에서 시작하면 (t, 3) · (t, 5) 는 없고 (t, 7) 은 있다
    @Test fun `시작 시각과 같은 줄도 든다`()                      // findAllRowsAfter(t, 0, …) 에 received_at == t 인 줄이 있다
    @Test fun `쪽으로 읽은 줄은 영속성 컨텍스트에 남지 않는다`()     // 읽은 뒤 entityManager.contains 가 아닌, 세션의 엔티티 수가 0
}
class PlayerPercentileCheckpointJpaRepositoryTest(…) : DbCoreContextTest() {
    @Test fun `지점이 그대로여도 올릴 때마다 줄이 바뀐다`()          // advance(같은 값) 두 번 → runCount 2, version 2
    @Test fun `같은 버전을 둘이 올리면 뒤의 것이 실패한다`()         // ObjectOptimisticLockingFailureException
}
class CollectionPlayerSnapshotJpaRepositoryCustomTest(…) : DbCoreContextTest() {
    @Test fun `받은 시각과 ID 순으로 다음 쪽을 준다`()
    @Test fun `시작 시각과 같고 ID 가 시작 ID 이하인 줄은 주지 않는다`()
    @Test fun `없는 태그로 표시된 줄도 준다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*PlayerPercentile*' --tests '*CollectionPlayerSnapshotJpaRepositoryCustomTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다** — 키를 직접 넣는 엔티티는 계획 A 의 Task 2 와 같은 `Persistable` 모양이다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `:architecture-test:test` PASS. 로컬 PostgreSQL(`imstargg-postgresql`)에 마이그레이션을 두 번 이어 돌려 멱등을 본다.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 백분위 값 테이블과 체크포인트를 더한다"
```

---

### Task 3: core-batch — 옮기기

**Files:**
- Create: `imstargg-backend/core/core-batch/src/main/kotlin/com/imstargg/batch/statistics/implement/percentile/` 아래
  `PlayerPercentileProperties.kt`, `PlayerPercentileValueMapper.kt`, `PlayerPercentileValueSyncer.kt`, `PlayerPercentileSyncResult.kt`
- Modify: `imstargg-backend/core/core-batch/src/main/resources/application.yml`
- Test: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/implement/percentile/` 아래 `PlayerPercentileValueMapperTest.kt`, `PlayerPercentileValueSyncerTest.kt`

**Interfaces:**
- Consumes: Task 2 의 저장소 · 엔티티, 계획 A 의 `CollectionPlayerSnapshotEntity.brawlers`, 지금 있는 `JpaBatchTransactionRunner.run { em, qf -> }`
- Produces:
  ```kotlin
  @ConfigurationProperties(prefix = "app.statistics.player-percentile")
  data class PlayerPercentileProperties(
      val syncMargin: Duration = Duration.ofMinutes(10), val syncPageSize: Long = 1_000,
      val trophyWindowDays: Int = 7, val rankedWindowDivisor: Int = 4, val rankedWindowCapHours: Int = 24,   // trophyWindowDays 는 1..7
      val recountPageSize: Long = 5_000, val keepGenerations: Int = 48,
  )
  object PlayerPercentileValueMapper {
      fun toRow(snapshot: CollectionPlayerSnapshotEntity): PlayerPercentileValueRow
      // 값 열은 snapshot.profile?.trophies 처럼 프로필에서 같은 이름으로. 트로피 묶음은 snapshot.brawlers 의 brawlerBrawlStarsId → trophies.
      // brawlerCount 는 brawlers 의 원소 수. profile · brawlers 가 null 이면 그 열은 null
  }
  @Component class PlayerPercentileValueSyncer(…) {
      fun sync(syncFrom: Instant?, overwrite: Boolean): PlayerPercentileSyncResult   // @Transactional 을 걸지 않는다
  }
  data class PlayerPercentileSyncResult(
      val readCount: Long, val insertedCount: Long, val updatedCount: Long, val skippedCount: Long,
      val foundCount: Long, val notFoundCount: Long, val emptyAccountCount: Long,   // 셋 다 쓴 줄(넣은 줄 + 고친 줄)에서만 센다. 빈 계정은 FOUND 줄에서만 가린다
      val brawlerCountSum: Long,                                                     // 쓴 FOUND 줄의 보유 브롤러 수 합. 평균은 ÷ foundCount
      val previousSyncedReceivedAt: Instant?, val syncedReceivedAt: Instant?, val elapsedMillis: Long,
  )
  ```

`sync` 의 차례(설계 3.5 의 옮기기):
1. 체크포인트를 읽는다. 없으면 `syncedReceivedAt = null` 인 줄을 넣는다. 읽은 인스턴스를 끝까지 들고 있는다.
2. 시작 시각은 `syncFrom` 이 있으면 그것, 없으면 `syncedReceivedAt - syncMargin`, 지점이 없으면 `Instant.EPOCH` 다. 지점보다 늦은 `syncFrom` 은 잡 인자 검사가 먼저 거절한다(Task 8).
3. `findAllAfter(시작 시각, 0, syncPageSize)` 부터 쪽마다, `JpaBatchTransactionRunner` 의 트랜잭션 하나에서:
   - **스냅샷 조회(`findAllAfter`)도 이 트랜잭션 안에서 부른다.** 배치 스텝 안에는 스텝 동안 살아 있는 영속성 컨텍스트가 있어, 트랜잭션 밖에서 읽으면 브롤러 묶음이 든 스냅샷 엔티티가 끝까지 쌓인다. 첫 실행은 워커가 며칠 동안 받은 것(하루 약 43만 줄)을 모두 옮긴다. `sync` 와 그것을 부르는 쪽에 `@Transactional` 을 걸지 않는다.
   - 쪽의 ID 로 `findAllById` 를 한 번 불러 있는 줄을 얻는다.
   - 줄이 없으면 `from(row)` 를 모아 `saveAll` 한다.
   - 줄이 있으면: 값 테이블의 받은 시각이 스냅샷보다 **늦으면** 쓰지 않는다. **같으면** `overwrite` 일 때만 `update(row)` 한다. **이르면** `update(row)` 한다.
   - 쪽이 끝나면 `flush` 뒤 `clear` 한다. 다음 쪽의 시작 키는 이 쪽의 마지막 줄의 (받은 시각, ID)다.
4. 끝까지 읽은 뒤 체크포인트를 `advance(max(앞 지점, 읽은 줄의 가장 늦은 받은 시각))` 하고 `saveAndFlush` 한다. 읽은 줄이 없어도 한다(겹친 실행이 실패로 드러나게 하려는 것이다). `syncFrom` 으로 되돌린 실행도 지점을 앞 지점보다 이르게 내리지 않는다.
5. 버전 충돌(`ObjectOptimisticLockingFailureException`)은 잡지 않고 던진다. 스냅샷의 묶음을 해석하지 못해 난 예외도 던진다. 둘 다 지점이 나아가지 않는다. 버전 충돌은 겹침을 알릴 뿐이다. 진 실행이 앞서 커밋한 쪽의 값 줄은 그대로 남는다(겹침은 운영 절차로 막는다, Task 10).
6. 쪽을 읽다 묶음을 해석하지 못해 던질 때는, 그 쪽의 시작 키(받은 시각, ID)와 쪽 크기를 `log.error` 로 남긴 뒤 다시 던진다. 지점이 나아가지 않아 매시간 같은 쪽에서 멈추므로, 운영 문서의 진단 SQL(Task 10)이 이 키로 깨진 줄을 찾는다.

스냅샷이 `NOT_FOUND` 여도 옮긴다. 계획 A 의 `markNotFound` 는 앞서 받은 `profile` · `brawlers` 를 남기므로 그 값도 그대로 옮기고, 다시 세기가 결과로 거른다. 처음부터 없는 태그라 프로필이 없으면 값 열은 null 이다.

요약의 "옮긴 구성"은 실제로 쓴 줄(넣은 줄 + 고친 줄)에서만 센다. 여유 안에서 다시 읽고 건너뛴 줄은 세지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileValueMapperTest {
    @Test fun `스냅샷의 값을 같은 이름의 열로 옮긴다`()               // profile 의 값 10개
    @Test fun `브롤러 묶음에서 트로피만 뽑는다`()                  // {brawlerBrawlStarsId → trophies}, brawlerCount == 브롤러 수
    @Test fun `가진 채 0 인 브롤러가 0 으로 남는다`()
    @Test fun `값이 없는 스냅샷은 값 없이 결과만 옮긴다`()            // CollectionPlayerSnapshotEntity.notFound(…) → profile · brawlers null
    @Test fun `없는 태그로 바뀐 스냅샷은 남은 값과 결과를 옮긴다`()     // found 뒤 markNotFound → 값은 남고 result == NOT_FOUND
}
class PlayerPercentileValueSyncerTest(private val sut: PlayerPercentileValueSyncer, …) : CoreBatchContextTest() {
    @Test fun `지점이 없으면 처음부터 모두 옮긴다`()
    @Test fun `지점 뒤에 받은 줄만 넣거나 고친다`()                 // 한 ID 에 줄이 하나다
    @Test fun `여유 안의 줄을 다시 읽어도 결과가 같다`()             // 두 번 돌려 값 · count 가 같고 두 번째는 skippedCount 만 는다
    @Test fun `받은 시각이 같거나 늦은 줄은 덮지 않는다`()
    @Test fun `덮어쓰기로 되돌려 옮기면 받은 시각이 같은 줄을 고친다`()  // 값 테이블의 값을 테스트에서 틀어 둔 뒤 sync(EPOCH, overwrite=true) → 스냅샷 값으로
    @Test fun `덮어쓰기여도 받은 시각이 더 늦은 줄은 덮지 않는다`()
    @Test fun `여러 번 건너뛴 뒤에도 그 사이의 줄을 모두 옮긴다`()
    @Test fun `경계 앞뒤에 두 번 받아진 태그는 마지막 것이 남는다`()
    @Test fun `없는 태그로 바뀐 스냅샷을 옮기면 결과가 바뀐다`()
    @Test fun `묶음을 해석하지 못하면 던지고 지점이 나아가지 않는다`()   // 테스트에서만 네이티브 SQL 로 스냅샷 한 줄의 brawlers 를 깨진 모양(배열이 아닌 값)으로 바꾼다
    @Test fun `묶음을 해석하지 못하면 그 쪽의 시작 키와 쪽 크기를 남긴다`()   // ListAppender 로 error 줄에 받은 시각 · ID · 쪽 크기가 있다
    @Test fun `옮긴 줄이 없어도 체크포인트의 줄은 바뀐다`()          // runCount 가 1 는다
    @Test fun `그 사이 다른 실행이 체크포인트를 올렸으면 실패한다`()   // 스냅샷 저장소를 @SpykBean 으로 두고 첫 findAllAfter 가 불릴 때 새 트랜잭션으로 체크포인트를 advance → ObjectOptimisticLockingFailureException
    @Test fun `되돌려 옮겨도 지점은 뒤로 가지 않는다`()
    @Test fun `여러 쪽을 옮겨도 영속성 컨텍스트에 스냅샷이 쌓이지 않는다`()   // syncPageSize 를 2 로 둔 sut, 스냅샷 7줄. 스텝처럼 바깥 영속성 컨텍스트를 연 채 sync 한 뒤 그 컨텍스트의 엔티티 수가 0
    @Test fun `스냅샷 테이블과 풀 테이블은 바뀌지 않는다`()
    @Test fun `결과에 넣은 수 고친 수 건너뛴 수와 구성이 든다`()
    @Test fun `구성은 쓴 줄에서만 센다`()                         // 두 번째 sync 는 모두 건너뛰어 found · notFound · emptyAccount · brawlerCountSum 이 0
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileValueMapperTest*' --tests '*PlayerPercentileValueSyncerTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다** — `application.yml` 의 기본 구역에 `app.statistics.player-percentile` 의 키를 기본값 그대로 적는다(운영에서 바꿀 자리를 보이려는 것이다). 배치의 설정 클래스가 지금 등록되는 방식(`@ConfigurationPropertiesScan` 인지 `@EnableConfigurationProperties` 인지)을 보고 같은 방식으로 등록한다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `:architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 플레이어 스냅샷을 백분위 값 테이블로 옮긴다"
```

---

### Task 4: core-batch — 다시 세기의 읽기와 세기

**Files:**
- Create: `…/batch/statistics/domain/percentile/` 아래 `PlayerPercentileAccount.kt`, `PlayerPercentileCounter.kt`, `PlayerPercentileCounts.kt`, `PlayerPercentileDistribution.kt`
- Create: `…/batch/statistics/implement/percentile/PlayerPercentileValueReader.kt`
- Test: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/domain/percentile/` 아래 `PlayerPercentileCounterTest.kt`, `PlayerPercentileDistributionTest.kt`
- Test: `…/batch/statistics/implement/percentile/PlayerPercentileValueReaderTest.kt`

**Interfaces:**
- Consumes: Task 1 의 판정 규칙, Task 2 의 `findAllRowsAfter`
- Produces:
  ```kotlin
  class PlayerPercentileAccount(
      val receivedAt: Instant, val found: Boolean,
      val trophies: Int, val highestTrophies: Int, val expLevel: Int, val brawlerCount: Int,
      val victories3vs3: Int, val victoriesSolo: Int, val victoriesDuo: Int,
      val rankedSeasonId: Int, val rankedRank: Int, val rankedElo: Int, val highestSeasonRankedElo: Int,
      val trophiesByBrawlerId: Map<Long, Int>,
  )
  class PlayerPercentileCounter(private val referenceAt: Instant) {
      fun add(account: PlayerPercentileAccount)
      fun counts(): PlayerPercentileCounts
      companion object { const val MAX_TROPHY_WINDOW_DAYS = 7; const val MAX_RANKED_WINDOW_HOURS = 168 }
  }
  class PlayerPercentileCounts {
      val readCount: Long; val notFoundCount: Long; val emptyAccountCount: Long
      fun trophyDistribution(windowDays: Int): PlayerPercentileDistribution
      fun brawlerTrophyDistributions(windowDays: Int): Map<Long, PlayerPercentileDistribution>
      fun brawlerDenominators(windowDays: Int): Map<Long, Long>
      fun rankedSeasonCounts(withinHours: Int): Map<Int, Long>                                   // 시즌 ID 별 줄 수(빈 계정 제외)
      fun rankedDistribution(rankedSeasonId: Int, windowHours: Int): PlayerPercentileDistribution
      fun rankedNonParticipantCount(rankedSeasonId: Int, windowHours: Int): Long
  }
  class PlayerPercentileDistribution(val countsByValue: SortedMap<Int, Long>) {
      val denominator: Long
      fun atOrAboveCount(value: Int): Long
      fun valueAtTopPercent(percent: Double): Int?    // 분위수(요약 로그용). 분모 0 이면 null
  }
  @Component class PlayerPercentileValueReader(…) {
      fun read(from: Instant, consume: (PlayerPercentileAccount) -> Unit): Long   // 읽은 줄 수
  }
  ```

세는 규칙(설계 3.5 의 다시 세기):
- 창은 `(referenceAt − 창, referenceAt]` 다. 줄의 나이는 `referenceAt - receivedAt`(`Duration`)이다. 날 칸은 `나이 ÷ 24시간`, 시간 칸은 `나이 ÷ 1시간` 의 내림이고, 둘 다 나이에서 바로 낸다(시간 칸을 먼저 낸 뒤 나누지 않는다). 창 `N일`은 날 칸 `0..N-1`, 창 `N시간`은 시간 칸 `0..N-1` 이다.
- 받은 시각이 `referenceAt` 보다 늦은 줄(나이가 음수)은 세지 않는다. 겹친 실행이 아니면 생기지 않는다. 날 칸이 `MAX_TROPHY_WINDOW_DAYS`(7) 이상인 줄은 총 트로피 · 브롤러 트로피에서, 시간 칸이 `MAX_RANKED_WINDOW_HOURS`(168) 이상인 줄은 경쟁전에서 세지 않는다. 정확히 7일 전에 받은 줄은 창 밖이다. 이런 줄은 `readCount` 에만 든다.
- `found` 가 아닌 줄은 `notFoundCount` 에만 들고 어느 지표에도 세지 않는다. 빈 계정(`PlayerEmptyAccountPolicy`)은 `emptyAccountCount` 에만 든다.
- 총 트로피는 날 칸마다 값별로 센다. 브롤러 트로피도 가진 브롤러 · 날 칸마다 값별로 센다(트로피 창이 설정값이라 1~7일 어느 창으로도 낼 수 있어야 한다).
- 경쟁전은 **현재 시즌이 정해지기 전에** 센다. (시즌 ID, 시간 칸)마다 "점수가 그 랭크의 시작 점수이면서 시즌 최고와 같다"가 아닌 줄을 점수별로, 그런 줄은 미참가 수로 센다. 판정은 `RankedParticipationPolicy.isParticipant` 에 줄의 시즌 ID 를 현재 시즌 자리에도 넣어 부른다(시즌이 같은지는 합칠 때 가린다). 시즌 ID 0 은 미참가다. `rankedDistribution(seasonId, hours)` 가 그 시즌의 칸을 합친다.
- 값을 인덱스로 하는 늘어나는 `IntArray` 로 센다. `HashMap<Int, Int>` 에 칸마다 담으면 힙이 모자란다(경쟁전은 168칸 × 시즌 수다).

`PlayerPercentileValueReader.read` 는 `findAllRowsAfter(from, 0, recountPageSize)` 부터 마지막 줄의 (받은 시각, ID)로 넘기며 빈 쪽이 올 때까지 읽는다. 줄마다 `PlayerPercentileAccount` 로 넘긴다(트로피 묶음은 프로젝션이 `Map` 으로 준다. null 이면 빈 `Map`). null 인 정수 열은 0 으로 넘긴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileCounterTest {
    @Test fun `받은 시각이 창 안인 줄만 센다`()                     // 6일 23시간 전은 7일 창에 들고 7일 1시간 전은 들지 않는다
    @Test fun `정확히 7일 전에 받은 줄은 창 밖이다`()                // 나이 7일 → 총 트로피 · 브롤러 트로피 · 경쟁전(168시간) 어디에도 없고 던지지 않는다
    @Test fun `7일에 1초 모자란 줄은 창 안이다`()                    // 나이 7일 − 1초 → 날 칸 6, 시간 칸 167
    @Test fun `기준 시각에 받은 줄은 창 안이다`()                    // 나이 0 → 날 칸 0, 시간 칸 0
    @Test fun `기준 시각보다 늦게 받은 줄은 세지 않는다`()             // referenceAt + 1초 → 어느 지표에도 없다
    @Test fun `없는 태그와 빈 계정은 어느 지표에도 들지 않는다`()
    @Test fun `브롤러를 갖지 않은 계정은 그 브롤러의 분모에 들지 않는다`()
    @Test fun `가진 채 0 인 계정은 그 브롤러의 분모에 든다`()
    @Test fun `분포로 낸 같거나 높은 계정 수가 값 그대로 센 수와 같다`()   // 계정 200개를 난수(고정 시드)로 만들어 세 지표 모두 값마다 견준다
    @Test fun `창을 줄이면 그 안의 줄만 든다`()                     // trophyDistribution(1) · (3) · (7) 의 분모
    @Test fun `지난 시즌의 계정은 현재 시즌의 분포에 들지 않는다`()
    @Test fun `그 랭크의 시작 점수에 머문 계정은 미참가로 센다`()       // 랭크를 판정에 넘긴다
    @Test fun `시즌 ID 0 은 미참가다`()
    @Test fun `경쟁전의 창은 시간 칸으로 가른다`()                   // rankedDistribution(51, 1) · (6) · (24)
    @Test fun `셀 것이 없어도 분모 0 의 분포를 준다`()
}
class PlayerPercentileDistributionTest {
    @Test fun `이웃한 값은 세지 않고 같은 값은 센다`()                // {10→2, 11→3}: atOrAbove(11)=3, (10)=5, (12)=0
    @Test fun `분위수는 위에서부터 그 몫에 처음 닿는 값이다`()
}
class PlayerPercentileValueReaderTest(…) : CoreBatchContextTest() {
    @Test fun `시작 시각부터 받은 줄을 모두 한 번씩 준다`()           // 12줄, recountPageSize 를 5 로 둔 sut
    @Test fun `시작 시각보다 이른 줄은 주지 않는다`()
    @Test fun `값이 없는 줄은 0 과 빈 묶음으로 준다`()
    @Test fun `읽은 줄이 영속성 컨텍스트에 쌓이지 않는다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileCounterTest*' --tests '*PlayerPercentileDistributionTest*' --tests '*PlayerPercentileValueReaderTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `:architecture-test:test` PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 백분위 값 테이블을 창으로 읽어 값마다 센다"
```

---

### Task 5: 측정 — 옮기기에서 세대 쓰기까지 한 흐름의 비용 (관문)

**Files:**
- Modify: `imstargg-backend/core/core-batch/build.gradle.kts`
- Create: `imstargg-backend/core/core-batch/src/test/kotlin/com/imstargg/batch/statistics/measure/PlayerPercentileMeasureSeedDevelopTest.kt`
- Create: `…/batch/statistics/measure/PlayerPercentileMeasureDevelopTest.kt`
- Create: `imstargg-backend/core/core-batch/src/test/resources/measure/player-percentile-churn.sql`
- Create: `imstargg-backend/core/core-batch/src/test/resources/measure/player-percentile-measure-distribution.sql`
- Create: `imstargg-backend/docs/player-percentile-measure.md`

**Interfaces:**
- Consumes: Task 1 의 `PlayerPercentile.rawOf`, Task 2~4 의 실제 코드(엔티티, `PlayerPercentileValueSyncer`, `PlayerPercentileValueReader`, `PlayerPercentileCounter`), 계획 A 의 스냅샷 엔티티 · 브롤러 묶음의 타입 · `CollectionPlayerSnapshotEntityFixture`
- Produces: 잰 값의 표(`player-percentile-measure.md`). 뒤 태스크가 쓰는 코드는 없다.

두 테스트는 `@Tag("develop")` 이라 CI 에서 돌지 않는다. `@SpringBootTest(properties = […])` 로 측정용 PostgreSQL 을 가리킨다: `storage.datasource.core.driver-class-name=org.postgresql.Driver`, `storage.datasource.core.jdbc-url=jdbc:postgresql://localhost:15432/measure`, 사용자 · 비밀번호, `storage.datasource.core.data-source-properties.socketTimeout=600`, `spring.jpa.hibernate.ddl-auto=none`.

**운영의 한 실행을 한 흐름으로 잰다**: 옮기기 → 읽기 → 세기 → 세대 쓰기 · 앞 세대 정리 → 요약. 아직 없는 둘은 이렇게 대신한다.

- 세대 쓰기: 세대 · 분포의 엔티티는 Task 6 에 있어 여기서 쓸 수 없다. 측정 DB 에만 Task 6 의 분포 테이블과 같은 열 · 유일 인덱스의 대역 테이블(`player_percentile_measure_distribution`)을 둔다. 측정 테스트가 센 분포 묶음을 Jackson 2 로 JSON 문자열로 만들고, 그 줄(약 111줄)을 한 트랜잭션으로 넣은 뒤 앞 세대의 줄을 ID 로 읽어 ID 로 지운다(Task 8 의 정리와 같은 모양). 테스트 코드라 네이티브 SQL 로 쓴다. Hibernate 를 거치지 않으므로 Task 8 의 쓰기와 시간이 같지 않다. 운영에서는 요약 로그의 `다시 세기` 줄의 `elapsedMs` 로 본다.
- 요약: 요약 로그(Task 9)도 아직 없다. Task 9 가 낼 계산을 Task 4 의 `PlayerPercentileCounts` 와 Task 1 의 `rawOf` 로 해 본다. 트로피 창 1 · 3 · 7일의 분포와 브롤러 분모, 경쟁전 창 1 · 3 · 6 · 12 · 24 · 72 · 168시간의 분포, 분위수, 탐침 점수의 반올림 전 백분위다. 문자열까지 만들고 로그로 남기지 않는다.

- [ ] **Step 1: 측정용 JVM 을 운영 배치 파드와 같게 둔다**

`core-batch/build.gradle.kts` 에 더한다. 운영 core-batch 파드는 CPU 요청 200m · 한도 1000m, 메모리 한도 2Gi 다. 최대 힙은 2Gi 의 25% 인 512MiB 이고 SerialGC 다. JVM 이 보는 코어를 하나로 묶는다(한도 1000m 의 파드에서 JVM 은 코어 하나를 본다).

```kotlin
tasks.named<Test>("developTest") {
    maxHeapSize = "512m"
    jvmArgs("-XX:+UseSerialGC", "-XX:ActiveProcessorCount=1")
}
```

`ActiveProcessorCount` 는 JVM 이 보는 코어 수만 묶는다. 개발 기계의 한 코어는 운영 노드의 한 코어보다 빠를 수 있고, 요청이 200m 라 노드가 바쁠 때 운영 파드는 한 코어를 다 받지 못할 수 있다. 둘 다 재지 못한 것으로 적는다(Step 7).

- [ ] **Step 2: 측정용 PostgreSQL 을 따로 띄운다**

다른 세션과 `imstargg-postgresql` 을 건드리지 않게 이름과 포트를 따로 둔다. 자동 정리는 켠 채로 둔다(기본값).

```bash
docker run -d --name percentile-measure-pg -e POSTGRES_PASSWORD=measure -e POSTGRES_DB=measure -p 15432:5432 postgres:18.3
```

이어 계획 A 와 이 계획의 마이그레이션 두 파일, 그리고 `player-percentile-measure-distribution.sql`(대역 테이블. 측정 DB 에만 둔다)을 적용한다.

- [ ] **Step 3: 시드 테스트를 쓴다** (`PlayerPercentileMeasureSeedDevelopTest`)

- 값 테이블에 **1,099만 줄**을 넣는다. 트로피 묶음은 엔티티가 쓰는 JSON 그대로다. 계정마다 브롤러 60~110개, 트로피는 `(난수² × 3300)` 이고 9% 는 0, 총 트로피 0~150,000, 경쟁전은 30% 가 시즌 51 · 점수 0~12,000(랭크는 점수에 맞는 것), 나머지는 시즌 0. 3% 는 빈 계정, 2% 는 `NOT_FOUND`. 받은 시각은 Step 4 가 다시 적으므로 아무 값이나 둔다.
- 스냅샷 테이블에는 가장 늦은 **1.8만 줄**(한 시간치)과 그 앞 한 시간치 1.8만 줄을 넣는다. 브롤러 묶음은 아이템까지 채운 JSON 이다(엔티티로 넣는다).
- 대역 테이블에 앞 세대 한 벌(111줄)을 넣는다. 묶음의 크기는 총 트로피 값 15만 가지, 경쟁전 1.2만 가지, 브롤러마다 3,300 가지로 둔다. 한 흐름의 정리가 지울 것이다.
- 1만 줄씩 `saveAll` · `flush` · `clear` 한다.

- [ ] **Step 4: 고쳐 쓰기 SQL 을 쓴다** (`player-percentile-churn.sql`)

스냅샷 수집이 풀의 줄 수보다 많이 받은 뒤처럼 값 테이블을 4% 씩 32번 고쳐 쓴다. r번째(0~31)는 `collection_player_id % 25 = r % 25` 인 줄의 `trophies` 와 **트로피 묶음(`brawler_trophies`)**을 고치고 `received_at` 을 `기준 시각 - (31 - r)일` 안의 고른 시각으로 적는다. 묶음은 키 하나의 값을 바꾼다(`brawler_trophies || jsonb_build_object('16000000', r)`. 측정 SQL 이라 DB 함수를 쓴다). 순회가 고쳐 쓸 때처럼 묶음이 통째로 새로 적힌다. 끝나면 7일 창에 마지막 일곱 번의 줄(28%, 약 300만)이 들고, 그 줄이 본체 전체에 흩어져 있다. 스냅샷에 넣은 두 시간치는 그보다 늦은 시각으로 둔다. 문장 사이에 정리 명령을 넣지 않는다. 끝난 뒤 `pg_stat_user_tables` 의 `n_dead_tup`, `last_autovacuum`, `autovacuum_count` 와 `pg_relation_size` · `pg_indexes_size` 를 읽는 문장을 둔다.

**자동 정리가 실제로 돈 뒤에 잰다.** 설계 부록 A.10 의 앞선 측정은 자동 정리가 한 번도 돌지 않은 채였다. 고쳐 쓰기가 끝난 뒤 `autovacuum_count` 가 1 이상이 될 때까지 기다린다(1분마다 읽어 30분까지). 돌았으면 그때의 크기 · 죽은 줄과 함께 Step 5 를 잰다. 30분 안에 돌지 않으면 죽은 줄의 몫과 문턱(`autovacuum_vacuum_scale_factor`)을 적고 "돌지 않은 채 쟀다"고 밝힌 뒤 잰다.

- [ ] **Step 5: 측정 테스트를 쓴다** (`PlayerPercentileMeasureDevelopTest`)

재는 것마다 걸린 시간, 실행 앞뒤의 `pg_stat_database.blks_read` · `blks_hit` 차이, `Runtime` 의 최대 사용 힙(쪽마다 읽어 가장 큰 값)을 `log.info` 로 남긴다. Hibernate 의 `Statistics.prepareStatementCount` 로 SQL 수를 센다. 한 흐름은 단계마다의 시간과 합을 함께 남긴다.

테스트끼리 측정 DB 를 함께 쓰므로, **각 테스트는 준비(시간 밖)에서 자기 시작 상태를 만든다.** 앞 테스트가 그 1.8만 줄을 이미 옮겼으면 옮기기가 모두 건너뛰기 때문이다. 체크포인트 줄도 준비에서 지운다.

```kotlin
@Tag("develop") @SpringBootTest(properties = […])
class PlayerPercentileMeasureDevelopTest(…) {
    @Test fun `옮기기 1만8천 줄 - 모두 고쳐 쓰기`()        // 준비: 가장 늦은 한 시간치 스냅샷의 ID 에 해당하는 값 줄의 받은 시각을 하루 앞으로 되돌린다. sync(syncFrom = 한 시간 전, overwrite = false)
    @Test fun `옮기기 1만8천 줄 - 모두 넣기`()            // 준비: 그 ID 의 값 줄을 지운다(테스트에서만). 같은 sync
    @Test fun `한 흐름 - 7일 창 약 300만 줄`()           // 준비: 첫 테스트와 같다. sync → reader.read(referenceAt - 7일) · counter.add → counts() → 요약의 계산 → 분포 묶음을 JSON 으로(줄 수와 바이트 합도 남긴다) → 대역 테이블에 한 세대 쓰기 · 앞 세대 지우기. JSON 을 푸는 시간이 읽기에 들어 있다
    @Test fun `한 흐름 - 창에 풀 전체`()                 // 위와 같고 reader.read(EPOCH) (세는 쪽은 7일 창 그대로, 읽는 양만 전체)
    @Test fun `키셋 조회의 실행 계획`()                  // findAllRowsAfter · findAllAfter 가 낸 SQL 을 가운데 쪽의 키로 EXPLAIN (ANALYZE, BUFFERS) → Index Cond 에 received_at 이 있고 Sort 가 없다. 계획 전문을 남긴다
    @Test fun `읽는 차례 견줌 - ID 키셋에 받은 시각 조건`()  // 테스트 안의 QueryDSL 조회로 같은 300만 줄을 ID 순으로 읽어 시간과 읽은 쪽 수를 견준다
}
```

실행 계획은 Hibernate 가 실제로 낸 SQL 을 잡아(계획 A 의 db-core 테스트에 있는 `SelectCapturingStatementInspector` 같은 `StatementInspector`) 매개변수를 넣어 돌린다. 손으로 옮겨 적은 SQL 로 보지 않는다. `Index Cond` 가 없거나 `Sort` 가 있으면 그것이 결과다. Task 2 의 키셋 조건을 고친 뒤 다시 잰다.

- [ ] **Step 6: 돌린다**

```bash
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureSeedDevelopTest*'
docker exec -i percentile-measure-pg psql -U postgres -d measure < core/core-batch/src/test/resources/measure/player-percentile-churn.sql
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureDevelopTest*'
```

`OutOfMemoryError` 가 나면 그것이 결과다. 힙을 올려 다시 돌리지 않고 적는다.

- [ ] **Step 7: 잰 값을 문서에 적는다** (`player-percentile-measure.md`)

잰 날, 기계, PostgreSQL 판, JVM 인자, 줄 수, 테이블 · 인덱스 크기, 죽은 줄과 자동 정리가 돌았는지, 그리고 Step 5 의 여섯 줄마다 시간 · SQL 수 · 읽은 쪽 수 · 최대 힙을 표로 적는다. 한 흐름은 단계(옮기기, 읽기 · 세기, 요약, 세대 쓰기 · 정리)마다 나눠 적는다. 키셋 조회의 실행 계획을 붙인다. 재지 못한 것도 적는다: 운영의 디스크 속도, 전투 수집이 함께 도는 조건, 개발 기계의 한 코어와 운영 노드의 한 코어의 빠르기 차이(요청 200m 이라 노드가 바쁘면 한 코어를 다 받지 못한다), 세대 쓰기를 Hibernate 가 아닌 네이티브 SQL 의 대역 테이블로 잰 것. 값 테이블과 스냅샷 테이블의 한 줄 크기(`pg_column_size` 의 평균과 테이블 크기 ÷ 줄 수)도 함께 적는다. 설계 5장의 크기는 jsonb 로 이 모양을 잰 것이 아니다.

- [ ] **Step 8: 커밋한다**

```bash
git add imstargg-backend/core/core-batch imstargg-backend/docs/player-percentile-measure.md
git commit -m "test(core-batch): 백분위의 옮기기와 다시 세기 비용을 풀 크기로 잰다"
```

- [ ] **Step 9: 멈추고 사용자에게 보인다**

표를 그대로 보이고, 한 흐름(옮기기에서 세대 쓰기 · 정리 · 요약까지)이 5분을 넘는지와 힙이 모자랐는지를 한 줄로 말한다. 개발 기계의 코어가 운영보다 빠를 수 있다는 것도 함께 말한다. 넘거나 모자라면 물러서는 차례 셋을 보이고 사용자가 고르게 한다. **답을 받기 전에는 Task 6 을 시작하지 않는다.** 측정용 컨테이너는 사용자가 지우라고 할 때까지 둔다.

---

## 2부 — 관문 뒤 (물러서지 않거나 ①일 때만 그대로 유효)

### Task 6: db-core — 세대 · 분포 · 시즌 기록

**Files:**
- Create: `…/db/core/statistics/percentile/` 아래 `PlayerPercentileGenerationEntity.kt`, `PlayerPercentileDistributionEntity.kt`, `PlayerPercentileRankedSeasonEntity.kt`
- Create: `…/statistics/percentile/repository/` 아래 `PlayerPercentileGenerationJpaRepository.kt`, `PlayerPercentileDistributionJpaRepository.kt`, `PlayerPercentileDistributionId.kt`, `PlayerPercentileRankedSeasonJpaRepository.kt`
- Create: `…/db/migration/V261213__create_player_percentile_distribution.sql` (날짜는 쓰는 날로)
- Modify: `…/resources/schema.sql`
- Test: `…/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/percentile/` 아래 `repository/PlayerPercentileGenerationJpaRepositoryTest.kt`, `repository/PlayerPercentileRankedSeasonJpaRepositoryTest.kt`

**Interfaces:**
- Consumes: 없음(앞 태스크의 타입을 쓰지 않는다)
- Produces:
  ```kotlin
  @Entity @Table(name = "player_percentile_generation")
  class PlayerPercentileGenerationEntity(
      val referenceAt: Instant, val trophyWindowHours: Int,
      val rankedSeasonId: Int?, val rankedWindowHours: Int?,      // 현재 시즌이 없으면 둘 다 null
  ) : BaseTimeEntity() { val id: Long? }          // @Id @Column(name = "player_percentile_generation_id"), IDENTITY. 세대의 번호이고 기준 시각과 따로다
  @Entity @Table(name = "player_percentile_distribution", uniqueConstraints = [UniqueConstraint(
      name = "uk_player_percentile_distribution__1", columnNames = ["player_percentile_generation_id", "metric", "brawler_brawlstars_id"])])
  class PlayerPercentileDistributionEntity(
      val generationId: Long,                     // @Column(name = "player_percentile_generation_id")
      val metric: PlayerPercentileMetric,         // @Enumerated(EnumType.STRING) @Column(name = "metric")
      val brawlerBrawlStarsId: Long,              // @Column(name = "brawler_brawlstars_id"). 브롤러 지표가 아니면 0
      val denominator: Long, val counts: Map<Int, Long>,          // @JdbcTypeCode(SqlTypes.JSON), 열은 jsonb. 값 → 계정 수
  ) : BaseTimeEntity() { val id: Long? }          // @Id @Column(name = "player_percentile_distribution_id"), SEQUENCE player_percentile_distribution_seq, allocationSize 100
  @Entity @Table(name = "player_percentile_ranked_season")
  class PlayerPercentileRankedSeasonEntity(
      val rankedSeasonId: Int,                    // @Id @Column(name = "ranked_season_id"), 직접 넣는다(Persistable)
      val firstSeenAt: Instant?,                  // 기록이 하나도 없던 첫 실행에서 본 시즌은 null
  ) : BaseTimeEntity(), Persistable<Int>
  interface PlayerPercentileGenerationJpaRepository : JpaRepository<…, Long> {
      fun findTopByOrderByReferenceAtDescIdDesc(): PlayerPercentileGenerationEntity?               // 가장 새 세대
      fun findAllByOrderByReferenceAtDescIdDesc(): List<PlayerPercentileGenerationEntity>          // 남길 수가 작아(48) 통째로 읽는다
  }
  interface PlayerPercentileDistributionJpaRepository : JpaRepository<…, Long> {
      fun findAllByGenerationId(generationId: Long): List<PlayerPercentileDistributionEntity>
      fun findAllByGenerationIdIn(generationIds: Collection<Long>): List<PlayerPercentileDistributionId>   // ID 만 읽는다. 묶음(counts)을 읽지 않는다
      // 지울 때는 JpaRepository 의 deleteAllByIdInBatch(ids) 를 쓴다
  }
  interface PlayerPercentileDistributionId { val id: Long }
  interface PlayerPercentileRankedSeasonJpaRepository : JpaRepository<PlayerPercentileRankedSeasonEntity, Int>
  ```

엔티티의 열마다 `@Column(name = …)` 을 밝힌다(Task 2 와 같다). 이름 규칙에 맡기면 `generationId` 가 `generation_id`, `brawlerBrawlStarsId` 가 `brawler_brawl_stars_id` 가 되어 DDL 과 어긋난다. H2 에서는 드러나지 않으므로 Task 10 의 PostgreSQL 검사가 본다.

"다 쓰인 가장 새 세대"는 **기준 시각이 가장 늦은 세대**이고, 같으면 번호가 큰 것이다(`findTopByOrderByReferenceAtDescIdDesc()`). 번호로 고르지 않는다. 수동 실행과 정기 실행이 겹치면 옛 기준의 세대가 더 큰 번호로 나중에 날 수 있다. 세대 줄과 그 분포 줄을 **한 트랜잭션**으로 쓰므로 반쯤 쓰인 세대는 보이지 않는다.

앞 세대의 분포 줄은 엔티티로 올려 하나씩 지우는 파생 삭제(`deleteAllBy…`)로 지우지 않는다. 한 세대의 묶음이 수 MB 라 지울 세대의 JSON 을 메모리에 올리게 된다. ID 만 읽어(`findAllByGenerationIdIn`) `deleteAllByIdInBatch` 로 지운다.

DDL (마이그레이션과 `schema.sql` 에 같은 문장. Task 2 의 모양을 따른다):

```sql
-- player_percentile_generation table
-- 백분위 분포의 세대. 한 번의 다시 세기가 낸 한 벌이다. 가장 새 세대는 기준 시각이 가장 늦은 것(같으면 번호가 큰 것)이다.
create table if not exists player_percentile_generation
(
    player_percentile_generation_id bigint generated always as identity primary key,
    reference_at                    timestamptz not null,
    trophy_window_hours             int         not null,
    ranked_season_id                int         null,
    ranked_window_hours             int         null,
    created_at                      timestamptz not null default now(),
    updated_at                      timestamptz not null default now()
);

-- player_percentile_distribution table
-- 세대마다 지표 · 브롤러 한 줄. counts 는 값 → 계정 수의 JSON 객체다. 외래 키를 걸지 않는다.
create sequence if not exists player_percentile_distribution_seq increment by 100;
create table if not exists player_percentile_distribution
(
    player_percentile_distribution_id bigint primary key default nextval('player_percentile_distribution_seq'),
    player_percentile_generation_id   bigint      not null,
    metric                            varchar(25) not null,
    brawler_brawlstars_id             bigint      not null,
    denominator                       bigint      not null,
    counts                            jsonb       not null,
    created_at                        timestamptz not null default now(),
    updated_at                        timestamptz not null default now()
);
create unique index if not exists uk_player_percentile_distribution__1
    on player_percentile_distribution (player_percentile_generation_id, metric, brawler_brawlstars_id);
alter sequence player_percentile_distribution_seq owned by player_percentile_distribution.player_percentile_distribution_id;

-- player_percentile_ranked_season table
-- 경쟁전 시즌이 처음 보인 때. 시즌마다 한 줄이고 고치지 않는다.
create table if not exists player_percentile_ranked_season
(
    ranked_season_id int primary key,
    first_seen_at    timestamptz null,
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now()
);
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileGenerationJpaRepositoryTest(…) : DbCoreContextTest() {
    @Test fun `기준 시각이 같은 세대를 둘 넣을 수 있다`()
    @Test fun `가장 새 세대는 기준 시각이 가장 늦은 것이다`()           // 번호가 더 큰 세대의 기준 시각이 더 이르면 그것을 고르지 않는다
    @Test fun `기준 시각이 같으면 번호가 큰 세대가 가장 새 것이다`()
    @Test fun `한 세대의 분포 줄을 모두 읽는다`()
    @Test fun `지울 세대의 분포 줄은 ID 만 읽어 한 번에 지운다`()       // findAllByGenerationIdIn → deleteAllByIdInBatch, 남길 세대의 줄은 그대로
    @Test fun `한 세대에 같은 지표와 브롤러를 두 번 넣지 못한다`()      // DataIntegrityViolationException
    @Test fun `값 15만 가지의 분포를 넣고 같은 값으로 읽는다`()
    @Test fun `계정 수가 21억을 넘어도 같은 값으로 읽는다`()
}
class PlayerPercentileRankedSeasonJpaRepositoryTest(…) : DbCoreContextTest() {
    @Test fun `처음 보인 때가 없는 시즌을 저장하고 읽는다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*PlayerPercentileGenerationJpaRepositoryTest*' --tests '*PlayerPercentileRankedSeasonJpaRepositoryTest*'`. Expected: FAIL

- [ ] **Step 3: 엔티티 · 저장소 · DDL 을 구현한다** — 위 DDL 을 마이그레이션과 `schema.sql` 에 같은 문장으로 적는다. 마이그레이션 머리에는 Task 2 처럼 `적용 시점` · `영향` · `롤백` · `멱등` 주석을 둔다. 외래 키를 걸지 않는다.

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS, `:architecture-test:test` PASS, 로컬 PostgreSQL 에서 마이그레이션 두 번.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/infrastructure/db-core
git commit -m "feat(db-core): 백분위 분포의 세대와 경쟁전 시즌 기록을 더한다"
```

---

### Task 7: core-batch — 현재 시즌과 창, 세대의 초안 (순수 도메인)

**Files:**
- Create: `…/batch/statistics/domain/percentile/` 아래 `PlayerPercentileRankedWindow.kt`, `PlayerPercentileGenerationDraft.kt`, `PlayerPercentileGenerationPlanner.kt`
- Test: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/domain/percentile/PlayerPercentileGenerationPlannerTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `RankedPercentileWindow` · `PlayerPercentile.MIN_DENOMINATOR`, Task 4 의 `PlayerPercentileCounts` · `PlayerPercentileDistribution`
- Produces:
  ```kotlin
  data class PlayerPercentileRankedWindow(val rankedSeasonId: Int, val seasonAgeHours: Long?, val windowHours: Int, val firstSeen: Boolean)
  //   firstSeen: 이 실행이 그 시즌을 처음 봤다(시즌 기록에 줄을 넣어야 한다)
  data class PlayerPercentileGenerationDraft(
      val referenceAt: Instant, val trophyWindowHours: Int, val rankedWindow: PlayerPercentileRankedWindow?,
      val trophy: PlayerPercentileDistribution, val ranked: PlayerPercentileDistribution?,
      val brawlerTrophies: Map<Long, PlayerPercentileDistribution>,
  )
  object PlayerPercentileGenerationPlanner {
      fun plan(
          referenceAt: Instant, counts: PlayerPercentileCounts,
          firstSeenAtBySeasonId: Map<Int, Instant?>,      // 시즌 기록. 값이 null 이면 처음 보인 때를 모르는 시즌
          trophyWindowDays: Int, rankedWindowDivisor: Int, rankedWindowCapHours: Int,
      ): PlayerPercentileGenerationDraft
  }
  ```

규칙(설계 3.4 · 3.6):
- 현재 시즌은 `counts.rankedSeasonCounts(withinHours = 24)` 의 시즌 ID 가운데 0 을 뺀 가장 큰 값이다. 없으면 경쟁전을 내지 않는다(`rankedWindow = null`, `ranked = null`).
- 시즌이 처음 보인 때: 기록에 있으면 그 값(null 이면 모름), 기록에 그 시즌이 없으면 `firstSeen = true` 이고 — 기록이 **하나도 없었으면** 모름(null), 그 밖에는 `referenceAt`(나이 0).
- 시즌 나이는 `referenceAt - 처음 보인 때` 를 **시간 단위로 올린** 값이다(2시간 30분 → 3시간). 처음 본 시각이 든 시간 칸을 창에 넣으려는 것이다. 내리면 그 칸의 줄이 빠진다.
- 창은 `RankedPercentileWindow.hours(나이, divisor, capHours)` 에서 시작해, 그 창의 분모가 1,000 에 못 미치면 한 시간씩 넓힌다. 시즌 나이(올림)와 상한 가운데 작은 쪽에서 멈춘다(나이가 0 이면 1시간). 나이를 모르면 상한까지다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileGenerationPlannerTest {
    @Test fun `현재 시즌은 24시간 안의 줄에서 가장 큰 시즌 ID 다`()        // 30시간 전에만 있는 52 는 고르지 않는다
    @Test fun `시즌 ID 0 뿐이면 경쟁전을 내지 않는다`()
    @Test fun `처음 본 시즌은 나이 0 으로 시작한다`()                    // 기록에 50 만 있고 51 이 보임 → firstSeen, 창 1시간
    @Test fun `기록이 하나도 없던 첫 실행의 시즌은 창이 상한이다`()         // 빈 기록 → seasonAgeHours == null, windowHours == 24
    @ParameterizedTest fun `시즌 나이에 따라 창이 넓어진다`()             // 4시간 → 1, 5시간 → 2, 하루 → 6, 나흘 → 24, 열흘 → 24
    @Test fun `분모가 하한에 못 미치면 한 시간씩 넓힌다`()                // 1시간 창 400, 2시간 800, 3시간 1,200 → windowHours == 3
    @Test fun `넓혀도 시즌이 처음 보인 때를 넘지 않는다`()                // 나이 2시간, 분모 부족 → windowHours == 2
    @Test fun `시즌 나이는 시간 단위로 올린다`()                         // 처음 본 때가 2시간 30분 전, 분모 부족 → seasonAgeHours == 3, windowHours == 3, 2시간 40분 전에 받은 줄이 든다
    @Test fun `넓혀도 상한을 넘지 않는다`()
    @Test fun `지난 시즌의 계정은 분포에 없다`()
    @Test fun `트로피와 브롤러의 분포는 트로피 창의 것이다`()
    @Test fun `셀 것이 없어도 초안이 나온다`()                          // 분모 0 의 총 트로피, 브롤러 줄 없음, 경쟁전 없음
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileGenerationPlannerTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 백분위의 현재 시즌과 경쟁전 창을 정한다"
```

---

### Task 8: core-batch — 세대 쓰기와 잡

**Files:**
- Create: `…/batch/statistics/implement/percentile/` 아래 `PlayerPercentileGenerationWriter.kt`, `PlayerPercentileRecounter.kt`, `PlayerPercentileRecountResult.kt`, `PlayerPercentileTask.kt`, `PlayerPercentileJobParameter.kt`
- Create: `…/batch/statistics/job/percentile/PlayerPercentileJobConfig.kt`
- Modify: `…/batch/statistics/implement/percentile/PlayerPercentileValueSyncer.kt` (`validateSyncFrom` 을 더한다)
- Modify: `…/batch/statistics/implement/StatsJobNames.kt` (`const val PLAYER_PERCENTILE_JOB = "playerPercentileJob"`)
- Modify: `…/core-batch/src/test/kotlin/com/imstargg/batch/statistics/job/ownership/StatsJobNamesTest.kt` (새 이름을 문자열과 견준다)
- Test: `…/batch/statistics/implement/percentile/PlayerPercentileGenerationWriterTest.kt`
- Test: `…/batch/statistics/job/percentile/PlayerPercentileJobConfigTest.kt`

**Interfaces:**
- Consumes: Task 3 의 `PlayerPercentileValueSyncer.sync`, Task 4 의 리더 · 카운터, Task 6 의 엔티티 · 저장소(`findAllByOrderByReferenceAtDescIdDesc`, `findAllByGenerationIdIn`, `deleteAllByIdInBatch`), Task 7 의 `PlayerPercentileGenerationPlanner.plan`
- Produces:
  ```kotlin
  @Component class PlayerPercentileRecounter(…) {
      fun recount(referenceAt: Instant): PlayerPercentileRecountResult
  }
  class PlayerPercentileRecountResult(
      val generationId: Long, val counts: PlayerPercentileCounts, val draft: PlayerPercentileGenerationDraft,
      val distributionValueCount: Long, val elapsedMillis: Long,   // 분포 줄들의 값 가짓수 합
  )
  @Component class PlayerPercentileGenerationWriter(…) {
      fun write(draft: PlayerPercentileGenerationDraft): Long            // 세대 번호. 한 트랜잭션
  }
  @Component class PlayerPercentileTask(…) { fun execute(syncFrom: Instant?, overwrite: Boolean) }
  // Task 3 의 PlayerPercentileValueSyncer 에 더한다
  fun validateSyncFrom(syncFrom: Instant)   // 지점(없으면 EPOCH)보다 늦으면 IllegalArgumentException. 체크포인트를 읽기만 한다
  ```
- 잡 이름 `playerPercentileJob`, 스텝 `playerPercentileStep`(tasklet). 잡 인자는 셋이고 모두 없어도 된다: `syncFrom=<ISO-8601 일시>`(지점 대신 여기서부터 옮긴다), `overwrite=true`(받은 시각이 같은 줄도 고쳐 쓴다), `run.id`(같은 인자로 다시 돌릴 때 실행을 가르는 키). 모르는 인자는 거부한다(`PatchStatsRebuildJobConfig` 의 검증기 모양).
- **incrementer 를 달지 않는다.** Spring Batch 6 의 `JobOperator.start(job, params)` 는 incrementer 가 있으면 넘긴 인자를 버린다(`JobParametersIncrementerGuardTest` 의 주석). 달면 되돌려 옮기는 수동 실행이 인자 없이 평소처럼 돈다. 잡 저장소가 메모리이고 운영은 실행마다 새 프로세스라 incrementer 없이도 매시 돈다(`PatchStatsRebuildJobConfig` 와 같다). 테스트는 실행마다 서로 다른 `run.id` 를 준다.
- 검증기는 `syncFrom` 이 있으면 형식을 보고 `syncer.validateSyncFrom` 을 부른다. **지점보다 늦은 `syncFrom` 은 거절한다**(`InvalidJobParametersException`). 받으면 지점과 `syncFrom` 사이의 줄을 건너뛴 채 지점이 나아간다. 지점이 없으면 지점을 `EPOCH` 로 본다.

`execute` 의 차례:
1. `syncer.sync(syncFrom, overwrite)`. 던지면 그대로 던진다(다시 세지 않는다. 앞 세대가 그대로 읽힌다).
2. 기준 시각은 `syncResult.syncedReceivedAt` 이다. null 이면(스냅샷이 한 줄도 없다) 세대를 내지 않고 로그만 남긴 뒤 끝낸다.
3. `recounter.recount(referenceAt)`: `reader.read(referenceAt - 7일)`(트로피 창 설정과 상관없이 가장 긴 창이다. 창별 견줌에 쓴다) 로 `PlayerPercentileCounter(referenceAt)` 에 넣고, 시즌 기록을 읽어 `plan(…)` 하고, `writer.write(draft)` 한다.

`write` 는 한 트랜잭션에서:
1. 세대 줄을 넣고, 분포 줄(총 트로피 1, 경쟁전 0~1, 브롤러마다 1)을 넣고, `rankedWindow.firstSeen` 이면 시즌 기록 한 줄을 넣는다.
2. `flush` 뒤 `clear` 한다(방금 쓴 분포 묶음을 영속성 컨텍스트에서 내린다).
3. 세대를 기준 시각이 늦은 순(같으면 번호가 큰 순)으로 읽어 `keepGenerations` 개를 남기고, 나머지 세대의 분포 줄은 ID 만 읽어(`findAllByGenerationIdIn`) `deleteAllByIdInBatch` 로, 세대 줄도 `deleteAllByIdInBatch` 로 지운다. 분포 줄을 엔티티로 올려 지우지 않는다(큰 JSON 을 메모리에 올리지 않는다).

수동 실행과 정기 실행은 겹치지 않게 운영 절차로 막는다(Task 10 의 운영 문서). 겹치면 진 실행이 이미 커밋한 값 줄이 남고(읽고 고치는 사이의 잃어버린 갱신), 세는 도중 다른 실행이 줄을 옮겨 한 계정을 두 번 세거나 빠뜨릴 수 있으며, 옛 기준의 세대가 더 큰 번호로 나중에 날 수 있다. 체크포인트의 낙관락은 지점을 늦게 올리려는 쪽을 실패시켜 겹침을 알릴 뿐이다. 마지막 것만은 읽는 쪽이 기준 시각으로 가장 새 세대를 고르는 것으로 막는다. 정리도 같은 차례로 고르므로, 늦게 난 옛 기준의 세대가 가장 새 세대로 남지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileGenerationWriterTest(private val sut: PlayerPercentileGenerationWriter, …) : CoreBatchContextTest() {
    @Test fun `세대 한 줄과 지표마다의 분포 줄을 쓴다`()               // 브롤러 둘이면 분포 4줄, 분모와 읽어 본 계정 수가 초안과 같다
    @Test fun `경쟁전이 없으면 경쟁전 줄을 쓰지 않는다`()
    @Test fun `셀 것이 없어도 세대가 난다`()                         // 분모 0 의 총 트로피 한 줄
    @Test fun `처음 본 시즌을 기록한다`()
    @Test fun `이미 기록된 시즌의 처음 보인 때를 바꾸지 않는다`()
    @Test fun `남길 수를 넘은 세대와 그 분포를 지운다`()               // keepGenerations=2 인 sut 로 3번 → 세대 2개, 지운 세대의 분포 줄 0
    @Test fun `남길 세대는 기준 시각이 늦은 차례로 고른다`()            // keepGenerations=2, 기준 시각 t2 · t3 를 쓴 뒤 t1 을 쓴다 → 남는 것은 t2 · t3 의 세대
    @Test fun `분포 줄을 쓰다 실패하면 세대 줄도 남지 않는다`()         // 같은 브롤러가 두 번 든 초안 → 예외, 세대 0
}
class PlayerPercentileJobConfigTest(private val jobOperator: JobOperator, @Qualifier("playerPercentileJob") private val job: Job, …) : CoreBatchContextTest() {
    // 준비: 스냅샷 픽스처(CollectionPlayerSnapshotEntityFixture)를 넣는다. Clock 은 @MockkBean(relaxed = true)
    // 잡은 jobOperator.start(job, params) 로 띄운다(운영이 인자를 넘기는 길과 같다). 모든 실행에 서로 다른 run.id 를 준다(PatchStatsRebuildJobConfigTest 처럼). 인자 없는 실행도 같은 JVM 에서 두 번째부터 거부되기 때문이다
    @Test fun `스냅샷을 옮기고 한 세대를 낸다`()                      // COMPLETED, 값 줄 수 == 스냅샷 줄 수, 세대 1
    @Test fun `기준 시각은 배치의 시계가 아니라 옮긴 지점이다`()         // clock 을 하루 뒤로 두어도 세대의 referenceAt == 가장 늦은 받은 시각
    @Test fun `같은 실행이 옮긴 값을 다시 세기가 본다`()               // 1차 실행 뒤 스냅샷의 트로피를 바꿔 다시 받은 것으로 두고 2차 실행 → 새 세대의 분포가 새 값
    @Test fun `스냅샷 수집이 멈춰 기준 시각이 같아도 세대는 실행마다 난다`()    // 스냅샷을 그대로 두고 두 번 → 세대 2, referenceAt 같음
    @Test fun `규칙에 걸리는 줄이 바뀌면 옮기지 않고도 결과가 바뀐다`()  // 값 줄 하나를 빈 계정 값으로 틀고 다시 → 분모가 1 준다
    @Test fun `옮기기가 실패하면 세대를 내지 않는다`()                 // 묶음이 깨진 스냅샷 한 줄(Task 3 의 같은 테스트와 같은 방법) → FAILED, 세대 수 그대로, 지점 그대로
    @Test fun `체크포인트가 그 사이 올라가 있으면 실패하고 세대를 내지 않는다`()   // Task 3 의 같은 테스트와 같은 자리(@SpykBean 의 첫 findAllAfter)에서 끼어든다 → FAILED, 세대 0
    @Test fun `스냅샷이 한 줄도 없으면 세대 없이 끝난다`()             // COMPLETED, 세대 0
    @Test fun `되돌려 덮어쓰는 인자를 받는다`()                      // syncFrom=1970-01-01T00:00:00Z overwrite=true → 틀어 둔 값 줄이 스냅샷 값으로. 인자가 버려지면 실패한다
    @Test fun `지점보다 늦은 되돌림 시작은 거부한다`()                // 한 번 돌려 지점을 만든 뒤 syncFrom = 지점 + 1초 → InvalidJobParametersException, 지점 그대로
    @Test fun `잡에 incrementer 가 없다`()                          // job.jobParametersIncrementer == null
    @Test fun `모르는 인자는 거부한다`()
    @Test fun `풀 테이블과 스냅샷 테이블이 바뀌지 않는다`()
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileGenerationWriterTest*' --tests '*PlayerPercentileJobConfigTest*' --tests '*StatsJobNamesTest*'`. Expected: FAIL

- [ ] **Step 3: 구현한다** — 잡 설정은 `BrawlerItemOwnershipStatsJobConfig` 의 모양(`JobBuilder` · `StepBuilder(...).tasklet { }`)을 따르고, 검증기와 `run.id` 는 `PatchStatsRebuildJobConfig` 의 모양을 따른다(incrementer 없이). 잡 인자는 `@JobScope` 빈(`PlayerPercentileJobParameter`, `@set:Value("#{jobParameters['syncFrom']}")`)으로 받는다. `execute` 와 `sync` 에 `@Transactional` 을 걸지 않는다(Task 3).

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS. 이어 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test` 와 `:architecture-test:test` PASS (`JobParametersIncrementerGuardTest` 포함).

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 플레이어 백분위 잡이 옮기고 다시 세어 한 세대를 낸다"
```

---

### Task 9: core-batch — 요약 로그

**Files:**
- Create: `…/batch/statistics/implement/percentile/PlayerPercentileSummary.kt`
- Create: `…/batch/statistics/implement/percentile/PlayerPercentileSummaryLogger.kt`
- Modify: `…/batch/statistics/implement/percentile/PlayerPercentileTask.kt` (끝에서 부른다)
- Test: `…/batch/statistics/implement/percentile/PlayerPercentileSummaryTest.kt`
- Test: `…/batch/statistics/implement/percentile/PlayerPercentileSummaryLoggerTest.kt`

`PlayerPercentileSummary` 는 `implement` 에 둔다. implement 의 결과 타입 둘(`PlayerPercentileSyncResult`, `PlayerPercentileRecountResult`)을 받으므로 `domain` 에 두면 구조 검사(`domain` 은 같은 앱의 `domain` · core-enum · 표준 라이브러리 · `support:datetime` 만 import)에 걸린다. 이 계획의 다른 `domain` 파일(Task 4 · 7)은 implement 를 import 하지 않는다.

**Interfaces:**
- Consumes: Task 3 의 `PlayerPercentileSyncResult`, Task 8 의 `PlayerPercentileRecountResult`, Task 1 의 `PlayerPercentile.rawOf`
- Produces:
  ```kotlin
  object PlayerPercentileSummary {
      val TROPHY_PROBES = listOf(10_000, 30_000, 50_000, 80_000)             // 표기의 흔들림을 볼 총 트로피 값
      val RANKED_PROBES = listOf(3_000, 4_500, 6_000, 7_500)                // 랭크 시작 점수(START_ELO_BY_RANK 의 값) 넷
      val BRAWLER_TROPHY_PROBES = listOf(500, 1_000, 1_500)
      val RANKED_WINDOW_HOURS = listOf(1, 3, 6, 12, 24, 72, 168)
      val TROPHY_WINDOW_DAYS = listOf(1, 3, 7)
      fun lines(sync: PlayerPercentileSyncResult, recount: PlayerPercentileRecountResult): List<String>
  }
  @Component class PlayerPercentileSummaryLogger { fun log(sync: …, recount: …) }   // 줄마다 log.info
  ```

줄은 여덟 가지이고 모두 `[playerPercentileJob] <갈래> key=value …` 모양이다(설계 3.9 의 "배치가 실행마다 남기는 것"을 차례로).

| 갈래 | 키 |
|---|---|
| `옮기기` | `read inserted updated skipped previousCheckpoint checkpoint elapsedMs` |
| `옮긴 구성` | `found notFound emptyAccount avgBrawlerCount`. 실제로 쓴 줄(넣은 수 + 고친 수)에서만 센다. `emptyAccount` 와 `avgBrawlerCount`(= `brawlerCountSum ÷ found`)는 `FOUND` 줄로만 내고, `found` 가 0 이면 `avgBrawlerCount=-` |
| `다시 세기` | `generation referenceAt read elapsedMs trophyDenominator rankedDenominator brawlerCount minBrawlerDenominator maxBrawlerDenominator distributionValueCount` |
| `경쟁전` | `seasonCounts(24시간 안, 시즌 ID 별) participants nonParticipants currentSeason seasonAgeHours windowHours` |
| `분위수` | `trophyMedian trophyTop10 trophyTop1 rankedMedian rankedTop10 rankedTop1` |
| `경쟁전 창별` | 창 `1 3 6 12 24 72 168` 마다 `participants` 와 `RANKED_PROBES` 의 반올림 전 백분위 |
| `트로피 창별` | 창 `1 3 7` 일마다 `trophyDenominator trophyMedian trophyTop10 trophyTop1 minBrawlerDenominator` |
| `표기 흔들림` | `TROPHY_PROBES` · `RANKED_PROBES` 와, 분모가 가장 큰 브롤러 · 가장 작은 브롤러의 `BRAWLER_TROPHY_PROBES` 마다 `분자/분모` 와 반올림 전 백분위(소수 넷째 자리, 그 아래는 버림). 두 브롤러는 `maxBrawler=<브롤러 ID> minBrawler=<브롤러 ID>` 로 함께 적는다 |

값이 없는 자리는 `-` 로 적는다. 경쟁전이 없으면 `경쟁전` 줄은 `currentSeason=-` 로 남기고 `경쟁전 창별` 줄은 남기지 않는다.

`표기 흔들림` 줄은 이웃한 실행끼리 견주는 데 쓴다(설계 4장의 15). 분모가 가장 크고 작은 브롤러는 실행마다 바뀔 수 있으므로, 견줄 때는 브롤러 ID 가 같은 줄끼리만 견준다. 소수 둘째 자리 · 한 자리 · 정수 표기는 각각 `분자/분모` 에서 다시 낸다. 넷째 자리로 자른 값을 다시 반올림하지 않는다(두 번 자르면 경계가 어긋난다).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```kotlin
class PlayerPercentileSummaryTest {
    @Test fun `갈래 여덟 줄을 차례로 낸다`()
    @Test fun `옮기기 줄에 넣은 수 고친 수 건너뛴 수와 지점이 든다`()
    @Test fun `옮긴 구성의 평균은 쓴 있음 줄이 없으면 줄표다`()          // found 0 → avgBrawlerCount=-
    @Test fun `옮긴 구성의 평균은 있음 줄로만 낸다`()                    // found 2 · notFound 3, brawlerCountSum 100 → avgBrawlerCount=50
    @Test fun `경쟁전 창별 줄에 창 일곱의 참가자 수가 든다`()
    @Test fun `트로피 창별 줄에 창 셋의 분모가 든다`()
    @Test fun `표기 흔들림 줄의 백분위는 반올림하지 않은 소수 넷째 자리다`()   // 83.9645 처럼
    @Test fun `표기 흔들림 줄에 분자와 분모와 브롤러 ID 가 든다`()         // 167929/200000, maxBrawler=16000000
    @Test fun `경쟁전이 없으면 경쟁전 창별 줄이 없다`()
    @Test fun `분모가 0 이면 분위수와 백분위는 줄표다`()
}
class PlayerPercentileSummaryLoggerTest {
    @Test fun `줄마다 info 로 남긴다`()      // ListAppender
}
```

- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentileSummary*'`. Expected: FAIL

- [ ] **Step 3: 구현하고 `PlayerPercentileTask` 의 끝에서 부른다**

- [ ] **Step 4: 통과를 확인한다** — 같은 명령 PASS, `*PlayerPercentileJobConfigTest*` 도 그대로 PASS.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-batch
git commit -m "feat(core-batch): 플레이어 백분위 잡이 실행마다 요약 로그를 남긴다"
```

---

### Task 10: 문서 · 버전 · 전체 검사 · PostgreSQL 매핑 확인

**Files:**
- Modify: `docs/superdomain/DOMAIN.md`
- Create: `docs/superdomain/adr/2026-12-10-player-percentile-recount-from-value-table.md` (날짜는 쓰는 날로)
- Create: `imstargg-backend/docs/player-percentile.md`
- Modify: `imstargg-backend/gradle.properties`
- 잠깐 고쳤다 되돌림(커밋하지 않는다): `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/DbCoreContextTest.kt`

`imstargg-deploy/apps/prod/core-batch/values.yaml` 은 고치지 않는다. 배포 값은 ArgoCD 가 `main` 에서 읽으므로, CronJob 을 코드와 같은 커밋 · PR 에 실으면 `main` 에 합쳐지는 순간 CronJob 이 생겨 옛 이미지로 먼저 뜬다(옛 이미지에는 `playerPercentileJob` 이 없어 실패 알림이 온다. 이 리포에서 약 10분 겪었다). 이름 변경 설계(`docs/superpowers/specs/2026-12-08-collection-table-rename-design.md` 4.3)와 같이, 새 이미지가 반영된 뒤 사람이 따로 커밋한다(아래 사람 단계). 이 태스크는 바뀔 내용을 운영 문서에 적어 두는 데까지만 한다.

- [ ] **Step 1: `DOMAIN.md` 를 고친다** — `superdomain` 의 `domain` 스킬로 한다. statistics 의 기능 · 개념 · 규칙에 플레이어 백분위(백분위 값, 옮기기, 다시 세기, 분포, 세대, 창)를 더하고, 관계 표의 statistics → brawlstars 설명에 "스냅샷을 읽어 백분위의 표본으로 쓴다"를 더한다. 클래스 이름은 적지 않는다.

- [ ] **Step 2: 결정 기록을 남긴다** — `superdomain` 의 `adr` 스킬로 한다. 설계 문서의 결정 45~49(분포를 statistics 의 값 테이블에서 매시간 통째로 다시 세어 낸다, 값 테이블은 statistics 의 것이다, 증분을 두지 않는다)와 54(표기)를 담는다. 이유 · 버린 안 · 비용은 설계 문서 2.2 · 2.3 과 Task 5 의 측정값에서 옮긴다.

- [ ] **Step 3: 운영 문서를 쓴다** — `player-percentile.md` 에 여섯을 적는다.
  1. 요약 로그 여덟 줄의 키와 뜻, 설계 4장의 확인 항목(2 · 3 · 4 · 6 · 10 · 12 · 14 · 15)이 어느 줄로 보는 것인지. `표기 흔들림` 은 브롤러 ID 가 같은 줄끼리만 견주고, 표기마다 `분자/분모` 에서 다시 낸다(Task 9).
  2. **수동 실행 절차.** 수동 실행과 정기 실행이 겹치면 진 실행이 커밋한 값 줄이 남고, 세는 도중 줄이 옮겨져 중복으로 세어지며, 옛 기준의 세대가 나중에 날 수 있다. 체크포인트의 낙관락은 겹침을 알릴 뿐이다. 한 시간 넘게 걸리는 전체 되돌려 옮기기는 매시 정기 실행에 늘 진다. 그래서 수동 실행은 늘 정기 실행을 멈추고 한다.
     1. CronJob 을 멈춘다(`suspend`). 이름과 네임스페이스는 `kubectl get cronjob -A | grep player-percentile` 로 찾는다(차트가 붙이는 이름을 이 계획을 쓰며 보지 못했다).
        `kubectl -n <네임스페이스> patch cronjob <이름> -p '{"spec":{"suspend":true}}'`
     2. 멈췄는지와 돌고 있는 잡이 없는지 본다. `kubectl -n <네임스페이스> get cronjob <이름> -o jsonpath='{.spec.suspend}'` 가 `true` 이고, `kubectl -n <네임스페이스> get jobs,pods | grep player-percentile` 에 도는 것이 없어야 한다. 돌고 있으면 끝날 때까지 기다린다.
     3. 수동 실행을 띄운다. CronJob 의 틀로 잡을 만들되(`kubectl -n <네임스페이스> create job <이름>-manual-<날짜시각> --from=cronjob/<이름> --dry-run=client -o yaml`) 컨테이너 인자의 명령 끝에 잡 인자를 붙여 `kubectl apply -f` 한다. 인자는 `--` 없이 준다. 전체를 되돌려 덮어쓸 때는 `syncFrom=1970-01-01T00:00:00Z overwrite=true`, 빠진 줄만 채울 때는 `syncFrom=<빠진 줄의 가장 이른 받은 시각>` 이다. 지점보다 늦은 `syncFrom` 은 잡 인자 검사가 거절한다.
     4. 끝날 때까지 기다린다. 도는 동안에도 `.spec.suspend` 가 `true` 로 남아 있는지 본다. 끝나면 요약 로그의 `옮기기` · `다시 세기` 줄을 본다.
     5. CronJob 을 다시 켠다(`{"spec":{"suspend":false}}`). 멈춘 동안 놓친 실행 하나가 바로 뜰 수 있다. 수동 실행이 끝난 뒤라 겹치지 않는다.
     - ArgoCD 가 자동 동기화(selfHeal)로 돌고 있어, 손으로 바꾼 `suspend` 를 되돌릴 수 있다. 차트가 `suspend` 를 쓰는지와 ArgoCD 의 비교 설정은 인프라 리포에 있어 이 계획을 쓰며 보지 못했다. 운영 문서를 쓸 때 그것을 보고 1 · 4 의 방법을 확정한다. 되돌려지는 것을 보면 수동 실행을 띄우지 않고 사용자에게 알린다.
  3. **옮기기가 빠뜨리지 않았는지 보는 SQL**(설계 4장의 13). 대상은 받은 시각이 지점에서 여유(10분)를 뺀 때와 같거나 이른 스냅샷이다. 그보다 늦은 줄은 다음 실행이 옮기므로 평소에도 어긋나 보인다. 두 수가 모두 0 이어야 한다.

     ```sql
     select count(*) filter (where v.collection_player_id is null)  as missing,
            count(*) filter (where v.received_at <> s.received_at) as differs
     from collection_player_snapshot s
     left join player_percentile_value v on v.collection_player_id = s.collection_player_id
     where s.received_at <= (select synced_received_at from player_percentile_checkpoint) - interval '10 minutes';
     ```

     스냅샷 테이블 전체를 읽으므로 오래 걸린다. 날마다 볼 때는 `and s.received_at > (… 지점) - interval '1 day'` 를 더해 하루치로 좁혀도 된다. 값 테이블에만 있는 줄(스냅샷이 지워진 줄)은 따로 센다. 스냅샷은 지우지 않으므로 0 이어야 한다.
  4. 한 세대를 골라 총 트로피와 경쟁전 점수를 값 테이블에서 같은 창으로 값 그대로 세어 분포와 견주는 SQL(설계 4장의 12). 가장 새 세대는 `order by reference_at desc, player_percentile_generation_id desc limit 1` 로 고른다. 창은 `received_at > reference_at - 창 and received_at <= reference_at` 다.
  5. **묶음을 풀지 못해 멈췄을 때 깨진 줄을 찾는 SQL**. 옮기기는 그때 쪽의 시작 키(받은 시각 `:t`, ID `:id`)와 쪽 크기(`:n`)를 error 로그에 남긴다(Task 3). 그 쪽을 다시 읽어 묶음의 모양을 본다.

     ```sql
     select collection_player_id, received_at, result,
            jsonb_typeof(brawlers) as kind,
            (select count(*)
             from jsonb_array_elements(case when jsonb_typeof(brawlers) = 'array' then brawlers else '[]'::jsonb end) e
             where jsonb_typeof(e) <> 'object'
                or not (e ? 'brawlerBrawlStarsId' and e ? 'power' and e ? 'rank' and e ? 'trophies' and e ? 'highestTrophies')) as bad_elements
     from collection_player_snapshot
     where received_at >= :t and (received_at > :t or collection_player_id > :id)
     order by received_at, collection_player_id
     limit :n;
     ```

     `kind` 가 `array` 도 null 도 아닌 줄과 `bad_elements` 가 0 보다 큰 줄이 깨진 줄이다. 기본값이 없는 필드는 계획 A 의 `CollectionPlayerSnapshotBrawler` 의 다섯이다. 값의 형이 틀린 것(수 자리에 글자)은 이 SQL 이 잡지 못하므로, 찾지 못하면 그 쪽의 줄을 하나씩 열어 본다. 찾은 줄을 어떻게 고칠지는 사용자에게 묻는다.
  6. **배포 값에 더할 CronJob** (사람 단계 ③ 에서 따로 커밋한다). 매시 50분이다. 지금 잡들은 0 · 10 · 20 · 30 · 40분에 돌고 200m 배치 파드는 동시에 셋까지만 뜬다. `args` 는 다른 항목처럼 목록이다.

     ```yaml
       - name: player-percentile
         schedule: "50 * * * *" # 매시 50분
         args:
           - "java -jar /app/application.jar --job.name=playerPercentileJob"
     ```

- [ ] **Step 4: 버전을 올린다**

Run: `python3 .claude/skills/release-management/scripts/bump_version.py core-batch minor`
Expected: `coreBatchVersion=1.6.0-SNAPSHOT`

- [ ] **Step 5: 전체 검사**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL. `ProductionPinnedViolations.kt` 가 바뀌지 않았다.

- [ ] **Step 6: PostgreSQL 에서 매핑을 확인한다**

H2(`ddl-auto: create`)는 열 이름 · enum · jsonb 숫자 키가 어긋나도 통과한다. 임시 PostgreSQL 18.3 에 `schema.sql` 을 적용하고, 새 저장소 시험과 배치 시험을 그 DB 에 붙여 `ddl-auto=validate` 로 돌린다. 계획 A 를 이 방법으로 확인했다(2026-12-11). 명령은 `imstargg-backend` 에서 한다.

```bash
docker run -d --name percentile-validate-pg -e POSTGRES_PASSWORD=validate -e POSTGRES_DB=validate -p 15433:5432 postgres:18.3
docker exec -i percentile-validate-pg psql -U postgres -d validate -v ON_ERROR_STOP=1 < infrastructure/db-core/src/main/resources/schema.sql
```

- db-core 의 저장소 시험(`DbCoreContextTest`, `@DataJpaTest`)은 내장 DB 로 바꿔치기하므로, 기반 클래스에 `@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)` 을 잠깐 달고 `spring.datasource.*` 로 넘긴다.

  ```bash
  JAVA_TOOL_OPTIONS="-Dspring.datasource.driver-class-name=org.postgresql.Driver -Dspring.datasource.url=jdbc:postgresql://localhost:15433/validate -Dspring.datasource.username=postgres -Dspring.datasource.password=validate -Dspring.jpa.hibernate.ddl-auto=validate" \
    env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*PlayerPercentile*' --tests '*CollectionPlayerSnapshotJpaRepositoryCustomTest*'
  ```

  끝나면 기반 클래스를 되돌린다. 커밋하지 않는다.
- 배치 시험(`@SpringBootTest`)은 `JAVA_TOOL_OPTIONS` 로 `storage.datasource.core.*` 를 넘긴다.

  ```bash
  JAVA_TOOL_OPTIONS="-Dstorage.datasource.core.driver-class-name=org.postgresql.Driver -Dstorage.datasource.core.jdbc-url=jdbc:postgresql://localhost:15433/validate -Dstorage.datasource.core.username=postgres -Dstorage.datasource.core.password=validate -Dspring.jpa.hibernate.ddl-auto=validate" \
    env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests '*PlayerPercentile*'
  ```

Expected: 둘 다 PASS 이고 스키마 검증 오류(`Schema-validation: missing column` · `wrong column type`)가 없다. 오류가 나면 엔티티의 `@Column` · `@Enumerated` 를 DDL 에 맞춘 뒤 Step 5 부터 다시 한다. `git status` 에 `DbCoreContextTest.kt` 가 없는지 본다. 끝나면 컨테이너를 지운다(`docker rm -f percentile-validate-pg`).

- [ ] **Step 7: 커밋한다**

```bash
git add docs imstargg-backend
git commit -m "docs: 플레이어 백분위 잡의 도메인 정의 · 결정 기록 · 운영 문서를 더한다"
```

---

## 사람 단계 (계획의 태스크가 하지 않는다)

차례를 바꾸지 않는다. 이름 변경 설계 4.3 과 같은 방식이다.

1. **이 계획의 마이그레이션 둘을 운영 DB 에 적용한다.** 먼저 계획 A 의 스냅샷 테이블(`collection_player_snapshot`)이 운영에 있는지 본다(`select to_regclass('collection_player_snapshot')` 가 null 이 아니어야 한다). 없으면 계획 A 의 마이그레이션부터 적용한다.
2. **core-batch 의 새 이미지를 배포하고 반영을 확인한다.** `develop` → `main` 병합 뒤 Deploy 워크플로를 돌린다. 코드가 `main` 에 들어가는 것만으로는 이미지가 바뀌지 않는다. 배포 값의 이미지 태그가 새 버전인지, 새 이미지가 클러스터에 반영됐는지 본다. 이때는 아직 CronJob 이 없어 잡이 돌지 않는다.
3. **그 뒤 `values.yaml` 의 CronJob 을 `main` 에 따로 커밋한다**(운영 문서 Step 3 의 6). develop → main 릴리스 PR 에 싣지 않는다. 다음 50분에 첫 실행이 뜬다.
4. 첫 실행은 워커가 그때까지 받은 스냅샷을 모두 옮긴다(하루 약 43만 줄씩 쌓인 만큼). 며칠치가 쌓여 있으면 오래 걸리므로 첫 실행의 `옮기기` 줄을 본다. 한 시간을 넘기면 다음 정기 실행은 `concurrencyPolicy: Forbid` 로 건너뛴다.
5. 며칠 돌린 뒤 설계 4장의 확인 항목 15개를 요약 로그와 SQL 로 보고, 결과를 사용자에게 보고한다. 랭크 → 시작 점수 표의 짝 확인과 경쟁전 참가 규칙의 두 한계의 크기(설계 4장의 4)도 이때 본다. 2단계(API · 화면)를 여는 것은 사용자가 정한다.
6. 수동 실행은 늘 운영 문서의 절차(CronJob 을 멈춘 뒤)로 한다.
