# 패치 통계 전환(조합 정정 포함, 한 릴리스) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한 릴리스로 통계 화면을 패치 통계로 바꾼다. 2인·3인 조합을 브롤러 기준 줄로 다시 쌓고, 전체 조합 순위·조합 등급·기간 옵션·일별 추이·옛 통계 잡과 테이블을 지운다.

**Architecture:** core-batch 의 조합 패치 집계기가 팀의 플레이어마다 X 로 놓은 줄을 쌓고(티어 구간은 X 본인 트로피), core-api 는 체크포인트 줄에서 "선택할 수 있는 패치"를 구해 목록으로 주며 통계 다섯 개가 패치일을 패치 id 로 바꿔 새 테이블에서 키별 한 줄을 그대로 읽는다. 조합의 픽률과 순서는 X 자기 줄만으로 계산한다. 프론트는 서버가 패치 목록과 가장 최근 패치의 통계를 같은 렌더에서 받아 내려 주고, 화면은 그 목록으로 기본 패치를 정한다. 옛 것은 같은 릴리스에서 지우고, 옛 테이블을 지우는 SQL 은 파일만 넣어 두었다가 전환을 확인한 뒤 사용자가 적용한다.

**Tech Stack:** Kotlin + Spring Boot 4.1, JPA + QueryDSL, Redis 캐시(`statistics`, 30분), MockMvc, H2. Next.js 15 + React 19, TanStack Query, vitest + MSW, Playwright.

**Spec:** [패치 통계 전환 설계](../specs/2026-11-16-patch-statistics-switch-design.md)(아래 "스펙"). 스펙이 고치는 [패치 설계](../specs/2026-11-13-patch-based-statistics-design.md)의 고치지 않은 곳도 함께 따른다. 둘이 어긋나면 스펙이 이기고, 이 계획이 스펙과 어긋나면 스펙이 이긴다. 이 계획은 옛 2단계 계획(`2026-11-13-patch-based-statistics-stage2.md`)을 대신한다.

## Global Constraints

- `./gradlew` 는 `imstargg-backend/`, `pnpm` 은 `imstargg-frontend/`(Task 5 의 관리자 화면만 `imstargg-admin-frontend/`)에서 실행한다. **`git` 은 저장소 루트에서 실행한다.** 아래 경로는 모두 저장소 루트 기준이다.
- **이름**(스펙 3.1)
  - 컬럼: 2인 `brawler_brawlstars_id`, `pair_brawler_brawlstars_id`. 3인 `brawler_brawlstars_id`, `pair_brawler1_brawlstars_id`, `pair_brawler2_brawlstars_id`.
  - 엔티티·키 필드: `brawlerBrawlStarsId`, `pairBrawlerBrawlStarsId`, `pairBrawler1BrawlStarsId`, `pairBrawler2BrawlStarsId`.
  - core-api 조합 결과: `brawlerId`, `pairBrawlerId`, `pairBrawler1Id`, `pairBrawler2Id`.
  - 제약: `ck_brawler_pair_battle_result_stats_distinct_brawler`, `ck_brawler_trio_battle_result_stats_distinct_brawler`. 유니크 이름은 지금과 같다(`uk_brawler_pair_battle_result_stats__1`, `uk_brawler_trio_battle_result_stats__1`).
- **목록 순서**(스펙 3.3): n = 승 + 패 + 무. 기준 승률 = Σ승 ÷ Σ(승 + 패), 분모가 0 이면 0.5. 입력 전체(하한 적용 전)로 낸다. 수축 승률 = (n × 승률 + 300 × 기준 승률) ÷ (n + 300). n 이 30 이상인 항목만 수축 승률 내림차순, 같으면 n 내림차순, 그다음 짝 id 오름차순(3인은 짝1, 짝2 순). 상위 200개.
- **픽률**(스펙 3.3): X 의 팀 수는 2인 Σn ÷ 2(정수 나눗셈), 3인 Σn. 픽률 = n ÷ X 의 팀 수, 팀 수가 0 이면 0. Σn 은 하한 적용 전 X 의 줄 전부다.
- **API**(스펙 3.3): `GET /v1/statistics/patches` 는 선택할 수 있는 패치를 최신순으로 최대 3개 준다. 항목은 `patchDate`(`yyyy-MM-dd`)와 `lastBattleAt`(ISO 일시)이다. 통계 다섯 개(`/v1/statistics/brawler/result`, `/brawler/rank`, `/brawler/enemy/result`, `/brawler/pair/result`, `/brawler/trio/result`)는 `dateRange` 를 받지 않고 `patchDate`(필수)를 받는다. `/v1/statistics/pair/result`, `/v1/statistics/trio/result`, `/v1/statistics/brawler/result/daily` 는 없앤다. `/v1/statistics/brawler/item/ownership` 은 그대로다.
- **응답**: 2인 항목은 `brawler`, `pairBrawler`, `battleCount`, `pickRate`, `winRate`. 3인은 `pairBrawler` 대신 `pairBrawlers`. `tierScore`, `tier` 는 없다. 나머지 통계의 응답 모양은 그대로다.
- **선택할 수 있는 패치**: 다섯 통계 유형 모두의 체크포인트 줄에 최근 전투 일시가 있는 패치다. `lastBattleAt` 은 다섯 값 중 가장 이른 값이다. 통계 다섯 개는 선택할 수 있는 패치면 목록의 3개 밖이어도 받고, 아니면 404, 형식이 틀리거나 값이 없으면 400 이다. 옛 화면을 위한 호환 경로를 두지 않는다.
- **캐시**: 이름은 `CacheNames.STATISTICS`(30분) 그대로다. 키의 시작·끝 날짜를 패치 id 로 바꾸고 접두사 버전을 메서드마다 1 올린다(Task 8 의 표). 순위 키 둘은 지운다. 패치 목록도 같은 캐시에 둔다.
- **화면**(스펙 3.4): 주소는 `?patch=2026-11-11`, 가장 최근 패치면 생략한다. 옛 `?date=` 와 목록에 없는 값은 가장 최근 패치로 본다. 선택 항목의 표시는 "11월 11일 패치", 문구는 "최근 업데이트: 55분 전"(플레이어 화면과 같은 `formatRelativeTime`), 준비 안내는 "통계를 준비하고 있습니다". 패치 목록이 비었거나 못 받아도 렌더와 빌드가 실패하지 않는다.
- **바꾸지 않는 곳**: 상대(카운터) 통계의 집계와 화면, 1인 통계의 집계 규칙과 `BrawlerTierScore`·`TierGrade`, 봇 전투 판정과 감시, 패치 잡의 읽기·쓰기·범위 맞추기·체크포인트, `V261104b`, 프론트의 `TierBadge`·`parseBrawlerTier`·`compareBrawlerTier`, 조합 표의 픽률 자릿수(2인 2, 3인 3)·부제·빈 상태 문구·줄 색.
- **프론트 규칙**: `"use client"` 컴포넌트는 `src/api` 를 직접 부르지 않고 `src/hooks/queries/*` 를 거친다. 쿼리 키는 `src/hooks/queries/queryKeys.ts` 에서만 만든다. DTO 는 `src/api/types.ts`, 매퍼는 `src/domain/*/mappers.ts`. 테스트는 네트워크 경계(MSW)만 대신한다. UI 를 고치기 전에 `imstargg-frontend/DESIGN.md` 와 `imstargg-frontend/AGENTS.md` 를 읽는다.
- **백엔드 규칙**: 파일당 클래스 하나, 인자가 셋 이상이면 named arguments, 주석·KDoc·테스트 이름은 한국어, 비자명한 결정은 KDoc 에 남긴다. Service 가 다른 Service 를 부르지 않는다(패치일 확인은 `StatisticsQueryComposer` 가 한다). DB 는 H2 실 DB 를 쓰고 리포지토리를 mockk 로 바꾸지 않는다. 컨텍스트 테스트 서브클래스에 `@Tag("context")` 를 다시 달지 않는다. Redis 는 테스트에 없다(`redisCacheManager` 를 직접 부르지 않는다).
- **확인 명령**: 백엔드는 태스크마다 고친 모듈의 `ktlintFormat`, 이어서 따로 `ktlintCheck`, 그리고 `./gradlew compileTestKotlin`(모든 모듈의 컴파일). 프론트는 CI 가 `pnpm test:run` 만 돌리므로 태스크마다 `pnpm typecheck && pnpm lint && pnpm test:run` 을, 마지막에 `pnpm build` 를 로컬에서 돌린다. `pnpm` 이 "env: node: No such file" 로 죽으면 `/opt/homebrew/bin/pnpm` 을 직접 부른다.
- Kotlin 을 고치기 전에 `superdomain:conventions` 스킬을 읽는다. 새 이름은 `docs/superglossary/glossary.md` 의 단어로 짓는다. 이 계획에 적힌 이름은 사전과 대조한 것이니 그대로 쓴다(Task 2 가 "수축", Task 12 가 "준비"를 등록한다).
- 커밋은 Conventional Commits 이고 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 트레일러를 붙인다. `git add` 는 경로를 적어서 한다(`.agents/skills/release-management/` 는 이 작업의 파일이 아니다). 푸시하지 않는다.
- 구현자는 운영 DB 와 `.secrets/` 에 접근하지 않는다.

## 실행 전 확인 (컨트롤러)

- **브랜치**: `feature/patch-based-statistics-switch`(`origin/develop` `c74b5924` 에서 만들었다). 스펙과 이 계획 문서를 먼저 커밋한다: `docs: 패치 통계 전환 스펙과 구현 계획을 추가한다`. 옛 2단계 계획 파일은 이 커밋에서 지우고, 1단계 계획(`2026-11-13-patch-based-statistics-stage1.md`)의 머리말이 그 파일을 가리키는 링크를 이 계획으로 바꾼다.
- **`main` 과의 차이**: `origin/main` 이 `origin/develop` 보다 배포 태그 커밋만큼 앞서 있다. backmerge 를 언제 할지 사용자에게 묻는다. 코드 작업은 backmerge 를 기다리지 않는다.
- **운영 상태**(읽기 조회, 사용자 허락을 받고 메인 체크아웃의 `imstargg-tools/bin/db live` 로): `brawler_pair_battle_result_stats`, `brawler_trio_battle_result_stats` 가 0줄이고 `stats_checkpoint` 에 2인·3인 유형의 줄이 없다. 아니면 Task 4 의 마이그레이션 가드가 운영에서 멈추므로, 구현 전에 멈추고 사용자에게 알린다.
- **이름 대조**: 아래가 그대로 있어야 한다. 다르면 이 계획의 이름을 실제 이름으로 읽고, 차이를 기록한다.

```bash
git grep -n "enum class StatsType" -- imstargg-backend/core/core-enum
git grep -n "class StatsCheckpointEntity\|fun findAllByStatsType" -- imstargg-backend/infrastructure/db-core
git grep -n "class BrawlerPairBattleResultPatchStatsAggregator\|class PatchStatsAggregations\|class PatchStatsAggregatorParityTest" -- imstargg-backend/core/core-batch
git grep -n "PAIRS_PER_TEAM\|COMBO_BASELINE_WIN_RATE\|RANKING_TOP_N" -- imstargg-backend/core/core-api/src/main
git log --oneline -1 -- imstargg-frontend/app/brawlers/page.tsx   # bb773c0e 여야 한다(Task 10 이 그 앞 버전으로 되돌린다)
```

- **core-domain**: `imstargg-backend/core/core-domain` 모듈이 생겼으면 멈추고 사용자에게 알린다.
- **프론트**: `node_modules` 가 없으면 `pnpm install`. 3000 번 포트에 남은 서버가 있으면 E2E 전에 끈다.
- **커밋 시각**: 09시에서 18시 사이(KST)에 찍힌 커밋은 푸시·PR 전에 그 밖의 시각으로 옮긴다.

## Review Focus

1. **X 가 짝으로만 나오는 줄**(`(Y, X)`): X 의 화면에 섞이지 않는다. → Task 6 "조합은 X 기준 줄만 준다", Task 8 "X 가 짝인 줄은 읽지 않고 분모는 X 줄 합 ÷ 2 다".
2. **하한 아래 짝이 많은 브롤러**(희귀 브롤러, 상위 티어): 기준 승률과 픽률 분모에 하한 아래 항목이 들어가야 한다. → Task 2 "기준 승률은 하한 아래 항목까지 넣어 낸다", Task 8 "픽률 분모는 X 줄 합 ÷ 2 이고 하한 아래 항목도 들어간다".
3. **채워진 조합 테이블에 마이그레이션을 다시 적용**: 줄을 지우지 않고 멈춘다. → Task 4 Step 4 "줄이 있으면 가드가 멈춘다".
4. **패치 목록은 받았는데 통계 조회가 실패한 서버 렌더**(404·500·시간 초과): 페이지 오류나 빌드 실패가 아니라 준비 안내가 보인다. → Task 15, Task 16 "통계를 못 받으면 준비 안내를 보인다".
5. **주소의 `patch` 가 목록에 없는 값·틀린 형식·옛 `date=LAST_WEEK`**: 가장 최근 패치의 통계를 보이고 그 패치일로 요청한다. → Task 12 "목록에 없는 값은 가장 최근 패치다", Task 16 "주소의 패치가 목록에 없으면 가장 최근 패치로 조회한다".

## File Structure

`…db/` 는 `imstargg-backend/infrastructure/db-core/src/{main,test}/kotlin/com/imstargg/infrastructure/db/core/`, `res/` 는 `imstargg-backend/infrastructure/db-core/src/main/resources/`, `…api/` 는 `imstargg-backend/core/core-api/src/{main,test}/kotlin/com/imstargg/core/`, `…batch/` 는 `imstargg-backend/core/core-batch/src/{main,test}/kotlin/com/imstargg/core/batch/`, `…admin/` 은 `imstargg-backend/core/core-admin/src/{main,test}/kotlin/com/imstargg/core/admin/`, `…enum/` 은 `imstargg-backend/core/core-enum/src/{main,test}/kotlin/com/imstargg/core/enums/`, `fe/` 는 `imstargg-frontend/`, `afe/` 는 `imstargg-admin-frontend/` 다.

| 파일 | 책임 | Task |
|---|---|---|
| `…api/domain/statistics/ComboStatsPolicy.kt`, `BrawlerPairResultStatistics.kt`, `BrawlerTrioResultStatistics.kt`, `StatsRate.kt` | 하한, 상위 N, 수축 승률, 목록 순서, 픽률 | 1, 2, 8 |
| `…db/statistics/BrawlerPairBattleResultStatsEntity.kt`, `BrawlerTrioBattleResultStatsEntity.kt`, `res/schema.sql`, `res/db/migration/V{yyMMdd}a__…sql` | 조합 패치 테이블의 새 모양, 메모 not null | 4, 5 |
| `…batch/domain/statistics/patch/Brawler{Pair,Trio}BattleResultPatchStatsAggregator.kt`, 키 두 개, `…batch/job/statistics/patch/PatchStatsAggregations.kt` | X 기준 줄 생성, X 본인 트로피 | 4 |
| `…admin/application/brawlstars/AdminBrawlStarsPatchService.kt`, `afe/app/patches/**` | 메모의 빈 값 처리 | 5 |
| `…db/statistics/repository/Brawler*StatsJpaRepository*.kt` | 새 통계 테이블 조회(패치 하나, 합산 없음) | 6 |
| `…api/domain/statistics/StatisticsPatch*.kt`, `…api/application/statistics/StatisticsPatch*.kt` | 선택할 수 있는 패치의 규칙, 목록 조회와 캐시 | 7 |
| `…api/api/controller/v1/StatisticsController.kt`, `…api/api/query/StatisticsQueryComposer.kt`, `…api/application/statistics/Battle{Result,Rank}Statistics*.kt` | 엔드포인트, 패치로 조회 | 1, 7, 8 |
| `res/db/migration/V{yyMMdd}b__drop_old_stats.sql` | 전환을 확인한 뒤 적용하는 삭제 SQL | 9 |
| `fe/app/brawlers/[id]/_components/{Pair,Trio}StatsTable.tsx`, `fe/src/domain/statistics/{sort,tier,types,mappers}.ts` | 티어 열 제거, 순위 열 | 11 |
| `fe/src/domain/statistics/patch.ts`, `fe/app/_lib/loadStatsPatches.ts`, `fe/app/_components/statistics/Stats{FilterSelector,LastUpdated,Preparing}.tsx` | 패치 해석, 목록 받기, 선택 UI | 12, 13 |
| `fe/app/brawlers/**`, `fe/app/events/[id]/**` | 세 화면 | 10, 14, 15, 16 |

Task 1 부터 Task 9 까지가 백엔드, Task 10 부터 Task 17 까지가 프론트, Task 18 이 컨트롤러의 마무리다. 백엔드와 프론트는 서로의 코드를 읽지 않는다(프론트 테스트는 MSW 로 API 를 대신한다).

---
### Task 1: 전체 조합 순위 제거 (core-api, db-core)

**Files:**
- Delete: `…api/domain/statistics/PairResultRanking.kt`, `TrioResultRanking.kt`, `ComboResultRankingItem.kt`, `…api/api/controller/v1/response/ComboResultRankingItemResponse.kt` (main), `…api/domain/statistics/PairResultRankingTest.kt`, `TrioResultRankingTest.kt` (test)
- Modify (main): `…api/api/controller/v1/StatisticsController.kt`, `…api/api/query/StatisticsQueryComposer.kt`, `…api/application/statistics/BattleResultStatisticsService.kt`, `BattleResultStatisticsRepository.kt`, `BattleResultStatisticsRepositoryWithCache.kt`, `…api/domain/statistics/ComboStatsPolicy.kt`, `…db/statistics/repository/BrawlerPairBattleResultStatsBackupJpaRepositoryCustom.kt`, `…CustomImpl.kt`, `BrawlerTrioBattleResultStatsBackupJpaRepositoryCustom.kt`, `…CustomImpl.kt`
- Modify (test): `…api/api/controller/v1/StatisticsControllerTest.kt`, `…api/application/statistics/StatisticsCacheKeyTest.kt`, `BattleResultStatisticsRepositoryTest.kt`, `…api/config/CacheConfigSerializerTest.kt`, `…db/statistics/repository/ComboBattleResultStatsBackupJpaRepositoryCustomImplTest.kt`

**Interfaces:**
- Produces: `ComboStatsPolicy` 에 `BRAWLER_MIN_BATTLE_COUNT = 30L`, `BRAWLER_TOP_N = 200`, `COMBO_BASELINE_WIN_RATE` 만 남는다(마지막은 Task 2 가 지운다). 2인·3인 `…Backup…` 리포지토리 커스텀 인터페이스에는 `findAllByBrawler` 와 `sumTotalCount` 만 남는다(둘 다 Task 9 가 지운다).

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`StatisticsControllerTest`)

```kotlin
@Test
fun `전체 조합 순위 endpoint 는 삭제되어 404`() {
    listOf("/v1/statistics/pair/result", "/v1/statistics/trio/result").forEach { path ->
        mockMvc
            .get(path) {
                param("tierRange", "TROPHY_1000_PLUS")
                param("dateRange", "THIS_WEEK")
            }.andExpect {
                status { isNotFound() }
            }
    }
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.core.api.controller.v1.StatisticsControllerTest"`
Expected: 새 테스트가 FAIL(200).

- [ ] **Step 3: 순위 경로를 지운다**

- 위 Delete 파일을 지운다.
- 컨트롤러의 `getPairResultRanking`, `getTrioResultRanking`, 조립기의 같은 이름 두 함수와 `ComboResultRankingItem.toResponse`, 서비스·리포지토리·캐시 래퍼의 `get…/find…ResultRanking` 네 쌍을 지운다. 리포지토리의 `toPairResultCount` 가 순위에서만 쓰이면 함께 지운다.
- db-core 2인·3인 `…Backup…` 커스텀 인터페이스와 구현에서 `findAllHavingTotalCountAtLeast` 를 지운다.
- `ComboStatsPolicy`: `RANKING_MIN_BATTLE_COUNT`, `RANKING_TOP_N`, KDoc 표의 "전체 2인·3인 정렬" 행을 지운다.
- 테스트: 컨트롤러 테스트의 `pair ranking …`, `trio ranking …` 여섯 개와 `comboRankingItem` 도우미, 캐시 키 스냅샷의 두 줄, 직렬화 테스트의 `PairResultRanking 직렬화 라운드트립`, 리포지토리 테스트의 `findPairResultRanking …`, `findTrioResultRanking …` 세 개, db-core 의 `pair/trio findAllHavingTotalCountAtLeast …` 두 개를 지운다. 쓰이지 않게 된 import 도 지운다.

- [ ] **Step 4: 통과를 확인한다**

Run: `./gradlew :core:core-api:test :infrastructure:db-core:test compileTestKotlin`
Expected: BUILD SUCCESSFUL.

Run(저장소 루트): `git grep -n -E "ResultRanking|findAllHavingTotalCountAtLeast|RANKING_(MIN_BATTLE_COUNT|TOP_N)|pairResultRanking|trioResultRanking" -- 'imstargg-backend/**/*.kt'`
Expected: 출력 없음(종료 코드 1).

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-backend/core/core-api imstargg-backend/infrastructure/db-core/src
git commit -m "refactor(core-api): 전체 조합 순위 API 를 지운다"
```

---

### Task 2: 조합 등급 제거와 목록 순서 (core-api)

**Files:**
- Delete: `…api/domain/statistics/TierScore.kt` (main), `…api/domain/statistics/TierScoreTest.kt` (test)
- Create: `…api/domain/statistics/ComboStatsPolicyTest.kt` (test)
- Modify (main): `…api/domain/statistics/ComboStatsPolicy.kt`, `BrawlerPairResultStatistics.kt`, `BrawlerTrioResultStatistics.kt`, `…api/api/controller/v1/response/BrawlerPairResultStatisticsItemResponse.kt`, `BrawlerTrioResultStatisticsItemResponse.kt`, `…api/api/query/StatisticsQueryComposer.kt`, `docs/superglossary/glossary.md`
- Modify (test): `…api/domain/statistics/BrawlerPairResultStatisticsTest.kt`, `BrawlerTrioResultStatisticsTest.kt`, `…api/api/controller/v1/StatisticsControllerTest.kt`, `…api/config/CacheConfigSerializerTest.kt`

**Interfaces:**
- Consumes: `ResultCount`(`victoryCount`, `defeatCount`, `drawCount`, `totalCount`, `winRate`), `StatsRate.winRate`.
- Produces:

```kotlin
object ComboStatsPolicy {
    const val BRAWLER_MIN_BATTLE_COUNT = 30L
    const val BRAWLER_TOP_N = 200
    /** 목록 순서를 정하는 수축 승률의 수축 판 수. */
    const val SHRINKAGE_BATTLE_COUNT = 300.0
    fun baselineWinRate(resultCounts: Collection<ResultCount>): Double
    fun shrunkWinRate(resultCount: ResultCount, baselineWinRate: Double): Double
}

data class BrawlerPairResultStatisticsItem(
    val brawlerId: BrawlStarsId, val pairBrawlerId: BrawlStarsId,
    val battleCount: Long, val pickRate: Double, val winRate: Double,
)
data class BrawlerTrioResultStatisticsItem(
    val brawlerId: BrawlStarsId, val pairBrawlerIds: List<BrawlStarsId>,
    val battleCount: Long, val pickRate: Double, val winRate: Double,
)
```

- 두 `create` 의 시그니처(`brawlerId`, `totalTeamCount`, `counts`)는 이 Task 에서 바꾸지 않는다. Task 8 이 바꾼다.

- [ ] **Step 1: 용어 사전에 "수축" 을 더한다** (가나다순 위치)

```markdown
| 수축 | shrinkage |  |  | 표본이 적은 값을 기준 쪽으로 당김(수축 승률) |
```

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`ComboStatsPolicyTest`:

```kotlin
class ComboStatsPolicyTest {
    private fun count(victory: Long, defeat: Long, draw: Long = 0) =
        ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = draw)

    @Nested
    inner class BaselineWinRate {
        @Test
        fun `Σ승 ÷ Σ(승 + 패) 다`() {
            assertThat(ComboStatsPolicy.baselineWinRate(listOf(count(15, 15), count(282, 318), count(1200, 1800))))
                .isCloseTo(1497.0 / 3630.0, within(1e-12))
        }

        @Test
        fun `승 + 패 가 0 이면 기준은 50% 다`() {
            assertThat(ComboStatsPolicy.baselineWinRate(listOf(count(0, 0, draw = 5)))).isEqualTo(0.5)
            assertThat(ComboStatsPolicy.baselineWinRate(emptyList())).isEqualTo(0.5)
        }
    }

    @Nested
    inner class ShrunkWinRate {
        @Test
        fun `무승부까지 센 전투 수와 300 판으로 기준 쪽으로 당긴다`() {
            assertThat(ComboStatsPolicy.shrunkWinRate(count(12, 12, draw = 6), baselineWinRate = 0.4))
                .isCloseTo(135.0 / 330.0, within(1e-12))
        }

        @Test
        fun `전투가 없으면 기준 승률이다`() {
            assertThat(ComboStatsPolicy.shrunkWinRate(count(0, 0), baselineWinRate = 0.4)).isEqualTo(0.4)
        }
    }
}
```

`BrawlerPairResultStatisticsTest` 에 아래 도우미와 테스트를 더한다. `tierScore 내림차순이고 상위 200 개만 남는다` 와 `등급은 X 자기 평균이 아니라 전역 기준 승률 50% 로 수축한다` 는 지운다. 새 테스트는 아래 두 도우미로만 입력을 만든다(Task 8 은 도우미만 고친다).

```kotlin
// X = 1
private fun count(pairId: Long, victory: Long, defeat: Long) =
    BrawlerPairResultCount(
        brawler1Id = BrawlStarsId(1),
        brawler2Id = BrawlStarsId(pairId),
        resultCount = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = 0),
    )

private fun pairIdsOf(vararg counts: BrawlerPairResultCount): List<Long> =
    BrawlerPairResultStatistics
        .create(brawlerId = BrawlStarsId(1), totalTeamCount = 1000, counts = counts.toList())
        .items
        .map { it.pairBrawlerId.value }

@Test
fun `기준은 X 자기 평균 승률이다`() {
    // 기준을 50% 로 두면 2, 3, 4 순이다
    assertThat(pairIdsOf(count(2, 15, 15), count(3, 282, 318), count(4, 1200, 1800))).containsExactly(3L, 2L, 4L)
}

@Test
fun `기준 승률은 하한 아래 항목까지 넣어 낸다`() {
    // 하한 아래 100개를 빼고 기준을 내면 2, 3 순이다
    val belowFloor = (100L..199L).map { count(it, 0, 29) }
    assertThat(pairIdsOf(count(2, 15, 15), count(3, 282, 318), *belowFloor.toTypedArray())).containsExactly(3L, 2L)
}

@Test
fun `수축 승률이 같으면 전투 수 내림차순, 그다음 짝 id 오름차순이다`() {
    assertThat(pairIdsOf(count(4, 50, 50), count(3, 20, 20), count(2, 20, 20))).containsExactly(4L, 2L, 3L)
}

@Test
fun `수축 승률 내림차순이고 상위 200 개만 남는다`() {
    // 짝 k + 1 의 승은 k, 패는 201 이다. k 가 클수록 수축 승률이 높다
    val ids = pairIdsOf(*(1L..201L).map { count(it + 1, it, 201) }.toTypedArray())
    assertThat(ids).hasSize(200)
    assertThat(ids.first()).isEqualTo(202L)
    assertThat(ids.last()).isEqualTo(3L)
}

@Test
fun `빈 입력은 빈 목록이다`() {
    assertThat(pairIdsOf()).isEmpty()
}
```

`BrawlerTrioResultStatisticsTest` 에 같은 꼴의 도우미(X = 1, `count(pair1, pair2, victory, defeat)` 가 `BrawlerTrioResultCount(brawler1Id = 1, brawler2Id = pair1, brawler3Id = pair2, …)` 를 만든다)와 두 테스트를 더한다.

```kotlin
@Test
fun `기준은 X 자기 평균 승률이다`() {
    assertThat(pairIdsOf(count(2, 3, 15, 15), count(2, 4, 282, 318), count(3, 4, 1200, 1800)))
        .containsExactly(listOf(2L, 4L), listOf(2L, 3L), listOf(3L, 4L))
}

@Test
fun `수축 승률과 전투 수가 같으면 짝1, 짝2 순이다`() {
    assertThat(pairIdsOf(count(3, 4, 20, 20), count(2, 5, 20, 20), count(2, 4, 20, 20)))
        .containsExactly(listOf(2L, 4L), listOf(2L, 5L), listOf(3L, 4L))
}
```

`StatisticsControllerTest` 의 `pair result 응답 형태` 와 `brawler trio result 응답 형태` 에 더한다.

```kotlin
jsonPath("$.content[0].tierScore") { doesNotExist() }
jsonPath("$.content[0].tier") { doesNotExist() }
```

- [ ] **Step 3: 실패를 확인한다**

Run: `./gradlew :core:core-api:test --tests "com.imstargg.core.domain.statistics.*" --tests "com.imstargg.core.api.controller.v1.StatisticsControllerTest"`
Expected: FAIL(컴파일 오류 `baselineWinRate`, `shrunkWinRate` 없음).

- [ ] **Step 4: 구현한다**

- `ComboStatsPolicy`: 위 Interfaces 의 상수와 함수 둘을 더하고 `COMBO_BASELINE_WIN_RATE` 를 지운다. KDoc 표의 브롤러 기준 2인·3인 정렬을 "수축 승률 내림차순" 으로 바꾸고, "## 목록 순서" 절에 스펙 3.3 의 근거를 적는다: 300 은 1인 티어 점수의 수축 판 수에서 온 값이다. 기준이 X 자기 평균인 이유도 적는다. 조합 재설계 설계(`2026-11-04-combo-stats-redesign-design.md`) §8 8번의 0.5 고정은 등급과 전체 순위 때문이었고 둘이 없어졌다. 0.5 를 두면 평균 승률이 낮은 브롤러 화면에서 표본이 적은 조합이 위로 온다.
- `BrawlerPairResultStatistics`, `BrawlerTrioResultStatistics`: `TierScore` 계산과 `tierScore` 필드를 지운다. 기준 승률은 하한을 적용하기 전 `counts` 전부로 내고, Global Constraints 의 목록 순서로 정렬한다. 비교 기준을 두 파일에 따로 둔다(2인과 3인의 동점 규칙이 다르다). 수축 계산은 `ComboStatsPolicy` 함수만 쓴다.
- 응답 DTO 두 개에서 `tierScore`, `tier` 를 지우고 조립기의 매핑을 맞춘다. `TierScore.kt`, `TierScoreTest.kt` 를 지운다. `CacheConfigSerializerTest` 의 2인·3인 항목에서 `tierScore` 를 지운다.

- [ ] **Step 5: 통과를 확인한다**

Run: `./gradlew :core:core-api:test compileTestKotlin`
Expected: BUILD SUCCESSFUL.

Run(저장소 루트): `git grep -n -E "(^|[^A-Za-z])TierScore([^A-Za-z]|$)|COMBO_BASELINE_WIN_RATE" -- 'imstargg-backend/**/*.kt'`
Expected: 출력 없음(`BrawlerTierScore` 는 걸리지 않는다).

- [ ] **Step 6: 커밋한다**

```bash
git add imstargg-backend/core/core-api docs/superglossary/glossary.md
git commit -m "feat(core-api): 조합의 티어 점수를 빼고 목록을 수축 승률 순으로 낸다"
```

---

### Task 3: 옛 통계 잡을 지운다 (core-batch, 배포 값)

옛 잡을 먼저 지워야 Task 4 가 조합 키 클래스를 그 자리에서 바꿀 수 있다(옛 집계기와 새 집계기가 같은 키 클래스를 쓴다). core-api 는 core-batch 를 읽지 않으므로 이 Task 뒤에도 옛 테이블을 계속 조회한다.

**Files:**
- Delete: `…batch/job/statistics/{battleresult,battlerank,enemybattleresult,pairbattleresult,triobattleresult}/` 전부와 그 테스트
- Delete: `…batch/domain/statistics/` 의 옛 집계기 다섯(`BrawlerBattleResultStatsAggregator.kt`, `BrawlerBattleRankStatsAggregator.kt`, `BrawlerEnemyBattleResultStatsAggregator.kt`, `BrawlerPairBattleResultStatsAggregator.kt`, `BrawlerTrioBattleResultStatsAggregator.kt`), `BattleStatsAggregator.kt`, `BrawlerBattleStatsKey.kt`, `RankCountAccumulator.kt`, 그 테스트(`Brawler*StatsAggregatorTest` 다섯, `BattleStatsAggregatorChunkFlushTest`, `StatsBotBattleExclusionTest`), `…batch/domain/statistics/patch/PatchStatsAggregatorParityTest.kt`
- Modify: `…batch/job/PartitionRetentionLookbackTest.kt`, `…batch/job/PartitionManageJobConfig.kt`, `…batch/domain/statistics/patch/` 의 집계기 다섯(KDoc), `imstargg-deploy/apps/prod/core-batch/values.yaml`

**Interfaces:**
- Produces: core-batch 에 옛 통계 잡과 옛 집계기가 없다. 남는 것: `BrawlerEnemyBattleStatsKey`, `BrawlerPairBattleStatsKey`, `BrawlerTrioBattleStatsKey`, `ResultCountAccumulator`, `StarPlayerCountAccumulator`, `StatsBotBattlePolicy`, `StatsBotBattleMonitor`, `StatsBotLobbyMonitor`, `BattleStatsConstants`, `DateJobParameter`(패치 잡이나 다른 잡이 쓴다).

- [ ] **Step 1: 지운다.** 위 Delete 목록을 지운다.
- [ ] **Step 2: 남은 참조를 고친다.**
  - 패치 집계기 다섯의 KDoc 에서 "옛 집계기 … 와 규칙이 같다", "2단계에서 옛 것을 지운다", `PatchStatsAggregatorParityTest` 를 말하는 줄을 지운다.
  - `PartitionRetentionLookbackTest`: 주간 룩백 테스트를 지우고 보관과 기한의 테스트만 남긴다. `PartitionManageJobConfig` 의 `RETENTION_DAYS` KDoc 에서 주간 통계 이야기를 뺀다.
  - `values.yaml`: 옛 통계 CronJob 다섯 개(`battle-rank-stats`, `battle-result-stats`, `enemy-battle-result-stats`, `trio-battle-result-stats`, `pair-battle-result-stats`)를 뺀다. `partition-manage` 와 나머지는 그대로 둔다. **패치 통계 CronJob 은 여기서 넣지 않는다**(스펙 결정 9·10. 배포 값만 바꾸는 PR 로 따로 넣는다).
- [ ] **Step 3: 확인한다.** `./gradlew :core:core-batch:test compileTestKotlin` 통과. `ktlintFormat`, `ktlintCheck`.

Run(저장소 루트): `git grep -n -E "Brawler(BattleResult|BattleRank|EnemyBattleResult|PairBattleResult|TrioBattleResult)Stats(Aggregator|JobConfig|Task|Writer)([^A-Za-z]|$)|PatchStatsAggregatorParityTest|[^A-Za-z]BattleStatsAggregator|RankCountAccumulator" -- imstargg-backend/core/core-batch`
Expected: 출력 없음(`…PatchStatsAggregator` 는 걸리지 않는다).

Run(저장소 루트): `git grep -n -E "name: (battle-rank|battle-result|enemy-battle-result|trio-battle-result|pair-battle-result)-stats" -- imstargg-deploy`
Expected: 출력 없음.

- [ ] **Step 4: 커밋한다.** `refactor(backend)!: 옛 일별·주별 통계 잡을 지운다`

---

### Task 4: 조합 패치 테이블과 집계기를 브롤러 기준으로 (db-core, core-batch)

엔티티, 키, 집계기, 잡의 테이블 정의가 같은 컬럼 이름으로 묶여 있어 한 Task 다. 모듈마다 테스트를 먼저 고치고 구현한다.

**Files:**
- Modify (db-core main): `…db/statistics/BrawlerPairBattleResultStatsEntity.kt`, `BrawlerTrioBattleResultStatsEntity.kt`, `res/schema.sql`
- Create: `res/db/migration/V{yyMMdd}a__reshape_combo_patch_stats_and_patch_memo.sql`(`{yyMMdd}` 는 구현하는 날. 메모 부분은 Task 5 가 더한다)
- Modify (db-core test): `…db/statistics/PatchStatsEntityTest.kt`
- Modify (core-batch main): `…batch/domain/statistics/BrawlerPairBattleStatsKey.kt`, `BrawlerTrioBattleStatsKey.kt`, `…batch/domain/statistics/patch/BrawlerPairBattleResultPatchStatsAggregator.kt`, `BrawlerTrioBattleResultPatchStatsAggregator.kt`, `…batch/job/statistics/patch/PatchStatsAggregations.kt`
- Modify (core-batch test): `…batch/domain/statistics/patch/BrawlerPairBattleResultPatchStatsAggregatorTest.kt`, `BrawlerTrioBattleResultPatchStatsAggregatorTest.kt`, `PatchStatsBotBattleExclusionTest.kt`, 그리고 `…batch/job/statistics/patch/` 의 테스트 중 옛 컬럼·필드 이름을 쓰는 것

**Interfaces:**
- Consumes: Task 3 이 옛 집계기를 지워 두 키 클래스를 패치 집계기만 쓴다.
- Produces:

```kotlin
// db-core
class BrawlerPairBattleResultStatsEntity(brawlStarsPatchId: Long, tierRange: StatsTierRange,
    brawlerBrawlStarsId: Long, pairBrawlerBrawlStarsId: Long, resultCount: ResultCountEmbedded)
class BrawlerTrioBattleResultStatsEntity(brawlStarsPatchId: Long, tierRange: StatsTierRange,
    brawlerBrawlStarsId: Long, pairBrawler1BrawlStarsId: Long, pairBrawler2BrawlStarsId: Long, resultCount: ResultCountEmbedded)
// core-batch
data class BrawlerPairBattleStatsKey(val brawlerBrawlStarsId: Long, val pairBrawlerBrawlStarsId: Long, val tierRange: StatsTierRange)
data class BrawlerTrioBattleStatsKey(val brawlerBrawlStarsId: Long, val pairBrawler1BrawlStarsId: Long,
    val pairBrawler2BrawlStarsId: Long, val tierRange: StatsTierRange)
// PatchStatsAggregations 의 keyColumns (집계기가 내는 keys 와 같은 순서)
// 2인: listOf("tier_range", "brawler_brawlstars_id", "pair_brawler_brawlstars_id")
// 3인: listOf("tier_range", "brawler_brawlstars_id", "pair_brawler1_brawlstars_id", "pair_brawler2_brawlstars_id")
```

- [ ] **Step 1: db-core 테스트를 고친다.** `PatchStatsEntityTest` 의 오름차순 테스트 둘을 아래로 바꾼다. `같은 키의 줄을 두 번 넣으면 실패한다` 는 새 필드로 남긴다.
  - `2인 조합은 브롤러와 짝이 같으면 만들 수 없다`, `2인 조합은 브롤러가 짝보다 커도 만들 수 있다`(brawler 20, 짝 10 의 필드를 확인)
  - `3인 조합은 브롤러가 짝1 이나 짝2 와 같으면 만들 수 없다`(두 경우), `3인 조합은 짝1 이 짝2 보다 작지 않으면 만들 수 없다`(같음, 큼 두 경우), `3인 조합은 브롤러가 짝보다 커도 만들 수 있다`(brawler 5, 짝 1, 2)

Run: `./gradlew :infrastructure:db-core:test --tests '*PatchStatsEntityTest'`
Expected: FAIL(컴파일 오류).

- [ ] **Step 2: db-core 를 구현한다.**
  - 엔티티 둘: 필드, `@Table` 의 유니크(이름은 그대로, 컬럼은 `brawlstars_patch_id`, `tier_range`, `brawler_brawlstars_id`, 짝 컬럼 순), `init` 의 `require`(2인 `brawler != pairBrawler`, 3인 `brawler != 짝1 && brawler != 짝2 && 짝1 < 짝2`). 자리 인덱스 선언(`…__brawler2`, `…__brawler3`)을 지운다.
  - KDoc: 한 줄의 뜻을 스펙 3.1 로 고친다("(패치, 티어 구간)에서 X 가 이 짝과 한 팀이었던 전투의 승·패·무. 2인 조합 하나는 방향이 다른 두 줄, 3인 조합 하나는 세 줄이다. 상위 티어에서는 방향마다 값이 다르다"). 유니크가 X 기준 조회를 겸해 조회 인덱스가 없다는 것과, 조합당 한 줄에서 바꾼 이유(전체 조합 순위를 없앴고 상위 티어를 X 본인 트로피로 본다, 스펙 결정 4·5·6)를 적는다.

Run: `./gradlew :infrastructure:db-core:test --tests '*PatchStatsEntityTest'`
Expected: PASS.

- [ ] **Step 3: 마이그레이션과 `schema.sql` 을 쓴다.**
  - 새 파일은 한 트랜잭션이고 `set local lock_timeout = '3s'` 로 시작한다. 머리 주석에 적는다: 릴리스 날 앱 배포 전에 적용한다(스펙 4.2 의 2번), 두 테이블은 0줄이어야 한다, 다시 적용해도 결과가 같다.
  - 맨 앞의 가드는 아래 그대로다.

```sql
do $$
begin
    if exists (select 1 from brawler_pair_battle_result_stats)
        or exists (select 1 from brawler_trio_battle_result_stats)
        or exists (
            select 1 from stats_checkpoint
            where stats_type in ('BRAWLER_PAIR_BATTLE_RESULT', 'BRAWLER_TRIO_BATTLE_RESULT')
        ) then
        raise exception '2인·3인 패치 통계에 줄이나 체크포인트가 있다. 지우고 다시 만들 수 없다';
    end if;
end $$;
```

  - 이어서 `drop table if exists` 둘, 새 모양의 `create table` 둘과 유니크 인덱스 둘이다. 컬럼 순서와 CHECK 는 스펙 3.1 의 표, 제약 이름은 Global Constraints 를 따른다. 값 컬럼, identity id, 공통 컬럼은 지금 `schema.sql` 의 두 테이블과 같다. 자리 인덱스는 만들지 않는다.
  - `schema.sql` 의 두 테이블 DDL 과 주석을 같은 모양으로 고친다.
- [ ] **Step 4: 로컬 PostgreSQL 에서 확인한다.** 도커가 없으면 "확인하지 못함"으로 보고에 적는다.

```bash
docker run --rm -d --name pg-switch -e POSTGRES_PASSWORD=local postgres:18
# 뜰 때까지 기다린 뒤, 운영과 같은 상태(1.0.0 의 스키마)를 넣는다
git show origin/main:imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql \
  | docker exec -i pg-switch psql -U postgres -v ON_ERROR_STOP=1 -q
# 파일 적용도 같은 꼴이다: docker exec -i pg-switch psql -U postgres -v ON_ERROR_STOP=1 < <파일>
```

  - 새 파일을 두 번 적용한다 → 둘 다 종료 코드 0. `\d brawler_trio_battle_result_stats` 에 `pair_brawler1_brawlstars_id` 가 있고 `brawler1_brawlstars_id` 가 없다.
  - **줄이 있으면 가드가 멈춘다**: 3인 테이블에 줄 하나를 넣고 적용한다 → 예외로 끝나고 그 줄이 남아 있다. 줄을 지운 뒤, 이번에는 `stats_checkpoint` 에 `BRAWLER_PAIR_BATTLE_RESULT` 줄 하나를 넣고 적용한다 → 예외로 끝난다.
  - 새 `schema.sql` 을 빈 DB 에 두 번 적용한다 → 오류 없음.
  - 끝나면 `docker stop pg-switch`.
- [ ] **Step 5: core-batch 테스트를 고친다.** 지금 테스트의 도우미(`players(index, trophies = 1000)` 꼴)를 그대로 쓴다. 기대값은 `toCounts()` 의 `keys`(티어 구간, 브롤러, 짝) 다.

2인 집계기. 쌍 기대값은 `brawlerBrawlStarsId to pairBrawlerBrawlStarsId` 다.

| 테스트 | 입력 | 기대 |
|---|---|---|
| `2명 팀은 방향이 다른 줄 2개를 만든다` | 팀 `[2, 1]` | `(1, 2)`, `(2, 1)` |
| `3명 팀은 X 마다 짝 둘, 줄 6개를 만든다` | 팀 `[3, 1, 2]` | `(1, 2)`, `(1, 3)`, `(2, 1)`, `(2, 3)`, `(3, 1)`, `(3, 2)` |
| `5명 팀은 줄 20개를 만든다` | 팀 `1..5` | 20줄, 중복 없음 |
| `팀원이 1명이면 줄을 만들지 않는다` | 팀 `[1]` | 없음 |
| `티어 구간은 X 본인 trophies 로 정한다` | 1(3000), 2(1000), 3(2500) | 12줄. `(1, 2)` 는 1000+·2000+·3000+, `(2, 1)` 은 1000+, `(3, 2)` 는 1000+·2000+ |
| `적군 팀은 반대 결과로 집계한다` | 아군 `[1]`, 적 `[11, 12]`, VICTORY | `(11, 12)`, `(12, 11)` 이 각각 패 1 |
| `아군 팀은 전투 결과 그대로 집계한다` | `[1, 2]` | 두 줄 모두 승 1 |
| `키에 이벤트가 없어 다른 이벤트 전투가 같은 줄에 합산된다` | 지금 테스트의 입력 | 두 줄 모두 승 1, 패 1 |

3인 집계기. 기대값은 `(brawler; 짝1, 짝2)` 다.

| 테스트 | 입력 | 기대 |
|---|---|---|
| `3명 팀은 X 마다 줄 하나, 줄 3개를 만든다` | 팀 `[3, 1, 2]` | `(1; 2, 3)`, `(2; 1, 3)`, `(3; 1, 2)` |
| `티어 구간은 X 본인 trophies 로 정한다` | 1(3000), 2(1000), 3(2500) | 6줄. `(1; 2, 3)` 은 1000+·2000+·3000+, `(2; 1, 3)` 은 1000+, `(3; 1, 2)` 는 1000+·2000+ |
| `적군 팀은 반대 결과로 집계한다`, `아군 팀은 전투 결과 그대로 집계한다` | 지금 테스트의 입력 | 줄 3개씩, 결과 방향은 지금과 같다 |
| `인원이 3이 아닌 팀은 건너뛴다` | 지금 테스트 그대로 | 없음 |

  - `PatchStatsBotBattleExclusionTest`: `containsExactly(6, 18, 6, 2)` 를 `containsExactly(6, 18, 12, 6)` 으로 바꾼다(2인 6 + 6 = 12줄, 3인 3 + 3 = 6줄).
  - 잡 테스트: `git grep -n -E "brawler[123]BrawlStarsId|brawler[123]_brawlstars_id" -- imstargg-backend/core/core-batch/src/test` 로 찾아 새 이름으로 고친다. `PatchStatsTaskTest` 의 `다섯 유형이 각각 자기 테이블에 쓴다` 는 뜻을 그대로 두고 통과해야 한다(평소 읽기 뒤의 줄을 처음부터 집계한 값과 견준다).
  - `PatchStatsRangeAlignTest` 에 더한다: **`2인·3인 조합도 범위를 맞춘 뒤의 통계가 처음부터 다시 집계한 값과 같다`**. 지금 이 테스트 클래스는 1인 승률 유형만 돌린다. 팀이 3명이고 트로피가 서로 다른(1000, 2500, 3000) 결과형 전투를 11-04 부터 날마다 저장하고, 11-03 패치로 두 유형(`brawlerPairBattleResult`, `brawlerTrioBattleResult`)을 채운 뒤 11-11 패치를 등록해 다시 돌린다. 두 유형 모두 11-03 패치(4일부터 10일)와 11-11 패치(12일부터)의 테이블 줄이, 그 범위의 저장한 전투를 `PatchStatsTestSupport.expectedOf` 로 처음부터 집계한 값과 같다. `assertStats` 도우미가 1인 승률 유형에 묶여 있으면 유형을 인자로 받게 고친다.

Run: `./gradlew :core:core-batch:test`
Expected: FAIL(컴파일 오류).

- [ ] **Step 6: core-batch 를 구현한다.**
  - 2인: 팀의 플레이어마다 X 로 두고 같은 팀의 다른 플레이어마다 키를 만든다. 티어 구간은 `StatsTierRange.resolveAll(battleType, X 의 trophies)` 다. 같은 브롤러 id 가 둘이면 `require` 로 실패한다(지금 메시지 그대로).
  - 3인: 3명 팀만, 플레이어마다 X 로 두고 나머지 둘을 id 오름차순으로 짝1·짝2 에 넣는다. 티어 구간은 X 의 trophies 다. 중복 `require` 는 그대로다.
  - `toCounts()` 의 `keys` 순서는 Interfaces 의 `keyColumns` 와 같다. `PatchStatsAggregations` 의 두 `keyColumns` 를 바꾼다.
  - KDoc 의 "## 집계 키" 와 "## 티어 규칙" 을 바꾸고 "## 줄 수"(3대3 한 판에서 2인 12줄, 3인 6줄, 티어 구간 하나 기준)를 더한다. 키 클래스 KDoc 도 고친다.

- [ ] **Step 7: 통과를 확인한다.**

Run: `./gradlew :infrastructure:db-core:test :core:core-batch:test compileTestKotlin`, 이어서 `ktlintFormat`, `ktlintCheck`
Expected: BUILD SUCCESSFUL.

Run(저장소 루트): `git grep -n -E "brawler[123]BrawlStarsId|brawler[123]_brawlstars_id" -- imstargg-backend/core/core-batch`
Expected: 출력 없음.

- [ ] **Step 8: 커밋한다.** `feat(backend)!: 2인·3인 패치 통계를 브롤러 기준 줄로 쌓는다`

---

### Task 5: 패치 메모를 not null 로 (db-core, core-admin, 관리자 화면)

**Files:**
- Modify (main): `…db/brawlstars/patch/BrawlStarsPatchEntity.kt`, `res/schema.sql`, Task 4 의 마이그레이션 파일(끝에 더한다), `…admin/application/brawlstars/AdminBrawlStarsPatchService.kt`, `…admin/response/brawlstars/BrawlStarsPatchResponse.kt`
- Modify (관리자 화면): `afe/app/patches/_components/PatchFormDialog.tsx`, `afe/app/patches/page.tsx`, `afe/lib/api/brawlstars/patch.ts`, `afe/lib/types.ts`
- Test: `…admin/controller/brawlstars/AdminBrawlStarsPatchControllerTest.kt`, 그리고 `BrawlStarsPatchEntity(` 를 부르는 테스트(`…db/brawlstars/patch/repository/BrawlStarsPatchJpaRepositoryTest.kt`, `…batch/job/statistics/patch/PatchStatsTaskTest.kt`, `PatchStatsRangeAlignTest.kt`, `PatchStatsBotMonitorTest.kt`)

**Interfaces:**
- Produces:

```kotlin
class BrawlStarsPatchEntity(patchDate: LocalDate, memo: String)   // memo 컬럼은 nullable = false
fun update(patchDate: LocalDate, memo: String)
data class BrawlStarsPatchResponse(…, val memo: String)
// 요청 둘의 memo 는 지금처럼 String? = null 로 받는다. 빠지거나 null 이면 서비스가 빈 문자열로 바꾼다.
```

```ts
// afe/lib/types.ts, afe/lib/api/brawlstars/patch.ts
memo: string;   // 응답과 요청 모두 null 이 아니다
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `AdminBrawlStarsPatchControllerTest` 에 더한다. 응답과 DB 의 값을 함께 본다.
  - `메모 없이 등록하면 빈 문자열로 저장한다`(요청에 `memo` 가 없다 → `$.memo` 가 `""`)
  - `메모가 null 이면 빈 문자열로 저장한다`
  - `공백만 있는 메모는 빈 문자열로 저장한다`(`"   "`)
  - `메모의 앞뒤 공백은 뗀다`(`" 밸런스 "` → `"밸런스"`)
  - `메모를 비우는 수정은 빈 문자열로 저장한다`(메모가 있던 패치를 `""` 로 수정)
- [ ] **Step 2: 실패를 확인한다.** `./gradlew :core:core-admin:test --tests '*AdminBrawlStarsPatchControllerTest'` → 새 테스트가 FAIL(`$.memo` 가 null).
- [ ] **Step 3: 구현한다.**
  - 엔티티: `memo: String`, `@Column(name = "memo", length = 255, nullable = false)`. 엔티티를 만드는 테스트의 `null` 을 `""` 로 바꾼다.
  - 서비스의 `normalizeMemo`: `memo.orEmpty().trim()` 을 돌려주고 255자 검사는 그대로 둔다. 반환형은 `String` 이다.
  - 마이그레이션 파일 끝(같은 트랜잭션 안)에 더하고 머리 주석에도 적는다.

```sql
update brawlstars_patch set memo = '' where memo is null;
alter table brawlstars_patch alter column memo set default '';
alter table brawlstars_patch alter column memo set not null;
```

  - `schema.sql`: `memo varchar(255) not null default ''`.
  - 관리자 화면: 타입 둘을 `memo: string` 으로 바꾼다. `PatchFormDialog` 는 입력값을 그대로 보낸다(`memo === "" ? null : memo` 를 없앤다). 목록은 `p.memo || "-"` 로 보인다.
- [ ] **Step 4: 통과를 확인한다.** `./gradlew :core:core-admin:test :infrastructure:db-core:test :core:core-batch:test compileTestKotlin`, `ktlintFormat`, `ktlintCheck`. 관리자 화면은 테스트가 없으므로 `imstargg-admin-frontend/` 에서 `pnpm lint && pnpm exec tsc --noEmit && pnpm build`. 로컬 PostgreSQL 확인은 Task 4 Step 4 와 같은 방법으로 파일을 두 번 적용해 `brawlstars_patch.memo` 가 `not null default ''` 인지 본다.
- [ ] **Step 5: 커밋한다.** `feat(admin): 패치 메모를 not null 로 하고 빈 값은 빈 문자열로 둔다`

---

### Task 6: 새 통계 테이블 조회 (db-core)

**Files:**
- Create: `…db/statistics/repository/` 에 `BrawlerBattleResultStatsJpaRepository.kt`, `BrawlerBattleResultStatsJpaRepositoryCustom.kt`, `BrawlerBattleResultStatsJpaRepositoryCustomImpl.kt`, `BrawlerBattleRankStatsJpaRepository.kt`, `BrawlerEnemyBattleResultStatsJpaRepository.kt`, `BrawlerPairBattleResultStatsJpaRepository.kt`, `BrawlerTrioBattleResultStatsJpaRepository.kt`
- Test: `…db/statistics/repository/PatchStatsJpaRepositoryTest.kt`

**Interfaces:**
- Consumes: 새 엔티티 다섯(2인·3인은 Task 4 의 모양), 지금 있는 `BrawlerEventResultProjection`.
- Produces(모두 `JpaRepository<엔티티, Long>` 를 잇는다):

```kotlin
// BrawlerBattleResultStatsJpaRepositoryCustom
fun findAllByPatch(brawlStarsPatchId: Long, tierRange: StatsTierRange, eventBrawlStarsId: Long?): List<BrawlerEventResultProjection>
// 나머지 넷은 파생 쿼리이고 엔티티를 그대로 준다(키마다 한 줄이라 합산이 없다)
// BrawlerBattleRankStatsJpaRepository
fun findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(brawlStarsPatchId: Long, tierRange: StatsTierRange, eventBrawlStarsId: Long): List<BrawlerBattleRankStatsEntity>
// BrawlerEnemyBattleResultStatsJpaRepository, BrawlerPairBattleResultStatsJpaRepository, BrawlerTrioBattleResultStatsJpaRepository (반환은 각자의 엔티티)
fun findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(brawlStarsPatchId: Long, tierRange: StatsTierRange, brawlerBrawlStarsId: Long): List<…Entity>
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `DbCoreContextTest` 를 상속하고 새 엔티티를 직접 저장한다.
  - "패치와 티어 구간이 같은 줄만 준다"(다른 패치, 다른 티어 구간의 줄을 섞는다. 유형마다 한 건)
  - "1인 승률은 이벤트를 주지 않으면 모든 이벤트의 줄을 준다", "이벤트를 주면 그 이벤트의 줄만 준다"
  - **"조합은 X 기준 줄만 준다"**: 2인은 `(10, 20)`, `(10, 30)` 과 X 가 짝인 `(20, 10)` 을 저장하고 X = 10 으로 조회하면 앞의 둘만 온다. 3인은 `(10; 20, 30)`, `(10; 20, 40)` 과 `(20; 10, 30)` 을 저장하고 앞의 둘만 온다.
  - "상대도 X 의 줄만 준다"
- [ ] **Step 2: 실패를 확인한다.** `./gradlew :infrastructure:db-core:test --tests '*PatchStatsJpaRepositoryTest'` → 컴파일 실패.
- [ ] **Step 3: 리포지토리를 만든다.** 1인 승률의 QueryDSL 은 옛 `BrawlerBattleResultStatsBackupJpaRepositoryCustomImpl` 과 같은 모양에서 날짜 조건을 `brawlStarsPatchId.eq` 로 바꾸고 `groupBy` 와 `sum` 을 뺀다.
- [ ] **Step 4: 통과를 확인한다.** 위 명령 → 통과. `ktlintFormat`, `ktlintCheck`.
- [ ] **Step 5: 커밋한다.** `feat(backend): 패치별 통계 테이블을 조회하는 리포지토리를 더한다`

---
### Task 7: 패치 목록 API

**Files:**
- Create: `…api/domain/statistics/StatisticsPatch.kt`, `StatisticsPatches.kt`, `StatisticsPatchCheckpoint.kt`
- Create: `…api/application/statistics/StatisticsPatchRepository.kt`, `StatisticsPatchRepositoryWithCache.kt`, `StatisticsPatchService.kt`
- Create: `…api/api/controller/v1/response/StatisticsPatchResponse.kt`
- Modify: `…api/api/controller/v1/StatisticsController.kt`, `…api/api/query/StatisticsQueryComposer.kt`
- Test: `…api/domain/statistics/StatisticsPatchesTest.kt`, `…api/application/statistics/StatisticsPatchRepositoryTest.kt`, `StatisticsPatchServiceTest.kt`, 그리고 기존 `StatisticsCacheKeyTest.kt`, `…api/config/CacheConfigSerializerTest.kt`, `…api/api/controller/v1/StatisticsControllerTest.kt`

**Interfaces:**
- Consumes: `BrawlStarsPatchJpaRepository.findAllByOrderByPatchDateDesc()`, `StatsCheckpointJpaRepository.findAll()`, `StatsType`, `CoreException(ErrorType.NOT_FOUND, …)`, `CacheNames.STATISTICS`, `ListResponse`.
- Produces:

```kotlin
data class StatisticsPatch(val id: Long, val patchDate: LocalDate, val lastBattleAt: Instant)
data class StatisticsPatchCheckpoint(val patchId: Long, val statsType: StatsType, val lastBattleAt: Instant?)
/** 선택할 수 있는 패치 전부. 최신순이다. */
data class StatisticsPatches(val patches: List<StatisticsPatch>) {
    fun recent(): List<StatisticsPatch>                     // 앞에서 RECENT_COUNT 개
    fun find(patchDate: LocalDate): StatisticsPatch?        // 3개 밖도 찾는다
    companion object {
        const val RECENT_COUNT = 3
        fun create(patchDates: Map<Long, LocalDate>, checkpoints: List<StatisticsPatchCheckpoint>): StatisticsPatches
    }
}
class StatisticsPatchRepository { fun findStatisticsPatches(): StatisticsPatches }           // @Repository @Transactional(readOnly = true)
class StatisticsPatchRepositoryWithCache { fun findStatisticsPatches(): StatisticsPatches }  // @Cacheable(cacheNames = [CacheNames.STATISTICS], key = "'v1:statisticsPatches'", sync = true)
class StatisticsPatchService {
    fun getRecentPatches(): List<StatisticsPatch>
    fun getPatch(patchDate: LocalDate): StatisticsPatch      // 없으면 CoreException(ErrorType.NOT_FOUND, "patchDate=$patchDate")
}
data class StatisticsPatchResponse(val patchDate: LocalDate, val lastBattleAt: Instant)
// StatisticsQueryComposer
fun getPatches(): ListResponse<StatisticsPatchResponse>
fun getPatch(patchDate: LocalDate): StatisticsPatch          // Task 8 이 쓴다
// StatisticsController
@GetMapping("/v1/statistics/patches") fun getPatches(): ResponseEntity<ListResponse<StatisticsPatchResponse>>
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `StatisticsPatchesTest`(순수 단위): "다섯 유형 모두에 최근 전투 일시가 있는 패치만 선택할 수 있다"(네 유형만 있는 패치, 다섯 줄 중 하나가 `null` 인 패치는 빠진다), "최근 업데이트는 다섯 값 중 가장 이른 값이다", "최신순으로 3개까지만 최근 목록에 든다"(패치 4개 → `recent()` 는 최신 3개), "3개 밖의 패치도 패치일로 찾는다", "선택할 수 없는 패치는 찾지 못한다", "체크포인트는 있는데 패치가 지워졌으면 넣지 않는다", "패치가 없으면 목록이 비어 있다".
  - `StatisticsPatchRepositoryTest`(`CoreApiContextTest`, H2): 패치와 체크포인트 줄을 저장하고 `findStatisticsPatches()` 가 위 규칙의 결과를 준다(선택할 수 있는 패치 하나, 없는 패치 하나).
  - `StatisticsPatchServiceTest`(`CoreApiContextTest`): "없는 패치일이면 NOT_FOUND 다", "선택할 수 없는 패치일이면 NOT_FOUND 다", "3개 밖의 패치일은 받는다".
  - `StatisticsCacheKeyTest`: `targets` 에 `StatisticsPatchRepositoryWithCache::class` 를 더하고 스냅샷에 `"StatisticsPatchRepositoryWithCache.findStatisticsPatches" to "'v1:statisticsPatches'"` 를 더한다.
  - `CacheConfigSerializerTest`: **"패치 목록이 캐시 직렬화를 왕복한다"**. `StatisticsPatches(listOf(StatisticsPatch(id = 2, patchDate = LocalDate.of(2026, 11, 11), lastBattleAt = Instant.parse("2026-11-20T00:10:00Z"))))` 를 캐시 직렬화기로 썼다 읽은 값이 같다.
  - `StatisticsControllerTest`: "패치 목록을 준다"(`$.content[0].patchDate == "2026-11-11"`, `$.content[0].lastBattleAt` 이 ISO 일시).
- [ ] **Step 2: 실패를 확인한다.** `./gradlew :core:core-api:test --tests '*StatisticsPatch*' --tests '*StatisticsCacheKeyTest' --tests '*CacheConfigSerializerTest' --tests '*StatisticsControllerTest'` → 컴파일 실패.
- [ ] **Step 3: 구현한다.** `StatisticsPatchRepository` 는 패치 목록과 체크포인트 줄 전부(유형 5 × 패치 수라 적다)를 읽어 `StatisticsPatches.create` 에 넘긴다. 규칙은 도메인에만 둔다.
- [ ] **Step 4: 통과를 확인한다.** 위 명령 → 통과. `ktlintFormat`, `ktlintCheck`.
- [ ] **Step 5: 커밋한다.** `feat(backend): 선택할 수 있는 패치와 최근 업데이트 일시를 주는 API 를 더한다`

---

### Task 8: 통계 다섯 개가 패치일을 받고 조합을 브롤러 기준 줄에서 읽는다 (core-api)

조회 대상이 옛 테이블에서 새 테이블로 바뀌면서 조합 결과 타입의 모양도 함께 바뀐다(조합당 한 줄 → X 기준 줄). 같은 타입을 쓰는 곳이 한꺼번에 바뀌므로 한 Task 다.

**Files:**
- Modify (main): `…api/api/controller/v1/StatisticsController.kt`, `…api/api/query/StatisticsQueryComposer.kt`, `…api/application/statistics/BattleResultStatisticsService.kt`, `BattleRankStatisticsService.kt`, `BattleResultStatisticsRepositoryWithCache.kt`, `BattleRankStatisticsRepositoryWithCache.kt`, `BattleResultStatisticsRepository.kt`, `BattleRankStatisticsRepository.kt`, `…api/domain/statistics/BrawlerPairResultCount.kt`, `BrawlerTrioResultCount.kt`, `BrawlerPairResultStatistics.kt`, `BrawlerTrioResultStatistics.kt`, `StatsRate.kt`
- Delete: `…api/domain/statistics/BrawlerResultDailyCount.kt`, `BrawlerResultDailyStatistics.kt`, `…api/api/controller/v1/response/BrawlerResultDailyStatisticsResponse.kt`, `…api/infrastructure/jpa/RankCountsEmbeddedExtensions.kt`
- Test: `…api/api/controller/v1/StatisticsControllerTest.kt`, `…api/application/statistics/BattleResultStatisticsRepositoryTest.kt`, `BattleRankStatisticsRepositoryTest.kt`, `StatisticsCacheKeyTest.kt`, `…api/api/query/StatisticsQueryComposerTest.kt`(새로 만든다), `…api/domain/statistics/BrawlerPairResultStatisticsTest.kt`, `BrawlerTrioResultStatisticsTest.kt`, `StatsRateTest.kt`

**Interfaces:**
- Consumes: Task 6 의 리포지토리, Task 7 의 `StatisticsQueryComposer.getPatch(patchDate)`, Task 2 의 `ComboStatsPolicy` 와 항목 타입.
- Produces:

```kotlin
data class BrawlerPairResultCount(val brawlerId: BrawlStarsId, val pairBrawlerId: BrawlStarsId, val resultCount: ResultCount)
data class BrawlerTrioResultCount(val brawlerId: BrawlStarsId, val pairBrawler1Id: BrawlStarsId,
    val pairBrawler2Id: BrawlStarsId, val resultCount: ResultCount)
BrawlerPairResultStatistics.create(counts: List<BrawlerPairResultCount>): BrawlerPairResultStatistics
BrawlerTrioResultStatistics.create(counts: List<BrawlerTrioResultCount>): BrawlerTrioResultStatistics
StatsRate.PAIRS_PER_BRAWLER = 2   // PAIRS_PER_TEAM(3) 을 대신한다
StatsRate.pairTeamCount(pairSlotSum: Long): Long = pairSlotSum / PAIRS_PER_BRAWLER
```

  - 컨트롤러 5곳: `@RequestParam dateRange: StatsDateRange` → `@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) patchDate: LocalDate`.
  - Composer 5곳: `dateRange` 인자 → `patchDate: LocalDate`. 맨 앞에서 `getPatch(patchDate)` 로 패치를 구하고 Service 에 `patchId = patch.id` 를 넘긴다.
  - Service·WithCache·Repository 의 메서드 다섯: `startDate`, `endDate`(Service 는 `dateRange`) 인자 → `patchId: Long`. 두 Service 에서 `Clock` 의존을 뺀다.
  - 캐시 키(전부):

| 메서드 | 키 |
|---|---|
| `findBrawlerResultStatistics` | `'v5:brawlerResultStats:' + #eventId + ':' + #tierRange + ':' + #patchId` |
| `findBrawlerPairResultStatistics` | `'v4:brawlerPairResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId` |
| `findBrawlerTrioResultStatistics` | `'v2:brawlerTrioResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId` |
| `findBrawlerEnemyResultStatistics` | `'v4:brawlerEnemyResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId` |
| `findBrawlerRankStatistics` | `'v2:brawlerRankStats:' + #eventId + ':' + #tierRange + ':' + #patchId` |

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `StatisticsControllerTest`: 모든 요청의 `dateRange=THIS_WEEK` 를 `patchDate=2026-11-11` 로 바꾼다(Task 1 의 삭제 경로 테스트도). 더한다: **"패치일이 날짜 형식이 아니면 400 이다"**(`patchDate=2026-11-1`, `patchDate=LAST_WEEK`), **"패치일 없이 옛 기간만 보내면 400 이다"**(`dateRange=THIS_WEEK` 만), "일별 통계 경로는 없다"(`/v1/statistics/brawler/result/daily` → 404), "옛 기간 파라미터가 함께 와도 무시한다". `@MockkBean Clock` 을 뺀다.
  - `StatisticsQueryComposerTest`(`CoreApiContextTest`, H2): "선택할 수 없는 패치일이면 NOT_FOUND 다"(통계 메서드 다섯 각각), "선택할 수 있는 패치일이면 그 패치의 통계를 준다"(1인 승률 한 건을 저장하고 응답에 그 브롤러가 있다).
  - 2인·3인 통계 테스트: Task 2 의 도우미 둘을 새 타입과 `create(counts)` 로 바꾸고(X = 1), `statisticsOf(vararg counts)`(= `create(counts.toList())`)를 더한다. `X 가 brawler2 이면 pairBrawlerId 는 brawler1 이다`, `totalTeamCount 0 이면 pickRate 0` 을 지우고, 3인의 `X 가 brawler3 이면 …` 은 `pairBrawlerIds 는 짝1, 짝2 순이다` 로 바꾼다. 분모 테스트를 아래로 바꾼다.

```kotlin
@Test
fun `픽률 분모는 X 줄 합 ÷ 2 이고 하한 아래 항목도 들어간다`() {
    // Σn = 40 + 30 + 20 = 90 → X 의 팀 45
    val items = statisticsOf(count(2, 20, 20), count(3, 15, 15), count(4, 10, 10)).items
    assertThat(items.map { it.pairBrawlerId.value to it.pickRate })
        .containsExactlyInAnyOrder(2L to 40.0 / 45, 3L to 30.0 / 45)
}
```

    3인: `(2, 3)` 40, `(2, 4)` 30, `(3, 4)` 20 → 분모 90, `(2, 3)` 은 40 ÷ 90, `(2, 4)` 는 30 ÷ 90, `(3, 4)` 는 빠진다. 테스트 이름은 `픽률 분모는 X 줄 합 그대로이고 하한 아래 항목도 들어간다`.
  - `StatsRateTest`: `PairTeamCount` 를 `X 의 2인 줄 합을 짝 수 2 로 나누고 나머지는 버린다`(11 → 5)로 바꾼다.
  - `BattleResultStatisticsRepositoryTest`, `BattleRankStatisticsRepositoryTest`: 새 엔티티와 `patchId` 로 다시 쓴다. "여러 날짜·주의 줄을 합산한다"는 케이스는 "다른 패치의 줄은 넣지 않는다"로 바꾸고, 일별 케이스 두 건은 지운다. 2인 케이스는 하나로 바꾼다: X = 10 의 줄 `(10, 20)` 30, `(10, 30)` 30, `(10, 40)` 40(모두 승률 50%)과 `(20, 10)` 1000, 다른 티어 구간의 `(10, 20)` 500 을 저장한다. 결과는 짝 20, 30, 40 의 `battleCount` 30, 30, 40, `pickRate` 0.6, 0.6, 0.8 이다(분모 100 ÷ 2 = 50). 이름은 **`findBrawlerPairResultStatistics - X 가 짝인 줄은 읽지 않고 분모는 X 줄 합 ÷ 2 다`**. 3인은 `findBrawlerTrioResultStatistics - X 가 짝인 줄은 읽지 않는다`(`(10; 20, 30)` 40 과 `(20; 10, 30)` 1000 을 저장하고 X = 10 의 결과가 한 항목, `pickRate` 1.0 이다).
  - `StatisticsCacheKeyTest`: 스냅샷을 위 표로 바꾸고 일별 줄을 지운다.
- [ ] **Step 2: 실패를 확인한다.** `./gradlew :core:core-api:test --tests '*Statistics*' --tests '*StatsRateTest'` → 컴파일 실패.
- [ ] **Step 3: 구현한다.**
  - 리포지토리: Task 6 의 조회 결과를 도메인 타입으로 옮긴다. 2인·3인은 엔티티의 X·짝 필드를 그대로 옮기고, 전체 합 조회(`sumTotalCount`) 호출을 지운다. 1인 순위는 `entity.rankCounts()`(0번이 1위)로 `RankCount` 를 만든다. 옛 `RankCountsEmbedded.toMap()` 이 만들던 것과 같은 맵이어야 한다(먼저 그 함수를 읽고 0 인 순위를 같은 방식으로 다룬다).
  - 두 `create(counts)`: 픽률 분모를 Global Constraints 대로 `counts` 전부에서 낸다. 항목의 `brawlerId` 는 결과의 `brawlerId` 다. 3인의 `pairBrawlerIds` 는 `listOf(pairBrawler1Id, pairBrawler2Id)` 다. 두 파일이 평행 사본이라는 KDoc 은 남긴다.
  - `StatsRate`: `PAIRS_PER_TEAM` 을 `PAIRS_PER_BRAWLER = 2` 로 바꾸고 KDoc 을 "3명 팀에서 X 의 짝 수. X 의 팀 하나는 X 기준 2인 줄 둘로 쌓인다. 결과형 수집 모드가 모두 2×3 이라는 전제에서 나온다"로 고친다. `pairTeamCount` 와 `pickRate` 의 분모 KDoc 도 고친다.
  - 일별 통계의 메서드와 import 를 컨트롤러·Composer·Service·WithCache·Repository 에서 지운다.
- [ ] **Step 4: 통과를 확인한다.** `./gradlew :core:core-api:test` 전체 통과. `ktlintFormat`, `ktlintCheck`.

Run(저장소 루트): `git grep -n "dateRange\|StatsDateRange\|Daily" -- imstargg-backend/core/core-api/src/main`
Expected: 출력 없음.

Run(저장소 루트): `git grep -n -E "brawler[123]Id|sumTotalCount|PAIRS_PER_TEAM|Backup" -- imstargg-backend/core/core-api`
Expected: 출력 없음.

- [ ] **Step 5: 커밋한다.** `feat(backend)!: 통계 API 가 기간 대신 패치일을 받고 조합을 브롤러 기준 줄에서 읽는다`

---

### Task 9: 옛 통계 엔티티와 기간 옵션을 지운다 (db-core, core-enum)

Task 8 까지 끝나면 옛 통계 테이블과 기간 enum 을 쓰는 코드가 없다.

**Files:**
- Delete(core-enum): `…enum/StatsDateRange.kt`, `StatsWeekRange.kt`, `WeekRange.kt` 와 그 테스트
- Delete(db-core): `…db/statistics/Brawler*StatsBackupEntity.kt` 다섯, `…db/statistics/repository/Brawler*StatsBackupJpaRepository*.kt`, `BrawlerEnemyResultProjection.kt`, `BrawlerPairResultProjection.kt`, `BrawlerTrioResultProjection.kt`, `…db/statistics/RankCountsEmbedded.kt`, 그 테스트(`BrawlerPairBattleResultStatsBackupEntityTest`, `BrawlerTrioBattleResultStatsBackupEntityTest`, `ComboBattleResultStatsBackupJpaRepositoryCustomImplTest`, `RankCountsEmbeddedTest`, `StatsBackupEntityNameTest`)
- Modify: `res/schema.sql`(`_backup` 다섯 테이블의 DDL 삭제), `res/partition-manage.sql`(`create_month_partitions`, `drop_old_month_partitions` 삭제)
- Create: `res/db/migration/V{yyMMdd}b__drop_old_stats.sql`(`{yyMMdd}` 는 Task 4 의 파일과 같은 날짜)

**Interfaces:**
- Produces: 저장소에 `Backup`, `StatsDateRange`, `StatsWeekRange` 가 남지 않는다. `BrawlerEventResultProjection` 은 남는다(Task 6 이 쓴다). 삭제 SQL 파일의 이름은 배포 절과 PR 본문에 적는다.

- [ ] **Step 1: 삭제 SQL 을 쓴다.**
  - 머리 주석 첫 줄에 **"전환(core-api·프론트 배포)을 화면에서 확인한 뒤에만 적용한다. 되돌릴 수 없다. 다른 마이그레이션과 함께 적용하지 않는다"** 를 적는다. 이어서 "이 뒤로는 옛 통계로 돌아갈 수 없다", "`_legacy` 둘은 `V261104b` 가 지운다. 같은 날 이어서 적용한다"를 적는다.
  - 본문: `drop table if exists {t}_backup cascade` 다섯 개(월 파티션이 함께 지워진다), `drop sequence if exists {t}_backup_seq` 다섯 개, `drop function if exists create_month_partitions(…)`, `drop function if exists drop_old_month_partitions(…)`(인자 타입은 `res/partition-manage.sql` 에서 확인한다).
  - 2026-11-16 에 과거 트로피 줄을 옮겨 둔 보관 테이블 넷을 이름 그대로 지운다(운영 DB 에만 있고 `schema.sql` 에 없다): `brawler_battle_result_stats_backup_261116`, `brawler_battle_rank_stats_backup_261116`, `brawler_enemy_battle_result_stats_backup_261116`, `brawler_pair_battle_result_stats_backup_261116`.
  - 파일 끝에 주석으로 확인 조회를 적는다: `select relname from pg_class where relkind in ('r', 'p') and relname ~ '_backup';` 가 0줄이어야 한다.
- [ ] **Step 2: 로컬 PostgreSQL 에서 확인한다.** Task 4 Step 4 와 같은 방법으로 컨테이너를 띄워 `origin/main` 의 `schema.sql` 과 `partition-manage.sql` 을 넣고, 보관 테이블 넷을 `create table … (like …)` 로 흉내 내 만든 뒤 삭제 SQL 을 두 번 적용한다. 기대: 둘 다 오류 없이 끝나고, 위 확인 조회가 0줄이며, 새 통계 테이블 다섯과 `stats_checkpoint` 는 남아 있다. 도커가 없으면 "확인하지 못함"으로 적는다.
- [ ] **Step 3: 코드를 지운다.** 지운 뒤 남은 참조를 고친다. KDoc 과 주석에 남은 옛 클래스 이름(`StatsWeekRange` 등)을 지운다.
- [ ] **Step 4: 확인한다.** `./gradlew test ktlintCheck` 전체 통과.

Run(저장소 루트): `git grep -nE "Backup(Entity|JpaRepository)|StatsDateRange|StatsWeekRange|WeekRange|RankCountsEmbedded|_backup|month_partitions" -- imstargg-backend ':!imstargg-backend/infrastructure/db-core/src/main/resources/db/migration' ':!imstargg-backend/docs'`
Expected: 출력 없음(`imstargg-backend/docs` 의 전략 문서는 Task 18 이 고친다).

- [ ] **Step 5: 커밋한다.** `refactor(backend)!: 옛 통계 엔티티와 기간 옵션을 지운다`

---
### Task 10: 브롤러 목록의 조합 탭 제거 (프론트)

**Files:**
- Delete: `fe/app/brawlers/_components/BrawlerMetaViewTabs.tsx`, `ComboRankingTable.tsx`, `fe/app/brawlers/_lib/loadBrawlerMetaView.ts`, `fe/tests/unit/app/brawlers/loadBrawlerMetaView.test.ts`, `fe/tests/unit/components/statistics/BrawlerMetaViewTabs.test.tsx`, `ComboRankingTable.test.tsx`
- Modify: `fe/app/brawlers/page.tsx`, `fe/src/domain/statistics/enums.ts`, `fe/src/api/endpoints/statistics.ts`, `fe/src/api/types.ts`, `fe/src/domain/statistics/types.ts`, `fe/src/domain/statistics/mappers.ts`, `fe/src/hooks/queries/queryKeys.ts`, `fe/tests/unit/domain/statistics/enums.test.ts`, `mappers.test.ts`

- [ ] **Step 1: 페이지를 조합 탭 이전으로 되돌린다**

`page.tsx` 는 탭을 더한 커밋 `bb773c0e` 뒤로 바뀌지 않았다. 저장소 루트에서 되돌린다. 되돌린 페이지는 아직 기간(`dateRange`)으로 조회하고, Task 15 가 패치로 바꾼다.

```bash
git show bb773c0e^:imstargg-frontend/app/brawlers/page.tsx > imstargg-frontend/app/brawlers/page.tsx
```

- [ ] **Step 2: 조합 순위와 뷰를 지운다**

- 위 Delete 파일을 지운다(`_lib` 폴더가 비면 함께).
- `enums.ts`: `BRAWLER_META_VIEWS`, `BrawlerMetaView`, `BRAWLER_META_VIEW_LABELS`, `DEFAULT_BRAWLER_META_VIEW`, `parseBrawlerMetaView`. `parseEnum` 의 `normalize` 인자를 쓰는 곳이 없어지면 인자도 지운다.
- `endpoints/statistics.ts`: `ComboRankingParams`, `pairRanking`, `trioRanking`. `api/types.ts`: `ComboResultRankingItemResponse`. `domain/statistics/types.ts`: `ComboRankingStat`. `mappers.ts`: `toComboRankingStat` 과 import. `queryKeys.ts`: `pairRanking`, `trioRanking`.
- 테스트: `enums.test.ts` 의 뷰 테스트, `mappers.test.ts` 의 `toComboRankingStat` 테스트.

- [ ] **Step 3: 확인한다**

Run: `pnpm typecheck && pnpm lint && pnpm test:run`
Expected: 모두 PASS.

Run(저장소 루트): `git grep -n -E "pairRanking|trioRanking|ComboRanking|ComboResultRanking|BrawlerMetaView|BRAWLER_META_VIEW|loadBrawlerMetaView" -- imstargg-frontend`
Expected: 출력 없음.

- [ ] **Step 4: 커밋한다**

```bash
git add imstargg-frontend
git commit -m "refactor(frontend): 브롤러 목록의 2인·3인 조합 탭을 지운다"
```

---

### Task 11: 브롤러 상세의 2인·3인 표 (프론트)

**Files:**
- Modify: `fe/app/brawlers/[id]/_components/PairStatsTable.tsx`, `TrioStatsTable.tsx`, `fe/src/domain/statistics/sort.ts`, `tier.ts`, `types.ts`, `mappers.ts`, `fe/src/api/types.ts`
- Modify (test): `fe/tests/unit/components/statistics/PairStatsTable.test.tsx`, `TrioStatsTable.test.tsx`, `fe/tests/unit/domain/statistics/sort.test.ts`, `tier.test.ts`, `mappers.test.ts`, `fe/tests/components/BrawlerStatsPanel.test.tsx`, `fe/tests/e2e/statistics.spec.ts`(주석만)

**Interfaces:**
- Produces:

```ts
export const COMBO_SORT_BYS = ["RANK", "WIN_RATE", "PICK_RATE", "BATTLE_COUNT"] as const;
export const COMBO_SORT_LABELS: Record<ComboStatsSortBy, string>; // RANK: "순위", 나머지는 그대로
/** 응답 순서를 1부터 rank 로 붙인다. */
export function withRank<T>(items: T[]): (T & { rank: number })[];
/** 새 열을 처음 고를 때의 순서. RANK 는 ASC, 나머지는 DESC. */
export function initialComboSortOrder(sortBy: ComboStatsSortBy): SortOrder;
export function sortComboStats<T extends { rank: number; winRate: number; pickRate: number; battleCount: number }>(
  items: T[], sortBy: ComboStatsSortBy, order: SortOrder): T[];
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`PairStatsTable.test.tsx` 의 도우미를 `pair(pairBrawler, winRate)` 로 바꾸고(`battleCount: 100, pickRate: 0.1`) 테스트를 아래로 바꾼다. 픽률 자릿수 테스트는 남긴다.

```tsx
it("티어 열이 없다", () => {
  render(<PairStatsTable items={[pair(shelly, 0.55)]} />);
  expect(screen.queryByLabelText(/티어$/)).toBeNull();
  expect(screen.queryByRole("button", { name: /티어/ })).toBeNull();
});

it("기본 순서는 응답 순서다", () => {
  render(<PairStatsTable items={[pair(shelly, 0.45), pair(colt, 0.6)]} />);
  const rows = screen.getAllByRole("link");
  expect(rows[0]).toHaveAccessibleName(/쉘리/);
  expect(rows[1]).toHaveAccessibleName(/콜트/);
});

it("승률로 정렬해도 순위 값은 응답 순서 그대로다", async () => {
  render(<PairStatsTable items={[pair(shelly, 0.45), pair(colt, 0.6)]} />);
  await userEvent.click(screen.getByRole("button", { name: /승률/ }));
  const rows = screen.getAllByRole("link");
  expect(rows[0]).toHaveAccessibleName(/콜트/);
  expect(within(rows[0]).getByText("2")).toBeInTheDocument();
});

it("순위 머리글을 누르면 응답 순서로 돌아간다", async () => {
  render(<PairStatsTable items={[pair(shelly, 0.45), pair(colt, 0.6)]} />);
  await userEvent.click(screen.getByRole("button", { name: /승률/ }));
  await userEvent.click(screen.getByRole("button", { name: /순위/ }));
  const rows = screen.getAllByRole("link");
  expect(rows[0]).toHaveAccessibleName(/쉘리/);
  expect(within(rows[0]).getByText("1")).toBeInTheDocument();
});
```

`TrioStatsTable.test.tsx` 의 도우미를 `trio(pairBrawlers, winRate = 0.55)` 로 바꾸고 두 테스트를 더한다. 3인 행은 링크가 아니라 짝마다 링크가 있는 `div.data-row` 다.

```tsx
it("티어 열이 없다", () => {
  render(<TrioStatsTable items={[trio([shelly, colt])]} />);
  expect(screen.queryByLabelText(/티어$/)).toBeNull();
  expect(screen.queryByRole("button", { name: /티어/ })).toBeNull();
});

it("승률로 정렬해도 순위 값은 응답 순서 그대로다", async () => {
  render(<TrioStatsTable items={[trio([shelly, colt], 0.45), trio([colt, bull], 0.6)]} />);
  await userEvent.click(screen.getByRole("button", { name: /승률/ }));
  const firstRow = screen.getAllByRole("link")[0].closest(".data-row") as HTMLElement;
  expect(within(firstRow).getByRole("link", { name: "불" })).toBeInTheDocument();
  expect(within(firstRow).getByText("2")).toBeInTheDocument();
});
```

두 표에 "그릴 수 없어 숨기는 행이 있어도 번호가 비지 않는다"를 더한다(스펙 3.4). 3인 표에는 순위로 돌아가는 테스트도 더한다.

```tsx
// PairStatsTable.test.tsx
it("그리지 않는 행이 있어도 순위가 1 부터 이어진다", () => {
  render(
    <PairStatsTable
      items={[pair(shelly, 0.45), { ...pair(shelly, 0.5), pairBrawler: null }, pair(colt, 0.6)]}
    />,
  );
  const rows = screen.getAllByRole("link");
  expect(rows).toHaveLength(2);
  expect(within(rows[0]).getByText("1")).toBeInTheDocument();
  expect(within(rows[1]).getByText("2")).toBeInTheDocument();
});

// TrioStatsTable.test.tsx
it("그리지 않는 행이 있어도 순위가 1 부터 이어진다", () => {
  render(<TrioStatsTable items={[trio([shelly, colt]), trio([bull]), trio([colt, bull])]} />);
  const rows = screen.getAllByRole("link").map((l) => l.closest(".data-row") as HTMLElement);
  const uniqueRows = [...new Set(rows)];
  expect(uniqueRows).toHaveLength(2);
  expect(within(uniqueRows[0]).getByText("1")).toBeInTheDocument();
  expect(within(uniqueRows[1]).getByText("2")).toBeInTheDocument();
});

it("순위 머리글을 누르면 응답 순서로 돌아간다", async () => {
  render(<TrioStatsTable items={[trio([shelly, colt], 0.45), trio([colt, bull], 0.6)]} />);
  await userEvent.click(screen.getByRole("button", { name: /승률/ }));
  await userEvent.click(screen.getByRole("button", { name: /순위/ }));
  const firstRow = screen.getAllByRole("link")[0].closest(".data-row") as HTMLElement;
  expect(within(firstRow).getByRole("link", { name: "쉘리" })).toBeInTheDocument();
  expect(within(firstRow).getByText("1")).toBeInTheDocument();
});
```

`sort.test.ts`: `sortComboStats TIER_SCORE DESC` 를 `RANK ASC 는 응답 순서다` 로 바꾸고, `withRank` 가 1부터 붙이는지, `initialComboSortOrder` 가 RANK 에 ASC, WIN_RATE 에 DESC 인지 더한다. 나머지 조합 정렬 테스트의 입력에서 `tierScore` 를 `rank` 로 바꾼다.

Run: `pnpm test:run tests/unit/components/statistics tests/unit/domain/statistics/sort.test.ts`
Expected: FAIL.

- [ ] **Step 2: 구현한다**

- `sort.ts`: Interfaces 대로. `sortComboStats` 의 기본 분기는 `RANK` 다.
- `PairStatsTable`, `TrioStatsTable`: 기본값 `initialSort = "RANK"`, `initialOrder = "ASC"`. 정렬 대상은 그릴 수 있는 행에 `withRank` 로 순위를 붙인 것이다. 다른 열을 고르면 `initialComboSortOrder(column)` 로 순서를 정한다. 순위 머리글을 `SortableHeader`(`column="RANK"`)로 바꾸고, 순위 칸은 `it.rank` 를 보인다. 그릴 수 없어 숨기는 행(2인은 `pairBrawler` 가 null, 3인은 `pairBrawlers` 가 둘이 아님)을 먼저 거른 뒤 `withRank` 로 순위를 붙인다. 번호가 비지 않는다(스펙 3.4). 티어 머리글과 `TierBadge` 칸을 지우고 두 그리드에서 티어 열(32px, sm 56px)을 뺀다.
- `api/types.ts`, `domain/statistics/types.ts`, `mappers.ts`: 2인·3인의 `tierScore`, `tier` 를 지운다. `tier.ts` 의 `parseTier` 와 `tier.test.ts` 의 `parseTier` 테스트를 지운다.
- `mappers.test.ts` 의 2인·3인 기대값과 `BrawlerStatsPanel.test.tsx` 의 조합 픽스처에서 `tierScore`, `tier` 를 지운다.
- `statistics.spec.ts` 의 주석 "초기 정렬은 티어(TIER_SCORE DESC)" 를 "초기 정렬은 순위(RANK ASC)" 로 바꾼다. 테스트 동작은 그대로다.

- [ ] **Step 3: 확인한다**

Run: `pnpm typecheck && pnpm lint && pnpm test:run`
Expected: 모두 PASS.

Run(저장소 루트): `git grep -n -E "TIER_SCORE|parseTier\(|tierScore|TierBadge" -- ':(literal)imstargg-frontend/app/brawlers/[id]/_components/PairStatsTable.tsx' ':(literal)imstargg-frontend/app/brawlers/[id]/_components/TrioStatsTable.tsx'`
Run(저장소 루트): `git grep -n -E "TIER_SCORE|parseTier\(" -- imstargg-frontend`
Expected: 둘 다 출력 없음. `sort.ts` 의 `tierScore` 는 1인의 `compareBrawlerTier` 가 쓰므로 남는다.

- [ ] **Step 4: 커밋한다**

```bash
git add imstargg-frontend
git commit -m "feat(frontend): 조합 표에서 티어를 빼고 응답 순서를 순위 열로 보인다"
```

---

### Task 12: 프론트의 패치 기반 (더하기만)

Task 12 부터 Task 17 까지는 모든 태스크가 `pnpm typecheck && pnpm lint && pnpm test:run` 통과로 끝난다. 그래서 새 것을 먼저 옛 것 옆에 더하고(Task 12, 13), 화면을 하나씩 옮긴 뒤(Task 15, 16), 쓰는 곳이 없어진 옛 것을 마지막에 지운다(Task 17).

**Files:**
- Create: `fe/src/domain/statistics/patch.ts`, `fe/app/_lib/loadStatsPatches.ts`
- Modify: `fe/src/api/types.ts`, `fe/src/api/endpoints/statistics.ts`, `fe/src/hooks/queries/queryKeys.ts`, `docs/superglossary/glossary.md`
- Test: `fe/tests/unit/domain/statistics/patch.test.ts`, `fe/tests/unit/app/loadStatsPatches.test.ts`

**Interfaces:**
- Produces:

```ts
// src/api/types.ts
export interface StatisticsPatchResponse { patchDate: string; lastBattleAt: string }
// src/domain/statistics/patch.ts
export interface StatsPatch { patchDate: string; lastBattleAt: string }   // patchDate 는 yyyy-MM-dd
/** 주소의 값이 목록에 있으면 그 패치일, 없거나 값이 없으면 목록의 첫 항목, 목록이 비었으면 null. */
export function resolvePatchDate(patches: StatsPatch[], value: string | null | undefined): string | null
export function isRecentPatchDate(patches: StatsPatch[], patchDate: string): boolean   // 목록의 첫 항목인가(주소에서 생략하는 기준)
export function formatPatchLabel(patchDate: string): string                            // "2026-11-11" → "11월 11일 패치"
export function toStatsPatch(dto: StatisticsPatchResponse): StatsPatch
// src/api/endpoints/statistics.ts
statisticsApi.patches(opts?: FetchOpts): Promise<ListResponse<StatisticsPatchResponse>>   // GET /v1/statistics/patches
// 통계 파라미터 타입 5개: dateRange 를 선택 값으로 바꾸고 patchDate?: string 을 더한다(전환 중에만. Task 17 이 dateRange 를 지우고 patchDate 를 필수로 한다).
// src/hooks/queries/queryKeys.ts
queryKeys.statistics.patches()
// app/_lib/loadStatsPatches.ts (서버 전용)
export async function loadStatsPatches(): Promise<StatsPatch[]>   // 실패하면 빈 배열. revalidate 는 CACHE_SECONDS.SHORT
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `patches = [{ patchDate: "2026-11-11", … }, { patchDate: "2026-11-03", … }]`.
  - "목록에 있는 값은 그 패치다"(`"2026-11-03"` → `"2026-11-03"`)
  - **"목록에 없는 값은 가장 최근 패치다"**(`"2026-10-01"`, `"abc"`, `"LAST_WEEK"` → `"2026-11-11"`)
  - "값이 없으면 가장 최근 패치다"(`undefined`, `null`, `""`)
  - "목록이 비었으면 패치가 없다"(`null`)
  - "가장 최근 패치인지 안다", "패치일을 'n월 n일 패치'로 표시한다"(`"2026-11-11"` → `"11월 11일 패치"`, `"2026-01-05"` → `"1월 5일 패치"`)
  - `loadStatsPatches.test.ts`(MSW): "패치 목록을 받는다", "응답이 500 이면 빈 목록이다", "네트워크 오류면 빈 목록이다"
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/unit/domain/statistics/patch.test.ts tests/unit/app/loadStatsPatches.test.ts` → 모듈 없음으로 실패.
- [ ] **Step 3: 구현한다.** `formatPatchLabel` 은 문자열을 `-` 로 쪼개 만든다(`Date` 를 거치면 시간대에 따라 하루가 밀린다). Task 13 의 `StatsPreparing` 에 쓸 단어를 용어 사전(한글 열 코드포인트 순)에 등록한다: `| 준비 | prepare |  |  | 통계를 아직 보일 수 없을 때의 안내 |`.
- [ ] **Step 4: 통과를 확인한다.** `pnpm typecheck && pnpm lint && pnpm test:run`.
- [ ] **Step 5: 커밋한다.** `feat(frontend): 패치 목록의 타입과 패치 해석 함수를 더한다`

### Task 13: 새 선택 UI 와 최근 업데이트 (더하기만)

옛 `StatRangeSelector.tsx` 는 건드리지 않는다. 화면이 모두 옮겨 간 뒤 Task 17 이 지운다.

**Files:**
- Create: `fe/app/_components/statistics/StatsFilterSelector.tsx`, `StatsLastUpdated.tsx`, `StatsPreparing.tsx`
- Test: `fe/tests/unit/components/statistics/StatsFilterSelector.test.tsx`, `StatsLastUpdated.test.tsx`

**Interfaces:**
- Consumes: Task 12 의 `StatsPatch`, `formatPatchLabel`, `isRecentPatchDate`. 지금 있는 `formatRelativeTime`(`fe/src/lib/relativeTime.ts`), 티어 선택에 쓰는 `enums.ts` 의 티어 상수.
- Produces:

```tsx
type ViewProps = {
  tier: StatsTierRange;
  patchDate: string;
  patches: StatsPatch[];
  onSelect: (next: { tier: StatsTierRange; patchDate: string }) => void;
};
/** 내비게이션 훅이 없다. ISR 페이지의 클라이언트 패널이 쓴다. */
export function StatsFilterSelectorView(props: ViewProps)     // 티어 선택, 패치 선택(aria-label="패치 선택"), 그 옆에 StatsLastUpdated
/** 목록 페이지용. 고르면 router.replace 로 서버가 다시 그린다. */
export function StatsFilterSelector(props: { tier: StatsTierRange; patchDate: string; patches: StatsPatch[] })
export function StatsLastUpdated(props: { lastBattleAt: string })   // "최근 업데이트: 55분 전". 마운트 뒤에만 그린다
export function StatsPreparing()                                    // "통계를 준비하고 있습니다"
```

  `StatsFilterSelector` 는 주소를 쓸 때 가장 최근 패치면 `patch` 를 지우고, 옛 `date` 파라미터는 늘 지운다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `StatsFilterSelector.test.tsx`(옛 `StatRangeSelector.test.tsx` 를 본보기로): "지금 티어와 패치를 보인다"(패치는 "11월 11일 패치"), "패치를 고르면 그 패치일을 넘긴다", "티어를 고르면 패치는 그대로 넘긴다", "가장 최근 패치를 고르면 주소에서 patch 가 빠진다", "다른 패치를 고르면 주소에 patch 가 들어간다", "주소에 남은 옛 date 는 지운다", "고른 패치의 최근 업데이트를 보인다".
  - `StatsLastUpdated.test.tsx`: **"서버 렌더 결과에는 상대 시간이 없고 마운트 뒤에 나타난다"**(`renderToString` 결과에 "전"이 없고, `render` 뒤에는 `최근 업데이트: 55분 전` 이 있다. 시각은 `vi.setSystemTime` 으로 `lastBattleAt` 의 55분 뒤로 고정한다).
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/unit/components/statistics` → 모듈 없음으로 실패.
- [ ] **Step 3: 구현한다.** 티어 선택은 옛 선택 컴포넌트와 같은 모양으로 옮겨 적는다. 패치 선택은 기간 선택이 쓰던 shadcn `Select` 다(너비는 표시 길이에 맞춘다). 문구의 색은 `RenewalStatus` 와 같은 보조 텍스트 색이다.
- [ ] **Step 4: 통과를 확인한다.** `pnpm typecheck && pnpm lint && pnpm test:run`.
- [ ] **Step 5: 커밋한다.** `feat(frontend): 티어와 패치를 고르는 선택 UI 와 최근 업데이트 표시를 더한다`

### Task 14: 일별 추이를 지운다

패치 전환과 무관하게 먼저 지울 수 있다. 운영 API 의 일별 엔드포인트는 Task 8 이 나갈 때 사라진다.

**Files:**
- Modify: `fe/app/brawlers/[id]/page.tsx`, `fe/app/brawlers/[id]/_components/BrawlerStatsPanel.tsx`, `fe/src/hooks/queries/useBrawlerStats.ts`, `fe/src/api/endpoints/statistics.ts`, `fe/src/api/types.ts`, `fe/src/domain/statistics/mappers.ts`, `fe/src/domain/statistics/types.ts`, `fe/src/hooks/queries/queryKeys.ts`, `fe/package.json`, `fe/pnpm-lock.yaml`
- Delete: `fe/app/brawlers/[id]/_components/DailyTrendChart.tsx`, `fe/src/components/ui/chart.tsx`(쓰는 곳이 없어진다. knip 이 `src/components/ui/**` 를 보지 않으므로 손으로 지운다)
- Test: `fe/tests/components/BrawlerStatsPanel.test.tsx`, `fe/tests/unit/domain/statistics/mappers.test.ts`

**Interfaces:**
- Produces: `BrawlerStatsInitial { pair; trio; enemy }`(`daily` 없음), `useBrawlerStats` 가 `{ pair, trio, enemy }` 를 준다. `statisticsApi.daily`, `DailyParams`, `BrawlerResultDailyStatisticsResponse`, `DailyResultStat`, `toDailyResultStat`, `queryKeys.statistics.daily` 가 없다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `BrawlerStatsPanel.test.tsx` 에 "일별 트렌드가 없다"(그 제목이 화면에 없다), "일별 통계를 요청하지 않는다"(`*/v1/statistics/brawler/result/daily` 로 온 요청이 0건)를 더한다.
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/components/BrawlerStatsPanel.test.tsx` → 두 건 실패.
- [ ] **Step 3: 지운다.** 테스트의 일별 핸들러, `initial.daily`, `ResizeObserver` 대역과 `mappers.test.ts` 의 `toDailyResultStat` 케이스도 지운다. `pnpm remove recharts`. `git grep -n "recharts\|DailyTrend\|ui/chart\|daily\|Daily" -- imstargg-frontend/src imstargg-frontend/app imstargg-frontend/tests` → 통계의 일별 추이를 가리키는 것이 0건.
- [ ] **Step 4: 통과를 확인한다.** `pnpm typecheck && pnpm lint && pnpm test:run`.
- [ ] **Step 5: 커밋한다.** `feat(frontend)!: 브롤러 상세의 일별 추이 차트를 없앤다`

### Task 15: 브롤러 목록 화면 (`/brawlers`)

Task 10 이 이 페이지를 조합 탭 이전의 모습으로 되돌렸다. 페이지가 브롤러 목록과 1인 통계를 직접 받는다.

**Files:**
- Modify: `fe/app/brawlers/page.tsx`
- Test: `fe/tests/unit/app/brawlers/BrawlersPage.test.tsx`(새로 만든다)

**Interfaces:**
- Consumes: Task 12 의 `loadStatsPatches`, `resolvePatchDate`. Task 13 의 `StatsFilterSelector`, `StatsPreparing`. 지금 있는 `brawlerApi.list`, `statisticsApi.brawlerResult`, `toBrawlerResultStatistics`.
- Produces: 페이지의 기본 내보내기는 지금처럼 `Page({ searchParams })` 다.

  화면의 흐름: `brawlerApi.list` 와 `loadStatsPatches()` 를 함께 받는다 → `resolvePatchDate(patches, sp.patch)` → `null` 이면 선택 UI 없이 `StatsPreparing` → 아니면 `statisticsApi.brawlerResult({ tierRange, patchDate }, { next: { revalidate: CACHE_SECONDS.SHORT } })` 를 `try/catch` 로 감싸 받는다 → 실패하면 선택 UI(`StatsFilterSelector`)와 `StatsPreparing`, 성공하면 선택 UI 와 `BrawlerStatTable`. 머리말(제목, 티어 문구)과 광고는 어느 경우에도 그대로 보인다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** MSW 로 `/v1/brawlers`, `/v1/statistics/patches`, `/v1/statistics/brawler/result` 를 대신한다. 페이지는 `await Page({ searchParams: Promise.resolve({…}) })` 로 직접 불러 그 결과를 `render` 한다. 패치 목록은 `2026-11-11`, `2026-11-03` 둘이다.
  - "주소에 패치가 없으면 가장 최근 패치로 조회한다"(요청 주소에 `patchDate=2026-11-11` 이 있고 `dateRange` 가 없다)
  - "주소의 패치로 조회한다"(`patch=2026-11-03`)
  - "주소의 패치가 목록에 없으면 가장 최근 패치로 조회한다"(`patch=2026-10-01`)
  - "옛 date 파라미터는 무시한다"(`date=LAST_WEEK`)
  - "옛 view 파라미터가 있어도 브롤러 표를 보인다"(`view=pair`)
  - "패치 목록이 비었으면 준비 안내를 보이고 통계를 요청하지 않는다"
  - "패치 목록을 못 받으면 준비 안내를 보인다"(`/v1/statistics/patches` 가 500)
  - **"통계를 못 받으면 준비 안내를 보인다"**(통계 엔드포인트가 404, 500 각각. 페이지 호출이 던지지 않는다)
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/unit/app/brawlers` → 실패.
- [ ] **Step 3: 구현한다.** `parseDateRange` 와 옛 선택 UI(`StatRangeSelector`)를 이 페이지에서 쓰지 않는다.
- [ ] **Step 4: 통과를 확인한다.** `pnpm typecheck && pnpm lint && pnpm test:run`.
- [ ] **Step 5: 커밋한다.** `feat(frontend): 브롤러 목록의 통계를 패치로 조회한다`

### Task 16: 상세 화면 둘 (`/brawlers/[id]`, `/events/[id]`)

두 화면의 패널이 같은 필터 타입(`StatsFilter`)과 같은 주소 처리 방식을 쓴다. 한쪽만 옮기면 다른 쪽이 깨지므로 함께 옮긴다.

**Files:**
- Modify: `fe/src/hooks/queries/useBrawlerStats.ts`, `fe/src/hooks/queries/useEventStats.ts`
- Modify: `fe/app/brawlers/[id]/page.tsx`, `fe/app/brawlers/[id]/_components/BrawlerStatsPanel.tsx`
- Modify: `fe/app/events/[id]/_components/EventStatsSection.tsx`, `EventStatsPanel.tsx`
- Test: `fe/tests/components/BrawlerStatsPanel.test.tsx`, `EventStatsSection.test.tsx`, `EventStatsPanel.test.tsx`

**Interfaces:**
- Consumes: Task 12, Task 13(`StatsFilterSelectorView`, `StatsPreparing`), Task 14 의 `BrawlerStatsInitial`.
- Produces:

```ts
// src/hooks/queries/useBrawlerStats.ts
export interface StatsFilter { tier: StatsTierRange; patchDate: string }
/** 서버가 미리 받아 둔 통계와 같은 필터인가: 기본 티어이고 목록의 첫 패치다. */
export function isDefaultStatsFilter(filter: StatsFilter, patches: StatsPatch[]): boolean
export function useBrawlerStats(brawlerId: number, filter: StatsFilter, patches: StatsPatch[], initial?: BrawlerStatsInitial)
// src/hooks/queries/useEventStats.ts
export function useEventResultStats(eventId, filter: StatsFilter, patches: StatsPatch[], initial?, enabled?)
export function useEventRankStats(eventId, filter: StatsFilter, patches: StatsPatch[], initial?, enabled?)
// 패널의 props
BrawlerStatsPanel: { brawlerId: number; patches: StatsPatch[]; initial: BrawlerStatsInitial | null }
EventStatsPanel: 지금의 props 에 patches: StatsPatch[] 를 더하고 initialResult, initialRank 는 null 일 수 있다
```

  `DEFAULT_STATS_FILTER` 는 지운다(기본 패치가 목록에서 나온다).

  **서버 쪽**: 두 화면 모두 `loadStatsPatches()` 로 목록을 받고, 목록이 있으면 첫 패치와 기본 티어로 통계를 받는다. 통계 조회는 `try/catch` 로 감싸 실패하면 `null` 을 내린다. 브롤러 상세의 아이템 보유 통계는 지금 그대로 둔다. `EventStatsSection` 은 모드가 통계를 제공하지 않으면 지금의 안내를 그대로 보이고 패치 목록도 요청하지 않는다.

  **패널**: 목록이 비었으면 `StatsPreparing` 을 보이고 통계를 요청하지 않는다. 미리 받은 통계가 `null` 이고 조회도 실패하면 `StatsPreparing` 을 보인다. 주소는 `?patch=` 를 지금의 `?date=` 와 같은 방식(마운트 뒤에 읽기, `popstate`, `applySearchShallow`)으로 다루고, 읽은 값은 `resolvePatchDate` 로 푼다. 가장 최근 패치면 `patch: null` 로 지운다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `BrawlerStatsPanel.test.tsx`:
    - "미리 받은 통계를 가장 최근 패치로 보인다"(마운트 직후 통계 요청이 없다)
    - "패치를 바꾸면 그 패치일로 다시 조회하고 주소에 patch 가 들어간다"
    - "가장 최근 패치로 돌아오면 주소에서 patch 가 빠진다"
    - **"주소의 패치가 목록에 없으면 가장 최근 패치로 조회한다"**(`?patch=2026-10-01`, `?date=LAST_WEEK` 각각. 다시 조회하지 않고 미리 받은 통계를 보인다)
    - "주소의 패치가 목록의 다른 패치면 그 패치일로 조회한다"
    - "티어를 바꾸면 패치는 그대로 두고 다시 조회한다"
    - "패치 목록이 비었으면 준비 안내를 보이고 통계를 요청하지 않는다"
    - **"통계를 못 받으면 준비 안내를 보인다"**(`initial = null` 이고 조회가 500)
  - `EventStatsSection.test.tsx`: 지금의 케이스를 유지하고 요청 단언을 `patchDate` 로 바꾼다. 더한다: "통계를 제공하지 않는 모드는 패치 목록도 요청하지 않는다", "패치 목록이 비었으면 준비 안내를 보이고 통계를 요청하지 않는다", **"통계를 못 받으면 준비 안내를 보인다"**(통계 엔드포인트가 404 여도 렌더가 던지지 않는다).
  - `EventStatsPanel.test.tsx`: "패치를 바꾸면 그 패치일로 다시 조회한다", "주소의 패치가 목록에 없으면 가장 최근 패치로 조회한다".
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/components/BrawlerStatsPanel.test.tsx tests/components/EventStatsSection.test.tsx tests/components/EventStatsPanel.test.tsx` → 실패.
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 통과를 확인한다.** `pnpm typecheck && pnpm lint && pnpm test:run`.
- [ ] **Step 5: 커밋한다.** `feat(frontend): 브롤러 상세와 이벤트 상세의 통계를 패치로 조회한다`

### Task 17: 기간 옵션과 옛 선택 UI 를 지운다 (프론트 정리)

Task 16 까지 끝나면 기간 옵션을 쓰는 화면이 없다.

**Files:**
- Delete: `fe/app/_components/statistics/StatRangeSelector.tsx`, `fe/tests/unit/components/statistics/StatRangeSelector.test.tsx`
- Modify: `fe/src/domain/statistics/enums.ts`(`STATS_DATE_RANGES`, `StatsDateRange`, `DATE_RANGE_LABELS`, `DEFAULT_DATE_RANGE`, `parseDateRange` 삭제), `fe/src/api/types.ts`(`StatsDateRangeDto` 삭제), `fe/src/api/endpoints/statistics.ts`(파라미터 타입 5개에서 `dateRange` 를 지우고 `patchDate: string` 을 필수로)
- Test: `fe/tests/unit/domain/statistics/enums.test.ts`(기간 옵션의 케이스 삭제)

**Interfaces:**
- Produces: 프론트에 기간 옵션이 남지 않는다. 통계 파라미터 타입 5개는 `patchDate: string` 을 요구한다.

- [ ] **Step 1: 지운다.** 타입 검사가 남은 사용처를 알려 준다. 나오면 Task 15, 16 에서 빠뜨린 곳이니 `patchDate` 로 고친다.
- [ ] **Step 2: 확인한다.** `pnpm typecheck && pnpm lint && pnpm test:run && pnpm build` 모두 통과. `git grep -n "dateRange\|DateRange\|DATE_RANGE\|StatRangeSelector" -- imstargg-frontend/src imstargg-frontend/app imstargg-frontend/tests ':!imstargg-frontend/tests/e2e'` → 0건(E2E 는 Task 18 이 고친다).
- [ ] **Step 3: 커밋한다.** `refactor(frontend)!: 통계의 기간 옵션과 옛 선택 UI 를 지운다`

### Task 18: E2E, 문서, 측정, 버전 (컨트롤러)

E2E 는 운영 API(`api.imstargg.com`)를 프록시한다. 운영의 core-api 가 바뀌기 전에는 새 E2E 가 통과할 수 없다. 테스트는 여기서 고쳐 두고, 실행은 배포 뒤 확인에서 한다.

- [ ] **Step 1: E2E 를 고친다.** `fe/tests/e2e/statistics.spec.ts`:
  - "기간 선택" 케이스를 "패치 선택 상자에서 다른 패치를 고르면 주소에 `patch=` 가 들어간다"로 바꾼다(패치가 하나뿐이면 건너뛴다. 전환 직후에는 11-11 패치 하나다).
  - "최근 업데이트:" 문구가 보인다. 브롤러 상세에서 "일별 트렌드" 제목을 기다리던 단언을 "없다"로 바꾼다.
  - 브롤러 목록의 조합 탭을 누르는 케이스가 있으면 지우고, "브롤러 목록에 조합 탭이 없다"를 더한다.
  - 패치 설계 9장의 "패치 목록을 못 받았을 때의 안내"는 서버 쪽 요청을 E2E 에서 실패시킬 수 없어 Task 15, Task 16 의 테스트가 맡는다. 이 차이를 PR 본문에 적는다.
- [ ] **Step 2: 문서.**
  - 패치 설계 끝에 "2026-11-16 정정" 절을 더해 스펙이 바꾼 곳(2장, 3장, 4.1, 5.1, 6장, 7장, 10장)을 가리킨다. 본문은 기록으로 둔다.
  - `imstargg-backend/docs/stats-battle-data-strategy.md`: 옛 집계(일별·주별 재집계, 월 파티션)의 설명을 지우고 패치 기준 집계만 남긴다. 조합의 키, 티어 구간 판정, 한 줄의 뜻, 픽률 분모를 스펙 3.1 ~ 3.3 으로 고친다.
  - `/superdomain:domain` 으로 `docs/superdomain/DOMAIN.md` 의 statistics 절을 고친다(기능: 패치 기준 누적 집계, "일별 추이"와 전체 조합 순위 삭제. 규칙: 패치의 범위와 다시 읽어 맞추기, 조합은 브롤러 기준으로 센다).
  - 소개 페이지(`imstargg-frontend/app/about` 아래, "픽률"·"티어 산정" 을 말하는 곳): 조합 픽률은 "이 브롤러를 쓴 팀 중 그 짝과 함께한 비율"이고, 상위 티어의 조합 표는 "이 브롤러의 플레이어가 그 티어일 때"를 센다. 기간 선택과 일별 추이, 조합 등급을 말하는 곳이 있으면 고친다.
  - 릴리즈 노트에 넣을 것을 PR 본문에 적어 둔다(노트는 `/release prepare` 때 쓴다): 기간 선택이 패치 선택으로 바뀌고 "최근 업데이트"가 보인다, 일별 추이·전체 조합 탭·조합 등급이 없어진다, 조합 픽률의 뜻이 바뀐다, 전환 직후에는 11-11 패치 하나만 보인다, 상위 티어의 3인 표는 비거나 짧다. Breaking Changes 에는 통계 API 의 `dateRange` → `patchDate` 와 지운 세 경로를 적는다.
- [ ] **Step 3: 용어 검사.** `/superglossary:check` 를 이 브랜치가 더한 코드에 돌린다.
- [ ] **Step 4: 3인 하루치 빼기의 쓰기 시간을 잰다**(스펙 5장). 로컬 PostgreSQL(Task 4 Step 4 의 방법, 새 `schema.sql`)에 붙여 `PatchStatsWriter` 로 3인 줄 80만 개를 `add` 로 넣고 같은 줄을 `subtract` 로 뺀 시간을 각각 잰다. 80만은 옛 주 묶음의 3인 줄 수(브롤러 기준 약 168만)에서 어림한 하루치다. `…batch/job/statistics/patch/PatchStatsTestSupport.kt` 를 본보기로 일회용 실행 코드를 쓰고 커밋하지 않는다. 잰 값을 PR 본문에 적는다. 도커를 쓸 수 없거나 붙이지 못하면 "확인하지 못함"으로 적고, 릴리스 날의 전환 전 확인 4번(첫 채우기 로그로 어림)으로 대신한다고 적는다.
- [ ] **Step 5: 전체 확인.** `./gradlew test ktlintCheck --rerun-tasks`, `imstargg-frontend/` 에서 `pnpm typecheck && pnpm lint && pnpm test:run && pnpm build`, `imstargg-admin-frontend/` 에서 `pnpm lint && pnpm exec tsc --noEmit && pnpm build`. 건수를 PR 본문에 적는다.
- [ ] **Step 6: 버전.** `/release bump`. 통계 API 의 파라미터와 경로가 바뀌므로 호환되지 않는 변경이라는 것을 알려 준다(core-api, core-batch, frontend).
- [ ] **Step 7: 결정 기록을 제안한다.** `/superdomain:adr` 로 남길 후보: 조합을 브롤러 기준 줄로 저장하고 전체 조합 순위를 없앤 것, 전환과 옛 통계 삭제를 한 릴리스로 한 것.

## 배포 (이 PR 밖, 스펙 4장)

**릴리스 전**

1. `main` 을 `develop` 으로 backmerge 한다.
2. 배포 값만 바꾸는 PR(`main` 대상)로 세 유형의 CronJob 을 넣는다. 화면 변화는 없다. 첫 실행은 11-11 패치만 채운다.

```yaml
      - name: battle-result-patch-stats
        schedule: "0 */3 * * *" # 매 3시간 00분
        args:
          - "java -jar /app/application.jar --job.name=brawlerBattleResultPatchStatsJob"
      - name: battle-rank-patch-stats
        schedule: "10 */3 * * *"
        args:
          - "java -jar /app/application.jar --job.name=brawlerBattleRankPatchStatsJob"
      - name: enemy-battle-result-patch-stats
        schedule: "20 */3 * * *"
        args:
          - "java -jar /app/application.jar --job.name=brawlerEnemyBattleResultPatchStatsJob"
```

- 이 PR 에 2인·3인 CronJob 을 함께 넣지 않는다. 넣으면 1.0.0 의 2인·3인 잡이 릴리스 날 전에 체크포인트 줄과 통계 줄을 만들어, 릴리스 날 2번의 가드(줄이나 체크포인트가 있으면 멈춘다)에 걸린다.

**릴리스 날**(통계 배치 시간대 02:00 부터 09:00 KST 밖). 앱 릴리스는 하나지만 `main` 병합은 세 번이다: 위 2번, 릴리스 PR, 아래 5번.

| 순서 | 하는 일 | 그때 화면 |
|---|---|---|
| 1 | (권고) Amplify 자동 빌드를 끈다 | 옛 통계 |
| 2 | `V{yyMMdd}a__reshape_combo_patch_stats_and_patch_memo.sql` 을 적용한다 | 옛 통계 |
| 3 | 릴리스 PR 을 `main` 에 병합한다. 옛 통계 CronJob 이 사라진다 | 옛 통계(갱신 멈춤) |
| 4 | core-batch 를 배포한다 | 옛 통계 |
| 5 | `brawlerPairBattleResultPatchStatsJob`, `brawlerTrioBattleResultPatchStatsJob` 을 한 번씩 직접 실행해 채운다(`date` 인자 없음). 끝나면 배포 값 PR 로 CronJob 둘(`pair-battle-result-patch-stats` `30 */3 * * *`, `trio-battle-result-patch-stats` `40 */3 * * *`)을 넣는다 | 옛 통계 |
| 6 | 전환 전 확인(아래) | 옛 통계 |
| 7 | 프론트를 빌드하고, 이어서 core-api 를 배포한다 | 준비 안내 → 패치 통계 |
| 8 | 화면을 확인하고 `V{yyMMdd}b__drop_old_stats.sql` 과 `V261104b` 를 적용한다 | 패치 통계 |

- 1번을 하지 않으면 3번의 병합에서 새 프론트가 바로 올라가, 3번부터 7번까지 통계 영역이 준비 안내로 보인다.
- 7번은 프론트가 먼저다. core-api 를 먼저 올리면 옛 프론트의 통계 요청이 400 을 받아 페이지가 오류로 보인다.
- 2번 뒤에 core-admin 과 관리자 화면을 이 릴리스 체크아웃으로 다시 띄운다. 그 전까지는 패치를 등록·수정하지 않는다(옛 core-admin 이 빈 메모를 null 로 넣어 실패한다).
- 2번 뒤: 다시 만든 두 조합 테이블(`brawler_pair_battle_result_stats`, `brawler_trio_battle_result_stats`)에 앱 계정의 권한이 그대로인지 확인한다. 마이그레이션에 grant 문이 없다.
- 5번: 저장마다 남는 로그(`패치 통계를 저장했다`)의 `rowCount`·`elapsedMs` 로 하루치 빼기의 시간과 메모리를 어림한다. core-batch 는 힙 옵션 없이 메모리 한도 2Gi 로 뜬다(JVM 기본 최대 힙은 한도의 1/4 안팎). 하루치 3인 키가 많으면 배포 값에 `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=…` 를 넣는다.
- 5번이 같은 팀의 중복 브롤러 확인(`require`)으로 실패하면: 체크포인트가 그 전투를 넘지 못해 다음 실행도 같은 자리에서 멈춘다. 실패 메시지에는 브롤러 id 만 있고 전투 id 는 없으므로, 그 패치의 날짜 범위 안이고 id 가 그 유형의 체크포인트 `last_read_battle_id` 보다 큰 전투를 id 순으로 보아, 저장 한 번 분량 안에서 그 브롤러가 한 팀에 둘인 전투를 찾는다(첫 채우기에서는 체크포인트가 0 일 수 있다. 읽기 조회는 사용자 허락을 받고 한다). 그 전투 id 를 사용자에게 알리고 8번을 미룬다(그 전투를 어떻게 다룰지는 그때 정한다).
- 7번 뒤: 정적으로 만든 상세 페이지(`revalidate = 60`)가 1~2분 안에 준비 안내에서 패치 통계로 바뀌는지 본다.
- 배포 뒤 확인: `/brawlers`, `/brawlers/[id]`, `/events/[id]` 에서 패치 선택과 최근 업데이트가 보인다. 브롤러 목록에 조합 탭이 없다. 브롤러 상세의 2인·3인 표에 순위 열이 있고 티어 배지가 없다. `pnpm test:e2e` 를 돌린다(운영 API 를 본다. 갱신 테스트가 운영에 실제 갱신을 요청한다는 점은 지금과 같다).

**전환 전 확인**(6번. 읽기 조회는 사용자 허락을 받고 한다)

1. 체크포인트: 통계 유형 5 × 11-11 패치의 줄이 있고, 다섯 줄 모두 최근 전투 일시가 있으며, 실행마다 체크포인트가 오른다.
2. 1인 승률·1인 순위: 11-11 패치의 새 값을 `_backup` 의 같은 날짜 범위 합과 견준다. 새 값이 옛 값 이상이고 브롤러별 승률이 비슷하다.
3. 상대·조합: 표본 규모와 상위 항목이 그럴듯한지 눈으로 본다.
4. 3인 첫 채우기의 저장 한 번(전투 10만 건)에 걸린 시간과 쓴 줄 수로 하루치 빼기의 시간을 어림해 기록한다. CronJob 한 번의 실행 안에 끝나지 않을 만큼 길면 8번을 미루고 사용자에게 알린다.

**되돌리기**(8번 전까지): 세 앱을 1.0.0 으로 다시 올리고 옛 통계 CronJob 다섯 개를 다시 넣는다. 그 버전은 `_backup` 테이블을 읽는다. 비는 날짜마다 옛 잡을 날짜를 주어 손으로 돌린다. 조합 패치 테이블은 새 모양이라 1.0.0 의 2인·3인 패치 잡은 돌리지 않는다. 8번 뒤에는 옛 통계로 돌아갈 수 없다.

**기한**: 첫 채우기는 2026-12-28 02:00 KST 전에, 전환은 2026-12-31 전에 끝낸다.
