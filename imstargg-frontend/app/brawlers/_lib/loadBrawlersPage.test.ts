import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../tests/setup/msw";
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

function useApi(opts: { patches?: unknown[]; brawlersStatus?: number; statsStatus?: number } = {}) {
  const statsUrls: URL[] = [];
  server.use(
    http.get("*/v1/brawlers", () =>
      opts.brawlersStatus ? new HttpResponse(null, { status: opts.brawlersStatus }) : HttpResponse.json({ content: [COLT] }),
    ),
    http.get("*/v1/statistics/patches", () => HttpResponse.json({ content: opts.patches ?? PATCHES })),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      statsUrls.push(new URL(request.url));
      return opts.statsStatus ? new HttpResponse(null, { status: opts.statsStatus }) : HttpResponse.json(STATS);
    }),
  );
  return statsUrls;
}

describe("loadBrawlersPage", () => {
  it("브롤러 목록 · 패치 · 최신 패치의 트로피 1,000+ 1인 통계를 받는다", async () => {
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

    expect(statsUrls).toHaveLength(1);
    expect(Object.fromEntries(statsUrls[0].searchParams)).toEqual({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" });
  });

  it("패치가 없으면 통계를 부르지 않고 stats 는 null(통계 준비 중)", async () => {
    const statsUrls = useApi({ patches: [] });
    const data = await loadBrawlersPage();
    expect(data.patches).toEqual([]);
    expect(data.stats).toBeNull();
    expect(statsUrls).toHaveLength(0);
  });

  // 서버 GET 은 다시 시도한 뒤에도 실패하면 던진다: 빌드 · 다시 그리기가 실패해 앞 쪽이 그대로 남는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
  it("브롤러 목록이 실패하면 던진다", async () => {
    useApi({ brawlersStatus: 500 });
    await expect(loadBrawlersPage()).rejects.toThrow();
  });

  it("통계가 실패하면 던진다", async () => {
    useApi({ statsStatus: 503 });
    await expect(loadBrawlersPage()).rejects.toThrow();
  });
});
