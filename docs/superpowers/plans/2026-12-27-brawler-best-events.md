# 브롤러 상세 '잘 맞는 이벤트' 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 브롤러 상세에 고른 티어 구간의 맵 가운데 평소보다 승률이 높은 맵을 보이고, 머리의 이벤트 셀렉트를 뺀다.

**Architecture:** core-api 는 브롤러 하나의 이벤트별 승률 · 전투 수(200회 이상)를 한 번에 준다. 프런트는 이 값을 로테이션 또는 경쟁전 맵 목록과 머리가 쓰는 모든 이벤트 승률에 이어 맵을 고른다.

**Tech Stack:** Kotlin · Spring Boot 4 · JPA / Next.js 15.5 · React 19 · TanStack Query 5

**Spec:** [설계](../specs/2026-12-27-brawler-best-events-design.md) · 이슈 #277

## Global Constraints

- 전투 하한 200은 서버의 `BrawlerTierScore.TIER_MIN_BATTLE_COUNT` 한 곳에만 둔다.
- 다섯까지, +0.1%p 이상, 차이가 큰 순(같으면 전투가 많은 순). 744 미만은 셋 + '이벤트 N개 더 보기'.
- 문구: '잘 맞는 이벤트' · '현재 진행 중' · '경쟁전 맵' · '데이터가 부족해요' · '평소보다 승률이 높은 이벤트가 없어요' · '통계를 불러오지 못했어요' · '통계를 준비하고 있어요'.
- 화면에 기준이나 집계 방식을 풀어 쓰지 않는다. 360 폭에서 넘치지 않는다.
- 백엔드 시험은 `env -u SPRING_PROFILES_ACTIVE` 로 돌리고 Gradle 을 동시에 둘 돌리지 않는다.
- 셀렉트를 빼는 것과 새 칸은 같은 PR 이다. 커밋에 이슈 종료 키워드를 쓰지 않는다.

## Review Focus

- 트로피 구간에서 경쟁전 구간으로 바꾸는 동안, 앞 구간의 표 옆에 새 구간의 말('경쟁전 맵')이 서지 않는다. → 태스크 4
- 두 쿼리(모든 이벤트 · 이벤트별) 가운데 하나만 먼저 와도 다른 조건끼리 뺀 %p 를 그리지 않는다. → 태스크 4
- 오래된 HTML 로 들어온 사람이 끝난 로테이션을 보지 않는다. → 태스크 4
- 새 API 만 실패한 서버 그리기에서 쪽이 오류가 되지 않는다. → 태스크 4
- 전투는 충분한데 나은 맵이 없는 브롤러에게 '데이터가 부족해요' 라고 하지 않는다. → 태스크 3 · 4

---

### Task 1: core-api 조회

**Files:** `core-api` 의 `statistics` 패키지
- Create: `domain/BrawlerEventResultStats.kt`, `controller/response/BrawlerEventResultStatsItemResponse.kt`, 시험 `domain/BrawlerEventResultStatsTest.kt`
- Modify: `BattleResultStatsRepository` · `BattleResultStatsRepositoryWithCache` · `BattleResultStatsService` · `StatsQueryComposer` · `StatsController`, db-core `BrawlerBattleResultStatsJpaRepository`, `gradle.properties`(core-api 1.11.0-SNAPSHOT)
- Test: 위 클래스의 시험 넷 + `StatisticsCacheKeyTest`

**Produces:**
- `BrawlerEventResultStats(items: List<BrawlerEventResultStatsItem>)`, `create(counts: List<BrawlerEventResultCount>)`
- `BrawlerEventResultStatsItem(eventId: BrawlStarsId, battleCount: Long, winRate: Double)`
- `GET /v1/statistics/brawler/event/result?brawlerId&tierRange&patchDate` → `{ content: [{ eventId, battleCount, winRate }] }`
- 캐시 키 `'v1:brawlerEventResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId`

- [ ] 시험: `전투 수가 200 이면 남고 199 면 빠진다`(무승부 포함), `승률은 승 ÷ (승 + 패) 다`, `전투가 많은 순이고 같으면 이벤트 번호순이다`, `빈 입력은 빈 items`
- [ ] 시험: 리포지토리가 다른 브롤러 · 패치 · 구간의 줄을 넣지 않는다. 컨트롤러 응답 모양과 `brawlerId` 없음 400, 날짜 형식 400, 고를 수 없는 패치일 NOT_FOUND
- [ ] 실패를 확인하고 구현한다
- [ ] `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck test` 통과, 커밋

### Task 2: 프런트 데이터

**Files:**
- Modify: `src/domains/statistics/{dto,api,model,queries}.ts`, `src/domains/event/queries.ts`, `src/domains/queryKeys.ts`, `scripts/e2e-mock-api.mjs`
- Create: `tests/fixtures/api/statistics/event/16000001.json`(합성)
- 옮김: `remainingLabel`(`app/events/_lib/eventCards.ts` → `src/lib/time.ts`), `formatPercentPoint`(`app/events/[id]/_lib/resultRows.ts` → `src/domains/statistics/compare.ts`)

**Produces:**
- `BrawlerEventResultStatsItem { eventId: number; battleCount: number; winRate: number }`, `toBrawlerEventResultStatsItem(dto)`
- `statsQueries.brawlerEventResult(brawlerId: number, filter: StatsFilter)`, `eventQueries.rotation()`, `eventQueries.ranked()`

- [ ] 시험: 요청 주소와 인자, 키, 모델 변환. 옮긴 함수의 시험은 함께 옮긴다
- [ ] 구현하고 `pnpm typecheck && pnpm test:run` 통과, 커밋

### Task 3: 맵 고르기

**Files:** Create `app/brawlers/[id]/_lib/eventRows.ts` + 시험

**Produces:**
- `bestEventRows(events: readonly EventChoice[], stats: readonly BrawlerEventResultStatsItem[], overallWinRate: number | null): BestEvents`
- `EventChoice { event: BattleEvent; endTime: string | null }`
- `BestEvents = { type: "insufficient" } | { type: "none" } | { type: "rows"; rows: EventRow[] }`
- `EventRow { event: BattleEvent; endTime: string | null; winRate: number; diff: number; battleCount: number }`
- `eventHref(eventId: number, filter: StatsFilter, patches: StatsPatch[]): string`

- [ ] 시험: 목록에 없는 이벤트의 통계는 빠진다 / 통계가 없는 이벤트(쇼다운)는 빠진다 / 0.0%p 는 빠지고 0.1%p 는 남는다 / 차이 순, 같으면 전투 순 / 다섯까지 / 통계가 하나도 없으면 `insufficient`, 있는데 나은 것이 없으면 `none` / 전체 승률이 없으면 `insufficient` / 기본 조건의 주소에는 물음표가 없고 신화+ 면 `?tier=RANKED_MYTHIC_PLUS`
- [ ] 구현하고 통과, 커밋

### Task 4: 칸을 그리고 셀렉트를 뺀다

**Files:**
- Create: `app/brawlers/[id]/_components/EventsCard.tsx`
- Modify: `BrawlerScreen` · `BrawlerHero` · `KeyCard` · `MatchupSection` · `loadBrawlerPage`, `src/features/stats-filter/useStatsFilter.ts`, `StateView`
- Delete: `app/brawlers/[id]/_lib/eventOptions.ts` 와 시험
- Test: `BrawlerScreen.test.tsx`, `loadBrawlerPage.test.ts`, `useStatsFilter.test.tsx`

**Consumes:** 태스크 2 · 3
**Produces:** `BrawlerPageData` 의 `events` 가 `rotation: RotationEvent[]` · `rankedEvents: BattleEvent[]` · `eventStats: BrawlerEventResultStatsItem[] | null` 로 바뀐다

- [ ] 시험: 첫 HTML 의 표와 목차 '이벤트', 구간을 바꾸면 표와 제목 옆의 말이 함께 바뀜, 빈 상태 둘, 실패와 다시 시도, 준비 중, 더 보기, 오래된 HTML 이면 로테이션을 다시 받음, 새 API 만 실패한 로더는 `eventStats: null`, `?event=` 는 무시, 셀렉트가 없는 두 머리
- [ ] 구현하고 `pnpm typecheck && pnpm lint && pnpm knip && pnpm test:run` 통과, 커밋

### Task 5: 디자인 시스템과 문서

**Files:** `design-system/`(BrawlerHero · KeyMetric · FilterBar · StateView 의 설명 · 미리보기 · CSS), `pnpm ds:sync` 결과, `design-mockups/project/`(두 보드 · 결정 기록 92장), 데이터 공백 문서

- [ ] 머리의 셀렉트 자리 CSS 를 지우고 지표 카드 첫 줄을 한 줄로 바꾼다. 미리보기 사본(`previews/` · `bundle.css`)은 저장소의 생성 절차를 따른다
- [ ] `pnpm ds:sync --check` 와 저장소의 디자인 시스템 검사 통과, 커밋

### Task 6: E2E 와 확인

- [ ] `tests/e2e/brawler-detail.spec.ts` 의 셀렉트 시험을 새 모양으로 바꾸고, 360 폭 카드 안 넘침과 구간 전환을 더한다. 넘침 검사는 CSS 를 망가뜨려 실패하는지 확인한다
- [ ] `pnpm test:e2e` 통과
- [ ] 두 구간을 데스크탑 · 모바일로 본다. 전체 변경을 별도 검토자에게 맡긴다
