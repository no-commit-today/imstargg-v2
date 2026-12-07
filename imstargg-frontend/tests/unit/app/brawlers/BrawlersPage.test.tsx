import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { server } from "../../../setup/msw";
// 페이지 머리의 헤더 검색 칸이 QueryClient 를 쓴다(Task 16).
import { renderWithProviders } from "../../../setup/renderWithProviders";
import Page from "@app/brawlers/page";

// 실패를 삼키는 catch 가 부르는 unstable_rethrow 는 진짜를 쓴다
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/brawlers",
  useSearchParams: () => new URLSearchParams(),
}));

// Radix Select 가 jsdom 에 없는 Pointer Capture API 를 요구한다
beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
];

const BRAWLER = {
  id: 1,
  name: { ko: "샐리" },
  rarity: "STARTING",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
};

const STATS = {
  totalBattleCount: 1000,
  items: [
    {
      brawler: BRAWLER,
      battleCount: 100,
      pickRate: 0.1,
      winRate: 0.55,
      starPlayerRate: 0.2,
      tierScore: 1,
      tier: "A",
    },
  ],
};

let statsUrls: string[] = [];

function useHandlers(options: {
  patches?: Response | typeof PATCHES;
  statsStatus?: number;
} = {}) {
  server.use(
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [BRAWLER] })),
    http.get("*/v1/statistics/patches", () => {
      if (options.patches instanceof Response) return options.patches;
      return HttpResponse.json({ content: options.patches ?? PATCHES });
    }),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      statsUrls.push(request.url);
      if (options.statsStatus) return new HttpResponse(null, { status: options.statsStatus });
      return HttpResponse.json(STATS);
    }),
  );
}

async function renderPage(searchParams: Record<string, string> = {}) {
  renderWithProviders(await Page({ searchParams: Promise.resolve(searchParams) }));
}

beforeEach(() => {
  statsUrls = [];
});

describe("브롤러 목록 화면", () => {
  it("주소에 패치가 없으면 가장 최근 패치로 조회한다", async () => {
    useHandlers();
    await renderPage();

    expect(statsUrls).toHaveLength(1);
    const url = new URL(statsUrls[0]);
    expect(url.searchParams.get("patchDate")).toBe("2026-11-11");
    expect(screen.getByText("샐리")).toBeInTheDocument();
  });

  it("주소의 패치로 조회한다", async () => {
    useHandlers();
    await renderPage({ patch: "2026-11-03" });

    expect(new URL(statsUrls[0]).searchParams.get("patchDate")).toBe("2026-11-03");
  });

  it("주소의 패치가 목록에 없으면 가장 최근 패치로 조회한다", async () => {
    useHandlers();
    await renderPage({ patch: "2026-10-01" });

    expect(new URL(statsUrls[0]).searchParams.get("patchDate")).toBe("2026-11-11");
  });

  it("옛 date 파라미터는 무시한다", async () => {
    useHandlers();
    await renderPage({ date: "LAST_WEEK" });

    const url = new URL(statsUrls[0]);
    expect(url.searchParams.get("patchDate")).toBe("2026-11-11");
  });

  it("옛 view 파라미터가 있어도 브롤러 표를 보인다", async () => {
    useHandlers();
    await renderPage({ view: "pair" });

    expect(screen.getByText("샐리")).toBeInTheDocument();
  });

  it("패치 목록이 비었으면 준비 안내를 보이고 통계를 요청하지 않는다", async () => {
    useHandlers({ patches: [] });
    await renderPage();

    expect(statsUrls).toHaveLength(0);
    expect(screen.getByText("통계를 준비하고 있습니다")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "브롤러 메타" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "패치 선택" })).not.toBeInTheDocument();
  });

  it("패치 목록을 못 받으면 준비 안내를 보인다", async () => {
    useHandlers({ patches: new HttpResponse(null, { status: 500 }) });
    await renderPage();

    expect(statsUrls).toHaveLength(0);
    expect(screen.getByText("통계를 준비하고 있습니다")).toBeInTheDocument();
  });

  it.each([404, 500])("통계를 못 받으면(%i) 준비 안내를 보인다", async (status) => {
    useHandlers({ statsStatus: status });
    await renderPage();

    expect(screen.getByText("통계를 준비하고 있습니다")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "브롤러 메타" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toBeInTheDocument();
  });
});
