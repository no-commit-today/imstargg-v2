import { describe, it, expect } from "vitest";
import { toPlayerBrawlerStatsItem, toPlayerPercentile, toPlayerSeasonStats } from "@/domains/statistics/player";
import type { PlayerBrawlerStatsItemResponse } from "@/domains/statistics/dto";

describe("toPlayerBrawlerStatsItem", () => {
  it("brawler 정보와 결과 카운트를 매핑한다", () => {
    const dto: PlayerBrawlerStatsItemResponse = {
      brawler: {
        id: 1,
        name: { ko: "샐리", en: "Shelly" },
        rarity: "STARTING_BRAWLER",
        role: "DAMAGE_DEALER",
        portraitImageUrl: null, pinImageUrl: null,
      },
      totalBattleCount: 100,
      victoryCount: 60,
      defeatCount: 35,
      drawCount: 5,
      winRate: 0.6,
    };
    const result = toPlayerBrawlerStatsItem(dto);
    expect(result.brawler?.id).toBe(1);
    expect(result.brawler?.name).toBe("샐리");
    expect(result.totalBattleCount).toBe(100);
    expect(result.winRate).toBe(0.6);
  });

  it("brawler 가 null 이면 brawler 도 null", () => {
    const dto: PlayerBrawlerStatsItemResponse = {
      brawler: null,
      totalBattleCount: 10,
      victoryCount: 5,
      defeatCount: 5,
      drawCount: 0,
      winRate: 0.5,
    };
    const result = toPlayerBrawlerStatsItem(dto);
    expect(result.brawler).toBeNull();
  });
});

describe("toPlayerSeasonStats", () => {
  it("전체 전투 수와 항목을 응답 순서대로 옮긴다(정렬하지 않는다)", () => {
    const item = (id: number, winRate: number): PlayerBrawlerStatsItemResponse => ({
      brawler: { id, name: { ko: `b${id}` }, rarity: "RARE", role: "TANK", portraitImageUrl: null, pinImageUrl: null },
      totalBattleCount: 10,
      victoryCount: 5,
      defeatCount: 5,
      drawCount: 0,
      winRate,
    });
    const result = toPlayerSeasonStats({
      startBattleDate: "2026-11-15",
      endBattleDate: "2026-12-07",
      totalBattleCount: 20,
      items: [item(1, 0.3), item(2, 0.9)],
    });
    expect(result.totalBattleCount).toBe(20);
    expect(result.items.map((i) => i.brawler?.id)).toEqual([1, 2]);
  });
});

describe("toPlayerPercentile", () => {
  it("toPlayerPercentile 은 값을 글자 그대로 두고 브롤러를 번호로 찾게 바꾼다", () => {
    expect(
      toPlayerPercentile({ trophy: "64.20", ranked: "0.35", brawlers: [{ brawlerId: 16000000, trophy: "10.00" }, { brawlerId: 16000001, trophy: "4.52" }] }),
    ).toEqual({ trophy: "64.20", ranked: "0.35", brawlerTrophies: { 16000000: "10.00", 16000001: "4.52" } });
  });
  it("toPlayerPercentile 은 값이 없는 응답을 그대로 옮긴다", () => {
    expect(toPlayerPercentile({ trophy: null, ranked: null, brawlers: [] })).toEqual({ trophy: null, ranked: null, brawlerTrophies: {} });
  });
});
