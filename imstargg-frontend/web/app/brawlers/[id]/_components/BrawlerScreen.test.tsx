import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { focusManager } from "@tanstack/react-query";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { delay, http, HttpResponse, type JsonBodyType } from "msw";
import type { BrawlerInfoResponse } from "@/domains/brawler/dto";
import { toBrawlerWithItems } from "@/domains/brawler/model";
import { toBattleEvent, toRotationEvent } from "@/domains/event/model";
import { toBrawlerRanking } from "@/domains/ranking/model";
import {
  toBrawlerResultStats,
  toEnemyResultStatsItem,
  toEventResultStatsItem,
  toItemOwnership,
  toPairResultStatsItem,
  toTrioResultStatsItem,
} from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { RECENTS_KEY, readRecents } from "@/web/recentSearchStorage";
import coltDetail from "../../../../../shared/tests/fixtures/api/brawlers/16000001.json";
import brawlerInfo from "../../../../../shared/tests/fixtures/api/brawler-info.json";
import rankedEvents from "../../../../../shared/tests/fixtures/api/events/ranked.json";
import rotationEvents from "../../../../../shared/tests/fixtures/api/events/rotation.json";
import rankingFixture from "../../../../../shared/tests/fixtures/api/rankings/brawlers.json";
import enemyColt from "../../../../../shared/tests/fixtures/api/statistics/enemy/16000001.json";
import eventColt from "../../../../../shared/tests/fixtures/api/statistics/event/16000001.json";
import ownershipColt from "../../../../../shared/tests/fixtures/api/statistics/item-ownership/16000001.json";
import pairColt from "../../../../../shared/tests/fixtures/api/statistics/pair/16000001.json";
import resultAll from "../../../../../shared/tests/fixtures/api/statistics/result-all.json";
import resultEvent from "../../../../../shared/tests/fixtures/api/statistics/result-event.json";
import trioColt from "../../../../../shared/tests/fixtures/api/statistics/trio/16000001.json";
import { server } from "../../../../../shared/tests/setup/msw";
import { hydrateAt } from "../../../../tests/setup/hydrateAt";
import { renderWithProviders } from "../../../../tests/setup/renderWithProviders";
import type { BrawlerPageData } from "../_lib/loadBrawlerPage";
import { BrawlerScreen } from "./BrawlerScreen";

/* eslint-disable @typescript-eslint/no-explicit-any -- 픽스처 JSON 을 응답 모양으로 넘긴다 */
const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
];
const detail = toBrawlerWithItems(coltDetail as any);
const STATS = toBrawlerResultStats(resultAll as any);

function pageData(over: Partial<BrawlerPageData> = {}): BrawlerPageData {
  return {
    brawler: detail.brawler,
    items: detail.items,
    info: brawlerInfo as unknown as BrawlerInfoResponse,
    patches: PATCHES,
    stats: STATS,
    enemy: enemyColt.content.map((d) => toEnemyResultStatsItem(d as any)),
    pair: pairColt.content.map((d) => toPairResultStatsItem(d as any)),
    trio: trioColt.content.map((d) => toTrioResultStatsItem(d as any)),
    ownership: toItemOwnership(ownershipColt as any),
    ranking: rankingFixture.content.map((r) => toBrawlerRanking(r as any)),
    eventStats: eventColt.content.map(toEventResultStatsItem),
    rotation: rotationEvents.content.map((r) => toRotationEvent(r as any)),
    rankedEvents: rankedEvents.content.map((e) => toBattleEvent(e as any)),
    renderedAt: Date.now(),
    ...over,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

type Reply = { body?: JsonBodyType; status?: number; wait?: number };

/**
 * 통계 · 랭킹 API 를 받는 쪽. 경로마다 받은 요청을 모은다. `routes` 에 없는 경로는 500 이라 불리면 드러난다.
 * 모든 요청 주소(`all`)도 모아 RSC(`_rsc`) 요청이 없는지 본다.
 */
function useApi(routes: Record<string, (sp: URLSearchParams) => Reply> = {}) {
  const calls: Record<string, URLSearchParams[]> = {};
  const all: string[] = [];
  const handle = (path: string) =>
    http.get(`*${path}`, async ({ request }) => {
      const url = new URL(request.url);
      (calls[path] ??= []).push(url.searchParams);
      const reply = routes[path]?.(url.searchParams) ?? { status: 500 };
      if (reply.wait) await delay(reply.wait);
      return reply.status ? new HttpResponse(null, { status: reply.status }) : HttpResponse.json(reply.body);
    });
  server.use(
    handle("/v1/statistics/brawler/result"),
    handle("/v1/statistics/brawler/enemy/result"),
    handle("/v1/statistics/brawler/pair/result"),
    handle("/v1/statistics/brawler/trio/result"),
    handle("/v1/statistics/brawler/item/ownership"),
    handle("/v1/statistics/brawler/event/result"),
    handle("/v1/events/rotation"),
    handle("/v1/events/ranked"),
    handle("/v1/ranking/brawlers/16000001"),
    handle("/v1/brawlers/16000001/info"),
    handle("/v1/brawlers/16000001"),
  );
  const onStart = ({ request }: { request: Request }) => void all.push(request.url);
  server.events.on("request:start", onStart);
  const count = (path: string) => calls[path]?.length ?? 0;
  return { calls, all, count };
}

const STAT_PATHS = [
  "/v1/statistics/brawler/result",
  "/v1/statistics/brawler/enemy/result",
  "/v1/statistics/brawler/pair/result",
  "/v1/statistics/brawler/trio/result",
  "/v1/statistics/brawler/item/ownership",
  "/v1/ranking/brawlers/16000001",
  "/v1/statistics/brawler/event/result",
  "/v1/events/rotation",
  "/v1/events/ranked",
];

/** 구간을 바꾸는 시험에서 머리 밖의 통계(빈 목록). 머리 지표만 보는 시험이 다른 카드의 오류에 섞이지 않게 한다. */
const matchupApi = {
  "/v1/statistics/brawler/enemy/result": () => ({ body: { content: [] } }),
  "/v1/statistics/brawler/pair/result": () => ({ body: { content: [] } }),
  "/v1/statistics/brawler/trio/result": () => ({ body: { content: [] } }),
  "/v1/statistics/brawler/event/result": () => ({ body: { content: [] } }),
};

async function pick(user: ReturnType<typeof userEvent.setup>, name: RegExp, option: string, scope = within(document.body)) {
  await user.click(scope.getByRole("combobox", { name }));
  await user.click(await screen.findByRole("option", { name: option }));
}

/** 티어 구간을 바꾼다: 머리 지표 · 상대 · 조합 · 잘 맞는 이벤트가 그 구간으로 다시 받는다. */
const pickTier = (user: ReturnType<typeof userEvent.setup>, option: string) => pick(user, /^티어 구간/, option);

/** 머리(1024 이상: 티어 · 지표 띠)와 지표 카드(1024 미만). 두 폭의 DOM 이 따로고 CSS 가 하나만 보인다. */
const hero = () => screen.getByRole("region", { name: "콜트" });
const keyCard = () => screen.getByRole("region", { name: "지표" });
const heads = () => [hero(), keyCard()];
/** 전투 수 · 최근 업데이트 줄: 1024 이상은 필터 줄 오른쪽 끝, 미만은 지표 카드 첫 줄. 두 폭의 DOM 이 따로다. */
const metaLines = (battles: string) => screen.getAllByText(new RegExp(`^${battles}전투 · 최근 업데이트: `));

/**
 * 높이를 정하는 줄 구성: 티어 칸의 줄(이름 · 배지 · 점수), 지표 칸마다의 줄(이름 · 값 · 보조 줄).
 * jsdom 은 배치를 하지 않아 높이 자체는 잴 수 없다: 같은 줄이 같은 클래스로 있는지를 본다.
 */
function headShape() {
  const tierRow = (c: Element) =>
    c.classList.contains("isg-hero__tier-label") ? "이름" : c.classList.contains("isg-hero__score") ? "점수" : "배지";
  const cells = (dl: Element) =>
    Array.from(dl.querySelectorAll(".isg-keys__cell")).map((cell) =>
      Array.from(cell.children).map((c) => (c.classList.contains("isg-keys__sub") ? "보조" : c.tagName.toLowerCase())),
    );
  return {
    tier: Array.from(hero().querySelector(".isg-hero__tier")?.children ?? []).map(tierRow),
    desktop: cells(hero().querySelector("dl.isg-keys")!),
    mobile: cells(keyCard().querySelector("dl.isg-keys")!),
  };
}
/** 카드 표의 행 이름(행 링크 이름, 3인은 이름 칸 글자). */
const rowNames = (tableName: string) =>
  within(screen.getByRole("table", { name: tableName }))
    .getAllByRole("row")
    .slice(1)
    .map((r) => r.querySelector(".isg-table__link")?.getAttribute("aria-label") ?? r.querySelector(".isg-table__title")?.textContent);
/** 첫 행의 칸 글자. 이름 칸은 이름 글자만(얼굴의 첫 글자 판은 읽히지 않는 글자라 뺀다). */
const firstRowCells = (tableName: string) =>
  within(within(screen.getByRole("table", { name: tableName })).getAllByRole("row")[1])
    .getAllByRole("cell")
    .map((c, i) => (i === 0 ? c.querySelector(".isg-table__title")?.textContent : c.textContent));

const eventsCard = () => screen.getByRole("region", { name: /^잘 맞는 이벤트/ });
/** 잘 맞는 이벤트의 행: [행 링크 이름, 승률, 전체 대비]. 744 미만의 '전체 대비 +3.5%p' 줄은 승률 칸 안에 있다. */
const eventRows = () =>
  within(within(eventsCard()).getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((r) => {
      const [, rate, diff] = within(r).getAllByRole("cell");
      return [r.querySelector(".isg-table__link")?.getAttribute("aria-label"), rate.querySelector(".isg-table__strong")?.textContent, diff.textContent];
    });

describe("BrawlerScreen", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/brawlers/16000001");
    localStorage.clear();
  });
  afterEach(() => {
    server.events.removeAllListeners();
    vi.unstubAllEnvs();
  });

  it("첫 렌더(서버 값)에 머리 승률 · 픽률 · 티어, 상성 · 2인 · 3인 표 첫 행이 있고 통계를 다시 부르지 않는다", async () => {
    const api = useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);

    expect(screen.getByRole("heading", { level: 1, name: "콜트" })).toHaveClass("isg-hero__name");
    expect(within(hero()).getByText("대미지 딜러 · 희귀")).toBeInTheDocument();
    expect(within(hero()).getByText("티어 점수 46")).toBeInTheDocument();
    expect(screen.getAllByText("46.2%").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("스타플레이어 15.3%")).toHaveClass("isg-keys__sub");
    expect(screen.getByText("46점")).toHaveClass("isg-keys__score");
    // 전투 수 · 최근 업데이트: 1024 이상은 필터 줄 오른쪽 끝, 미만은 지표 카드 첫 줄
    const [cardMeta, lineMeta] = metaLines("2,851,681");
    expect(cardMeta).toHaveClass("isg-keycard__meta");
    expect(cardMeta).toBe(keyCard().firstElementChild);
    expect(lineMeta).toHaveClass("max-lg:hidden");

    expect(firstRowCells("콜트에게 어려운 상대")).toEqual(["선더 프로그", "27.7%", "39,660"]);
    expect(firstRowCells("콜트에게 쉬운 상대")).toEqual(["웬디", "55.2%", "3,311"]);
    expect(firstRowCells("함께하면 좋은 브롤러")).toEqual(["선더 프로그", "64.2%", "19,297"]);
    // 3인 줄은 갈 곳이 둘이라 행 링크 없이 한 사람마다 [초상 이름] 링크 하나다
    const trioRow = within(screen.getByRole("table", { name: "함께하면 좋은 3인 조합" })).getAllByRole("row")[1];
    expect(within(trioRow).getAllByRole("cell").slice(1).map((td) => td.textContent)).toEqual(["77.7%", "367"]);
    expect(within(trioRow).getAllByRole("link")).toHaveLength(2);
    for (const name of ["빈스", "선더 프로그"]) {
      const a = within(trioRow).getByRole("link", { name });
      expect(a).toHaveClass("isg-table__member");
      expect(a).toHaveAttribute("href", expect.stringMatching(/^\/brawlers\/\d+$/));
      expect(a.querySelector(".isg-avatar")).not.toBeNull();
    }
    expect(trioRow.querySelector(".isg-table__link")).toBeNull();
    expect(rowNames("콜트에게 어려운 상대")).toEqual(["선더 프로그", "빈스", "행크", "루", "올리"]);
    expect(within(screen.getByRole("table", { name: "콜트에게 어려운 상대" })).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "상대",
      "승률",
      "전투",
    ]);
    expect(within(screen.getByRole("table", { name: "함께하면 좋은 3인 조합" })).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "팀원",
      "조합 승률",
      "전투",
    ]);

    await new Promise((r) => setTimeout(r, 50));
    for (const path of STAT_PATHS) expect(api.count(path), path).toBe(0);
  });

  it("티어 구간 트리거에 구간 그림(트로피), 브롤러 트로피 구간 트리거에는 그림이 없다", () => {
    useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    expect(screen.getByRole("combobox", { name: /^티어 구간/ }).querySelector("img.isg-select__img")).toHaveAttribute(
      "src",
      "/assets/icon_trophy.webp",
    );
    expect(screen.getByRole("combobox", { name: /^트로피 구간/ }).querySelector("img")).toBeNull();
  });

  // ISR 쪽은 만든 뒤 오래 남는다: '최근 업데이트: n분 전' 이 만든 시각에 굳지 않고 수화 뒤 지금 시각으로 바뀐다.
  it("오래된 ISR HTML 을 수화하면 '최근 업데이트' 가 지금 기준으로 바뀐다(수화 어긋남 없이)", async () => {
    useApi({ "/v1/statistics/brawler/result": () => ({ body: resultAll }) });
    const last = Date.parse(PATCHES[0].lastBattleAt);
    const serverAt = last + 5 * 60_000;
    const { container, serverHtml, errors } = await hydrateAt(
      () => <BrawlerScreen {...pageData({ renderedAt: serverAt })} />,
      serverAt,
      last + 2 * 3_600_000,
    );
    expect(serverHtml).toContain("최근 업데이트: 5분 전");
    expect(container).toHaveTextContent("2,851,681전투 · 최근 업데이트: 2시간 전");
    expect(within(keyCard()).getByText("2,851,681전투 · 최근 업데이트: 2시간 전")).toBeInTheDocument();
    expect(errors).toEqual([]);
  });

  it("서버 값이 만든 지 오래됐으면(initialDataUpdatedAt = renderedAt) 머리 지표 통계를 마운트에 한 번 다시 받는다", async () => {
    const api = useApi({ "/v1/statistics/brawler/result": () => ({ body: resultAll }) });
    renderWithProviders(<BrawlerScreen {...pageData({ renderedAt: Date.now() - 10 * 60_000 })} />);
    await waitFor(() => expect(api.count("/v1/statistics/brawler/result")).toBe(1));
    expect(Object.fromEntries(api.calls["/v1/statistics/brawler/result"][0])).toEqual({
      tierRange: "TROPHY_1000_PLUS",
      patchDate: "2026-11-11",
    });
  });

  it("지표는 머리 안(1024 이상)과 지표 카드(1024 미만) 두 자리에 있고, 셀렉트는 쪽 필터 줄의 티어 구간 · 패치뿐이다", () => {
    useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    for (const head of heads()) expect(within(head).queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("group", { name: "지표 거르기" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: /^이벤트/ })).toBeNull();
    expect(within(hero()).getAllByRole("term").map((dt) => dt.textContent)).toEqual(["승률", "픽률"]);
    expect(within(keyCard()).getAllByRole("term").map((dt) => dt.textContent)).toEqual(["티어", "승률", "픽률"]);
    // 차례: 머리 → 지표 카드 → 쪽 필터 줄
    expect(hero().compareDocumentPosition(keyCard()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const page = screen.getByRole("group", { name: "통계 거르기" });
    expect(keyCard().compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(page).getAllByRole("combobox").map((c) => c.textContent)).toEqual(["티어 구간 트로피 1,000+", "패치 11월 11일 패치"]);
  });

  it("그리지 않는 것: 밴(트로피 구간) · 이벤트별 짝 문구. 목차는 절의 차례 그대로다", () => {
    useApi();
    const { container } = renderWithProviders(<BrawlerScreen {...pageData()} />);
    expect(screen.queryByText(/밴/)).toBeNull();
    expect(screen.queryByText(/전체 기준/)).toBeNull();
    const toc = screen.getByRole("navigation", { name: "목차" });
    expect(within(toc).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["개요", "#overview"],
      ["이기는 법", "#matchups"],
      ["이벤트", "#maps"],
      ["빌드", "#build"],
      ["랭킹", "#ranking"],
    ]);
    expect(within(toc).getByRole("link", { name: "랭킹" })).toHaveClass("max-md:hidden");
    expect(Array.from(container.querySelectorAll("#overview, #matchups, #maps, #build, #ranking")).map((el) => el.id)).toEqual([
      "overview",
      "matchups",
      "maps",
      "build",
      "ranking",
    ]);
  });

  it("티어 구간을 바꾸면 RSC 요청 없이 통계만 다시 받고, 머리는 받는 동안 앞 값을 두지 않는다", async () => {
    const user = userEvent.setup();
    const api = useApi({
      "/v1/statistics/brawler/result": () => ({ body: resultEvent, wait: 100 }),
      ...matchupApi,
    });
    renderWithProviders(<BrawlerScreen {...pageData()} />);

    await pickTier(user, "트로피 2,000+");
    expect(window.location.search).toBe("?tier=TROPHY_2000_PLUS");
    await waitFor(() => expect(hero().querySelector('[aria-busy="true"]')).not.toBeNull());
    expect(within(hero()).queryByText("46.2%")).toBeNull();

    await waitFor(() => expect(within(hero()).getByText("47.4%")).toBeInTheDocument());
    expect(within(hero()).getByText("티어 점수 49")).toBeInTheDocument();
    expect(metaLines("98,552")).toHaveLength(2);
    expect(hero().querySelector('[aria-busy="true"]')).toBeNull();

    // 머리와 '잘 맞는 이벤트' 가 같은 1인 통계를 한 번만 받는다. 이벤트는 싣지 않는다
    expect(api.calls["/v1/statistics/brawler/result"].map((sp) => Object.fromEntries(sp))).toEqual([
      { tierRange: "TROPHY_2000_PLUS", patchDate: "2026-11-11" },
    ]);
    expect(api.count("/v1/statistics/brawler/item/ownership")).toBe(0);
    expect(api.count("/v1/ranking/brawlers/16000001")).toBe(0);
    expect(api.all.filter((u) => u.includes("_rsc"))).toEqual([]);
  });

  it("셀렉트가 있던 때의 ?event= 주소는 모든 이벤트로 열고, 통계를 다시 받거나 주소를 고치지 않는다", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001?event=15000007");
    const api = useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    expect(within(hero()).getByText("46.2%")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    for (const path of STAT_PATHS) expect(api.count(path), path).toBe(0);
    expect(window.location.search).toBe("?event=15000007");
  });

  it("처음 진입(앞 값 없음)에 받는 동안의 머리 덩어리는 지금처럼 300ms 지연이다(isg-skeleton--now 없음)", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS");
    useApi({ "/v1/statistics/brawler/result": () => ({ body: resultEvent, wait: 100 }), ...matchupApi });
    const { container } = renderWithProviders(<BrawlerScreen {...pageData()} />);
    for (const head of heads()) expect(head.querySelectorAll(".isg-skeleton").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".isg-skeleton--now")).toHaveLength(0);
    await waitFor(() => expect(within(hero()).getByText("47.4%")).toBeInTheDocument());
  });

  it("값을 본 뒤 캐시 없는 조건으로 바꾸면 머리 · 지표 카드가 곧바로 지연 없는 덩어리이고, 칸 구성은 값일 때와 같으며 앞 숫자는 없다", async () => {
    const user = userEvent.setup();
    useApi({ "/v1/statistics/brawler/result": () => ({ body: resultEvent, wait: 150 }), ...matchupApi });
    const { container } = renderWithProviders(<BrawlerScreen {...pageData()} />);
    const withValues = headShape();
    expect(container.querySelectorAll(".isg-skeleton")).toHaveLength(0);

    await pickTier(user, "트로피 2,000+");
    await waitFor(() => expect(hero().querySelector('[aria-busy="true"]')).not.toBeNull());
    // 칸 구성(티어 칸 · 지표 · 보조 줄)이 같아 높이가 그대로다
    expect(headShape()).toEqual(withValues);
    for (const head of heads()) {
      const blocks = Array.from(head.querySelectorAll(".isg-skeleton"));
      expect(blocks.length).toBeGreaterThan(0);
      for (const b of blocks) {
        expect(b).toHaveClass("isg-skeleton--now");
        // 값의 줄 높이는 CSS 가 바로 아래 덩어리에만 맞춘다: 감싸개를 두지 않는다
        expect(b.parentElement!.matches(".isg-keys__value, .isg-keys__sub, .isg-hero__tier, .isg-hero__score, .isg-keycard__meta")).toBe(true);
      }
    }
    // 지표 카드 첫 줄(전투 수 · 최근 업데이트)도 덩어리로 자리를 지킨다
    expect(keyCard().querySelector(".isg-keycard__meta > .isg-skeleton")).not.toBeNull();
    // 앞 조건 숫자는 남기지 않는다. 전투 수 · 최근 업데이트도 새 값과 함께 온다
    expect(screen.queryByText("46.2%")).toBeNull();
    expect(screen.queryByText(/2,851,681/)).toBeNull();
    expect(screen.queryByText(/최근 업데이트/)).toBeNull();

    await waitFor(() => expect(within(hero()).getByText("47.4%")).toBeInTheDocument());
    expect(metaLines("98,552")).toHaveLength(2);
    await waitFor(() => expect(container.querySelectorAll(".isg-skeleton")).toHaveLength(0));
  });

  it("데이터 부족을 보이던 머리를 다시 받을 때는 지연 그대로다(받는 중이 아닌 마지막 머리가 값일 때만 지연 없는 덩어리)", async () => {
    const user = userEvent.setup();
    const insufficient = {
      ...resultEvent,
      items: resultEvent.items.map((i) => (i.brawler.id === 16000001 ? { ...i, tier: null } : i)),
    };
    useApi({
      "/v1/statistics/brawler/result": (sp) =>
        sp.get("tierRange") === "TROPHY_2000_PLUS" ? { body: insufficient } : { body: resultEvent, wait: 150 },
      ...matchupApi,
    });
    const { container } = renderWithProviders(<BrawlerScreen {...pageData()} />);
    // 값 → 데이터 부족 → 다른 구간으로 다시 받기
    await pickTier(user, "트로피 2,000+");
    expect(await within(hero()).findByText("데이터가 부족해요")).toBeInTheDocument();
    await pickTier(user, "트로피 2,500+");
    await waitFor(() => expect(hero().querySelector('[aria-busy="true"]')).not.toBeNull());
    expect(hero().querySelectorAll(".isg-skeleton").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".isg-skeleton--now")).toHaveLength(0);
    await waitFor(() => expect(within(hero()).getByText("47.4%")).toBeInTheDocument());
  });

  // 주소에 다른 조건을 붙여 바로 들어오면 서버 HTML(기본 조건 값)을 본 뒤 수화하며 그 조건으로 바꾼다: 값을 보이던 머리를 다시 받는 경우다.
  it("주소에 다른 티어 구간이 있는 채로 ISR HTML 을 수화하면 서버 HTML 에는 덩어리가 없고, 수화 뒤 받는 동안은 지연 없는 덩어리다", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS");
    useApi({ "/v1/statistics/brawler/result": () => ({ body: resultEvent, wait: 150 }), ...matchupApi });
    const at = Date.now();
    const { serverHtml, errors } = await hydrateAt(() => <BrawlerScreen {...pageData({ renderedAt: at })} />, at, at);
    expect(serverHtml).not.toContain("isg-skeleton");
    expect(serverHtml).toContain("46.2%");
    await waitFor(() => expect(hero().querySelector('[aria-busy="true"]')).not.toBeNull());
    for (const head of heads()) {
      const blocks = Array.from(head.querySelectorAll(".isg-skeleton"));
      expect(blocks.length).toBeGreaterThan(0);
      for (const b of blocks) expect(b).toHaveClass("isg-skeleton--now");
    }
    expect(errors).toEqual([]);
    await waitFor(() => expect(within(hero()).getByText("47.4%")).toBeInTheDocument());
  });

  it("티어를 바꾸면 표는 받는 동안 aria-busy 이고, 주소에 tier 가 남고 해시를 지킨다", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001#build");
    const user = userEvent.setup();
    const one = (winRate: number) => ({
      content: [{ ...enemyColt.content[0], winRate, battleCount: 5000 }],
    });
    const api = useApi({
      "/v1/statistics/brawler/result": () => ({ body: resultAll }),
      "/v1/statistics/brawler/enemy/result": () => ({ body: one(0.3), wait: 100 }),
      "/v1/statistics/brawler/pair/result": () => ({ body: { content: [{ ...pairColt.content[0], battleCount: 5000 }] } }),
      "/v1/statistics/brawler/trio/result": () => ({ body: { content: [] } }),
    });
    renderWithProviders(<BrawlerScreen {...pageData()} />);

    await pick(user, /티어 구간/, "트로피 2,000+");
    expect(window.location.search).toBe("?tier=TROPHY_2000_PLUS");
    expect(window.location.hash).toBe("#build");
    const hard = () => screen.getByRole("table", { name: "콜트에게 어려운 상대" });
    await waitFor(() => expect(hard()).toHaveAttribute("aria-busy", "true"));
    expect(rowNames("콜트에게 어려운 상대")).toHaveLength(5);

    await waitFor(() => expect(rowNames("콜트에게 어려운 상대")).toEqual(["선더 프로그"]));
    expect(hard()).not.toHaveAttribute("aria-busy");
    expect(firstRowCells("콜트에게 어려운 상대")).toEqual(["선더 프로그", "30.0%", "5,000"]);
    // 3인이 비면 카드에 '데이터가 부족해요'
    const trio = screen.getByRole("region", { name: "함께하면 좋은 3인 조합" });
    expect(await within(trio).findByText("데이터가 부족해요")).toBeInTheDocument();
    expect(api.calls["/v1/statistics/brawler/enemy/result"].map((sp) => sp.get("tierRange"))).toEqual(["TROPHY_2000_PLUS"]);
    expect(api.count("/v1/statistics/brawler/item/ownership")).toBe(0);
  });

  it("앞 조건이 0행인 카드는 다른 조건을 받는 동안 '데이터가 부족해요' 가 아니라 받는 중이고, 0행으로 확정되면 그때 빈 화면이다", async () => {
    const user = userEvent.setup();
    useApi({
      "/v1/statistics/brawler/result": () => ({ body: resultAll }),
      "/v1/statistics/brawler/enemy/result": () => ({ body: enemyColt }),
      "/v1/statistics/brawler/pair/result": () => ({ body: pairColt }),
      "/v1/statistics/brawler/trio/result": () => ({ body: { content: [] }, wait: 150 }),
    });
    renderWithProviders(<BrawlerScreen {...pageData({ trio: [] })} />);
    const trio = () => screen.getByRole("region", { name: "함께하면 좋은 3인 조합" });
    const loading = () => trio().querySelector("[aria-busy='true']");
    expect(within(trio()).getByText("데이터가 부족해요")).toBeInTheDocument();

    await pick(user, /티어 구간/, "트로피 2,000+");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(within(trio()).queryByText("데이터가 부족해요")).toBeNull();
    expect(await within(trio()).findByText("데이터가 부족해요")).toBeInTheDocument();
    expect(loading()).toBeNull();
  });

  it("상성을 못 받으면(앞 값 없음) 카드에 실패 상태와 다시 시도", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS");
    const user = userEvent.setup();
    let fail = true;
    const api = useApi({
      "/v1/statistics/brawler/result": () => ({ body: resultAll }),
      "/v1/statistics/brawler/enemy/result": () => (fail ? { status: 500 } : { body: enemyColt, wait: 100 }),
      "/v1/statistics/brawler/pair/result": () => ({ body: pairColt }),
      "/v1/statistics/brawler/trio/result": () => ({ body: trioColt }),
    });
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    const hardCard = () => screen.getByRole("region", { name: "콜트에게 어려운 상대" });
    expect(await within(hardCard()).findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    fail = false;
    const retry = within(hardCard()).getByRole("button", { name: "다시 시도" });
    const before = api.count("/v1/statistics/brawler/enemy/result");
    await user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    await user.click(retry);
    await waitFor(() => expect(rowNames("콜트에게 어려운 상대")[0]).toBe("선더 프로그"));
    expect(api.count("/v1/statistics/brawler/enemy/result")).toBe(before + 1);
    // 누른 단추가 사라져도 포커스가 문서 처음으로 빠지지 않고 그 카드의 제목으로 간다
    expect(within(hardCard()).getByRole("heading", { name: "콜트에게 어려운 상대" })).toHaveFocus();
  });

  it("상대 두 카드는 한 쿼리라도 [다시 시도] 를 누른 카드(쉬운 상대)의 제목으로 포커스가 간다", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS");
    const user = userEvent.setup();
    let fail = true;
    useApi({
      "/v1/statistics/brawler/result": () => ({ body: resultAll }),
      "/v1/statistics/brawler/enemy/result": () => (fail ? { status: 500 } : { body: enemyColt, wait: 100 }),
      "/v1/statistics/brawler/pair/result": () => ({ body: pairColt }),
      "/v1/statistics/brawler/trio/result": () => ({ body: trioColt }),
    });
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    const easyCard = () => screen.getByRole("region", { name: "콜트에게 쉬운 상대" });
    expect(await within(easyCard()).findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    fail = false;
    await user.click(within(easyCard()).getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(within(easyCard()).queryByRole("button", { name: "다시 시도" })).toBeNull());
    expect(within(easyCard()).getByRole("heading", { name: "콜트에게 쉬운 상대" })).toHaveFocus();
  });

  it.each([
    ["머리 지표", "/v1/statistics/brawler/result", () => screen.getByRole("heading", { level: 1, name: "콜트" })],
    ["잘 맞는 이벤트", "/v1/statistics/brawler/event/result", () => screen.getByRole("heading", { name: /^잘 맞는 이벤트/ })],
    ["빌드", "/v1/statistics/brawler/item/ownership", () => screen.getByRole("heading", { name: "빌드" })],
    ["랭킹 카드", "/v1/ranking/brawlers/16000001", () => screen.getByText("콜트 랭킹 TOP 5").closest("summary")!],
  ] as const)("%s 의 [다시 시도] 가 성공하면 포커스가 그 카드 · 절의 제목으로 간다", async (_name, path, target) => {
    window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS&trophy=TROPHY_2000_PLUS");
    const user = userEvent.setup();
    let fail = true;
    const ok: Record<string, JsonBodyType> = {
      "/v1/statistics/brawler/result": resultAll,
      "/v1/statistics/brawler/enemy/result": enemyColt,
      "/v1/statistics/brawler/pair/result": pairColt,
      "/v1/statistics/brawler/trio/result": trioColt,
      "/v1/statistics/brawler/item/ownership": ownershipColt,
      "/v1/ranking/brawlers/16000001": rankingFixture,
      "/v1/statistics/brawler/event/result": eventColt,
    };
    useApi(
      Object.fromEntries(
        Object.entries(ok).map(([p, body]) => [p, () => (p === path && fail ? { status: 500 } : { body, wait: p === path ? 100 : 0 })]),
      ),
    );
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    // 랭킹은 국가를 바꾸면 앞 값 없이 받는다
    if (path === "/v1/ranking/brawlers/16000001") await pick(user, /국가/, "한국");
    const retry = (await screen.findAllByRole("button", { name: "다시 시도" }))[0];
    fail = false;
    await user.click(retry);
    await waitFor(() => expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull());
    expect(target()).toHaveFocus();
    // 접는 카드의 summary 는 원래 포커스할 수 있어 tabindex 를 달지 않는다(탭 차례에서 빠지지 않게)
    if (target().tagName === "SUMMARY") expect(target()).not.toHaveAttribute("tabindex");
  });

  it("머리 지표 · 빌드 · 랭킹 카드의 [다시 시도] 도 받는 동안 진행 중이고 단추가 그 자리에 남는다(다시 눌러도 요청이 겹치지 않는다)", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS&trophy=TROPHY_2000_PLUS");
    const user = userEvent.setup();
    let fail = true;
    const reply = (body: JsonBodyType) => () => (fail ? { status: 500 } : { body, wait: 100 });
    const api = useApi({
      "/v1/statistics/brawler/result": reply(resultAll),
      "/v1/statistics/brawler/enemy/result": () => ({ body: enemyColt }),
      "/v1/statistics/brawler/pair/result": () => ({ body: pairColt }),
      "/v1/statistics/brawler/trio/result": () => ({ body: trioColt }),
      "/v1/statistics/brawler/item/ownership": reply(ownershipColt),
      "/v1/ranking/brawlers/16000001": reply(rankingFixture),
      "/v1/statistics/brawler/event/result": () => ({ body: eventColt }),
    });
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    // 랭킹은 국가를 바꾸면 앞 값 없이 받는다
    await pick(user, /국가/, "한국");
    const retries = async () => {
      // '잘 맞는 이벤트' 도 머리의 통계를 함께 써 오류를 보이지만, 머리의 단추를 누르면 그 카드는 받는 중으로 바뀐다: 여기서는 뺀다.
      const all = () => screen.getAllByRole("button", { name: "다시 시도" }).filter((b) => !eventsCard().contains(b));
      await waitFor(() => expect(all().length).toBeGreaterThanOrEqual(3));
      return all();
    };
    const buttons = await retries();
    const before = STAT_PATHS.map((path) => api.count(path));
    fail = false;
    // 같은 쿼리의 단추(머리가 둘 이상)는 하나를 누르면 함께 진행 중이 된다
    for (const button of buttons) {
      if (button.getAttribute("aria-busy") !== "true") await user.click(button);
      await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
    }
    for (const button of buttons) await user.click(button);
    await waitFor(() => expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull());
    const after = STAT_PATHS.map((path) => api.count(path));
    const delta = after.map((n, i) => n - before[i]);
    // 머리(result) · 빌드(ownership) · 랭킹이 한 번씩, 나머지는 그대로
    expect(delta).toEqual([1, 0, 0, 0, 1, 1, 0, 0, 0]);
  });

  it("'전체 보기' 는 거른 줄 전부를 대화상자로 연다", async () => {
    const user = userEvent.setup();
    useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    const hardCard = screen.getByRole("region", { name: "콜트에게 어려운 상대" });
    const open = within(hardCard).getByRole("button", { name: "전체 보기" });
    expect(open).toHaveAttribute("aria-haspopup", "dialog");
    await user.click(open);
    const dialog = await screen.findByRole("dialog", { name: "콜트에게 어려운 상대" });
    const rows = within(within(dialog).getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(enemyColt.content.length);
    expect(within(rows[9]).getByText("미스터 P")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "닫기" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(open).toHaveFocus();

    await user.click(within(screen.getByRole("region", { name: "함께하면 좋은 3인 조합" })).getByRole("button", { name: "전체 보기" }));
    expect(await screen.findByRole("dialog", { name: "콜트와 함께하면 좋은 3인 조합" })).toBeInTheDocument();
  });

  it("744 미만 세그먼트로 보이는 카드를 고른다(데스크탑은 넷 다 보인다)", async () => {
    const user = userEvent.setup();
    useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    const card = (name: string) => screen.getByRole("region", { name });
    const enemySeg = screen.getByRole("radiogroup", { name: "상대 목록" });
    expect(enemySeg).toHaveClass("md:hidden");
    expect(card("콜트에게 어려운 상대")).not.toHaveClass("max-md:hidden");
    expect(card("콜트에게 쉬운 상대")).toHaveClass("max-md:hidden");
    await user.click(within(enemySeg).getByRole("radio", { name: "쉬운 상대" }));
    expect(card("콜트에게 어려운 상대")).toHaveClass("max-md:hidden");
    expect(card("콜트에게 쉬운 상대")).not.toHaveClass("max-md:hidden");

    const comboSeg = screen.getByRole("radiogroup", { name: "조합 목록" });
    expect(card("함께하면 좋은 3인 조합")).toHaveClass("max-md:hidden");
    await user.click(within(comboSeg).getByRole("radio", { name: "3인 조합" }));
    expect(card("함께하면 좋은 브롤러")).toHaveClass("max-md:hidden");
    expect(card("함께하면 좋은 3인 조합")).not.toHaveClass("max-md:hidden");
  });

  describe("잘 맞는 이벤트", () => {
    /** 지금 열린 맵(픽스처 로테이션)에서 콜트의 승률이 평소(46.2%)보다 높은 것. */
    const ROTATION_ROWS = [
      ["캐빈 피버", "49.7%", "+3.5%p"],
      ["레이어 케이크", "48.4%", "+2.2%p"],
      ["인기 급증", "47.4%", "+1.2%p"],
      ["오픈 필드", "46.7%", "+0.5%p"],
      ["녹아웃 그라운드", "46.3%", "+0.1%p"],
    ];
    /** 경쟁전 맵에서 높은 것 여섯 가운데 다섯. 차이가 같은 은신처 · 레이어 케이크는 전투가 많은 은신처가 앞이다. */
    const RANKED_ROWS = [
      ["안전지대", "51.3%", "+5.1%p"],
      ["핀볼 드림", "50.2%", "+4.0%p"],
      ["이중 곡선", "49.0%", "+2.8%p"],
      ["은신처", "48.4%", "+2.2%p"],
      ["레이어 케이크", "48.4%", "+2.2%p"],
    ];
    const NOW = Date.parse("2026-12-05T23:12:00Z");
    const okApi = { ...matchupApi, "/v1/statistics/brawler/event/result": () => ({ body: eventColt }), "/v1/events/rotation": () => ({ body: rotationEvents }) };
    const sameOverall = { "/v1/statistics/brawler/result": () => ({ body: resultAll }) };

    it("트로피 구간이면 지금 열린 맵 가운데 평소보다 나은 것을 차이가 큰 순으로 첫 HTML 에 그린다", async () => {
      useApi({ ...sameOverall, ...okApi });
      const { serverHtml, errors } = await hydrateAt(() => <BrawlerScreen {...pageData({ renderedAt: NOW })} />, NOW, NOW);
      expect(serverHtml).toContain("현재 진행 중");
      expect(serverHtml).toContain('aria-label="캐빈 피버"');
      expect(errors).toEqual([]);
      expect(eventRows()).toEqual(ROTATION_ROWS);
      expect(within(eventsCard()).getByRole("heading", { level: 2 })).toHaveTextContent("잘 맞는 이벤트 현재 진행 중");
      const table = within(eventsCard()).getByRole("table");
      expect(within(table).getAllByRole("columnheader").map((th) => th.getAttribute("aria-label") ?? th.textContent)).toEqual([
        "이벤트",
        "승률",
        "전체 대비",
        "전투",
      ]);
      const first = within(table).getAllByRole("row")[1];
      expect(within(first).getByText("브롤 하키 · 10시간 남음")).toHaveClass("isg-table__sub");
      expect(first.querySelector(".isg-mode--tile")).toHaveAttribute("data-mode", "brawl-hockey");
      expect(within(first).getByText("49,411")).toBeInTheDocument();
      expect(within(first).getByRole("link")).toHaveAttribute("href", "/events/15001222");
      expect(within(eventsCard()).getByRole("link", { name: "모든 이벤트" })).toHaveAttribute("href", "/events");
    });

    it("경쟁전 구간으로 바꾸면 경쟁전 맵 다섯이고 남은 시간이 없다. 받는 동안은 앞 표와 앞 말이 함께 남는다", async () => {
      const user = userEvent.setup();
      const api = useApi({ ...matchupApi, ...sameOverall, "/v1/statistics/brawler/event/result": () => ({ body: eventColt, wait: 150 }) });
      renderWithProviders(<BrawlerScreen {...pageData()} />);

      await pickTier(user, "신화+");
      const table = () => within(eventsCard()).getByRole("table");
      await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
      // 1인 통계(머리)는 이미 왔어도 이벤트별 통계가 올 때까지 앞 조건의 짝 그대로다
      await waitFor(() => expect(within(hero()).getByText("46.2%")).toBeInTheDocument());
      expect(eventRows()).toEqual(ROTATION_ROWS);
      expect(within(eventsCard()).getByText("현재 진행 중")).toBeInTheDocument();
      expect(within(eventsCard()).queryByText("경쟁전 맵")).toBeNull();

      await waitFor(() => expect(eventRows()).toEqual(RANKED_ROWS));
      expect(table()).not.toHaveAttribute("aria-busy");
      expect(within(eventsCard()).getByText("경쟁전 맵")).toHaveClass("isg-tag");
      expect(within(eventsCard()).queryByText("현재 진행 중")).toBeNull();
      expect(within(eventsCard()).queryByText(/남음/)).toBeNull();
      expect(within(eventsCard()).getByRole("link", { name: "안전지대" })).toHaveAttribute("href", "/events/15000019?tier=RANKED_MYTHIC_PLUS");
      expect(api.calls["/v1/statistics/brawler/event/result"].map((sp) => Object.fromEntries(sp))).toEqual([
        { brawlerId: "16000001", tierRange: "RANKED_MYTHIC_PLUS", patchDate: "2026-11-11" },
      ]);
    });

    // 두 통계는 따로 온다: 다른 구간끼리 뺀 '전체 대비' 를 한순간도 보이지 않는다. 구간마다 값이 달라야 섞인 것이 드러난다.
    it.each([
      ["모든 이벤트 통계", 150, 0],
      ["이벤트별 통계", 0, 150],
    ])("%s 가 늦게 와도 두 값은 늘 같은 구간끼리 뺀다", async (_late, overallWait, eventWait) => {
      const user = userEvent.setup();
      const rankedOverall = { ...resultAll, items: resultAll.items.map((i) => (i.brawler?.id === 16000001 ? { ...i, winRate: 0.4 } : i)) };
      const rankedStats = {
        content: [
          { eventId: 15001222, battleCount: 5000, winRate: 0.9 },
          { eventId: 15000019, battleCount: 1000, winRate: 0.55 },
        ],
      };
      const api = useApi({
        ...matchupApi,
        "/v1/statistics/brawler/result": () => ({ body: rankedOverall, wait: overallWait }),
        "/v1/statistics/brawler/event/result": () => ({ body: rankedStats, wait: eventWait }),
      });
      renderWithProviders(<BrawlerScreen {...pageData()} />);
      const seen = new Set<string>();
      const record = () => void seen.add(JSON.stringify(within(eventsCard()).queryByRole("table") ? eventRows() : null));
      const observer = new MutationObserver(record);
      observer.observe(eventsCard(), { subtree: true, childList: true, characterData: true, attributes: true });

      await pickTier(user, "신화+");
      await waitFor(() => expect(within(eventsCard()).getByRole("table")).toHaveAttribute("aria-busy", "true"));
      // 받는 동안 보이는 것은 앞 구간의 숫자다: 행도 앞 구간의 이벤트 상세로 간다
      expect(within(eventsCard()).getByRole("link", { name: "캐빈 피버" })).toHaveAttribute("href", "/events/15001222");
      await waitFor(() => expect(eventRows()).toEqual([["안전지대", "55.0%", "+15.0%p"]]));
      observer.disconnect();
      expect([...seen]).toEqual([JSON.stringify(ROTATION_ROWS), JSON.stringify([["안전지대", "55.0%", "+15.0%p"]])]);
      expect(api.count("/v1/statistics/brawler/result")).toBe(1);
      expect(api.count("/v1/statistics/brawler/event/result")).toBe(1);
    });

    it("744 미만은 셋과 '이벤트 2개 더 보기' 이고, 승률 아래에 전체 대비를 적는다", async () => {
      const user = userEvent.setup();
      useApi();
      renderWithProviders(<BrawlerScreen {...pageData()} />);
      const rows = () => within(within(eventsCard()).getByRole("table")).getAllByRole("row").slice(1);
      expect(rows().map((r) => r.classList.contains("max-md:hidden"))).toEqual([false, false, false, true, true]);
      expect(within(rows()[0]).getByText("전체 대비 +3.5%p")).toHaveClass("md:hidden");
      const more = within(eventsCard()).getByRole("button", { name: "이벤트 2개 더 보기" });
      expect(more).toHaveAttribute("aria-expanded", "false");
      await user.click(more);
      expect(rows().some((r) => r.classList.contains("max-md:hidden"))).toBe(false);
      expect(within(eventsCard()).getByRole("button", { name: "이벤트 접기" })).toHaveAttribute("aria-expanded", "true");
    });

    it("할 수 있는 이벤트의 통계가 없으면 '데이터가 부족해요', 있는데 나은 것이 없으면 다른 말이다", () => {
      useApi();
      const { unmount } = renderWithProviders(<BrawlerScreen {...pageData({ eventStats: [] })} />);
      expect(within(eventsCard()).getByRole("status")).toHaveTextContent("데이터가 부족해요");
      unmount();
      const worse = [{ eventId: 15001330, battleCount: 107055, winRate: 0.45 }];
      renderWithProviders(<BrawlerScreen {...pageData({ eventStats: worse })} />);
      expect(within(eventsCard()).getByRole("status")).toHaveTextContent("평소보다 승률이 높은 이벤트가 없어요");
    });

    it("앞 조건이 비었어도 다른 조건을 받는 동안은 받는 중이다", async () => {
      const user = userEvent.setup();
      useApi({ ...matchupApi, ...sameOverall, "/v1/statistics/brawler/event/result": () => ({ body: { content: [] }, wait: 150 }) });
      renderWithProviders(<BrawlerScreen {...pageData({ eventStats: [] })} />);
      await pickTier(user, "신화+");
      await waitFor(() => expect(eventsCard().querySelector('[aria-busy="true"]')).not.toBeNull());
      expect(within(eventsCard()).queryByText("데이터가 부족해요")).toBeNull();
      expect(await within(eventsCard()).findByText("데이터가 부족해요")).toBeInTheDocument();
      expect(within(eventsCard()).getByText("경쟁전 맵")).toBeInTheDocument();
    });

    it("서버가 이 통계만 못 받았으면(null) 나머지는 그대로 두고 브라우저가 다시 받는다", async () => {
      const api = useApi({ "/v1/statistics/brawler/event/result": () => ({ body: eventColt, wait: 50 }) });
      renderWithProviders(<BrawlerScreen {...pageData({ eventStats: null })} />);
      expect(within(hero()).getByText("46.2%")).toBeInTheDocument();
      expect(eventsCard().querySelector('[aria-busy="true"]')).not.toBeNull();
      await waitFor(() => expect(eventRows()).toEqual(ROTATION_ROWS));
      expect(api.count("/v1/statistics/brawler/event/result")).toBe(1);
      expect(api.count("/v1/statistics/brawler/result")).toBe(0);
    });

    it("받지 못하면 새 구간의 말과 오류 · [다시 시도] 를 보인다", async () => {
      const user = userEvent.setup();
      useApi({ ...matchupApi, ...sameOverall, "/v1/statistics/brawler/event/result": () => ({ status: 500 }) });
      renderWithProviders(<BrawlerScreen {...pageData()} />);
      await pickTier(user, "신화+");
      expect(await within(eventsCard()).findByRole("status")).toHaveTextContent("통계를 불러오지 못했어요");
      expect(within(eventsCard()).getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
      expect(within(eventsCard()).getByText("경쟁전 맵")).toBeInTheDocument();
      expect(within(eventsCard()).queryByRole("table")).toBeNull();
    });

    it("모든 이벤트 통계만 못 받아도 오류이고, 이 칸의 [다시 시도] 가 그것을 다시 받는다", async () => {
      window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS");
      const user = userEvent.setup();
      let fail = true;
      const api = useApi({ ...okApi, "/v1/statistics/brawler/result": () => (fail ? { status: 500 } : { body: resultAll }) });
      renderWithProviders(<BrawlerScreen {...pageData()} />);
      const retry = await within(eventsCard()).findByRole("button", { name: "다시 시도" });
      fail = false;
      await user.click(retry);
      await waitFor(() => expect(eventRows()).toEqual(ROTATION_ROWS));
      // 받아 둔 이벤트별 통계는 다시 부르지 않는다
      expect(api.count("/v1/statistics/brawler/event/result")).toBe(1);
    });

    describe("쪽을 열어 둔 동안 이벤트가 끝나면", () => {
      const MINUTE = 60_000;
      /** 캐빈 피버만 10분 뒤에 끝나고 나머지는 다섯 시간 뒤다. */
      const open = {
        content: rotationEvents.content.map((r) => ({
          ...r,
          endTime: new Date(NOW + (r.event.id === 15001222 ? 10 : 300) * MINUTE).toISOString(),
        })),
      };
      const next = { content: open.content.filter((r) => r.event.id !== 15001222) };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 픽스처 JSON 을 응답 모양으로 넘긴다
      const data = () => pageData({ rotation: open.content.map((r) => toRotationEvent(r as any)), renderedAt: NOW });
      const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

      // 요청 · waitFor 의 시한은 진짜 시계를 쓴다.
      beforeEach(() => void vi.useFakeTimers({ now: NOW, toFake: ["Date", "setInterval", "clearInterval"] }));
      afterEach(() => {
        focusManager.setFocused(undefined);
        vi.useRealTimers();
      });

      it("종료 시각 바로 뒤에 목록을 다시 받고, 아직 옛 목록이면 1분 뒤 또 받는다", async () => {
        let body: JsonBodyType = open;
        const api = useApi({ "/v1/events/rotation": () => ({ body }) });
        renderWithProviders(<BrawlerScreen {...data()} />);
        await advance(10 * MINUTE);
        expect(api.count("/v1/events/rotation")).toBe(0);
        await advance(2_000);
        await waitFor(() => expect(api.count("/v1/events/rotation")).toBe(1));
        expect(eventRows()[0][0]).toBe("캐빈 피버");
        body = next;
        await advance(MINUTE);
        await waitFor(() => expect(eventRows()[0][0]).toBe("레이어 케이크"));
        expect(api.count("/v1/events/rotation")).toBe(2);
        // 다음 종료 시각까지는 부르지 않는다
        await advance(30 * MINUTE);
        expect(api.count("/v1/events/rotation")).toBe(2);
      });

      it("다른 탭을 보는 동안 끝났으면 돌아왔을 때 받는다", async () => {
        const api = useApi({ "/v1/events/rotation": () => ({ body: next }) });
        renderWithProviders(<BrawlerScreen {...data()} />);
        act(() => focusManager.setFocused(false));
        await advance(30 * MINUTE);
        expect(api.count("/v1/events/rotation")).toBe(0);
        act(() => focusManager.setFocused(true));
        await waitFor(() => expect(eventRows()[0][0]).toBe("레이어 케이크"));
        expect(api.count("/v1/events/rotation")).toBe(1);
      });
    });

    // ISR 쪽은 오래 남는다: 끝난 로테이션을 '현재 진행 중' 으로 두지 않는다.
    it("서버 값이 오래됐으면 로테이션과 이벤트별 통계를 한 번 다시 받아 새 목록으로 바꾼다", async () => {
      const next = { content: rotationEvents.content.filter((r) => r.event.id !== 15001222) };
      const api = useApi({ ...sameOverall, ...okApi, "/v1/events/rotation": () => ({ body: next }) });
      renderWithProviders(<BrawlerScreen {...pageData({ renderedAt: Date.now() - 10 * 60_000 })} />);
      expect(eventRows()[0][0]).toBe("캐빈 피버");
      await waitFor(() => expect(eventRows()[0][0]).toBe("레이어 케이크"));
      expect(api.count("/v1/events/rotation")).toBe(1);
      expect(api.count("/v1/statistics/brawler/event/result")).toBe(1);
      // 경쟁전 맵은 지금 쓰지 않는다
      expect(api.count("/v1/events/ranked")).toBe(0);
    });

    it("이미 끝난 맵에는 남은 시간을 붙이지 않는다", () => {
      useApi();
      // 픽스처의 종료 시각(2026-12-06)은 지금보다 앞이다
      renderWithProviders(<BrawlerScreen {...pageData()} />);
      expect(within(eventsCard()).getByText("브롤 하키")).toHaveClass("isg-table__sub");
      expect(within(eventsCard()).queryByText(/남음|종료/)).toBeNull();
    });
  });

  describe("경쟁전 밴률", () => {
    /** 경쟁전 구간 응답: 모든 줄에 밴률, 콜트는 4.1%. */
    const rankedBody = {
      ...resultAll,
      items: resultAll.items.map((i) => ({ ...i, banRate: i.brawler?.id === 16000001 ? 0.041 : 0.01 })),
    };
    const terms = (dl: Element) => Array.from(dl.querySelectorAll("dt")).map((d) => d.textContent);

    it("밴률이 있으면 1024 이상 머리는 승률 · 픽률 뒤, 지표 카드는 넷째 칸에 밴률", () => {
      useApi();
      renderWithProviders(<BrawlerScreen {...pageData({ stats: toBrawlerResultStats(rankedBody as never) })} />);
      expect(terms(hero())).toEqual(["승률", "픽률", "밴률"]);
      expect(terms(keyCard())).toEqual(["티어", "승률", "픽률", "밴률"]);
      expect(within(keyCard()).getByText("4.1%")).toHaveClass("isg-keys__value");
    });

    it("경쟁전 구간을 받는 동안 띠의 칸은 값이 왔을 때와 같은 넷이고, 트로피 구간이면 셋이다", async () => {
      const user = userEvent.setup();
      useApi({
        "/v1/statistics/brawler/result": (sp) => ({ body: sp.get("tierRange")?.startsWith("RANKED_") ? rankedBody : resultAll, wait: 150 }),
        ...matchupApi,
      });
      renderWithProviders(<BrawlerScreen {...pageData()} />);

      await pick(user, /^티어 구간/, "마스터+");
      await waitFor(() => expect(hero().querySelector('[aria-busy="true"]')).not.toBeNull());
      const loading = headShape();
      expect(loading.mobile).toHaveLength(4);
      expect(loading.desktop).toHaveLength(3);
      await waitFor(() => expect(within(keyCard()).getByText("4.1%")).toBeInTheDocument());
      expect(headShape().mobile).toEqual(loading.mobile);

      await pick(user, /^티어 구간/, "트로피 2,000+");
      await waitFor(() => expect(hero().querySelector('[aria-busy="true"]')).not.toBeNull());
      expect(headShape().mobile).toHaveLength(3);
      expect(headShape().desktop).toHaveLength(2);
    });

    it("경쟁전 구간의 데이터 부족은 머리의 상태 칸이 지표 셋의 폭(data-keys=3)을 차지한다", async () => {
      const user = userEvent.setup();
      useApi({ "/v1/statistics/brawler/result": () => ({ body: { ...rankedBody, items: [] } }), ...matchupApi });
      renderWithProviders(<BrawlerScreen {...pageData()} />);
      await pick(user, /^티어 구간/, "마스터+");
      expect((await within(hero()).findByRole("status")).parentElement).toHaveAttribute("data-keys", "3");
      expect(within(keyCard()).getByRole("status").parentElement).not.toHaveAttribute("data-keys");
    });
  });

  it("머리 줄이 없거나 티어가 없으면 두 자리 모두 지표 대신 '데이터가 부족해요' 한 줄이다", () => {
    useApi();
    const items = STATS.items.map((i) => (i.brawler?.id === 16000001 ? { ...i, tier: null } : i));
    const { container } = renderWithProviders(<BrawlerScreen {...pageData({ stats: { ...STATS, items } })} />);
    for (const head of heads()) {
      const status = within(head).getByRole("status");
      expect(status).toHaveTextContent("데이터가 부족해요");
      expect(status.parentElement!.querySelector("svg")).toHaveClass("lucide-circle-dashed");
      expect(status.parentElement).not.toHaveAttribute("data-keys");
      expect(within(head).queryByRole("button", { name: "다시 시도" })).toBeNull();
      expect(within(head).queryByText("티어")).toBeNull();
    }
    expect(container.querySelectorAll("dl.isg-keys")).toHaveLength(0);
    expect(screen.queryByText(/최근 업데이트/)).toBeNull();
  });

  it("머리 지표를 못 받으면 두 자리 모두 '통계를 불러오지 못했어요' + [다시 시도]", async () => {
    window.history.replaceState(null, "", "/brawlers/16000001?tier=TROPHY_2000_PLUS");
    useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    for (const head of heads()) {
      expect(await within(head).findByRole("status")).toHaveTextContent("통계를 불러오지 못했어요");
      expect(within(head).getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
      expect(head.querySelector("dl.isg-keys")).toBeNull();
    }
    expect(screen.queryByText(/최근 업데이트/)).toBeNull();
  });

  it("패치가 없으면 통계 준비 중: 두 자리에 상태만 있고 전투 수 · 필터 · 상성 표 · 이벤트 표가 없다. 빌드 · 랭킹은 그대로", () => {
    useApi();
    renderWithProviders(
      <BrawlerScreen {...pageData({ patches: [], stats: null, enemy: null, pair: null, trio: null, eventStats: null })} />,
    );
    for (const head of heads()) {
      expect(within(head).getByRole("status")).toHaveTextContent("통계를 준비하고 있어요");
    }
    expect(within(eventsCard()).getByRole("status")).toHaveTextContent("통계를 준비하고 있어요");
    expect(within(eventsCard()).queryByRole("table")).toBeNull();
    expect(screen.queryByRole("group", { name: "통계 거르기" })).toBeNull();
    expect(screen.queryByText(/최근 업데이트/)).toBeNull();
    expect(screen.queryByRole("table", { name: "콜트에게 어려운 상대" })).toBeNull();
    expect(screen.getByRole("region", { name: "빌드" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "콜트 랭킹" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  });

  it("빌드: 가젯 → 스타파워 → 하이퍼차지 → 기어 → 버피, 트로피 구간을 바꾸면 보유율만 다시 받는다", async () => {
    const user = userEvent.setup();
    const api = useApi({
      "/v1/statistics/brawler/item/ownership": () => ({ body: { ...ownershipColt, gadgets: [{ itemId: 23000273, ownershipRate: 0.5, ownerCount: 1, totalCount: 2 }] }, wait: 50 }),
    });
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    const build = screen.getByRole("region", { name: "빌드" });
    expect(within(build).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "가젯",
      "스타파워",
      "하이퍼차지",
      "기어",
      "버피",
    ]);
    expect(within(build).getByRole("button", { name: /^쾌속 장전기\s?97\.8%/ })).toHaveAttribute("aria-haspopup", "dialog");
    // 기어는 정보 창이 없는 줄, 버피 보유율이 없으면 0% 가 아니라 없음
    expect(within(build).queryByRole("button", { name: /^속도/ })).toBeNull();
    expect(within(build).getByText("하이퍼차지 버피").closest("button")).toHaveTextContent("기록 없음");
    expect(within(build).getByRole("button", { name: "기어 4개 더 보기" })).toHaveAttribute("aria-expanded", "false");

    await pick(user, /트로피 구간/, "브롤러 2,000+");
    expect(window.location.search).toBe("?trophy=TROPHY_2000_PLUS");
    await waitFor(() => expect(within(build).getByRole("button", { name: /^쾌속 장전기\s?50\.0%/ })).toBeInTheDocument());
    expect(api.calls["/v1/statistics/brawler/item/ownership"].map((sp) => Object.fromEntries(sp))).toEqual([
      { brawlerId: "16000001", trophyRange: "TROPHY_2000_PLUS" },
    ]);
    for (const path of STAT_PATHS.slice(0, 4)) expect(api.count(path), path).toBe(0);
  });

  it("정보 문서가 없으면 정보 버튼과 빌드 줄의 정보 창을 두지 않는다", () => {
    useApi();
    renderWithProviders(<BrawlerScreen {...pageData({ info: null })} />);
    expect(screen.queryByRole("button", { name: "콜트 정보" })).toBeNull();
    expect(within(screen.getByRole("region", { name: "빌드" })).queryByRole("button", { name: /쾌속 장전기/ })).toBeNull();
  });

  it("머리의 정보 버튼은 서버가 받은 정보 문서로 다시 받지 않고 창을 연다", async () => {
    const user = userEvent.setup();
    const api = useApi();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    await user.click(screen.getByRole("button", { name: "콜트 정보" }));
    const popover = await screen.findByRole("dialog", { name: "콜트" });
    await waitFor(() => expect(within(popover).queryByText("정보를 불러오지 못했어요")).toBeNull());
    expect(api.count("/v1/brawlers/16000001/info")).toBe(0);
    expect(api.count("/v1/brawlers/16000001")).toBe(0);
  });

  it("랭킹 TOP 5: 글로벌 다섯 줄, 국가를 바꾸면 주소는 그대로 두고 그 국가로 받는다", async () => {
    const user = userEvent.setup();
    const api = useApi({
      "/v1/ranking/brawlers/16000001": (sp) => ({
        body: { content: rankingFixture.content.slice(5, 12).map((r) => ({ ...r, country: sp.get("country") })) },
      }),
    });
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    const ranking = screen.getByRole("table", { name: "콜트 랭킹" });
    expect(within(ranking).getAllByRole("row")).toHaveLength(6);
    expect(within(ranking).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["순위", "플레이어", "트로피"]);
    // 랭킹 화면의 표와 같은 규칙: 앞의 셋은 배지, 변동은 바뀐 줄의 순위 아래. 변동 null(지난 랭킹에 없던 줄)은 '신규'.
    const [first, second, third, fourth] = within(ranking).getAllByRole("row").slice(1);
    const rankOf = (row: HTMLElement) => within(row).getAllByRole("cell")[0];
    expect(within(rankOf(first)).getByRole("img", { name: "1위" })).toBeInTheDocument();
    expect(within(rankOf(first)).getByText("신규 진입")).toHaveClass("isg-sr");
    expect(within(rankOf(second)).getByRole("img", { name: "2위" })).toBeInTheDocument();
    expect(within(rankOf(second)).getByText("1계단 내림")).toBeInTheDocument();
    expect(within(rankOf(third)).getByRole("img", { name: "3위" })).toBeInTheDocument();
    expect(within(rankOf(fourth)).queryByRole("img")).toBeNull();
    // 클럽은 모든 폭에서 이름 아래 작은 줄이다
    expect(within(first).getByText("하늘 모임 1")).toHaveClass("isg-table__sub");
    expect(within(first).getByText("하늘 모임 1")).not.toHaveClass("isg-table__sub-mobile");
    expect(screen.getByRole("link", { name: "전체 랭킹" })).toHaveAttribute("href", "/rankings/brawlers?brawler=16000001");

    await pick(user, /국가/, "한국");
    await waitFor(() =>
      expect(within(screen.getByRole("table", { name: "콜트 랭킹" })).getAllByRole("row")[1]).toHaveTextContent(
        rankingFixture.content[5].player.name,
      ),
    );
    expect(within(screen.getByRole("table", { name: "콜트 랭킹" })).getAllByRole("row")).toHaveLength(6);
    expect(api.calls["/v1/ranking/brawlers/16000001"].map((sp) => sp.get("country"))).toEqual(["kr"]);
    expect(window.location.search).toBe("");
    expect(screen.getByRole("link", { name: "전체 랭킹" })).toHaveAttribute("href", "/rankings/brawlers?brawler=16000001&country=kr");
  });

  it("랭킹 TOP 5: 앞 국가가 0행이면 다른 국가를 받는 동안 '랭킹 기록이 없어요' 가 아니라 받는 중이고, 0행으로 확정되면 그때 빈 화면이다", async () => {
    const user = userEvent.setup();
    useApi({ "/v1/ranking/brawlers/16000001": () => ({ body: { content: [] }, wait: 150 }) });
    const { container } = renderWithProviders(<BrawlerScreen {...pageData({ ranking: [] })} />);
    const card = () => container.querySelector<HTMLElement>("#ranking")!;
    const loading = () => card().querySelector("[aria-busy='true']");
    expect(within(card()).getByText("랭킹 기록이 없어요")).toBeInTheDocument();

    await pick(user, /국가/, "한국");
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(within(card()).queryByText("랭킹 기록이 없어요")).toBeNull();
    expect(await within(card()).findByText("랭킹 기록이 없어요")).toBeInTheDocument();
    expect(loading()).toBeNull();
  });

  it("랭킹 TOP 5: 순위가 그대로인 줄에는 변동을 두지 않는다('–' 없음)", () => {
    useApi();
    const ranking = pageData().ranking.map((r) => ({ ...r, rankChange: 0 }));
    renderWithProviders(<BrawlerScreen {...pageData({ ranking })} />);
    const rows = within(screen.getByRole("table", { name: "콜트 랭킹" })).getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("최근 검색에 이 브롤러가 있으면 받은 값으로 덮어쓰고, 없으면 더하지 않는다", async () => {
    useApi();
    localStorage.setItem(
      RECENTS_KEY,
      JSON.stringify([{ type: "brawler", key: "16000001", name: "옛콜트", imageUrl: null, sub: null, addedAt: 1 }]),
    );
    const { unmount } = renderWithProviders(<BrawlerScreen {...pageData()} />);
    await waitFor(() =>
      expect(readRecents()).toEqual([
        {
          type: "brawler",
          key: "16000001",
          name: "콜트",
          imageUrl: "https://cdn.imstargg.com/brawler/portrait/16000001.webp",
          sub: "대미지 딜러",
          addedAt: 1,
        },
      ]),
    );
    unmount();

    localStorage.clear();
    renderWithProviders(<BrawlerScreen {...pageData()} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(readRecents()).toEqual([]);
  });

  it("상성 · 조합 · 이벤트 · 랭킹 행과 '전체 보기' 대화상자 행은 다른 상세를 미리 받지 않는다", async () => {
    // next/link 의 미리 받기를 실제로 돌린다(src/ds/components/DataTable.prefetch.test.tsx 와 같은 방법): Vitest 의 next/link 는
    // pages 라우터 Link 라 RouterContext 의 router.prefetch 를 부르고, 화면에 보이는 링크 미리 받기는 운영 빌드에서만 돈다.
    useApi();
    const user = userEvent.setup();
    const prefetch = vi.fn(() => Promise.resolve());
    const router = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
    vi.stubEnv("NODE_ENV", "production");
    renderWithProviders(
      <RouterContext.Provider value={router}>
        {/* 대조: 기본 링크가 미리 받아지면 미리 받기가 돌고 있다 */}
        <Link href="/control-detail">대조</Link>
        <BrawlerScreen {...pageData()} />
      </RouterContext.Provider>,
    );
    // 대화상자를 열면 뒤 화면이 접근성 트리에서 빠지므로 랭킹 행을 먼저 본다.
    expect(within(screen.getByRole("table", { name: "콜트 랭킹" })).getAllByRole("link")[0]).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/players\//),
    );
    await user.click(within(screen.getByRole("region", { name: "콜트에게 어려운 상대" })).getByRole("button", { name: "전체 보기" }));
    const dialog = await screen.findByRole("dialog", { name: "콜트에게 어려운 상대" });
    expect(within(dialog).getByRole("link", { name: "미스터 P" })).toHaveAttribute("href", expect.stringMatching(/^\/brawlers\/\d+$/));

    const hrefs = () => prefetch.mock.calls.map((c) => (c as unknown[])[0] as string);
    await waitFor(() => expect(hrefs()).toContain("/control-detail"));
    await new Promise((r) => setTimeout(r, 200));
    // 경로의 '브롤러'(목록) · '전체 랭킹' 같은 다른 링크는 기본 그대로다. 상세 · 플레이어로 가는 행 링크만 끈다.
    expect(hrefs().filter((h) => /^\/(brawlers\/\d+|players\/|events\/\d+)/.test(h))).toEqual([]);
  });
});
