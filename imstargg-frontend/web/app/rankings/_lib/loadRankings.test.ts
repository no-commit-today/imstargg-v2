import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { loadBrawlerRankingPage, loadClubRankingPage, loadPlayerRankingPage } from "./loadRankings";
import type { TopRanking } from "./sideRankings";

// 합성 값만 쓴다(태그는 게임 태그 문자 [0289CGJLPQRUVY]).
const rankingPlayer = { tag: "#2PQ9L8YV", name: "별빛여우", nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "하늘 모임" };
const PLAYER_ROW = { country: "global", rank: 1, player: rankingPlayer, trophies: 80000, rankChange: 2 };
const CLUB_ROW = { country: "global", tag: "#Q0YL8P2GC", name: "하늘 모임", badgeId: 8000000, badgeImageUrl: null, trophies: 3200000, rank: 1, memberCount: 30, rankChange: null };
const brawler = (id: number, ko: string) => ({ id, name: { ko, en: ko }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null });

/** 줄마다 태그와 이름이 다른 200줄. 이름 앞의 국가로 어느 목록의 줄인지 본다. */
const CHARS = "0289CGJLPQRUVY";
const tagOf = (i: number) => `#2PQ9${CHARS[i % 14]}${CHARS[Math.floor(i / 14) % 14]}${CHARS[Math.floor(i / 196)]}`;
const playerRows = (country: string) =>
  Array.from({ length: 200 }, (_, i) => ({ ...PLAYER_ROW, country, rank: i + 1, player: { ...rankingPlayer, tag: tagOf(i), name: `${country} 여우${i + 1}` } }));
const clubRows = (country: string) =>
  Array.from({ length: 200 }, (_, i) => ({ ...CLUB_ROW, country, rank: i + 1, tag: tagOf(i), name: `${country} 모임${i + 1}` }));

const countryOf = (request: Request) => new URL(request.url).searchParams.get("country") ?? "";
/** 부른 랭킹(`players:kr` 꼴). */
let asked: string[];
const summary = ({ title, href, rows }: TopRanking) => ({ title, href, names: rows.map((r) => r.name) });
const five = (prefix: string) => [1, 2, 3, 4, 5].map((n) => `${prefix}${n}`);

beforeEach(() => {
  asked = [];
  // 옆 칸이 실패하면 한 줄 남긴다. 시험 출력에는 두지 않는다.
  vi.spyOn(console, "warn").mockImplementation(() => {});
  server.use(
    http.get("*/v1/ranking/players", ({ request }) => {
      asked.push(`players:${countryOf(request)}`);
      return HttpResponse.json({ content: playerRows(countryOf(request)) });
    }),
    http.get("*/v1/ranking/clubs", ({ request }) => {
      asked.push(`clubs:${countryOf(request)}`);
      return HttpResponse.json({ content: clubRows(countryOf(request)) });
    }),
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [brawler(16000000, "쉘리"), brawler(16000001, "콜트")] })),
    http.get("*/v1/ranking/brawlers/:id", ({ request, params }) => {
      asked.push(`brawlers/${params.id}:${countryOf(request)}`);
      return HttpResponse.json({ content: [{ ...PLAYER_ROW, brawlerId: Number(params.id), trophies: 2400 }] });
    }),
  );
});
afterEach(() => vi.restoreAllMocks());

const failOnly = (path: string, country: string) =>
  server.use(
    http.get(`*${path}`, ({ request }) => (countryOf(request) === country ? new HttpResponse(null, { status: 500 }) : undefined)),
  );

describe("loadPlayerRankingPage", () => {
  it("글로벌 플레이어 랭킹을 받아 도메인 모델로(클라이언트 rankingQueries.players('global') 와 같은 모양)", async () => {
    server.use(http.get("*/v1/ranking/players", () => HttpResponse.json({ content: [PLAYER_ROW] })));
    const data = await loadPlayerRankingPage();
    expect(data.rankings).toEqual([
      { country: "global", rank: 1, player: { ...rankingPlayer }, trophies: 80000, rankChange: 2 },
    ]);
  });

  it("옆 칸: 한국 · 글로벌 플레이어와 글로벌 클럽을 다섯 줄씩만 넘긴다(글로벌은 표의 응답을 쓴다)", async () => {
    const data = await loadPlayerRankingPage();
    expect(asked.toSorted()).toEqual(["clubs:global", "players:global", "players:kr"]);
    expect(data.rankings).toHaveLength(200);
    expect(summary(data.side.korea)).toEqual({ title: "한국 TOP 5", href: "/rankings?country=kr", names: five("kr 여우") });
    expect(summary(data.side.global)).toEqual({ title: "글로벌 TOP 5", href: "/rankings", names: five("global 여우") });
    expect(summary(data.side.other)).toEqual({ title: "클럽 TOP 5", href: "/rankings/clubs", names: five("global 모임") });
  });

  it("옆 칸이 실패하면 그 목록만 비고 쪽은 산다", async () => {
    failOnly("/v1/ranking/players", "kr");
    const data = await loadPlayerRankingPage();
    expect(data.rankings).toHaveLength(200);
    expect(data.side.korea.rows).toEqual([]);
    expect(data.side.other.rows).toHaveLength(5);
  });

  it("표의 실패는 삼키지 않는다(빈 표 대신 오류 화면)", async () => {
    failOnly("/v1/ranking/players", "global");
    await expect(loadPlayerRankingPage()).rejects.toThrow();
  });
});

describe("loadClubRankingPage", () => {
  it("글로벌 클럽 랭킹과 옆 칸: 한국 · 글로벌 클럽, 글로벌 플레이어", async () => {
    const data = await loadClubRankingPage();
    expect(asked.toSorted()).toEqual(["clubs:global", "clubs:kr", "players:global"]);
    expect(data.rankings).toHaveLength(200);
    expect([data.rankings[0].name, data.rankings[0].memberCount, data.rankings[0].rankChange]).toEqual(["global 모임1", 30, null]);
    expect(summary(data.side.korea)).toEqual({ title: "한국 TOP 5", href: "/rankings/clubs?country=kr", names: five("kr 모임") });
    expect(summary(data.side.global)).toEqual({ title: "글로벌 TOP 5", href: "/rankings/clubs", names: five("global 모임") });
    expect(summary(data.side.other)).toEqual({ title: "플레이어 TOP 5", href: "/rankings", names: five("global 여우") });
  });

  it("옆 칸이 실패하면 그 목록만 빈다", async () => {
    server.use(http.get("*/v1/ranking/players", () => HttpResponse.error()));
    const data = await loadClubRankingPage();
    expect(data.side.other.rows).toEqual([]);
    expect(data.side.korea.rows).toHaveLength(5);
  });

  it("표의 실패는 삼키지 않는다", async () => {
    failOnly("/v1/ranking/clubs", "global");
    await expect(loadClubRankingPage()).rejects.toThrow();
  });
});

describe("loadBrawlerRankingPage", () => {
  it("브롤러 목록과 첫 브롤러의 글로벌 랭킹, 옆 칸은 브롤러와 상관없는 플레이어 · 클럽 랭킹", async () => {
    const data = await loadBrawlerRankingPage();
    expect(data.brawlers.map((b) => [b.id, b.name])).toEqual([
      [16000000, "쉘리"],
      [16000001, "콜트"],
    ]);
    expect(asked.toSorted()).toEqual(["brawlers/16000000:global", "clubs:global", "players:global", "players:kr"]);
    expect(data.rankings.map((r) => [r.brawlerId, r.trophies])).toEqual([[16000000, 2400]]);
    expect(summary(data.side.korea)).toEqual({ title: "한국 TOP 5", href: "/rankings?country=kr", names: five("kr 여우") });
    expect(summary(data.side.global)).toEqual({ title: "글로벌 TOP 5", href: "/rankings", names: five("global 여우") });
    expect(summary(data.side.other)).toEqual({ title: "클럽 TOP 5", href: "/rankings/clubs", names: five("global 모임") });
  });

  it("브롤러 목록이 비면 브롤러 랭킹을 부르지 않고 빈 목록", async () => {
    server.use(http.get("*/v1/brawlers", () => HttpResponse.json({ content: [] })));
    const data = await loadBrawlerRankingPage();
    expect(data).toMatchObject({ brawlers: [], rankings: [], renderedAt: expect.any(Number) });
    expect(asked.filter((a) => a.startsWith("brawlers"))).toEqual([]);
  });

  it("옆 칸이 모두 실패해도 표는 있다", async () => {
    server.use(
      http.get("*/v1/ranking/players", () => new HttpResponse(null, { status: 503 })),
      http.get("*/v1/ranking/clubs", () => new HttpResponse(null, { status: 503 })),
    );
    const data = await loadBrawlerRankingPage();
    expect(data.rankings).toHaveLength(1);
    expect([data.side.korea, data.side.global, data.side.other].map((top) => top.rows)).toEqual([[], [], []]);
  });

  it("표의 실패는 삼키지 않는다", async () => {
    server.use(http.get("*/v1/ranking/brawlers/:id", () => new HttpResponse(null, { status: 500 })));
    await expect(loadBrawlerRankingPage()).rejects.toThrow();
  });
});
