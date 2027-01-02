import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { loadPlayerBrawlersTab } from "./loadPlayerBrawlersTab";

const TAG = "#2LYV0CGPJ";
const ENC = "%232LYV0CGPJ";
const SHELLY = {
  id: 16000000,
  name: { ko: "쉘리", en: "SHELLY" },
  rarity: "STARTING_BRAWLER",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
};
const STATS = {
  startBattleDate: "2026-11-15",
  endBattleDate: "2026-12-07",
  totalBattleCount: 30,
  items: [{ brawler: SHELLY, totalBattleCount: 30, victoryCount: 14, defeatCount: 15, drawCount: 1, winRate: 14 / 30 }],
};
const BRAWL_PASS = { content: [28, 29, 30, 31].map((n) => ({ number: n, startAt: "2026-06-01T08:00:00Z", endAt: "2026-07-01T08:00:00Z" })) };
const RANKED = { content: [10, 11].map((id) => ({ id, startAt: "2026-06-01T08:00:00Z", endAt: "2026-07-01T08:00:00Z" })) };

type Opts = { brawlPass?: unknown; ranked?: unknown; statsStatus?: number; seasonStatus?: number };

function useApi(opts: Opts = {}) {
  const stats: URL[] = [];
  server.use(
    http.get("*/v1/seasons/brawl-pass", () =>
      opts.seasonStatus ? new HttpResponse(null, { status: opts.seasonStatus }) : HttpResponse.json(opts.brawlPass ?? BRAWL_PASS),
    ),
    http.get("*/v1/seasons/ranked", () => HttpResponse.json(opts.ranked ?? RANKED)),
    http.get(`*/v1/statistics/players/${ENC}/brawler/:type`, ({ request }) => {
      stats.push(new URL(request.url));
      return opts.statsStatus ? new HttpResponse(null, { status: opts.statsStatus }) : HttpResponse.json(STATS);
    }),
  );
  return stats;
}

describe("loadPlayerBrawlersTab", () => {
  it("시즌 목록(최신이 앞) → 기본 조건(트로피전 · 최신 브롤 패스 시즌) 통계 두 단계", async () => {
    const calls = useApi();
    const data = await loadPlayerBrawlersTab(TAG);
    expect(data.brawlPassSeasons).toEqual([31, 30, 29, 28]);
    expect(data.rankedSeasons).toEqual([11, 10]);
    expect(data.stats).toEqual({
      season: 31,
      value: { totalBattleCount: 30, items: [expect.objectContaining({ totalBattleCount: 30, victoryCount: 14 })] },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].pathname).toMatch(/\/brawler\/ranked$/);
    expect(calls[0].searchParams.get("seasonNumber")).toBe("31");
  });

  it("브롤 패스 시즌이 없으면 통계를 부르지 않는다", async () => {
    const calls = useApi({ brawlPass: { content: [] } });
    const data = await loadPlayerBrawlersTab(TAG);
    expect(data.stats).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("통계 404 는 빈 통계다", async () => {
    useApi({ statsStatus: 404 });
    const data = await loadPlayerBrawlersTab(TAG);
    expect(data.stats).toEqual({ season: 31, value: { totalBattleCount: 0, items: [] } });
  });

  it("시즌 · 통계 실패(404 밖)는 삼키지 않는다", async () => {
    useApi({ statsStatus: 400 });
    await expect(loadPlayerBrawlersTab(TAG)).rejects.toThrow();
    useApi({ seasonStatus: 400 });
    await expect(loadPlayerBrawlersTab(TAG)).rejects.toThrow();
  });
});
