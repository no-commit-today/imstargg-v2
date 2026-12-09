import { describe, expect, it } from "vitest";
import { skipToken } from "@tanstack/react-query";
import type { StatsPatch } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, sameStatsFilter, statsQueries, toStatsFilter } from "@/domains/statistics/queries";

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-20T00:00:00Z" },
  { patchDate: "2026-10-14", lastBattleAt: "2026-11-10T00:00:00Z" },
];

describe("toStatsFilter", () => {
  it("패치일이 있으면 요청 조건을 만든다", () => {
    expect(toStatsFilter({ tierRange: "TROPHY_2000_PLUS", patchDate: "2026-11-11" })).toEqual({
      tierRange: "TROPHY_2000_PLUS",
      patchDate: "2026-11-11",
    });
  });
  it("패치일이 없으면 조건이 없다(null)", () => {
    expect(toStatsFilter({ tierRange: "TROPHY_1000_PLUS", patchDate: null })).toBeNull();
  });
});

describe("isDefaultStatsFilter", () => {
  it("기본 티어 · 첫 패치만 기본이고, 조건이 없으면 기본이 아니다", () => {
    expect(isDefaultStatsFilter({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, PATCHES)).toBe(true);
    expect(isDefaultStatsFilter({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-10-14" }, PATCHES)).toBe(false);
    expect(isDefaultStatsFilter(null, PATCHES)).toBe(false);
  });
});

describe("sameStatsFilter", () => {
  it("티어 구간 · 패치가 모두 같으면 같은 조건이다(객체가 달라도)", () => {
    expect(sameStatsFilter({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" })).toBe(true);
  });

  it("티어 구간이나 패치 하나라도 다르면 다른 조건이다", () => {
    expect(sameStatsFilter({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, { tierRange: "TROPHY_2000_PLUS", patchDate: "2026-11-11" })).toBe(false);
    expect(sameStatsFilter({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-03" })).toBe(false);
  });

  it("조건이 없으면 둘 다 없을 때만 같다", () => {
    expect(sameStatsFilter(null, null)).toBe(true);
    expect(sameStatsFilter(null, { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" })).toBe(false);
  });
});

describe("조건이 없는 쿼리", () => {
  it("1인 · 순위 통계와 시즌 통계는 skipToken 으로 부르지 않는다", () => {
    expect(statsQueries.brawlerResult(null, null).queryFn).toBe(skipToken);
    expect(statsQueries.brawlerRank(15000001, null).queryFn).toBe(skipToken);
    expect(statsQueries.playerSeasonStats("#ABC", "trophy", null).queryFn).toBe(skipToken);
  });
});
