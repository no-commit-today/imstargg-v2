// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { delay, http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { loadBrawlersPage, SIDE_TIMEOUT_MS } from "./loadBrawlersPage";

/* 서버 환경(node)이라 apiFetch 의 다시 시도와 중단 신호가 살아 있다(jsdom 은 다시 시도 0 · 신호를 뗀다). */

afterEach(() => vi.restoreAllMocks());

it("앞 패치 통계가 늦으면 상한까지만 기다리고 표를 그린다", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  server.use(
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [] })),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({
        content: [
          { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
          { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
        ],
      }),
    ),
    http.get("*/v1/statistics/brawler/result", async ({ request }) => {
      if (new URL(request.url).searchParams.get("patchDate") === "2026-11-03") await delay(SIDE_TIMEOUT_MS * 3);
      return HttpResponse.json({ totalBattleCount: 10, items: [] });
    }),
  );
  const startedAt = performance.now();
  const data = await loadBrawlersPage();
  expect(performance.now() - startedAt).toBeLessThan(SIDE_TIMEOUT_MS * 2);
  expect(data.stats?.totalBattleCount).toBe(10);
  expect(data.previousWinRates).toBeNull();
});
