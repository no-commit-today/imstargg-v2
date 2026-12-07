# 프런트 개편 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 승인된 디자인 시스템 · 화면 시안을 `imstargg-frontend` 의 전 화면으로 옮기고, 도메인 데이터 층 · 공유 기능 층 · 디자인 시스템 층으로 구조를 다시 세워 develop 으로 PR 을 낸다.

**Architecture:** `src/lib`(순수 TS) · `src/web`(도메인 없는 웹 기반) · `src/ds`(디자인 시스템: 동기화한 CSS + React 부품) · `src/domains/<d>`(dto · api · model · queries, `.tsx` 없음) · `src/features/<f>`(도메인을 알고 둘 이상의 주소가 쓰는 UI) · `src/shell`(헤더 · 하단 탭 · 푸터) · `app/`(주소). 의존 방향은 ESLint `no-restricted-imports` + `tests/architecture.test.ts` 가 막는다. 디자인 시스템 CSS(`isg-`)는 고치지 않고 동기화해 `@layer ds` 로 싣고, Tailwind 4 는 화면 배치에만 쓴다. 더하기 → 옮기기 → 지우기 순서로, 태스크마다 typecheck · lint · test · build(픽스처 API)가 통과한다.

**Tech Stack:** Next 15.5.29 App Router · React 19.2.4 · TypeScript 5 · Tailwind 4 · TanStack Query 5 · radix-ui 1.4.3 · next-themes · Vitest 4 + MSW 2 + Testing Library · Playwright · ESLint 10 flat · pnpm 11.2.2 · Node 24.

**Spec:** `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md`(이하 "설계"). 입력 자료: 디자인 시스템 `design-system/project/`(부품 문서 `components/<이름>/README.md`, CSS `components/bundle.css`), 시안 보드 `design-mockups/project/*.dc.html`(결정 기록 `design-mockups/project/docs/DECISIONS.md`, 단계 메모 `design-mockups/notes/stage*.md`), 데이터 공백 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md`.

## Global Constraints

- 모든 명령은 `imstargg-frontend/` 에서. pnpm 은 `/opt/homebrew/bin/pnpm`(Volta 심이 죽는다).
- Next 15.5.29 유지(16 금지). `package.json` `build` 는 그대로 `next build`(Amplify 가 부른다).
- 백엔드 변경 없음. 백엔드에 없는 값(처치 · 사망 · 피해량, 밴, 이벤트별 짝, 상대하기 어려운 3명 묶음 열, 잘 맞는 이벤트, 랭킹 갱신 시각, 순위형 전체 전투 수, 전투 유형 · 모드 인자)은 그 줄 · 열 · 칩을 그리지 않는다. 0 · '–' · 다른 조건 값으로 채우지 않는다.
- 디자인 시스템 CSS 를 Tailwind 로 다시 쓰지 않는다. 부품은 README 의 마크업 · 클래스 · ARIA 를 그대로 내고, 보드의 `data-shape` 는 옮기지 않는다. 1024 모양 전환은 CSS 로만(예외: 브롤러 상세 `isg-keys` 두 자리 + CSS 숨김).
- 문구는 해요체 · 마침표 없음(상태 문구는 DS StateView 표). 토스트 없음.
- 의존 규칙은 설계 4절 표 그대로. 도메인 사이는 player → brawler, battle → brawler · event, statistics → brawler 만(+ 누구나 `domains/enums`).
- `"use client"` 파일은 `domains/*/api` 값을 import 하지 않는다(타입만). `useSearchParams` 는 `src/features/search/HeaderSearchField.tsx` 하나에서만(`<Suspense>` 안). ISR 주소는 서버에서 `searchParams` 를 읽지 않는다.
- 옮길 때는 옛 import 를 같은 태스크에서 모두 새 경로로 고친다. 다시 내보내는 심(re-export shim)을 두지 않는다.
- 갱신으로 바뀌는 서버 조회(플레이어 · 클럽 프로필, 전투 첫 쪽, 보유 브롤러, 갱신 상태)는 `cache: "no-store"`. 기준정보 · 통계는 `next: { revalidate }`.
- 서버 값은 같은 쿼리 키 · 같은 모양일 때만 `initialData`. `data ?? initial` 금지. 조건 전환 중엔 `placeholderData: keepPreviousData` + 표 `aria-busy="true"`.
- 테스트: 네트워크 경계만 MSW, 우리 코드는 모킹하지 않는다, 사용자 관점 쿼리. 단위 · 컴포넌트 테스트는 대상 옆 `*.test.ts(x)`.
- 픽스처는 합성하거나 지운다. 운영 응답의 플레이어 닉네임 · 태그 · 클럽 이름을 커밋하지 않는다. 작업 중 빌드는 `pnpm build:fixture` 로만(운영 API 로 몰아 부르지 않는다).
- 사람 이름 · 이메일 · 홈 경로를 커밋 내용에 넣지 않는다(커밋 전 `git diff --cached | grep -nE '^\+.*(/Users/|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[a-z]{2,})'` 를 보고 새로 들어간 경로 · 주소가 없어야 한다. `siteConfig.email` 의 서비스 주소는 원래 있던 값이라 예외).
- `.env*` 파일을 읽지 않는다. 필요한 값: `NEXT_PUBLIC_API_BASE_URL=https://api.imstargg.com` · `NEXT_PUBLIC_SITE_URL=https://imstargg.com`(운영 확인용, 이 계획에선 쓰지 않는다), 픽스처는 `http://127.0.0.1:4010` · `https://imstargg.test`.
- 포트: 픽스처 API 4010, E2E 용 `next start` 3100. 3000 은 쓰지 않는다(좀비 서버 전례).

## 실행 규칙 (조정자 · 구현자)

- **구현자**(서브에이전트): 한 번에 한 명, `isolation: "worktree"` 쓰지 않음. 커밋 · amend · stash · push 금지. 같은 워크트리에서 Gradle/Next 빌드를 동시에 돌리지 않는다. 서버는 이 계획의 스크립트(`mock-api` · `build:fixture` · `start:fixture` · Playwright webServer)로만 띄우고 끝나면 내린다. 끝 보고에 실행한 명령과 결과 꼬리를 붙인다.
- **조정자**: 구현자 끝 보고 → 직접 검증(태스크의 Verify 명령) → 커밋 → 리뷰어가 그 범위를 본다 → 고칠 것은 다음 커밋. 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **커밋 시각**: 09~18시(KST) 밖. 실시간 스탬프는 07:00 전까지만 쓰고, 07:00~18:00 사이에 만드는 커밋은 `GIT_AUTHOR_DATE`/`GIT_COMMITTER_DATE` 를 직전 커밋 뒤 · 08:00 앞(07:00~07:59 예비 구간)으로 단조 증가하게 준다. 미래 시각 금지. 18:00 뒤에는 실시간.
- `.impeccable/` 는 커밋하지 않는다. push · PR 은 18:00 뒤(Task 24).

## Review Focus

1. 태그 입력의 모양: 소문자 · 공백 · `%23` 인코딩 · `O`(영문 오) 섞인 태그가 검색 · 주소 · 갱신에서 같은 태그로 다뤄지고, 잘못된 문자 집합이면 '불러오기' 를 내지 않는다 → Task 2 `tag.test.ts` · Task 15 `runSearch.test.ts` 에 고정.
2. 갱신 상태 404 와 200 · `NOT_FOUND` 의 구분, 진행 중 10초 뒤 `delayed` 로 바뀌어 [다시 시도] 가 보이는 것 → Task 5 `model.test.ts` · Task 14 `RefreshButton.test.tsx` · Task 20 MSW 통합 테스트.
3. 필터를 빠르게 바꿀 때 앞 조건의 응답이 늦게 와 표를 덮어쓰지 않는 것(키가 다르면 버린다) · 전환 중 `aria-busy` → Task 17 `BrawlersTable.test.tsx`.
4. 해시가 있는 주소(`/brawlers/1600000?tier=…#pairs`)에서 필터를 바꿔도 해시가 남는 것 → Task 3 `shallowSearch.test.ts`.
5. 빈 목록 · 일부 실패: 검색 넷 중 하나만 실패, 통계 응답의 `tier == null` 행, 전투 0개(승률 '–'), 클럽 멤버 0명 → 각 소유 태스크의 테스트(Task 15 · 6 · 5 · 21).

---

## 공통 계약 (여러 태스크가 쓰는 이름)

여기 적힌 이름 · 시그니처는 만든 태스크와 쓰는 태스크가 같아야 한다. 디자인 시스템 부품의 props 는 설계 14절대로 구현자가 정하고, 뒤 태스크는 실제 파일을 읽어 쓴다.

```ts
// src/lib/http/client.ts
export type FetchOpts = {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
  cache?: RequestCache;
  next?: { revalidate?: number; tags?: string[] };
  retry?: number; // 기본: GET 이고 typeof window === "undefined" 이면 2, 아니면 0
};
export const RETRY_DELAYS_MS: readonly number[]; // [200, 600]
export function apiFetch<T>(path: string, opts?: FetchOpts): Promise<T>;
export function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string; // "" | "?a=1&b=2"
// src/lib/http/errors.ts — ApiError · NotFoundError · ServerError · NetworkError · toApiError · isNotFound(e): e is NotFoundError
// src/lib/http/rethrow.ts — rethrowIfNextError(e: unknown): void  (next/navigation unstable_rethrow 감싸기, 이 파일만 next 를 import)

// src/lib/routes.ts
routes.home() "/" · brawlers() · brawler(id) · events() · event(id) · player(tag) · playerBrawlers(tag) "/players/{enc}/brawlers"
· club(tag) · rankings() "/rankings" · clubRankings() "/rankings/clubs" · brawlerRankings() "/rankings/brawlers"
· search(q?: string) "/search" | "/search?q=…" · about() · terms() · privacy()

// src/lib/tag.ts (기존 + 둘)
normalizeTag · stripHash · toUrlPath · isSameTag · isValidTag
export function isTagQuery(q: string): boolean;     // q.trim() 이 "#" 로 시작
export function looksLikeBareTag(q: string): boolean; // "#" 없음 · 3자 이상 · 대문자로 바꿔 [0289CGJLPQRUVY] 만

// src/web/shallowSearch.ts
export function mergeSearchParams(current: string, updates: Record<string, string | null>): string;
export function applySearchShallow(updates: Record<string, string | null>): void; // replaceState, location.hash 보존, 구독자에 알림
export function useShallowSearchParams<K extends string>(
  defaults: Record<K, string>,
): [values: Record<K, string>, set: (updates: Partial<Record<K, string | null>>) => void];
// 서버 · 수화 첫 렌더는 defaults(useSyncExternalStore 의 server snapshot ""), 마운트 뒤 location.search.
// set 은 값이 defaults 와 같거나 null 이면 키를 지운다. popstate 와 다른 훅 인스턴스의 set 에 동기화.

// src/web/recentSearchStorage.ts
export type RecentKind = "player" | "club" | "brawler" | "event";
export interface RecentEntry { kind: RecentKind; key: string; name: string; imageUrl: string | null; sub: string | null; addedAt: number }
export const RECENTS_KEY = "imstargg.search.recents.v3"; export const RECENTS_LIMIT = 10;
export function readRecents(): RecentEntry[]; // 처음 읽을 때 v2("imstargg.search.recents.v2")를 옮기고 v2 키를 지운다
export function addRecent(e: Omit<RecentEntry, "addedAt">): void; // kind+key 중복 제거, 최신이 앞, 10개
export function updateRecent(kind: RecentKind, key: string, patch: Partial<Pick<RecentEntry, "name" | "imageUrl" | "sub">>): void;
export function removeRecent(kind: RecentKind, key: string): void;
export function clearRecents(): void;
// key: player · club 은 normalizeTag 결과("#ABC"), brawler · event 는 String(id)
// sub(보조 글): player · club 은 태그, brawler 는 역할 이름, event 는 모드 이름(데이터 공백 문서 2절). 경쟁전 랭크처럼 자주 바뀌는 값은 넣지 않는다

// src/domains/queryKeys.ts
queryKeys.brawler.{ all, list(), detail(id), info(id), search(name) }
queryKeys.event.{ all, rotation(), ranked(), detail(id), search(name) }
queryKeys.season.{ all, brawlPass(), ranked() }
queryKeys.player.{ all, byTag(tag), detail(tag), battles(tag), brawlers(tag), seasonStats(tag, type: "trophy" | "ranked", season: string), renewal(tag), search(q, limit) }
queryKeys.club.{ all, byTag(tag), detail(tag), renewal(tag), search(q, limit) }
queryKeys.ranking.{ all, players(country), clubs(country), brawlers(brawlerId, country) }
queryKeys.statistics.{ all, patches(), brawlerResult(p), brawlerRank(p), pairResult(p), trioResult(p), enemyResult(p), itemOwnership(p) }
// byTag(tag) = [kind, normalizeTag(tag)], 그 아래 키는 [...byTag(tag), "detail" | …].
// 검색: search(q, 5) 는 일반 쿼리(드롭다운 미리보기), search(q, 20) 은 무한 쿼리(/search 결과 · 더 보기, pageParam = offset). 한 키를 두 모양으로 쓰지 않는다.

// 도메인 queries.ts 의 모양
export const <domain>Queries = { <name>: (...args) => queryOptions({ queryKey, queryFn }) };  // 서버 · 클라이언트 공용 정의
export function use<Name>(...): UseQueryResult<...>; // 필요한 것만

// src/domains/renewal
export type RenewalKind = "player" | "club";
export type RenewalState =
  | { kind: "none" } | { kind: "running"; requestedAt: string } | { kind: "delayed"; requestedAt: string }
  | { kind: "completed"; renewedAt: string | null } | { kind: "notFound" } | { kind: "failed" };
export function toRenewalState(dto: RenewalResponse | null): RenewalState; // null = 404
export const renewalApi: { get(kind, tag, opts?): Promise<RenewalResponse | null>; renew(kind, tag): Promise<RenewalResponse> };
export function useRenewal(kind: RenewalKind, tag: string, opts: { initial: RenewalResponse | null; onCompleted?: () => void }):
  { state: RenewalState; trigger: () => void; triggering: boolean; triggerFailed: boolean };
// 폴링: state 가 running · delayed 이면 500ms, 백그라운드 중지. running|delayed → 다른 상태로 바뀌면 queryKeys[kind].byTag(tag) 무효화 후 onCompleted().

// src/domains/battle/summary.ts
export type BattleOutcome = "win" | "loss" | "draw" | null;
export function battleOutcome(b: Battle): BattleOutcome;
export interface BattleSummary { counted: number; wins: number; losses: number; winRate: number | null }
export function summarizeBattles(battles: Battle[], limit?: number /* 25 */): BattleSummary;
export function findPlayerInBattle(b: Battle, tag: string): BattlePlayer | null;

// src/features/search/runSearch.ts
export interface SearchFetchers {
  players(q: string, limit: number): Promise<{ items: Player[]; hasNext: boolean }>;
  clubs(q: string, limit: number): Promise<{ items: Club[]; hasNext: boolean }>;
  brawlers(q: string): Promise<Brawler[]>;
  events(q: string): Promise<BattleEvent[]>;
  brawlerStats(): Promise<BrawlerResultStatsItem[]>; // 트로피 1,000+ · 최신 패치 · 전체 이벤트
}
export type GroupState<T> = { status: "ok"; items: T[]; hasMore: boolean } | { status: "error" } | { status: "hidden" };
export interface BrawlerSearchRow { brawler: Brawler; tier: StatsTier | null; winRate: number | null }
export interface SearchView {
  query: string; mode: "name" | "tag" | "bareTag"; tag: string | null;
  players: GroupState<Player>; clubs: GroupState<Club>; brawlers: GroupState<BrawlerSearchRow>; events: GroupState<BattleEvent>;
  loadable: { player: boolean; club: boolean }; empty: boolean;
}
export function runSearch(q: string, f: SearchFetchers, limit: number): Promise<SearchView>;

// src/shell/SiteHeader.tsx
export type NavKey = "home" | "brawlers" | "events" | "ranking" | "none";
export interface SiteHeaderProps { current: NavKey; variant: "home" | "root" | "sub" | "search"; title?: string; query?: string }
// variant 는 보드의 TopBarMobile mode(home 은 모바일 상단 바 없음 + HeaderDesktop home), current 는 HeaderDesktop current.
```

픽스처 API(Task 1): `scripts/e2e-mock-api.mjs` 가 `127.0.0.1:4010` 에서 `tests/fixtures/api/` 의 JSON 을 낸다. 제어: `GET /__control/health` → 200, `POST /__control/reset` → 갱신 상태 초기화. 태그는 `tests/fixtures/api/tags.json` 의 키 `playerOk · playerNew · playerMissing · playerFailed · playerDelayed · clubOk · clubNew · tagPlayerOnly · tagClubOnly · tagBoth · tagNeither`(값은 `[0289CGJLPQRUVY]` 로 지은 합성 태그).

---

## 태스크 지도

| # | 태스크 | 설계 11절 |
|---|---|---|
| 1 | 픽스처 API · 스크립트 · Vitest 범위 · knip | 1 |
| 2 | `src/lib` 세우기 · 옛 `src/lib` · `src/config` 정리 | 2 |
| 3 | `src/web` 세우기 | 2 |
| 4 | 도메인 ①: enums · brawler · event · season · queryKeys | 3 |
| 5 | 도메인 ②: player · club · battle · ranking · renewal · feedback | 3 |
| 6 | 도메인 ③: statistics · 옛 hooks 정리 | 3 |
| 7 | 경계 검사(새 층) | 4 |
| 8 | 디자인 시스템 동기화 · 레이어 · 글꼴 · 테마 | 5 |
| 9 | DS 부품 ①: 표시 부품 | 6 |
| 10 | DS 부품 ②: DataTable · FilterBar · Tabs · SearchField | 6 |
| 11 | DS 부품 ③: Radix 다섯 | 7 |
| 12 | features ①: stats-filter · brawler-info · tag-guide | 8 |
| 13 | features ②: feedback | 8 |
| 14 | features ③: renewal | 8 |
| 15 | features ④: search | 8 |
| 16 | shell · 루트 레이아웃 · 홈 · 문서 · 404 · 오류 | 9 |
| 17 | `/brawlers` (관문: 다섯 폭 대조 뒤 18~23) | 10 |
| 18 | `/brawlers/[id]` | 11 |
| 19 | `/events` · `/events/[id]` | 12 |
| 20 | `/players/[tag]` · `/brawlers` 탭 · 없음 화면 | 13 |
| 21 | `/clubs/[tag]` | 14 |
| 22 | `/rankings*` · `/search` | 15 · 16 |
| 23 | 주소 넘기기 · SEO · 광고 자리 · 옛 코드 지우기 · 경계 전체 · knip 0 · AGENTS.md | 17 · 18 |
| 24 | E2E · 전체 검증 · 화면 대조 · 버전 · PR | 19 |

화면 태스크(17~22)는 아래 "화면 태스크 공통 틀" 을 따르고, 태스크마다 표 하나로 다른 점만 적는다.

---

### Task 1: 픽스처 API · 스크립트 · Vitest 범위 · knip

**Files:**
- Create: `scripts/e2e-mock-api.mjs`, `scripts/with-mock-api.mjs`, `tests/fixtures/api/**`(JSON), `tests/fixtures/api/tags.json`, `tests/fixtures/mockApi.test.ts`, `playwright.prod.config.ts`
- Modify: `package.json`(scripts · devDeps knip), `vitest.config.ts`, `playwright.config.ts`
- Move: `tests/e2e/*.spec.ts` · `tests/e2e/fixtures/` → `tests/e2e-prod/`(운영 API 선택 실행, 옛 화면용. Task 23 에서 지우고 Task 24 에서 새로 쓴다)

**Interfaces:**
- Produces: 픽스처 API(공통 계약), 스크립트 `mock-api` · `build:fixture` · `start:fixture` · `test:e2e`(픽스처) · `test:e2e:prod` · `knip`. 뒤 태스크의 빌드 확인은 모두 `pnpm build:fixture`.

- [ ] **Step 1: 픽스처 JSON 을 만든다(합성).** 백엔드 엔드포인트 33개 중 프런트가 부르는 GET 전부(설계 5절 표의 호출 + `/v1/brawler/search?name=` · `/v1/event/search?name=` · `/v1/player/search?q=&offset=&limit=` · `/v1/club/search?q=&offset=&limit=`)와 POST 두 개(`/v1/players/{tag}/renewal` · `/v1/clubs/{tag}/renewal`) · `/v1/feedback`. 통계 · 로테이션 · 패치는 `design-mockups/notes/api-2026-12-06/` 를 출발점으로, 브롤러는 실제 id · 이름 · CDN 주소(`pinImageUrl` 포함) 그대로, 플레이어 · 클럽은 이름 · 태그 · 아이콘을 합성한다(`#` 태그는 `tags.json`). 브롤러 3개 이상의 상세(정보 · 상성 · 2인 · 3인 · 아이템 보유율), 이벤트 결과형 · 순위형 · `resultType: null` 각 하나, 전투는 결과형 · 순위형(솔로 10팀 · 듀오 5팀) · `DRAW` · `result` 와 `rank` 둘 다 null 인 전투를 섞어 25개 이상.

- [ ] **Step 2: 스크럽 검사.** `design-mockups/notes/api-2026-12-06/player-brawlers` 등에서 가져온 파일에 운영 플레이어 태그 · 닉네임이 없는지 확인.
  Run: `grep -rnoE '"(tag|name)"\s*:\s*"[^"]+"' tests/fixtures/api | grep -v -f <(node -e 'const t=require("./tests/fixtures/api/tags.json");console.log(Object.values(t).join("\n"))') | grep -E '"tag"' | head`
  Expected: 출력 없음(태그는 모두 `tags.json` 의 값).

- [ ] **Step 3: 실패하는 테스트를 쓴다** — `tests/fixtures/mockApi.test.ts`(`// @vitest-environment node`, MSW 를 쓰지 않으므로 파일 안에서 `server.close()` 후 진짜 fetch).

```ts
it("health 와 CORS 를 낸다", async () => {
  const res = await fetch(`${BASE}/__control/health`);
  expect(res.status).toBe(200);
  const pre = await fetch(`${BASE}/v1/brawlers`, { method: "OPTIONS", headers: { Origin: "http://127.0.0.1:3100", "Access-Control-Request-Method": "GET" } });
  expect(pre.headers.get("access-control-allow-origin")).toBe("*");
});
it("갱신 이력이 없는 태그는 404, POST 뒤 진행 → 완료", async () => {
  await fetch(`${BASE}/__control/reset`, { method: "POST" });
  expect((await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}/renewal`)).status).toBe(404);
  const posted = await (await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}/renewal`, { method: "POST" })).json();
  expect(posted.progressing).toBe(true);
  // 두 번째 GET 부터 COMPLETED, 그 뒤 프로필 200
});
it("playerMissing 은 POST 뒤 NOT_FOUND, playerFailed 는 FAILED, playerDelayed 는 progressing+canRenew", …);
it("검색은 q 로 거르고 #태그면 그 태그 하나를 낸다", …);
```
  `beforeAll` 에서 `scripts/e2e-mock-api.mjs` 를 자식 프로세스로 띄우고(`--port 4011`, 테스트 전용 포트) `afterAll` 에서 내린다.

- [ ] **Step 4: Run** `/opt/homebrew/bin/pnpm vitest run tests/fixtures/mockApi.test.ts` — Expected: FAIL(스크립트 없음).

- [ ] **Step 5: `scripts/e2e-mock-api.mjs` 를 만든다.** Node 내장 `http` 만. `--port`(기본 4010). 경로 표 → JSON 파일 · 처리기(검색 거르기, 국가별 랭킹, 통계 쿼리별 파일, 404). 모든 응답에 `Access-Control-Allow-Origin: *`, `OPTIONS` 204. 갱신 상태는 메모리: `playerNew`/`clubNew` 404 → POST → `EXECUTING`(progressing, canRenew false) → 다음 GET 에 `COMPLETED` 이고 그 뒤 프로필 · 전투 · 보유 200, `playerMissing` → `NOT_FOUND`, `playerFailed` → `FAILED`, `playerDelayed` → POST 뒤 계속 `EXECUTING` + `canRenew: true`. `playerOk`/`clubOk` 는 처음부터 `COMPLETED`.

- [ ] **Step 6: `scripts/with-mock-api.mjs <명령…>`** — 4010 health 가 이미 200 이면 그 서버를 쓰고 끄지 않는다. 아니면 띄우고 health 를 기다린 뒤 `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4010 NEXT_PUBLIC_SITE_URL=https://imstargg.test` 로 명령을 실행하고, 끝 코드로 나가며 서버를 내린다(SIGINT/SIGTERM 전달).

- [ ] **Step 7: `package.json` scripts** — `"mock-api": "node scripts/e2e-mock-api.mjs"`, `"build:fixture": "node scripts/with-mock-api.mjs next build"`, `"start:fixture": "node scripts/with-mock-api.mjs next start -p 3100"`, `"test:e2e": "playwright test"`, `"test:e2e:prod": "playwright test -c playwright.prod.config.ts"`, `"knip": "knip"`. devDep `knip` 추가(`/opt/homebrew/bin/pnpm add -D knip`).

- [ ] **Step 8: Playwright** — `playwright.config.ts` 를 픽스처용으로: `testDir: "./tests/e2e"`, `baseURL: "http://127.0.0.1:3100"`, `webServer: { command: "pnpm build:fixture && pnpm start:fixture", url: "http://127.0.0.1:3100", reuseExistingServer: false, timeout: 300_000 }`. 기존 설정(프록시 · 3000)은 `playwright.prod.config.ts` 로 옮기고 `testDir: "./tests/e2e-prod"`. `tests/e2e/` 는 비워 둔다(`.gitkeep`).

- [ ] **Step 9: Vitest** — `include: ["src/**/*.test.{ts,tsx}", "app/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"]`, `exclude: ["tests/e2e/**", "tests/e2e-prod/**", "node_modules/**"]`.

- [ ] **Step 10: Verify** — `/opt/homebrew/bin/pnpm vitest run tests/fixtures/mockApi.test.ts` PASS. `/opt/homebrew/bin/pnpm typecheck && /opt/homebrew/bin/pnpm lint && /opt/homebrew/bin/pnpm test:run` 통과. `/opt/homebrew/bin/pnpm build:fixture` 성공(옛 화면이 픽스처로 빌드된다 — 옛 화면이 부르는데 픽스처에 없는 경로가 있으면 픽스처에 더한다).

- [ ] **Step 11: Commit** — `test(frontend): 픽스처 API 와 픽스처 빌드 스크립트를 더한다`

---

### Task 2: `src/lib` 세우기 · 옛 `src/lib` · `src/config` 정리

**Files:**
- Create: `src/lib/http/client.ts` · `errors.ts` · `rethrow.ts`(+ `client.test.ts`), `src/lib/env.ts`(+ test), `src/lib/time.ts`(relativeTime + countdown + `formatRemaining`, + test), `src/lib/i18n.ts`, `src/lib/site.ts`
- Move: `src/api/client.ts`·`errors.ts` → `src/lib/http/`, `src/config/cache.ts` → `src/lib/cache.ts`, `src/config/routes.ts` → `src/lib/routes.ts`, `src/config/env.ts` → `src/lib/env.ts`(zod 제거), `src/config/site.ts` → `src/lib/site.ts`, `src/domain/i18n.ts` → `src/lib/i18n.ts`, `src/lib/relativeTime.ts` · `countdown.ts` → `src/lib/time.ts`
- Move(옛 부품 자리로, Task 23 에서 지움): `src/lib/favorites.ts` · `src/lib/searchHistory.ts` → `src/components/shared/`. `src/lib/itemPlaceholder.ts` 는 Task 4 가 `src/domains/brawler/` 로 옮긴다(경계 검사는 Task 7 부터라 그때까지 둔다)
- Move: 옛 테스트 `tests/unit/lib/{tag,format,countdown,shallowSearch?}.test.ts` · `tests/lib/relativeTime.test.ts` · `tests/unit/config/*.test.ts` → 대상 옆(shallowSearch 는 Task 3)
- 남는 `src/lib`: `http/ cache.ts env.ts routes.ts site.ts tag.ts format.ts time.ts i18n.ts cn.ts itemPlaceholder.ts`(cn 은 옛 부품용, Task 23 에서 지움). `seo.ts` · `og/` · `shallowSearch.ts` 는 Task 3 이 옮긴다.

**Interfaces:**
- Produces: 공통 계약의 `src/lib/http`, `routes`, `tag`. `env.NEXT_PUBLIC_API_BASE_URL · NEXT_PUBLIC_SITE_URL · NEXT_PUBLIC_APP_VERSION` + `parseEnv(raw: Record<string, string | undefined>)`. `CACHE_SECONDS = { SHORT: 60, HOUR: 3600, DAY: 86400 }`, `QUERY_STALE_TIME = { SHORT: 60_000, HOUR: 3_600_000 }`. `pickName(messages: Messages | null | undefined, fallback?: string | null): string`, `type Messages = Partial<Record<"ko" | "en", string>>`. `formatRemaining(endIso: string, now?: number): string`(큰 단위 하나: "2일" · "5시간" · "12분" · "1분 미만").
- Consumes: 없음.

- [ ] **Step 1: 실패하는 테스트** — `src/lib/http/client.test.ts`(`// @vitest-environment node`):

```ts
it("서버 GET 은 5xx 에 두 번까지 다시 시도한다", async () => {
  let calls = 0;
  server.use(http.get(`${API}/v1/x`, () => (++calls < 3 ? new HttpResponse(null, { status: 503 }) : HttpResponse.json({ ok: 1 }))));
  await expect(apiFetch("/v1/x")).resolves.toEqual({ ok: 1 });
  expect(calls).toBe(3);
});
it("세 번 모두 5xx 면 ServerError", …expect(apiFetch("/v1/x")).rejects.toBeInstanceOf(ServerError));
it("404 는 다시 시도하지 않고 NotFoundError", …calls === 1);
it("POST 는 다시 시도하지 않는다", …);
it("retry: 0 이면 한 번만", …);
```
  `src/lib/tag.test.ts` 에 더한다: `isTagQuery(" #2pp")` true, `isTagQuery("2PP")` false, `looksLikeBareTag("2p")` false(2자), `looksLikeBareTag("2pp")` true(3자), `looksLikeBareTag("2PPX")` false(X), `looksLikeBareTag("#2PPQ")` false. `normalizeTag("%232pp ")` → `"#2PP"`.
  `src/lib/time.test.ts`: `formatRemaining("2026-12-10T00:00:00Z", Date.parse("2026-12-08T00:00:00Z"))` → `"2일"`, 5시간 → `"5시간"`, 30초 → `"1분 미만"`, 지남 → `"종료"`.
  `src/lib/env.test.ts`: `parseEnv({})` 는 `NEXT_PUBLIC_API_BASE_URL` 를 담은 오류를 던진다, `parseEnv({ NEXT_PUBLIC_API_BASE_URL: "x" })` 도 던진다, 사이트 주소 기본값 `https://imstargg.com`.

- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run src/lib` — Expected: FAIL.

- [ ] **Step 3: 구현 · 옮기기.** `apiFetch` 는 옛 동작 유지 + 다시 시도(5xx · `NetworkError` 만, `RETRY_DELAYS_MS` 간격). `rethrowIfNextError` 는 `unstable_rethrow` 를 부르는 한 줄. `env` 는 `process.env.NEXT_PUBLIC_*` 를 글자 그대로 참조(Next 인라인). 옛 `src/api/endpoints/*` 와 옛 화면의 import 를 새 경로로 모두 고친다(`grep -rn "@/config/\|@/api/client\|@/api/errors\|@/domain/i18n\|@/lib/relativeTime\|@/lib/countdown\|@/lib/favorites\|@/lib/searchHistory\|@/lib/itemPlaceholder" app src tests` 가 비어야 한다). `zod` import 는 이 태스크에서 env 에서만 빠진다(피드백 폼은 Task 13).

- [ ] **Step 4: Run** `/opt/homebrew/bin/pnpm vitest run src/lib` — PASS.

- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture` 통과.

- [ ] **Step 6: Commit** — `refactor(frontend): 순수 기반을 src/lib 로 모은다`

---

### Task 3: `src/web` 세우기

**Files:**
- Create: `src/web/shallowSearch.ts`(+ test), `src/web/recentSearchStorage.ts`(+ test)
- Move: `src/lib/seo.ts` → `src/web/seo.ts`, `src/lib/og/**` → `src/web/og/**`(글꼴 파일 경로 · `loadOgFonts` 의 경로 함께), `src/providers/QueryProvider.tsx` → `src/web/providers/QueryProvider.tsx`, `src/components/ads/**` → `src/web/ads/**`, `src/components/analytics/**` → `src/web/analytics/**`, `src/hooks/useDebouncedValue.ts` → `src/web/useDebouncedValue.ts`, 옛 테스트(`tests/lib/seo.test.ts`, `tests/unit/lib/og/*`, `tests/unit/lib/shallowSearch.test.ts`, `tests/unit/components/ads/*`, `tests/unit/components/analytics/*`, `tests/unit/hooks/useDebouncedValue.test.ts`)는 대상 옆으로
- 주의: `src/web/og/` 의 OG 카드 렌더러가 플레이어 · 클럽 데이터 타입을 받는다면 props 를 원시값(이름 · 태그 · 숫자 · 그림 주소)으로 바꿔 도메인을 모르게 한다. 도메인 호출은 `app/players/[tag]/opengraph-image.tsx` 쪽에 둔다.

**Interfaces:**
- Produces: 공통 계약의 `shallowSearch` · `recentSearchStorage`. `buildMetadata(input)`(옛 시그니처 유지). `QueryProvider`. `AdUnit`, `GoogleAdsenseScript`, `AD_SLOTS`(옛 이름 유지). `useDebouncedValue<T>(value: T, ms: number): T`.
- Consumes: Task 2 `src/lib/*`.

- [ ] **Step 1: 실패하는 테스트** — `src/web/shallowSearch.test.ts`:

```ts
it("해시를 지킨다", () => {
  window.history.replaceState(null, "", "/brawlers/16000000?tier=A#pairs");
  applySearchShallow({ patch: "2026-11-11" });
  expect(window.location.search).toBe("?tier=A&patch=2026-11-11");
  expect(window.location.hash).toBe("#pairs");
});
it("훅은 첫 렌더에 기본값, 마운트 뒤 주소 값을 준다", …renderHook + act);
it("set 은 기본값과 같은 키를 주소에서 뺀다", …);
it("다른 인스턴스와 popstate 에 동기화한다", …);
```
  `src/web/recentSearchStorage.test.ts`:

```ts
it("v2 를 v3 로 한 번 옮기고 v2 를 지운다", () => {
  localStorage.setItem("imstargg.search.recents.v2", JSON.stringify([{ kind: "player", tag: "2pp", name: "가", trophies: 1, addedAt: 5 }]));
  expect(readRecents()).toEqual([{ kind: "player", key: "#2PP", name: "가", imageUrl: null, sub: "#2PP", addedAt: 5 }]);
  expect(localStorage.getItem("imstargg.search.recents.v2")).toBeNull();
});
it("같은 kind+key 는 하나만, 최신이 앞, 10개까지", …);
it("updateRecent 는 순서와 addedAt 을 지키고 값만 바꾼다", …);
it("removeRecent 는 그 항목만 지운다", …);
it("깨진 JSON 은 비우고 [] 를 준다", …);
it("즐겨찾기 키는 건드리지 않는다", …favorites 키 그대로);
```

- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run src/web` — FAIL.

- [ ] **Step 3: 구현 · 옮기기.** `useShallowSearchParams` 는 `useSyncExternalStore(subscribe, () => location.search, () => "")`. 모듈 수준 구독자 집합 + `popstate`. 옛 `applySearchShallow` 를 부르던 옛 화면 import 를 새 경로로. 옛 importers 확인: `grep -rn "@/lib/seo\|@/lib/og\|@/lib/shallowSearch\|@/providers/\|@/components/ads\|@/components/analytics\|@/hooks/useDebouncedValue" app src tests` 가 비어야 한다.

- [ ] **Step 4: Run** `/opt/homebrew/bin/pnpm vitest run src/web` — PASS.

- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.

- [ ] **Step 6: Commit** — `refactor(frontend): 도메인 없는 웹 기반을 src/web 으로 모은다`

---

### 도메인 태스크(4~6) 공통

- 도메인 폴더: `dto.ts`(응답 타입, `src/api/types.ts` 에서 그 도메인 것을 옮긴다) · `api.ts`(`src/api/endpoints/<x>.ts` 를 옮긴다, `buildQuery` · `apiFetch` 는 `src/lib/http`) · `model.ts`(옛 `src/domain/<x>/types.ts` + `mappers.ts` 합침) · 순수 계산 파일(옛 이름 유지) · `queries.ts`(옛 `src/hooks/queries/use<X>.ts` 를 옮기고 `<x>Queries` queryOptions 로 정리).
- 옛 테스트(`tests/unit/domain/<x>/*`, `tests/domain/<x>/*`)는 옆으로 옮기고 경로만 고친다. 기대값을 바꾸지 않는다(바꿔야 하면 그 이유를 끝 보고에).
- 옛 화면 · 옛 부품의 import 를 새 경로로 모두 고친다. 끝나면 옮긴 원본 파일은 없다.
- `.tsx` 를 두지 않는다. `queries.ts` 만 `@tanstack/react-query` 를 import 한다.

### Task 4: 도메인 ① — enums · brawler · event · season · queryKeys

**Files:**
- Create: `src/domains/queryKeys.ts`(+ test), `src/domains/enums/rankedRank.ts`(옛 `src/domain/battle/rankedRankLabels.ts` + `RankedRank` 타입 + 그림 경로, + test)
- Create/Move: `src/domains/brawler/{dto,api,model,info,labels,filters,buffyTypeLabel,itemPlaceholder,queries}.ts`(옛 `roleMeta.ts` 는 `labels.ts` 에 합침), `src/domains/event/{dto,api,model,metadata,queries}.ts`, `src/domains/season/{dto,api,model,queries}.ts`
- Modify: `src/hooks/queries/queryKeys.ts` 삭제(모든 사용처를 `@/domains/queryKeys` 로)

**Interfaces:**
- Produces: 공통 계약의 `queryKeys`. `BrawlerResponse.pinImageUrl: string | null` · `BattleEventResponse.mapImageUrl: string | null` 추가(모델 `Brawler.pinImageUrl` · `BattleEvent.mapImageUrl`). `brawlerApi.{list, get, info, search(name)}`(search → `GET /v1/brawler/search?name=`, `ListResponse<BrawlerResponse>`), `eventApi.{rotation, ranked, rankedOrEmpty, get, search(name)}`, `seasonApi.{brawlPass, ranked}`. `brawlerQueries.{list, detail, info, search}`, `eventQueries.{rotation, ranked, detail, search}`, `seasonQueries.{brawlPass, ranked}`. `BuffyType` 은 `string`(백엔드 `buffyType.name`).
- Consumes: Task 2 `src/lib/http` · `i18n` · `cache`.

- [ ] **Step 1: 실패하는 테스트** — `src/domains/queryKeys.test.ts`:

```ts
it("플레이어 키는 태그 단위로 묶인다", () => {
  expect(queryKeys.player.detail("2pp").slice(0, 2)).toEqual(queryKeys.player.byTag("#2PP"));
  expect(queryKeys.player.renewal("%232PP").slice(0, 2)).toEqual(["player", "#2PP"]);
});
it("검색 미리보기와 결과는 limit 로 갈린다", () => {
  expect(queryKeys.player.search("a", 5)).not.toEqual(queryKeys.player.search("a", 20));
});
```
  `src/domains/brawler/model.test.ts`(옛 mappers 테스트 옮김 +): `toBrawler({...dto, pinImageUrl: "p"}).pinImageUrl === "p"`, 없으면 `null`. `src/domains/event/model.test.ts` +: `mapImageUrl` 동일.

- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run src/domains` — FAIL.
- [ ] **Step 3: 옮기고 구현한다.** `eventApi.rankedOrEmpty` 는 `rethrowIfNextError`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `refactor(frontend): 브롤러·이벤트·시즌 데이터를 src/domains 로 옮긴다`

### Task 5: 도메인 ② — player · club · battle · ranking · renewal · feedback

**Files:**
- Create/Move: `src/domains/player/{dto,api,model,fameTierLabels,sortPlayerBrawlers,queries}.ts`, `src/domains/club/{dto,api,model,members,queries}.ts`, `src/domains/battle/{dto,api,model,modeLabels,summary,queries}.ts`, `src/domains/ranking/{dto,api,model,country,queries}.ts`, `src/domains/renewal/{dto,api,model,queries}.ts`, `src/domains/feedback/{dto,api,model}.ts`
- Delete: `src/domain/renewal/empty.ts`(+ 테스트), `src/hooks/useRenewal.ts` · `useRenewalSubmit.ts`(옛 갱신 부품은 새 `useRenewal` 을 쓰게 고친다), `src/api/operation/feedback.ts`
- Create: `tests/setup/renderWithProviders.tsx` 새 판(QueryClient 만, Toaster 없음). 옛 판은 `tests/setup/renderWithProvidersLegacy.tsx` 로 이름을 바꾸고 옛 테스트의 import 를 고친다(Task 23 에서 지움)
- 옛 통합 테스트 `tests/integration/{player,club}/*Renewal.test.tsx` 는 404 를 `NOT_FOUND` 로 합성하던 옛 동작을 기대하면 새 상태 모델(404 = `none`)에 맞게 기대값을 고친다

**Interfaces:**
- Produces: 공통 계약의 renewal · battle summary. `playerApi.{get, brawlers, search(q, offset, limit)}`, `clubApi.{get, search}`, `battleApi.playerBattles(tag, { offset, limit }, opts)`, `rankingApi.{players, clubs, brawlers}`, `createFeedback(body)`. `playerQueries.{detail, brawlers, search}`, `clubQueries.{detail, search}`, `battleQueries.playerBattles(tag)`(infinite, 쪽 25), `rankingQueries.{players, clubs, brawlers}`. `club/members.ts` 에 `clubStats(members): { average: number | null; vacancies: number }`(최대 30명, 0명이면 평균 null) 추가. `feedback/model.ts`: `RATING_OPTIONS: { value: FeedbackRating; label: string }[]`(옛 `feedback-rating.ts` 문구에서 이모지만 뺀다), `validateFeedbackContent(raw: string): { ok: true; content: string } | { ok: false; reason: "empty" | "tooLong" }`(앞뒤 공백 제거, 1~2,000자).
- Consumes: Task 4 brawler · event · enums, Task 2.

- [ ] **Step 1: 실패하는 테스트** — `src/domains/renewal/model.test.ts`:

```ts
it.each([
  [null, { kind: "none" }],
  [dto({ status: "EXECUTING", progressing: true, canRenew: false }), { kind: "running", requestedAt: R }],
  [dto({ status: "EXECUTING", progressing: true, canRenew: true }), { kind: "delayed", requestedAt: R }],
  [dto({ status: "COMPLETED", progressing: false, renewedAt: T }), { kind: "completed", renewedAt: T }],
  [dto({ status: "NOT_FOUND", progressing: false }), { kind: "notFound" }],
  [dto({ status: "FAILED", progressing: false }), { kind: "failed" }],
])("%o → %o", (input, expected) => expect(toRenewalState(input)).toEqual(expected));
```
  `src/domains/renewal/api.test.ts`: 404 → `get` 이 `null`, 500 → 던진다.
  `src/domains/renewal/queries.test.tsx`: MSW 로 POST → EXECUTING → COMPLETED, `onCompleted` 한 번 호출 · `player.byTag` 키 무효화(그 태그의 detail 쿼리가 다시 불린다) · 다른 태그 쿼리는 그대로.
  `src/domains/battle/summary.test.ts`:

```ts
it("결과형: VICTORY 승 · DEFEAT 패 · DRAW 는 빼고 센다", …{ counted: 3, wins: 1, losses: 1, winRate: 0.5 });
it("솔로 10팀 4위 승 · 5위 패, 듀오 5팀 2위 승 · 3위 패", …);
it("result · rank 둘 다 없으면 세지 않는다", …counted 제외);
it("25개만 본다", …30개 입력 → counted ≤ 25);
it("승+패 0 이면 winRate null", …);
it("findPlayerInBattle 는 대소문자 · # 를 무시한다", …);
```
  `src/domains/club/members.test.ts` +: `clubStats([])` → `{ average: null, vacancies: 30 }`.
  `src/domains/feedback/model.test.ts`: `"  "` → empty, 2,001자 → tooLong, `" 좋아요 "` → `{ ok: true, content: "좋아요" }`.

- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run src/domains` — FAIL.
- [ ] **Step 3: 옮기고 구현한다.** `summarizeBattles` 의 순위형 판정: `rank <= Math.floor((teams.length - 1) / 2)` 이면 승. 옛 `RenewalCard` · `RenewalButton` · `RenewalStatus` 는 `state.kind` 로 분기하도록 최소 수정(Task 23 에서 지운다).
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `refactor(frontend): 플레이어·클럽·전투·랭킹·갱신·피드백 데이터를 src/domains 로 옮긴다`

### Task 6: 도메인 ③ — statistics · 옛 hooks 정리

**Files:**
- Create/Move: `src/domains/statistics/{dto,api,model,ranges,patch,sort,tier,player,itemOwnership,compare,queries}.ts`(옛 `enums.ts` → `ranges.ts`, 옛 `src/domain/brawler/itemOwnership.ts` → 여기, 시즌 통계 응답 매핑은 `player.ts`. 보유 × 시즌 통계 조인은 Task 20 의 화면 `_lib`)
- Delete: `src/api/types.ts`(모두 옮긴 뒤 빈 파일), `src/api/endpoints/`, `src/domain/`, `src/hooks/queries/`(남은 것 없음 확인)

**Interfaces:**
- Produces: `statisticsApi.{patches, brawlerResult, brawlerRank, pairResult, trioResult, enemyResult, itemOwnership}`(옛 인자 그대로), `playerStatisticsApi`(옛 네 함수 → `statistics/api.ts` 안 `playerSeasonStats(tag, type: "trophy" | "ranked", season: number)` · `playerSeasonRoleStats(...)` 로 정리: trophy → `brawler/ranked?seasonNumber=`, ranked → `brawler/solo-ranked?seasonId=`). `statisticsQueries.*`. `compare.ts`: `diffPercentPoint(eventRate: number, overallRate: number | null): number | null`(×100, 소수 한 자리 반올림), `withoutUngraded<T extends { tier: StatsTier | null }>(rows: T[]): T[]`. `StatsTierRange` · `BrawlerTrophyRange` · `DEFAULT_TIER_RANGE` 등 이름 유지.
- Consumes: Task 4 brawler, Task 2.

- [ ] **Step 1: 실패하는 테스트** — `src/domains/statistics/compare.test.ts`: `diffPercentPoint(0.553, 0.5)` → `5.3`, `diffPercentPoint(0.5, null)` → `null`, `withoutUngraded` 가 `tier: null` 행만 뺀다. `src/domains/statistics/api.test.ts`: `playerSeasonStats(tag, "trophy", 32)` 가 `/brawler/ranked?seasonNumber=32` 를, `"ranked", 7` 이 `/brawler/solo-ranked?seasonId=7` 을 부른다(MSW 로 경로 확인).
- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run src/domains/statistics` — FAIL.
- [ ] **Step 3: 옮기고 구현한다.**
- [ ] **Step 4: Run** — PASS. `ls src/api src/domain src/hooks/queries 2>&1` → 없음(남은 `src/hooks/use-feedback-dialog.ts` 는 Task 13).
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `refactor(frontend): 통계 데이터를 src/domains 로 옮기고 옛 api·domain 폴더를 지운다`

---

### Task 7: 경계 검사(새 층)

**Files:**
- Create: `tests/architecture.test.ts`, `eslint/boundaries.mjs`(층별 `no-restricted-imports` 패턴을 합치는 도우미)
- Modify: `eslint.config.mjs`(층별 `files` 블록, 쿼리 키 규칙의 안내 경로를 `src/domains/queryKeys.ts` 로)

**Interfaces:**
- Produces: `tests/architecture.test.ts` 의 `SCOPED_ROOTS: string[]` — 검사하는 뿌리 목록(이 태스크: `src/lib · src/web · src/ds · src/domains · src/features · src/shell`). 화면 태스크는 바꾼 주소를 여기에 더한다(`app/brawlers` 등). Task 23 에서 `app` 전체 + 옛 폴더 0 으로 넓힌다.
- Consumes: Task 2~6 의 층.

- [ ] **Step 1: 실패하는 테스트를 먼저 쓴다** — `tests/architecture.test.ts`. TypeScript Compiler API(`ts.createProgram` + tsconfig `paths` 로 `ts.resolveModuleName`)로 `SCOPED_ROOTS` 아래 모든 `.ts(x)` 의 import · `export … from` · 동적 `import()` 를 실제 파일 경로로 푼다.

```ts
it("층 규칙(설계 4절 표)을 지킨다", () => expect(layerViolations()).toEqual([]));
it("도메인 사이는 player→brawler, battle→brawler·event, statistics→brawler 만", () => expect(domainViolations()).toEqual([]));
it("순환 import 가 없다", () => expect(cycles()).toEqual([]));
it('"use client" 파일은 domains/*/api 의 값을 import 하지 않는다', …(import type 은 허용));
it("useSearchParams 는 src/features/search/HeaderSearchField.tsx 만", …);
it("ISR 주소 page.tsx 는 searchParams 를 읽지 않는다", …(ISR_ROUTES = ["app/brawlers/page.tsx", "app/brawlers/[id]/page.tsx", "app/events/page.tsx", "app/events/[id]/page.tsx", "app/rankings/page.tsx", "app/rankings/clubs/page.tsx", "app/rankings/brawlers/page.tsx"] 중 있는 파일));
it("src/domains 에 .tsx 가 없고 react-query 는 queries.ts 만", …);
it("src/lib 의 next import 는 src/lib/http/rethrow.ts 의 next/navigation 만", …);
```
  각 위반은 `"<파일> → <대상>: <규칙>"` 문자열로 내 실패 메시지가 바로 읽히게 한다. 검사기 자체가 맞는지 보려고 `tests/architecture.fixtures/`(검사 대상 밖)에 위반 예시 셋(상대 경로로 `app` 을 부르는 lib 파일, 도메인 역방향, use client → api)을 두고 "예시에서 위반을 찾는다" 테스트를 하나 둔다.

- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run tests/architecture.test.ts` — 예시 테스트 PASS, 실제 위반이 있으면 FAIL 목록이 나온다. 위반을 코드 쪽에서 고친다(규칙을 느슨하게 하지 않는다).
- [ ] **Step 3: ESLint** — `eslint/boundaries.mjs` 의 `restrict(layer)` 가 그 층의 금지 패턴(별칭 `@/…` 과 `@app/…`, 패키지 `react` · `next/*` · `@tanstack/react-query` 등)을 한 `no-restricted-imports` 설정으로 돌려준다(뒤 블록이 앞 블록을 덮어 규칙이 사라지지 않게 층마다 한 블록). 상대 경로 우회는 구조 테스트가 잡는다.
- [ ] **Step 4: Verify** — `lint · test:run` 통과. 일부러 `src/lib/tag.ts` 에 `import "react"` 를 넣으면 lint 와 구조 테스트가 모두 실패하는지 확인하고 되돌린다.
- [ ] **Step 5: Commit** — `test(frontend): 층·도메인 경계 검사를 새 층에 건다`

---

### Task 8: 디자인 시스템 동기화 · 레이어 · 글꼴 · 테마

**Files:**
- Create: `scripts/sync-ds.mjs`, `src/ds/styles/{tokens.css,bundle.css,theme.css}`(생성물, 커밋), `tests/ds-sync.test.ts`, `src/web/providers/ThemeProvider.tsx`
- Modify: `app/globals.css`(옛 토큰 · 전역 규칙 삭제, 아래 레이어만), `app/fonts.ts`(Pretendard · KoBrawl 둘만), `app/fonts/*`(DS 판으로 교체), `app/layout.tsx`(글꼴 변수 둘 · `suppressHydrationWarning` · ThemeProvider), `package.json`(`"ds:sync": "node scripts/sync-ds.mjs"`), `public/assets/`(DS Game 그림 중 화면이 쓰는 것: 상태 핀 다섯 · `icon_info_super.png` · 역할 아이콘 일곱 · 태그 찾는 법 다섯 — 이미 있으면 덮어쓰고 이름은 DS 그대로)
- Delete: `app/styles/*.css`

**Interfaces:**
- Produces: `pnpm ds:sync`, CSS 변수(토큰 이름 그대로 `--ink-1` 등) · Tailwind 별칭(`bg-<토큰>`, `rounded-<n>`, `font-sans` · `font-game`, `gap-12` = 12px), 글꼴 변수 `--font-pretendard` · `--font-kobrawl`.
- Consumes: 리포 뿌리 `design-system/`(`tools/tokens.py check` → `out/tokens.css`, `project/components/bundle.css`, `project/fonts/*.woff2`, `project/assets/Game/*`).

- [ ] **Step 1: 실패하는 테스트** — `tests/ds-sync.test.ts`:

```ts
const DS = path.resolve(__dirname, "../../design-system");
it.skipIf(!fs.existsSync(DS))("생성물이 원본과 같다", () => {
  // scripts/sync-ds.mjs 를 --check 로 실행: 임시 폴더에 다시 만들어 src/ds/styles 와 바이트 비교, 다르면 1
  expect(spawnSync("node", ["scripts/sync-ds.mjs", "--check"]).status).toBe(0);
});
it("머리에 원본 sha256 이 있다", () => expect(read("src/ds/styles/bundle.css")).toMatch(/^\/\* source: design-system\/project\/components\/bundle\.css sha256:[0-9a-f]{64} \*\//));
it("글꼴 이름을 next/font 변수로 바꿨다", () => {
  expect(read("src/ds/styles/tokens.css")).toMatch(/--font-sans:\s*var\(--font-pretendard\)/);
  expect(read("src/ds/styles/tokens.css")).toMatch(/--font-game:\s*var\(--font-kobrawl\)/);
});
it("theme.css 는 이름만 잇는다", () => {
  const t = read("src/ds/styles/theme.css");
  expect(t).toContain("@theme inline");
  expect(t).toContain("--spacing: 1px");
  expect(t).not.toMatch(/#[0-9a-fA-F]{3,8}/);
});
```
- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run tests/ds-sync.test.ts` — FAIL.
- [ ] **Step 3: `scripts/sync-ds.mjs`** — `python3 design-system/tools/tokens.py check`(리포 뿌리에서, 표준 라이브러리만 쓰는 것 확인됨) → `out/tokens.css` 를 읽어 `--font-sans` · `--font-game` 의 첫 글꼴 이름만 바꿔 `src/ds/styles/tokens.css` 로. `bundle.css` 는 그대로 복사. `theme.css` 는 `tokens.css` 의 변수 이름에서 생성: 색 `--color-<이름>: var(--<이름>)`, 모서리 `--radius-<n>: var(--radius-<n>)`, `--font-sans: var(--font-sans)` · `--font-game: var(--font-game)`, `--spacing: 1px`. 세 파일 머리에 원본 경로 · sha256 주석. 글꼴 둘 · Game 그림을 복사. `--check` 는 쓰지 않고 비교만.
- [ ] **Step 4: globals.css** —

```css
@layer theme, base, ds, utilities;
@import "tailwindcss";
@import "../src/ds/styles/tokens.css" layer(base);
@import "../src/ds/styles/theme.css";
@import "../src/ds/styles/bundle.css" layer(ds);
```
  그 밖의 규칙은 두지 않는다. `html` · `body` 기본(글꼴 · 크기 · 여백)은 `bundle.css` 앞부분(DS `00-base`)이 준다.
- [ ] **Step 5: 글꼴 · 테마** — `localFont` 둘(`weight: "45 930"` · KoBrawl `weight: "500"`), layout 의 `className` 은 두 변수만. `ThemeProvider attribute="data-theme" forcedTheme="light" defaultTheme="light" enableSystem={false}`, `<html lang="ko" suppressHydrationWarning>`. 옛 화면이 `--font-display` 등 옛 변수를 쓰면 그대로 둔다(모양 보장 없음, 설계 11절).
- [ ] **Step 6: Run** — ds-sync PASS. `/opt/homebrew/bin/pnpm build:fixture` 뒤 `.next/static/css/*.css` 에서 확인:
  Run: `cat .next/static/css/*.css | grep -c '@container\|@supports\|:has(\|@keyframes\|paint-order'` — Expected: 0 보다 큼. `grep -o '@layer [^{;]*' .next/static/css/*.css | head -3` 에서 `theme,base,ds,utilities` 순서.
- [ ] **Step 7: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 8: Commit** — `feat(frontend): 디자인 시스템 CSS·글꼴·테마를 들여온다`

---

### DS 부품 태스크(9~11) 공통

- 자리: `src/ds/components/<Name>.tsx`(+ `<Name>.test.tsx`), 내보내기는 `src/ds/components/index.ts` 한 곳.
- 기준: `design-system/project/components/<Name>/README.md` 의 "넣는 것" 마크업 · 클래스 · ARIA 를 그대로. `preview.html` 에서 실제 마크업을 확인한다. 모양을 고정하는 `data-shape` 는 받지 않는다.
- import 는 설계 4절 `src/ds` 줄만(React · `radix-ui` · `lucide-react` · `clsx` · `next/link` · `src/lib`). 게임 그림은 네이티브 `<img>` + `onError`(README 의 깨진 그림 처리).
- 상태 · 이벤트가 있는 부품만 `"use client"`. 아이콘은 `lucide-react` 의 같은 이름(DS `icons/*.svg` 가 lucide 원본).
- 테스트는 부품마다: 역할 · 이름(`getByRole`), README 가 정한 ARIA 속성, 키보드 동작(있으면), 빈 값 · 깨진 그림.

### Task 9: DS 부품 ① — 표시 부품

**Files:** `src/ds/components/{Button,Card,Delta,KeyMetric,ModeLabel,RarityLabel,ResultBadge,TierBadge,BrawlerAvatar,StateView,ItemSlots,EventCard}.tsx` + 각 test, `index.ts`

**Interfaces:**
- Produces: 위 12개. `ModeLabel` 은 `data-mode`(README 의 모드 키) — 옛 `app/events/_components/modeStyles.ts` 를 대신한다. `StateView` 는 README 상태 표의 종류를 `kind` 로 받아 문구 · 핀 그림을 정한다(문구를 덮을 `title` · `description` 허용). `ItemSlots` 는 빌드 칸 버튼(`isg-items-btn`)을 바깥에서 감쌀 수 있는 슬롯을 둔다(이름은 구현자) — Task 12 `BrawlerInfoTrigger` 가 Radix `Popover.Trigger asChild` 로 감싼다.
- Consumes: Task 8 CSS.

- [ ] **Step 1:** 부품마다 README 를 읽고 실패하는 테스트를 쓴다. 예:

```ts
it("Delta 는 양수에 ▲, 음수에 ▼, 0 에 기호 없음", …);
it("TierBadge 는 tier null 이면 아무것도 그리지 않는다", …);
it("BrawlerAvatar 그림이 깨지면 README 의 대체 모양", () => { fireEvent.error(img); expect(...).toHaveClass(...) });
it("StateView kind='empty' 는 README 문구와 핀", …);
```
- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm vitest run src/ds` — FAIL.
- [ ] **Step 3:** 구현.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `feat(frontend): 디자인 시스템 표시 부품을 만든다`

### Task 10: DS 부품 ② — DataTable · FilterBar · Tabs · SearchField

**Files:** `src/ds/components/{DataTable,FilterBar,Tabs,SearchField}.tsx` + tests

**Interfaces:**
- Produces: `DataTable`(감싸개 · 정렬 머리 `aria-sort` · 펼침 칸 `aria-expanded` · 행 링크 — README 의 행 전체 링크 방식), `FilterBar`(한 줄 · 넘치면 그 줄만 가로 스크롤 · `role="group"`), `Tabs`(링크 탭 — 주소가 다른 탭은 `next/link`, `aria-current="page"`), `SearchField`(README 의 입력 · 지우기 버튼 · 제출).
- Consumes: Task 9.

- [ ] **Step 1:** 실패하는 테스트: 정렬 머리 클릭 → `onSort` 와 `aria-sort` 순환(README 순서), 펼침 버튼 `aria-expanded` 토글 · `aria-controls`, 행 링크가 키보드로 닿고 안쪽 버튼(빌드 칸)이 링크를 가로막지 않는다, SearchField 지우기 버튼은 값이 있을 때만.
- [ ] **Step 2~4:** Run FAIL → 구현 → PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `feat(frontend): 디자인 시스템 표·필터 줄·탭·검색 칸을 만든다`

### Task 11: DS 부품 ③ — Radix 다섯

**Files:** `src/ds/components/{Select,SearchDropdown,BrawlerInfoPopover,Dialog,SegmentedControl,FilterChip,RoleFilter}.tsx` + tests

**Interfaces:**
- Produces:
  - `Select`: Radix `Popover` 위 직접 만든 `listbox`. 트리거에 포커스 유지, `aria-activedescendant` + `data-active`, ↑↓ Home End Enter Esc, 고르면 바로 `onValueChange`. 메뉴 최소 폭 = max(트리거 폭(`--radix-popover-trigger-width`), 200px), 넘치면 `data-align="end"`(열 때 잰다). 360px 넘으면 목록 안 스크롤.
  - `SearchDropdown`: 링크 목록(listbox 아님). 입력에 포커스를 둔 채 ↑↓ Enter Esc, `aria-live` 안내("검색 결과 N개"). `variant: "float" | "page"` — float 은 `Popover`, page 는 포털 없이 문서 흐름(`isg-searchdrop--page`). 묶음 · 줄 마크업은 README.
  - `BrawlerInfoPopover`: `Popover`, 비모달, 1024 미만 하단 고정(README · CSS). 내용은 props(로딩 · 오류 · 데이터 슬롯).
  - `Dialog`: Radix `Dialog`, 가운데 모달 하나, 제목 · 닫기 버튼 README 대로.
  - `SegmentedControl` · `FilterChip`(묶음) · `RoleFilter`: Radix `RadioGroup`(화살표 이동 · `aria-checked`).
- Consumes: Task 9 · 10.

- [ ] **Step 1:** 실패하는 테스트:

```ts
it("Select: 트리거 포커스 유지, ↓ 로 data-active 이동, Enter 로 고르고 닫힘", …expect(trigger).toHaveFocus(); expect(trigger).toHaveAttribute("aria-activedescendant", opt2.id));
it("Select: Esc 는 닫고 값을 바꾸지 않는다", …);
it("SearchDropdown: 입력 포커스 그대로 ↓ 로 링크를 가리키고 Enter 로 이동(onNavigate)", …);
it("SearchDropdown variant=page 는 포털 없이 그 자리에 그린다", …container 안);
it("BrawlerInfoPopover: 바깥 클릭에 닫힌다, 포커스를 가두지 않는다", …);
it("SegmentedControl: 화살표로 다음 항목이 checked", …);
```
- [ ] **Step 2~4:** Run FAIL → 구현 → PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `feat(frontend): Radix 위 셀렉트·검색 드롭다운·정보 창·대화상자·고르는 묶음을 만든다`

---

### Task 12: features ① — stats-filter · brawler-info · tag-guide

**Files:**
- `src/features/stats-filter/{StatsFilterBar.tsx,useStatsFilter.ts}` + tests
- `src/features/brawler-info/{BrawlerInfoTrigger.tsx}` + test
- `src/features/tag-guide/{TagGuide.tsx,TagGuideDialog.tsx}` + test

**Interfaces:**
- Produces:
  - `useStatsFilter(keys: { tier?: true; patch?: true; trophy?: true; event?: true }, defaults, patches: StatsPatch[])` → `{ filter: { tierRange; patchDate; trophyRange?; eventId? }, setFilter(partial) }`. 주소는 `useShallowSearchParams`(키 `tier` · `patch` · `trophy` · `event`, 기본값 생략). 값 파싱은 `domains/statistics` 의 `parseTierRange` · `resolvePatchDate` 등.
  - `StatsFilterBar`: `FilterBar` 안에 티어 구간 → (역할 · 이벤트 슬롯) → 패치 순서의 `Select`(DS Select README 순서), 트로피 구간은 옵션.
  - `BrawlerInfoTrigger({ brawlerId, trigger })`: 처음 열 때 `brawlerQueries.info(id)` 를 받아 `BrawlerInfoPopover` 에 넘긴다.
  - `TagGuide`(DS TagGuide README · 보드 `TagGuide.dc.html`, 그림 `public/assets/tag-guide-*.webp`), `TagGuideDialog`(DS Dialog 로 감쌈, 트리거 슬롯).
- Consumes: Task 4 · 6 domains, Task 3 shallowSearch, Task 9~11 ds.

- [ ] **Step 1:** 실패하는 테스트: 패치를 바꾸면 `location.search` 에 `patch` 가 들어가고 기본 패치로 돌아오면 빠진다, 해시 유지. 정보 창은 열기 전 요청 0회 · 처음 열 때 1회 · 다시 열 때 캐시. 태그 찾는 법 대화상자가 열리고 제목이 읽힌다.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `feat(frontend): 통계 필터·브롤러 정보 창·태그 찾는 법 기능을 만든다`

### Task 13: features ② — feedback

**Files:** `src/features/feedback/{FeedbackProvider.tsx,FeedbackDialog.tsx,useFeedbackDialog.ts}` + test. Delete: `src/components/feedback/**`, `src/stores/**`, `src/hooks/use-feedback-dialog.ts`, `src/components/layout/FeedbackDialogMount.tsx` · `FeedbackFooterLink.tsx`(옛 푸터는 새 `useFeedbackDialog` 를 쓰게 고친다)

**Interfaces:**
- Produces: `FeedbackProvider`(React context, 루트 레이아웃이 감싼다), `useFeedbackDialog(): { open: () => void }`. 대화상자: DS Dialog + 만족도 `FilterChip` 다섯(`RATING_OPTIONS`) + `<textarea>`(1~2,000자, 남은 글자 수) + 보내기 버튼 + 인라인 성공 · 실패 문구(`aria-live="polite"`). 보낸 뒤 성공 문구, 닫으면 초기화.
- Consumes: Task 5 feedback, Task 11 Dialog · FilterChip.

- [ ] **Step 1:** 실패하는 테스트(MSW `/v1/feedback`): 만족도 · 본문 없이 보내기 비활성 → 고르고 쓰면 활성, 201 → "의견을 보냈어요" 류 문구(문구는 DS StateView/보드 기준으로 구현자가 해요체로), 500 → 실패 문구 + 본문 유지.
- [ ] **Step 2~4:** FAIL → 구현 → PASS. `react-hook-form` · `zod` · `zustand` import 가 남지 않는지 `grep -rn "react-hook-form\|zod\|zustand" app src` → 없음.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `feat(frontend): 피드백 대화상자를 디자인 시스템 부품으로 다시 만든다`

### Task 14: features ③ — renewal

**Files:** `src/features/renewal/{RefreshButton.tsx,EntityNotFound.tsx}` + tests, `tests/setup/nextRouter.ts`(테스트용 가짜 `useRouter` · `usePathname` 제공 — `next/navigation` 은 프레임워크 경계라 대체를 허용, 뒤 화면 테스트도 쓴다)

**Interfaces:**
- Produces:
  - `RefreshButton({ kind, tag, initial })`: DS RefreshButton README 마크업. 상태별 모양은 설계 5절 갱신 표(`none`/`completed`/`notFound` 기본 + 최근 갱신 시각, `running` 잠금, `delayed` '갱신이 지연되고 있어요' + [다시 시도], `failed` 실패 문구 + [다시 시도]). `onCompleted` 로 `router.refresh()`.
  - `EntityNotFound({ kind: "player" | "club", tag, initial })`: 보드 `PlayerNotFound*` 의 네 상태 — ready([불러오기]) · running(+ delayed 의 [다시 시도]) · missing(태그를 채운 검색 칸 + [다시 검색] → `routes.search(tag)`) · failed. 완료되면 `router.refresh()` 로 상세가 된다.
- Consumes: Task 5 renewal, Task 9~11 ds, Task 2 routes.

- [ ] **Step 1:** 실패하는 테스트(MSW 시나리오 + `next/navigation` 의 `useRouter` 는 테스트 도우미 `tests/setup/nextRouter.ts` 의 가짜 라우터 — 프레임워크 경계라 허용): none → [불러오기] 누름 → running(버튼 잠금) → completed 에 `refresh` 1회. 진행 중 `canRenew: true` 응답 → '갱신이 지연되고 있어요' + [다시 시도]. 200 · `NOT_FOUND` → missing 화면의 [다시 검색] 링크가 `/search?q=%23…`. 404 는 missing 이 아니라 ready.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `feat(frontend): 갱신 버튼과 없음 화면 기능을 만든다`

### Task 15: features ④ — search

**Files:**
- `src/features/search/runSearch.ts`(+ test), `src/features/search/recents.ts`(+ test), `src/features/search/HeaderSearchField.tsx`(+ test), `src/features/search/SearchPanel.tsx`(드롭다운 내용: 최근 검색 · 묶음 넷), `src/features/search/useSearchPreview.ts`

**Interfaces:**
- Produces: 공통 계약의 `runSearch`. `useSearchPreview(q): SearchView | undefined`(디바운스 200ms, 미리보기 limit 5, fetchers 는 `queryClient.fetchQuery(<domain>Queries.search(...))`). `useRecentSearches(): { entries: RecentEntry[]; add; remove; clear }` — 목록을 처음 열 때 한 번 최신 값을 받아 `updateRecent`(브롤러는 목록 한 번, 플레이어 · 클럽 · 이벤트는 항목마다), 실패는 그대로, 404 는 `removeRecent`. `HeaderSearchField({ variant: "header" | "home" | "page"; initialQuery? })` — 유일한 `useSearchParams` 사용처(`<Suspense>` 안): `/search` 에서 `q` 를 입력 칸에 채운다. 제출 → `routes.search(q)`. `variant="home"` 은 포커스 · 제출 처리기에서 `matchMedia("(max-width: 1023.98px)")` 가 참이면 `/search` 로 간다(렌더 분기 아님).
- Consumes: Task 4~6 domains(queries · 모델), Task 3 recentSearchStorage · useDebouncedValue, Task 11 SearchDropdown, Task 2 tag.

- [ ] **Step 1:** 실패하는 테스트 — `runSearch.test.ts`(fetchers 는 실제 도메인 api + MSW):

```ts
it("#태그면 브롤러·이벤트를 숨기고 플레이어·클럽만 부른다", …brawlers.status === "hidden");
it("#태그인데 플레이어 0건이고 유효한 태그면 loadable.player", …);
it("#O0 처럼 문자 집합 밖이면 loadable 없음", …);
it("# 없는 태그 문자 3자 이상이 넷 모두 0건이면 #를 붙여 다시 찾고 mode=bareTag", …);
it("넷 중 하나가 실패하면 그 묶음만 error, 나머지는 보이고 bareTag 재시도는 하지 않는다", …);
it("브롤러 행에 1인 통계 tier·승률을 잇고, 통계 실패면 그 칸만 null", …);
it("이름이 꼭 맞는 플레이어를 맨 앞에", …);
it("모두 0건이고 태그 꼴이 아니면 empty", …);
```
  `recents.test.ts`: 열 때 한 번만 재검증(두 번 열어도 요청 수 그대로), 404 항목 삭제, 500 항목 유지. `HeaderSearchField.test.tsx`: 모바일 matchMedia 참이면 홈 칸 포커스에 `/search` 로 push, 데스크탑이면 드롭다운이 열린다.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`.
- [ ] **Step 6: Commit** — `feat(frontend): 통합 검색 조합과 헤더 검색을 만든다`

---

### Task 16: shell · 루트 레이아웃 · 홈 · 문서 · 404 · 오류

**Files:**
- `src/shell/{SiteHeader,AppHeader,BottomTabBar,SiteFooter}.tsx` + tests(`AppHeader` 는 DS AppHeader README 의 데스크탑 헤더 · 모바일 상단 바 조립, `SiteHeader` 는 공통 계약의 props 를 받아 `AppHeader` 를 그 모양으로 그리는 겉)
- `app/layout.tsx`(하단 탭 · 푸터 · `FeedbackProvider` · `QueryProvider` · `ThemeProvider` · 분석 스크립트만, 헤더 없음), `app/page.tsx`(홈), `app/about/page.tsx`, `app/terms/page.tsx`, `app/privacy/page.tsx`, `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`
- 옛 화면(`/brawlers` 등)은 이 태스크 뒤 헤더가 없다 — 옛 `page.tsx` 맨 위에 `<SiteHeader …>` 한 줄씩을 넣어 둔다(Task 23 에서 화면과 함께 바뀐다). 옛 `TopNav` · `site-footer` 삭제.
- `tests/architecture.test.ts` 의 `SCOPED_ROOTS` 에 `app/page.tsx` · `app/about` · `app/terms` · `app/privacy` · `app/not-found.tsx` · `app/error.tsx` · `app/global-error.tsx` · `app/layout.tsx` 추가.

**Interfaces:**
- Produces: 공통 계약의 `SiteHeader`. `BottomTabBar` 는 `usePathname` 으로 현재 탭(home `/` · brawlers `/brawlers*` · events `/events*` · ranking `/rankings*` · `/clubs/*` — 보드 ClubMobile 이 ranking) 을 정한다, 1024 이상 CSS 로 숨김. `SiteFooter`(데스크탑 · 모바일 보드 마크업을 한 컴포넌트로, 피드백 열기 · 소개 · 약관 · 개인정보 링크).
- Consumes: Task 15 HeaderSearchField, Task 13 FeedbackProvider, Task 12 TagGuideDialog(홈의 '태그 찾는 법' 버튼), Task 9~11 ds.

**보드:** `HeaderDesktop` · `TopBarMobile` · `TabBarMobile` · `FooterDesktop` · `FooterMobile` · `HomeMobile` · `Main`(홈 배치) · `About*` · `Terms*` · `NotFound*` · `Error*`. 개인정보는 보드가 없어 Terms 보드 틀에 지금 문구를 옮긴다.

- [ ] **Step 1:** 실패하는 테스트: `SiteHeader variant="sub" title="콜트"` 가 모바일 제목 `heading` 을 서버 렌더 HTML 에 담는다(`renderToString`). `variant="home"` 은 모바일 상단 바가 없다. `BottomTabBar` 가 `/rankings/clubs` 에서 랭킹 탭 `aria-current="page"`. 홈에 로고 · 검색 칸 · '태그 찾는 법' 버튼(설명 문장 없음 — 메모리 결정). 404 화면 StateView 문구 · 홈 링크. 광고 없음(홈 · 문서 · 404 · 오류에 `AdUnit` 이 없다).
- [ ] **Step 2~4:** FAIL → 구현 → PASS. 각 보드와 섹션 차례 · 클래스 · 문구 대조.
- [ ] **Step 5: Verify** — `typecheck · lint · test:run · build:fixture`. `pnpm start:fixture` 로 `/` · `/about` · `/terms` · `/privacy` · 없는 주소를 열어 첫 HTML 확인(`curl -s http://127.0.0.1:3100/ | grep -c isg-`), 끝나면 내린다.
- [ ] **Step 6: Commit** — `feat(frontend): 셸·루트 레이아웃·홈·문서·오류 화면을 새로 만든다`

---

### 화면 태스크 공통 틀 (17~22)

각 화면 태스크는 이 순서를 따른다.

1. **읽기**: 표의 보드(`design-mockups/project/<보드>.dc.html`, 데스크탑 · 모바일 둘), `design-mockups/notes/stage*.md` 의 그 화면 메모, `DECISIONS.md` 에서 그 화면 결정, 데이터 공백 문서 1절 · 2절의 그 화면 줄.
2. **로더 테스트 먼저**: `app/<경로>/_lib/load<Screen>.ts` 의 서버 로더(표의 "첫 데이터" 호출을 `Promise.all`/`allSettled` 로) + 순수 조인 · 뷰모델 함수에 단위 테스트(MSW). 빠진 백엔드 값은 뷰모델에 필드를 두지 않는다.
3. **화면 테스트**: 페이지 조립 컴포넌트에 Testing Library 테스트 — 첫 렌더(서버 값)에 표의 "첫 HTML 확인" 이 보인다, 필터 전환 뒤 새 값 · 전환 중 `aria-busy="true"`, 빈 · 오류 상태 StateView, 표의 "그리지 않는 것" 이 없다(`queryByText` null).
4. **구현**: 보드의 섹션 차례 · `isg-` 클래스 · 문구 · ARIA 를 그대로, 보드의 `l-` 배치는 Tailwind 로(`--spacing: 1px` 이라 `gap-12` = 12px), `data-shape` 는 옮기지 않는다. 헤더는 표의 `SiteHeader` 값. 광고는 표의 자리에 `AdUnit`(슬롯은 `src/web/ads/slots.ts` 의 `AD_SLOTS` 키, 값은 빈 문자열이면 아무것도 그리지 않는다 — 새 자리면 키를 빈 문자열로 더한다).
5. **옛 화면 지우기**: 그 주소의 옛 `_components` · `_lib` · 옛 테스트(`tests/components/*` · `tests/unit/app/*` 중 그 화면 것)를 지운다. 다른 화면이 아직 쓰는 옛 부품은 남긴다.
6. **경계**: `tests/architecture.test.ts` 의 `SCOPED_ROOTS` 에 그 주소를 더한다.
7. **Verify**: `typecheck · lint · test:run · build:fixture` → `pnpm start:fixture` 로 그 주소를 열어 `curl -s <주소> | grep` 으로 첫 HTML 의 표 행 · 지표 확인(상세는 첫 요청 뒤 HTML) → Playwright 로 360 · 768 · 1024 · 1440 가로 넘침 0(`document.documentElement.scrollWidth <= innerWidth`), 1024 미만 누름 칸 44px 이상(`[role=button],a,button,[role=option]` 의 높이) — 이 확인용 스펙을 `tests/e2e/<screen>.spec.ts` 로 남긴다 → 서버를 내린다.
8. **Commit**.

### Task 17: `/brawlers` — 관문

| 항목 | 값 |
|---|---|
| 보드 | `MetaDesktop` · `MetaMobile`(다크 판은 참고만) |
| 렌더링 | ISR `export const revalidate = 60`. `searchParams` 를 읽지 않는다 |
| 첫 데이터 | `brawlerApi.list` · `statisticsApi.patches` · `statisticsApi.brawlerResult({ tierRange: "TROPHY_1000_PLUS", patchDate: 최신 })` (기준정보는 서버 컴포넌트) |
| 클라이언트 | 티어 · 패치는 `useStatsFilter` + `statisticsQueries.brawlerResult`(같은 키일 때만 `initialData`), 역할 · 이름 거르기 · 정렬은 메모리, 주소 키 `tier` · `patch` · `role` · `q`. 모바일 펼친 행: 처음 펼칠 때 `statisticsQueries.enemyResult({ brawlerId, tierRange, patchDate })` 한 번 → 상대하기 어려운 3명 |
| 헤더 | `{ current: "brawlers", variant: "root" }` |
| 그리지 않는 것 | 데스크탑 '상대하기 어려운 3명' 묶음 열, `tier == null` 행(결과형) |
| 첫 HTML 확인 | 브롤러 행 수 = 픽스처의 등급 있는 브롤러 수, 첫 행 승률 · 픽률 문자열 |
| 광고 | 표 아래 한 자리 |
| 옛 것 | `app/brawlers/_components/**`, `app/_components/statistics/*`(다른 화면이 쓰면 남김), 관련 옛 테스트 |

- [ ] **Step 1:** `app/brawlers/_lib/loadBrawlersPage.test.ts` · `_lib/brawlerRows.test.ts`(통계 × 브롤러 조인, 역할 · 이름 거르기, 정렬) 실패 테스트 → FAIL.
- [ ] **Step 2:** `app/brawlers/_components/BrawlersTable.test.tsx`: 첫 렌더에 행이 있다, 티어를 바꾸면 `aria-busy` 뒤 새 행, **앞 조건의 늦은 응답이 새 조건 표를 덮지 않는다**(MSW 지연: A 응답 300ms · B 응답 0ms → B 를 고른 뒤 A 가 와도 B 값), 행을 펼치면 enemy 요청 1회 · 다시 펼쳐도 1회, 데스크탑 묶음 열 머리가 없다 → FAIL.
- [ ] **Step 3:** 구현(틀 4~6).
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5: Verify**(틀 7). **관문**: 조정자가 `pnpm start:fixture` 로 360 · 390 · 768 · 1024 · 1440 스크린샷을 찍어 `MetaDesktop` · `MetaMobile` 보드(같은 폭으로 띄운 보드 HTML)와 나란히 보고, 어긋남(간격 · 글자 크기 · 칸 높이 · 순서)을 고친 뒤에야 Task 18 로 간다. 이 태스크에서 정한 화면 조립 방식(로더 · 뷰모델 · Tailwind 배치 습관)을 끝 보고에 적어 뒤 태스크 브리프에 붙인다.
- [ ] **Step 6: Commit** — `feat(frontend): 브롤러 목록을 새 화면으로 바꾼다`

### Task 18: `/brawlers/[id]`

| 항목 | 값 |
|---|---|
| 보드 | `BrawlerDesktop` · `BrawlerMobile` · `BrawlerMatchupsDialog` |
| 렌더링 | ISR 60초 · `generateStaticParams() { return [] }` · `dynamicParams = true`. `searchParams` 를 읽지 않는다 |
| 첫 데이터 | `brawlerApi.get` · `brawlerApi.info` · 패치 · 1인 통계(머리 지표) · 상성(enemy) · 2인 · 3인 · 아이템 보유율(`TROPHY_1000_PLUS`) · 랭킹 TOP 5(글로벌) · 이벤트 셀렉트 목록(로테이션 + 경쟁전 맵) |
| 클라이언트 | `useStatsFilter({ event, tier, patch, trophy })`(해시 보존), 상성 · 2인 · 3인은 키가 같을 때만 `initialData`, 랭킹 TOP 5 국가는 로컬 상태(주소 X), '전체 보기' → `BrawlerMatchupsDialog`(DS Dialog), 빌드 줄 → `BrawlerInfoTrigger` |
| 헤더 | `{ current: "brawlers", variant: "sub", title: 브롤러 이름 }` |
| 그리지 않는 것 | 이벤트별 짝(2인 표는 이벤트 무관 — 이벤트가 골라져 있어도 2인은 전체 기준 문구 없이 그대로), 밴, 잘 맞는 이벤트 |
| 특수 | 머리의 지표 띠 `isg-keys` 를 두 자리(머리 안 2칸 · 이벤트 셀렉트 아래 3칸)에 그리고 CSS 로 하나 숨김. 브롤러 404 → `not-found.tsx`(대상별 StateView 문구). `BrawlerHero` 는 `app/brawlers/[id]/_components/` |
| 최근 검색 | 열면 작은 클라이언트 잎이 `updateRecent("brawler", String(id), { name, imageUrl })`(그 항목이 있을 때만 바뀐다) |
| 첫 HTML 확인 | 첫 요청 뒤 HTML 에 머리 승률 · 상성 표 첫 행 · 2인 첫 행 |
| 광고 | 보드의 섹션 사이 한 자리 |
| 옛 것 | `app/brawlers/[id]/_components/**` · `_lib/**` · `error.tsx`(공통 error 로), 관련 옛 테스트(`tests/unit/app/brawlers/*`, `BrawlerInfoIcons` · `BrawlerItemInfo` · `BrawlerStatsPanel` 등) |

- [ ] **Step 1~5:** 틀 2~7(로더 · 아이템 보유율 매칭 `domains/statistics/itemOwnership` 조인 · 이벤트 셀렉트 목록 합치기 테스트 → 화면 테스트: 이벤트를 바꾸면 RSC 요청 없이(`fetch` 로 `_rsc` 요청 0) 통계만 다시 받는다, `isg-keys` 가 DOM 에 두 번 · 하나는 숨김 클래스, '전체 보기' 대화상자 → 구현 → 확인).
- [ ] **Step 6: Commit** — `feat(frontend): 브롤러 상세를 새 화면으로 바꾼다`

### Task 19: `/events` · `/events/[id]`

| 항목 | `/events` | `/events/[id]` |
|---|---|---|
| 보드 | `MapsDesktop` · `MapsMobile` | `MapDesktop` · `MapMobile` |
| 렌더링 | ISR 60초 | ISR 60초 · 첫 요청 생성(`generateStaticParams` 빈 목록) |
| 첫 데이터 | 로테이션 · 경쟁전 맵(`rankedOrEmpty`) | 이벤트 · 로테이션(지금 열린 맵이면 남은 시간 `formatRemaining`) · `resultType` 결과형이면 이벤트 1인 통계 + 전체 1인 통계(전체 대비 %p `diffPercentPoint`), 순위형이면 `brawlerRank`, `null` 이면 통계 호출 없이 미지원 StateView |
| 클라이언트 | 가장 이른 종료 시각 뒤 `router.refresh()` 한 번, 데스크탑 맵 이름 검색(`eventQueries.search`, 디바운스) | 티어 · 패치(`useStatsFilter`) |
| 헤더 | `{ current: "events", variant: "root" }` | `{ current: "events", variant: "sub", title: 맵 이름 }` |
| 그리지 않는 것 | — | 순위형 전체 전투 수, 결과형 `tier == null` 행 |
| 모드 색 · 이름 | DS `ModeLabel` `data-mode` | 같음 |
| 최근 검색 | — | 열면 `updateRecent("event", String(id), { name: 맵 이름, imageUrl: mapImageUrl })` |
| 첫 HTML 확인 | 로테이션 카드 수 · 첫 카드 맵 이름 | 첫 요청 뒤 첫 행 승률 · %p |
| 광고 | 목록 아래 | 표 아래 |
| 옛 것 | `app/events/_components/**`(`modeStyles.ts` 포함) | `app/events/[id]/_components/**` · `error.tsx` · 관련 옛 테스트 |

- [ ] **Step 1~5:** 틀 2~7. 로더 테스트에 `resultType: null` 이면 통계 요청 0회.
- [ ] **Step 6: Commit** — `feat(frontend): 이벤트 목록·상세를 새 화면으로 바꾼다`

### Task 20: `/players/[tag]` · `/players/[tag]/brawlers` · 없음 화면

| 항목 | 값 |
|---|---|
| 보드 | `PlayerDesktop` · `PlayerMobile` · `PlayerBrawlersDesktop` · `PlayerBrawlersMobile` · `PlayerNotFoundDesktop` · `PlayerNotFoundMobile` |
| 렌더링 | 요청 때(`dynamic = "force-dynamic"` 대신 `no-store` 조회로 자연히 동적) |
| 공통 로더 | `app/players/[tag]/_lib/loadPlayerShell.ts` — 프로필 · 갱신 상태 · 전투 첫 쪽(25) · 보유 브롤러 · 브롤러 목록(길이) 병렬, 모두 `no-store`(브롤러 목록 제외). `layout.tsx` 가 머리(프로필 · 최근 25전투 `summarizeBattles` · 탭)를 그리고, 프로필 404 → 머리 대신 `EntityNotFound kind="player"`(두 탭 공통). React `cache()` 로 layout 과 page 가 같은 호출을 한 번만 |
| 배틀 탭(`page.tsx`) | 전투 목록(첫 쪽은 서버 값, 더 보기 `battleQueries.playerBattles` infinite, 실패는 목록 끝 인라인 문구 + [다시 시도]), 펼친 행의 팀 · `findPlayerInBattle` |
| 브롤러 탭(`brawlers/page.tsx`) | 시즌 목록 → 시즌 통계(2단계, `type`=trophy · ranked, `season`), 보유 × 시즌 통계 조인(`_lib/joinOwnedWithSeason.ts`), '최신순' = 브롤러 id 내림차순, 빌드 칸 → `BrawlerInfoTrigger`. 주소 키 `type` · `season`(shallow) |
| 헤더 | `{ current: "none", variant: "root" }`(보드값) |
| 그리지 않는 것 | 전투 유형 칩 · 모드 셀렉트, 처치 · 사망 · 피해량. 머리의 클럽 배지는 고정 그림 |
| OG | `opengraph-image.tsx` · `twitter-image.tsx` 유지, 브롤러 탭도 같은 이미지(layout 자리) |
| 최근 검색 | 상세를 열면 `updateRecent("player", tag, { name, imageUrl })`(있을 때만) |
| 머리 | 최근 25전투 요약 카드 `RecentSummary`(DS 문서)는 `app/players/[tag]/_components/`. 태그 복사는 토스트 없이 아이콘이 바뀌고 `aria-live` 로 알린다 |
| 첫 HTML 확인 | `playerOk` 머리 이름 · '최근 N전투 · W승 L패' · 첫 전투 행 / `playerNew` 는 [불러오기] |
| 광고 | 전투 목록 사이(보드 자리) |
| 옛 것 | `app/players/[tag]/_components/**` · 옛 테스트(`PlayerHero` · `BattleListInitialData` · `PlayerBrawlerOwnership` 등) |

- [ ] **Step 1~5:** 틀 2~7 + 갱신 통합 테스트 `app/players/[tag]/_components/PlayerPage.test.tsx`(MSW): 없음 → 불러오기 → running → completed 에 `refresh`, 200 · NOT_FOUND → missing 의 [다시 검색], 진행 중 `canRenew` → delayed. 전투 0개면 승률 '–'.
- [ ] **Step 6: Commit** — `feat(frontend): 플레이어 배틀·브롤러 탭과 없음 화면을 새로 만든다`

### Task 21: `/clubs/[tag]`

| 항목 | 값 |
|---|---|
| 보드 | `ClubDesktop` · `ClubMobile` · `PlayerNotFound*`(kind=club) |
| 렌더링 | 요청 때, 클럽 · 갱신 상태 `no-store` |
| 계산 | `sortMembers` · `trophyDistribution` · `clubStats`(평균 · 빈자리) |
| 헤더 | `{ current: "ranking", variant: "sub", title: 클럽 이름 }` |
| 그리지 않는 것 | 백엔드에 없는 클럽 값(데이터 공백 문서 1절 클럽 줄) |
| OG | 유지 |
| 최근 검색 | `updateRecent("club", …)` |
| 태그 복사 | 아이콘이 바뀌고 `aria-live`(토스트 없음) |
| 첫 HTML 확인 | 멤버 행 수 · 평균 트로피. 멤버 0명이면 평균은 '–'(분모 0 승률과 같은 규칙) · 멤버 표 자리는 StateView empty |
| 광고 | 멤버 표 아래 |
| 옛 것 | `app/clubs/[tag]/_components/**` · 옛 테스트 |

- [ ] **Step 1~5:** 틀 2~7.
- [ ] **Step 6: Commit** — `feat(frontend): 클럽 화면을 새로 만든다`

### Task 22: `/rankings*` · `/search`

| 항목 | `/rankings` · `/rankings/clubs` · `/rankings/brawlers` | `/search` |
|---|---|---|
| 보드 | `RankingDesktop` · `RankingMobile` | `SearchDesktop` · `SearchMobile` |
| 렌더링 | ISR 60초, `searchParams` 안 읽음 | 요청 때 · `no-store`, 서버가 `searchParams.q` 를 읽는 유일한 주소 |
| 첫 데이터 | 글로벌 랭킹(브롤러별은 `brawlerApi.list` 의 첫 브롤러) | `runSearch(q, 서버 fetchers, 20)` |
| 클라이언트 | 국가 · 브롤러 바꾸기 `rankingQueries.*` + shallow(`country`, `brawler`=id). 세 주소는 탭(`Tabs` 링크) | 묶음별 더 보기(플레이어 · 클럽, 20건씩, 무한 쿼리 `search(q, 20)` 에 서버 첫 쪽을 `initialData`), 실패는 목록 끝 인라인 문구 + [다시 시도], 결과 클릭 시 `addRecent` |
| 헤더 | `{ current: "ranking", variant: "root" }` | `{ current: "none", variant: "search", query: q }` |
| 그리지 않는 것 | 랭킹 갱신 시각 | — |
| 메타 | canonical 은 국가 없는 주소 | `robots: { index: false }` |
| 첫 HTML 확인 | 첫 순위 행 이름 | `q` 결과 묶음 머리 · 첫 줄, `#태그` 면 '불러오기 ›' 줄 |
| 광고 | 랭킹 자리 하나(세 주소 공용 `AD_SLOTS.ranking`, 옛 `playerRanking` · `clubRanking` 은 지운다) | 없음 |
| 옛 것 | `app/players/page.tsx` · `app/clubs/page.tsx`(주소 넘기기는 Task 23), `src/components/ranking/**` | `app/players/search` · `app/clubs/search` · 옛 검색 부품 |

- [ ] **Step 1~5:** 틀 2~7. `/search` 화면 테스트: 1024 미만 `SearchDropdown variant="page"`(문서 흐름), 0건이면 StateView "'…' 검색 결과가 없어요" + 태그 찾는 법 버튼, 묶음 하나 실패면 그 묶음만 인라인 오류.
- [ ] **Step 6: Commit** — `feat(frontend): 랭킹 세 주소와 통합 검색 화면을 만든다`

---

### Task 23: 주소 넘기기 · SEO · 광고 자리 · 옛 코드 지우기 · 경계 전체 · knip 0 · AGENTS.md

**Files:**
- Modify: `next.config.ts`(`redirects`, `/proxy-api` rewrite 는 그대로 — `PROXY_API_TARGET` 이 있을 때만), `app/sitemap.ts`, `app/page.tsx`(JSON-LD `SearchAction` → `/search?q={search_term_string}`), `src/web/ads/slots.ts`(안 쓰는 키 정리), `eslint.config.mjs`(층 블록을 `app/**` 까지), `tests/architecture.test.ts`(`SCOPED_ROOTS = ["src", "app"]`), `tsconfig.json` · `vitest.config.ts`(`@app/*` 제거), `knip.json`, `package.json`, `imstargg-frontend/AGENTS.md`
- 그대로 둠: `middleware.ts`(matcher `/proxy-api/:path*` · `PROXY_API_TARGET` 없으면 아무것도 안 함 — 운영 스모크용)
- Delete: `src/components/**`, `src/lib/cn.ts`, `components.json`, 남은 옛 테스트(`tests/components/**`, `tests/unit/**`, `tests/lib/**`, `tests/domain/**`, `tests/integration/**` 의 옛 것 — 새 위치로 옮긴 것은 이미 없다), `tests/setup/renderWithProvidersLegacy.tsx`, `tests/e2e-prod/*.spec.ts`(옛 화면용, 새 운영 스모크는 Task 24), `app/players/page.tsx` · `app/clubs/page.tsx` · `app/players/search` · `app/clubs/search`(남아 있으면)
- Remove deps: `zustand sonner class-variance-authority tailwind-merge react-hook-form @hookform/resolvers zod pretendard`

**Interfaces:**
- Consumes: 모든 화면.

- [ ] **Step 1: 실패하는 테스트** — `next.config.test.ts`(설정 객체의 `redirects()` 를 직접 부른다):

```ts
expect(await redirects()).toEqual(expect.arrayContaining([
  { source: "/players", destination: "/rankings", permanent: false },
  { source: "/clubs", destination: "/rankings/clubs", permanent: false },
  { source: "/players/search", destination: "/search", permanent: false },
  { source: "/clubs/search", destination: "/search", permanent: false },
]));
```
  (Next 는 쿼리를 그대로 넘긴다 — E2E 에서 `/players/search?q=x` → `/search?q=x` 확인.) `app/sitemap.test.ts`: `/rankings` · `/rankings/clubs` · `/rankings/brawlers` 가 있고 `/players` · `/clubs` · `/search` 가 없다.
- [ ] **Step 2: Run** — FAIL → 구현 → PASS.
- [ ] **Step 3: 지우기 · 넓히기** — 위 삭제, 의존성 제거(`/opt/homebrew/bin/pnpm remove …`), `@app/*` 별칭 제거(남은 사용처를 상대 경로나 `@/` 로), 구조 테스트 · ESLint 를 전체로. 위반은 코드에서 고친다.
- [ ] **Step 4: knip** — `knip.json` 의 옛 ignore 를 지우고 `/opt/homebrew/bin/pnpm knip` → 0건(진입점: `app/**`, `scripts/*.mjs`, 설정 파일들, 테스트).
- [ ] **Step 5: AGENTS.md** — 핵심만: 층 표(설계 3 · 4절 요약), 배치 규칙 6단계, 명령(`ds:sync` · `build:fixture` · `test:e2e`), 픽스처 원칙, 금지(DS CSS 재작성 · `data-shape` · 토스트). 클래스 · 컴포넌트 목록은 넣지 않는다.
- [ ] **Step 6: Verify** — `typecheck · lint · test:run · knip · build:fixture`. `grep -rn "@app/\|@/components/\|@/config/\|@/api/\|@/domain/\|@/hooks/" app src tests` → 없음.
- [ ] **Step 7: Commit** — `refactor(frontend): 옛 주소를 넘기고 옛 코드를 지워 경계 검사를 전체로 넓힌다`

### Task 24: E2E · 전체 검증 · 화면 대조 · 버전 · PR

**Files:** `tests/e2e/*.spec.ts`(화면 태스크가 남긴 것 + 아래), `tests/e2e-prod/smoke.spec.ts`, `imstargg-frontend/package.json`(버전)

- [ ] **Step 1: E2E 스펙**(픽스처): `redirects.spec.ts`(네 옛 주소 307 · 쿼리 보존), `renewal.spec.ts`(`POST /__control/reset` 후 `playerNew` 불러오기 → 상세, `playerMissing` → missing 의 [다시 검색], `playerFailed` → failed, `playerDelayed` → [다시 시도]), `search.spec.ts`(없음 네 경우: `tagPlayerOnly` · `tagClubOnly` · `tagBoth` · `tagNeither` 의 '불러오기 ›' 줄, 모바일 홈 검색 → `/search`), `first-html.spec.ts`(목록 · 랭킹 · 상세(첫 요청 뒤)의 첫 HTML 에 표 행, 브롤러 상세 필터 전환 때 `_rsc` 요청 0), `overflow.spec.ts`(모든 주소 × 360 · 768 · 1024 · 1440 가로 넘침 0).
- [ ] **Step 2: Run** `/opt/homebrew/bin/pnpm test:e2e` — PASS. 실패는 화면 쪽에서 고친다.
- [ ] **Step 3: 운영 스모크**(선택 실행, 이 태스크에선 쓰기만): `tests/e2e-prod/smoke.spec.ts` — 홈 · `/brawlers` · `/events` 가 뜬다. 실행은 사람 몫(운영 API 를 부르므로 이 계획에선 돌리지 않는다).
- [ ] **Step 4: 전체 검증** — `typecheck · lint · test:run · knip · build:fixture · test:e2e` 를 한 번에 돌린 출력 꼬리를 남긴다. 첫 JS 크기(`build:fixture` 출력의 First Load JS)를 기준선(공유 103kB, `/players/[tag]` 214kB)과 비교해 PR 설명에 적는다.
- [ ] **Step 5: 화면 대조** — 조정자가 모든 화면을 360 · 390 · 768 · 1024 · 1440 으로 찍어 보드와 나란히 본다. 고친 것은 커밋. 1023 → 1024 에서 모양이 바뀌는지 확인.
- [ ] **Step 6: 버전** — release-management bump 모드: frontend 는 minor(`1.6.0-SNAPSHOT` 이 이미 minor SNAPSHOT 이면 그대로 — 스크립트 dry-run 결과대로). 커밋 `chore: frontend 버전을 올린다`(변경이 있을 때만).
- [ ] **Step 7: 최종 리뷰** — subagent-driven-development 의 전체 브랜치 리뷰(가장 강한 모델), 이 계획의 Review Focus 다섯을 그대로 넘긴다. Critical · Important 는 한 번에 고친다(각 고침은 실패 테스트 먼저).
- [ ] **Step 8: PR**(18:00 뒤) — `git push origin HEAD:refs/heads/feature/frontend-redesign`(BatchMode SSH), `gh api` 로 develop 대상 PR. 설명 맨 위에 설계 13절의 ★ 여덟을 "사람 대신 정한 것(되돌리기 비용)" 으로, 그 아래 화면 · 구조 요약, 검증 결과, 첫 JS 비교, 운영 스모크는 사람이 돌릴 것. 끝 줄 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
