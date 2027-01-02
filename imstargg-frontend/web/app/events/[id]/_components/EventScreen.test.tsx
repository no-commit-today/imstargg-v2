import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import type { BattleEvent } from "@/domains/event/model";
import { toBrawlerRankStats, toBrawlerResultStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { RECENTS_KEY, readRecents } from "@/web/recentSearchStorage";
import { server } from "../../../../../shared/tests/setup/msw";
import { hydrateAt } from "../../../../tests/setup/hydrateAt";
import { fakeRouter, renderWithRouter, RouterProvider } from "../../../../tests/setup/nextRouter";
import type { EventPageData } from "../_lib/loadEventPage";
import { EventScreen } from "./EventScreen";
import type { EventModeKey } from "@/domains/event/modeKey";

const MIN = 60_000;
const HOUR = 60 * MIN;

function dto(id: number, ko: string, role: BrawlerResponse["role"], rarity: BrawlerResponse["rarity"] = "EPIC"): BrawlerResponse {
  return { id, name: { ko, en: ko }, rarity, role, portraitImageUrl: `https://cdn.test/portrait/${id}.webp`, pinImageUrl: null };
}
const FROG = dto(16000111, "선더 프로그", "ARTILLERY", "LEGENDARY");
const VINS = dto(16000105, "빈스", "DAMAGE_DEALER", "MYTHIC");
const COLT = dto(16000001, "콜트", "DAMAGE_DEALER", "RARE");
const SHELLY = dto(16000000, "쉘리", "DAMAGE_DEALER", "STARTING_BRAWLER");
const BULL = dto(16000002, "불", "TANK", "RARE");

type Item = { b: BrawlerResponse; tier: string | null; score: number; win: number; pick: number; games: number; ban?: number | null };
const result = (total: number, items: Item[]) => ({
  totalBattleCount: total,
  items: items.map((i) => ({
    brawler: i.b,
    battleCount: i.games,
    pickRate: i.pick,
    winRate: i.win,
    starPlayerRate: 0.1,
    tierScore: i.score,
    tier: i.tier,
    banRate: i.ban ?? null,
  })),
});

/** 기본 조건(트로피 1,000+ · 최신 패치): 이벤트 · 전체 */
const EVENT_A = result(290962, [
  { b: FROG, tier: "S", score: 95, win: 0.716, pick: 0.053, games: 15349 },
  { b: COLT, tier: null, score: 0, win: 0.9, pick: 0.001, games: 120 },
  { b: VINS, tier: "S", score: 90, win: 0.664, pick: 0.036, games: 10431 },
]);
const OVERALL_A = result(12381058, [
  { b: VINS, tier: "S", score: 90, win: 0.62, pick: 0.03, games: 300000 },
  { b: FROG, tier: "S", score: 92, win: 0.676, pick: 0.04, games: 500000 },
]);
/** 트로피 2,000+: 다른 조건끼리 이으면 −7.6%p(B − A) 나 +21.6%p(A − B)가 된다. */
const EVENT_B = result(50000, [{ b: FROG, tier: "A", score: 70, win: 0.6, pick: 0.05, games: 3000 }]);
/** 마스터+: 이벤트에 밴률이 있다 */
const EVENT_M = result(22357, [
  { b: FROG, tier: "S", score: 95, win: 0.56, pick: 0.051, games: 1134, ban: 0.676 },
  { b: VINS, tier: "B", score: 40, win: 0.503, pick: 0.21, games: 4705, ban: 0.629 },
]);
const OVERALL_M = result(258872, [
  { b: FROG, tier: "S", score: 90, win: 0.55, pick: 0.05, games: 20000, ban: 0.62 },
  { b: VINS, tier: "A", score: 60, win: 0.51, pick: 0.19, games: 50000, ban: 0.636 },
]);
const OVERALL_B = result(900000, [{ b: FROG, tier: "A", score: 70, win: 0.5, pick: 0.05, games: 90000 }]);

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
];

const COLOR: Partial<Record<number, EventModeKey>> = { 5: "brawl-ball", 6: "showdown", 31: "clean-out" };
const mode = (id: number, name: string, resultType: "RESULT" | "RANK" | null) => ({ id, name, iconImageUrl: `https://cdn.test/mode/${id}.webp`, resultType, colorKey: COLOR[id] ?? null });
const BALL_EVENT: BattleEvent = { id: 15001330, mode: mode(5, "브롤볼", "RESULT"), mapName: "인기 급증", mapImageUrl: "https://cdn.test/map/15001330.webp" };
const SOLO_EVENT: BattleEvent = { id: 15000959, mode: mode(6, "솔로 쇼다운", "RANK"), mapName: "플라잉 판타지", mapImageUrl: null };
const WIPEOUT_EVENT: BattleEvent = { id: 15000920, mode: mode(31, "5대5 클린 아웃", null), mapName: "대형 전투 분지", mapImageUrl: null };

function resultData(over: Partial<EventPageData> = {}, stats?: Partial<{ event: unknown; overall: unknown; patches: StatsPatch[] }>): EventPageData {
  const now = Date.now();
  return {
    event: BALL_EVENT,
    endTime: new Date(now + 8 * HOUR + 48 * MIN + 30_000).toISOString(),
    renderedAt: now,
    ranked: false,
    stats: {
      type: "result",
      patches: stats?.patches ?? PATCHES,
      event: stats && "event" in stats ? (stats.event as never) : toBrawlerResultStats(EVENT_A as never),
      overall: stats && "overall" in stats ? (stats.overall as never) : toBrawlerResultStats(OVERALL_A as never),
    },
    ...over,
  };
}

const RANK_A = [
  { brawler: BULL, totalBattleCount: 28770, averageRank: 3.1 },
  { brawler: SHELLY, totalBattleCount: 41208, averageRank: 2.8 },
];
const RANK_B = [{ brawler: BULL, totalBattleCount: 900, averageRank: 2.2 }];

function rankData(): EventPageData {
  return {
    event: SOLO_EVENT,
    endTime: null,
    renderedAt: Date.now(),
    ranked: false,
    stats: { type: "rank", patches: PATCHES, rank: RANK_A.map((r) => toBrawlerRankStats(r as never)) },
  };
}

type Reply = { body?: unknown; status?: number; wait?: number };

/** 통계 요청을 모두 센다. 1인 통계는 (이벤트 있음/없음, tierRange)마다, 순위형은 tierRange 마다 응답을 고른다. */
function useStatsApi(replies: { event?: Record<string, Reply>; overall?: Record<string, Reply>; rank?: Record<string, Reply> } = {}) {
  const calls: URL[] = [];
  const answer = async (reply: Reply | undefined) => {
    const r = reply ?? { status: 404 };
    if (r.wait) await delay(r.wait);
    return r.status ? new HttpResponse(null, { status: r.status }) : HttpResponse.json(r.body as never);
  };
  server.use(
    http.get("*/v1/statistics/*", ({ request }) => {
      const url = new URL(request.url);
      calls.push(url);
      const tier = url.searchParams.get("tierRange") ?? "";
      if (url.pathname.endsWith("/brawler/rank")) return answer(replies.rank?.[tier]);
      if (url.pathname.endsWith("/brawler/result"))
        return answer(url.searchParams.has("eventId") ? replies.event?.[tier] : replies.overall?.[tier]);
      return new HttpResponse(null, { status: 404 });
    }),
  );
  return calls;
}

const table = () => screen.getByRole("table", { name: "이벤트 통계" });
/** 머리(이름은 맵 이름). */
const hero = (map = "인기 급증") => screen.getByRole("region", { name: map });
/** 머리의 '평소보다 승률이 높은 브롤러': [이름, 값]. 묶음이 없으면 null. */
const heroBrawlers = () => {
  const title = screen.queryByRole("heading", { level: 2, name: "평소보다 승률이 높은 브롤러" });
  if (title === null) return null;
  return within(title.parentElement!)
    .getAllByRole("link")
    .map((a) => [a.querySelector(".isg-maphero__pick-name")?.textContent, a.querySelector("strong")?.textContent]);
};
const rowNames = () => Array.from(table().querySelectorAll(".isg-table__link")).map((a) => a.getAttribute("aria-label"));
const firstRow = () => table().querySelector<HTMLElement>("tbody tr.isg-table__row")!;

async function chooseTier(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole("combobox", { name: /티어 구간/ }));
  await user.click(await screen.findByRole("option", { name: label }));
}

beforeEach(() => {
  window.history.replaceState(null, "", "/events/15001330");
  window.localStorage.clear();
});

// ISR 쪽은 만든 뒤 오래 남는다: '최근 업데이트: n분 전' 이 만든 시각에 굳지 않고 수화 뒤 지금 시각으로 바뀌고,
// 서버 값의 나이(initialDataUpdatedAt = renderedAt)가 오래됐으면 마운트에 다시 받는다.
describe("EventScreen — 최근 업데이트(ISR)", () => {
  const last = Date.parse(PATCHES[0].lastBattleAt);
  const serverAt = last + 5 * MIN;

  it.each([
    ["결과형", () => resultData({ renderedAt: serverAt, endTime: null }), "290,962전투 · 최근 업데이트: 2시간 전"],
    ["순위형", () => ({ ...rankData(), renderedAt: serverAt }), "최근 업데이트: 2시간 전"],
  ] as const)("%s: 오래된 ISR HTML 을 수화하면 '최근 업데이트' 가 지금 기준으로 바뀐다(수화 어긋남 없이)", async (_kind, data, text) => {
    useStatsApi({
      event: { TROPHY_1000_PLUS: { body: EVENT_A } },
      overall: { TROPHY_1000_PLUS: { body: OVERALL_A } },
      rank: { TROPHY_1000_PLUS: { body: { content: RANK_A } } },
    });
    const { container, serverHtml, errors } = await hydrateAt(
      () => (
        <RouterProvider router={fakeRouter()} pathname="/events/15001330">
          <EventScreen {...data()} />
        </RouterProvider>
      ),
      serverAt,
      last + 2 * HOUR,
    );
    expect(serverHtml).toMatch(/최근 업데이트: <\/span>(<!-- -->)?5분 전/);
    expect(container).toHaveTextContent(text);
    expect(errors).toEqual([]);
  });

  it("결과형: 서버 값이 오래됐으면 이벤트 · 전체 1인 통계를 마운트에 한 번씩 다시 받는다", async () => {
    const calls = useStatsApi({ event: { TROPHY_1000_PLUS: { body: EVENT_A } }, overall: { TROPHY_1000_PLUS: { body: OVERALL_A } } });
    renderWithRouter(<EventScreen {...resultData({ renderedAt: Date.now() - 10 * MIN })} />, { pathname: "/events/15001330" });
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls.map((u) => u.searchParams.has("eventId")).sort()).toEqual([false, true]);
  });

  it("순위형: 서버 값이 오래됐으면 순위형 통계를 마운트에 한 번 다시 받는다", async () => {
    const calls = useStatsApi({ rank: { TROPHY_1000_PLUS: { body: { content: RANK_A } } } });
    renderWithRouter(<EventScreen {...rankData()} renderedAt={Date.now() - 10 * MIN} />, { pathname: "/events/15000959" });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].pathname).toMatch(/\/brawler\/rank$/);
  });
});

describe("EventScreen — 결과형", () => {
  it("첫 렌더: 경로 · 머리 · 티어 있는 행 · 첫 행 역할과 승률과 전체 대비, 통계를 다시 받지 않는다", async () => {
    const calls = useStatsApi();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });

    const crumbs = screen.getByRole("navigation", { name: "경로" });
    expect(within(crumbs).getByRole("link", { name: "이벤트" })).toHaveAttribute("href", "/events");
    expect(within(crumbs).getByText("인기 급증")).toHaveAttribute("aria-current", "page");
    expect(crumbs).toHaveClass("max-md:hidden");

    expect(within(hero()).getByRole("heading", { level: 1, name: "인기 급증" })).toBeInTheDocument();
    expect(hero()).toHaveAttribute("data-mode", "brawl-ball");
    expect(within(hero()).getByText("브롤볼")).toBeInTheDocument();
    expect(within(hero()).getByText("8시간 남음")).toHaveClass("isg-event__left");
    expect(hero()).toHaveTextContent("290,962전투 · 최근 업데이트: ");
    // 첫 화면의 큰 그림이라 먼저 받는다.
    const map = within(hero()).getByRole("img", { name: "인기 급증 맵" });
    expect(map).toHaveAttribute("src", "https://cdn.test/map/15001330.webp");
    expect(map).toHaveAttribute("loading", "eager");
    expect(map).toHaveAttribute("fetchpriority", "high");
    expect(screen.getByRole("heading", { level: 2, name: "이벤트 통계" })).toBeInTheDocument();
    expect(rowNames()).toEqual(["선더 프로그", "빈스"]);
    expect(within(firstRow()).getByText("71.6%")).toBeInTheDocument();
    expect(within(firstRow()).getByText("투척수")).toHaveClass("isg-table__role-name");
    const diff = within(firstRow()).getByText("+4.0%p");
    expect(diff).toHaveClass("isg-table__diff", "isg-table__diff--up", "isg-table__hint");
    expect(diff).toHaveAttribute("title", "전체 승률 67.6%");

    // 그리지 않는 것: 이벤트별 짝(함께하면 좋은 브롤러) 열 · 핀
    expect(screen.queryByText("함께하면 좋은 브롤러")).toBeNull();
    expect(table().querySelector(".isg-table__pin")).toBeNull();
    expect(table()).not.toHaveAttribute("aria-busy");

    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);
  });

  it("744 미만 펼친 행: 전체 대비 · 전체 승률 · 전투(짝 없음)", async () => {
    useStatsApi();
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });
    await user.click(screen.getByRole("button", { name: "선더 프로그 더 보기" }));
    const detail = table().querySelector<HTMLElement>("tr.isg-table__detail:not([hidden])")!;
    expect(within(detail).getAllByRole("term").map((t) => t.textContent)).toEqual(["전체 대비", "전체 승률", "전투"]);
    expect(within(detail).getAllByRole("definition").map((d) => d.textContent)).toEqual(["+4.0%p", "67.6%", "15,349"]);
    // 전체 승률을 따로 적으므로 마우스를 올리면 보이는 이름은 두지 않는다.
    const diff = within(detail).getByText("+4.0%p");
    expect(diff).toHaveClass("isg-table__diff--up");
    expect(diff).not.toHaveClass("isg-table__hint");
    expect(diff).not.toHaveAttribute("title");
  });

  it("전체 대비의 부호와 색: 내림은 down, 0 은 ±0.0%p 에 색이 없고, 전체 승률이 없으면 '기록 없음'", () => {
    useStatsApi();
    const event = result(1000, [
      { b: FROG, tier: "S", score: 95, win: 0.5, pick: 0.05, games: 400 },
      { b: VINS, tier: "A", score: 60, win: 0.5, pick: 0.05, games: 300 },
      { b: SHELLY, tier: "B", score: 40, win: 0.5, pick: 0.05, games: 300 },
    ]);
    const overall = result(9000, [
      { b: FROG, tier: "S", score: 95, win: 0.522, pick: 0.05, games: 4000 },
      { b: VINS, tier: "A", score: 60, win: 0.5, pick: 0.05, games: 3000 },
    ]);
    renderWithRouter(<EventScreen {...resultData({}, { event: toBrawlerResultStats(event as never), overall: toBrawlerResultStats(overall as never) })} />, {
      pathname: "/events/15001330",
    });
    const cell = (name: string) => within(table()).getByRole("link", { name }).closest("tr")!;
    const down = within(cell("선더 프로그")).getByText("−2.2%p");
    expect(down).toHaveClass("isg-table__diff--down");
    expect(down).not.toHaveClass("isg-table__diff--up");
    const same = within(cell("빈스")).getByText("±0.0%p");
    expect(same).toHaveClass("isg-table__diff");
    expect(same).not.toHaveClass("isg-table__diff--up");
    expect(same).not.toHaveClass("isg-table__diff--down");
    expect(within(cell("쉘리")).getByText("기록 없음")).toBeInTheDocument();
    // 오른 브롤러가 하나도 없으면 머리에도 묶음이 없다.
    expect(heroBrawlers()).toBeNull();
  });

  it("밴률: 이벤트 통계에 값이 없으면 모든 이벤트 통계에 있어도 열이 없다", () => {
    useStatsApi();
    renderWithRouter(<EventScreen {...resultData({}, { overall: toBrawlerResultStats(OVERALL_M as never) })} />, { pathname: "/events/15001330" });
    expect(within(table()).queryByRole("columnheader", { name: /밴률/ })).toBeNull();
  });

  it("밴률: 이벤트 통계에 값이 있으면 픽률 뒤 · 전체 대비 앞 열이고, 744 미만 펼친 행의 첫 항목이다", async () => {
    useStatsApi({ event: { RANKED_MASTERS_PLUS: { body: EVENT_M } }, overall: { RANKED_MASTERS_PLUS: { body: OVERALL_M } } });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });
    await chooseTier(user, "마스터+");
    await waitFor(() => expect(within(table()).queryByRole("columnheader", { name: /밴률/ })).not.toBeNull());
    const heads = within(table()).getAllByRole("columnheader").map((h) => h.textContent?.trim()).filter(Boolean);
    expect(heads.slice(heads.indexOf("승률"), heads.indexOf("승률") + 5)).toEqual(["승률", "픽률", "밴률", "전체 대비", "전투"]);
    expect(within(firstRow()).getByText("67.6%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "선더 프로그 더 보기" }));
    const detail = table().querySelector<HTMLElement>("tr.isg-table__detail:not([hidden])")!;
    expect(within(detail).getAllByRole("term").map((t) => t.textContent)).toEqual(["밴률", "전체 대비", "전체 승률", "전투"]);
  });

  it("티어 전환: 두 통계를 같은 티어로 다시 받고, 받는 동안 앞 표에 aria-busy, 주소에 tier", async () => {
    const calls = useStatsApi({
      event: { TROPHY_2000_PLUS: { body: EVENT_B, wait: 100 } },
      overall: { TROPHY_2000_PLUS: { body: OVERALL_B, wait: 100 } },
    });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });

    await chooseTier(user, "트로피 2,000+");
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(rowNames()).toEqual(["선더 프로그", "빈스"]);

    await waitFor(() => expect(rowNames()).toEqual(["선더 프로그"]));
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(within(firstRow()).getByText("+10.0%p")).toBeInTheDocument();
    expect(hero()).toHaveTextContent("50,000전투 · 최근 업데이트: ");
    expect(window.location.search).toBe("?tier=TROPHY_2000_PLUS");
    expect(calls.map((u) => [u.searchParams.has("eventId"), u.searchParams.get("tierRange")]).sort()).toEqual([
      [false, "TROPHY_2000_PLUS"],
      [true, "TROPHY_2000_PLUS"],
    ]);
  });

  it.each([
    ["이벤트 통계가 먼저", { event: 0, overall: 300 }],
    ["전체 통계가 먼저", { event: 300, overall: 0 }],
  ])("%s 와도 다른 조건끼리 잇지 않는다(둘 다 올 때까지 앞 조건 짝 그대로)", async (_, wait) => {
    const calls = useStatsApi({
      event: { TROPHY_2000_PLUS: { body: EVENT_B, wait: wait.event } },
      overall: { TROPHY_2000_PLUS: { body: OVERALL_B, wait: wait.overall } },
    });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });

    await chooseTier(user, "트로피 2,000+");
    await waitFor(() => expect(calls).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 120));
    expect(table()).toHaveAttribute("aria-busy", "true");
    expect(within(firstRow()).getByText("71.6%")).toBeInTheDocument();
    expect(within(firstRow()).getByText("+4.0%p")).toBeInTheDocument();
    expect(heroBrawlers()).toEqual([["빈스", "+4.4%p"], ["선더 프로그", "+4.0%p"]]);
    expect(screen.queryByText("−7.6%p")).toBeNull();
    expect(screen.queryByText("+21.6%p")).toBeNull();

    expect(await within(table()).findByText("+10.0%p")).toBeInTheDocument();
    expect(heroBrawlers()).toEqual([["선더 프로그", "+10.0%p"]]);
    expect(screen.queryByText("−7.6%p")).toBeNull();
    expect(screen.queryByText("+21.6%p")).toBeNull();
  });

  it("앞 값 없이 실패하면 '통계를 불러오지 못했어요' + 다시 시도", async () => {
    let fail = true;
    let hits = 0;
    server.use(
      http.get("*/v1/statistics/brawler/result", async ({ request }) => {
        hits += 1;
        if (fail) return new HttpResponse(null, { status: 500 });
        await delay(100);
        return HttpResponse.json(new URL(request.url).searchParams.has("eventId") ? EVENT_B : OVERALL_B);
      }),
    );
    window.history.replaceState(null, "", "/events/15001330?tier=TROPHY_2000_PLUS");
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });

    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    fail = false;
    const failedHits = hits;
    const retry = screen.getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    await user.click(retry);
    await waitFor(() => expect(rowNames()).toEqual(["선더 프로그"]));
    // 이벤트 · 전체 두 쿼리가 한 번씩만 다시 받는다
    expect(hits).toBe(failedHits + 2);
    // 누른 단추가 사라져도 포커스가 문서 처음으로 빠지지 않고 절의 제목으로 간다
    expect(screen.getByRole("heading", { name: "이벤트 통계" })).toHaveFocus();
  });

  it("다른 조건에서 0건이면 '해당 조건에 통계 데이터가 없어요' + 초기화: 기본 조건으로 돌아가고 포커스는 첫 셀렉트", async () => {
    useStatsApi({
      event: { TROPHY_3000_PLUS: { body: result(0, []) } },
      overall: { TROPHY_3000_PLUS: { body: result(0, []) } },
    });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });

    await chooseTier(user, "트로피 3,000+");
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();
    expect(hero()).not.toHaveTextContent("최근 업데이트");
    expect(heroBrawlers()).toBeNull();
    await user.click(screen.getByRole("button", { name: "초기화" }));
    await waitFor(() => expect(rowNames()).toEqual(["선더 프로그", "빈스"]));
    expect(window.location.search).toBe("");
    expect(screen.getByRole("combobox", { name: /티어 구간/ })).toHaveFocus();
  });

  it("앞 조건 결과가 0행이면 받는 동안 그 빈 화면이 아니라 받는 중이고, 확정되면 새 결과를 그린다", async () => {
    window.history.replaceState(null, "", "/events/15001330?tier=TROPHY_3000_PLUS");
    useStatsApi({
      event: {
        TROPHY_3000_PLUS: { body: result(0, []) },
        RANKED_LEGENDARY_PLUS: { body: result(0, []), wait: 150 },
        TROPHY_2000_PLUS: { body: EVENT_B, wait: 150 },
      },
      overall: {
        TROPHY_3000_PLUS: { body: result(0, []) },
        RANKED_LEGENDARY_PLUS: { body: result(0, []), wait: 150 },
        TROPHY_2000_PLUS: { body: OVERALL_B, wait: 150 },
      },
    });
    const user = userEvent.setup();
    const { container } = renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });
    const loading = () => container.querySelector(".isg-card[aria-busy='true']");
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();

    // 0행 → 0행: 받는 동안은 받는 중, 확정되면 빈 화면
    await chooseTier(user, "전설+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByText("해당 조건에 통계 데이터가 없어요")).toBeNull();
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();
    expect(loading()).toBeNull();

    // 0행 → 행 있음: 받는 동안은 받는 중, 확정되면 표
    await chooseTier(user, "트로피 2,000+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    await waitFor(() => expect(rowNames()).toEqual(["선더 프로그"]));
  });

  it("기본 조건인데 티어 있는 행이 없으면 '데이터가 부족해요'(되돌릴 것이 없어 초기화 없음)", () => {
    useStatsApi();
    renderWithRouter(<EventScreen {...resultData({}, { event: toBrawlerResultStats(result(150, [{ b: COLT, tier: null, score: 0, win: 0.5, pick: 0.01, games: 150 }]) as never) })} />, {
      pathname: "/events/15001330",
    });
    expect(screen.getByText("데이터가 부족해요")).toBeInTheDocument();
    expect(heroBrawlers()).toBeNull();
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("group", { name: "거르기" })).toBeInTheDocument();
  });

  it("패치가 없으면 '통계를 준비하고 있어요': 머리는 있고 통계 값 · 필터 없음", () => {
    useStatsApi();
    renderWithRouter(<EventScreen {...resultData({}, { patches: [], event: null, overall: null })} />, { pathname: "/events/15001330" });
    expect(screen.getByText("통계를 준비하고 있어요")).toBeInTheDocument();
    expect(within(hero()).getByRole("heading", { level: 1, name: "인기 급증" })).toBeInTheDocument();
    expect(heroBrawlers()).toBeNull();
    expect(screen.queryByRole("group", { name: "거르기" })).toBeNull();
    expect(screen.queryByText(/최근 업데이트/)).toBeNull();
  });

  it("지금 로테이션에 없는 맵은 남은 시간 칩이 없다", () => {
    useStatsApi();
    const { container } = renderWithRouter(<EventScreen {...resultData({ endTime: null })} />, { pathname: "/events/15001330" });
    expect(container.querySelector(".isg-event__left")).toBeNull();
  });

  it("최근 검색에 이 이벤트가 있으면 받은 값(맵 이름 · 모드 그림 · 모드 이름)으로 덮어쓰고, 없으면 더하지 않는다", async () => {
    useStatsApi();
    window.localStorage.setItem(
      RECENTS_KEY,
      JSON.stringify([{ type: "event", key: "15001330", name: "옛 이름", imageUrl: null, sub: null, addedAt: 1 }]),
    );
    const { unmount } = renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });
    await waitFor(() =>
      expect(readRecents()[0]).toMatchObject({ name: "인기 급증", imageUrl: "https://cdn.test/mode/5.webp", sub: "브롤볼" }),
    );
    unmount();

    window.localStorage.clear();
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });
    await new Promise((r) => setTimeout(r, 20));
    expect(readRecents()).toEqual([]);
  });
});

describe("EventScreen — 순위형", () => {
  it("평균 순위(오름차순) · 전투 열, 티어 · 전체 대비 · 펼침 없음, 머리에 전체 전투 수 · 브롤러 셋 없음", async () => {
    const calls = useStatsApi();
    renderWithRouter(<EventScreen {...rankData()} />, { pathname: "/events/15000959" });

    expect(rowNames()).toEqual(["쉘리", "불"]);
    expect(within(firstRow()).getByText("2.8위")).toBeInTheDocument();
    expect(within(firstRow()).getByText("41,208")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /평균 순위/ })).toHaveAttribute("aria-sort", "ascending");
    expect(screen.queryByRole("columnheader", { name: /티어/ })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: /전체 대비/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /더 보기$/ })).toBeNull();
    expect(within(firstRow()).getByText("대미지 딜러")).toHaveClass("isg-table__role-name");
    expect(hero("플라잉 판타지")).toHaveTextContent("최근 업데이트: ");
    expect(hero("플라잉 판타지")).not.toHaveTextContent(/\d전투/);
    expect(heroBrawlers()).toBeNull();

    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);
  });

  it("티어 전환: 순위형 통계를 같은 이벤트 · 티어로 다시 받는다", async () => {
    const calls = useStatsApi({ rank: { TROPHY_2000_PLUS: { body: { content: RANK_B } } } });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...rankData()} />, { pathname: "/events/15000959" });
    await chooseTier(user, "트로피 2,000+");
    await waitFor(() => expect(rowNames()).toEqual(["불"]));
    expect(within(firstRow()).getByText("2.2위")).toBeInTheDocument();
    expect(calls.map((u) => Object.fromEntries(u.searchParams))).toEqual([
      { eventId: "15000959", tierRange: "TROPHY_2000_PLUS", patchDate: "2026-11-11" },
    ]);
  });

  it("기본 조건인데 0행이면 '데이터가 부족해요'(서버가 전투 하한 미만을 모두 뺀 이벤트, 되돌릴 것이 없어 초기화 없음)", () => {
    renderWithRouter(<EventScreen {...rankData()} stats={{ type: "rank", patches: PATCHES, rank: [] }} />, { pathname: "/events/15000959" });
    expect(screen.getByText("데이터가 부족해요")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("group", { name: "거르기" })).toBeInTheDocument();
  });
});

describe("EventScreen — 순위형 다시 받는 중", () => {
  /** 순위형 통계: patchDate · tierRange 마다 응답을 고른다. */
  function useRankApi(replies: Record<string, Reply>) {
    const asked: string[] = [];
    server.use(
      http.get("*/v1/statistics/brawler/rank", async ({ request }) => {
        const sp = new URL(request.url).searchParams;
        const key = `${sp.get("patchDate")}:${sp.get("tierRange")}`;
        asked.push(key);
        const r = replies[key] ?? { status: 404 };
        if (r.wait) await delay(r.wait);
        return r.status ? new HttpResponse(null, { status: r.status }) : HttpResponse.json(r.body as never);
      }),
    );
    return asked;
  }

  it("패치를 바꾸면 받는 동안 표와 머리의 갱신 시각이 같은 앞 조건이고, 새 표와 함께 바뀐다", async () => {
    useRankApi({ "2026-11-03:TROPHY_1000_PLUS": { body: { content: RANK_B }, wait: 150 } });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...rankData()} />, { pathname: "/events/15000959" });
    const metaText = () => screen.getByText("최근 업데이트:").parentElement!.textContent;
    const before = metaText();

    await user.click(screen.getByRole("combobox", { name: /패치/ }));
    await user.click(await screen.findByRole("option", { name: "11월 3일 패치" }));
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(rowNames()).toEqual(["쉘리", "불"]);
    expect(metaText()).toBe(before);

    await waitFor(() => expect(rowNames()).toEqual(["불"]));
    expect(table()).not.toHaveAttribute("aria-busy");
    expect(metaText()).not.toBe(before);
  });

  it("앞 결과가 0행이면 받는 동안 '초기화' 빈 화면이 아니라 받는 중이고, 확정되면 새 결과를 그린다", async () => {
    window.history.replaceState(null, "", "/events/15000959?tier=TROPHY_2000_PLUS");
    useRankApi({
      "2026-11-11:TROPHY_2000_PLUS": { body: { content: [] } },
      "2026-11-11:RANKED_LEGENDARY_PLUS": { body: { content: [] }, wait: 150 },
      "2026-11-11:TROPHY_3000_PLUS": { body: { content: RANK_B }, wait: 150 },
    });
    const user = userEvent.setup();
    const { container } = renderWithRouter(<EventScreen {...rankData()} />, { pathname: "/events/15000959" });
    const loading = () => container.querySelector(".isg-card[aria-busy='true']");
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();

    await chooseTier(user, "전설+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    expect(await screen.findByText("해당 조건에 통계 데이터가 없어요")).toBeInTheDocument();
    expect(loading()).toBeNull();

    await chooseTier(user, "트로피 3,000+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByRole("button", { name: "초기화" })).toBeNull();
    await waitFor(() => expect(rowNames()).toEqual(["불"]));
  });
});

describe("EventScreen — 순위형 실패", () => {
  it("앞 값 없이 실패하면 오류 상태 + [다시 시도], 받는 동안 단추가 남아 진행 중이고 다시 눌러도 요청이 겹치지 않는다", async () => {
    let fail = true;
    let hits = 0;
    server.use(
      http.get("*/v1/statistics/brawler/rank", async () => {
        hits += 1;
        if (fail) return new HttpResponse(null, { status: 500 });
        await delay(100);
        return HttpResponse.json({ content: RANK_B });
      }),
    );
    window.history.replaceState(null, "", "/events/15000959?tier=TROPHY_2000_PLUS");
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...rankData()} />, { pathname: "/events/15000959" });
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    fail = false;
    const failedHits = hits;
    const retry = screen.getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    await user.click(retry);
    await waitFor(() => expect(rowNames()).toEqual(["불"]));
    expect(hits).toBe(failedHits + 1);
    expect(screen.getByRole("heading", { name: "이벤트 통계" })).toHaveFocus();
  });
});

describe("EventScreen — 통계 미지원 모드", () => {
  it("머리(통계 값 없음) · '이벤트 통계' · '이 모드는 통계를 제공하지 않아요'만, 필터 없음, 통계 요청 0", async () => {
    const calls = useStatsApi();
    renderWithRouter(
      <EventScreen event={WIPEOUT_EVENT} endTime={null} renderedAt={Date.now()} ranked={false} stats={{ type: "unsupported" }} />,
      { pathname: "/events/15000920" },
    );
    expect(hero("대형 전투 분지")).toHaveAttribute("data-mode", "clean-out");
    expect(heroBrawlers()).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "이벤트 통계" })).toBeInTheDocument();
    expect(screen.getByText("이 모드는 통계를 제공하지 않아요")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "거르기" })).toBeNull();
    expect(screen.queryByText(/최근 업데이트/)).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);
  });
});

describe("EventScreen — 평소보다 승률이 높은 브롤러", () => {
  const at = { pathname: "/events/15001330" };
  /** 이벤트 승률 − 전체 승률: 쉘리 +1.0 · 빈스 +4.4 · 콜트 +2.0 · 불 −1.0 · 선더 프로그 +4.0. */
  const five = (extra: Partial<Item> = {}) => {
    const make = (over: number[]) =>
      result(
        5000,
        [SHELLY, VINS, COLT, BULL, FROG].map((b, i) => ({ b, tier: "A", score: 60 - i, win: over[i], pick: 0.05, games: 1000, ...extra })),
      );
    return {
      event: toBrawlerResultStats(make([0.51, 0.544, 0.52, 0.49, 0.54]) as never),
      overall: toBrawlerResultStats(make([0.5, 0.5, 0.5, 0.5, 0.5]) as never),
    };
  };

  it("전체 대비가 큰 순서로 셋, 저마다 그 브롤러 상세 링크다. 표의 정렬을 바꿔도 그대로다", async () => {
    useStatsApi();
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData({}, five())} />, at);
    const want = [["빈스", "+4.4%p"], ["선더 프로그", "+4.0%p"], ["콜트", "+2.0%p"]];
    expect(heroBrawlers()).toEqual(want);
    expect(within(hero()).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/brawlers/16000105",
      "/brawlers/16000111",
      "/brawlers/16000001",
    ]);
    await user.click(screen.getByRole("button", { name: "승률" }));
    await user.click(screen.getByRole("button", { name: "승률" }));
    expect(rowNames()[0]).toBe("불");
    expect(heroBrawlers()).toEqual(want);
  });

  it("오른 브롤러가 셋이 안 되면 있는 만큼만", () => {
    useStatsApi();
    renderWithRouter(<EventScreen {...resultData()} />, at);
    expect(heroBrawlers()).toEqual([["빈스", "+4.4%p"], ["선더 프로그", "+4.0%p"]]);
  });

  it("첫 HTML 에 들어간다", async () => {
    useStatsApi({ event: { TROPHY_1000_PLUS: { body: EVENT_A } }, overall: { TROPHY_1000_PLUS: { body: OVERALL_A } } });
    const now = Date.now();
    const data = resultData({ renderedAt: now });
    const { serverHtml, errors } = await hydrateAt(
      () => (
        <RouterProvider router={fakeRouter()} {...at}>
          <EventScreen {...data} />
        </RouterProvider>
      ),
      now,
      now,
    );
    const best = serverHtml.slice(serverHtml.indexOf("평소보다 승률이 높은 브롤러"), serverHtml.indexOf("</section>"));
    expect(best).toMatch(/빈스[\s\S]*\+4\.4%p[\s\S]*선더 프로그[\s\S]*\+4\.0%p/);
    expect(errors).toEqual([]);
  });

  it("다시 받는 동안 앞의 셋과 전투 수가 남고, 새 값이 오면 표와 함께 바뀐다", async () => {
    useStatsApi({
      event: { TROPHY_2000_PLUS: { body: EVENT_B, wait: 100 } },
      overall: { TROPHY_2000_PLUS: { body: OVERALL_B, wait: 100 } },
    });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, at);
    await chooseTier(user, "트로피 2,000+");
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    expect(heroBrawlers()).toEqual([["빈스", "+4.4%p"], ["선더 프로그", "+4.0%p"]]);
    expect(hero()).toHaveTextContent("290,962전투");

    await waitFor(() => expect(table()).not.toHaveAttribute("aria-busy"));
    expect(rowNames()).toEqual(["선더 프로그"]);
    expect(heroBrawlers()).toEqual([["선더 프로그", "+10.0%p"]]);
    expect(hero()).toHaveTextContent("50,000전투");
  });

  it("처음 받는 중 · 실패에는 없다(다른 조건의 값을 남기지 않는다)", async () => {
    window.history.replaceState(null, "", "/events/15001330?tier=TROPHY_2000_PLUS");
    useStatsApi({
      event: { TROPHY_2000_PLUS: { status: 404, wait: 100 } },
      overall: { TROPHY_2000_PLUS: { status: 404, wait: 100 } },
    });
    const { container } = renderWithRouter(<EventScreen {...resultData()} />, at);
    await waitFor(() => expect(container.querySelector(".isg-card[aria-busy='true']")).not.toBeNull());
    expect(heroBrawlers()).toBeNull();
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    expect(heroBrawlers()).toBeNull();
    expect(hero()).not.toHaveTextContent(/\d전투/);
  });

  it("보고 있던 조건에서 다른 조건으로 바꿔 실패해도 앞 조건의 셋을 남기지 않는다", async () => {
    useStatsApi({ event: { TROPHY_2000_PLUS: { status: 404 } }, overall: { TROPHY_2000_PLUS: { status: 404 } } });
    const user = userEvent.setup();
    renderWithRouter(<EventScreen {...resultData()} />, at);
    await chooseTier(user, "트로피 2,000+");
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    expect(heroBrawlers()).toBeNull();
    expect(hero()).not.toHaveTextContent(/\d전투/);
  });
});

describe("EventScreen — 머리의 맵", () => {
  it("맵 그림이 없으면 그 자리에 모드 아이콘, 색을 정하지 않은 모드는 data-mode 없이 회색 면", () => {
    const basket: BattleEvent = { id: 15000387, mode: mode(22, "바스켓 브롤", "RESULT"), mapName: "역전", mapImageUrl: null };
    renderWithRouter(<EventScreen {...resultData({ event: basket })} />, { pathname: "/events/15000387" });
    expect(hero("역전")).toHaveClass("isg-maphero", "isg-mode");
    expect(hero("역전")).not.toHaveAttribute("data-mode");
    const icon = hero("역전").querySelector(".isg-maphero__map > img")!;
    expect(icon).toHaveClass("isg-maphero__icon");
    expect(icon).toHaveAttribute("src", "https://cdn.test/mode/22.webp");
    expect(icon).toHaveAttribute("alt", "");
  });

  it("맵 그림이 깨지면 img 를 빼고 색 면만 남긴다", () => {
    renderWithRouter(<EventScreen {...resultData()} />, { pathname: "/events/15001330" });
    fireEvent.error(within(hero()).getByRole("img", { name: "인기 급증 맵" }));
    expect(within(hero()).queryByRole("img", { name: "인기 급증 맵" })).toBeNull();
    expect(hero().querySelector(".isg-maphero__map")).not.toBeNull();
  });
});

describe("EventScreen — 상태 칩", () => {
  const chipList = (c: HTMLElement) => c.querySelector('section[aria-labelledby="map-title"] ul');
  const chips = (c: HTMLElement) => Array.from(chipList(c)?.querySelectorAll("li") ?? []).map((li) => li.textContent);
  const srcs = (c: HTMLElement) => Array.from(chipList(c)?.querySelectorAll("img.isg-tag__img") ?? []).map((i) => i.getAttribute("src"));
  const at = { pathname: "/events/15001330" };

  it("로테이션 · 경쟁전 맵이면 칩 둘: '현재 진행 중'(트로피) → '경쟁전 맵'(경쟁전 상징)", () => {
    const { container } = renderWithRouter(<EventScreen {...resultData({ ranked: true })} />, at);
    expect(chips(container)).toEqual(["현재 진행 중", "경쟁전 맵"]);
    expect(srcs(container)).toEqual(["/assets/icon_trophy.webp", "/assets/icon_ranked_front.png"]);
    expect(chipList(container)?.querySelectorAll("span.isg-tag")).toHaveLength(2);
  });

  it("칩 묶음은 role=list 를 단다(list-style 을 지운 ul 은 Safari VoiceOver 가 목록으로 읽지 않는다)", () => {
    const { container } = renderWithRouter(<EventScreen {...resultData({ ranked: true })} />, at);
    expect(chipList(container)).toHaveAttribute("role", "list");
  });

  it("오래된 ISR HTML 을 로테이션이 끝난 뒤 수화하면 '현재 진행 중'이 남은 시간 칩과 함께 빠진다(수화 어긋남 없이)", async () => {
    useStatsApi({ event: { TROPHY_1000_PLUS: { body: EVENT_A } }, overall: { TROPHY_1000_PLUS: { body: OVERALL_A } } });
    const serverAt = Date.now();
    const data = resultData({ renderedAt: serverAt, endTime: new Date(serverAt + HOUR).toISOString(), ranked: true });
    const { container, serverHtml, errors } = await hydrateAt(
      () => (
        <RouterProvider router={fakeRouter()} pathname="/events/15001330">
          <EventScreen {...data} />
        </RouterProvider>
      ),
      serverAt,
      serverAt + 2 * HOUR,
    );
    expect(serverHtml).toContain("현재 진행 중");
    expect(chips(container)).toEqual(["경쟁전 맵"]);
    expect(container.querySelector(".isg-event__left")).toBeNull();
    expect(errors).toEqual([]);
  });

  it("로테이션만이면 '현재 진행 중' 하나", () => {
    const { container } = renderWithRouter(<EventScreen {...resultData()} />, at);
    expect(chips(container)).toEqual(["현재 진행 중"]);
  });

  it("경쟁전 맵만이면 '경쟁전 맵' 하나", () => {
    const { container } = renderWithRouter(<EventScreen {...resultData({ endTime: null, ranked: true })} />, at);
    expect(chips(container)).toEqual(["경쟁전 맵"]);
  });

  it("둘 다 아니면 칩 묶음이 없다", () => {
    const { container } = renderWithRouter(<EventScreen {...resultData({ endTime: null })} />, at);
    expect(chipList(container)).toBeNull();
  });

  it("그린 뒤 로테이션이 끝났으면 남은 시간 칩과 '현재 진행 중'이 함께 없다", () => {
    const renderedAt = Date.now() - 2 * HOUR;
    const endTime = new Date(renderedAt + HOUR).toISOString();
    const { container } = renderWithRouter(<EventScreen {...resultData({ renderedAt, endTime, ranked: true })} />, at);
    expect(container.querySelector(".isg-event__left")).toBeNull();
    expect(chips(container)).toEqual(["경쟁전 맵"]);
  });

  it("통계를 모으지 않는 모드는 로테이션 · 경쟁전이어도 칩이 없다", () => {
    const now = Date.now();
    const { container } = renderWithRouter(
      <EventScreen
        event={WIPEOUT_EVENT}
        endTime={new Date(now + 8 * HOUR + 30 * MIN).toISOString()}
        renderedAt={now}
        ranked
        stats={{ type: "unsupported" }}
      />,
      { pathname: "/events/15000920" },
    );
    expect(container.querySelector(".isg-event__left")).toHaveTextContent("8시간 남음");
    expect(chipList(container)).toBeNull();
  });
});
