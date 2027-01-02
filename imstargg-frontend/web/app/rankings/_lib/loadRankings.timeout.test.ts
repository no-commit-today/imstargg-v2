// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { delay, http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { loadPlayerRankingPage, SIDE_TIMEOUT_MS } from "./loadRankings";

/* 서버 환경(node)이라 apiFetch 의 다시 시도와 중단 신호가 살아 있다(jsdom 은 다시 시도 0 · 신호를 뗀다). */

const PLAYER = { tag: "#2PQ9L8YV", name: "별빛여우", nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "하늘 모임" };
const row = (country: string) => ({ country, rank: 1, player: PLAYER, trophies: 80000, rankChange: null });
let clubRequests: number;

beforeEach(() => {
  clubRequests = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it("옆 칸은 다시 시도하지 않고, 늦으면 상한까지만 기다린다. 표는 그대로 있다", async () => {
  server.use(
    http.get("*/v1/ranking/players", async ({ request }) => {
      const country = new URL(request.url).searchParams.get("country") ?? "";
      if (country === "kr") await delay(SIDE_TIMEOUT_MS * 3);
      return HttpResponse.json({ content: [row(country)] });
    }),
    http.get("*/v1/ranking/clubs", () => {
      clubRequests += 1;
      return new HttpResponse(null, { status: 503 });
    }),
  );
  const startedAt = performance.now();
  const data = await loadPlayerRankingPage();
  expect(performance.now() - startedAt).toBeLessThan(SIDE_TIMEOUT_MS * 2);
  expect(data.rankings).toHaveLength(1);
  expect([data.side.korea.rows, data.side.other.rows]).toEqual([[], []]);
  expect(clubRequests).toBe(1);
});
