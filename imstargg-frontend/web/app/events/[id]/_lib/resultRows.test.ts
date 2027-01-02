import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import { joinResultRows } from "@/domains/statistics/resultRows";
import type { StatsTier } from "@/domains/statistics/tier";
import { toResultRowView } from "./resultRows";

const brawler = (id: number, name: string, role: Brawler["role"] = "DAMAGE_DEALER", rarity: Brawler["rarity"] = "EPIC"): Brawler => ({
  id,
  name,
  rarity,
  role,
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: `https://cdn.test/pin/${id}.webp`,
});
const FROG = brawler(16000111, "선더 프로그", "ARTILLERY", "LEGENDARY");
const VINS = brawler(16000105, "빈스", "DAMAGE_DEALER", "MYTHIC");
const COLT = brawler(16000001, "콜트", "DAMAGE_DEALER", "RARE");
const PAM = brawler(16000016, "팸", "SUPPORT");

const item = (b: Brawler | null, tier: StatsTier | null, score: number, win: number, pick = 0.05, battles = 1000): BrawlerResultStatsItem => ({
  brawler: b,
  battleCount: battles,
  pickRate: pick,
  winRate: win,
  starPlayerRate: 0.1,
  tierScore: score,
  tier,
  banRate: null,
});

describe("전체 대비 글자", () => {
  it("반올림해 0 이 되는 작은 음수 차는 '−0.0%p' 가 아니다", () => {
    const [row] = joinResultRows([item(COLT, "A", 60, 0.5)], [item(COLT, "A", 60, 0.5004)]);
    expect(toResultRowView(row).diff).toBe("±0.0%p");
  });
});

describe("경쟁전 밴률", () => {
  const withBan = (i: BrawlerResultStatsItem, banRate: number | null): BrawlerResultStatsItem => ({ ...i, banRate });

  it("밴률 글자는 소수 한 자리 %, 없으면 null", () => {
    const [a, b] = joinResultRows([withBan(item(FROG, "S", 95, 0.7), 0.3), withBan(item(VINS, "S", 90, 0.6), null)], []);
    expect(toResultRowView(a).banRate).toBe("30.0%");
    expect(toResultRowView(b).banRate).toBeNull();
  });
});

describe("toResultRowView", () => {
  it("글자 · 주소 · 그림. 짝(함께하면 좋은 브롤러) 값은 두지 않는다", () => {
    const [row] = joinResultRows([item(FROG, "S", 95, 0.7163, 0.0529, 15349)], [item(FROG, "S", 80, 0.6763)]);
    const view = toResultRowView(row);
    expect(view).toEqual({
      id: 16000111,
      href: "/brawlers/16000111",
      name: "선더 프로그",
      rarity: "legendary",
      roleName: "투척수",
      roleIconUrl: expect.stringMatching(/^\/assets\/.+\.svg$/),
      portraitUrl: "https://cdn.test/portrait/16000111.webp",
      tier: "S",
      winRate: "71.6%",
      pickRate: "5.3%",
      diff: "+4.0%p",
      overallWinRate: "67.6%",
      battles: "15,349",
      banRate: null,
    });
    expect(Object.keys(view)).not.toContain("pairs");
  });

  it("전체 승률이 없으면 차이 · 전체 승률 글자가 null", () => {
    const [row] = joinResultRows([item(PAM, "B", 40, 0.5)], []);
    const view = toResultRowView(row);
    expect([view.diff, view.overallWinRate]).toEqual([null, null]);
  });
});
