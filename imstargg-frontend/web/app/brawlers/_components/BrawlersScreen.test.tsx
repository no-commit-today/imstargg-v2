import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import { toBrawlerResultStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import type { PatchWinRates } from "@/domains/statistics/winRateChange";
import { server } from "../../../../shared/tests/setup/msw";
import { hydrateAt } from "../../../tests/setup/hydrateAt";
import { renderWithProviders } from "../../../tests/setup/renderWithProviders";
import { BrawlersScreen } from "./BrawlersScreen";

function dto(id: number, ko: string, role: BrawlerResponse["role"], rarity: BrawlerResponse["rarity"] = "EPIC"): BrawlerResponse {
  return {
    id,
    name: { ko, en: ko },
    rarity,
    role,
    portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
    pinImageUrl: `https://cdn.test/pin/${id}.webp`,
  };
}

const COLT = dto(16000001, "콜트", "DAMAGE_DEALER", "RARE");
const PAM = dto(16000016, "팸", "SUPPORT");
const FRANK = dto(16000020, "프랭크", "TANK");
const BIBI = dto(16000026, "비비", "TANK");
const BULL = dto(16000002, "불", "TANK");

type Item = { b: BrawlerResponse; tier: string | null; score: number; win: number; pick: number; games: number; ban?: number | null; star?: number };
function stats(total: number, items: Item[]) {
  return {
    totalBattleCount: total,
    items: items.map((i) => ({
      brawler: i.b,
      battleCount: i.games,
      pickRate: i.pick,
      winRate: i.win,
      starPlayerRate: i.star ?? 0.1,
      tierScore: i.score,
      tier: i.tier,
      banRate: i.ban ?? null,
    })),
  };
}

const DEFAULT_STATS = stats(1284302, [
  { b: COLT, tier: "S", score: 80, win: 0.558, pick: 0.094, games: 120640, star: 0.182 },
  { b: PAM, tier: "S", score: 78, win: 0.554, pick: 0.079, games: 101452, star: 0.146 },
  { b: FRANK, tier: "A", score: 60, win: 0.551, pick: 0.062, games: 79624, star: 0.179 },
  { b: BULL, tier: null, score: 0, win: 0.6, pick: 0.001, games: 120 },
  { b: BIBI, tier: "D", score: 10, win: 0.478, pick: 0.024, games: 30814, star: 0.163 },
]);
/** 트로피 2,000+ */
const STATS_2000 = stats(500000, [
  { b: BIBI, tier: "S", score: 90, win: 0.611, pick: 0.05, games: 40000 },
  { b: COLT, tier: "B", score: 40, win: 0.501, pick: 0.07, games: 35000 },
]);
/** 마스터+: 경쟁전 구간이라 밴률이 있다 */
const STATS_MASTERS = stats(258872, [
  { b: COLT, tier: "S", score: 80, win: 0.53, pick: 0.193, games: 50000, ban: 0.636 },
  { b: FRANK, tier: "A", score: 60, win: 0.52, pick: 0.1, games: 30000, ban: 0.02 },
  { b: BIBI, tier: "B", score: 40, win: 0.5, pick: 0.05, games: 20000, ban: 0.3 },
]);
/** 전설+ */
const STATS_LEGENDARY = stats(90000, [{ b: PAM, tier: "S", score: 70, win: 0.577, pick: 0.11, games: 9000 }]);

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
];

const BRAWLERS = [COLT, PAM, FRANK, BIBI, BULL].map(toBrawler);

type StatsReply = { body?: ReturnType<typeof stats>; status?: number; wait?: number };

/** 1인 통계: tierRange(패치까지 가르려면 `tierRange@patchDate`)마다 응답을 고른다. 받은 요청을 돌려준다. */
function useStatsApi(replies: Record<string, StatsReply>) {
  const calls: URLSearchParams[] = [];
  server.use(
    http.get("*/v1/statistics/brawler/result", async ({ request }) => {
      const sp = new URL(request.url).searchParams;
      calls.push(sp);
      const tier = sp.get("tierRange") ?? "";
      const reply = replies[`${tier}@${sp.get("patchDate")}`] ?? replies[tier] ?? { status: 404 };
      if (reply.wait) await delay(reply.wait);
      return reply.status ? new HttpResponse(null, { status: reply.status }) : HttpResponse.json(reply.body);
    }),
  );
  return calls;
}

type ScreenOptions = { patches?: StatsPatch[]; withStats?: boolean; renderedAt?: number; previousWinRates?: PatchWinRates | null };

function screenUi(opts: ScreenOptions = {}) {
  const patches = opts.patches ?? PATCHES;
  const withStats = opts.withStats ?? patches.length > 0;
  return (
    <BrawlersScreen
      brawlers={BRAWLERS}
      patches={patches}
      stats={withStats ? toBrawlerResultStats(DEFAULT_STATS as Parameters<typeof toBrawlerResultStats>[0]) : null}
      previousWinRates={opts.previousWinRates ?? null}
      renderedAt={opts.renderedAt ?? Date.now()}
    />
  );
}

function renderScreen(opts: ScreenOptions = {}) {
  return renderWithProviders(screenUi(opts));
}

const table = () => screen.getByRole("table", { name: "브롤러 티어 표" });
/** 본 행(펼침 행 빼고)의 브롤러 이름. 행 링크 이름이 브롤러 이름이다. */
const rowNames = () =>
  within(table())
    .getAllByRole("link")
    .filter((a) => a.classList.contains("isg-table__link"))
    .map((a) => a.getAttribute("aria-label"));

/** 전투 수 줄. 머리 띠(744 이상)와 필터 아래(미만)에 같은 글자로 하나씩 있고 CSS 가 하나만 보인다. 없으면 null. */
function metaText(): string | null {
  const texts = screen.queryAllByText(/전투 · 최근 업데이트: /).map((el) => el.textContent);
  if (texts.length === 0) return null;
  expect(texts).toEqual([texts[0], texts[0]]);
  return texts[0];
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: RegExp, option: string) {
  await user.click(screen.getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

const SIDE_TITLES = ["지난 패치보다 오른 브롤러", "지난 패치보다 내린 브롤러"];
const side = () => screen.getByRole("complementary", { name: "지난 패치와 비교" });
const sideTitles = () => within(side()).queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);
/** 카드의 줄마다 [이름, 보조 줄, 보이는 값, 읽는 값]. */
const sideRows = (title: string) =>
  within(within(side()).getByRole("region", { name: title }))
    .getAllByRole("listitem")
    .map((li) => {
      const value = li.querySelector(".isg-toplist__value")!;
      return [
        within(li).getByRole("link").getAttribute("aria-label"),
        li.querySelector(".isg-toplist__sub")?.textContent,
        value.querySelector("[aria-hidden]")?.textContent,
        value.querySelector(".isg-sr")?.textContent,
      ];
    });

const originalMatchMedia = window.matchMedia;
/** 옆 칸이 서는 폭(1200 이상)의 창. setup 의 matchMedia 는 늘 거짓이라 통째로 바꾸고 afterEach 에서 되돌린다. */
function wideWindow() {
  window.matchMedia = (query) => ({ ...originalMatchMedia(query), matches: query === "(min-width: 1200px)" });
}

describe("BrawlersScreen", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/brawlers");
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  // 첫 HTML 은 CDN 에 잠깐 남는다: '최근 업데이트: n분 전' 이 만든 시각에 굳지 않고 수화 뒤 지금 시각으로 바뀐다.
  it("그린 지 시간이 지난 HTML 을 수화하면 '최근 업데이트' 가 지금 기준으로 바뀐다(수화 어긋남 없이)", async () => {
    useStatsApi({ TROPHY_1000_PLUS: { body: DEFAULT_STATS } });
    const last = Date.parse(PATCHES[0].lastBattleAt);
    const serverAt = last + 5 * 60_000;
    const { container, serverHtml, errors } = await hydrateAt(() => screenUi({ renderedAt: serverAt }), serverAt, last + 2 * 3_600_000);
    expect(serverHtml).toContain("최근 업데이트: 5분 전");
    expect(container).toHaveTextContent("1,284,302전투 · 최근 업데이트: 2시간 전");
    expect(errors).toEqual([]);
  });

  it("서버 값이 만든 지 오래됐으면(initialDataUpdatedAt = renderedAt) 마운트에 통계를 한 번 다시 받는다", async () => {
    const calls = useStatsApi({ TROPHY_1000_PLUS: { body: DEFAULT_STATS } });
    renderScreen({ renderedAt: Date.now() - 10 * 60_000 });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(Object.fromEntries(calls[0])).toEqual({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" });
  });

  it("첫 렌더(서버 값)에 티어 있는 브롤러 행과 승률 · 픽률이 있고 통계를 다시 부르지 않는다", async () => {
    const calls = useStatsApi({});
    renderScreen();

    expect(screen.getByRole("heading", { level: 1, name: "브롤러" })).toBeInTheDocument();
    expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);
    const first = within(table()).getAllByRole("row")[1];
    expect(within(first).getByText("55.8%")).toHaveClass("isg-table__strong");
    expect(within(first).getByText("9.4%")).toBeInTheDocument();
    expect(within(first).getByText("120,640")).toBeInTheDocument();
    expect(within(first).getByRole("img", { name: "티어 S" })).toBeInTheDocument();
    expect(within(first).getByText("18.2%")).toBeInTheDocument();
    // 역할은 그림 + 이름이다(744 미만은 CSS 가 그림만 보인다)
    expect(within(first).getByText("대미지 딜러")).toHaveClass("isg-table__role-name");
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(metaText()).toMatch(/^1,284,302전투 · 최근 업데이트: /);

    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);
  });

  it("머리: 제목 · 설명 한 줄 · 전투 수 줄이고, 744 미만의 전투 수 줄은 필터와 표 사이에 있다", () => {
    useStatsApi({});
    const { container } = renderScreen();
    const head = container.querySelector<HTMLElement>("header.isg-pagehead--desktop")!;
    expect(within(head).getByRole("heading", { level: 1, name: "브롤러" })).toBeInTheDocument();
    expect(within(head).getByText("브롤러를 누르면 어려운 상대와 좋은 조합, 빌드까지 볼 수 있어요")).toBeInTheDocument();
    expect(within(head).getByText(/^1,284,302전투 · /)).toHaveClass("isg-pagehead__meta");
    expect(Array.from(head.querySelectorAll("img"), (img) => img.getAttribute("src"))).toEqual([
      "/assets/colt_default.webp",
      "/assets/shelly_default.webp",
      "/assets/spike_default.webp",
    ]);
    const main = Array.from(container.querySelector(".isg-cols__main")!.children);
    expect(main[0]).toContainElement(screen.getByRole("searchbox", { name: "브롤러 이름 검색" }));
    expect(main[1]).toHaveTextContent(/^1,284,302전투 · /);
    expect(main[2]).toContainElement(table());
  });

  it("열은 순위 · 브롤러 · 티어 · 승률 · 픽률 · 스타플레이어 · 전투이고, 상대 통계는 펼치기 전까지 받지 않는다", async () => {
    useStatsApi({});
    let enemyCalls = 0;
    server.use(
      http.get("*/v1/statistics/brawler/enemy/result", () => {
        enemyCalls += 1;
        return HttpResponse.json({ content: [] });
      }),
    );
    renderScreen();
    const heads = within(table()).getAllByRole("columnheader").map((th) => th.textContent);
    expect(heads).toEqual(["순위", "브롤러", "티어", "승률", "픽률", "스타플레이어", "전투", "더 보기"]);
    await new Promise((r) => setTimeout(r, 50));
    expect(enemyCalls).toBe(0);
  });

  it("스타플레이어로 정렬하고, 펼친 행에는 스타플레이어를 두지 않는다", async () => {
    const user = userEvent.setup();
    useStatsApi({});
    server.use(http.get("*/v1/statistics/brawler/enemy/result", () => HttpResponse.json({ content: [] })));
    renderScreen();
    await user.click(within(table()).getByRole("button", { name: "스타플레이어" }));
    expect(within(table()).getByRole("columnheader", { name: "스타플레이어" })).toHaveAttribute("aria-sort", "descending");
    expect(rowNames()).toEqual(["콜트", "프랭크", "비비", "팸"]);

    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    await user.click(toggle);
    const detail = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(Array.from(detail.querySelectorAll("dt"), (dt) => dt.textContent)).toEqual(["전투", "상대하기 어려운 브롤러"]);
  });

  it("필터는 티어 구간 → 역할 → 패치 순서이고 이름 칸이 뒤에 있다", () => {
    useStatsApi({});
    renderScreen();
    const bar = screen.getByRole("group", { name: "거르기" });
    expect(within(bar).getAllByRole("combobox").map((b) => b.textContent)).toEqual([
      "티어 구간 트로피 1,000+",
      "역할 전체 역할",
      "패치 11월 11일 패치",
    ]);
    expect(screen.getByRole("searchbox", { name: "브롤러 이름 검색" })).toHaveAttribute("placeholder", "브롤러 이름");
  });

  it("티어를 바꾸면 받는 동안 표에 aria-busy, 받은 뒤 새 행이 서고 주소에 tier 가 남는다", async () => {
    const user = userEvent.setup();
    const calls = useStatsApi({ TROPHY_2000_PLUS: { body: STATS_2000, wait: 100 } });
    renderScreen();

    await pick(user, /티어 구간/, "트로피 2,000+");
    expect(window.location.search).toBe("?tier=TROPHY_2000_PLUS");
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);

    await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(metaText()).toMatch(/^500,000전투 · /);
    expect(Object.fromEntries(calls[0])).toEqual({ tierRange: "TROPHY_2000_PLUS", patchDate: "2026-11-11" });
  });

  it("앞 조건의 늦은 응답이 새 조건 표를 덮지 않는다", async () => {
    const user = userEvent.setup();
    useStatsApi({
      TROPHY_2000_PLUS: { body: STATS_2000, wait: 300 },
      RANKED_LEGENDARY_PLUS: { body: STATS_LEGENDARY },
    });
    renderScreen();

    await pick(user, /티어 구간/, "트로피 2,000+");
    await pick(user, /티어 구간/, "전설+");
    await waitFor(() => expect(rowNames()).toEqual(["팸"]));

    await new Promise((r) => setTimeout(r, 400));
    expect(rowNames()).toEqual(["팸"]);
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(window.location.search).toBe("?tier=RANKED_LEGENDARY_PLUS");
  });

  it("패치를 바꾸면 받는 동안 메타 줄은 보이는 표(앞 패치)의 전투 수 · 최근 업데이트이고, 새 표와 함께 바뀐다", async () => {
    const user = userEvent.setup();
    server.use(
      http.get("*/v1/statistics/brawler/result", async () => {
        await delay(150);
        return HttpResponse.json(STATS_LEGENDARY);
      }),
    );
    renderScreen();
    const before = metaText()!;
    expect(before).toMatch(/^1,284,302전투 · /);

    await pick(user, /패치/, "11월 3일 패치");
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(metaText()).toBe(before);

    await waitFor(() => expect(rowNames()).toEqual(["팸"]));
    expect(metaText()).toMatch(/^90,000전투 · /);
    // 최근 업데이트도 새 패치(11월 3일)의 마지막 전투 시각으로 바뀐다
    expect(metaText()).not.toBe(before.replace("1,284,302", "90,000"));
  });

  it("받는 동안 펼친 행의 상대는 보이는 표의 조건(앞 조건) 그대로이고, 새 표가 서면 새 조건으로 받는다", async () => {
    const user = userEvent.setup();
    useStatsApi({ TROPHY_2000_PLUS: { body: STATS_2000, wait: 200 } });
    const enemyTiers: (string | null)[] = [];
    const item = (e: BrawlerResponse) => ({ brawler: COLT, enemyBrawler: e, battleCount: 2500, pickRate: 0.01, winRate: 0.4 });
    server.use(
      http.get("*/v1/statistics/brawler/enemy/result", ({ request }) => {
        const tier = new URL(request.url).searchParams.get("tierRange");
        enemyTiers.push(tier);
        return HttpResponse.json({
          content: tier === "TROPHY_2000_PLUS" ? [item(PAM), item(BIBI), item(FRANK)] : [item(BULL), item(FRANK), item(BIBI)],
        });
      }),
    );
    renderScreen();
    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    await user.click(toggle);
    const detail = () => document.getElementById(toggle.getAttribute("aria-controls")!)!;
    const pins = () => within(detail()).queryAllByRole("link").map((a) => a.textContent);
    await waitFor(() => expect(pins()).toEqual(["불", "프랭크", "비비"]));

    await pick(user, /티어 구간/, "트로피 2,000+");
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(pins()).toEqual(["불", "프랭크", "비비"]);
    expect(enemyTiers).toEqual(["TROPHY_1000_PLUS"]);

    await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
    await waitFor(() => expect(pins()).toEqual(["팸", "비비", "프랭크"]));
    expect(enemyTiers).toEqual(["TROPHY_1000_PLUS", "TROPHY_2000_PLUS"]);
  });

  it("앞 결과가 0행이면 받는 동안 '초기화' 빈 화면이 아니라 받는 중이고, 새 결과가 0행으로 확정되면 그때 빈 화면이다", async () => {
    window.history.replaceState(null, "", "/brawlers?tier=RANKED_MASTERS_PLUS");
    const user = userEvent.setup();
    const untiered = stats(10, [{ b: COLT, tier: null, score: 0, win: 0.5, pick: 0.1, games: 3 }]);
    useStatsApi({
      RANKED_MASTERS_PLUS: { body: untiered },
      RANKED_LEGENDARY_PLUS: { body: untiered, wait: 150 },
      TROPHY_2000_PLUS: { body: STATS_2000, wait: 150 },
    });
    const { container } = renderScreen();
    const loading = () => container.querySelector(".isg-card[aria-busy='true']");
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();

    // 0행 → 0행: 받는 동안은 받는 중, 확정되면 빈 화면
    await pick(user, /티어 구간/, "전설+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByText("해당 조건에 통계 데이터가 없어요")).toBeNull();
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();
    expect(loading()).toBeNull();

    // 0행 → 행 있음: 받는 동안은 받는 중, 확정되면 표
    await pick(user, /티어 구간/, "트로피 2,000+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
  });

  it("이름으로 0건이어도(티어 없는 브롤러는 빠진다) 다른 조건을 받는 동안은 그 0건 화면이 아니라 받는 중이다", async () => {
    const user = userEvent.setup();
    // 기본 조건에서 불은 티어가 없어 빠지고, 트로피 2,000+ 에서는 티어가 있다
    const bullTiered = stats(1000, [{ b: BULL, tier: "A", score: 60, win: 0.55, pick: 0.05, games: 900 }]);
    useStatsApi({ TROPHY_2000_PLUS: { body: bullTiered, wait: 150 } });
    const { container } = renderScreen();
    const loading = () => container.querySelector(".isg-card[aria-busy='true']");
    await user.type(screen.getByRole("searchbox", { name: "브롤러 이름 검색" }), "불");
    expect(screen.getByText("‘불’과 일치하는 브롤러가 없어요")).toBeInTheDocument();

    await pick(user, /티어 구간/, "트로피 2,000+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByText("‘불’과 일치하는 브롤러가 없어요")).toBeNull();
    await waitFor(() => expect(rowNames()).toEqual(["불"]));
    expect(loading()).toBeNull();
  });

  it("실패한 조건을 거쳐도(A → B 실패 · 다시 시도 실패 → C) C 를 받는 동안은 A 의 값과 조건(메타 줄)이 보인다", async () => {
    const user = userEvent.setup();
    let bHits = 0;
    server.use(
      http.get("*/v1/statistics/brawler/result", async ({ request }) => {
        const sp = new URL(request.url).searchParams;
        if (sp.get("tierRange") === "TROPHY_1000_PLUS" && sp.get("patchDate") === "2026-11-03") {
          bHits += 1;
          await delay(50);
          return new HttpResponse(null, { status: 500 });
        }
        await delay(150);
        return HttpResponse.json(STATS_2000);
      }),
    );
    renderScreen();
    const before = metaText()!;

    // B: 11월 3일 패치는 실패하고, 다시 시도해도 실패한다. 그동안 오류 상태가 남고 A 의 표는 보이지 않는다.
    await pick(user, /패치/, "11월 3일 패치");
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    expect(screen.queryByRole("table")).toBeNull();
    await waitFor(() => expect(retry).not.toHaveAttribute("aria-busy"));
    expect(bHits).toBe(2);
    expect(screen.getByText("통계를 불러오지 못했어요")).toBeInTheDocument();

    // C: 받는 동안 보이는 것은 마지막으로 받은 A 의 행과 A 의 메타 줄(전투 수 · 11월 11일 패치 시각)이다
    await pick(user, /티어 구간/, "트로피 2,000+");
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);
    expect(metaText()).toBe(before);

    await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
    expect(metaText()).toMatch(/^500,000전투 · /);
    expect(metaText()).not.toBe(before.replace("1,284,302", "500,000"));
  });

  it("실패만 남은 조건으로 돌아오면(A → B 실패 → C → B) 저절로 다시 받는 동안 오류 카드가 아니라 앞 표 바쁨이고, 다시 실패하면 그때 오류 카드다", async () => {
    const user = userEvent.setup();
    let bHits = 0;
    server.use(
      http.get("*/v1/statistics/brawler/result", async ({ request }) => {
        if (new URL(request.url).searchParams.get("tierRange") === "TROPHY_2000_PLUS") {
          bHits += 1;
          await delay(150);
          return new HttpResponse(null, { status: 500 });
        }
        await delay(50);
        return HttpResponse.json(STATS_LEGENDARY);
      }),
    );
    // 떠난 조건의 쿼리가 캐시에 남는다(운영 기본 gcTime 처럼)
    renderWithProviders(screenUi(), { gcTime: 60_000 });
    // B: 트로피 2,000+ 실패
    await pick(user, /티어 구간/, "트로피 2,000+");
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    // C: 전설+
    await pick(user, /티어 구간/, "전설+");
    await waitFor(() => expect(rowNames()).toEqual(["팸"]));

    // B 로 돌아오면 실패만 남은 키를 저절로 다시 받는다: 그동안은 C 의 표가 바쁨이다
    await pick(user, /티어 구간/, "트로피 2,000+");
    await waitFor(() => expect(bHits).toBe(2));
    expect(screen.queryByText("통계를 불러오지 못했어요")).toBeNull();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    expect(table()).toHaveAttribute("aria-busy", "true");
    expect(rowNames()).toEqual(["팸"]);
    // 그 받기가 실패하면 그때 오류 카드다
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("패치를 바꾸면 그 패치로 다시 받는다", async () => {
    const user = userEvent.setup();
    const calls = useStatsApi({ TROPHY_1000_PLUS: { body: STATS_LEGENDARY } });
    renderScreen();
    await pick(user, /패치/, "11월 3일 패치");
    await waitFor(() => expect(rowNames()).toEqual(["팸"]));
    expect(calls.map((c) => c.get("patchDate"))).toEqual(["2026-11-03"]);
    expect(window.location.search).toBe("?patch=2026-11-03");
  });

  it("역할 · 이름은 메모리에서 거르고 주소의 role · q 에 남긴다", async () => {
    const user = userEvent.setup();
    useStatsApi({});
    renderScreen();

    await pick(user, /역할/, "탱커");
    expect(rowNames()).toEqual(["프랭크", "비비"]);
    expect(window.location.search).toBe("?role=TANK");

    await user.type(screen.getByRole("searchbox", { name: "브롤러 이름 검색" }), "비");
    expect(rowNames()).toEqual(["비비"]);
    expect(new URLSearchParams(window.location.search).get("q")).toBe("비");

    await pick(user, /역할/, "전체 역할");
    expect(window.location.search).toBe(`?q=${encodeURIComponent("비")}`);
  });

  it("순위는 지금 정렬 · 거른 순서로 다시 매긴다", async () => {
    const user = userEvent.setup();
    useStatsApi({});
    renderScreen();
    const ranks = () => within(table()).getAllByRole("row").slice(1).map((r) => r.querySelector(".isg-table__rank")?.textContent).filter(Boolean);

    expect(within(table()).getByRole("columnheader", { name: /티어/ })).toHaveAttribute("aria-sort", "descending");
    await user.click(within(table()).getByRole("button", { name: "승률" }));
    expect(within(table()).getByRole("columnheader", { name: /승률/ })).toHaveAttribute("aria-sort", "descending");
    expect(within(table()).getByRole("columnheader", { name: /티어/ })).not.toHaveAttribute("aria-sort");
    expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);

    await user.click(within(table()).getByRole("button", { name: "승률" }));
    expect(within(table()).getByRole("columnheader", { name: /승률/ })).toHaveAttribute("aria-sort", "ascending");
    expect(rowNames()).toEqual(["비비", "프랭크", "팸", "콜트"]);
    expect(ranks()).toEqual(["1", "2", "3", "4"]);

    await user.click(within(table()).getByRole("button", { name: "전투" }));
    expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);
  });

  describe("경쟁전 밴률", () => {
    const header = () => within(table()).queryByRole("columnheader", { name: /밴률/ });
    const firstTerm = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
      await user.click(within(table()).getByRole("button", { name: `${name} 더 보기` }));
      const detail = table().querySelector(".isg-table__detail:not([hidden]) dl");
      return detail?.querySelector("dt")?.textContent;
    };

    it("밴률이 없는 응답(트로피 구간)이면 열도 펼친 항목도 없다", async () => {
      const user = userEvent.setup();
      useStatsApi({});
      renderScreen();
      expect(header()).toBeNull();
      expect(await firstTerm(user, "콜트")).not.toBe("밴률");
      expect(within(table()).queryByText("–")).toBeNull();
    });

    it("밴률이 있는 응답이면 픽률 뒤 열과 칸 글자, 펼친 행의 첫 항목이 밴률이다", async () => {
      const user = userEvent.setup();
      useStatsApi({ RANKED_MASTERS_PLUS: { body: STATS_MASTERS } });
      renderScreen();
      await pick(user, /티어 구간/, "마스터+");
      await waitFor(() => expect(rowNames()).toEqual(["콜트", "프랭크", "비비"]));
      const names = within(table()).getAllByRole("columnheader").map((h) => h.textContent?.trim());
      expect(names.indexOf("밴률")).toBe(names.indexOf("픽률") + 1);
      expect(within(table()).getByText("63.6%")).toBeInTheDocument();
      expect(await firstTerm(user, "콜트")).toBe("밴률");
    });

    it("역할로 걸러 행이 줄어도 밴률 열이 남는다", async () => {
      const user = userEvent.setup();
      useStatsApi({ RANKED_MASTERS_PLUS: { body: STATS_MASTERS } });
      renderScreen();
      await pick(user, /티어 구간/, "마스터+");
      await waitFor(() => expect(header()).not.toBeNull());
      await pick(user, /역할/, "탱커");
      expect(rowNames()).toEqual(["프랭크", "비비"]);
      expect(header()).not.toBeNull();
    });

    it("밴률로 정렬한 채 트로피 구간으로 바꾸면 티어 정렬로 보이고, 돌아오면 밴률 정렬이다", async () => {
      const user = userEvent.setup();
      useStatsApi({ RANKED_MASTERS_PLUS: { body: STATS_MASTERS }, TROPHY_2000_PLUS: { body: STATS_2000 } });
      renderScreen();
      await pick(user, /티어 구간/, "마스터+");
      await waitFor(() => expect(header()).not.toBeNull());
      await user.click(within(table()).getByRole("button", { name: "밴률" }));
      expect(header()).toHaveAttribute("aria-sort", "descending");
      expect(rowNames()).toEqual(["콜트", "비비", "프랭크"]);

      await pick(user, /티어 구간/, "트로피 2,000+");
      await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
      expect(header()).toBeNull();
      expect(within(table()).getByRole("columnheader", { name: /티어/ })).toHaveAttribute("aria-sort", "descending");

      await pick(user, /티어 구간/, "마스터+");
      await waitFor(() => expect(header()).toHaveAttribute("aria-sort", "descending"));
      expect(rowNames()).toEqual(["콜트", "비비", "프랭크"]);
    });
  });

  describe("옆 칸: 지난 패치보다 오른 · 내린 브롤러", () => {
    /** 기본 조건의 앞 패치 승률(%): 콜트 · 프랭크가 오르고 비비가 내렸다. 팸은 같다. */
    const PREVIOUS: PatchWinRates = { [COLT.id]: 53, [PAM.id]: 55.4, [FRANK.id]: 52.8, [BIBI.id]: 50.9 };
    /** 트로피 2,000+ 의 앞 패치: 비비가 오르고 콜트가 내렸다. */
    const PREVIOUS_2000 = stats(400000, [
      { b: BIBI, tier: "A", score: 60, win: 0.6, pick: 0.05, games: 40000 },
      { b: COLT, tier: "A", score: 60, win: 0.52, pick: 0.07, games: 35000 },
    ]);

    it("서버가 준 앞 패치 승률로 첫 그림에 두 카드가 있고 통계를 부르지 않는다", async () => {
      wideWindow();
      const calls = useStatsApi({});
      renderScreen({ previousWinRates: PREVIOUS });
      expect(sideTitles()).toEqual(SIDE_TITLES);
      expect(sideRows(SIDE_TITLES[0])).toEqual([
        ["콜트", "승률 53.0% → 55.8%", "+2.8%p", "2.8%p 올랐어요"],
        ["프랭크", "승률 52.8% → 55.1%", "+2.3%p", "2.3%p 올랐어요"],
      ]);
      expect(sideRows(SIDE_TITLES[1])).toEqual([["비비", "승률 50.9% → 47.8%", "−3.1%p", "3.1%p 내렸어요"]]);
      expect(within(side()).getByRole("link", { name: "콜트" })).toHaveAttribute("href", "/brawlers/16000001");
      await new Promise((r) => setTimeout(r, 50));
      expect(calls).toHaveLength(0);
    });

    it("한쪽에 견줄 브롤러가 없으면 그 카드만 없다", () => {
      useStatsApi({});
      renderScreen({ previousWinRates: { [COLT.id]: 53 } });
      expect(sideTitles()).toEqual([SIDE_TITLES[0]]);
    });

    it("서버가 앞 패치를 받지 못했으면 카드 없이 표만 있고, 다시 받지 않는다", async () => {
      wideWindow();
      const calls = useStatsApi({});
      renderScreen({ previousWinRates: null });
      expect(sideTitles()).toEqual([]);
      expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);
      await new Promise((r) => setTimeout(r, 50));
      expect(calls).toHaveLength(0);
    });

    it("역할 · 이름으로 걸러도(이름 0건까지) 카드는 그대로다", async () => {
      const user = userEvent.setup();
      useStatsApi({});
      renderScreen({ previousWinRates: PREVIOUS });
      const before = SIDE_TITLES.map(sideRows);
      await pick(user, /역할/, "서포터");
      expect(rowNames()).toEqual(["팸"]);
      expect(SIDE_TITLES.map(sideRows)).toEqual(before);
      await user.type(screen.getByRole("searchbox", { name: "브롤러 이름 검색" }), "가나다");
      expect(screen.queryByRole("table")).toBeNull();
      expect(SIDE_TITLES.map(sideRows)).toEqual(before);
    });

    it("티어를 바꾸면 그 티어의 앞 패치도 받고, 늦은 쪽이 올 때까지 앞 표와 앞 카드를 둔 채 한 번에 바꾼다", async () => {
      wideWindow();
      const user = userEvent.setup();
      const calls = useStatsApi({
        "TROPHY_2000_PLUS@2026-11-11": { body: STATS_2000 },
        "TROPHY_2000_PLUS@2026-11-03": { body: PREVIOUS_2000, wait: 200 },
      });
      const { queryClient } = renderScreen({ previousWinRates: PREVIOUS });
      const before = SIDE_TITLES.map(sideRows);

      await pick(user, /티어 구간/, "트로피 2,000+");
      // 표의 새 값은 왔지만 앞 패치가 아직이다
      await waitFor(() => expect(queryClient.getQueryCache().getAll().filter((q) => q.state.status === "success")).toHaveLength(1));
      expect(table()).toHaveAttribute("aria-busy", "true");
      expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);
      expect(SIDE_TITLES.map(sideRows)).toEqual(before);

      await waitFor(() => expect(table()).not.toHaveAttribute("aria-busy"));
      expect(rowNames()).toEqual(["비비", "콜트"]);
      expect(sideRows(SIDE_TITLES[0])).toEqual([["비비", "승률 60.0% → 61.1%", "+1.1%p", "1.1%p 올랐어요"]]);
      expect(sideRows(SIDE_TITLES[1])).toEqual([["콜트", "승률 52.0% → 50.1%", "−1.9%p", "1.9%p 내렸어요"]]);
      expect(calls.map((c) => c.get("patchDate")).sort()).toEqual(["2026-11-03", "2026-11-11"]);
    });

    it("앞 패치 요청이 실패하면 카드만 없고 표는 새 조건으로 바뀐다", async () => {
      wideWindow();
      const user = userEvent.setup();
      useStatsApi({ "TROPHY_2000_PLUS@2026-11-11": { body: STATS_2000 }, "TROPHY_2000_PLUS@2026-11-03": { status: 500, wait: 50 } });
      renderScreen({ previousWinRates: PREVIOUS });
      await pick(user, /티어 구간/, "트로피 2,000+");
      await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
      expect(table()).not.toHaveAttribute("aria-busy");
      expect(sideTitles()).toEqual([]);
      expect(screen.queryByText("통계를 불러오지 못했어요")).toBeNull();
    });

    it("가장 오래된 패치를 고르면 견줄 앞 패치가 없어 카드가 없고 그 패치만 받는다", async () => {
      wideWindow();
      const user = userEvent.setup();
      const calls = useStatsApi({ TROPHY_1000_PLUS: { body: STATS_LEGENDARY } });
      renderScreen({ previousWinRates: PREVIOUS });
      await pick(user, /패치/, "11월 3일 패치");
      await waitFor(() => expect(rowNames()).toEqual(["팸"]));
      expect(sideTitles()).toEqual([]);
      expect(calls.map((c) => c.get("patchDate"))).toEqual(["2026-11-03"]);
    });

    it("표가 실패하면 카드도 없고, 다시 시도가 성공하면 함께 돌아온다", async () => {
      wideWindow();
      const user = userEvent.setup();
      const replies: Record<string, StatsReply> = {
        "TROPHY_2000_PLUS@2026-11-11": { status: 500 },
        "TROPHY_2000_PLUS@2026-11-03": { body: PREVIOUS_2000 },
      };
      useStatsApi(replies);
      renderScreen({ previousWinRates: PREVIOUS });
      await pick(user, /티어 구간/, "트로피 2,000+");
      expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
      expect(sideTitles()).toEqual([]);

      replies["TROPHY_2000_PLUS@2026-11-11"] = { body: STATS_2000 };
      await user.click(screen.getByRole("button", { name: "다시 시도" }));
      await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
      expect(sideTitles()).toEqual(SIDE_TITLES);
    });

    it("옆 칸이 없는 폭(1200 미만)에서는 앞 패치를 받지 않는다", async () => {
      const user = userEvent.setup();
      const calls = useStatsApi({ TROPHY_2000_PLUS: { body: STATS_2000 } });
      renderScreen({ previousWinRates: PREVIOUS });
      await pick(user, /티어 구간/, "트로피 2,000+");
      await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
      expect(calls.map((c) => c.get("patchDate"))).toEqual(["2026-11-11"]);
    });
  });

  it("행을 처음 펼칠 때 상대 통계를 한 번 받아 어려운 상대 셋을 보이고, 다시 펼쳐도 다시 받지 않는다", async () => {
    const user = userEvent.setup();
    useStatsApi({});
    const enemyCalls: URLSearchParams[] = [];
    server.use(
      http.get("*/v1/statistics/brawler/enemy/result", ({ request }) => {
        enemyCalls.push(new URL(request.url).searchParams);
        const item = (e: BrawlerResponse, winRate: number, battleCount = 2500) => ({ brawler: COLT, enemyBrawler: e, battleCount, pickRate: 0.01, winRate });
        // 전투 2,000 미만(팸)은 상세와 같은 하한으로 거른다.
        return HttpResponse.json({
          content: [item(PAM, 0.3, 1999), item(BULL, 0.41), item(FRANK, 0.43), item(BIBI, 0.45), item(PAM, 0.47)],
        });
      }),
    );
    renderScreen();

    expect(enemyCalls).toHaveLength(0);
    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const detail = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    await waitFor(() =>
      expect(within(detail).getAllByRole("link").map((a) => a.textContent)).toEqual(["불", "프랭크", "비비"]),
    );
    expect(within(detail).getByRole("link", { name: "불" })).toHaveAttribute("href", "/brawlers/16000002");
    expect(within(detail).getByText("상대하기 어려운 브롤러")).toBeInTheDocument();
    expect(within(detail).getByText("120,640")).toBeInTheDocument();
    expect(enemyCalls).toHaveLength(1);
    expect(Object.fromEntries(enemyCalls[0])).toEqual({
      brawlerId: "16000001",
      tierRange: "TROPHY_1000_PLUS",
      patchDate: "2026-11-11",
    });

    await user.click(toggle);
    expect(detail).not.toBeVisible();
    await user.click(toggle);
    await new Promise((r) => setTimeout(r, 50));
    expect(enemyCalls).toHaveLength(1);
  });

  it("펼친 행의 상대 통계가 실패하면 [다시 시도] 로 다시 받는다", async () => {
    const user = userEvent.setup();
    useStatsApi({});
    let calls = 0;
    server.use(
      http.get("*/v1/statistics/brawler/enemy/result", () => {
        calls += 1;
        if (calls === 1) return new HttpResponse(null, { status: 400 });
        return HttpResponse.json({
          content: [BULL, FRANK, BIBI].map((e) => ({ brawler: COLT, enemyBrawler: e, battleCount: 2500, pickRate: 0.01, winRate: 0.4 })),
        });
      }),
    );
    renderScreen();

    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    await user.click(toggle);
    const detail = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    await user.click(await within(detail).findByRole("button", { name: "다시 시도" }));
    await waitFor(() =>
      expect(within(detail).getAllByRole("link").map((a) => a.textContent)).toEqual(["불", "프랭크", "비비"]),
    );
    expect(calls).toBe(2);
  });

  it("펼친 행은 조건을 바꾸면 앞 조건의 상대를 두지 않고 새 조건 값이 올 때까지 받는 중이다", async () => {
    const user = userEvent.setup();
    useStatsApi({ TROPHY_2000_PLUS: { body: STATS_2000 } });
    const item = (e: BrawlerResponse) => ({ brawler: COLT, enemyBrawler: e, battleCount: 2500, pickRate: 0.01, winRate: 0.4 });
    server.use(
      http.get("*/v1/statistics/brawler/enemy/result", async ({ request }) => {
        const tier = new URL(request.url).searchParams.get("tierRange");
        if (tier === "TROPHY_2000_PLUS") {
          await delay(300);
          return HttpResponse.json({ content: [item(PAM), item(BIBI), item(FRANK)] });
        }
        return HttpResponse.json({ content: [item(BULL), item(FRANK), item(BIBI)] });
      }),
    );
    renderScreen();

    const toggle = screen.getByRole("button", { name: "콜트 더 보기" });
    await user.click(toggle);
    const detail = () => document.getElementById(toggle.getAttribute("aria-controls")!)!;
    const pins = () => within(detail()).queryAllByRole("link").map((a) => a.textContent);
    await waitFor(() => expect(pins()).toEqual(["불", "프랭크", "비비"]));

    await pick(user, /티어 구간/, "트로피 2,000+");
    // 표는 새 행으로 바뀌고(콜트 행은 남는다), 펼친 행의 상대는 새 조건 응답 전까지 비어 있다
    await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
    expect(pins()).toEqual([]);
    expect(detail().querySelector('[aria-busy="true"]')).not.toBeNull();

    await waitFor(() => expect(pins()).toEqual(["팸", "비비", "프랭크"]));
    expect(detail().querySelector('[aria-busy="true"]')).toBeNull();
  });

  it("상대가 없으면 펼친 행에 '데이터가 부족해요'", async () => {
    const user = userEvent.setup();
    useStatsApi({});
    server.use(http.get("*/v1/statistics/brawler/enemy/result", () => HttpResponse.json({ content: [] })));
    renderScreen();
    const toggle = screen.getByRole("button", { name: "팸 더 보기" });
    await user.click(toggle);
    const detail = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(await within(detail).findByText("데이터가 부족해요")).toBeInTheDocument();
  });

  it("이름으로 0건이면 그 이름 문구와 [검색어 지우기]", async () => {
    const user = userEvent.setup();
    useStatsApi({});
    renderScreen();
    await user.type(screen.getByRole("searchbox", { name: "브롤러 이름 검색" }), "가나다");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("‘가나다’와 일치하는 브롤러가 없어요")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "검색어 지우기" }));
    expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);
    expect(window.location.search).toBe("");
    // 누른 버튼이 사라져도 포커스가 문서 처음으로 빠지지 않는다
    expect(screen.getByRole("searchbox", { name: "브롤러 이름 검색" })).toHaveFocus();
  });

  it("조건으로 0건이면 '해당 조건에 통계 데이터가 없어요' 와 [초기화]", async () => {
    const user = userEvent.setup();
    useStatsApi({ RANKED_MASTERS_PLUS: { body: stats(10, [{ b: COLT, tier: null, score: 0, win: 0.5, pick: 0.1, games: 3 }]) } });
    renderScreen();
    await pick(user, /역할/, "서포터");
    await pick(user, /티어 구간/, "마스터+");
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();

    await user.click(screen.getByRole("button", { name: "초기화" }));
    expect(rowNames()).toEqual(["콜트", "팸", "프랭크", "비비"]);
    expect(window.location.search).toBe("");
    // 손가락 화면에서 자판이 올라오지 않게 이름 칸이 아니라 첫 셀렉트로 포커스를 옮긴다
    expect(screen.getByRole("combobox", { name: /티어 구간/ })).toHaveFocus();
  });

  it("패치가 없으면 '통계를 준비하고 있어요' 만 두고 표 · 메타 줄 · [다시 시도]가 없고, 통계를 부르지 않는다", async () => {
    const calls = useStatsApi({});
    renderScreen({ patches: [] });
    expect(screen.getByText("통계를 준비하고 있어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(metaText()).toBeNull();
    expect(sideTitles()).toEqual([]);
    expect(screen.queryByRole("combobox", { name: /패치/ })).toBeNull();
    // 꺼진 쿼리(skipToken)는 refetch 를 듣지 않는다: 그 상태에서 다시 시도 버튼을 그리지 않는다.
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);
  });

  it("기본 조건인데 티어 있는 브롤러가 없으면(새 패치 첫날) '통계를 준비하고 있어요' 만 둔다", () => {
    useStatsApi({});
    const untiered = stats(40, [
      { b: COLT, tier: null, score: 0, win: 0.5, pick: 0.1, games: 20 },
      { b: PAM, tier: null, score: 0, win: 0.5, pick: 0.1, games: 20 },
    ]);
    renderWithProviders(
      <BrawlersScreen
        brawlers={BRAWLERS}
        patches={PATCHES}
        stats={toBrawlerResultStats(untiered as Parameters<typeof toBrawlerResultStats>[0])}
        previousWinRates={{ [COLT.id]: 53 }}
        renderedAt={Date.now()}
      />,
    );
    expect(screen.getByText("통계를 준비하고 있어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(metaText()).toBeNull();
    expect(sideTitles()).toEqual([]);
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
  });

  it("받기에 실패하면 '통계를 불러오지 못했어요' 와 [다시 시도]", async () => {
    const user = userEvent.setup();
    let fail = true;
    let hits = 0;
    server.use(
      http.get("*/v1/statistics/brawler/result", async () => {
        hits += 1;
        if (fail) return new HttpResponse(null, { status: 500 });
        await delay(100);
        return HttpResponse.json(STATS_2000);
      }),
    );
    renderScreen();
    await pick(user, /티어 구간/, "트로피 2,000+");
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();

    fail = false;
    const failedHits = hits;
    const retry = screen.getByRole("button", { name: "다시 시도" });
    expect(retry).not.toHaveAttribute("aria-busy");
    await user.click(retry);
    // 다시 받는 동안 진행 중이고, 다시 눌러도 요청이 겹치지 않는다
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    await user.click(retry);
    await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
    expect(hits).toBe(failedHits + 1);
    // 누른 단추가 사라져도 포커스가 문서 처음으로 빠지지 않고 절의 제목으로 간다
    expect(screen.getByRole("heading", { name: "브롤러" })).toHaveFocus();
  });

  it("[다시 시도] 를 누른 뒤 받는 동안 다른 곳으로 옮긴 포커스는 성공 뒤에도 그대로다", async () => {
    const user = userEvent.setup();
    let fail = true;
    server.use(
      http.get("*/v1/statistics/brawler/result", async () => {
        if (fail) return new HttpResponse(null, { status: 500 });
        await delay(150);
        return HttpResponse.json(STATS_2000);
      }),
    );
    renderScreen();
    await pick(user, /티어 구간/, "트로피 2,000+");
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    const field = screen.getByRole("searchbox", { name: "브롤러 이름 검색" });
    await user.click(field);
    await waitFor(() => expect(rowNames()).toEqual(["비비", "콜트"]));
    expect(field).toHaveFocus();
  });

  it("주소에 조건이 있으면 마운트 뒤 그 조건으로 받는다", async () => {
    window.history.replaceState(null, "", "/brawlers?tier=TROPHY_2000_PLUS&role=TANK");
    useStatsApi({ TROPHY_2000_PLUS: { body: STATS_2000 } });
    renderScreen();
    await waitFor(() => expect(rowNames()).toEqual(["비비"]));
    expect(screen.getByRole("combobox", { name: /티어 구간/ })).toHaveTextContent("트로피 2,000+");
    expect(screen.getByRole("combobox", { name: /역할/ })).toHaveTextContent("탱커");
  });
});
