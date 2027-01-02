import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerRankStats } from "@/domains/statistics/model";
import { toRankRows } from "@/domains/statistics/rankRows";
import { toRankRowView } from "./rankRows";

const brawler = (id: number, name: string, role: Brawler["role"] = "TANK", rarity: Brawler["rarity"] = "RARE"): Brawler => ({
  id,
  name,
  rarity,
  role,
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: null,
});
const SHELLY = brawler(16000000, "쉘리", "DAMAGE_DEALER", "STARTING_BRAWLER");
const stat = (b: Brawler | null, averageRank: number, totalBattleCount: number): BrawlerRankStats => ({ brawler: b, averageRank, totalBattleCount });

describe("toRankRowView", () => {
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
