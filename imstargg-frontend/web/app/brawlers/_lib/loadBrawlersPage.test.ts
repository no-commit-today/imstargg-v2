import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { loadBrawlersPage } from "./loadBrawlersPage";

const COLT = {
  id: 16000001,
  name: { ko: "콜트", en: "COLT" },
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: "https://cdn.test/portrait/16000001.webp",
  pinImageUrl: "https://cdn.test/pin/16000001.webp",
};

const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
];

const STATS = {
  totalBattleCount: 1284302,
  items: [
    { brawler: COLT, battleCount: 120640, pickRate: 0.094, winRate: 0.558, starPlayerRate: 0.2, tierScore: 80, tier: "S" },
  ],
};

const PREVIOUS_STATS = {
  totalBattleCount: 2000000,
  items: [
    { brawler: COLT, battleCount: 98000, pickRate: 0.08, winRate: 0.53, starPlayerRate: 0.2, tierScore: 70, tier: "A" },
    { brawler: { ...COLT, id: 16000002 }, battleCount: 1999, pickRate: 0.001, winRate: 0.6, starPlayerRate: 0.2, tierScore: 0, tier: null },
  ],
};

function useApi(opts: { patches?: unknown[]; brawlersStatus?: number; statsStatus?: number; previousStatus?: number } = {}) {
  const statsUrls: URL[] = [];
  server.use(
    http.get("*/v1/brawlers", () =>
      opts.brawlersStatus ? new HttpResponse(null, { status: opts.brawlersStatus }) : HttpResponse.json({ content: [COLT] }),
    ),
    http.get("*/v1/statistics/patches", () => HttpResponse.json({ content: opts.patches ?? PATCHES })),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      const url = new URL(request.url);
      statsUrls.push(url);
      if (url.searchParams.get("patchDate") === "2026-11-03")
        return opts.previousStatus ? new HttpResponse(null, { status: opts.previousStatus }) : HttpResponse.json(PREVIOUS_STATS);
      return opts.statsStatus ? new HttpResponse(null, { status: opts.statsStatus }) : HttpResponse.json(STATS);
    }),
  );
  return statsUrls;
}

afterEach(() => vi.restoreAllMocks());

describe("loadBrawlersPage", () => {
  it("브롤러 목록 · 패치 · 최신 패치와 그 앞 패치의 트로피 1,000+ 1인 통계를 받는다", async () => {
    const statsUrls = useApi();
    const before = Date.now();
    const data = await loadBrawlersPage();
    // 서버가 그린 시각: 메타 줄의 첫 글자 · 통계 쿼리의 initialDataUpdatedAt.
    expect(data.renderedAt).toBeGreaterThanOrEqual(before);

    expect(data.brawlers).toEqual([
      {
        id: 16000001,
        name: "콜트",
        rarity: "RARE",
        role: "DAMAGE_DEALER",
        portraitImageUrl: "https://cdn.test/portrait/16000001.webp",
        pinImageUrl: "https://cdn.test/pin/16000001.webp",
      },
    ]);
    expect(data.patches).toEqual(PATCHES);
    expect(data.stats?.totalBattleCount).toBe(1284302);
    expect(data.stats?.items.map((i) => [i.brawler?.name, i.tier, i.winRate])).toEqual([["콜트", "S", 0.558]]);

    // 앞 패치는 견줄 승률(%)만 넘긴다: 통계를 통째로 넘기면 첫 HTML 이 그만큼 커진다.
    expect(data.previousWinRates).toEqual({ 16000001: 53 });

    expect(statsUrls.map((u) => Object.fromEntries(u.searchParams))).toEqual([
      { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" },
      { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-03" },
    ]);
  });

  it("앞 패치가 없으면(패치가 하나) 앞 패치 통계를 부르지 않는다", async () => {
    const statsUrls = useApi({ patches: PATCHES.slice(0, 1) });
    const data = await loadBrawlersPage();
    expect(data.stats).not.toBeNull();
    expect(data.previousWinRates).toBeNull();
    expect(statsUrls).toHaveLength(1);
  });

  it("앞 패치 통계가 실패하면 그 값만 null 이고 쪽은 산다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    useApi({ previousStatus: 503 });
    const data = await loadBrawlersPage();
    expect(data.stats?.totalBattleCount).toBe(1284302);
    expect(data.previousWinRates).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("패치가 없으면 통계를 부르지 않고 stats 는 null(통계 준비 중)", async () => {
    const statsUrls = useApi({ patches: [] });
    const data = await loadBrawlersPage();
    expect(data.patches).toEqual([]);
    expect(data.stats).toBeNull();
    expect(data.previousWinRates).toBeNull();
    expect(statsUrls).toHaveLength(0);
  });

  // 서버 GET 은 다시 시도한 뒤에도 실패하면 던져 오류 화면을 그린다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
  it("브롤러 목록이 실패하면 던진다", async () => {
    useApi({ brawlersStatus: 500 });
    await expect(loadBrawlersPage()).rejects.toThrow();
  });

  it("통계가 실패하면 던진다", async () => {
    useApi({ statsStatus: 503 });
    await expect(loadBrawlersPage()).rejects.toThrow();
  });
});
