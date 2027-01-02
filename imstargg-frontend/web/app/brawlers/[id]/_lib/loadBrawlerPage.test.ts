import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse, type JsonBodyType } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { loadBrawlerPage } from "./loadBrawlerPage";

const brawler = (id: number, ko: string) => ({
  id,
  name: { ko, en: ko },
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: `https://cdn.test/pin/${id}.webp`,
});
const COLT = brawler(16000001, "콜트");
const BULL = brawler(16000002, "불");

const DETAIL = {
  brawler: COLT,
  items: {
    gadgets: [{ id: 23000273, name: { ko: "쾌속 장전기" }, imageUrl: null }],
    gears: [],
    starPowers: [],
    hyperCharge: null,
    buffies: null,
  },
};
const INFO = { brawlStarsId: 16000001, documentVersion: 1, level: 11 };
const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
];
const STATS = {
  totalBattleCount: 1000,
  items: [{ brawler: COLT, battleCount: 230, pickRate: 0.23, winRate: 0.462, starPlayerRate: 0.15, tierScore: 46, tier: "B" }],
};
const ENEMY = { content: [{ brawler: COLT, enemyBrawler: BULL, battleCount: 3000, pickRate: 0.01, winRate: 0.4 }] };
const PAIR = { content: [{ brawler: COLT, pairBrawler: BULL, battleCount: 3000, pickRate: 0.01, winRate: 0.6 }] };
const TRIO = { content: [{ brawler: COLT, pairBrawlers: [BULL, BULL], battleCount: 400, pickRate: 0.01, winRate: 0.7 }] };
const EVENT_STATS = { content: [{ eventId: 15000007, battleCount: 1200, winRate: 0.5 }] };
const OWNERSHIP = { gears: [], gadgets: [{ itemId: 23000273, ownershipRate: 1, ownerCount: 46, totalCount: 46 }], starPowers: [], hyperCharges: [], buffies: [] };
const RANKING = {
  content: [
    {
      country: "global",
      brawlerId: 16000001,
      rank: 1,
      player: { tag: "#2PQ9L8YV", name: "가나", nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "" },
      trophies: 2400,
      rankChange: null,
    },
  ],
};
const mode = (id: number, ko: string, resultType: "RESULT" | "RANK" | null) => ({ id, name: { ko }, iconImageUrl: null, resultType });
const event = (id: number, map: string, m: ReturnType<typeof mode>) => ({ id, mode: m, mapName: { ko: map }, brawlStarsMapName: null, mapImageUrl: null });
const GEM = mode(1, "젬그랩", "RESULT");
const ROTATION = { content: [{ event: event(15000007, "암석 광산", GEM), startTime: "2026-12-08T00:00:00Z", endTime: "2026-12-09T00:00:00Z" }] };
const RANKED = { content: [event(15000115, "이중 곡선", GEM)] };

type Opts = { detailStatus?: number; infoStatus?: number; patches?: unknown[]; statsStatus?: number; eventStatsStatus?: number; rankingStatus?: number };

function useApi(opts: Opts = {}) {
  const urls: URL[] = [];
  const reply = (status: number | undefined, body: JsonBodyType) => (status ? new HttpResponse(null, { status }) : HttpResponse.json(body));
  const log = (request: Request) => urls.push(new URL(request.url));
  server.use(
    http.get("*/v1/brawlers/:id", ({ request }) => (log(request), reply(opts.detailStatus, DETAIL))),
    http.get("*/v1/brawlers/:id/info", ({ request }) => (log(request), reply(opts.infoStatus, INFO))),
    http.get("*/v1/statistics/patches", ({ request }) => (log(request), HttpResponse.json({ content: opts.patches ?? PATCHES }))),
    http.get("*/v1/statistics/brawler/result", ({ request }) => (log(request), reply(opts.statsStatus, STATS))),
    http.get("*/v1/statistics/brawler/enemy/result", ({ request }) => (log(request), HttpResponse.json(ENEMY))),
    http.get("*/v1/statistics/brawler/pair/result", ({ request }) => (log(request), HttpResponse.json(PAIR))),
    http.get("*/v1/statistics/brawler/trio/result", ({ request }) => (log(request), HttpResponse.json(TRIO))),
    http.get("*/v1/statistics/brawler/event/result", ({ request }) => (log(request), reply(opts.eventStatsStatus, EVENT_STATS))),
    http.get("*/v1/statistics/brawler/item/ownership", ({ request }) => (log(request), HttpResponse.json(OWNERSHIP))),
    http.get("*/v1/ranking/brawlers/:id", ({ request }) => (log(request), reply(opts.rankingStatus, RANKING))),
    http.get("*/v1/events/rotation", ({ request }) => (log(request), HttpResponse.json(ROTATION))),
    http.get("*/v1/events/ranked", ({ request }) => (log(request), HttpResponse.json(RANKED))),
  );
  const find = (path: string) => urls.filter((u) => u.pathname.endsWith(path));
  return { urls, find };
}

const query = (u: URL | undefined) => (u ? Object.fromEntries(u.searchParams) : undefined);

describe("loadBrawlerPage", () => {
  it("브롤러 · 정보 · 패치 · 머리 1인 통계 · 상성 · 2인 · 3인 · 아이템 보유율 · 랭킹 · 이벤트를 받는다", async () => {
    const { find } = useApi();
    const before = Date.now();
    const data = await loadBrawlerPage("16000001");
    expect(data).not.toBeNull();
    // 서버가 그린 시각: 메타 줄의 첫 글자 · 머리 지표 쿼리의 initialDataUpdatedAt.
    expect(data!.renderedAt).toBeGreaterThanOrEqual(before);

    expect(data!.brawler).toMatchObject({ id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER" });
    expect(data!.items.gadgets.map((g) => g.name)).toEqual(["쾌속 장전기"]);
    expect(data!.info).toEqual(INFO);
    expect(data!.patches).toEqual(PATCHES);
    expect(data!.stats?.items.map((i) => [i.brawler?.id, i.tier, i.battleCount])).toEqual([[16000001, "B", 230]]);
    expect(data!.enemy?.map((i) => i.enemyBrawler?.name)).toEqual(["불"]);
    expect(data!.pair?.map((i) => i.pairBrawler?.name)).toEqual(["불"]);
    expect(data!.trio?.map((i) => i.pairBrawlers.map((b) => b.name))).toEqual([["불", "불"]]);
    expect(data!.ownership.gadgets).toEqual(OWNERSHIP.gadgets);
    expect(data!.ranking.map((r) => [r.rank, r.player.name])).toEqual([[1, "가나"]]);
    expect(data!.rotation.map((r) => [r.event.id, r.endTime])).toEqual([[15000007, "2026-12-09T00:00:00Z"]]);
    expect(data!.rankedEvents.map((e) => e.id)).toEqual([15000115]);
    expect(data!.eventStats).toEqual([{ eventId: 15000007, battleCount: 1200, winRate: 0.5 }]);

    // 머리 1인 통계는 모든 이벤트(eventId 없음) · 트로피 1,000+ · 최신 패치
    expect(query(find("/brawler/result")[0])).toEqual({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" });
    const combo = { brawlerId: "16000001", tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" };
    expect(query(find("/enemy/result")[0])).toEqual(combo);
    expect(query(find("/pair/result")[0])).toEqual(combo);
    expect(query(find("/event/result")[0])).toEqual(combo);
    expect(query(find("/trio/result")[0])).toEqual(combo);
    expect(query(find("/item/ownership")[0])).toEqual({ brawlerId: "16000001", trophyRange: "TROPHY_1000_PLUS" });
    expect(query(find("/ranking/brawlers/16000001")[0])).toEqual({ country: "global" });
  });

  it("숫자가 아닌 id 는 부르지 않고 null(없는 브롤러)", async () => {
    const { urls } = useApi();
    expect(await loadBrawlerPage("abc")).toBeNull();
    expect(await loadBrawlerPage("1e3")).toBeNull();
    expect(urls).toHaveLength(0);
  });

  it("브롤러가 404 면 null 이고 다른 것은 부르지 않는다", async () => {
    const { urls } = useApi({ detailStatus: 404 });
    expect(await loadBrawlerPage("99999999")).toBeNull();
    expect(urls.map((u) => u.pathname)).toEqual(["/v1/brawlers/99999999"]);
  });

  it("정보 문서가 404 면 info 는 null 이고 나머지는 그대로", async () => {
    useApi({ infoStatus: 404 });
    const data = await loadBrawlerPage("16000001");
    expect(data?.info).toBeNull();
    expect(data?.stats).not.toBeNull();
  });

  it("패치가 없으면 통계 다섯을 부르지 않고 null(통계 준비 중)", async () => {
    const { find } = useApi({ patches: [] });
    const data = await loadBrawlerPage("16000001");
    expect(data?.patches).toEqual([]);
    expect([data?.stats, data?.enemy, data?.pair, data?.trio, data?.eventStats]).toEqual([null, null, null, null, null]);
    expect(find("/result")).toHaveLength(0);
    // 아이템 보유율 · 랭킹은 패치와 상관없다
    expect(data?.ownership.gadgets).toHaveLength(1);
    expect(data?.ranking).toHaveLength(1);
  });

  // 서버 GET 은 다시 시도한 뒤에도 실패하면 던진다: ISR 다시 그리기가 실패해 앞 쪽이 그대로 남는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
  it("브롤러가 5xx 면 던진다", async () => {
    useApi({ detailStatus: 500 });
    await expect(loadBrawlerPage("16000001")).rejects.toThrow();
  });

  // 프런트가 core-api 보다 먼저 나가면 새 경로는 404 다. 한 칸 때문에 쪽 전체가 오류가 되지 않는다.
  it.each([404, 503])("이벤트별 승률만 %i 면 그 값만 null 이고 나머지는 그대로다", async (status) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    useApi({ eventStatsStatus: status });
    const data = await loadBrawlerPage("16000001");
    expect(data?.eventStats).toBeNull();
    expect(data?.stats).not.toBeNull();
    expect(data?.rotation).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("통계 · 랭킹 · 정보가 실패하면 던진다", async () => {
    useApi({ statsStatus: 503 });
    await expect(loadBrawlerPage("16000001")).rejects.toThrow();
    useApi({ rankingStatus: 500 });
    await expect(loadBrawlerPage("16000001")).rejects.toThrow();
    useApi({ infoStatus: 500 });
    await expect(loadBrawlerPage("16000001")).rejects.toThrow();
  });
});
