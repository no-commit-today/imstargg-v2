import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../tests/setup/msw";
import { brawlerApi } from "@/domains/brawler/api";
import { toBrawler } from "@/domains/brawler/model";
import { clubApi } from "@/domains/club/api";
import { toClub } from "@/domains/club/model";
import { eventApi } from "@/domains/event/api";
import { toBattleEvent } from "@/domains/event/model";
import { playerApi } from "@/domains/player/api";
import { toPlayer } from "@/domains/player/model";
import { statisticsApi } from "@/domains/statistics/api";
import { toBrawlerResultStatistics } from "@/domains/statistics/model";
import { runSearch, type SearchFetchers } from "./runSearch";

// 합성 값만 쓴다(태그는 게임 태그 문자 [0289CGJLPQRUVY]).
const player = (name: string, tag: string) => ({
  tag,
  name,
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 1000,
  highestTrophies: 1200,
  expLevel: 100,
  expPoints: 1,
  qualifiedFromChampionshipChallenge: false,
  victories3vs3: 0,
  victoriesSolo: 0,
  victoriesDuo: 0,
  bestRoboRumbleTime: 0,
  bestTimeAsBigBrawler: 0,
  totalPrestigeLevel: 0,
  club: null,
});
const club = (name: string, tag: string) => ({
  tag,
  name,
  description: "",
  type: "OPEN",
  badgeId: 8000000,
  badgeImageUrl: null,
  requiredTrophies: 0,
  trophies: 10000,
  members: [],
});
const brawler = (id: number, ko: string) => ({
  id,
  name: { ko },
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
});
const event = (id: number, ko: string) => ({
  id,
  mode: { id: 0, name: { ko: "젬 그랩" }, iconImageUrl: null, resultType: "RESULT" },
  mapName: { ko },
  brawlStarsMapName: null,
  mapImageUrl: null,
});

/** 실제 도메인 api 로 만든 fetchers(서버 /search 와 같은 꼴). 통계는 트로피 1,000+ · 최신 패치 · 전체 이벤트. */
const fetchers: SearchFetchers = {
  players: (q, limit) =>
    playerApi.search(q, 0, limit).then((r) => ({ items: r.content.map(toPlayer), hasNext: r.hasNext })),
  clubs: (q, limit) =>
    clubApi.search(q, 0, limit).then((r) => ({ items: r.content.map(toClub), hasNext: r.hasNext })),
  brawlers: (q) => brawlerApi.search(q).then((r) => r.content.map(toBrawler)),
  events: (q) => eventApi.search(q).then((r) => r.content.map(toBattleEvent)),
  brawlerStats: async () => {
    const patches = await statisticsApi.patches();
    const patchDate = patches.content[0].patchDate;
    const stats = await statisticsApi.brawlerResult({ tierRange: "TROPHY_1000_PLUS", patchDate });
    return toBrawlerResultStatistics(stats).items;
  },
};

type Reply = unknown[] | number;
type Calls = { player: string[]; club: string[]; brawler: string[]; event: string[]; stats: number };

/** 응답을 정하고 요청을 센다. 숫자는 그 상태 코드로 실패. */
function api(r: {
  players?: Reply | ((q: string) => Reply);
  clubs?: Reply | ((q: string) => Reply);
  brawlers?: Reply;
  events?: Reply;
  stats?: unknown[] | number;
  hasNext?: boolean;
}): Calls {
  const calls: Calls = { player: [], club: [], brawler: [], event: [], stats: 0 };
  const reply = (v: Reply, slice: boolean) =>
    typeof v === "number"
      ? new HttpResponse(null, { status: v })
      : HttpResponse.json(slice ? { content: v, hasNext: r.hasNext ?? false } : { content: v });
  const pick = (v: Reply | ((q: string) => Reply) | undefined, q: string): Reply =>
    typeof v === "function" ? v(q) : (v ?? []);
  server.use(
    http.get("*/v1/player/search", ({ request }) => {
      const q = new URL(request.url).searchParams.get("q")!;
      calls.player.push(q);
      return reply(pick(r.players, q), true);
    }),
    http.get("*/v1/club/search", ({ request }) => {
      const q = new URL(request.url).searchParams.get("q")!;
      calls.club.push(q);
      return reply(pick(r.clubs, q), true);
    }),
    http.get("*/v1/brawler/search", ({ request }) => {
      calls.brawler.push(new URL(request.url).searchParams.get("name")!);
      return reply(r.brawlers ?? [], false);
    }),
    http.get("*/v1/event/search", ({ request }) => {
      calls.event.push(new URL(request.url).searchParams.get("name")!);
      return reply(r.events ?? [], false);
    }),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({ content: [{ patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" }] }),
    ),
    http.get("*/v1/statistics/brawler/result", () => {
      calls.stats += 1;
      if (typeof r.stats === "number") return new HttpResponse(null, { status: r.stats });
      return HttpResponse.json({ totalBattleCount: 1000, items: r.stats ?? [] });
    }),
  );
  return calls;
}

describe("runSearch", () => {
  it("#태그면 브롤러·이벤트를 숨기고 플레이어·클럽만 부른다", async () => {
    const calls = api({ players: [player("콜트러버", "#2PQ9L8YV")], clubs: [] });
    const view = await runSearch("#2pq9l8yv", fetchers, 5);

    expect(view.mode).toBe("tag");
    expect(view.tag).toBe("#2PQ9L8YV");
    expect(view.brawlers.status).toBe("hidden");
    expect(view.events.status).toBe("hidden");
    expect(view.players).toEqual({ status: "ok", items: [expect.objectContaining({ name: "콜트러버" })], hasMore: false });
    // 서버는 대문자 #[A-Z0-9]+ 일 때 태그로 찾는다
    expect(calls.player).toEqual(["#2PQ9L8YV"]);
    expect(calls.club).toEqual(["#2PQ9L8YV"]);
    expect(calls.brawler).toEqual([]);
    expect(calls.event).toEqual([]);
    expect(calls.stats).toBe(0);
  });

  it("#태그인데 플레이어 0건이고 유효한 태그면 loadable.player", async () => {
    api({ players: [], clubs: [club("콜트 연구회", "#2PQ9L8YV")] });
    const view = await runSearch("#2PQ9L8YV", fetchers, 5);

    expect(view.loadable).toEqual({ player: true, club: false });
    expect(view.empty).toBe(false);
  });

  it("#O0 처럼 문자 집합 밖이면 loadable 없음", async () => {
    api({ players: [], clubs: [] });
    const view = await runSearch("#O0", fetchers, 5);

    expect(view.mode).toBe("tag");
    expect(view.loadable).toEqual({ player: false, club: false });
    expect(view.empty).toBe(true);
  });

  it("# 없는 태그 문자 3자 이상이 넷 모두 0건이면 #를 붙여 다시 찾고 mode=bareTag", async () => {
    const calls = api({
      players: [],
      clubs: (q) => (q === "#2PQ9L8YV" ? [club("콜트 연구회", "#2PQ9L8YV")] : []),
    });
    const view = await runSearch("2pq9l8yv", fetchers, 5);

    expect(calls.player).toEqual(["2pq9l8yv", "#2PQ9L8YV"]);
    expect(calls.club).toEqual(["2pq9l8yv", "#2PQ9L8YV"]);
    expect(view.mode).toBe("bareTag");
    expect(view.tag).toBe("#2PQ9L8YV");
    expect(view.clubs).toEqual({ status: "ok", items: [expect.objectContaining({ name: "콜트 연구회" })], hasMore: false });
    expect(view.loadable).toEqual({ player: true, club: false });
    expect(view.brawlers.status).toBe("hidden");
    expect(view.events.status).toBe("hidden");
    expect(view.empty).toBe(false);
  });

  it("넷 중 하나가 실패하면 그 묶음만 error, 나머지는 보이고 bareTag 재시도는 하지 않는다", async () => {
    const calls = api({ players: [], clubs: 500, brawlers: [], events: [] });
    const view = await runSearch("2pq9l8yv", fetchers, 5);

    expect(view.mode).toBe("name");
    expect(view.clubs).toEqual({ status: "error" });
    expect(view.players).toEqual({ status: "ok", items: [], hasMore: false });
    expect(view.brawlers).toEqual({ status: "ok", items: [], hasMore: false });
    expect(view.events).toEqual({ status: "ok", items: [], hasMore: false });
    expect(view.loadable).toEqual({ player: false, club: false });
    expect(view.empty).toBe(false);
    expect(calls.player).toEqual(["2pq9l8yv"]);
  });

  it("브롤러 행에 1인 통계 tier·승률을 잇고, 통계 실패면 그 칸만 null", async () => {
    const colt = brawler(16000001, "콜트");
    const calls = api({
      brawlers: [colt, brawler(16000002, "콜레트")],
      stats: [
        { brawler: colt, battleCount: 5000, pickRate: 0.1, winRate: 0.558, starPlayerRate: 0.2, tierScore: 90, tier: "S" },
        // 표본 부족(tier null)은 승률도 비운다
        { brawler: brawler(16000002, "콜레트"), battleCount: 10, pickRate: 0.01, winRate: 0.9, starPlayerRate: 0.2, tierScore: 0, tier: null },
      ],
    });
    const view = await runSearch("콜", fetchers, 5);

    expect(calls.stats).toBe(1);
    expect(view.brawlers).toEqual({
      status: "ok",
      hasMore: false,
      items: [
        { brawler: expect.objectContaining({ id: 16000001, name: "콜트" }), tier: "S", winRate: 0.558 },
        { brawler: expect.objectContaining({ id: 16000002 }), tier: null, winRate: null },
      ],
    });

    api({ brawlers: [colt], stats: 500 });
    const failed = await runSearch("콜", fetchers, 5);
    expect(failed.brawlers).toEqual({
      status: "ok",
      hasMore: false,
      items: [{ brawler: expect.objectContaining({ id: 16000001 }), tier: null, winRate: null }],
    });
  });

  it("브롤러가 없으면 통계를 부르지 않는다", async () => {
    const calls = api({ players: [player("콜트러버", "#2PQ9L8YV")] });
    await runSearch("콜트", fetchers, 5);
    expect(calls.stats).toBe(0);
  });

  it("이름이 꼭 맞는 플레이어를 맨 앞에", async () => {
    api({
      players: [player("콜트러버", "#2PQ9L8YV"), player("콜트장인", "#9PJ0VGR2"), player("콜트", "#Y2R8QPL9C")],
      hasNext: true,
    });
    const view = await runSearch(" 콜트 ", fetchers, 5);

    expect(view.query).toBe("콜트");
    expect(view.players.status === "ok" && view.players.items.map((p) => p.name)).toEqual(["콜트", "콜트러버", "콜트장인"]);
    expect(view.players.status === "ok" && view.players.hasMore).toBe(true);
  });

  it("limit 은 플레이어 · 클럽 요청에만 쓰고 브롤러 · 이벤트는 모두 둔다", async () => {
    const events = Array.from({ length: 7 }, (_, i) => event(15000000 + i, `콜트 맵 ${i}`));
    api({ events });
    const view = await runSearch("콜트", fetchers, 5);

    expect(view.events.status === "ok" && view.events.items).toHaveLength(7);
    expect(view.events.status === "ok" && view.events.hasMore).toBe(false);
  });

  it("모두 0건이고 태그 꼴이 아니면 empty", async () => {
    const calls = api({});
    const view = await runSearch("콜트123456", fetchers, 5);

    expect(view.mode).toBe("name");
    expect(view.tag).toBeNull();
    expect(view.empty).toBe(true);
    expect(view.loadable).toEqual({ player: false, club: false });
    // 태그 꼴이 아니라 다시 찾지 않는다
    expect(calls.player).toEqual(["콜트123456"]);
  });
});
