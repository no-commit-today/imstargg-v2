# 경쟁전 이름 정리 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 경쟁전의 등급·시즌·맵 풀 이름을 공식 용어 `ranked` 로 옮기고, 시즌 식별자를 `"번호-월"` 키에서 공식 시즌 ID 로 바꾼다.

**Architecture:** 이름만 바꾸는 작업이다. 더하기 → 옮기기 → 지우기 순서로 진행해 태스크마다 빌드가 통과한다. 시즌 id 대응은 2026-11-19 18:00(KST) 뒤에야 확인된다. 사용자 결정(스펙 2.1-4)으로 51 가정을 두고 6~8 을 먼저 하고, 확인(Task 5)은 18시 뒤에 한다.

**Tech Stack:** Kotlin + Spring Boot + JPA(QueryDSL) + PostgreSQL, Next.js + TypeScript + Vitest.

**Spec:** [docs/superpowers/specs/2026-11-19-ranked-naming-design.md](../specs/2026-11-19-ranked-naming-design.md). 태스크를 시작하기 전에 스펙의 4장(이름 규칙)과 5장(대응표)을 읽는다.

## Global Constraints

- **이름 규칙 (스펙 4장):** 전투 유형 값과 그 값으로 가른 것은 `ranked`(트로피전)·`soloRanked`(경쟁전)를 그대로 둔다. 그 밖의 경쟁전 개념(등급·시즌·점수·맵 풀·등급 구간)은 `ranked` 를 쓴다. `solo rank`(끝에 `ed` 없음)는 없앤다. 경쟁전 전투를 가리키던 `soloRankBattle` 류는 `soloRankedBattle` 이 된다.
- **바꾸지 않는 것 (스펙 5.6):** `BattleType`, `SOLO_RANKED`, `soloRanked`, `isSoloRanked`, `/solo-ranked` 경로, `getSoloRankedBrawler…`, `getRankedBrawler…`(트로피전), 이미 있는 마이그레이션 SQL, 지난 설계·계획·릴리스 문서.
- **동작은 바꾸지 않는다.** 예외는 스펙 2.2 의 a(시즌 표시)와 l(맵 풀 조회 실패 허용)뿐이다. `RankedRank.of(0)` 은 `BRONZE_1` 을 돌려준다.
- **마이그레이션:** `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261119{a,b,c}__*.sql`. 멱등하게 쓴다. 운영에는 사람이 적용한다. `schema.sql` 은 최종 모양으로 고치고, 엔티티 `@Table` 의 인덱스 표기도 맞춘다.
- **스펙 8장(배포 순서)은 이 계획의 태스크가 아니다.** 운영 DB·클러스터·main 브랜치를 건드리지 않는다. push 와 PR 도 하지 않는다.
- **백엔드 검사:** `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`, 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew test`. 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다.
- **프론트 검사:** `imstargg-frontend` 에서 `pnpm typecheck`, `pnpm lint`, `pnpm test:run`. `pnpm` 이 "env: node: No such file" 로 죽으면 `/opt/homebrew/bin/pnpm` 을 쓴다.
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 를 붙인다. 커밋 시각은 손대지 않는다(사용자가 나중에 한 번에 옮긴다).
- **새 이름을 지을 때:** `docs/superglossary/glossary.md` 의 표준 영문과 먼저 대조한다.

## Review Focus

1. 옛 URL 값 `?tier=solo_rank_master_plus`(소문자·옛 표기)로 들어오면 마스터+ 구간이 열려야 한다. 기본 구간으로 조용히 바뀌면 안 된다. → Task 3
2. 새 프론트를 옛 백엔드에 붙여 빌드하면 `/v1/events/ranked` 가 400 을 준다. 빌드가 성공하고 이벤트 목록은 로테이션을 보여야 한다. → Task 4, Task 9
3. `seasonId` 에 `2147483647`, `30`, `0` 이 오면 바로 거부해야 한다. 계산이 끝나지 않고 매달리면 안 된다. → Task 6, Task 8
4. 시즌 사이 공백 시각(예: 2026-11-18 20:00 KST)의 전투는 지금처럼 다음 시즌(51)에 붙어야 한다. → Task 6, Task 8
5. 구간 값 `update` 를 두 번 실행하거나 옛 값이 0줄인 테이블에 실행해도 줄 수가 같고 오류가 없어야 한다. → Task 2

---

## 파일 구성

| 영역 | 만들 파일 | 지울 파일 |
|---|---|---|
| `core-enum` | `RankedRank.kt`, `RankedSeason.kt`, 테스트 `RankedRankTest.kt`, `RankedSeasonTest.kt` | `SoloRankTier.kt`, `SoloRankSeason.kt`, `SoloRankSeasonTest.kt` |
| `db-core` | `BattleEventRankedEventEntity.kt`, `BattleEventRankedEventJpaRepository.kt`, 마이그레이션 3개 | `BattleEventSoloRankEventEntity.kt`, `BattleEventSoloRankEventJpaRepository.kt` |
| `core-api` | `RankedSeasonResponse.kt` | `SoloRankSeasonResponse.kt` |
| `core-batch` | `RankedSeasonCache.kt`, 테스트 `RankedSeasonCacheTest.kt` | `SoloRankSeasonCache.kt`, `SoloRankSeasonCacheTest.kt` |
| 프론트 | `src/domain/battle/rankedRankLabels.ts`, `src/components/primitives/RankedRankIcon.tsx`, `src/hooks/queries/useRankedEvents.ts`, `app/events/_components/RankedEventSection.tsx`, `RankedEventCard.tsx` 와 각 테스트 | `tierLabels.ts`, `RankTierIcon.tsx`, `useSoloRankEvents.ts`, `SoloRankSection.tsx`, `SoloRankCard.tsx` 와 각 테스트 |

파일을 옮길 때는 `git mv` 로 옮겨 이력을 남긴다.

---

### Task 1: 용어 사전과 문서

**Files:**
- Modify: `docs/superglossary/glossary.md`
- Modify: `AGENTS.md:17`
- Modify: `imstargg-backend/docs/stats-battle-data-strategy.md` (옛 표기가 있는 줄만)

**Interfaces:**
- Produces: 뒤 태스크가 따를 표준 표기. 경쟁전 = `ranked`, 랭크 = `rank`(경쟁전 등급), 금지 = `solo rank`.

- [ ] **Step 1: `superglossary:glossary` 스킬로 사전을 고친다**

스펙 4장의 "용어 사전 변경" 표 여섯 줄을 그대로 반영한다. 표는 한글 열 코드포인트 순이다. 새 행 `랭크` 는 순서에 맞는 자리에 넣는다.

- [ ] **Step 2: 스펙 5장의 새 단어를 사전과 대조한다**

`ranked`, `rank`, `season`, `event`, `masters` 가 사전에 있는지 본다. 없는 단어는 등록한다. `MASTERS` 는 경쟁전 등급 값 이름이다. 사전에 `MASTER`(경쟁전 티어 값) 설명이 있으면 `MASTERS` 로 고친다.

- [ ] **Step 3: 문서 두 곳을 고친다**

`AGENTS.md` 의 `**경쟁전(Solo Rank)**` 을 `**경쟁전(Ranked)**` 으로 고친다. `imstargg-backend/docs/stats-battle-data-strategy.md` 의 `SOLO_RANK_*` 구간 값과 `SoloRank*` 형 이름을 스펙 5장의 새 이름으로 고친다. `SOLO_RANKED`(전투 유형 값)는 그대로 둔다.

- [ ] **Step 4: 사전 표가 깨지지 않았는지 본다**

Run: `awk -F'|' 'NR>10 && NF!=7 {print NR": "$0}' docs/superglossary/glossary.md`
Expected: 출력 없음 (모든 행이 다섯 칸)

- [ ] **Step 5: Commit**

```bash
git add docs/superglossary/glossary.md AGENTS.md imstargg-backend/docs/stats-battle-data-strategy.md
git commit -m "docs: 경쟁전을 ranked 로 부르도록 용어 사전을 고친다"
```

---

### Task 2: 백엔드 등급·구간 이름 (`RankedRank`, `StatsTierRange`)

**Files:**
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/RankedRank.kt` (`git mv SoloRankTier.kt`)
- Create: `imstargg-backend/core/core-enum/src/test/kotlin/com/imstargg/core/enums/RankedRankTest.kt`
- Modify: `core-enum/.../StatsTierRange.kt`, 테스트 `StatsTierRangeTest.kt`
- Modify: `core-api/.../domain/brawlstars/battle/BattlePlayer.kt`, `.../application/brawlstars/BattleRepository.kt`, `.../api/controller/v1/response/BattlePlayerResponse.kt`
- Modify: `core-worker/.../application/stats/StatsBattleAggregateApplier.kt`
- Modify: `StatsTierRange.SOLO_RANK_*`, `SoloRankTier` 를 쓰는 나머지 main·test 파일 전부 (`grep -rlE "SoloRankTier|SOLO_RANK_(MYTHIC|LEGENDARY|MASTER)_PLUS|MIN_SOLO_RANK_TIER|soloRankTier" imstargg-backend --include='*.kt'` 로 찾는다)
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261119b__rename_ranked_tier_range_values.sql`

**Interfaces:**
- Produces:
  - `enum class RankedRank(val value: Int)` — 값 `BRONZE_1(1)` … `LEGENDARY_3(18)`, `MASTERS_1(19)`, `MASTERS_2(20)`, `MASTERS_3(21)`, `PRO(22)`. `companion fun of(value: Int): RankedRank`.
  - `StatsTierRange.RANKED_MYTHIC_PLUS`, `RANKED_LEGENDARY_PLUS`, `RANKED_MASTERS_PLUS`, `StatsTierRange.MIN_RANKED_RANK: RankedRank`.
  - `BattlePlayer.rankedRank: RankedRank?`, JSON 필드 `rankedRank`.

- [ ] **Step 1: `RankedRankTest` 를 쓴다 (실패하는 테스트)**

```kotlin
class RankedRankTest {
    @Test
    fun `값으로 등급을 찾는다`() {
        assertThat(RankedRank.of(1)).isEqualTo(RankedRank.BRONZE_1)
        assertThat(RankedRank.of(9)).isEqualTo(RankedRank.GOLD_3)
        assertThat(RankedRank.of(19)).isEqualTo(RankedRank.MASTERS_1)
        assertThat(RankedRank.of(21)).isEqualTo(RankedRank.MASTERS_3)
        assertThat(RankedRank.of(22)).isEqualTo(RankedRank.PRO)
    }

    @Test
    fun `범위 밖 값은 가장 가까운 끝 등급으로 본다`() {
        assertThat(RankedRank.of(0)).isEqualTo(RankedRank.BRONZE_1)
        assertThat(RankedRank.of(-1)).isEqualTo(RankedRank.BRONZE_1)
        assertThat(RankedRank.of(23)).isEqualTo(RankedRank.PRO)
    }
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test --tests "com.imstargg.core.enums.RankedRankTest"`
Expected: 컴파일 실패 (`RankedRank` 없음)

- [ ] **Step 3: `SoloRankTier` 를 `RankedRank` 로 옮긴다**

`git mv` 로 파일을 옮기고 형 이름과 `MASTER_1..3` → `MASTERS_1..3` 을 고친다. `of` 의 동작은 그대로다.

- [ ] **Step 4: `StatsTierRange` 의 값과 상수를 고친다**

`SOLO_RANK_MYTHIC_PLUS` → `RANKED_MYTHIC_PLUS`, `SOLO_RANK_LEGENDARY_PLUS` → `RANKED_LEGENDARY_PLUS`, `SOLO_RANK_MASTER_PLUS` → `RANKED_MASTERS_PLUS`, `MIN_SOLO_RANK_TIER` → `MIN_RANKED_RANK`. `resolveAll` 의 동작은 그대로다. `StatsTierRangeTest` 의 이름도 고친다.

- [ ] **Step 5: 호출부를 옮긴다**

Files 의 grep 으로 찾은 파일을 모두 고친다. `BattlePlayer.soloRankTier` → `rankedRank`, `BattlePlayerResponse.soloRankTier` → `rankedRank`. 테스트의 JSON 기대값(`soloRankTier`, `MASTER_*`, `SOLO_RANK_*`)도 고친다.

경쟁전 전투를 가리키는 이름도 여기서 고친다. `soloRankBattle(s)` → `soloRankedBattle(s)`, `soloRankResultBattle` → `soloRankedResultBattle` (main 과 test 모두, `grep -rnE "soloRank(Result)?Battle" imstargg-backend --include='*.kt'` 로 찾는다).

- [ ] **Step 6: 조건 없이 구간 통계를 읽는 호출이 없는지 확인한다**

Run: `grep -rnE "(brawlerBattleResultStats|brawlerBattleRankStats|brawlerEnemyBattleResultStats|brawlerPairBattleResultStats|brawlerTrioBattleResultStats)JpaRepository\s*\.\s*(findAll\(\)|findById|getReferenceById|findAllById)" imstargg-backend --include='*.kt' | grep -v /test/`
Expected: 출력 없음. 출력이 있으면 멈추고 보고한다(스펙 7.2: 배포 순서를 다시 정해야 한다).

- [ ] **Step 7: 구간 값 마이그레이션을 쓴다**

`V261119b__rename_ranked_tier_range_values.sql`. `schema.sql` 에서 `tier_range` 컬럼이 있는 테이블을 모두 찾아(2026-11-19 기준 다섯 개) 테이블마다 세 문장을 쓴다.

```sql
-- 적용 시점: 스펙 8장의 4단계. 패치 통계 잡이 돌지 않는 사이에 실행한다.
update brawler_battle_result_stats set tier_range = 'RANKED_MYTHIC_PLUS' where tier_range = 'SOLO_RANK_MYTHIC_PLUS';
update brawler_battle_result_stats set tier_range = 'RANKED_LEGENDARY_PLUS' where tier_range = 'SOLO_RANK_LEGENDARY_PLUS';
update brawler_battle_result_stats set tier_range = 'RANKED_MASTERS_PLUS' where tier_range = 'SOLO_RANK_MASTER_PLUS';
-- (나머지 테이블도 같은 세 문장)
```

파일 끝에 되돌리는 문장을 주석으로 적는다(새 값 → 옛 값, 같은 테이블 순서).

- [ ] **Step 8: 마이그레이션을 로컬 PostgreSQL 에서 두 번 실행해 본다**

```bash
docker run -d --name ranked-naming-pg -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=imstargg -p 55433:5432 postgres:18.3
# 준비될 때까지 기다린 뒤
psql -h localhost -p 55433 -U postgres -d imstargg -q -f imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql
```

`brawler_battle_result_stats` 에 옛 값 세 종류와 `TROPHY_1000_PLUS` 를 한 줄씩 넣는다(not null 컬럼은 임의 값). 마이그레이션 파일을 두 번 실행한다.

Run: `psql -h localhost -p 55433 -U postgres -d imstargg -Atc "select tier_range, count(*) from brawler_battle_result_stats group by 1 order by 1"`
Expected: `RANKED_LEGENDARY_PLUS|1`, `RANKED_MASTERS_PLUS|1`, `RANKED_MYTHIC_PLUS|1`, `TROPHY_1000_PLUS|1` 네 줄. 두 번째 실행에서 오류가 없다. 옛 값이 없는 `brawler_battle_rank_stats` 에서도 오류가 없다.

컨테이너는 Task 7 에서 다시 쓰므로 지우지 않는다.

- [ ] **Step 9: 백엔드 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 10: 옛 표기가 남지 않았는지 본다**

Run: `grep -rnE "SoloRankTier|soloRankTier|SOLO_RANK_(MYTHIC|LEGENDARY|MASTER)_PLUS|MIN_SOLO_RANK_TIER|MASTER_[123]\b|soloRank(Result)?Battle" imstargg-backend --include='*.kt' --include='schema.sql'`
Expected: 출력 없음

- [ ] **Step 11: Commit**

```bash
git add -A imstargg-backend
git commit -m "refactor(backend): 경쟁전 등급을 RankedRank 로, 구간 값을 RANKED_* 로 부른다"
```

---

### Task 3: 프론트 등급·구간 이름

**Files:**
- Modify: `imstargg-frontend/src/api/types.ts` (225행 부근 구간 값, 365~385행 부근 등급 형과 필드)
- Modify: `src/domain/battle/types.ts`, `src/domain/battle/mappers.ts`, `src/domain/statistics/enums.ts`
- Create: `src/domain/battle/rankedRankLabels.ts` (`git mv tierLabels.ts`), `src/components/primitives/RankedRankIcon.tsx` (`git mv RankTierIcon.tsx`)
- Modify: `app/players/[tag]/_components/battle/BattlePlayerRow.tsx` 와 위 모듈을 가져다 쓰는 나머지 파일
- Test: `tests/unit/domain/battle/rankedRankLabels.test.ts`, `tests/unit/components/primitives/RankedRankIcon.test.tsx` (둘 다 `git mv`), `tests/unit/domain/statistics/enums.test.ts`, `tests/domain/battle/mappers.test.ts`

**Interfaces:**
- Produces:
  - 형 `RankedRank` (`"BRONZE_1"` … `"MASTERS_1" | "MASTERS_2" | "MASTERS_3" | "PRO"`), 전적 참가자 필드 `rankedRank: RankedRank | null`.
  - `rankedRankColor(rank: RankedRank): string`, `rankedRankStickerImage(rank: RankedRank): string`, `rankedRankSegmentNumber(rank: RankedRank): string | null`.
  - `<RankedRankIcon rank={…} size={…} />`.
  - `STATS_TIER_RANGES` 의 값 `"RANKED_MYTHIC_PLUS" | "RANKED_LEGENDARY_PLUS" | "RANKED_MASTERS_PLUS"`.

- [ ] **Step 1: 옛 URL 값 테스트를 쓴다 (실패하는 테스트)**

`tests/unit/domain/statistics/enums.test.ts` 에 더한다.

```ts
it("옛 경쟁전 구간 값을 새 값으로 받는다", () => {
  expect(parseTierRange("SOLO_RANK_MYTHIC_PLUS")).toBe("RANKED_MYTHIC_PLUS");
  expect(parseTierRange("SOLO_RANK_LEGENDARY_PLUS")).toBe("RANKED_LEGENDARY_PLUS");
  expect(parseTierRange("solo_rank_master_plus")).toBe("RANKED_MASTERS_PLUS");
});

it("새 경쟁전 구간 값을 받는다", () => {
  expect(parseTierRange("ranked_masters_plus")).toBe("RANKED_MASTERS_PLUS");
});

it("모르는 값은 기본 구간이다", () => {
  expect(parseTierRange("SOLO_RANK_BRONZE_PLUS")).toBe("TROPHY_1000_PLUS");
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-frontend && pnpm test:run tests/unit/domain/statistics/enums.test.ts`
Expected: 새 테스트 실패

- [ ] **Step 3: `enums.ts` 의 구간 값을 고치고 옛 값 대응표를 더한다**

값·라벨·아이콘 표의 키를 `RANKED_*` 로 고친다. `parseTierRange` 는 대문자로 정규화한 뒤 아래 표로 한 번 바꾸고 나서 판정한다.

```ts
const LEGACY_TIER_RANGES: Record<string, StatsTierRange> = {
  SOLO_RANK_MYTHIC_PLUS: "RANKED_MYTHIC_PLUS",
  SOLO_RANK_LEGENDARY_PLUS: "RANKED_LEGENDARY_PLUS",
  SOLO_RANK_MASTER_PLUS: "RANKED_MASTERS_PLUS",
};
```

- [ ] **Step 4: 등급 형과 모듈을 옮긴다**

`types.ts` 의 `SoloRankTier` → `RankedRank`, `MASTER_*` → `MASTERS_*`, 필드 `soloRankTier` → `rankedRank`, `StatsTierRangeDto` 의 값도 고친다. `tierLabels.ts` → `rankedRankLabels.ts` 로 옮기고 함수 이름을 Interfaces 대로 바꾼다. 색·스티커 표의 키 `MASTER` 는 `MASTERS` 가 된다. `RankTierIcon` → `RankedRankIcon`, prop `tier` → `rank`. 테스트 파일도 `git mv` 로 옮기고 이름·기대값을 맞춘다.

- [ ] **Step 5: 검사를 돌린다**

Run: `cd imstargg-frontend && pnpm typecheck && pnpm lint && pnpm test:run`
Expected: 모두 통과

- [ ] **Step 6: 옛 표기가 남지 않았는지 본다**

Run: `grep -rnE "SoloRankTier|soloRankTier|RankTierIcon|tierLabels|tierStickerImage|tierSegmentNumber|MASTER_[123]\b|SOLO_RANK_" imstargg-frontend/src imstargg-frontend/app imstargg-frontend/tests`
Expected: `enums.ts` 의 대응표 세 줄과 그 테스트만 나온다

- [ ] **Step 7: Commit**

```bash
git add -A imstargg-frontend
git commit -m "refactor(frontend): 경쟁전 등급을 RankedRank 로, 구간 값을 RANKED_* 로 부른다"
```

---

### Task 4: 프론트 경쟁전 맵 풀 (이름, 경로, 실패 허용)

**Files:**
- Modify: `imstargg-frontend/src/api/endpoints/event.ts`, `src/hooks/queries/queryKeys.ts`
- Create: `src/hooks/queries/useRankedEvents.ts` (`git mv useSoloRankEvents.ts`)
- Create: `app/events/_components/RankedEventSection.tsx`, `RankedEventCard.tsx` (둘 다 `git mv`)
- Modify: `app/events/page.tsx`, `app/events/[id]/page.tsx`, `app/sitemap.ts`, `app/events/_components/EventsListPage.tsx`, `EventSearchResults.tsx`, `app/styles/app.css` (578~643행 부근)
- Test: `tests/unit/api/endpoints/event.test.ts` (없으면 만든다)

**Interfaces:**
- Produces:
  - `eventApi.ranked(opts?: FetchOpts): Promise<ListResponse<BattleEventResponse>>` — `GET /v1/events/ranked`.
  - `eventApi.rankedOrEmpty(opts?: FetchOpts): Promise<ListResponse<BattleEventResponse>>` — `ranked` 가 실패하면 `{ content: [] }` 를 돌려준다.
  - `queryKeys.event.ranked()`, `useRankedEvents(options?)`, `<RankedEventSection events={…} />`, `<RankedEventCard event={…} />`, prop `initialRanked`.
  - CSS 클래스 `.ranked-event-card`, `.ranked-event-card-icon-wrap`, `.ranked-event-card-icon`, `.ranked-event-card-icon-fallback`, `.ranked-event-card-meta`, `.ranked-event-card-mode`, `.ranked-event-card-map`.

- [ ] **Step 1: 실패 허용 테스트를 쓴다 (실패하는 테스트)**

기존 엔드포인트 테스트가 `apiFetch` 를 흉내 내는 방식을 따른다(없으면 `vi.mock("@/api/client")`).

```ts
it("경쟁전 맵 풀 조회가 실패하면 빈 목록을 돌려준다", async () => {
  mockedApiFetch.mockRejectedValueOnce(new Error("400"));
  await expect(eventApi.rankedOrEmpty()).resolves.toEqual({ content: [] });
});

it("경쟁전 맵 풀을 /v1/events/ranked 로 조회한다", async () => {
  mockedApiFetch.mockResolvedValueOnce({ content: [] });
  await eventApi.ranked();
  expect(mockedApiFetch).toHaveBeenCalledWith("/v1/events/ranked", undefined);
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-frontend && pnpm test:run tests/unit/api/endpoints/event.test.ts`
Expected: 실패 (`rankedOrEmpty` 없음)

- [ ] **Step 3: `eventApi.ranked` 와 `rankedOrEmpty` 를 만든다**

`soloRank` 를 `ranked` 로 바꾸고 경로를 `/v1/events/ranked` 로 고친다. `rankedOrEmpty` 는 `ranked(opts).catch(() => ({ content: [] }))` 다.

- [ ] **Step 4: 서버에서 부르는 세 곳을 `rankedOrEmpty` 로 바꾼다**

`app/events/page.tsx`, `app/events/[id]/page.tsx` 의 `generateStaticParams`, `app/sitemap.ts`. 맵 풀이 실패해도 로테이션은 그대로 쓰인다. 브라우저에서 부르는 `useRankedEvents` 는 `ranked` 를 쓴다(실패하면 `initialData` 가 남는다).

- [ ] **Step 5: 훅·컴포넌트·CSS 이름을 옮긴다**

Interfaces 대로 바꾼다. 화면의 한국어 문구("솔로 경쟁전 시즌 맵 풀")는 그대로 둔다.

- [ ] **Step 6: 검사를 돌린다**

Run: `cd imstargg-frontend && pnpm typecheck && pnpm lint && pnpm test:run`
Expected: 모두 통과

- [ ] **Step 7: 옛 표기가 남지 않았는지 본다**

Run: `grep -rnE "solorank|soloRank\b|SoloRank(Section|Card)|useSoloRankEvents|initialSoloRank|solo-rank" imstargg-frontend/src imstargg-frontend/app imstargg-frontend/tests | grep -v "seasons/solo-rank\|season.soloRank\|SoloRankSeason\|soloRankSeason"`
Expected: 출력 없음 (시즌 쪽은 Task 8 에서 한다)

- [ ] **Step 8: Commit**

```bash
git add -A imstargg-frontend
git commit -m "refactor(frontend): 경쟁전 맵 풀을 ranked event 로 부르고 조회 실패를 빈 목록으로 다룬다"
```

---

### Task 5: 시즌 id 18시 확인 (작성 세션이 수행)

이 태스크는 구현자에게 맡기지 않는다. 계획을 쓴 세션이 2026-11-19 18:00(KST) 뒤에 한다. Task 6~8 은 이 확인을 기다리지 않는다(스펙 2.1-4).

- [ ] **Step 1: 표본 계정의 `rankedSeasonId` 를 다시 받는다**

스펙 6.3 의 표본 17개를 다시 조회한다.

- [ ] **Step 2: 결과를 스펙 6.3 의 "확인 결과"에 적는다**

51 이면 "확인"과 조회 시각·표본 수를 적는다. 51 이 아니면 값을 적고, 그날 경쟁전을 한 계정으로 한 번 더 본 뒤 사용자에게 알린다. 대응이 틀렸으면 `RankedSeason.V2.FIRST_ID`, 테스트 값, `V261119a` 의 복사식을 고치는 태스크를 더한다.

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/specs/2026-11-19-ranked-naming-design.md
git commit -m "docs: 경쟁전 시즌 id 확인 결과를 적는다"
```

---

### Task 6: `RankedSeason` 더하기

**선행:** 없음. 공식 id 대응은 51 가정이다(스펙 2.1-4, 6.3).

**Files:**
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/RankedSeason.kt`
- Create: `imstargg-backend/core/core-enum/src/test/kotlin/com/imstargg/core/enums/RankedSeasonTest.kt`

`SoloRankSeason` 은 이 태스크에서 건드리지 않는다. Task 8 에서 지운다.

**Interfaces:**
- Produces (스펙 6.1, 2.3-n):

```kotlin
sealed class RankedSeason {
    abstract val id: Int

    /** 경쟁전 2.0 이전 시즌. id 만 안다. */
    class V1 private constructor(override val id: Int) : RankedSeason() {
        companion object {
            const val FIRST_ID = 1
            const val LAST_ID = V2.FIRST_ID - 1
            fun ofId(id: Int): V1                 // FIRST_ID..LAST_ID, 밖이면 IllegalArgumentException
        }
    }

    /** 경쟁전 2.0 시즌. */
    class V2 private constructor(
        override val id: Int,
        val startAt: OffsetDateTime,
        val endAt: OffsetDateTime,
    ) : RankedSeason() {
        val number: Int                           // (id - FIRST_ID) / MONTHS_PER_NUMBER + 1
        val month: Int                            // (id - FIRST_ID) % MONTHS_PER_NUMBER + 1
        fun next(): V2
        fun isLast(clock: Clock): Boolean

        companion object {
            const val FIRST_ID = 31
            const val MONTHS_PER_NUMBER = 4
            fun createFirst(): V2
            fun of(time: OffsetDateTime): V2
            fun current(clock: Clock): V2
            fun all(clock: Clock): List<V2>
            fun ofId(id: Int): V2                 // FIRST_ID..RankedSeason.MAX_ID, 밖이면 IllegalArgumentException
        }
    }

    companion object {
        const val MAX_ID = 1230
        fun ofId(id: Int): RankedSeason           // V1.FIRST_ID..MAX_ID. V2.FIRST_ID 미만은 V1, 이상은 V2
    }
}
```

- [ ] **Step 1: `RankedSeasonTest` 를 쓴다 (실패하는 테스트)**

`SoloRankSeasonTest` 의 경우를 모두 `V2` 로 옮기되 키 대신 id 와 번호·월로 단언한다. 아래 경우는 반드시 있어야 한다.

```kotlin
private fun kst(text: String) = OffsetDateTime.parse("$text+09:00")

@Test
fun `2_0 첫 시즌의 id 는 31 이고 1-1 이다`() {
    val first = RankedSeason.V2.createFirst()
    assertThat(first.id).isEqualTo(31)
    assertThat(first.number).isEqualTo(1)
    assertThat(first.month).isEqualTo(1)
    assertThat(first.startAt).isEqualTo(kst("2025-02-25T18:00:00"))
    assertThat(first.endAt).isEqualTo(kst("2025-04-16T18:00:00"))
}

@Test
fun `id 로 2_0 시즌을 찾는다`() {
    val s50 = RankedSeason.V2.ofId(50)
    assertThat(s50.number to s50.month).isEqualTo(5 to 4)
    assertThat(s50.startAt).isEqualTo(kst("2026-10-15T18:00:00"))
    assertThat(s50.endAt).isEqualTo(kst("2026-11-18T18:00:00"))
    val s51 = RankedSeason.V2.ofId(51)
    assertThat(s51.number to s51.month).isEqualTo(6 to 1)
    assertThat(s51.startAt).isEqualTo(kst("2026-11-19T18:00:00"))
    assertThat(s51.endAt).isEqualTo(kst("2026-12-16T18:00:00"))
}

@Test
fun `다음 시즌은 id 가 1 크고 4 월 뒤에는 번호가 오른다`() {
    val next = RankedSeason.V2.ofId(50).next()
    assertThat(next.id).isEqualTo(51)
    assertThat(next.number to next.month).isEqualTo(6 to 1)
}

@Test
fun `시각으로 시즌을 찾는다`() {
    assertThat(RankedSeason.V2.of(kst("2026-11-01T12:00:00")).id).isEqualTo(50)
    assertThat(RankedSeason.V2.of(kst("2026-11-18T18:00:00")).id).isEqualTo(50)
}

@Test
fun `시즌 사이 공백의 시각은 다음 시즌으로 본다`() {
    assertThat(RankedSeason.V2.of(kst("2026-11-18T20:00:00")).id).isEqualTo(51)
    assertThat(RankedSeason.V2.of(kst("2026-11-19T17:59:59")).id).isEqualTo(51)
}

@Test
fun `공통 ofId 는 30 까지 V1, 31 부터 V2 를 준다`() {
    assertThat(RankedSeason.ofId(1)).isInstanceOf(RankedSeason.V1::class.java)
    assertThat(RankedSeason.ofId(30)).isInstanceOf(RankedSeason.V1::class.java)
    assertThat(RankedSeason.ofId(30).id).isEqualTo(30)
    assertThat(RankedSeason.ofId(31)).isInstanceOf(RankedSeason.V2::class.java)
    assertThat(RankedSeason.ofId(50).id).isEqualTo(50)
}

@Test
fun `공통 ofId 는 범위 밖 id 를 거부한다`() {
    assertThatThrownBy { RankedSeason.ofId(0) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { RankedSeason.ofId(-1) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { RankedSeason.ofId(1231) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { RankedSeason.ofId(Int.MAX_VALUE) }.isInstanceOf(IllegalArgumentException::class.java)
}

@Test
fun `V2 ofId 는 2_0 시즌 id 만 받는다`() {
    assertThatThrownBy { RankedSeason.V2.ofId(30) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { RankedSeason.V2.ofId(0) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { RankedSeason.V2.ofId(1231) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { RankedSeason.V2.ofId(Int.MAX_VALUE) }.isInstanceOf(IllegalArgumentException::class.java)
}

@Test
fun `V1 ofId 는 2_0 이전 id 만 받는다`() {
    assertThat(RankedSeason.V1.ofId(30).id).isEqualTo(30)
    assertThatThrownBy { RankedSeason.V1.ofId(31) }.isInstanceOf(IllegalArgumentException::class.java)
    assertThatThrownBy { RankedSeason.V1.ofId(0) }.isInstanceOf(IllegalArgumentException::class.java)
}

@Test
fun `2_0 첫 시즌부터 현재 시즌까지 순서대로 돌려준다`() {
    val clock = Clock.fixed(kst("2026-11-01T12:00:00").toInstant(), ZoneId.of("Asia/Seoul"))
    val all = RankedSeason.V2.all(clock)
    assertThat(all.first().id).isEqualTo(31)
    assertThat(all.last().id).isEqualTo(50)
    assertThat(all).hasSize(20)
}
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test --tests "com.imstargg.core.enums.RankedSeasonTest"`
Expected: 컴파일 실패 (`RankedSeason` 없음)

- [ ] **Step 3: `RankedSeason` 을 만든다**

`V2` 는 `SoloRankSeason` 의 날짜 계산을 그대로 옮긴다. `key`·`ofKey`·`"번호-월"` 문자열은 두지 않는다. `next()` 는 `id + 1` 이고 번호·월은 id 에서 계산한다. `V2.ofId` 는 `id in FIRST_ID..MAX_ID` 를 `require` 로 확인한 뒤 첫 시즌부터 `next()` 로 찾는다. `MAX_ID` 는 계산이 끝없이 돌지 않게 하는 상한이다(100년치). `V1` 은 id 만 가진다. 기간·이름 규칙을 지어내지 않는다. 클래스와 상수에 KDoc 한 줄씩: `V1` 범위가 "공식 id 를 50 한 점에서 거꾸로 센 추정"이라는 것(스펙 6.2).

- [ ] **Step 4: 통과를 확인한다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: Commit**

```bash
git add imstargg-backend/core/core-enum
git commit -m "feat(backend): 공식 시즌 id 로 식별하는 RankedSeason 을 더한다"
```

---

### Task 7: 맵 풀 새 테이블·엔티티 더하기

**선행:** Task 6.

**Files:**
- Create: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/event/BattleEventRankedEventEntity.kt`
- Create: `.../brawlstars/event/repository/BattleEventRankedEventJpaRepository.kt`
- Create: `.../resources/db/migration/V261119a__add_battle_event_ranked_event.sql`
- Modify: `.../resources/schema.sql` (574~585행 부근에 새 테이블을 더한다. 옛 테이블은 Task 8 에서 지운다)

**Interfaces:**
- Produces:

```kotlin
@Entity
@Table(
    name = "battle_event_ranked_event",
    indexes = [Index(name = "uk_battle_event_ranked_event__1", columnList = "ranked_season_id, event_brawlstars_id", unique = true)],
)
class BattleEventRankedEventEntity(
    @Column(name = "ranked_season_id", updatable = false, nullable = false) val rankedSeasonId: Int,
    @Column(name = "event_brawlstars_id", updatable = false, nullable = false) val eventBrawlStarsId: Long,
) : BaseTimeEntity() // id 컬럼: battle_event_ranked_event_id

interface BattleEventRankedEventJpaRepository : JpaRepository<BattleEventRankedEventEntity, Long> {
    fun findAllByRankedSeasonId(rankedSeasonId: Int): List<BattleEventRankedEventEntity>
}
```

- [ ] **Step 1: 엔티티와 리포지토리를 만든다**

`BattleEventSoloRankEventEntity` 를 본떠 Interfaces 대로 쓴다.

- [ ] **Step 2: `schema.sql` 에 새 테이블을 더한다**

```sql
create table if not exists battle_event_ranked_event
(
    battle_event_ranked_event_id bigint generated always as identity primary key,
    ranked_season_id             int          not null,
    event_brawlstars_id          bigint       not null,
    created_at                   timestamptz  not null default now(),
    updated_at                   timestamptz  not null default now()
);
create unique index if not exists uk_battle_event_ranked_event__1 on battle_event_ranked_event (ranked_season_id, event_brawlstars_id);
```

- [ ] **Step 3: 마이그레이션을 쓴다**

`V261119a__add_battle_event_ranked_event.sql` 은 위 DDL 과 복사 문장이다. 복사는 옛 테이블이 있을 때만 실행되게 감싼다(옛 테이블을 지운 뒤 다시 실행해도 오류가 없어야 한다).

```sql
-- 적용 시점: 스펙 8장의 1단계(병합 전)와 6단계(백엔드 배포 뒤). 여러 번 실행해도 같다.
do $$
begin
    if to_regclass('battle_event_solo_rank_event') is not null then
        insert into battle_event_ranked_event (ranked_season_id, event_brawlstars_id, created_at, updated_at)
        select 30 + (split_part(solo_rank_season_key, '-', 1)::int - 1) * 4 + split_part(solo_rank_season_key, '-', 2)::int,
               event_brawlstars_id, created_at, updated_at
        from battle_event_solo_rank_event
        on conflict (ranked_season_id, event_brawlstars_id) do nothing;
    end if;
end $$;
```

- [ ] **Step 4: 로컬 PostgreSQL 에서 두 번 실행해 본다**

Task 2 의 컨테이너(`ranked-naming-pg`, 포트 55433)를 쓴다. 옛 테이블에 `('5-4', 15000001)`, `('5-4', 15000002)`, `('1-1', 15000003)` 을 넣고 마이그레이션을 두 번 실행한다.

Run: `psql -h localhost -p 55433 -U postgres -d imstargg -Atc "select ranked_season_id, event_brawlstars_id from battle_event_ranked_event order by 1, 2"`
Expected: `31|15000003`, `50|15000001`, `50|15000002` 세 줄. 두 번째 실행에서도 세 줄이다.

이어서 `drop table battle_event_solo_rank_event` 를 하고 마이그레이션을 한 번 더 실행한다.
Expected: 오류 없음, 세 줄 그대로.

- [ ] **Step 5: 백엔드 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 6: Commit**

```bash
git add imstargg-backend/infrastructure/db-core
git commit -m "feat(backend): 시즌 id 로 묶는 경쟁전 맵 풀 테이블을 더한다"
```

---

### Task 8: 시즌·맵 풀 호출부 옮기기와 옛 것 지우기

**선행:** Task 6, Task 7.

**Files (백엔드):**
- Create: `core-api/.../api/controller/v1/response/RankedSeasonResponse.kt` (`git mv SoloRankSeasonResponse.kt`)
- Create: `core-batch/.../domain/battle/RankedSeasonCache.kt`, 테스트 `RankedSeasonCacheTest.kt` (둘 다 `git mv`)
- Modify: `core-api` 의 `SeasonController.kt`, `BattleEventController.kt`, `PlayerStatisticsController.kt`, `PlayerStatisticsQueryComposer.kt`, `BattleEventService.kt`, `BattleEventRepositoryWithCache.kt`
- Modify: `core-batch` 의 `BattleEventSyncItemWriter.kt`, `BattleEventSyncJobConfig.kt`
- Modify: `db-core` 의 `BattleJpaRepositoryCustom.kt` (주석의 `SoloRankSeason.of()`)
- Modify: 위를 쓰는 테스트 (`SeasonControllerTest`, `BattleEventServiceTest`, `BattleEventSyncItemWriterTest`, `BattleEventSyncJobTest` 등)
- Delete: `SoloRankSeason.kt`, `SoloRankSeasonTest.kt`, `BattleEventSoloRankEventEntity.kt`, `BattleEventSoloRankEventJpaRepository.kt`
- Modify: `schema.sql` (옛 테이블과 인덱스를 지운다)
- Create: `db/migration/V261119c__drop_battle_event_solo_rank_event.sql`

**Files (프론트):**
- Modify: `imstargg-frontend/src/api/types.ts` (343행 부근), `src/api/endpoints/season.ts`, `src/api/endpoints/playerStatistics.ts`, `src/hooks/queries/queryKeys.ts`, `src/hooks/queries/useSeasons.ts`, `src/hooks/queries/usePlayerStatistics.ts`
- Modify: `app/players/[tag]/_components/statistics/PlayerStatistics.tsx`, `PlayerStatisticsControls.tsx`

**Interfaces:**
- Consumes: `RankedSeason.V2` (Task 6, 날짜가 필요한 곳은 모두 `V2`), `BattleEventRankedEventEntity`·`BattleEventRankedEventJpaRepository.findAllByRankedSeasonId` (Task 7).
- Produces (백엔드):
  - `GET /v1/seasons/ranked` → `ListResponse<RankedSeasonResponse>`, `data class RankedSeasonResponse(val id: Int, val startAt: Instant, val endAt: Instant)`.
  - `GET /v1/events/ranked?seasonId={Int, 선택}` → `BattleEventService.getRankedEvents(seasonId: Int? = null): List<BattleEvent>`.
  - `…/brawler/solo-ranked?seasonId={Int, 선택}`, `…/brawler-role/solo-ranked?seasonId={Int, 선택}` (경로와 함수 이름은 그대로).
  - `BattleEventRepositoryWithCache.findAllRankedEventBrawlStarsIds(rankedSeasonId: Int): List<BrawlStarsId>`.
  - `RankedSeasonCache.get(battleAt: Instant): RankedSeason.V2`.
- Produces (프론트):
  - `interface RankedSeasonResponse { id: number; startAt: string; endAt: string }` (`startAt`·`endAt` 의 형은 지금 `SoloRankSeasonResponse` 와 같게 둔다).
  - `seasonApi.ranked()`, `queryKeys.season.ranked()`, `useRankedSeasons()`.
  - `playerStatisticsApi.soloRankedBrawler(tag, seasonId: number, opts?)`, `soloRankedRole(tag, seasonId: number, opts?)` — 쿼리 `?seasonId=50`.
  - 상태·prop: `rankedSeasonId: number | null`, `rankedSeasons`, `onRankedSeasonChange: (id: number) => void`.

- [ ] **Step 1: 백엔드 테스트를 먼저 옮긴다 (실패하는 테스트)**

`SeasonControllerTest`: `/v1/seasons/ranked` 가 `content[0].id == 31` 과 `startAt`·`endAt` 을 주고, 응답에 `key`·`number`·`month` 가 없다(스펙 2.2-a). `BattleEventServiceTest`: `getRankedEvents(seasonId = 50)` 이 그 시즌의 맵을 주고, `getRankedEvents(seasonId = 999)` 와 `getRankedEvents(seasonId = 30)` 은 `CoreException(ErrorType.INVALID_REQUEST)` 다. `RankedSeasonCacheTest`: 공백 시각(2026-11-18 20:00 KST)의 전투가 id 51 시즌을 받는다. 통계 컨트롤러 테스트가 있으면 `seasonId=2147483647` 이 바로 4xx 로 끝나는 경우를 더한다(없으면 `RankedSeasonTest` 의 상한 테스트로 갈음한다).

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test :core:core-batch:test`
Expected: 컴파일 실패

- [ ] **Step 3: `core-api` 를 옮긴다**

- `SeasonController.soloRank` → `ranked`, 경로 `/v1/seasons/ranked`.
- `BattleEventController.getSoloRankEvents` → `getRankedEvents`, 경로 `/v1/events/ranked`, 파라미터 `seasonId: Int?`. `@GetMapping("/v1/events/{id}")` 보다 먼저 매칭되는지는 지금 `/solo-rank` 와 같은 방식이라 바꿀 것이 없다.
- `BattleEventService.getSoloRankEvents` → `getRankedEvents(seasonId: Int?)`. 시즌은 지금처럼 `RankedSeason.V2.all(clock)` 에서 `id` 로 찾고, 없으면 `CoreException(ErrorType.INVALID_REQUEST, "seasonId=$seasonId")` 다. 주석의 `ofKey` 설명은 `ofId` 에 맞게 고친다.
- `PlayerStatisticsController` 의 두 `solo-ranked` 핸들러: `seasonKey: String?` → `seasonId: Int?`, `SoloRankSeason.ofKey(it)` → `RankedSeason.V2.ofId(it)`. `IllegalArgumentException` 은 지금 `ofKey` 실패와 같은 방식으로 4xx 가 된다(바뀌면 그대로 맞춘다).
- `PlayerStatisticsQueryComposer` 의 파라미터 형을 `RankedSeason.V2` 로 바꾼다.

- [ ] **Step 4: `core-batch` 와 `db-core` 를 옮긴다**

`RankedSeasonCache` 는 `RankedSeason.V2` 를 담고 `key` 대신 `id` 로 같은 시즌을 판정한다. `BattleEventSyncItemWriter.createSoloRankEvents` → `createRankedEvents`, `existingSoloRankEventIds` → `existingRankedEventIds`(키 형 `Int`), 엔티티·리포지토리는 Task 7 의 것을 쓴다. `BattleJpaRepositoryCustom` 의 주석은 `RankedSeason.V2.of()` 로 고친다.

- [ ] **Step 5: 옛 것을 지운다**

Files 의 Delete 네 개를 지운다. `schema.sql` 에서 `battle_event_solo_rank_event` 와 인덱스를 지운다. `V261119c__drop_battle_event_solo_rank_event.sql` 을 쓴다.

```sql
-- 적용 시점: 스펙 8장의 8단계. 새 앱이 새 테이블을 쓰는 것을 확인한 뒤에 실행한다.
drop table if exists battle_event_solo_rank_event;
```

- [ ] **Step 6: 백엔드 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 7: 프론트를 옮긴다**

Interfaces 대로 바꾼다. 시즌 선택의 표시는 `시즌 {s.id}` 다. `Select` 의 값은 문자열이므로 `String(id)` 로 넘기고 `Number(value)` 로 받는다. 첫 로드의 기본값은 지금처럼 목록의 마지막 시즌이다.

- [ ] **Step 8: 프론트 검사를 돌린다**

Run: `cd imstargg-frontend && pnpm typecheck && pnpm lint && pnpm test:run`
Expected: 모두 통과

- [ ] **Step 9: Commit**

```bash
git add -A imstargg-backend imstargg-frontend
git commit -m "refactor: 경쟁전 시즌을 공식 id 로 식별하고 맵 풀을 새 테이블로 옮긴다"
```

---

### Task 9: 전체 검증

**선행:** Task 1~8.

- [ ] **Step 1: 옛 표기를 저장소 전체에서 찾는다**

Run:
```bash
grep -rnE "SoloRank|soloRank|solo_rank|SOLO_RANK|solo-rank|solorank" \
  --include='*.kt' --include='*.sql' --include='*.yml' --include='*.ts' --include='*.tsx' --include='*.css' --include='*.md' \
  AGENTS.md docs/superglossary docs/superdomain imstargg-backend imstargg-frontend imstargg-admin-frontend/src imstargg-deploy \
  | grep -v "/build/\|/node_modules/\|/.next/\|docs/superpowers/\|docs/release/"
```
Expected: 남는 것은 아래뿐이다.
- `SOLO_RANKED`, `soloRanked`, `isSoloRanked`, `solo-ranked`, `SoloRanked…` (전투 유형)
- `db/migration/` 의 기존 파일과 `V261119a`·`V261119b`·`V261119c`
- `imstargg-frontend/src/domain/statistics/enums.ts` 의 `LEGACY_TIER_RANGES` 와 그 테스트
- `docs/superglossary/glossary.md` 의 금지 표기 `solo rank`

- [ ] **Step 2: 용어 검사를 한다**

`superglossary:check` 스킬로 이 브랜치의 변경을 본다. 어긋나는 이름이 나오면 고치고 해당 검사를 다시 돌린다.

- [ ] **Step 3: 캐시에 들어가는 형을 확인한다**

Run: `grep -rn "@Cacheable\|@CachePut" imstargg-backend/core/core-api/src/main --include='*.kt' -A3 | grep -E "Cacheable|fun "`
캐시되는 함수의 반환 형과 그 안의 형 가운데 이 작업에서 이름이 바뀐 것(`RankedRank`, `RankedSeason`, `StatsTierRange` 값)이 있는지 본다. 결과를 스펙 7.3 에 한 줄로 적는다("없음" 또는 형 이름과 캐시 이름).

- [ ] **Step 4: 백엔드 전체 검사**

Run: `cd imstargg-backend && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: 프론트 전체 검사**

Run: `cd imstargg-frontend && pnpm typecheck && pnpm lint && pnpm test:run`
Expected: 모두 통과

- [ ] **Step 6: 새 프론트를 옛 백엔드에 붙여 빌드한다 (배포 창 확인)**

`NEXT_PUBLIC_API_BASE_URL` 을 운영 API 주소로 두고(로컬 `.env*` 의 값) 빌드한다. 운영 백엔드는 아직 옛 버전이다.

Run: `cd imstargg-frontend && pnpm build`
Expected: 빌드 성공. `/events/[id]` 가 로테이션 이벤트만으로 미리 만들어진다.

- [ ] **Step 7: 네 화면을 연다**

`pnpm start` 로 띄우고(3000 포트에 남은 서버가 없는지 먼저 본다) 스펙 8장 "창 동안 보여야 하는 모습" 표의 화면을 연다.

| 화면 | 기대 |
|---|---|
| `/events` | 로테이션이 보이고 경쟁전 맵 풀 구역은 비거나 숨겨진다. 오류 페이지가 아니다 |
| `/players/88J8Q9RPV` 의 통계 탭에서 경쟁전 선택 | 시즌 선택지가 비고 통계는 빈 상태. 오류 페이지가 아니다 |
| `/players/88J8Q9RPV` 의 전적 | 전투 목록이 보인다. 등급 아이콘만 없다 |
| `/brawlers?tier=RANKED_MYTHIC_PLUS` | 빈 상태나 안내 문구. 오류 페이지가 아니다 |

기대와 다른 화면은 스펙 10장에 따라 그 화면만 고치고 Step 5~7 을 다시 한다. 고친 내용은 따로 커밋한다.

- [ ] **Step 8: 로컬 컨테이너를 지운다**

Run: `docker rm -f ranked-naming-pg`

- [ ] **Step 9: Commit (Step 3 의 스펙 수정이 있으면)**

```bash
git add docs/superpowers/specs/2026-11-19-ranked-naming-design.md
git commit -m "docs: 경쟁전 이름 정리의 캐시 확인 결과를 적는다"
```
