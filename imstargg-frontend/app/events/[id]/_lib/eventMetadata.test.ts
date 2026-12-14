import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BattleEvent } from "@/domains/event/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import { eventMetadataDescription, eventMetadataTitle, isEventNoindex, topBrawlerNames } from "./eventMetadata";
import type { EventStats } from "./loadEventPage";

const brawler = (id: number, name: string): Brawler => ({
  id,
  name,
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
});

const item = (b: Brawler | null, tierScore: number, tier: BrawlerResultStatsItem["tier"]): BrawlerResultStatsItem => ({
  brawler: b,
  battleCount: 100,
  pickRate: 0.1,
  winRate: 0.5,
  starPlayerRate: 0.1,
  tierScore,
  tier,
  banRate: null,
});

const BALL: BattleEvent = {
  id: 15001330,
  mode: { id: 5, name: "브롤볼", iconImageUrl: null, colorKey: null, resultType: "RESULT" },
  mapName: "인기 급증",
  mapImageUrl: null,
};

const result = (items: BrawlerResultStatsItem[]): EventStats => ({
  type: "result",
  patches: [],
  event: { totalBattleCount: 1000, items },
  overall: null,
});

const RESULT = result([
  item(brawler(1, "콜트"), 40, "B"),
  item(brawler(2, "쉘리"), 70, "S"),
  item(brawler(3, "니타"), 90, null),
  item(brawler(4, "불"), 60, "A"),
  item(brawler(5, "브록"), 50, "A"),
]);

const RANK: EventStats = {
  type: "rank",
  patches: [],
  rank: [
    { brawler: brawler(1, "콜트"), totalBattleCount: 10, averageRank: 4.2 },
    { brawler: brawler(2, "쉘리"), totalBattleCount: 10, averageRank: 2.1 },
    { brawler: null, totalBattleCount: 10, averageRank: 1.0 },
    { brawler: brawler(4, "불"), totalBattleCount: 10, averageRank: 3.3 },
  ],
};

describe("topBrawlerNames", () => {
  it("결과형: 표의 처음 정렬처럼 티어 내림차순 셋, 티어 없는 줄은 뺀다", () => {
    expect(topBrawlerNames(RESULT)).toEqual(["쉘리", "불", "브록"]);
  });

  it("순위형: 평균 순위 오름차순 셋, 브롤러 없는 줄은 뺀다", () => {
    expect(topBrawlerNames(RANK)).toEqual(["쉘리", "불", "콜트"]);
  });

  it("통계를 모으지 않는 모드 · 통계 없음은 빈 배열", () => {
    expect(topBrawlerNames({ type: "unsupported" })).toEqual([]);
    expect(topBrawlerNames({ type: "result", patches: [], event: null, overall: null })).toEqual([]);
    expect(topBrawlerNames({ type: "rank", patches: [], rank: null })).toEqual([]);
  });
});

describe("eventMetadataTitle", () => {
  it("결과형 · 순위형은 추천 브롤러와 지표를, 통계를 모으지 않는 모드는 맵 · 모드만", () => {
    expect(eventMetadataTitle(BALL, RESULT)).toBe("인기 급증 (브롤볼) 추천 브롤러 · 티어 · 승률 | ImStarGG");
    expect(eventMetadataTitle(BALL, RANK)).toBe("인기 급증 (브롤볼) 추천 브롤러 · 평균 순위 | ImStarGG");
    expect(eventMetadataTitle({ ...BALL, mode: null }, { type: "unsupported" })).toBe("인기 급증 (이벤트) | ImStarGG");
  });
});

describe("eventMetadataDescription", () => {
  it("위쪽 브롤러가 있으면 이름을 넣는다", () => {
    expect(eventMetadataDescription(BALL, RESULT)).toBe(
      "브롤스타즈 브롤볼 맵 인기 급증의 추천 브롤러: 쉘리 · 불 · 브록. 브롤러별 티어 · 승률 · 픽률.",
    );
    expect(eventMetadataDescription(BALL, RANK)).toBe(
      "브롤스타즈 브롤볼 맵 인기 급증의 추천 브롤러: 쉘리 · 불 · 콜트. 브롤러별 평균 순위.",
    );
  });

  it("통계가 없으면 이름 없이, 통계를 모으지 않는 모드는 맵만", () => {
    expect(eventMetadataDescription(BALL, result([]))).toBe("브롤스타즈 브롤볼 맵 인기 급증의 브롤러별 티어 · 승률 · 픽률.");
    expect(eventMetadataDescription(BALL, { type: "unsupported" })).toBe("브롤스타즈 브롤볼 맵 인기 급증.");
  });
});

describe("isEventNoindex", () => {
  it("열려 있지 않고 통계도 없는 지난 맵만 색인하지 않는다", () => {
    expect(isEventNoindex({ endTime: null, ranked: false, stats: result([]) })).toBe(true);
    expect(isEventNoindex({ endTime: null, ranked: false, stats: { type: "unsupported" } })).toBe(true);
    expect(isEventNoindex({ endTime: null, ranked: false, stats: RESULT })).toBe(false);
  });

  it("로테이션 · 경쟁전 맵은 통계가 비어도(패치 직후) 색인한다", () => {
    expect(isEventNoindex({ endTime: "2026-12-11T00:00:00Z", ranked: false, stats: result([]) })).toBe(false);
    expect(isEventNoindex({ endTime: null, ranked: true, stats: result([]) })).toBe(false);
  });
});
