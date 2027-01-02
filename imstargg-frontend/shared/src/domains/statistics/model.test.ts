import { describe, expect, it } from "vitest";
import {
  toBrawlerResultStats,
  toBrawlerRankStats,
  toPairResultStatsItem,
  toEnemyResultStatsItem,
  toTrioResultStatsItem,
  toItemOwnership,
} from "@/domains/statistics/model";

const fakeBrawler = (id: number) => ({
  id,
  name: { ko: `브롤러${id}` },
  rarity: "RARE" as const,
  role: "DAMAGE_DEALER" as const,
  gadgets: [],
  gears: [],
  starPowers: [],
  hyperCharge: null,
  portraitImageUrl: null, pinImageUrl: null,
  buffies: null,
});

describe("toBrawlerResultStats", () => {
  it("DTO 를 도메인으로 매핑한다", () => {
    const result = toBrawlerResultStats({
      totalBattleCount: 1000,
      items: [
        {
          brawler: fakeBrawler(16000000),
          battleCount: 100,
          pickRate: 0.1,
          winRate: 0.55,
          starPlayerRate: 0.2,
          tierScore: 80,
          tier: "S",
        },
      ],
    });
    expect(result.totalBattleCount).toBe(1000);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].brawler?.id).toBe(16000000);
    expect(result.items[0].battleCount).toBe(100);
    expect(result.items[0].tier).toBe("S");
  });

  it("brawler 가 null 이어도 처리한다", () => {
    const result = toBrawlerResultStats({
      totalBattleCount: 0,
      items: [
        {
          brawler: null,
          battleCount: 5,
          pickRate: 0.01,
          winRate: 0.5,
          starPlayerRate: 0,
          tierScore: 0,
          tier: "D",
        },
      ],
    });
    expect(result.items[0].brawler).toBeNull();
  });

  it("tier 가 null 이면 티어 없음(null)으로 매핑한다", () => {
    const result = toBrawlerResultStats({
      totalBattleCount: 0,
      items: [
        {
          brawler: null,
          battleCount: 1,
          pickRate: 0,
          winRate: 0,
          starPlayerRate: 0,
          tierScore: 66,
          tier: null,
        },
      ],
    });
    expect(result.items[0].tier).toBeNull();
  });

  it("알 수 없는 tier 는 티어 없음(null)으로 매핑한다", () => {
    const result = toBrawlerResultStats({
      totalBattleCount: 0,
      items: [
        {
          brawler: null,
          battleCount: 1,
          pickRate: 0,
          winRate: 0,
          starPlayerRate: 0,
          tierScore: 0,
          tier: "Z",
        },
      ],
    });
    expect(result.items[0].tier).toBeNull();
  });

  const item = {
    brawler: fakeBrawler(16000000),
    battleCount: 1,
    pickRate: 0,
    winRate: 0,
    starPlayerRate: 0,
    tierScore: 0,
    tier: null,
  };

  it("banRate 가 없는 옛 응답은 null 로 받는다", () => {
    const result = toBrawlerResultStats({ totalBattleCount: 10, items: [item] });
    expect(result.items[0].banRate).toBeNull();
  });

  it("banRate 0 은 0 으로, 값은 그대로, null 은 null 로 둔다", () => {
    const result = toBrawlerResultStats({
      totalBattleCount: 10,
      items: [{ ...item, banRate: 0 }, { ...item, banRate: 0.35 }, { ...item, banRate: null }],
    });
    expect(result.items.map((it) => it.banRate)).toEqual([0, 0.35, null]);
  });
});

describe("toBrawlerRankStats", () => {
  it("매핑한다", () => {
    const result = toBrawlerRankStats({
      brawler: fakeBrawler(16000001),
      totalBattleCount: 50,
      averageRank: 4.32,
    });
    expect(result.brawler?.id).toBe(16000001);
    expect(result.averageRank).toBe(4.32);
  });
});

describe("toPairResultStatsItem", () => {
  it("매핑한다", () => {
    const result = toPairResultStatsItem({
      brawler: fakeBrawler(1),
      pairBrawler: fakeBrawler(2),
      battleCount: 100,
      pickRate: 0.05,
      winRate: 0.6,
    });
    expect(result.brawler?.id).toBe(1);
    expect(result.pairBrawler?.id).toBe(2);
  });
});

describe("toTrioResultStatsItem", () => {
  it("toTrioResultStatsItem 는 pairBrawlers 의 null 을 버린다", () => {
    const result = toTrioResultStatsItem({
      brawler: fakeBrawler(1),
      pairBrawlers: [fakeBrawler(2), null],
      battleCount: 100,
      pickRate: 0.05,
      winRate: 0.6,
    });
    expect(result.brawler?.id).toBe(1);
    expect(result.pairBrawlers).toHaveLength(1);
    expect(result.pairBrawlers[0].id).toBe(2);
  });
});

describe("toEnemyResultStatsItem", () => {
  it("매핑한다", () => {
    const result = toEnemyResultStatsItem({
      brawler: fakeBrawler(1),
      enemyBrawler: fakeBrawler(3),
      battleCount: 200,
      pickRate: 0.08,
      winRate: 0.4,
    });
    expect(result.enemyBrawler?.id).toBe(3);
  });
});

describe("toItemOwnership", () => {
  it("5개 카테고리를 그대로 매핑", () => {
    const result = toItemOwnership({
      gears: [{ itemId: 1, ownershipRate: 0.5, ownerCount: 100, totalCount: 200 }],
      gadgets: [],
      starPowers: [],
      hyperCharges: [],
      buffies: [{ buffyType: "MYTHIC_GEAR", ownershipRate: 0.1, ownerCount: 10, totalCount: 100 }],
    });
    expect(result.gears).toHaveLength(1);
    expect(result.buffies).toHaveLength(1);
    expect(result.buffies[0].buffyType).toBe("MYTHIC_GEAR");
  });
});
