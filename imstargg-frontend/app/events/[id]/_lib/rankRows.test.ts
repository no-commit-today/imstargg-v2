import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerRankStats } from "@/domains/statistics/model";
import { DEFAULT_RANK_SORT, formatAverageRank, sortRankRows, toRankRows, toRankRowView } from "./rankRows";

const brawler = (id: number, name: string, role: Brawler["role"] = "TANK", rarity: Brawler["rarity"] = "RARE"): Brawler => ({
  id,
  name,
  rarity,
  role,
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: null,
});
const SHELLY = brawler(16000000, "쉘리", "DAMAGE_DEALER", "STARTING_BRAWLER");
const BULL = brawler(16000002, "불");
const EDGAR = brawler(16000043, "에드거", "ASSASSIN", "EPIC");
const stat = (b: Brawler | null, averageRank: number, totalBattleCount: number): BrawlerRankStats => ({ brawler: b, averageRank, totalBattleCount });

describe("toRankRows", () => {
  it("받은 순서대로, 브롤러가 빠진 행은 뺀다(전투 하한은 서버가 맡는다)", () => {
    const rows = toRankRows([stat(BULL, 3.1, 28770), stat(null, 1.2, 10), stat(SHELLY, 2.8, 41208)]);
    expect(rows.map((r) => [r.brawler.name, r.averageRank, r.battleCount])).toEqual([
      ["불", 3.1, 28770],
      ["쉘리", 2.8, 41208],
    ]);
  });
});

describe("sortRankRows", () => {
  const rows = toRankRows([stat(BULL, 3.1, 28770), stat(EDGAR, 3.2, 35912), stat(SHELLY, 2.8, 41208)]);

  it("처음 정렬은 평균 순위 오름차순(낮을수록 좋다)", () => {
    expect(DEFAULT_RANK_SORT).toEqual({ key: "averageRank", direction: "ascending" });
    expect(sortRankRows(rows, DEFAULT_RANK_SORT).map((r) => r.brawler.name)).toEqual(["쉘리", "불", "에드거"]);
  });

  it("전투로도 정렬한다(새 배열)", () => {
    expect(sortRankRows(rows, { key: "battleCount", direction: "descending" }).map((r) => r.brawler.name)).toEqual(["쉘리", "에드거", "불"]);
    expect(rows.map((r) => r.brawler.name)).toEqual(["불", "에드거", "쉘리"]);
  });
});

describe("formatAverageRank · toRankRowView", () => {
  it("평균 순위는 소수 한 자리 + '위'", () => {
    expect(formatAverageRank(2.8)).toBe("2.8위");
    expect(formatAverageRank(4)).toBe("4.0위");
    expect(formatAverageRank(3.25)).toBe("3.3위");
  });

  it("글자 · 주소 · 그림", () => {
    const [row] = toRankRows([stat(SHELLY, 2.8, 41208)]);
    expect(toRankRowView(row)).toEqual({
      id: 16000000,
      href: "/brawlers/16000000",
      name: "쉘리",
      rarity: "starting",
      roleName: "대미지 딜러",
      roleIconUrl: expect.stringMatching(/^\/assets\/.+\.svg$/),
      portraitUrl: "https://cdn.test/portrait/16000000.webp",
      averageRank: "2.8위",
      battles: "41,208",
    });
  });
});
