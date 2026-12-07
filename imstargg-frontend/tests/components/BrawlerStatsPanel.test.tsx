import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { server } from "../setup/msw";
import { renderWithProviders } from "../setup/renderWithProvidersLegacy";
import { BrawlerStatsPanel } from "@app/brawlers/[id]/_components/BrawlerStatsPanel";
import type { Brawler } from "@/domains/brawler/model";
import type { StatsPatch } from "@/domains/statistics/patch";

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
const PREPARING_NOTICE = "통계를 준비하고 있습니다";
const EMPTY_TABLE_NOTICE = "데이터가 부족합니다.";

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

const self: Brawler = { id: 16000000, name: "브롤러", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };
const shelly: Brawler = { id: 16000001, name: "쉘리", rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null };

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

/** 테스트가 풀어 줄 때까지 응답을 붙잡아 두는 문. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

function useStatsHandlers(options: { status?: number; until?: Promise<void>; empty?: boolean } = {}) {
  const record = async (url: string) => {
    const parsed = new URL(url);
    statsUrls.push(parsed);
    await options.until;
    return parsed;
  };
  server.use(
    http.get("*/v1/statistics/brawler/pair/result", async ({ request }) => {
      const url = await record(request.url);
      if (options.status) return new HttpResponse(null, { status: options.status });
      if (options.empty) return HttpResponse.json({ content: [] });
      // MSW 는 raw DTO 를 반환해야 한다 — BrawlerResponse.name 은
      // string 이 아니라 MessagesResponse(Partial<Record<Language, string>>).
      return HttpResponse.json({
        content: [
          {
            brawler: { ...self, name: { ko: self.name } },
            pairBrawler: { id: 16000002, name: { ko: filterOf(url) }, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null },
            battleCount: 42,
            pickRate: 0.1,
            winRate: 0.61,
          },
        ],
      });
    }),
    http.get("*/v1/statistics/brawler/trio/result", async ({ request }) => {
      await record(request.url);
      if (options.status) return new HttpResponse(null, { status: options.status });
      return HttpResponse.json({ content: [] });
    }),
    http.get("*/v1/statistics/brawler/enemy/result", async ({ request }) => {
      await record(request.url);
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

/** 뒤로·앞으로 가기처럼 주소를 바꾼다. jsdom 의 pushState 는 popstate 를 내지 않아 직접 낸다. */
function goTo(url: string) {
  window.history.pushState(null, "", url);
  act(() => {
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

/** 그 글자가 든 통계 표 묶음의 aria-busy 값. 앞 필터의 숫자를 보이는 동안 "true" 다. */
function statsBusy(text: string): string | null | undefined {
  return screen.getByText(text).closest("[aria-busy]")?.getAttribute("aria-busy");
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

  it("뒤로 가기로 주소가 바뀌면 티어와 패치를 함께 주소에 맞춘다", async () => {
    useStatsHandlers();
    renderPanel();
    expect(await screen.findByText("쉘리")).toBeInTheDocument();

    goTo(`${PATH}?tier=TROPHY_3000_PLUS&patch=2026-11-03`);

    expect(await screen.findByText("TROPHY_3000_PLUS 2026-11-03")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "티어 범위 선택" })).toHaveTextContent("트로피 3,000+");
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 3일 패치");
    // 티어와 패치를 따로 맞췄다면 한쪽만 바뀐 요청이 먼저 기록된다
    await waitForStatsRequests(3);
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_3000_PLUS 2026-11-03"));

    goTo(PATH);

    expect(await screen.findByText("쉘리")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "티어 범위 선택" })).toHaveTextContent("트로피 1,000+");
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 11일 패치");
  });

  it("패치를 바꾸면 응답 전까지 앞 패치의 표를 흐리게 두고, 응답이 오면 되돌린다", async () => {
    const responses = gate();
    useStatsHandlers({ until: responses.opened });
    renderPanel();
    expect(await screen.findByText("쉘리")).toBeInTheDocument();
    expect(statsBusy("쉘리")).toBe("false");

    await pickPatch("11월 3일 패치");

    // 요청은 핸들러에 닿았고 응답은 아직이다 — 앞 패치의 줄이 새 패치 라벨 아래 남는다
    await waitForStatsRequests(3);
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 3일 패치");
    expect(statsBusy("쉘리")).toBe("true");

    responses.open();

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    expect(statsBusy("TROPHY_1000_PLUS 2026-11-03")).toBe("false");
  });

  it("주소에 다른 패치를 담아 들어오면 그 패치의 응답 전까지 미리 받은 표를 흐리게 둔다", async () => {
    window.history.replaceState(null, "", `${PATH}?patch=2026-11-03`);
    const responses = gate();
    useStatsHandlers({ until: responses.opened });
    renderPanel();

    await waitForStatsRequests(3);
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toHaveTextContent("11월 3일 패치");
    expect(statsBusy("쉘리")).toBe("true");

    responses.open();

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-03")).toBeInTheDocument();
    expect(statsBusy("TROPHY_1000_PLUS 2026-11-03")).toBe("false");
  });

  it("미리 받은 통계가 없으면 응답 전까지 준비 안내를 보이고, 응답이 오면 표를 보인다", async () => {
    // 프리렌더 HTML(마운트 전)에도 준비 안내가 들어간다
    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <BrawlerStatsPanel brawlerId={16000000} patches={PATCHES} initial={null} />
      </QueryClientProvider>,
    );
    expect(html).toContain(PREPARING_NOTICE);
    expect(html).not.toContain(EMPTY_TABLE_NOTICE);

    const responses = gate();
    useStatsHandlers({ until: responses.opened });
    renderPanel(PATCHES, null);

    // 요청은 핸들러에 닿았고 응답은 아직이다
    await waitForStatsRequests(3);
    expect(screen.getByText(PREPARING_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TABLE_NOTICE)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "3인 조합" })).not.toBeInTheDocument();

    responses.open();

    expect(await screen.findByText("TROPHY_1000_PLUS 2026-11-11")).toBeInTheDocument();
    expect(screen.queryByText(PREPARING_NOTICE)).not.toBeInTheDocument();
    // 성공한 빈 응답(3인·상대)은 빈 표 문구를 그대로 보인다
    expect(screen.getAllByText(EMPTY_TABLE_NOTICE)).toHaveLength(2);
  });

  it("통계가 다시 쌓이지 않은 구간은 줄 없는 응답이 와도 준비 안내 대신 빈 표 문구를 보인다", async () => {
    const responses = gate();
    useStatsHandlers({ empty: true, until: responses.opened });
    renderPanel();
    expect(await screen.findByText("쉘리")).toBeInTheDocument();
    // 처음엔 3인·상대 표만 비어 있다
    expect(screen.getAllByText(EMPTY_TABLE_NOTICE)).toHaveLength(2);

    await pickTier(/트로피 2,500\+/);

    // 응답이 오기 전엔 앞 구간의 표가 남고, 준비 안내로 바뀌지 않는다
    await waitForStatsRequests(3);
    expect(screen.getByText("쉘리")).toBeInTheDocument();
    expect(screen.getAllByText(EMPTY_TABLE_NOTICE)).toHaveLength(2);
    expect(screen.queryByText(PREPARING_NOTICE)).not.toBeInTheDocument();

    responses.open();

    await waitFor(() => expect(screen.getAllByText(EMPTY_TABLE_NOTICE)).toHaveLength(3));
    expect(screen.queryByText("쉘리")).not.toBeInTheDocument();
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_2500_PLUS 2026-11-11"));
    expect(screen.queryByText(PREPARING_NOTICE)).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("tier")).toBe("TROPHY_2500_PLUS");
  });

  it("패치 목록이 비었으면 준비 안내를 보이고 통계를 요청하지 않는다", async () => {
    useStatsHandlers();
    renderPanel([], null);

    expect(await screen.findByText(PREPARING_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "통계" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "패치 선택" })).not.toBeInTheDocument();
    expect(statsUrls).toHaveLength(0);
  });

  it("통계를 못 받으면 준비 안내를 보인다", async () => {
    useStatsHandlers({ status: 500 });
    const { queryClient } = renderPanel(PATCHES, null);

    // 응답 전에도 준비 안내라, 세 요청이 모두 실패로 끝난 뒤의 화면을 본다
    await waitForStatsRequests(3);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByText(PREPARING_NOTICE)).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TABLE_NOTICE)).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "패치 선택" })).toBeInTheDocument();
    expect(statsUrls.map(filterOf)).toEqual(Array(3).fill("TROPHY_1000_PLUS 2026-11-11"));
  });
});
