# 웹과 모바일 앱이 함께 쓸 계산 옮기기(2단계) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 웹의 `app/**/_lib` 에 묶인 전적 · 통계 규칙을 모바일 앱이 읽을 수 있는 자리(`src/lib` · `src/domains` · 이름을 적은 `src/features` 파일)로 옮긴다. 웹에 보이는 값은 하나도 바뀌지 않는다.

**Architecture:** 함수마다 '규칙'(고르기 · 거르기 · 정렬 · 세기 · 짝짓기)과 '표시'(글자 · 링크 · 그림 주소 · 셀렉트 항목)를 가른다. 규칙만 옮기고, `_lib` 의 원래 함수는 규칙의 결과에 표시를 입히는 껍데기로 남긴다. 그래서 화면 컴포넌트는 거의 바뀌지 않는다.

**Tech Stack:** TypeScript · React 19 · Next 15.5 · Vitest 4 · ESLint 10 · knip. 백엔드와 `imstargg-mobile` 의 화면은 고치지 않는다.

**Spec:** `docs/superpowers/specs/2026-12-27-mobile-app-design.md` 4.2 (9절의 2). 이슈 [#284](https://github.com/no-commit-today/imstargg-v2/issues/284). 앞선 계획: `2026-12-28-mobile-foundation.md`. 같은 브랜치에 이어서 한다(사용자, 2026-12-28: PR 은 모두 마무리한 뒤에 만든다). HTTP 클라이언트의 별칭과 릴리즈 도구의 `mobile` 을 쓴다.

**시험본:** 2026-12-28 에 세 사본에서 나눠 옮겨 보고 웹의 전체 테스트를 통과시켰다. 패치는 이 워크트리의 `.superpowers/mobile-app/patches/{battle-player,statistics,club-event-search}.patch`, 자세한 조사는 `.superpowers/mobile-app/scout/calc-*.md` 다(git 이 무시한다). 세 패치는 Task 1 의 정렬 타입을 각자 갖고 있어 그대로 차례로 붙지 않는다. 태스크에 맞는 부분만 가져다 쓴다.

## Global Constraints

- 경로는 `imstargg-frontend/` 기준이다. `P/` 는 `app/players/[tag]/` 다.
- **웹에 보이는 값과 화면이 바뀌지 않는다.** 껍데기로 남는 함수의 기존 테스트는 기대값을 고치지 않는다. import 자리와, 이 계획이 적은 새 인자만 고친다.
- 도메인 방향은 그대로다: player → brawler, battle → brawler · event, statistics → brawler. `domains` 는 `ds` · `features` 를 부르지 않는다. 넓히지 않는다.
- 태스크마다 더하기 → 부르는 곳 바꾸기 → 옛것 지우기를 끝낸다. 끝에 `pnpm typecheck && pnpm lint && pnpm knip && pnpm test:run` 이 모두 통과한다. 옛 이름을 다시 내보내는 파일을 남기지 않는다.
- 여기 적은 것 말고는 동작을 고치지 않는다. 옮기다 찾은 버그는 적어 두고 따로 다룬다(알고 있는 것: 승률 0.5125 는 화면에 51.2%, 전체 대비 계산에는 51.3 으로 쓰인다).
- 모바일 앱만 쓸 함수를 미리 만들지 않는다.
- 백엔드 · 디자인 시스템 CSS · 시안은 고치지 않는다. 픽스처에 운영의 닉네임 · 태그를 넣지 않는다.
- 커밋은 태스크가 끝났다는 보고 뒤에 조정자가 한다. 커밋 시각과 push 는 사용자에게 먼저 묻는다. 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. 종료 키워드를 쓰지 않고 PR 본문에 `Refs #284`.

## Review Focus

1. 듀얼처럼 같은 태그가 셋인 전투: 첫 브롤러가 나이고 나머지 둘은 팀원으로 남는다. → Task 4.
2. 결과 없는 전투가 섞인 최근 25판: 25판을 먼저 자른 뒤에 센다. → Task 4.
3. 값이 같은 줄(트로피가 같은 멤버, 전투 수가 같은 모드 · 브롤러): 차례가 지금과 같다. → Task 4 · 9.
4. 표본이 부족하거나 티어가 없는 브롤러: 빈칸이고, 0% 로 보이지 않는다. → Task 7 · 8.
5. 목록을 받은 시각에 딱 끝나는 이벤트: 끝난 것으로 본다. → Task 10.

---

### Task 1: 정렬 타입을 `src/lib/sort.ts` 로 옮긴다

**Files:** Create `src/lib/sort.ts`, `src/lib/sort.test.ts`. Modify `src/ds/components/{DataTable,FilterBar}.tsx` 와 두 테스트, `src/ds/components/index.ts`(재수출을 뺀다), 그리고 `TableSort` 를 부르는 14곳:
`app/brawlers/_components/{BrawlersScreen,BrawlersTable}.tsx`, `app/brawlers/_lib/brawlerRows.ts`, `app/clubs/[tag]/_components/ClubMembers.tsx`, `app/clubs/[tag]/_lib/clubView.ts`, `app/events/[id]/_components/{RankStats,RankStatsTable,ResultStats,ResultStatsTable}.tsx`, `app/events/[id]/_lib/{rankRows,resultRows}.ts`, `P/_components/{OwnedBrawlersTable,PlayerBrawlersScreen}.tsx`, `P/_lib/joinOwnedWithSeason.ts`.

**Interfaces (Produces):**

```ts
export type SortOrder = "descending" | "ascending";
export type TableSort<K extends string = string> = { key: K; order: SortOrder };
export function nextSortOrder(current: SortOrder | null): SortOrder;
```

- [ ] **Step 1:** `DataTable.test.tsx` 의 "nextSortOrder — README 순서" 를 `src/lib/sort.test.ts` 로 옮기고 실패를 본다.
- [ ] **Step 2:** `DataTable.tsx:17-23` 의 선언을 옮기고 부르는 곳을 `@/lib/sort` 로 바꾼다.
- [ ] **Step 3:** 검사 넷 → 커밋 `refactor(frontend): 정렬 타입을 lib 로 옮긴다`

---

### Task 2: 역할 차례와 정수 퍼센트를 한 곳에 둔다

**Files:** Modify `src/domains/brawler/labels.ts`(+test), `src/lib/format.ts`(+test), `app/brawlers/_lib/brawlerRows.ts`, `P/_lib/{labels,recentBattles,joinOwnedWithSeason}.ts`, `P/_components/RecentSummary.tsx`.

**Interfaces (Produces):**

```ts
export const BRAWLER_ROLE_ORDER: readonly BrawlerRole[]; // brawler/labels.ts: 탱커 · 대미지 딜러 · 어쌔신 · 저격수 · 투척수 · 컨트롤러 · 서포터
export function percentInt(rate: number | null): number | null;   // lib/format.ts, P/_lib/labels.ts 의 것 그대로. null 은 null
export function formatPercentInt(rate: number | null): string;    // null 은 '–'
```

- [ ] **Step 1: 테스트**
  - `labels.test.ts` "BRAWLER_ROLE_ORDER 는 모든 역할을 한 번씩 담는다": `BRAWLER_ROLES` 와 같은 집합이고 차례가 위와 같다.
  - `format.test.ts` "정수 퍼센트는 반올림한다": `0.604 → 60`, `23 / 40 → 57`(이진 소수라 지금 이렇게 나온다. 그대로 고정한다), `null → "–"`.
- [ ] **Step 2:** 두 벌이던 차례(`brawlerRows.ts:163`, `P/_lib/labels.ts:4`)를 지우고 이것을 부른다. `P/_lib/labels.ts` 에는 `decidedRate` 만 남는다(Task 4 에서 없앤다).
- [ ] **Step 3:** 검사 넷 → 커밋 `refactor(frontend): 역할 차례와 정수 퍼센트를 한 곳에 둔다`

---

### Task 3: 함께 읽는 파일이 웹에 묶이지 않게 지킨다

**Files:** Modify `eslint/boundaries.mjs`, `tests/architecture.test.ts`, `src/lib/http/client.ts`(예외 한 줄), `AGENTS.md`. Create `tests/architecture.fixtures/src/features/shared/{good,goodToo,notListed,bad}.ts`, `tests/architecture.fixtures/src/web/store.ts`, `tests/architecture.fixtures/src/lib/Jsx.tsx`. Modify `.claude/skills/release-management/scripts/test_detect_changed_apps.py`(저장소 루트).

**Interfaces (Produces):** `export const SHARED_FEATURE_FILES`(`eslint/boundaries.mjs`, 모바일 앱이 함께 읽는 `src/features` 파일 경로의 목록). 처음에는 `src/features/renewal/listOpen.ts`, `src/features/search/groupText.ts`, `src/features/search/runSearch.ts` 다. Task 6 · 10 · 11 이 한 줄씩 더한다.

- [ ] **Step 1: 구조 테스트를 먼저 쓴다.** `Report` 에 `sharedFeatures: string[]`, `analyze(root, roots, shared: readonly string[] = [])`.
  - "모바일 앱이 함께 읽는 src/features 파일(SHARED_FEATURE_FILES)은 lib · domains 와 서로만 import 한다"
  - 검사기 자체: "모바일 앱이 함께 읽는 파일: web · 목록 밖의 파일 · 외부 패키지는 타입만이어도 막고, 없는 파일도 짚는다"
  - 검사기 자체: "lib 의 .tsx 는 react 를 import 하지 않아도 막는다"
  - 실패 문구 끝에 고칠 곳(`eslint/boundaries.mjs 의 SHARED_FEATURE_FILES`)을 적는다. 픽스처의 import 는 상대 경로로 쓴다(별칭은 `tsc` 가 실패한다).
- [ ] **Step 2: 전역을 막는다.** `boundaryBlocks` 에 `no-restricted-globals` 블록을 더한다. 대상은 `src/lib` · `src/domains` · `SHARED_FEATURE_FILES`(테스트와 `src/lib/env.ts` 는 뺀다). 이름: `window` `document` `navigator` `location` `history` `localStorage` `sessionStorage` `indexedDB` `matchMedia` `getComputedStyle` `addEventListener` `removeEventListener` `process`. 지금 걸리는 곳은 `client.ts` 의 `typeof window` 하나다. 까닭(서버에서만 다시 시도한다. React Native 에는 `window` 가 있다)을 적고 그 줄만 예외로 둔다.
- [ ] **Step 3: 덫을 확인한다.** `src/lib` 의 임시 파일에 `window.innerWidth`, `runSearch.ts` 에 `@/web` 타입 import 를 넣으면 각각 lint 와 구조 테스트가 실패한다. 되돌린다.
- [ ] **Step 4:** 릴리즈 도구의 `_config.py` 의 `src/features` 항목과 `SHARED_FEATURE_FILES` 가 같은지 본다(처음에는 릴리즈 스크립트의 시험이었고, 최종 검토에서 CI 가 도는 웹의 `tests/architecture.test.ts` 로 옮겼다).
- [ ] **Step 5: `AGENTS.md`** 의 `src/features` 행에 "모바일 앱이 함께 읽는 규칙 파일(`SHARED_FEATURE_FILES`)은 lib · domains 와 서로만", 배치 규칙 2 에 "허용 방향 밖의 두 도메인을 잇는 계산을 모바일 앱도 쓰면 `src/features/<f>` 의 규칙 파일" 을 더한다.
- [ ] **Step 6:** 검사 넷과 릴리즈 unittest → 커밋 `test(frontend): 모바일 앱과 함께 읽는 파일의 경계를 지킨다`

---

### Task 4: 전투의 팀과 최근 전투 요약

**Files:** Create `src/domains/battle/{teams,typeLabels}.ts`(+test). Modify `src/domains/battle/summary.ts`(+test), `P/_lib/{battleRows,recentBattles}.ts`, `P/_components/RecentSummary.tsx`. Delete `P/_lib/labels.ts`.

**Interfaces (Produces):**

```ts
// teams.ts — 한 전투를 내 쪽에서 본다
// TeamPlayer.me 는 태그가 같으면 true 다. 듀얼은 셋 모두 true(펼친 표가 세 줄을 다 내 줄로 칠한다).
// PlayerBattle.me 는 그 가운데 첫 줄, mates 는 내 팀에서 그 한 줄만 뺀 나머지다.
export interface TeamPlayer { player: BattlePlayer; me: boolean; star: boolean; damageRatio: number | null }
export interface BattleTeam { result: BattleResult | null; players: TeamPlayer[]; bannedBrawlers: Brawler[] }
export type BattleTeams =
  | { type: "versus"; hasStats: boolean; myTeam: BattleTeam; enemyTeam: BattleTeam }
  | { type: "rank"; ranks: { rank: number; me: boolean; players: TeamPlayer[] }[] };
export type PlayerBattleResult = { type: BattleResult } | { type: "rank"; rank: number };
export interface PlayerBattle { result: PlayerBattleResult | null; me: TeamPlayer | null; mates: TeamPlayer[]; teams: BattleTeams | null }
export function toPlayerBattle(battle: Battle, tag: string): PlayerBattle;
export function teamCountLabel(teams: readonly { players: readonly unknown[] }[]): string; // '솔로 · 10명', '트리오 · 4팀'
// typeLabels.ts
export function battleTypeLabel(type: BattleType | null): string | null; // RANKED 와 모르는 값은 null
// summary.ts 에 더한다
export interface BrawlerBattleSummary extends BattleSummary { brawler: Brawler }
export interface RecentBattleSummary extends BattleSummary {
  trophyChange: number | null; topBrawlers: BrawlerBattleSummary[]; roles: { role: BrawlerRole; counted: number }[] }
export function summarizeRecentBattles(battles: readonly Battle[], tag: string): RecentBattleSummary | null;
export interface ModeBattleSummary extends BattleSummary { key: string; name: string; colorKey: EventModeKey | null; iconUrl: string | null }
export interface ModeBattleSummaries { modes: ModeBattleSummary[]; rest: { modes: number; counted: number } | null }
export function summarizeModes(battles: readonly Battle[]): ModeBattleSummaries | null;
export function resultCountText(c: Pick<BattleSummary, "victories" | "draws" | "defeats">): string; // '7승 4무 10패'
```

- 남는 껍데기: `toBattleRow(battle, tag): BattleRowView` 와 View 타입들, `formatDuration`, `toRecentSummary`, `toModeWinRates`. `BattleResultView` 는 `PlayerBattleResult` 로 바꾼다. `decidedRate` 는 지운다(`summarizeBattles().winRate` 와 같은 식).
- `Rarity` 를 담던 자리는 `BrawlerRarityKey` 를 쓴다.
- **합치지 않는다**: `countedBattleResult`(summary.ts)는 빈 팀까지 센 수로 순위의 승패를 가르고, `toPlayerBattle` 은 빈 팀을 뺀다. 지금 동작 그대로 둔다.

- [ ] **Step 1: 테스트** (`teams.test.ts` · `summary.test.ts`)
  - "듀얼(한 사람이 같은 태그로 셋)은 첫 브롤러가 나이고, 나머지 둘은 팀원으로 남는다" → 팀원 브롤러 id `[2, 3]`, 내 팀의 `players.map((p) => p.me)` 는 `[true, true, true]`
  - "내 태그가 팀에 없으면 나는 null 이고 첫 팀을 내 팀으로 본다"
  - "빈 팀은 없는 것으로 본다"
  - "순위가 있으면 결과가 함께 와도 순위가 먼저다" → `{ type: "rank", rank: 2 }`
  - "막대 비율은 두 팀을 합친 최댓값이 기준이고, 모두 0 이면 비율이 없다"
  - "인원 글자": 트리오 넷 → `트리오 · 4팀`, 한 팀이 한 명 모자란 듀오 다섯 → `듀오 · 5팀`
  - "앞의 25판을 자른 뒤에 센다": 결과 없는 5판 + 승 25판 → 센 전투 20
  - "브롤러를 모르는 전투는 승패에는 들고 브롤러 · 역할에는 들지 않는다" → 센 전투 1, `topBrawlers []`, 역할 모두 0
  - "전투 수가 같으면 먼저 나온 쪽이 앞이다"(브롤러 · 모드 둘 다)
  - "트로피 변동은 센 전투의 합이고, 듀얼은 브롤러마다의 합이 들며, 25판 뒤는 세지 않고, 걸린 판이 없으면 null" → `2` · `16` · `-25` · `null`
  - "resultCountText: 무승부는 있을 때만 적는다"
  - "battleTypeLabel: 다섯 유형의 글자, RANKED · 모르는 값 · null 은 null"
  - "밴은 팀마다 팀원 차례로 모으고 겹쳐도 묶지 않는다" → `[11, 12, 11]` / `[]`
- [ ] **Step 2:** 구현하고 `battleRows.ts` · `recentBattles.ts` 를 껍데기로 바꾼다. `battleRows.test.ts` · `recentBattles.test.ts` 는 **한 글자도 고치지 않고** 통과해야 한다.
- [ ] **Step 3:** 검사 넷 → 커밋 `refactor(frontend): 전투의 팀과 최근 전투 요약을 도메인으로 옮긴다`

---

### Task 5: 플레이어의 빌드 칸 · 경쟁전 기록 · 명성 이름

**Files:** Move `P/_lib/ownedBuild.ts`(+test) → `src/domains/player/ownedBuild.ts`(`git mv`, 시그니처 그대로). Create `src/domains/player/rankedRecord.ts`(+test). Modify `src/domains/player/fameTierLabels.ts`(+test), `P/_lib/headerView.ts`, `P/_components/{OwnedBrawlersTable,PlayerHeader}.tsx`, `src/ds/components/index.ts`(쓰는 곳이 없어지는 `ItemSlot` · `BuffySlot` 타입 재수출을 지운다. 두면 knip 이 실패한다).

**Interfaces (Produces):** `buildSlots` · `buildItems` · `trophyBadge` · `BuildSlots` · `ItemSlot` · `BuffySlot`(`player/ownedBuild.ts`), `toRankedRecord` · `RankedRecordView`(`player/rankedRecord.ts`, 그대로), `fameLabel(fame: PlayerFame): { label: string; short: string }`.

- [ ] **Step 1:** `headerView.test.ts` 의 `toRankedRecord` 넷을 `rankedRecord.test.ts` 로 옮기고, `fameLabel` 의 이름 · 짧은 이름 테스트를 더한다. `toProfileView` 둘은 남는다.
- [ ] **Step 2:** 옮긴다. 부품과 모양이 맞는지는 `<ItemSlots {...buildSlots()} />` 의 타입 검사가 본다.
- [ ] **Step 3:** 검사 넷 → 커밋 `refactor(frontend): 보유 빌드와 경쟁전 기록을 플레이어 도메인으로 옮긴다`

---

### Task 6: 보유 브롤러와 시즌 통계 잇기

**Files:** Move `P/_lib/joinOwnedWithSeason.ts`(+test) → `src/features/owned-brawlers/ownedRows.ts`. Create `P/_lib/ownedFilters.ts`(+test). Modify `P/_components/{OwnedBrawlersTable,PlayerBrawlersScreen}.tsx`, `eslint/boundaries.mjs`, 릴리즈 도구의 `_config.py`.

**Interfaces (Produces):** `OwnedRow`, `joinOwnedWithSeason`, `filterOwnedRows`, `OwnedSortKey`, `DEFAULT_OWNED_SORT`, `sortOwnedRows`(그대로), 그리고

```ts
export interface RoleTotal { role: BrawlerRole | null; battles: number; winRate: number | null } // role null 은 전체
export function roleTotals(rows: readonly OwnedRow[]): RoleTotal[];
```

`P/_lib/ownedFilters.ts` 에 `RoleValue`, `roleCells(rows)`(`roleTotals` 에 글자를 입힌다), `OWNED_SORT_OPTIONS` 가 남는다.

- [ ] **Step 1:** `roleCells` 테스트를 `ownedFilters.test.ts` 로 옮기고 `ownedRows.test.ts` 에 `roleTotals` 를 더한다: 전투 0 인 역할은 `winRate null`, 첫 줄은 전체의 합.
- [ ] **Step 2:** 옮기고 `SHARED_FEATURE_FILES` 와 `_config.py` 에 `src/features/owned-brawlers/ownedRows.ts` 를 더한다.
- [ ] **Step 3:** 검사 넷과 릴리즈 unittest → 커밋 `refactor(frontend): 보유 브롤러와 시즌 통계 잇기를 함께 쓰는 파일로 옮긴다`

---

### Task 7: 브롤러 표 · 티어 상위 · 상성과 조합

**Files:** Create `src/domains/statistics/{brawlerRows,matchupRows}.ts`(+test). Modify `app/brawlers/_lib/brawlerRows.ts`(+test), `app/brawlers/[id]/_lib/{matchupRows,heroView}.ts`(+test), `app/_lib/{homeStrips,loadHomePage}.ts`(+test), `app/_components/{TopBrawlerStrip.tsx,HomeStrips.test.tsx}`, `app/brawlers/_components/{BrawlersScreen,BrawlersTable}.tsx` · `BrawlersTable.prefetch.test.tsx`, `app/brawlers/[id]/_components/{MatchupSection,MatchupCard}.tsx`.

**Interfaces (Produces):**
- `statistics/brawlerRows.ts`: `BrawlerStatsRow`, `joinBrawlerRows`, `BrawlerRowFilter`, `filterBrawlerRows`, `BrawlerSortKey`, `DEFAULT_BRAWLER_SORT`, `sortBrawlerRows`, `visibleBrawlerSort`(그대로), 그리고

```ts
export function findBrawlerRow(items: readonly BrawlerResultStatsItem[], brawlerId: number): BrawlerStatsRow | null;
export interface TopBrawler { brawler: Brawler; tier: StatsTier; winRate: number }
export function topBrawlers(brawlers: readonly Brawler[], items: readonly BrawlerResultStatsItem[], count: number): TopBrawler[];
```

- `statistics/matchupRows.ts`: `MATCHUP_MIN_BATTLES`, `TRIO_MIN_BATTLES`, `MatchupRow`, `hardMatchups`, `easyMatchups`, `pairMatchups`, `trioMatchups`(그대로).
- 남는 표시: `BrawlerRowView` · `toRowView` · `ROLE_OPTIONS` · `parseRole` · `hardestEnemies`(고르기는 `hardMatchups(items).slice(0, count)` 로), `heroMetrics` · `heroMeta` · `withPartner`, `CARD_ROWS` · `toMatchupView`. `TOP_BRAWLER_COUNT = 6` 은 `loadHomePage.ts` 로 간다(모바일 앱은 셋을 그린다). `app/brawlers/_lib/brawlerRows.ts` 의 중복 `MATCHUP_MIN_BATTLES` 는 지운다. `winRateChange.ts` 의 `MIN_BATTLES` 는 값만 같은 다른 규칙이라 두고 합치지 않는다.

- [ ] **Step 1: 테스트** 규칙의 기존 케이스를 새 자리로 옮기고 더한다.
  - "어려운 상대의 차례는 응답 차례와 같다(콜트 픽스처)": 하한을 넘긴 응답의 id 차례와 같다.
  - "count 만큼만 준다": 3 이면 `[7, 3, 5]`.
  - "줄이 없거나 티어가 없으면 null": `findBrawlerRow` 가 없는 id → `null`, 티어가 있는 id → `"A"`, 빈 목록 → `null`.
- [ ] **Step 2:** 옮긴다. "콜트 픽스처" 의 도우미는 `toMatchupView` 를 부를 수 없으니 `formatPercent` · `formatNumber` 로 같은 글자를 만든다. 기대 글자는 그대로다.
- [ ] **Step 3:** 검사 넷 → 커밋 `refactor(frontend): 브롤러 표와 상성 규칙을 통계 도메인으로 옮긴다`

---

### Task 8: 이벤트의 통계 줄과 빌드 묶음

**Files:** Create `src/domains/statistics/{resultRows,rankRows}.ts`(+test). Modify `src/domains/statistics/itemOwnership.ts`(+test), `app/events/[id]/_lib/{resultRows,rankRows}.ts`(+test), `app/events/[id]/_components/{ResultStats,ResultStatsTable,RankStats,RankStatsTable}.tsx` · `StatsTables.prefetch.test.tsx`, `app/brawlers/[id]/_lib/buildRows.ts`.

**Interfaces (Produces):**
- `resultRows.ts`: `ResultStatsRow`, `joinResultRows`, `ResultSortKey`, `DEFAULT_RESULT_SORT`, `sortResultRows`, `visibleResultSort`, `highestDiffRows`(셋 고정).
- `rankRows.ts`: `RankStatsRow`, `toRankRows`, `RankSortKey`, `DEFAULT_RANK_SORT`, `sortRankRows`, `formatAverageRank`.
- `itemOwnership.ts`:

```ts
export type BuildSectionKey = "gadgets" | "starPowers" | "hyperCharge" | "gears" | "buffies";
export interface BuildSection { key: BuildSectionKey; title: string; items: BrawlerDisplayItem[] }
export function toBuildSections(items: BrawlerItems, ownership: ItemOwnership): BuildSection[];
```

- 남는 표시: `toResultRowView` · `toRankRowView` · `brawlerCell.ts` 전부, `BuildRow` · `BuildGroup` · `buildGroups` · `GEAR_ROWS_MOBILE` · `TROPHY_OPTIONS`.

- [ ] **Step 1: 테스트** 규칙의 기존 케이스를 옮기고 더한다: "보유율 높은 차례, 같으면 받은 차례, 없는 것은 0% 뒤" → 1 없음 · 2 0.5 · 3 0.5 · 4 0 이면 `[2, 3, 4, 1]`. "버피는 차례 그대로이고 빈 묶음은 뺀다".
- [ ] **Step 2:** 옮긴다. `buildRows.test.ts` 는 고치지 않고 통과해야 한다.
- [ ] **Step 3:** 검사 넷 → 커밋 `refactor(frontend): 이벤트 통계 줄과 빌드 묶음을 통계 도메인으로 옮긴다`

---

### Task 9: 클럽원 정렬과 트로피 분포

**Files:** Modify `src/domains/club/members.ts`(+test), `app/clubs/[tag]/_lib/clubView.ts`(+test), `app/clubs/[tag]/_components/ClubMembers.tsx`. Create `src/domains/club/labels.ts`(+test).

**Interfaces (Produces):**

```ts
export type MemberSortKey = "role" | "trophies";
export const DEFAULT_MEMBER_SORT: TableSort<MemberSortKey>;
export function sortMembers(members: readonly ClubMember[], sort: TableSort<MemberSortKey>): ClubMember[]; // 기존 함수에 인자를 더한다
export function trophyDistribution(members: readonly ClubMember[]): TrophyBucket[]; // 바깥의 0명 구간을 잘라 준다
export function requiredTrophiesIndex(buckets: readonly TrophyBucket[], requiredTrophies: number): number | null; // 0 이면 null
export function clubTypeLabel(type: ClubType): string | null;
export function clubMemberRoleLabel(role: ClubMemberRole): string | null;
```

- [ ] **Step 1: 테스트** `sortMemberRows` 넷을 옮기고(겹치는 옛 `sortMembers` 셋은 합친다) 더한다.
  - "트로피가 같으면 내림차순은 받은 차례, 오름차순은 그 반대다": `#1,#2,#3` / `#3,#2,#1`
  - "바깥 0명 구간은 뺀다", "사이의 0명 구간은 남긴다(축이 끊기지 않게)", "한 구간에만 멤버가 있으면 그 구간 하나다"
  - `requiredTrophiesIndex`: 구간 6–8 · 4–6 · 2–4만에서 `0 → null`, `40000 → 2`, `50000 → 1`, `100000 → 0`, `10000 → 3`
  - `clubTypeLabel` · `clubMemberRoleLabel`: 모르는 값은 `null`
- [ ] **Step 2:** 옮긴다. `toClubHead` · `toClubRecords` · `toMemberRow` · `toDistribution` 의 테스트는 고치지 않고 통과해야 한다.
- [ ] **Step 3:** 검사 넷 → 커밋 `refactor(frontend): 클럽원 정렬과 트로피 분포 규칙을 클럽 도메인에 모은다`

---

### Task 10: 이벤트의 차례와 잘 맞는 이벤트

**Files:** Create `src/domains/event/rotation.ts`(+test), `src/features/best-events/bestEvents.ts`(+test). Modify `app/events/_lib/eventCards.ts`, `app/_lib/loadHomePage.ts`, `app/brawlers/[id]/_lib/eventRows.ts`(+test), `app/brawlers/[id]/_components/EventsCard.tsx`, `eslint/boundaries.mjs`, `_config.py`. Delete `app/_lib/homeStrips.ts`(+test).

**Interfaces (Produces):**

```ts
export function soonestEvents(rotation: readonly RotationEvent[], renderedAt: number): RotationEvent[]; // domains/event/rotation.ts
// features/best-events/bestEvents.ts
export interface PlayableEvent { event: BattleEvent; endTime: string | null }
export interface EventRow extends PlayableEvent { winRate: number; diff: number; battleCount: number }
export type BestEvents = { type: "rows"; rows: EventRow[] } | { type: "insufficient" } | { type: "none" };
export const fromRotation: (rotation: readonly RotationEvent[]) => PlayableEvent[];
export const fromRanked: (events: readonly BattleEvent[]) => PlayableEvent[];
export function bestEvents(playable: readonly PlayableEvent[], stats: readonly EventResultStatsItem[], overallWinRate: number | null): BestEvents;
```

- 남는 표시: `EventCardView` · `toEventCard` · `rotationCards` · `nextRefreshTarget`, `EVENT_ROWS_MOBILE` · `eventHref` · `EventRowView` · `toEventRowView`.
- [ ] **Step 1: 테스트** '모든 이벤트를 곧 끝나는 순서로 둔다…' 와 `bestEvents` 일곱 · `fromRotation` 하나를 옮기고 더한다: "받은 시각에 딱 끝나는 이벤트도 끝난 것이다" → `[2, 1]`.
- [ ] **Step 2:** 옮긴다. `homeStrips.test.ts` 의 "이벤트 목록 화면과 같은 차례다" 는 같은 함수를 부르게 되어 지운다.
- [ ] **Step 3:** 두 목록에 `src/features/best-events/bestEvents.ts` 를 더하고 검사 넷과 릴리즈 unittest → 커밋 `refactor(frontend): 이벤트의 차례와 잘 맞는 이벤트 규칙을 함께 쓰는 자리로 옮긴다`

---

### Task 11: 검색 결과의 규칙과 최근 검색 항목

**Files:** Create `src/features/search/searchView.ts`(+test), `src/lib/recentEntry.ts`. Modify `app/search/_lib/searchRows.ts`(+test), `app/search/_components/PagedGroups.tsx`, `src/web/recentSearchStorage.ts`(+test), `src/features/search/{recentOf,recentStore,recents,searchPanelModel}`, `src/features/search/recents.test.ts`(import 자리만), `eslint/boundaries.mjs`, `_config.py`.

**Interfaces (Produces):**

```ts
export function pagedQueryOf(view: SearchView): string;
export function orderedPlayers(view: SearchView, players: Player[]): Player[];
export function visibleSearchGroups(view: SearchView): SearchGroupKey[]; // 브롤러 → 이벤트 → 플레이어 → 클럽
// src/lib/recentEntry.ts 로 옮긴다: RecentType, RecentEntry, RECENTS_LIMIT
```

- 드롭다운의 차례(플레이어 · 클럽 · 브롤러 · 이벤트, `searchPanelModel.tsx:192`)는 다른 규칙이다. 합치지 않는다. `recents.ts`(React · Next · localStorage)는 남는다.
- [ ] **Step 1: 테스트** `pagedQueryOf · orderedPlayers` 둘을 옮기고 더한다: "차례는 브롤러 → 이벤트 → 플레이어 → 클럽이고, 실패한 묶음은 둔다".
- [ ] **Step 2:** 옮기고 두 목록에 `src/features/search/{recentOf,searchView}.ts` 를 더한다. `visibleGroups` 의 테스트는 고치지 않고 통과해야 한다.
- [ ] **Step 3:** 검사 넷과 릴리즈 unittest → 커밋 `refactor(frontend): 검색 결과의 규칙과 최근 검색 항목을 함께 쓰는 자리로 옮긴다`

---

### Task 12: 겹친 테스트를 지우고 웹 전체를 확인한다

**Files:** Modify `P/_lib/{battleRows,recentBattles}.test.ts`, `docs/superpowers/specs/2026-12-27-mobile-app-design.md`(4.2 의 표).

- [ ] **Step 1: 도메인 테스트와 겹치는 것만 지운다.** Task 4 의 짝이 되는 테스트가 있는지 하나씩 확인한 뒤 지운다. `battleRows.test.ts`: "막대 비율은 두 팀을 합친 최댓값이 기준이다", "두 팀의 피해량이 모두 0 이면 비율이 없다", "팀마다 팀원 차례로 모으고, 겹쳐도 묶지 않으며…", "유형 %s → %s". `recentBattles.test.ts`: "무승부가 없으면 승패만 적는다", "트로피 변동은 센 전투(25판까지)의 합이고…", "브롤러마다 변동이 있는 듀얼도…". 나머지는 둔다.
- [ ] **Step 2: 설계 문서 4.2 의 표를 실제로 옮긴 자리에 맞춘다.** 빠져 있던 규칙(전투 유형 · 인원 글자, 역할 차례, 경쟁전 기록, 명성 이름, 필요 트로피 점선, 클럽 유형 · 직책 글자, 검색 결과의 묶음 차례, 최근 검색 항목)을 더한다.
- [ ] **Step 3: 모두 돌린다.** 웹 검사 넷, `pnpm build:fixture`, `pnpm test:e2e`, `imstargg-mobile` 에서 `pnpm install --frozen-lockfile` 뒤 `typecheck` · `test:run` · `EXPO_PUBLIC_API_BASE_URL=https://core-api.test pnpm bundle`, 릴리즈 unittest. E2E 의 `playerFailed` 는 전에 까닭 없이 한 번 실패한 적이 있다. 실패하면 그 하나를 세 번 다시 돌려 본다.
- [ ] **Step 4: 운영과 견준다.** 픽스처로 띄운 웹의 플레이어 · 클럽 · 브롤러 목록과 상세 · 이벤트 상세 · 홈 · 검색을 고치기 전(`develop`)과 같은 폭(360 · 1280)으로 찍어 견준다. 다른 픽셀이 없어야 한다(시각에 따라 바뀌는 글자는 같은 시각으로 고정한다). 픽스처에 듀얼이 없으니 듀얼의 펼친 표는 Task 4 의 테스트가 지킨다.
- [ ] **Step 5: 커밋** `docs(mobile): 옮긴 계산의 자리를 설계에 맞춘다`

`frontend` 는 동작이 바뀌지 않는 리팩터링이라 patch 다. 1단계에서 이미 `1.16.1-SNAPSHOT` 이므로 더 올리지 않는다. 배포한 뒤 웹에서 플레이어 · 클럽 · 브롤러 · 이벤트 화면을 확인한다.

**기기에서만 알 수 있어 4단계의 확인 목록에 넘기는 것:** Hermes 에서 한국어 정렬(`localeCompare("ko")`)과 `Intl` 의 결과가 웹과 같은지, 값이 같은 줄의 차례가 유지되는지.
