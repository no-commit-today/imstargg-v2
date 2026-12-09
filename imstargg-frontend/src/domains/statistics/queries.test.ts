import { describe, expect, it } from "vitest";
import { sameStatsFilter } from "./queries";

describe("sameStatsFilter", () => {
  it("티어 구간 · 패치가 모두 같으면 같은 조건이다(객체가 달라도)", () => {
    expect(sameStatsFilter({ tier: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, { tier: "TROPHY_1000_PLUS", patchDate: "2026-11-11" })).toBe(true);
  });

  it("티어 구간이나 패치 하나라도 다르면 다른 조건이다", () => {
    expect(sameStatsFilter({ tier: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, { tier: "TROPHY_2000_PLUS", patchDate: "2026-11-11" })).toBe(false);
    expect(sameStatsFilter({ tier: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, { tier: "TROPHY_1000_PLUS", patchDate: "2026-11-03" })).toBe(false);
  });
});
