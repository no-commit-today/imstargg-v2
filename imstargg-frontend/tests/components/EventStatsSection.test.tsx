import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import { server } from "../setup/msw";
import { renderWithProviders } from "../setup/renderWithProviders";
import { EventStatsSection } from "@app/events/[id]/_components/EventStatsSection";
import type { BattleEvent, BattleEventMode } from "@/domain/event/types";

const UNSUPPORTED_NOTICE = "이 모드는 통계를 제공하지 않습니다";
const PREPARING_NOTICE = "통계를 준비하고 있습니다";

const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
];

const requested = { patches: 0, result: [] as URL[], rank: [] as URL[] };

beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  });
});

/** 패치 목록과 결과형·순위형 통계 요청을 기록한다. 등록되지 않은 요청은 전역 설정이 오류로 만든다. */
function useHandlers(options: { patches?: typeof PATCHES; statsStatus?: number } = {}) {
  server.use(
    http.get("*/v1/statistics/patches", () => {
      requested.patches += 1;
      return HttpResponse.json({ content: options.patches ?? PATCHES });
    }),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      requested.result.push(new URL(request.url));
      if (options.statsStatus) return new HttpResponse(null, { status: options.statsStatus });
      return HttpResponse.json({ totalBattleCount: 0, items: [] });
    }),
    http.get("*/v1/statistics/brawler/rank", ({ request }) => {
      requested.rank.push(new URL(request.url));
      if (options.statsStatus) return new HttpResponse(null, { status: options.statsStatus });
      return HttpResponse.json({ content: [] });
    }),
  );
}

beforeEach(() => {
  requested.patches = 0;
  requested.result = [];
  requested.rank = [];
  window.history.replaceState(null, "", "/events/15001021");
  useHandlers();
});

const event = (mode: BattleEventMode | null): BattleEvent => ({
  id: 15001021,
  mode,
  mapName: "광산 분쟁",
});

const mode = (resultType: BattleEventMode["resultType"]): BattleEventMode => ({
  id: 0,
  name: "젬 그랩",
  iconImageUrl: null,
  resultType,
});

function expectDefaultStatsRequest(url: URL) {
  expect(url.searchParams.get("eventId")).toBe("15001021");
  expect(url.searchParams.get("tierRange")).toBe("TROPHY_1000_PLUS");
  expect(url.searchParams.get("patchDate")).toBe("2026-11-11");
  expect(url.searchParams.has("dateRange")).toBe(false);
}

describe("EventStatsSection", () => {
  it("resultType 이 null 이면 안내를 보이고 통계를 요청하지 않는다", async () => {
    const ui = await EventStatsSection({ event: event(mode(null)) });
    renderWithProviders(ui);

    expect(screen.getByText(UNSUPPORTED_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /이벤트 통계/ })).not.toBeInTheDocument();
    expect(requested.result).toHaveLength(0);
    expect(requested.rank).toHaveLength(0);
  });

  it("mode 가 null 이어도 안내를 보이고 통계를 요청하지 않는다", async () => {
    const ui = await EventStatsSection({ event: event(null) });
    renderWithProviders(ui);

    expect(screen.getByText(UNSUPPORTED_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /이벤트 통계/ })).not.toBeInTheDocument();
    expect(requested.result).toHaveLength(0);
    expect(requested.rank).toHaveLength(0);
  });

  it("통계를 제공하지 않는 모드는 패치 목록도 요청하지 않는다", async () => {
    await EventStatsSection({ event: event(mode(null)) });
    await EventStatsSection({ event: event(null) });

    expect(requested.patches).toBe(0);
  });

  it("resultType 이 RESULT 면 결과형 통계를 가장 최근 패치로 요청한다", async () => {
    const ui = await EventStatsSection({ event: event(mode("RESULT")) });
    renderWithProviders(ui);

    expect(screen.getByRole("heading", { name: "이벤트 통계" })).toBeInTheDocument();
    expect(screen.queryByText(UNSUPPORTED_NOTICE)).not.toBeInTheDocument();
    expect(requested.result).toHaveLength(1);
    expectDefaultStatsRequest(requested.result[0]);
    expect(requested.rank).toHaveLength(0);
  });

  it("resultType 이 RANK 면 순위형 통계를 가장 최근 패치로 요청한다", async () => {
    const ui = await EventStatsSection({ event: event(mode("RANK")) });
    renderWithProviders(ui);

    expect(screen.getByRole("heading", { name: "이벤트 통계 (순위형)" })).toBeInTheDocument();
    expect(screen.queryByText(UNSUPPORTED_NOTICE)).not.toBeInTheDocument();
    expect(requested.rank).toHaveLength(1);
    expectDefaultStatsRequest(requested.rank[0]);
    expect(requested.result).toHaveLength(0);
  });

  it("패치 목록이 비었으면 준비 안내를 보이고 통계를 요청하지 않는다", async () => {
    useHandlers({ patches: [] });
    const ui = await EventStatsSection({ event: event(mode("RESULT")) });
    renderWithProviders(ui);

    expect(screen.getByText(PREPARING_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "이벤트 통계" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "패치 선택" })).not.toBeInTheDocument();
    expect(requested.result).toHaveLength(0);
    expect(requested.rank).toHaveLength(0);
  });

  it.each(["RESULT", "RANK"] as const)(
    "통계를 못 받으면 준비 안내를 보인다 (%s)",
    async (resultType) => {
      useHandlers({ statsStatus: 404 });
      const ui = await EventStatsSection({ event: event(mode(resultType)) });
      const { queryClient } = renderWithProviders(ui);

      // 서버에서 못 받은 통계는 화면이 마운트 뒤에 다시 요청한다. 응답 전에도 준비 안내라,
      // 다시 요청한 것까지 실패로 끝난 뒤의 화면을 본다.
      const urls = resultType === "RANK" ? requested.rank : requested.result;
      await waitFor(() => expect(urls).toHaveLength(2));
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(screen.getByText(PREPARING_NOTICE)).toBeInTheDocument();
      expect(screen.getByRole("combobox", { name: "패치 선택" })).toBeInTheDocument();
      urls.forEach(expectDefaultStatsRequest);
    },
  );
});
