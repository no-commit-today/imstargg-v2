import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { server } from "../../../setup/msw";
import type { ReactElement } from "react";
import { renderWithProviders as renderLegacy } from "../../../setup/renderWithProvidersLegacy";
import { RouterProvider, fakeRouter } from "../../../setup/nextRouter";
import Page from "@app/brawlers/[id]/page";

// Radix Select 가 jsdom 에 없는 Pointer Capture API 를 요구한다
beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

const BRAWLER_ID = "16000000";

// 페이지 머리의 헤더(뒤로 · 검색 칸)가 앱 라우터를 쓴다(Task 16).
function renderWithProviders(ui: ReactElement) {
  return renderLegacy(
    <RouterProvider router={fakeRouter()} pathname={`/brawlers/${BRAWLER_ID}`}>
      {ui}
    </RouterProvider>,
  );
}
const PREPARING_NOTICE = "통계를 준비하고 있습니다";

const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
];

const BRAWLER = {
  id: Number(BRAWLER_ID),
  name: { ko: "쉘리" },
  rarity: "STARTING",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
};

const STATS_PATHS = [
  "*/v1/statistics/brawler/pair/result",
  "*/v1/statistics/brawler/trio/result",
  "*/v1/statistics/brawler/enemy/result",
];

let statsUrls: URL[] = [];
let infoUrls: URL[] = [];

function filterOf(url: URL): string {
  return `${url.searchParams.get("tierRange")} ${url.searchParams.get("patchDate")}`;
}

function useHandlers(options: { patches?: typeof PATCHES; statsStatus?: number } = {}) {
  server.use(
    http.get("*/v1/brawlers/:id", () =>
      HttpResponse.json({
        brawler: BRAWLER,
        items: { gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null },
      }),
    ),
    // 옛 백엔드에는 정보 주소가 없다
    http.get("*/v1/brawlers/:id/info", ({ request }) => {
      infoUrls.push(new URL(request.url));
      return new HttpResponse(null, { status: 404 });
    }),
    http.get("*/v1/statistics/brawler/item/ownership", () =>
      HttpResponse.json({ gears: [], gadgets: [], starPowers: [], hyperCharges: [], buffies: [] }),
    ),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({ content: options.patches ?? PATCHES }),
    ),
    ...STATS_PATHS.map((path) =>
      http.get(path, ({ request }) => {
        statsUrls.push(new URL(request.url));
        if (options.statsStatus) return new HttpResponse(null, { status: options.statsStatus });
        return HttpResponse.json({ content: [] });
      }),
    ),
  );
}

async function loadPage() {
  return Page({ params: Promise.resolve({ id: BRAWLER_ID }) });
}

beforeEach(() => {
  statsUrls = [];
  infoUrls = [];
  window.history.replaceState(null, "", `/brawlers/${BRAWLER_ID}`);
});

describe("브롤러 상세 화면", () => {
  it("2인·3인·상대 통계가 500 이어도 렌더가 던지지 않고 준비 안내를 보인다", async () => {
    useHandlers({ statsStatus: 500 });

    const ui = await loadPage();

    // 서버는 가장 최근 패치와 기본 티어로 세 통계를 받으려 했다
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_1000_PLUS 2026-11-11"));

    const { queryClient } = renderWithProviders(ui);

    // 미리 받은 통계가 없어(null) 화면이 마운트 뒤에 다시 요청하고, 그것도 실패로 끝난다
    await waitFor(() => expect(statsUrls).toHaveLength(6));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByText(PREPARING_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "통계" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toBeInTheDocument();
  });

  it("패치 목록이 비면 통계를 요청하지 않는다", async () => {
    useHandlers({ patches: [] });

    const ui = await loadPage();
    expect(statsUrls).toHaveLength(0);

    renderWithProviders(ui);

    expect(screen.getByText(PREPARING_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "패치 선택" })).not.toBeInTheDocument();
    expect(statsUrls).toHaveLength(0);
  });

  it("정보 주소가 404 여도 페이지가 지금처럼 그려진다", async () => {
    useHandlers();

    const ui = await loadPage();
    expect(infoUrls.map((url) => url.pathname)).toEqual([`/v1/brawlers/${BRAWLER_ID}/info`]);

    renderWithProviders(ui);

    expect(screen.getByRole("heading", { level: 1, name: "쉘리" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "상세" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "통계" })).toBeInTheDocument();
  });
});
