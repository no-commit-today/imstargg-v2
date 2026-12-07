import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { server } from "../setup/msw";
import { renderWithProviders } from "../setup/renderWithProvidersLegacy";
import { EventStatsPanel } from "@app/events/[id]/_components/EventStatsPanel";
import type { BrawlerRankStats, BrawlerResultStatistics } from "@/domains/statistics/model";
import type { Brawler } from "@/domains/brawler/model";
import type { StatsPatch } from "@/domains/statistics/patch";

beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

const PATH = "/events/15001021";
const PREPARING_NOTICE = "통계를 준비하고 있습니다";
const EMPTY_TABLE_NOTICE = "해당 조건에 통계 데이터가 없습니다.";

let statsUrls: URL[] = [];

beforeEach(() => {
  window.history.replaceState(null, "", PATH);
  statsUrls = [];
});

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
];

// 도메인(매핑 후) Brawler — name 은 평문 string
const demian: Brawler = { id: 16000104, name: "데미안", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };

const initialResult: BrawlerResultStatistics = {
  totalBattleCount: 1000,
  items: [
    {
      brawler: demian,
      battleCount: 275,
      pickRate: 0.03,
      winRate: 0.713,
      starPlayerRate: 0.276,
      tierScore: 100,
      tier: "S",
    },
  ],
};

/** 응답의 브롤러 이름에 요청의 티어와 패치일을 넣어, 화면의 줄이 어느 요청의 응답인지 보이게 한다. */
function filterOf(url: URL): string {
  return `${url.searchParams.get("tierRange")} ${url.searchParams.get("patchDate")}`;
}

/** 테스트가 풀어 줄 때까지 응답을 붙잡아 두는 문. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

function useResultHandler(until?: Promise<void>) {
  server.use(
    http.get("*/v1/statistics/brawler/result", async ({ request }) => {
      const url = new URL(request.url);
      statsUrls.push(url);
      await until;
      return HttpResponse.json({
        totalBattleCount: 500,
        items: [
          {
            brawler: { id: 16000001, name: { ko: filterOf(url) }, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null },
            battleCount: 100,
            pickRate: 0.1,
            winRate: 0.55,
            starPlayerRate: 0.2,
            tierScore: 1,
            tier: "A",
          },
        ],
      });
    }),
  );
}

/** 순위형 응답의 브롤러 이름에도 요청의 티어와 패치일을 넣는다. 결과형 요청은 따로 센다. */
function useRankHandlers() {
  const resultUrls: URL[] = [];
  server.use(
    http.get("*/v1/statistics/brawler/rank", ({ request }) => {
      const url = new URL(request.url);
      statsUrls.push(url);
      return HttpResponse.json({
        content: [
          {
            brawler: { id: 16000001, name: { ko: filterOf(url) }, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null },
            totalBattleCount: 80,
            averageRank: 3.2,
          },
        ],
      });
    }),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      resultUrls.push(new URL(request.url));
      return HttpResponse.json({ totalBattleCount: 0, items: [] });
    }),
  );
  return { resultUrls };
}

/** 뒤로·앞으로 가기처럼 주소를 바꾼다. jsdom 의 pushState 는 popstate 를 내지 않아 직접 낸다. */
function goTo(url: string) {
  window.history.pushState(null, "", url);
  act(() => {
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

/** 그 글자가 든 통계 표의 aria-busy 값. 앞 필터의 숫자를 보이는 동안 "true" 다. */
function statsBusy(text: string): string | null | undefined {
  return screen.getByText(text).closest("[aria-busy]")?.getAttribute("aria-busy");
}

async function pick(combobox: string, option: string | RegExp) {
  await userEvent.click(screen.getByRole("combobox", { name: combobox }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

function resultPanel(initial: BrawlerResultStatistics | null = initialResult) {
  return (
    <EventStatsPanel
      eventId={15001021}
      resultType="RESULT"
      patches={PATCHES}
      initialResult={initial}
      initialRank={null}
    />
  );
}

function renderResultPanel(initial: BrawlerResultStatistics | null = initialResult) {
  return renderWithProviders(resultPanel(initial));
}

describe("EventStatsPanel (결과형)", () => {
  it("초기 통계를 렌더한다", async () => {
    renderResultPanel();
    expect(await screen.findByText("데미안")).toBeInTheDocument();
  });

  it("통계 행은 브롤러 상세 링크다", async () => {
    renderResultPanel();

    const link = await screen.findByRole("link", { name: /데미안/ });
    expect(link).toHaveAttribute("href", "/brawlers/16000104");
    expect(screen.queryByRole("button", { pressed: false })).toBeNull();
  });

  it("패치를 바꾸면 그 패치일로 다시 조회한다", async () => {
    useResultHandler();
    renderResultPanel();

    await pick("패치 선택", "11월 3일 패치");

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    await waitFor(() => expect(statsUrls).toHaveLength(1));
    expect(statsUrls.map(filterOf)).toEqual(["TROPHY_1000_PLUS 2026-11-03"]);
    expect(statsUrls[0].searchParams.get("eventId")).toBe("15001021");
    expect(new URLSearchParams(window.location.search).get("patch")).toBe("2026-11-03");
  });

  it("주소의 패치가 목록에 없으면 가장 최근 패치로 조회한다", async () => {
    window.history.replaceState(null, "", `${PATH}?patch=2026-10-01`);
    useResultHandler();
    renderResultPanel();

    expect(await screen.findByText("데미안")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 11일 패치");

    // 마운트 때 다시 조회했다면 티어를 바꾼 요청보다 먼저 기록된다
    await pick("티어 범위 선택", /트로피 3,000\+/);
    expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-11")).toBeInTheDocument();
    await waitFor(() => expect(statsUrls).toHaveLength(1));
    expect(statsUrls.map(filterOf)).toEqual(["TROPHY_3000_PLUS 2026-11-11"]);
  });

  it("뒤로 가기로 주소가 바뀌면 티어와 패치를 함께 주소에 맞춘다", async () => {
    useResultHandler();
    renderResultPanel();
    expect(await screen.findByText("데미안")).toBeInTheDocument();

    goTo(`${PATH}?tier=TROPHY_3000_PLUS&patch=2026-11-03`);

    expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-03")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "티어 범위 선택" })).toHaveTextContent("트로피 3,000+");
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 3일 패치");
    // 티어와 패치를 따로 맞췄다면 한쪽만 바뀐 요청이 먼저 기록된다
    await waitFor(() => expect(statsUrls).toHaveLength(1));
    expect(statsUrls.map(filterOf)).toEqual(["TROPHY_3000_PLUS 2026-11-03"]);

    goTo(PATH);

    expect(await screen.findByText("데미안")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "티어 범위 선택" })).toHaveTextContent("트로피 1,000+");
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 11일 패치");
  });

  it("패치를 바꾸면 응답 전까지 앞 패치의 표를 흐리게 두고, 응답이 오면 되돌린다", async () => {
    const responses = gate();
    useResultHandler(responses.opened);
    renderResultPanel();
    expect(await screen.findByText("데미안")).toBeInTheDocument();
    expect(statsBusy("데미안")).toBe("false");

    await pick("패치 선택", "11월 3일 패치");

    // 요청은 핸들러에 닿았고 응답은 아직이다 — 앞 패치의 줄이 새 패치 라벨 아래 남는다
    await waitFor(() => expect(statsUrls).toHaveLength(1));
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 3일 패치");
    expect(statsBusy("데미안")).toBe("true");

    responses.open();

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    expect(statsBusy("TROPHY_1000_PLUS 2026-11-03")).toBe("false");
  });

  it("통계가 다시 쌓이지 않은 구간은 줄 없는 응답이 와도 준비 안내 대신 빈 표 문구를 보인다", async () => {
    server.use(
      http.get("*/v1/statistics/brawler/result", ({ request }) => {
        statsUrls.push(new URL(request.url));
        return HttpResponse.json({ totalBattleCount: 0, items: [] });
      }),
    );
    renderResultPanel();
    expect(await screen.findByText("데미안")).toBeInTheDocument();

    await pick("티어 범위 선택", /트로피 2,500\+/);

    expect(await screen.findByText(EMPTY_TABLE_NOTICE)).toBeInTheDocument();
    expect(statsUrls.map(filterOf)).toEqual(["TROPHY_2500_PLUS 2026-11-11"]);
    expect(screen.queryByText(PREPARING_NOTICE)).not.toBeInTheDocument();
  });

  it("미리 받은 통계가 없으면 응답 전까지 준비 안내를 보이고, 응답이 오면 표를 보인다", async () => {
    // 프리렌더 HTML(마운트 전)에도 준비 안내가 들어간다
    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>{resultPanel(null)}</QueryClientProvider>,
    );
    expect(html).toContain(PREPARING_NOTICE);
    expect(html).not.toContain(EMPTY_TABLE_NOTICE);

    const responses = gate();
    useResultHandler(responses.opened);
    renderResultPanel(null);

    // 요청은 핸들러에 닿았고 응답은 아직이다
    await waitFor(() => expect(statsUrls).toHaveLength(1));
    expect(screen.getByText(PREPARING_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TABLE_NOTICE)).not.toBeInTheDocument();

    responses.open();

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-11")).toBeInTheDocument();
    expect(screen.queryByText(PREPARING_NOTICE)).not.toBeInTheDocument();
  });
});

const initialRank: BrawlerRankStats[] = [{ brawler: demian, totalBattleCount: 300, averageRank: 2.4 }];

function renderRankPanel() {
  return renderWithProviders(
    <EventStatsPanel
      eventId={15001021}
      resultType="RANK"
      patches={PATCHES}
      initialResult={null}
      initialRank={initialRank}
    />,
  );
}

describe("EventStatsPanel (순위형)", () => {
  it("미리 받은 순위 통계를 보이고 마운트 뒤 다시 조회하지 않는다", async () => {
    const { resultUrls } = useRankHandlers();
    renderRankPanel();

    expect(await screen.findByText("데미안")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "이벤트 통계 (순위형)" })).toBeInTheDocument();
    expect(screen.queryByText(PREPARING_NOTICE)).not.toBeInTheDocument();

    // 마운트 때 다시 조회했다면 티어를 바꾼 요청보다 먼저 기록된다
    await pick("티어 범위 선택", /트로피 3,000\+/);
    expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-11")).toBeInTheDocument();
    await waitFor(() => expect(statsUrls).toHaveLength(1));
    expect(statsUrls.map(filterOf)).toEqual(["TROPHY_3000_PLUS 2026-11-11"]);
    expect(statsUrls[0].searchParams.get("eventId")).toBe("15001021");
    // 순위형은 결과형 통계를 요청하지 않는다
    expect(resultUrls).toHaveLength(0);
  });
});
