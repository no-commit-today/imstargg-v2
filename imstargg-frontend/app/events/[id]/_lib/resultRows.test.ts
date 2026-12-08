import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import type { StatsTier } from "@/domains/statistics/tier";
import {
  DEFAULT_RESULT_SORT,
  formatPercentPoint,
  joinResultRows,
  sortResultRows,
  toResultRowView,
  type ResultStatRow,
} from "./resultRows";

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
});

describe("joinResultRows", () => {
  it("이벤트 통계 순서대로 전체 승률을 잇고 차이(%p)를 낸다. 등급 없는 행 · 브롤러 없는 행은 뺀다", () => {
    const rows = joinResultRows(
      [
        item(FROG, "S", 95, 0.716, 0.053, 15349),
        item(COLT, null, 0, 0.7, 0.001, 120),
        item(null, "A", 50, 0.5),
        item(VINS, "S", 90, 0.664, 0.036, 10431),
        item(PAM, "B", 40, 0.5),
      ],
      [item(VINS, "A", 60, 0.62), item(FROG, "S", 80, 0.676), item(COLT, "C", 20, 0.49)],
    );
    expect(rows.map((r) => [r.brawler.name, r.tier, r.winRate, r.overallWinRate, r.diff])).toEqual([
      ["선더 프로그", "S", 0.716, 0.676, 4],
      ["빈스", "S", 0.664, 0.62, 4.4],
      ["팸", "B", 0.5, null, null],
    ]);
  });

  it("전체 통계의 등급이 없어도(표본 부족) 승률은 잇는다", () => {
    const rows = joinResultRows([item(COLT, "A", 60, 0.55)], [item(COLT, null, 0, 0.5)]);
    expect(rows[0].overallWinRate).toBe(0.5);
    expect(rows[0].diff).toBe(5);
  });
});

describe("formatPercentPoint", () => {
  it("부호를 늘 붙이고(빼기는 U+2212) 소수 한 자리 + %p, 0 은 부호 없이", () => {
    expect(formatPercentPoint(4)).toBe("+4.0%p");
    expect(formatPercentPoint(-0.6)).toBe("−0.6%p");
    expect(formatPercentPoint(0)).toBe("0.0%p");
  });

  it("반올림해 0 이 되는 작은 음수 차는 '−0.0%p' 가 아니다", () => {
    const [row] = joinResultRows([item(COLT, "A", 60, 0.5)], [item(COLT, "A", 60, 0.5004)]);
    expect(toResultRowView(row).diff).toBe("0.0%p");
  });
});

describe("sortResultRows", () => {
  const rows: ResultStatRow[] = joinResultRows(
    [item(FROG, "S", 95, 0.716, 0.053, 15349), item(VINS, "S", 90, 0.664, 0.036, 10431), item(PAM, "B", 40, 0.55, 0.08, 20000)],
    [item(FROG, "S", 80, 0.676), item(VINS, "A", 60, 0.62)],
  );

  it("처음 정렬은 티어 내림차순(티어 점수)", () => {
    expect(DEFAULT_RESULT_SORT).toEqual({ key: "tier", direction: "descending" });
    expect(sortResultRows(rows, DEFAULT_RESULT_SORT).map((r) => r.brawler.name)).toEqual(["선더 프로그", "빈스", "팸"]);
  });

  it("전체 대비는 차이가 없는 행(전체 승률 없음)을 방향과 상관없이 끝에 둔다", () => {
    expect(sortResultRows(rows, { key: "diff", direction: "descending" }).map((r) => r.brawler.name)).toEqual(["빈스", "선더 프로그", "팸"]);
    expect(sortResultRows(rows, { key: "diff", direction: "ascending" }).map((r) => r.brawler.name)).toEqual(["선더 프로그", "빈스", "팸"]);
  });

  it("승률 · 픽률 · 전투로 정렬한 새 배열", () => {
    expect(sortResultRows(rows, { key: "pickRate", direction: "descending" }).map((r) => r.brawler.name)).toEqual(["팸", "선더 프로그", "빈스"]);
    expect(sortResultRows(rows, { key: "battleCount", direction: "ascending" }).map((r) => r.brawler.name)).toEqual(["빈스", "선더 프로그", "팸"]);
    expect(sortResultRows(rows, { key: "winRate", direction: "ascending" }).map((r) => r.brawler.name)).toEqual(["팸", "빈스", "선더 프로그"]);
    expect(rows.map((r) => r.brawler.name)).toEqual(["선더 프로그", "빈스", "팸"]);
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
    });
    expect(Object.keys(view)).not.toContain("pairs");
  });

  it("전체 승률이 없으면 차이 · 전체 승률 글자가 null", () => {
    const [row] = joinResultRows([item(PAM, "B", 40, 0.5)], []);
    const view = toResultRowView(row);
    expect([view.diff, view.overallWinRate]).toEqual([null, null]);
  });
});
