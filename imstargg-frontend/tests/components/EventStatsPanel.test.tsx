import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { server } from "../setup/msw";
import { renderWithProviders } from "../setup/renderWithProviders";
import { EventStatsPanel } from "@app/events/[id]/_components/EventStatsPanel";
import type { BrawlerResultStatistics } from "@/domain/statistics/types";
import type { Brawler } from "@/domain/brawler/types";
import type { StatsPatch } from "@/domain/statistics/patch";

beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

const PATH = "/events/15001021";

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
const demian: Brawler = { id: 16000104, name: "데미안", rarity: "EPIC", role: "TANK", portraitImageUrl: null };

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

function useResultHandler() {
  server.use(
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      const url = new URL(request.url);
      statsUrls.push(url);
      return HttpResponse.json({
        totalBattleCount: 500,
        items: [
          {
            brawler: { id: 16000001, name: { ko: filterOf(url) }, rarity: "EPIC", role: "TANK", portraitImageUrl: null },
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

async function pick(combobox: string, option: string | RegExp) {
  await userEvent.click(screen.getByRole("combobox", { name: combobox }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

function renderResultPanel() {
  return renderWithProviders(
    <EventStatsPanel
      eventId={15001021}
      resultType="RESULT"
      patches={PATCHES}
      initialResult={initialResult}
      initialRank={null}
    />,
  );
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
    expect(statsUrls[0].searchParams.has("dateRange")).toBe(false);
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
});
