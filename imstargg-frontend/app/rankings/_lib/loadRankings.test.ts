import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../tests/setup/msw";
import { loadBrawlerRankingPage, loadClubRankingPage, loadPlayerRankingPage } from "./loadRankings";

// 합성 값만 쓴다(태그는 게임 태그 문자 [0289CGJLPQRUVY]).
const rankingPlayer = { tag: "#2PQ9L8YV", name: "별빛여우", nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "하늘 모임" };
const PLAYER_ROW = { country: "global", rank: 1, player: rankingPlayer, trophies: 80000, rankChange: 2 };
const CLUB_ROW = { country: "global", tag: "#Q0YL8P2GC", name: "하늘 모임", badgeId: 8000000, badgeImageUrl: null, trophies: 3200000, rank: 1, memberCount: 30, rankChange: null };
const brawler = (id: number, ko: string) => ({ id, name: { ko, en: ko }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null });

describe("loadPlayerRankingPage", () => {
  it("글로벌 플레이어 랭킹을 받아 도메인 모델로(클라이언트 rankingQueries.players('global') 와 같은 모양)", async () => {
    const urls: URL[] = [];
    server.use(
      http.get("*/v1/ranking/players", ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json({ content: [PLAYER_ROW] });
      }),
    );
    const data = await loadPlayerRankingPage();
    expect(urls.map((u) => u.searchParams.get("country"))).toEqual(["global"]);
    expect(data.rankings).toEqual([
      { country: "global", rank: 1, player: { ...rankingPlayer }, trophies: 80000, rankChange: 2 },
    ]);
  });

  it("실패를 삼키지 않는다(빌드 · ISR 다시 그리기가 실패해 앞 쪽이 남는다)", async () => {
    server.use(http.get("*/v1/ranking/players", () => new HttpResponse(null, { status: 500 })));
    await expect(loadPlayerRankingPage()).rejects.toThrow();
  });
});

describe("loadClubRankingPage", () => {
  it("글로벌 클럽 랭킹", async () => {
    const urls: URL[] = [];
    server.use(
      http.get("*/v1/ranking/clubs", ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json({ content: [CLUB_ROW] });
      }),
    );
    const data = await loadClubRankingPage();
    expect(urls.map((u) => u.searchParams.get("country"))).toEqual(["global"]);
    expect(data.rankings.map((r) => [r.name, r.memberCount, r.rankChange])).toEqual([["하늘 모임", 30, null]]);
  });

  it("실패를 삼키지 않는다", async () => {
    server.use(http.get("*/v1/ranking/clubs", () => new HttpResponse(null, { status: 503 })));
    await expect(loadClubRankingPage()).rejects.toThrow();
  });
});

describe("loadBrawlerRankingPage", () => {
  it("브롤러 목록과, 목록의 첫 브롤러의 글로벌 랭킹을 받는다", async () => {
    const paths: string[] = [];
    server.use(
      http.get("*/v1/brawlers", () => HttpResponse.json({ content: [brawler(16000000, "쉘리"), brawler(16000001, "콜트")] })),
      http.get("*/v1/ranking/brawlers/:id", ({ request }) => {
        const url = new URL(request.url);
        paths.push(`${url.pathname}${url.search}`);
        return HttpResponse.json({ content: [{ ...PLAYER_ROW, brawlerId: 16000000, trophies: 2400 }] });
      }),
    );
    const data = await loadBrawlerRankingPage();
    expect(data.brawlers.map((b) => [b.id, b.name])).toEqual([
      [16000000, "쉘리"],
      [16000001, "콜트"],
    ]);
    expect(paths).toEqual(["/v1/ranking/brawlers/16000000?country=global"]);
    expect(data.rankings.map((r) => [r.brawlerId, r.trophies])).toEqual([[16000000, 2400]]);
  });

  it("브롤러 목록이 비면 랭킹을 부르지 않고 빈 목록", async () => {
    server.use(http.get("*/v1/brawlers", () => HttpResponse.json({ content: [] })));
    expect(await loadBrawlerRankingPage()).toEqual({ brawlers: [], rankings: [], renderedAt: expect.any(Number) });
  });

  it("랭킹 실패를 삼키지 않는다", async () => {
    server.use(
      http.get("*/v1/brawlers", () => HttpResponse.json({ content: [brawler(16000000, "쉘리")] })),
      http.get("*/v1/ranking/brawlers/:id", () => new HttpResponse(null, { status: 500 })),
    );
    await expect(loadBrawlerRankingPage()).rejects.toThrow();
  });
});
