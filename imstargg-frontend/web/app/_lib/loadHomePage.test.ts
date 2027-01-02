// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { delay, http, HttpResponse } from "msw";
import { server } from "../../../shared/tests/setup/msw";
import { HOME_TIMEOUT_MS, loadHomePage } from "./loadHomePage";

/* 서버 환경(node)이라 apiFetch 의 다시 시도와 중단 신호가 살아 있다(jsdom 은 다시 시도 0 · 신호를 뗀다). */

const COLT = { id: 16000001, name: { ko: "콜트" }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };
const ROTATION = {
  event: { id: 15001330, mode: null, mapName: { ko: "인기 급증" }, brawlStarsMapName: null, mapImageUrl: null },
  startTime: "2026-12-23T08:00:00Z",
  endTime: "2026-12-24T08:00:00Z",
};
const STATS = {
  totalBattleCount: 1000,
  items: [{ brawler: COLT, battleCount: 500, pickRate: 0.1, winRate: 0.558, starPlayerRate: 0.2, tierScore: 90, tier: "S" }],
};

const failed = () => new HttpResponse(null, { status: 500 });
const statsUrls: URL[] = [];
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  statsUrls.length = 0;
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  server.use(
    http.get("*/v1/events/rotation", () => HttpResponse.json({ content: [ROTATION] })),
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [COLT] })),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({
        content: [
          { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
          { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
        ],
      }),
    ),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      statsUrls.push(new URL(request.url));
      return HttpResponse.json(STATS);
    }),
  );
});
afterEach(() => vi.restoreAllMocks());

describe("loadHomePage", () => {
  it("로테이션과, 트로피 1,000+ · 최신 패치 · 전체 이벤트의 티어 상위, 그린 시각을 돌려준다", async () => {
    const before = Date.now();
    const data = await loadHomePage();
    expect(data.rotation.map((r) => r.event.mapName)).toEqual(["인기 급증"]);
    expect(data.topBrawlers).toEqual([{ brawler: expect.objectContaining({ id: 16000001, name: "콜트" }), tier: "S", winRate: 0.558 }]);
    expect(data.renderedAt).toBeGreaterThanOrEqual(before);
    expect(statsUrls.map((u) => Object.fromEntries(u.searchParams))).toEqual([{ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("티어 상위는 여섯까지다", async () => {
    const items = [70, 90, 80, 60, 50, 40, 30].map((tierScore, i) => ({ ...STATS.items[0], brawler: { ...COLT, id: i + 1 }, tierScore }));
    server.use(http.get("*/v1/statistics/brawler/result", () => HttpResponse.json({ ...STATS, items })));
    expect((await loadHomePage()).topBrawlers.map((t) => t.brawler.id)).toEqual([2, 3, 1, 4, 5, 6]);
  });

  it("로테이션이 실패하면 그 묶음만 비고 경고 한 줄을 남긴다", async () => {
    server.use(http.get("*/v1/events/rotation", failed));
    const data = await loadHomePage();
    expect(data.rotation).toEqual([]);
    expect(data.topBrawlers).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each(["*/v1/brawlers", "*/v1/statistics/patches", "*/v1/statistics/brawler/result"])(
    "%s 가 실패하면 티어 상위만 빈다",
    async (path) => {
      server.use(http.get(path, failed));
      const data = await loadHomePage();
      expect(data.topBrawlers).toEqual([]);
      expect(data.rotation).toHaveLength(1);
      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  it("패치가 없으면(통계 준비 중) 통계를 부르지 않고 티어 상위가 빈다. 실패가 아니라 경고도 없다", async () => {
    server.use(http.get("*/v1/statistics/patches", () => HttpResponse.json({ content: [] })));
    const data = await loadHomePage();
    expect(data.topBrawlers).toEqual([]);
    expect(statsUrls).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("모두 실패해도 던지지 않는다", async () => {
    server.use(http.get("*/v1/*", failed));
    expect(await loadHomePage()).toMatchObject({ rotation: [], topBrawlers: [] });
  });

  it("상한을 넘긴 묶음은 기다리지 않고 비운다", async () => {
    server.use(
      http.get("*/v1/statistics/brawler/result", async () => {
        await delay(HOME_TIMEOUT_MS * 3);
        return HttpResponse.json(STATS);
      }),
    );
    const startedAt = performance.now();
    const data = await loadHomePage();
    expect(performance.now() - startedAt).toBeLessThan(HOME_TIMEOUT_MS * 2);
    expect(data.topBrawlers).toEqual([]);
    expect(data.rotation).toHaveLength(1);
  });
});
