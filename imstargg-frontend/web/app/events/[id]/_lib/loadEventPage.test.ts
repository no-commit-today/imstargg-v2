import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { loadEventPage } from "./loadEventPage";

const COLT = {
  id: 16000001,
  name: { ko: "콜트", en: "COLT" },
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: "https://cdn.test/portrait/16000001.webp",
  pinImageUrl: "https://cdn.test/pin/16000001.webp",
};
const mode = (id: number, ko: string, resultType: "RESULT" | "RANK" | null) => ({
  id,
  name: { ko, en: ko },
  iconImageUrl: `https://cdn.test/mode/${id}.webp`,
  resultType,
});
const event = (id: number, map: string, m: ReturnType<typeof mode> | null) => ({
  id,
  mode: m,
  mapName: { ko: map },
  brawlStarsMapName: null,
  mapImageUrl: `https://cdn.test/map/${id}.webp`,
});
const EVENTS: Record<string, ReturnType<typeof event>> = {
  "15001330": event(15001330, "인기 급증", mode(5, "브롤볼", "RESULT")),
  "15000959": event(15000959, "플라잉 판타지", mode(6, "솔로 쇼다운", "RANK")),
  "15000920": event(15000920, "대형 전투 분지", mode(31, "5대5 클린 아웃", null)),
  "15000001": event(15000001, "모드 없는 맵", null),
  "15000053": event(15000053, "뜨거운 감자", mode(2, "하이스트", "RESULT")),
};
const ROTATION = {
  content: [
    { event: EVENTS["15001330"], startTime: "2026-12-05T08:00:00Z", endTime: "2026-12-06T08:00:00Z" },
    { event: EVENTS["15000959"], startTime: "2026-12-05T20:00:00Z", endTime: "2026-12-06T20:00:00Z" },
    { event: EVENTS["15000920"], startTime: "2026-12-05T12:00:00Z", endTime: "2026-12-06T12:00:00Z" },
  ],
};
const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
];
const result = (total: number, win: number) => ({
  totalBattleCount: total,
  items: [{ brawler: COLT, battleCount: 5400, pickRate: 0.112, winRate: win, starPlayerRate: 0.2, tierScore: 80, tier: "S" }],
});
const RANK = { content: [{ brawler: COLT, totalBattleCount: 2137, averageRank: 3.9 }] };

/** 이번 시즌 경쟁전 맵 목록: 인기 급증(브롤볼) · 뜨거운 감자(하이스트). */
const RANKED = { content: [EVENTS["15001330"], EVENTS["15000053"]] };

type Opts = { eventStatus?: number; rotationStatus?: number; rankedStatus?: number; patches?: unknown[]; statsStatus?: number };

/** 받은 통계 요청(패치 포함)의 주소를 돌려준다. */
function useApi(opts: Opts = {}) {
  const stats: URL[] = [];
  const eventCalls: string[] = [];
  const rankedCalls: string[] = [];
  server.use(
    http.get("*/v1/events/rotation", () =>
      opts.rotationStatus ? new HttpResponse(null, { status: opts.rotationStatus }) : HttpResponse.json(ROTATION),
    ),
    // ':id' 보다 앞에 둔다(뒤에 두면 ':id' 가 ranked 를 먼저 잡는다).
    http.get("*/v1/events/ranked", ({ request }) => {
      rankedCalls.push(request.url);
      return opts.rankedStatus ? new HttpResponse(null, { status: opts.rankedStatus }) : HttpResponse.json(RANKED);
    }),
    http.get("*/v1/events/:id", ({ params }) => {
      eventCalls.push(String(params.id));
      if (opts.eventStatus) return new HttpResponse(null, { status: opts.eventStatus });
      const found = EVENTS[String(params.id)];
      return found ? HttpResponse.json(found) : new HttpResponse(null, { status: 404 });
    }),
    http.get("*/v1/statistics/*", ({ request }) => {
      const url = new URL(request.url);
      stats.push(url);
      if (url.pathname.endsWith("/patches")) return HttpResponse.json({ content: opts.patches ?? PATCHES });
      if (opts.statsStatus) return new HttpResponse(null, { status: opts.statsStatus });
      if (url.pathname.endsWith("/brawler/rank")) return HttpResponse.json(RANK);
      return HttpResponse.json(url.searchParams.has("eventId") ? result(290962, 0.581) : result(12381058, 0.558));
    }),
  );
  return { stats, eventCalls, rankedCalls };
}

const paths = (urls: URL[]) => urls.map((u) => u.pathname.replace(/^.*\/v1\/statistics/, ""));

describe("loadEventPage", () => {
  it("숫자가 아닌 id 는 부르지 않고 null", async () => {
    const { stats, eventCalls, rankedCalls } = useApi();
    expect(await loadEventPage("abc")).toBeNull();
    expect(eventCalls).toEqual([]);
    expect(stats).toEqual([]);
    expect(rankedCalls).toEqual([]);
  });

  it("없는 이벤트(404)는 null, 통계를 부르지 않는다", async () => {
    const { stats, rankedCalls } = useApi();
    expect(await loadEventPage("99999999")).toBeNull();
    expect(stats).toEqual([]);
    expect(rankedCalls).toEqual([]);
  });

  it("결과형: 이벤트 · 로테이션 종료 시각 · 패치 · 이벤트 1인 통계 + 전체 1인 통계(최신 패치 · 트로피 1,000+)", async () => {
    const { stats } = useApi();
    const before = Date.now();
    const data = await loadEventPage("15001330");

    expect(data?.event.mapName).toBe("인기 급증");
    expect(data?.event.mode?.resultType).toBe("RESULT");
    expect(data?.endTime).toBe("2026-12-06T08:00:00Z");
    expect(data?.renderedAt).toBeGreaterThanOrEqual(before);
    expect(data?.stats.type).toBe("result");
    if (data?.stats.type !== "result") return;
    expect(data.stats.patches).toEqual(PATCHES);
    expect(data.stats.event?.totalBattleCount).toBe(290962);
    expect(data.stats.overall?.totalBattleCount).toBe(12381058);

    const results = stats.filter((u) => u.pathname.endsWith("/brawler/result"));
    expect(results.map((u) => Object.fromEntries(u.searchParams))).toEqual(
      expect.arrayContaining([
        { eventId: "15001330", tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" },
        { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" },
      ]),
    );
    expect(results).toHaveLength(2);
    expect(paths(stats).filter((p) => p === "/brawler/rank")).toEqual([]);
  });

  it("순위형: 순위형 통계만 부른다(결과형 통계 없음)", async () => {
    const { stats } = useApi();
    const data = await loadEventPage("15000959");
    expect(data?.stats.type).toBe("rank");
    if (data?.stats.type !== "rank") return;
    expect(data.stats.rank?.map((r) => [r.brawler?.name, r.averageRank, r.totalBattleCount])).toEqual([["콜트", 3.9, 2137]]);
    const rank = stats.filter((u) => u.pathname.endsWith("/brawler/rank"));
    expect(rank.map((u) => Object.fromEntries(u.searchParams))).toEqual([
      { eventId: "15000959", tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" },
    ]);
    expect(paths(stats).filter((p) => p === "/brawler/result")).toEqual([]);
  });

  it("resultType 이 null(통계를 모으지 않는 모드)이면 통계 요청이 0회(패치도 부르지 않는다)", async () => {
    const { stats } = useApi();
    const data = await loadEventPage("15000920");
    expect(data?.stats).toEqual({ type: "unsupported" });
    expect(data?.endTime).toBe("2026-12-06T12:00:00Z");
    expect(stats).toEqual([]);
  });

  it("모드가 없는 이벤트도 미지원이고 통계 요청이 0회", async () => {
    const { stats } = useApi();
    const data = await loadEventPage("15000001");
    expect(data?.stats).toEqual({ type: "unsupported" });
    expect(stats).toEqual([]);
  });

  it("지금 로테이션에 없는 맵은 종료 시각이 null", async () => {
    useApi();
    const data = await loadEventPage("15000053");
    expect(data?.endTime).toBeNull();
  });

  it("패치가 없으면 통계를 부르지 않고 null(통계 준비 중)", async () => {
    const { stats } = useApi({ patches: [] });
    const data = await loadEventPage("15001330");
    expect(data?.stats).toEqual({ type: "result", patches: [], event: null, overall: null });
    expect(paths(stats)).toEqual(["/patches"]);
  });

  it("이벤트 · 로테이션 · 통계가 실패하면 던진다", async () => {
    useApi({ eventStatus: 500 });
    await expect(loadEventPage("15001330")).rejects.toThrow();
    useApi({ rotationStatus: 503 });
    await expect(loadEventPage("15001330")).rejects.toThrow();
    useApi({ statsStatus: 503 });
    await expect(loadEventPage("15001330")).rejects.toThrow();
  });

  it("이번 시즌 경쟁전 맵 목록에 있으면 ranked 참, 없으면 거짓", async () => {
    useApi();
    expect((await loadEventPage("15001330"))?.ranked).toBe(true);
    expect((await loadEventPage("15000959"))?.ranked).toBe(false);
  });

  it("경쟁전 맵 목록이 실패해도 쪽 데이터는 돌려주고 ranked 는 거짓", async () => {
    useApi({ rankedStatus: 500 });
    const data = await loadEventPage("15001330");
    expect(data?.event.mapName).toBe("인기 급증");
    expect(data?.endTime).toBe("2026-12-06T08:00:00Z");
    expect(data?.ranked).toBe(false);
  });
});
