import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { loadSearchPage, searchQueryOf } from "./loadSearchPage";

// 합성 값만 쓴다(태그는 게임 태그 문자 [0289CGJLPQRUVY]).
const player = (name: string, tag: string) => ({
  tag,
  name,
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 1000,
  highestTrophies: 1000,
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
const COLT = { id: 16000001, name: { ko: "콜트" }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };

function api(opts: { players?: unknown[]; clubs?: unknown[]; brawlers?: unknown[]; clubStatus?: number } = {}) {
  const seen: string[] = [];
  const log = (request: Request) => {
    const u = new URL(request.url);
    seen.push(`${u.pathname}${u.search}`);
  };
  server.use(
    http.get("*/v1/player/search", ({ request }) => {
      log(request);
      return HttpResponse.json({ content: opts.players ?? [], hasNext: true });
    }),
    http.get("*/v1/club/search", ({ request }) => {
      log(request);
      return opts.clubStatus ? new HttpResponse(null, { status: opts.clubStatus }) : HttpResponse.json({ content: opts.clubs ?? [], hasNext: false });
    }),
    http.get("*/v1/brawler/search", ({ request }) => {
      log(request);
      return HttpResponse.json({ content: opts.brawlers ?? [] });
    }),
    http.get("*/v1/event/search", ({ request }) => {
      log(request);
      return HttpResponse.json({ content: [] });
    }),
    http.get("*/v1/statistics/patches", ({ request }) => {
      log(request);
      return HttpResponse.json({ content: [{ patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" }] });
    }),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      log(request);
      return HttpResponse.json({
        totalBattleCount: 1000,
        items: [{ brawler: COLT, battleCount: 5000, pickRate: 0.1, winRate: 0.558, starPlayerRate: 0.2, tierScore: 90, tier: "S" }],
      });
    }),
  );
  return seen;
}

describe("searchQueryOf", () => {
  it("주소의 q(여럿이면 첫 값)를 앞뒤 공백 없이, 없으면 빈 글자", () => {
    expect(searchQueryOf(" 콜트 ")).toBe("콜트");
    expect(searchQueryOf(["#2pq9", "x"])).toBe("#2pq9");
    expect(searchQueryOf(undefined)).toBe("");
  });
});

describe("loadSearchPage", () => {
  it("이름 검색: 넷을 부르고(플레이어 · 클럽 첫 쪽 20건) 브롤러 행에 트로피 1,000+ · 최신 패치 · 전체 이벤트 1인 통계를 잇는다", async () => {
    const seen = api({ players: [player("콜트", "#Y2R8QPL9C")], brawlers: [COLT] });
    const view = await loadSearchPage("콜트");
    expect(seen.slice(0, 4).sort()).toEqual(
      [
        "/v1/brawler/search?name=%EC%BD%9C%ED%8A%B8",
        "/v1/club/search?q=%EC%BD%9C%ED%8A%B8&offset=0&limit=20",
        "/v1/event/search?name=%EC%BD%9C%ED%8A%B8",
        "/v1/player/search?q=%EC%BD%9C%ED%8A%B8&offset=0&limit=20",
      ].sort(),
    );
    expect(seen.slice(4)).toEqual([
      "/v1/statistics/patches",
      "/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11",
    ]);
    expect(view?.mode).toBe("name");
    expect(view?.players).toMatchObject({ status: "ok", hasMore: true });
    expect(view?.brawlers.status === "ok" && view.brawlers.items.map((r) => [r.brawler.name, r.tier, r.winRate])).toEqual([
      ["콜트", "S", 0.558],
    ]);
  });

  it("#태그: 플레이어 · 클럽만 정규화한 태그로, 브롤러 · 이벤트는 숨김", async () => {
    const seen = api();
    const view = await loadSearchPage("#2pq9l8yv");
    expect(seen.sort()).toEqual([
      "/v1/club/search?q=%232PQ9L8YV&offset=0&limit=20",
      "/v1/player/search?q=%232PQ9L8YV&offset=0&limit=20",
    ]);
    expect(view).toMatchObject({ mode: "tag", tag: "#2PQ9L8YV", brawlers: { status: "hidden" }, loadable: { player: true, club: true } });
  });

  it("한 묶음이 실패해도 나머지를 보인다(그 묶음만 오류)", async () => {
    api({ players: [player("콜트", "#Y2R8QPL9C")], clubStatus: 500 });
    const view = await loadSearchPage("콜트");
    expect(view?.clubs).toEqual({ status: "error" });
    expect(view?.players.status).toBe("ok");
  });

  it("빈 검색어는 부르지 않고 null", async () => {
    const seen = api();
    expect(await loadSearchPage("")).toBeNull();
    expect(seen).toEqual([]);
  });
});
