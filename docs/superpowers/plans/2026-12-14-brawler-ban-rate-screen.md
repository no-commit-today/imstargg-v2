# 브롤러 밴률 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 1인 통계 응답의 `banRate` 를 브롤러 목록 표 · 이벤트 결과형 표 · 브롤러 상세 머리에 보인다.

**Architecture:** 밴률 자리를 둘지는 받은 값으로 정한다(행 하나라도 null 이 아니면 열). 두 표가 같은 규칙을 쓰도록 판별 · 비교를 `src/domains/statistics/banRate.ts` 한 곳에 둔다. 머리는 이 브롤러 줄의 값으로 칸을 두고, 받는 중에는 고른 구간이 경쟁전인지로 덩어리 칸을 둔다. 1024 미만 지표 띠의 2×2 는 디자인 시스템 규칙(`pnpm ds:sync`)이 맡는다.

**Tech Stack:** Next.js · React · TypeScript, TanStack Query, Vitest + Testing Library, Playwright(픽스처 API).

**Spec:** `docs/superpowers/specs/2026-12-14-brawler-ban-rate-screen-design.md`

## Global Constraints

- 작업 폴더는 `imstargg-frontend/`. 명령은 그 안에서 `pnpm …`(`pnpm` 이 "env: node: No such file" 로 죽으면 `/opt/homebrew/bin/pnpm`).
- 화면 글자는 열 머리 · 펼친 항목 · 칸 이름 모두 `밴률`. 설명 문장 · 범례 · 툴팁을 더하지 않는다.
- 값 글자는 `formatPercent`(`@/lib/format`): 0.636 → `63.6%`, 0 → `0.0%`.
- 표의 밴률 열 클래스는 `isg-col-wide isg-num`, 자리는 픽률 바로 뒤.
- 값이 없는 자리는 열 · 칸 · 항목을 두지 않는다. 열은 있는데 한 칸만 null 이면 `<TableNoValue />`.
- 정렬: 밴률이 없는 행은 방향과 상관없이 끝, 같은 값끼리는 받은 순서.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 전 `pnpm lint` 와 바꾼 파일의 시험을 돌린다.

## Review Focus

1. 역할 · 이름으로 걸러 행이 줄어도 밴률 열이 사라지거나 생기지 않는다(판별은 거르기 전 모든 행). → Task 1 화면 시험.
2. 밴률로 정렬한 채 트로피 구간으로 바꾸면 행이 받은 순서로 섞이지 않고 티어 정렬로 보인다. 경쟁전으로 돌아오면 밴률 정렬. → Task 1 · 2 단위 시험.
3. 경쟁전 구간을 고르고 받는 중이면 1024 미만 머리 덩어리가 넷이라 값이 와도 띠 높이가 그대로다. → Task 3 화면 시험.
4. 밴률 필드가 없는 옛 응답(모델이 null 로 받음)은 트로피 구간처럼 자리가 없다. → Task 1 단위 시험(모두 null).
5. 이벤트 표의 밴률은 이벤트 응답 값이다. 모든 이벤트 응답에만 값이 있어도 열이 생기지 않는다. → Task 2 단위 시험.

---

### Task 1: 밴률 판별 · 비교와 브롤러 목록 표

**Files:**
- Create: `src/domains/statistics/banRate.ts`, `src/domains/statistics/banRate.test.ts`
- Modify: `app/brawlers/_lib/brawlerRows.ts`, `app/brawlers/_lib/brawlerRows.test.ts`
- Modify: `app/brawlers/_components/BrawlersTable.tsx`, `app/brawlers/_components/BrawlersScreen.tsx`, `app/brawlers/_components/BrawlersScreen.test.tsx`

**Interfaces:**
- Produces (`src/domains/statistics/banRate.ts`):
  - `hasBanRate(rows: readonly { banRate: number | null }[]): boolean` — 하나라도 null 이 아니면 true.
  - `compareBanRate(a: number | null, b: number | null, sign: 1 | -1): number` — null 은 sign 과 상관없이 뒤, 둘 다 null 이면 0, 그 밖에는 `(a - b) * sign`.
- Produces (`brawlerRows.ts`):
  - `BrawlerStatRow.banRate: number | null`(joinBrawlerRows 가 item 값을 그대로).
  - `BrawlerSortKey` 에 `"banRate"`.
  - `BrawlerRowView.banRate: string | null`(null 이면 null).
  - `visibleBrawlerSort(sort: TableSort<BrawlerSortKey>, showBan: boolean): TableSort<BrawlerSortKey>` — `!showBan && sort.key === "banRate"` 면 `DEFAULT_BRAWLER_SORT`, 아니면 그대로.
- Produces (`BrawlersTable.tsx`): props 에 `showBan: boolean`.

- [ ] **Step 1: 실패하는 단위 시험을 쓴다**

`banRate.test.ts`:
```ts
it("하나라도 값이 있으면 참, 모두 null 이거나 비면 거짓", () => {
  expect(hasBanRate([{ banRate: null }, { banRate: 0 }])).toBe(true);
  expect(hasBanRate([{ banRate: null }, { banRate: null }])).toBe(false);
  expect(hasBanRate([])).toBe(false);
});
it("null 은 방향과 상관없이 뒤", () => {
  expect(compareBanRate(null, 0.1, -1)).toBeGreaterThan(0);
  expect(compareBanRate(null, 0.1, 1)).toBeGreaterThan(0);
  expect(compareBanRate(0.1, null, 1)).toBeLessThan(0);
  expect(compareBanRate(null, null, -1)).toBe(0);
  expect(compareBanRate(0.6, 0.3, -1)).toBeLessThan(0);
});
```
`brawlerRows.test.ts`(기존 `item(...)` 도우미는 `banRate: null` 을 이미 넣는다):
- `joinBrawlerRows` 가 `banRate` 0.636 을 행에 옮긴다.
- `sortBrawlerRows(rows, { key: "banRate", order: "descending" })` 가 [0.2, null, 0.6, 0.2(둘째)] → 0.6, 0.2(첫째), 0.2(둘째), null. 오름차순도 null 이 끝.
- `toRowView` 가 0.636 → `"63.6%"`, 0 → `"0.0%"`, null → `null`.
- `visibleBrawlerSort({ key: "banRate", order: "ascending" }, false)` → `DEFAULT_BRAWLER_SORT`; `(…, true)` → 그대로; `({ key: "winRate", … }, false)` → 그대로.

- [ ] **Step 2: 시험을 돌려 실패를 본다**

Run: `pnpm vitest run src/domains/statistics/banRate.test.ts app/brawlers/_lib/brawlerRows.test.ts`
Expected: FAIL(`hasBanRate` · `visibleBrawlerSort` 없음, 정렬 키 타입 오류)

- [ ] **Step 3: 위 Interfaces 대로 구현한다**

`sortBrawlerRows` 의 `case "banRate"` 는 `compareBanRate(a.banRate, b.banRate, sign)`.

- [ ] **Step 4: 화면 시험을 쓴다(`BrawlersScreen.test.tsx`, 기존 MSW 응답 도우미를 따른다)**

- 모든 `banRate` 가 null 인 응답: `getByRole("table", { name: "브롤러 티어 표" })` 안에 `columnheader` "밴률" 이 없고, 첫 행을 펼쳐도 `밴률` 항목이 없다.
- 값이 있는 응답(첫 행 0.636): 열 머리 "밴률"(정렬 버튼), 첫 행 칸 `63.6%`, 펼친 행의 첫 `dt` 가 `밴률`.
- 값이 있는 응답에서 역할을 골라 행이 줄어도 열 머리 "밴률" 이 남는다.
- 밴률 머리를 눌러 정렬한 뒤 모두 null 인 응답의 조건(트로피 구간)으로 바꾸면 티어 머리의 `aria-sort` 가 `descending` 이고 행 순서가 티어순이다.

- [ ] **Step 5: 표 · 화면을 고친다**

- `BrawlersScreen`: `const showBan = useMemo(() => hasBanRate(allRows), [allRows])`, `const shownSort = visibleBrawlerSort(sort, showBan)` 를 정렬과 표에 넘긴다(`setSort` 는 그대로).
- `BrawlersTable`: `showBan` 이면 픽률 머리 뒤 `<SortHeader className="isg-col-wide isg-num" sortKey="banRate" …>밴률</SortHeader>`, 칸 `<td className="isg-col-wide isg-num">{v.banRate ?? <TableNoValue />}</td>`, 펼친 행 `DetailList` 첫 항목 `<DetailItem term="밴률">…</DetailItem>`. `MOBILE_COLUMNS` 는 그대로 5(밴률 열은 1024 미만에서 숨는다).

- [ ] **Step 6: 시험 · 검사를 돌린다**

Run: `pnpm vitest run src/domains/statistics app/brawlers && pnpm typecheck && pnpm lint`
Expected: PASS

- [ ] **Step 7: 커밋**

```bash
git add src/domains/statistics/banRate.ts src/domains/statistics/banRate.test.ts app/brawlers
git commit -m "feat(frontend): 브롤러 목록 표에 경쟁전 밴률 열을 더한다"
```

### Task 2: 이벤트 결과형 표

**Files:**
- Modify: `app/events/[id]/_lib/resultRows.ts`, `app/events/[id]/_lib/resultRows.test.ts`
- Modify: `app/events/[id]/_components/ResultStatsTable.tsx`, `app/events/[id]/_components/ResultStats.tsx`, `app/events/[id]/_components/EventScreen.test.tsx`

**Interfaces:**
- Consumes: `hasBanRate`, `compareBanRate`(Task 1).
- Produces: `ResultStatRow.banRate: number | null`(이벤트 항목 값, `overallItems` 의 값은 쓰지 않는다), `ResultSortKey` 에 `"banRate"`, `ResultRowView.banRate: string | null`, `visibleResultSort(sort: TableSort<ResultSortKey>, showBan: boolean): TableSort<ResultSortKey>`(Task 1 과 같은 규칙, 되돌림 값 `DEFAULT_RESULT_SORT`), `ResultStatsTable` props 에 `showBan: boolean`.

- [ ] **Step 1: 실패하는 단위 시험을 쓴다(`resultRows.test.ts`)**

- `joinResultRows(event, overall)` 에서 이벤트 항목 `banRate: 0.3`, 전체 항목 `banRate: 0.9` → 행 `banRate` 0.3. 이벤트 항목 null · 전체 0.9 → null.
- 밴률 정렬 내림 · 오름 모두 null 끝, 같은 값은 받은 순서.
- `toResultRowView` 0.3 → `"30.0%"`, null → `null`.
- `visibleResultSort({ key: "banRate", order: "descending" }, false)` → `DEFAULT_RESULT_SORT`.

- [ ] **Step 2: 돌려 실패를 본다**

Run: `pnpm vitest run "app/events/[id]/_lib/resultRows.test.ts"`
Expected: FAIL

- [ ] **Step 3: 구현한다(Interfaces 대로)**

- [ ] **Step 4: 화면 시험을 쓴다(`EventScreen.test.tsx`)**

- 이벤트 응답이 모두 null 이면 `columnheader` "밴률" 이 없다(전체 응답에 값이 있어도).
- 이벤트 응답에 값이 있으면 열 순서가 `… 승률 · 픽률 · 밴률 · 전체 대비 · 전투`(`columnheader` 이름 차례), 펼친 행의 첫 `dt` 가 `밴률`.

- [ ] **Step 5: 표 · 화면을 고친다**

`ResultStats`: `showBan = hasBanRate(rows 를 만들기 전의 joinResultRows 결과)`, `visibleResultSort` 로 정렬 · 표. `ResultStatsTable`: 픽률 머리 뒤 밴률 머리, 칸 `isg-col-wide isg-num`, 펼친 행 첫 항목. 순위형 표(`RankStats*`)는 바꾸지 않는다.

- [ ] **Step 6: 시험 · 검사**

Run: `pnpm vitest run app/events && pnpm typecheck && pnpm lint`
Expected: PASS

- [ ] **Step 7: 커밋**

```bash
git add "app/events/[id]"
git commit -m "feat(frontend): 이벤트 결과형 표에 경쟁전 밴률 열을 더한다"
```

### Task 3: 브롤러 상세 머리와 디자인 시스템 동기화

**Files:**
- Modify: `src/domains/statistics/ranges.ts`, `src/domains/statistics/ranges.test.ts`
- Modify: `app/brawlers/[id]/_lib/heroView.ts`, `app/brawlers/[id]/_lib/heroView.test.ts`
- Modify: `app/brawlers/[id]/_components/BrawlerHero.tsx`, `app/brawlers/[id]/_components/BrawlerScreen.tsx`, `app/brawlers/[id]/_components/BrawlerScreen.test.tsx`
- Regenerate: `src/ds/styles/bundle.css`(`pnpm ds:sync`)

**Interfaces:**
- Produces: `isRankedRange(range: StatsTierRange): boolean`(`RANKED_` 셋만 참), `HeroMetrics.banRate: string | null`, `HeroState` 의 loading 이 `{ type: "loading"; now: boolean; banSlot: boolean }`.

- [ ] **Step 1: 실패하는 시험을 쓴다**

- `isRankedRange`: `RANKED_MYTHIC_PLUS` · `RANKED_LEGENDARY_PLUS` · `RANKED_MASTERS_PLUS` 참, `TROPHY_*` 다섯 거짓.
- `heroMetrics`: banRate 0.041 → `"4.1%"`, null → `null`.
- `BrawlerScreen.test.tsx`:
  - 값이 있는 응답: 1024 이상 머리 띠(`dl.isg-keys.max-lg\\:hidden`)의 `dt` 가 승률 · 픽률 · 밴률, 1024 미만 띠(`dl.isg-keys.lg\\:hidden`)의 `dt` 가 티어 · 승률 · 픽률 · 밴률이고 밴률 값 `4.1%`.
  - 모두 null: 두 띠 어디에도 `밴률` 이 없다.
  - 경쟁전 구간(`?tier=RANKED_MASTERS_PLUS`)을 고르고 응답을 기다리는 동안 1024 미만 띠의 칸이 넷, 트로피 구간이면 셋.

- [ ] **Step 2: 돌려 실패를 본다**

Run: `pnpm vitest run src/domains/statistics "app/brawlers/[id]"`
Expected: FAIL

- [ ] **Step 3: 구현한다**

- `BrawlerScreen`: loading 상태에 `banSlot: isRankedRange(filter.tierRange)`(`useStatsFilter` 의 `tierRange` 는 늘 값이 있다).
- `BrawlerHero`(1024 이상 띠): `metrics?.banRate` 가 있으면 픽률 칸 뒤 `<div className="isg-keys__cell"><dt className="isg-keys__label">밴률</dt><dd className="isg-keys__value">…</dd></div>`(보조 줄 없음). loading 이고 `banSlot` 이면 같은 칸에 `<LineSkeleton width={64} now={now} />`.
- `MobileKeys`: 같은 조건으로 `<KeyCell label="밴률" value={…} />` 를 넷째 칸에.

- [ ] **Step 4: 디자인 시스템을 들여온다**

Run: `pnpm ds:sync && git diff --stat src/ds/styles/bundle.css`
Expected: `bundle.css` 에 `.isg-keys:has(> :nth-child(4))` 규칙이 생긴다(1024 미만 2×2, 1024 이상 되돌림).

- [ ] **Step 5: 시험 · 검사**

Run: `pnpm vitest run && pnpm typecheck && pnpm lint && pnpm ds:sync --check`
Expected: PASS

- [ ] **Step 6: 커밋**

```bash
git add src/domains/statistics "app/brawlers/[id]" src/ds/styles/bundle.css
git commit -m "feat(frontend): 브롤러 상세 머리에 경쟁전 밴률 칸을 더하고 지표 띠 2×2 규칙을 들여온다"
```

### Task 4: 픽스처 API 의 밴률 · E2E · 버전

**Files:**
- Modify: `scripts/e2e-mock-api.mjs`, `tests/fixtures/mockApi.test.ts`
- Modify: `tests/e2e/brawlers.spec.ts`, `tests/e2e/events.spec.ts`, `tests/e2e/brawler-detail.spec.ts`
- Modify: `package.json`(버전)

**Interfaces:**
- Consumes: Task 1~3 의 화면.
- Produces: 픽스처 API `GET /v1/statistics/brawler/result` 가 `tierRange` 가 `RANKED_` 로 시작하면 항목마다 `banRate`(= 그 항목의 `pickRate`, 값을 지어내지 않고 결정적으로), 아니면 `banRate: null` 을 붙인다. 픽스처 JSON 파일은 바꾸지 않는다.

- [ ] **Step 1: 실패하는 시험을 쓴다**

`mockApi.test.ts`:
```ts
it("경쟁전 구간이면 항목마다 banRate 가 pickRate 와 같고, 트로피 구간이면 null", async () => {
  const ranked = await json("/v1/statistics/brawler/result?tierRange=RANKED_MASTERS_PLUS&patchDate=2026-11-11");
  expect(ranked.items.every((x: { banRate: number; pickRate: number }) => x.banRate === x.pickRate)).toBe(true);
  const trophy = await json("/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11");
  expect(trophy.items.every((x: { banRate: null }) => x.banRate === null)).toBe(true);
});
```
E2E(각 화면 기존 도우미 · 수화 대기를 따른다, 1440 과 390 둘):
- `brawlers.spec.ts`: 티어 구간을 `마스터+` 로 고르면 1440 에서 표에 `columnheader` "밴률" 이 보이고, `트로피 1,000+` 로 돌아오면 없다. 390 에서는 첫 행을 펼치면 `밴률` 항목이 보인다.
- `events.spec.ts`(결과형 이벤트): 같은 확인.
- `brawler-detail.spec.ts`: `마스터+` 에서 1440 머리 띠에 `밴률`, 390 지표 띠의 칸이 넷이고 띠 높이가 셋일 때보다 크다(두 줄).

- [ ] **Step 2: 돌려 실패를 본다**

Run: `pnpm vitest run tests/fixtures/mockApi.test.ts`
Expected: FAIL

- [ ] **Step 3: 픽스처 API 를 고친다**

`/v1/statistics/brawler/result` 처리기에서 읽은 JSON 의 `items` 를 복사해 `banRate` 를 붙인다(원본 객체를 바꾸지 않는다 — `load` 가 파일을 캐시하므로 고치면 다음 요청이 오염된다).

- [ ] **Step 4: 시험을 돌린다**

Run: `pnpm vitest run tests/fixtures/mockApi.test.ts && pnpm exec playwright test tests/e2e/brawlers.spec.ts tests/e2e/events.spec.ts tests/e2e/brawler-detail.spec.ts`
Expected: PASS(빌드 포함 몇 분)

- [ ] **Step 5: 버전을 올린다**

Run(리포 뿌리에서): `python3 .claude/skills/release-management/scripts/bump_version.py frontend minor`
Expected: `imstargg-frontend/package.json` 이 `1.11.0-SNAPSHOT`.

- [ ] **Step 6: 전체 검사**

Run: `pnpm vitest run && pnpm typecheck && pnpm lint && pnpm ds:sync --check && pnpm exec playwright test`
Expected: PASS

- [ ] **Step 7: 커밋**

```bash
git add scripts/e2e-mock-api.mjs tests package.json
git commit -m "test(frontend): 픽스처 API 가 경쟁전 구간에 밴률을 주고 세 화면 E2E 로 밴률 자리를 확인한다"
```
