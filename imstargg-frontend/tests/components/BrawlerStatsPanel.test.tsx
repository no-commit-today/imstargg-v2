import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../setup/msw";
import { renderWithProviders } from "../setup/renderWithProviders";
import { BrawlerStatsPanel } from "@app/brawlers/[id]/_components/BrawlerStatsPanel";
import type { Brawler } from "@/domain/brawler/types";
import type { StatsPatch } from "@/domain/statistics/patch";

beforeAll(() => {
  // Radix Select 가 jsdom 에 없는 Pointer Capture API 를 요구한다
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

const PATH = "/brawlers/16000000";

let statsUrls: URL[] = [];

beforeEach(() => {
  // 테스트 간 URL(쿼리스트링) 오염 방지 — 패널이 mount 시 URL 을 읽는다
  window.history.replaceState(null, "", PATH);
  statsUrls = [];
});

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
];

const self: Brawler = { id: 16000000, name: "브롤러", rarity: "EPIC", role: "TANK", portraitImageUrl: null };
const shelly: Brawler = { id: 16000001, name: "쉘리", rarity: "EPIC", role: "TANK", portraitImageUrl: null };

const initial = {
  pair: [
    {
      brawler: self,
      pairBrawler: shelly,
      battleCount: 100,
      pickRate: 0.1,
      winRate: 0.55,
    },
  ],
  trio: [],
  enemy: [],
};

/** 응답의 짝 브롤러 이름에 요청의 티어와 패치일을 넣어, 화면의 줄이 어느 요청의 응답인지 보이게 한다. */
function filterOf(url: URL): string {
  return `${url.searchParams.get("tierRange")} ${url.searchParams.get("patchDate")}`;
}

function useStatsHandlers(options: { status?: number } = {}) {
  const record = (url: string) => {
    const parsed = new URL(url);
    statsUrls.push(parsed);
    return parsed;
  };
  server.use(
    http.get("*/v1/statistics/brawler/pair/result", ({ request }) => {
      const url = record(request.url);
      if (options.status) return new HttpResponse(null, { status: options.status });
      // MSW 는 raw DTO 를 반환해야 한다 — BrawlerResponse.name 은
      // string 이 아니라 MessagesResponse(Record<Language, string>).
      return HttpResponse.json({
        content: [
          {
            brawler: { ...self, name: { ko: self.name } },
            pairBrawler: { id: 16000002, name: { ko: filterOf(url) }, rarity: "EPIC", role: "TANK", portraitImageUrl: null },
            battleCount: 42,
            pickRate: 0.1,
            winRate: 0.61,
          },
        ],
      });
    }),
    http.get("*/v1/statistics/brawler/trio/result", ({ request }) => {
      record(request.url);
      if (options.status) return new HttpResponse(null, { status: options.status });
      return HttpResponse.json({ content: [] });
    }),
    http.get("*/v1/statistics/brawler/enemy/result", ({ request }) => {
      record(request.url);
      if (options.status) return new HttpResponse(null, { status: options.status });
      return HttpResponse.json({ content: [] });
    }),
  );
}

async function pickPatch(label: string) {
  await userEvent.click(screen.getByRole("combobox", { name: "패치 선택" }));
  await userEvent.click(await screen.findByRole("option", { name: label }));
}

async function pickTier(label: RegExp) {
  await userEvent.click(screen.getByRole("combobox", { name: "티어 범위 선택" }));
  await userEvent.click(await screen.findByRole("option", { name: label }));
}

/** 세 통계(2인·3인·상대)의 요청이 모두 기록될 때까지 기다린다. */
async function waitForStatsRequests(count: number) {
  await waitFor(() => expect(statsUrls).toHaveLength(count));
}

function renderPanel(patches: StatsPatch[] = PATCHES, init: typeof initial | null = initial) {
  return renderWithProviders(
    <BrawlerStatsPanel brawlerId={16000000} patches={patches} initial={init} />,
  );
}

describe("BrawlerStatsPanel", () => {
  it("미리 받은 통계를 가장 최근 패치로 보인다", async () => {
    useStatsHandlers();
    renderPanel();

    expect(await screen.findByText("쉘리")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 11일 패치");

    // 마운트 때 요청이 나갔다면 티어를 바꾼 요청보다 먼저 기록된다
    await pickTier(/트로피 3,000\+/);
    expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-11")).toBeInTheDocument();
    await waitForStatsRequests(3);
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_3000_PLUS 2026-11-11"));
  });

  it("3인 조합 제목이 보인다", async () => {
    renderPanel();
    expect(await screen.findByRole("heading", { name: "3인 조합" })).toBeInTheDocument();
  });

  it("일별 트렌드가 없다", async () => {
    renderPanel();
    await screen.findByText("쉘리");
    expect(screen.queryByText("일별 트렌드")).not.toBeInTheDocument();
    expect(screen.queryByText(/차트 불러오는 중/)).not.toBeInTheDocument();
  });

  it("일별 통계를 요청하지 않는다", async () => {
    let dailyRequests = 0;
    useStatsHandlers();
    server.use(
      http.get("*/v1/statistics/brawler/result/daily", () => {
        dailyRequests += 1;
        return HttpResponse.json({ content: [] });
      }),
    );

    renderPanel();
    await pickTier(/트로피 3,000\+/);

    expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-11")).toBeInTheDocument();
    await waitForStatsRequests(3);
    expect(dailyRequests).toBe(0);
  });

  it("패치를 바꾸면 그 패치일로 다시 조회하고 주소에 patch 가 들어간다", async () => {
    useStatsHandlers();
    renderPanel();

    await pickPatch("11월 3일 패치");

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    await waitForStatsRequests(3);
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_1000_PLUS 2026-11-03"));
    expect(statsUrls.some((u) => u.searchParams.has("dateRange"))).toBe(false);
    const sp = new URLSearchParams(window.location.search);
    expect(sp.get("patch")).toBe("2026-11-03");
    expect(sp.has("tier")).toBe(false);
  });

  it("가장 최근 패치로 돌아오면 주소에서 patch 가 빠진다", async () => {
    window.history.replaceState(null, "", `${PATH}?patch=2026-11-03&date=LAST_WEEK`);
    useStatsHandlers();
    renderPanel();
    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    await waitForStatsRequests(3);

    await pickPatch("11월 11일 패치");

    expect(await screen.findByText("쉘리")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it.each(["?patch=2026-10-01", "?date=LAST_WEEK"])(
    "주소의 패치가 목록에 없으면 가장 최근 패치로 조회한다 (%s)",
    async (search) => {
      window.history.replaceState(null, "", `${PATH}${search}`);
      useStatsHandlers();
      renderPanel();

      expect(await screen.findByText("쉘리")).toBeInTheDocument();
      expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 11일 패치");

      // 마운트 때 다시 조회했다면 티어를 바꾼 요청보다 먼저 기록된다
      await pickTier(/트로피 3,000\+/);
      expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-11")).toBeInTheDocument();
      await waitForStatsRequests(3);
      expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_3000_PLUS 2026-11-11"));
    },
  );

  it("주소의 패치가 목록의 다른 패치면 그 패치일로 조회한다", async () => {
    window.history.replaceState(null, "", `${PATH}?patch=2026-11-03`);
    useStatsHandlers();
    renderPanel();

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    expect(screen.queryByText("쉘리")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 3일 패치");
    await waitForStatsRequests(3);
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_1000_PLUS 2026-11-03"));
  });

  it("티어를 바꾸면 패치는 그대로 두고 다시 조회한다", async () => {
    window.history.replaceState(null, "", `${PATH}?patch=2026-11-03`);
    useStatsHandlers();
    renderPanel();
    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    await waitForStatsRequests(3);
    statsUrls = [];

    await pickTier(/트로피 3,000\+/);

    expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-03")).toBeInTheDocument();
    await waitForStatsRequests(3);
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_3000_PLUS 2026-11-03"));
    const sp = new URLSearchParams(window.location.search);
    expect(sp.get("tier")).toBe("TROPHY_3000_PLUS");
    expect(sp.get("patch")).toBe("2026-11-03");
  });

  it("패치 목록이 비었으면 준비 안내를 보이고 통계를 요청하지 않는다", async () => {
    useStatsHandlers();
    renderPanel([], null);

    expect(await screen.findByText("통계를 준비하고 있습니다")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "통계" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "패치 선택" })).not.toBeInTheDocument();
    expect(statsUrls).toHaveLength(0);
  });

  it("통계를 못 받으면 준비 안내를 보인다", async () => {
    useStatsHandlers({ status: 500 });
    renderPanel(PATCHES, null);

    expect(await screen.findByText("통계를 준비하고 있습니다")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toBeInTheDocument();
    await waitForStatsRequests(3);
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_1000_PLUS 2026-11-11"));
  });
});
