# 플레이어 백분위 화면(2단계 프런트) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 플레이어 화면의 머리(트로피 · 경쟁전 칸)와 보유 브롤러 표에 "상위 N%" 를 보이고, 경쟁전 점수를 "엘로" 라는 말 없이 랭크 이름 옆으로 옮긴다.

**Architecture:** 플레이어 쪽의 첫 데이터(`loadPlayerShell`)가 백분위 API 를 프로필과 함께 서버에서 부른다. 다시 시도하지 않고 1초 상한을 두며, 어떤 실패든 "백분위 없음"(`null`)이다. 값은 응답의 글자 그대로 props 로 내려가 머리와 표가 그린다. 모양은 승인된 디자인 시스템 판(1797143030-9e28)의 `isg-kpi__*` 클래스를 그대로 쓰고, 1024 전환은 CSS 로만 한다.

**Tech Stack:** Next.js(app router, RSC) · TypeScript · Vitest(jsdom) + MSW · Playwright(E2E, 픽스처 API) · pnpm

**Spec:** `docs/superpowers/specs/2026-12-13-player-percentile-stage-2-design.md`(4.5 화면의 호출, 4.6 정한 자리, U4 · U5). 모양의 기준은 시안 결정 기록 69장(`design-mockups/project/docs/DECISIONS.md`)과 디자인 시스템 `KeyMetric` README.

**범위:** `imstargg-frontend` 와, 그 앞에 필요한 디자인 시스템 동기화다. 백엔드(`core-api`)는 같은 브랜치에 이미 있다(`docs/superpowers/plans/2026-12-13-player-percentile-read-api.md`).

## 브랜치 둘

| 브랜치 | 워크트리 | 싣는 것 | 보류 |
|---|---|---|---|
| A `docs/player-percentile-design-artifacts` | `.claude/worktrees/percentile-design-artifacts` | 디자인 시스템 · 시안 원본(이미 커밋됨), **동기화 결과, 랭킹 제목의 그림**(태스크 1 · 2) | 보류하지 않는다. develop 으로 가는 PR 은 사용자가 말할 때 연다 |
| B `feature/player-percentile-stage-2` | `.claude/worktrees/ranking-system-design-144000` | 백엔드(끝남) + **백분위 화면**(태스크 3 ~ 8) | 보류한다(설계 U2). push · PR · develop 병합을 하지 않는다 |

A 를 따로 두는 까닭: 디자인 시스템 원본이 develop 에 들어가면 `tests/ds-sync.test.ts` 가 동기화 결과가 낡았는지 본다. 원본과 동기화 결과는 한 브랜치에 함께 있어야 CI 가 통과한다. 랭킹 제목의 그림은 백분위와 상관없고 같은 자산을 쓴다.

## Global Constraints

- 브랜치 B 는 **push · PR · develop 병합을 하지 않는다.** 브랜치 A 도 push · PR 은 사용자가 말할 때만 한다. 이 계획은 로컬 커밋까지다.
- 명령은 `imstargg-frontend/` 에서 pnpm 으로 부른다. Node 는 `.node-version` 대로 `fnm use` 로 맞춘다. `pnpm` 이 "env: node: No such file" 로 죽으면 `/opt/homebrew/bin/pnpm` 을 직접 부른다. 포트 3000 은 쓰지 않는다(픽스처 4010, E2E 3100). 빌드는 `pnpm build:fixture` 로만 한다.
- `imstargg-frontend/AGENTS.md` 의 층을 지킨다.
  - `src/domains/<도메인>` 에는 dto · api · model · 순수 계산만 둔다. `.tsx` 를 두지 않는다.
  - `"use client"` 파일은 `domains/*/api` 의 값을 부르지 않는다. 타입만 쓴다. 백분위는 서버에서 받아 props 로 내린다.
  - 쿼리 키는 `src/domains/queryKeys.ts` 에서만 만든다(이 계획은 react-query 를 쓰지 않는다).
  - `app/players/[tag]/_components` · `_lib` 는 그 주소만 쓴다.
- `isg-` CSS 를 Tailwind 로 다시 쓰지 않는다. 새 클래스(`isg-kpi__pair` · `isg-kpi__name` · `isg-kpi__aside` · `isg-kpi__sub-icon` · `isg-kpi__sub-icon--mid`)는 동기화로 들어온 `bundle.css` 의 것을 쓴다. `src/ds/styles/bundle.css` 를 손으로 고치지 않는다.
- 1024 전환은 CSS 로만 한다(`lg:hidden` · `max-lg:hidden`). `data-shape` 를 옮기지 않는다.
- 값은 **응답의 글자 그대로** 쓴다. 숫자로 바꾸지 않는다(`"64.20"` 의 끝 0 을 잃는다). 화면은 `상위 ` 와 `%` 만 붙인다: `상위 64.20%`. 데스크탑 표의 칸은 `4.52%` 다.
- 값이 없으면 그 줄 · 구절을 그리지 않는다. 자리표시("–")와 안내 문구를 두지 않는다. **예외는 데스크탑 표의 "트로피 상위" 칸 하나**다(`TableNoValue`).
- 화면에 **"엘로" 라는 말을 쓰지 않는다**(설계 U5).
- 백분위 호출은 `cache: "no-store"`, `retry: 0`, 1초 상한이다. 404 를 포함한 API 실패 · 시간 초과는 모두 `null`("백분위 없음")이다. API 오류가 아닌 것(Next 의 제어 신호 등)은 다시 던진다. 프로필 · 전투 · 보유 브롤러의 지금 동작은 바꾸지 않는다.
- 순위표 그림은 꾸밈이다: `alt=""`. 주소는 `/assets/icon_leaderboards.png`.
- 테스트: 대상 옆 `*.test.ts(x)`. 막는 것은 MSW 의 네트워크 경계뿐이고 우리 코드를 모킹하지 않는다. 쿼리는 role 과 글자로 쓴다(`src/ds` 의 컴포넌트 테스트만 클래스로 본다). MSW 는 막지 않은 요청을 오류로 본다. 픽스처는 합성한 값만 쓴다(운영의 닉네임 · 태그 금지).
- 태스크마다 끝에 `pnpm lint && pnpm typecheck && pnpm test:run` 을 돌린다. 마지막 태스크에서 `pnpm knip` 도 돌린다(쓰지 않는 export 0).
- 커밋 메시지는 Conventional Commits(한글 본문)이고 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 붙인다. `git commit --amend` 를 쓰지 않는다.

## Review Focus

1. **백분위가 느리거나 죽어도 프로필이 뜬다.** 백분위가 500 · 404 · 1초 초과여도 쪽은 그대로이고 "상위" 줄만 없다(태스크 4).
2. **서버에서 다시 시도하지 않는다.** 백분위가 500 이면 요청은 한 번이다. jsdom 에서는 기본 재시도가 0 이라 이 검사는 node 환경에서 한다(태스크 4).
3. **값이 없을 때 빈 줄 · "–" 가 없다.** 머리의 두 칸에 자리표시가 없고, 데스크탑 표의 칸만 "기록 없음"(`TableNoValue`)이다(태스크 5 · 6).
4. **끝의 0 이 그대로 보인다.** `"64.20"` → `상위 64.20%`, `"100.00"` → `상위 100.00%`, `"10.00"` → `10.00%`(태스크 5 · 6).
5. **"엘로" 가 화면 어디에도 없고, 점수는 폭마다 한 번만 보인다.** 1024 이상은 랭크 이름 옆, 미만은 첫 작은 줄 맨 앞이다. 둘 다 DOM 에 있고 CSS 가 하나만 보인다 — 단위 테스트로는 못 보므로 폭 360 과 1024 에서 눈으로 본다(태스크 5 · 8).

---

### Task 1: 디자인 시스템 동기화 (브랜치 A)

**Files:**
- Modify(생성물): `imstargg-frontend/src/ds/styles/bundle.css`
- Create(생성물): `imstargg-frontend/public/assets/icon_leaderboards.png`

**Interfaces:**
- Produces: `bundle.css` 의 `.isg-kpi__pair` · `.isg-kpi__name` · `.isg-kpi__aside` · `.isg-kpi__sub-icon` · `.isg-kpi__sub-icon--mid`, 자산 `/assets/icon_leaderboards.png`.

워크트리 `.claude/worktrees/percentile-design-artifacts`(브랜치 A)에서 한다.

- [ ] **Step 1: 낡았는지 본다**

Run: `pnpm install --frozen-lockfile && pnpm test:run tests/ds-sync.test.ts`
Expected: FAIL(디자인 시스템 원본이 동기화 결과보다 새롭다).

- [ ] **Step 2: 동기화한다**

Run: `pnpm ds:sync`
Expected: `src/ds/styles/bundle.css` 가 바뀌고 `public/assets/icon_leaderboards.png` 가 생긴다. `git status --short` 에 그 밖의 변경이 있으면(토큰 · 글꼴 등) 멈추고 보고한다 — 이 변경은 CSS 12줄과 그림 하나뿐이다. 동기화는 git 이 무시하는 `design-system/out/tokens.css` 도 읽는다. 없다는 오류가 나면 만들지 말고 멈추고 보고한다.

- [ ] **Step 3: 통과를 본다**

Run: `pnpm test:run tests/ds-sync.test.ts && grep -c "isg-kpi__aside" src/ds/styles/bundle.css`
Expected: PASS, 1 이상.

- [ ] **Step 4: Commit**

```bash
git add imstargg-frontend/src/ds/styles/bundle.css imstargg-frontend/public/assets/icon_leaderboards.png
git commit -m "chore(frontend): 디자인 시스템을 동기화한다(KeyMetric 의 작은 수 · 작은 줄 그림, 순위표 그림)"
```

### Task 2: 랭킹 제목 앞의 순위표 그림 (브랜치 A)

**Files:**
- Modify: `imstargg-frontend/app/rankings/_components/RankingFrame.tsx`(34행의 h1)
- Test: 같은 폴더의 `RankingFrame` 을 그리는 기존 테스트 파일. 없으면 `RankingFrame.test.tsx` 를 만든다.
- Modify: `imstargg-frontend/package.json`(버전)

**Interfaces:**
- Consumes: `/assets/icon_leaderboards.png`(태스크 1), `GameImage`(`src/ds/components/GameImage.tsx`).

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```tsx
it("제목 '랭킹' 앞에 꾸밈 그림(순위표)이 있다", () => {
  // RankingFrame 을 기존 테스트와 같은 방법으로 그린다
  const heading = screen.getByRole("heading", { level: 1, name: "랭킹" }); // alt="" 라 이름은 '랭킹' 그대로다
  const img = heading.querySelector("img");
  expect(img).not.toBeNull();
  expect(img).toHaveAttribute("src", "/assets/icon_leaderboards.png");
  expect(img).toHaveAttribute("alt", "");
});
```

- [ ] **Step 2: 실패를 본다** — Run: `pnpm test:run app/rankings` / Expected: FAIL(img 없음).

- [ ] **Step 3: h1 안 글자 앞에 `GameImage` 를 넣는다**

h1 의 클래스(`isg-sr title-1 lg:not-sr-only`)는 그대로 둔다. 그림은 32px, 글자와 8px, 글자 줄에 맞춘다: `className="mr-2 inline-block size-8 object-contain align-[-6px]"`. 1024 미만은 h1 이 화면 밖이라 그림도 보이지 않는다(시안 결정 기록 69장).

- [ ] **Step 4: 통과를 본다** — Run: `pnpm lint && pnpm typecheck && pnpm test:run` / Expected: PASS.

- [ ] **Step 5: 버전을 올린다**

Run(리포 루트): `python3 .claude/skills/release-management/scripts/bump_version.py frontend patch`
Expected: `imstargg-frontend/package.json` 의 `version` 이 `1.9.1-SNAPSHOT`.

- [ ] **Step 6: Commit**

```bash
git add imstargg-frontend/app/rankings imstargg-frontend/package.json
git commit -m "feat(frontend): 랭킹 제목 앞에 순위표 그림을 둔다"
```

### Task 3: 브랜치 A 를 보류 브랜치에 합치고 백분위 API 를 더한다 (브랜치 B)

**Files:**
- Modify: `imstargg-frontend/src/domains/statistics/dto.ts`, `api.ts`, `player.ts`
- Test: `imstargg-frontend/src/domains/statistics/api.test.ts`, `player.test.ts`

**Interfaces:**
- Produces:
  - `dto.ts`: `interface PlayerBrawlerPercentileResponse { brawlerId: number; trophy: string }`, `interface PlayerPercentileResponse { trophy: string | null; ranked: string | null; brawlers: PlayerBrawlerPercentileResponse[] }`
  - `api.ts`(`playerSeasonStats` 가 있는 객체에): `playerPercentile(tag: string, opts?: FetchOpts): Promise<PlayerPercentileResponse>` — 경로 `/v1/statistics/players/${toUrlPath(tag)}/percentile`
  - `player.ts`: `interface PlayerPercentile { trophy: string | null; ranked: string | null; brawlerTrophies: Readonly<Record<number, string>> }`, `toPlayerPercentile(res: PlayerPercentileResponse): PlayerPercentile`

- [ ] **Step 1: 브랜치 A 를 합친다**

워크트리 `.claude/worktrees/ranking-system-design-144000`(브랜치 B)에서:

Run: `git merge --no-edit docs/player-percentile-design-artifacts && cd imstargg-frontend && pnpm install --frozen-lockfile && pnpm test:run tests/ds-sync.test.ts`
Expected: 충돌 없이 합쳐지고 PASS. 충돌이 나면 멈추고 보고한다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`api.test.ts`(같은 파일의 `playerSeasonStats` 테스트와 같은 꼴로):

```ts
it("playerPercentile 은 태그를 주소에 맞게 바꿔 percentile 을 부른다", async () => {
  const paths: string[] = [];
  server.use(
    http.get("*/v1/statistics/players/:tag/percentile", ({ request }) => {
      paths.push(new URL(request.url).pathname);
      return HttpResponse.json({ trophy: "64.20", ranked: null, brawlers: [{ brawlerId: 16000000, trophy: "10.00" }] });
    }),
  );
  const res = await /* api 객체 */.playerPercentile("#2LYV0CGPJ");
  expect(paths).toEqual(["/v1/statistics/players/%232LYV0CGPJ/percentile"]);
  expect(res).toEqual({ trophy: "64.20", ranked: null, brawlers: [{ brawlerId: 16000000, trophy: "10.00" }] });
});
```

`player.test.ts`:

```ts
it("toPlayerPercentile 은 값을 글자 그대로 두고 브롤러를 번호로 찾게 바꾼다", () => {
  expect(
    toPlayerPercentile({ trophy: "64.20", ranked: "0.35", brawlers: [{ brawlerId: 16000000, trophy: "10.00" }, { brawlerId: 16000001, trophy: "4.52" }] }),
  ).toEqual({ trophy: "64.20", ranked: "0.35", brawlerTrophies: { 16000000: "10.00", 16000001: "4.52" } });
});
it("toPlayerPercentile 은 값이 없는 응답을 그대로 옮긴다", () => {
  expect(toPlayerPercentile({ trophy: null, ranked: null, brawlers: [] })).toEqual({ trophy: null, ranked: null, brawlerTrophies: {} });
});
```

- [ ] **Step 3: 실패를 본다** — Run: `pnpm test:run src/domains/statistics` / Expected: FAIL(함수 없음).

- [ ] **Step 4: dto · api · model 을 더한다** — 위 Interfaces 그대로. 값을 숫자로 바꾸지 않는다. 필드 이름과 null 여부를 백엔드의 응답(`imstargg-backend/core/core-api` 의 `PlayerPercentileResponse.kt` · `PlayerBrawlerPercentileResponse.kt`)과 대조한다. 다르면 백엔드가 기준이고, 멈추고 보고한다.

- [ ] **Step 5: 통과를 본다** — Run: `pnpm lint && pnpm typecheck && pnpm test:run` / Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add imstargg-frontend/src/domains/statistics
git commit -m "feat(frontend): 플레이어 백분위 API 와 모델을 더한다"
```

### Task 4: 첫 데이터에 백분위를 함께 부른다 (브랜치 B)

**Files:**
- Modify: `imstargg-frontend/app/players/[tag]/_lib/loadPlayerShell.ts`
- Modify(테스트): `app/players/[tag]/_lib/loadPlayerShell.test.ts`, `app/players/[tag]/_components/PlayerPage.test.tsx`(둘의 `useApi` 에 백분위 핸들러)
- Create(테스트): `app/players/[tag]/_lib/loadPlayerShell.percentile.test.ts`(맨 위에 `// @vitest-environment node`)

**Interfaces:**
- Consumes: `playerPercentile`, `toPlayerPercentile`, `PlayerPercentile`(태스크 3)
- Produces: `PlayerShell` 의 `found` 에 `percentile: PlayerPercentile | null`. `export const PERCENTILE_TIMEOUT_MS = 1000`.

동작:
1. `Promise.allSettled` 의 여섯째로 `playerPercentile(tag, { cache: "no-store", retry: 0, signal: AbortSignal.timeout(PERCENTILE_TIMEOUT_MS) })` 를 부른다. 신호는 부를 때마다 새로 만든다.
2. 이루어지면 `toPlayerPercentile` 로 옮긴다. 거절이고 `ApiError`(404 · 5xx · `NetworkError` — 시간 초과도 `NetworkError` 가 된다)면 `null` 이다. `ApiError` 가 아니면 다시 던진다.
3. 태그가 게임 태그 꼴이 아니면 지금처럼 아무것도 부르지 않는다. 프로필이 404 면 `missing` 이고 백분위 결과는 버린다.

- [ ] **Step 1: 두 `useApi` 에 핸들러를 더한다**

`Opts` 에 `percentile?: number` 를 더하고, 정상 응답은 `{ trophy: "64.20", ranked: "0.35", brawlers: [{ brawlerId: <그 파일의 BRAWLER.id>, trophy: "10.00" }] }` 다. 주소는 `` `*/v1/statistics/players/${ENC}/percentile` `` 이고 받은 요청을 `calls` 에 넣는다.

- [ ] **Step 2: 실패하는 테스트를 쓴다**

`loadPlayerShell.test.ts`:

```ts
it("백분위를 프로필과 함께 받아 글자 그대로 싣는다", async () => {
  const calls = useApi();
  const shell = await loadPlayerShell(TAG);
  expect(shell.type).toBe("found");
  if (shell.type !== "found") return;
  expect(shell.percentile).toEqual({ trophy: "64.20", ranked: "0.35", brawlerTrophies: { [BRAWLER.id]: "10.00" } });
  expect(calls.filter((u) => u.pathname.endsWith("/percentile"))).toHaveLength(1);
});
it.each([404, 500])("백분위가 %d 이어도 프로필은 그대로이고 백분위만 없다", async (status) => {
  useApi({ percentile: status });
  const shell = await loadPlayerShell(TAG);
  expect(shell.type).toBe("found");
  if (shell.type !== "found") return;
  expect(shell.percentile).toBeNull();
  expect(shell.player.tag).toBe(TAG);
});
```

"태그 꼴이 아니면 부르지 않는다"는 기존 테스트가 그대로 통과해야 한다(요청 0건).

`loadPlayerShell.percentile.test.ts`(node 환경 — 서버의 기본 재시도 2회와 신호가 살아 있다. `useApi` 에 해당하는 핸들러는 이 파일에 필요한 만큼 다시 적는다):

```ts
it("백분위가 500 이어도 다시 시도하지 않는다", async () => {
  let n = 0;
  // 프로필 · 갱신 · 전투 · 보유 브롤러 · 브롤러 목록은 정상 응답, 백분위만:
  server.use(http.get(`*/v1/statistics/players/${ENC}/percentile`, () => { n += 1; return new HttpResponse(null, { status: 500 }); }));
  const shell = await loadPlayerShell(TAG);
  expect(n).toBe(1);
  expect(shell.type === "found" && shell.percentile).toBeNull();
});
it("백분위가 1초를 넘으면 기다리지 않고 값 없이 답한다", async () => {
  server.use(http.get(`*/v1/statistics/players/${ENC}/percentile`, async () => { await delay(3000); return HttpResponse.json({ trophy: "64.20", ranked: null, brawlers: [] }); }));
  const started = Date.now();
  const shell = await loadPlayerShell(TAG);
  expect(Date.now() - started).toBeLessThan(2000);
  expect(shell.type === "found" && shell.percentile).toBeNull();
});
```

`loadPlayerShell` 은 React `cache()` 로 묶여 있다. 같은 파일의 기존 테스트가 요청마다 새로 부르게 하는 방법(있다면)을 그대로 쓴다.

- [ ] **Step 3: 실패를 본다** — Run: `pnpm test:run "app/players/[tag]/_lib"` / Expected: FAIL(`percentile` 없음).

- [ ] **Step 4: `loadShell` 에 여섯째 호출과 `percentile` 을 더한다** — 위 동작 1 ~ 3. 파일 머리의 주석(무엇을 함께 부르는지)과 `PlayerShell` 의 주석에 백분위를 한 줄씩 더한다.

- [ ] **Step 5: 통과를 본다** — Run: `pnpm lint && pnpm typecheck && pnpm test:run` / Expected: PASS. `PlayerPage.test.tsx` 를 포함해 막지 않은 요청 오류가 없어야 한다.

- [ ] **Step 6: Commit**

```bash
git add "imstargg-frontend/app/players/[tag]"
git commit -m "feat(frontend): 플레이어 첫 데이터에 백분위를 함께 부른다(다시 시도 없음 · 1초 상한)"
```

### Task 5: 머리의 트로피 · 경쟁전 칸 (브랜치 B)

**Files:**
- Modify: `imstargg-frontend/src/ds/components/KeyMetric.tsx`(+ `KeyMetric.test.tsx`)
- Create: `imstargg-frontend/app/players/[tag]/_components/PercentileText.tsx`
- Modify: `app/players/[tag]/_components/PlayerHeader.tsx`(트로피 `KeyMetric`, `RankedMetric`), `app/players/[tag]/_lib/headerView.ts`(+ `headerView.test.ts`)
- Test: `app/players/[tag]/_components/PlayerPage.test.tsx`

**Interfaces:**
- Consumes: `shell.percentile`(태스크 4), `bundle.css` 의 새 클래스와 자산(태스크 1).
- Produces:
  - `KeyMetric` 의 `sub?: ReactNode | readonly ReactNode[]`(글자만 받던 것을 넓힌다. 둘까지 그리는 것은 그대로다).
  - `PercentileText({ value }: { value: string })` — `<GameImage className="isg-kpi__sub-icon" src="/assets/icon_leaderboards.png" alt="" />상위 {value}%`. 트로피 칸이 쓴다(경쟁전 칸은 폭마다 그림이 달라 아래 마크업을 직접 쓴다).
  - `RankedKpi.elo` 는 이름은 그대로이고 값이 숫자 글자뿐이다: `"9,250"`("엘로 " 를 뗀다).

그리는 꼴(시안 결정 기록 69장):

| 칸 | 값이 있을 때 | 값이 없을 때 |
|---|---|---|
| 트로피 | 작은 줄 `[그림] 상위 64.20%` · `최고 37,120` | `최고 37,120` 만 |
| 경쟁전 · 1024 이상 | 값 줄 `마스터 II` + 옆의 작은 수 `9,250`, 작은 줄 `[그림] 상위 0.35%` · `최고 …` | 값 줄은 같고 작은 줄은 `최고 …` 만 |
| 경쟁전 · 1024 미만 | 값 줄 `마스터 II`, 작은 줄 `9,250 [그림] 상위 0.35%` · `최고 …` | 작은 줄 `9,250` · `최고 …` |

경쟁전 칸의 마크업(둘 다 DOM 에 있고 CSS 가 하나만 보인다):

```tsx
<p className="isg-kpi__value">
  <GameImage className="isg-kpi__icon" src={rank.iconUrl} alt="" />
  <span className="isg-kpi__pair">
    <span className="isg-kpi__name">{rank.name}</span>
    <span className="isg-kpi__aside max-lg:hidden">{kpi.elo}</span>
  </span>
</p>
{percentile ? (
  <p className="isg-kpi__sub">
    <span className="lg:hidden">{kpi.elo}</span>
    {/* 1024 미만: 점수 뒤에 서서 가른다. 이상: 줄 맨 앞 */}
    <GameImage className="isg-kpi__sub-icon isg-kpi__sub-icon--mid lg:hidden" src="/assets/icon_leaderboards.png" alt="" />
    <GameImage className="isg-kpi__sub-icon max-lg:hidden" src="/assets/icon_leaderboards.png" alt="" />
    상위 {percentile}%
  </p>
) : (
  <p className="isg-kpi__sub lg:hidden">{kpi.elo}</p>
)}
{/* '최고' 줄은 지금 그대로 */}
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`KeyMetric.test.tsx`:

```tsx
it("작은 줄에 글자가 아닌 것도 받는다", () => {
  const { container } = render(<KeyMetric label="트로피" value="36,670" sub={[<span key="p">상위 64.20%</span>, "최고 37,120"]} />);
  const subs = [...container.querySelectorAll(".isg-kpi__sub")].map((e) => e.textContent);
  expect(subs).toEqual(["상위 64.20%", "최고 37,120"]);
});
```

같은 파일의 기존 경쟁전 예시(`"엘로 9,250"`)는 `"9,250"` 으로 바꾼다.

`headerView.test.ts`: `toRankedKpi` 의 `elo` 기대값을 `"엘로 9,250"` 꼴에서 `"9,250"` 꼴로 고친다.

`PlayerPage.test.tsx`(그 파일의 `useApi` · 그리는 방법을 그대로 쓴다. 정상 백분위는 태스크 4 의 값이다):

```tsx
it("머리에 백분위를 '최고' 줄 앞에 보이고 '엘로' 라는 말은 없다", async () => {
  useApi();
  // PlayerPage 를 기존 테스트처럼 그린다
  expect(screen.getByText("상위 64.20%")).toBeInTheDocument();
  expect(screen.getAllByText(/상위 0\.35%/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/엘로/)).toBeNull();
  const trophy = screen.getByText("상위 64.20%");
  const best = screen.getByText(/^최고 [\d,]+$/);
  expect(trophy.compareDocumentPosition(best) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
it("백분위가 없으면 '상위' 줄이 없고 자리표시도 없다", async () => {
  useApi({ percentile: 404 });
  // PlayerPage 를 그린다
  expect(screen.queryByText(/상위/)).toBeNull();
  expect(screen.queryByText(/엘로/)).toBeNull();
});
it("순위표 그림은 꾸밈이다", async () => {
  useApi();
  // PlayerPage 를 그린다
  const icons = [...document.querySelectorAll('img[src="/assets/icon_leaderboards.png"]')];
  expect(icons.length).toBeGreaterThan(0);
  icons.forEach((img) => expect(img).toHaveAttribute("alt", ""));
});
```

그 파일의 프로필 픽스처에 경쟁전 기록이 없으면 둘째 단언(`상위 0.35%`)을 위해 경쟁전 기록이 있는 프로필로 한 건을 더 그린다.

- [ ] **Step 2: 실패를 본다** — Run: `pnpm test:run src/ds/components/KeyMetric.test.tsx "app/players/[tag]"` / Expected: FAIL.

- [ ] **Step 3: `KeyMetric` 의 `sub` 타입을 넓힌다** — 그리는 방법과 "둘까지"는 그대로다.

- [ ] **Step 4: `headerView.ts` 의 `elo` 에서 "엘로 " 를 뗀다** — 필드의 주석도 고친다.

- [ ] **Step 5: `PercentileText` 를 만들고 `PlayerHeader` 의 두 칸을 위 꼴로 고친다** — `PlayerHeader` 는 `shell.percentile` 을 받아 트로피 칸에 `percentile?.trophy`, `RankedMetric` 에 `percentile?.ranked` 를 넘긴다. `RankedMetric` 위 주석("작은 줄 둘: 엘로 · 최고")을 새 꼴로 고친다. 경쟁전 기록이 없거나 랭크가 없을 때의 지금 모양('–')은 그대로다.

- [ ] **Step 6: 통과를 본다** — Run: `pnpm lint && pnpm typecheck && pnpm test:run` / Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add imstargg-frontend/src/ds/components "imstargg-frontend/app/players/[tag]"
git commit -m "feat(frontend): 플레이어 머리에 상위 N% 를 보이고 경쟁전 점수를 랭크 이름 옆으로 옮긴다"
```

### Task 6: 보유 브롤러 표의 "트로피 상위" (브랜치 B)

**Files:**
- Modify: `imstargg-frontend/app/players/[tag]/brawlers/page.tsx`, `app/players/[tag]/_components/PlayerBrawlersScreen.tsx`, `app/players/[tag]/_components/OwnedBrawlersTable.tsx`
- Test: `app/players/[tag]/_components/PlayerBrawlersScreen.test.tsx`

**Interfaces:**
- Consumes: `shell.percentile?.brawlerTrophies`(태스크 4).
- Produces: `PlayerBrawlersScreen` 과 `OwnedBrawlersTable` 의 prop `trophyPercentiles: Readonly<Record<number, string>>`(없으면 `{}`).

그리는 꼴:

- 1024 이상: "트로피" 열 뒤, "파워" 열 앞에 새 열. 머리는 정렬 버튼이 아닌 글자다: `<th className="isg-col-num isg-num isg-col-desktop" scope="col">트로피 상위</th>`. 칸은 `<td className="isg-num isg-col-desktop">` 에 `4.52%`(= `trophyPercentiles[b.id] + "%"`), 값이 없으면 `<TableNoValue />`.
- 1024 미만: 펼친 내용의 "빌드" 다음, "최고 트로피" 앞에 `<DetailItem term="트로피 상위">4.52%</DetailItem>`. 값이 없으면 항목을 두지 않는다. `MOBILE_COLUMNS` 는 4 그대로다.
- 정렬에는 넣지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`PlayerBrawlersScreen.test.tsx`(그 파일의 픽스처 · 그리는 방법을 그대로 쓴다. 값이 있는 브롤러 하나와 없는 브롤러 하나가 필요하다):

```tsx
it("표에 '트로피 상위' 열이 있고 값은 글자 그대로 % 를 붙인다", async () => {
  // trophyPercentiles={{ [값이 있는 브롤러 번호]: "10.00" }} 로 그린다
  expect(screen.getByRole("columnheader", { name: "트로피 상위" })).toBeInTheDocument();
  const row = screen.getByRole("row", { name: /<값이 있는 브롤러 이름>/ });
  // 칸 차례: 브롤러 · 전투 · 승률 · 트로피 · 트로피 상위 · 파워 · 빌드 · 펼침
  expect(within(row).getAllByRole("cell")[4]).toHaveTextContent("10.00%");
});
it("값이 없는 브롤러의 칸은 '기록 없음' 이다", async () => {
  const row = screen.getByRole("row", { name: /<값이 없는 브롤러 이름>/ });
  expect(within(row).getAllByRole("cell")[4]).toHaveTextContent("기록 없음");
  expect(within(row).getAllByRole("cell")[4]).not.toHaveTextContent("%");
});
it("'트로피 상위' 열 머리는 정렬 버튼이 아니다", async () => {
  const th = screen.getByRole("columnheader", { name: "트로피 상위" });
  expect(within(th).queryByRole("button")).toBeNull();
});
it("통계를 불러오지 못해도 '트로피 상위' 는 보인다", async () => {
  // 그 파일의 통계 실패 테스트와 같은 방법으로 통계를 실패시키고 trophyPercentiles 는 준다
  const row = screen.getByRole("row", { name: /<값이 있는 브롤러 이름>/ });
  expect(within(row).getAllByRole("cell")[4]).toHaveTextContent("10.00%");
});
it("펼친 내용에는 값이 있을 때만 '트로피 상위' 항목이 있다", async () => {
  // 값이 있는 브롤러 줄을 펼치면 term '트로피 상위' 와 '10.00%' 가 보이고,
  // 값이 없는 브롤러 줄을 펼치면 term '트로피 상위' 가 없다 (그 파일의 펼침 테스트와 같은 방법)
});
```

마지막 테스트는 주석대로 단언을 채운다(그 파일에 이미 있는 펼침 테스트의 조작 방법을 쓴다). 줄의 이름(`name`)이 그 파일에서 다른 방법으로 잡히면 그 방법을 따른다.

- [ ] **Step 2: 실패를 본다** — Run: `pnpm test:run "app/players/[tag]/_components/PlayerBrawlersScreen.test.tsx"` / Expected: FAIL.

- [ ] **Step 3: prop 을 내리고 열 · 항목을 더한다** — `brawlers/page.tsx` 가 `shell.percentile?.brawlerTrophies ?? {}` 를 넘긴다. `PlayerBrawlersScreen` 은 `"use client"` 라 `domains/statistics/api` 를 import 하지 않는다(타입도 필요 없다: `Readonly<Record<number, string>>`).

- [ ] **Step 4: 통과를 본다** — Run: `pnpm lint && pnpm typecheck && pnpm test:run` / Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "imstargg-frontend/app/players/[tag]"
git commit -m "feat(frontend): 보유 브롤러 표에 트로피 상위 열과 펼친 항목을 더한다"
```

### Task 7: 픽스처 API 에 백분위를 더한다 (브랜치 B)

**Files:**
- Modify: `imstargg-frontend/scripts/e2e-mock-api.mjs`(`routes`, 플레이어 통계 경로 233 ~ 242행 옆)
- Create: `imstargg-frontend/tests/fixtures/api/` 아래 백분위 픽스처 JSON(그 폴더의 플레이어 통계 픽스처와 같은 이름 규칙)
- Modify: `imstargg-frontend/tests/fixtures/mockApi.test.ts`(엔드포인트 목록)

**Interfaces:**
- Produces: 픽스처 API 의 `GET /v1/statistics/players/{tag}/percentile`. 픽스처에 있는 플레이어면 200 과 픽스처, 없으면 그 폴더의 플레이어 통계와 같은 404.

- [ ] **Step 1: 실패하는 테스트를 쓴다** — `mockApi.test.ts` 의 엔드포인트 목록에 위 경로를 더하고, 픽스처의 플레이어로 불러 `{ trophy: "64.20", ranked: "0.35", brawlers: [...] }` 꼴(값은 모두 소수 둘째 자리 글자, `brawlers` 는 그 플레이어의 보유 브롤러 가운데 하나를 뺀 나머지 — 값 없는 줄이 하나 보이게)을 확인한다.
- [ ] **Step 2: 실패를 본다** — Run: `pnpm test:run tests/fixtures/mockApi.test.ts` / Expected: FAIL("no route" 404).
- [ ] **Step 3: 경로와 픽스처를 더한다** — 플레이어 통계 경로의 꼴(`must(exists("player", normTag(raw)) || null)` 다음 `load(json)`)을 그대로 따른다. 픽스처의 값은 합성한 것이다. 끝의 0 을 채운 값(`"10.00"`)을 하나 넣는다.
- [ ] **Step 4: 통과를 본다** — Run: `pnpm lint && pnpm typecheck && pnpm test:run` / Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add imstargg-frontend/scripts/e2e-mock-api.mjs imstargg-frontend/tests/fixtures
git commit -m "test(frontend): 픽스처 API 에 플레이어 백분위를 더한다"
```

### Task 8: 버전과 전체 검사 (브랜치 B)

**Files:**
- Modify: `imstargg-frontend/package.json`(버전)

- [ ] **Step 1: 버전을 올린다** — Run(리포 루트): `python3 .claude/skills/release-management/scripts/bump_version.py frontend minor` / Expected: `1.10.0-SNAPSHOT`.
- [ ] **Step 2: 전체 검사** — Run: `pnpm lint && pnpm typecheck && pnpm test:run && pnpm knip` / Expected: 모두 통과, knip 의 쓰지 않는 export 0.
- [ ] **Step 3: E2E** — Run: `pnpm build:fixture && pnpm test:e2e` / Expected: 통과(플레이어 쪽의 기존 시나리오가 깨지지 않는다).
- [ ] **Step 4: Commit**

```bash
git add imstargg-frontend/package.json
git commit -m "chore(frontend): 1.10.0-SNAPSHOT 으로 올린다"
```

- [ ] **Step 5(조정자가 한다): 눈으로 본다** — 픽스처로 띄워(`pnpm start:fixture`, 포트 3100) 플레이어 배틀 · 브롤러 탭을 폭 360 과 1024 · 1440 에서 캡처한다. 볼 것: 점수가 폭마다 한 번만 보이는지, "상위" 줄의 자리와 그림, 값이 없는 줄의 모양, 표의 새 열과 펼친 항목, 랭킹 제목의 그림. 시안 캡처(결정 기록 69장)와 견준다.

## 이 계획에 없는 것

- 표의 열 폭(화면 폭 1024 ~ 1163 에서 버피가 있는 줄의 빌드 그림이 두 줄이 되는 것)은 그대로 둔다(사용자가 따로 말하지 않았다).
- 운영 API 로 확인하는 것: 보류하는 동안 운영에 조회 API 가 없다(설계 5장). 끝에서 끝까지의 확인은 로컬 PostgreSQL 에 세대를 넣어 따로 한다.
- push · PR · develop 병합, 릴리스.
