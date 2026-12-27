import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { StatsPatch } from "@/domains/statistics/patch";
import { useStatsFilter, type StatsFilterDefaults, type StatsFilterKeys } from "./useStatsFilter";

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-01T00:00:00Z" },
  { patchDate: "2026-10-14", lastBattleAt: "2026-11-10T00:00:00Z" },
];

const ALL_KEYS: StatsFilterKeys = { tier: true, patch: true, trophy: true };

function renderFilter(search: string, defaults: StatsFilterDefaults = {}, keys: StatsFilterKeys = ALL_KEYS) {
  window.history.replaceState(null, "", `/brawlers/16000001${search}`);
  return renderHook(() => useStatsFilter(keys, defaults, PATCHES));
}

describe("useStatsFilter", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  describe("주소의 모르는 값은 부르는 쪽의 기본값으로 읽는다", () => {
    it("tier", () => {
      const { result } = renderFilter("?tier=BOGUS", { tierRange: "TROPHY_2000_PLUS" });
      expect(result.current.filter.tierRange).toBe("TROPHY_2000_PLUS");
    });

    it("trophy", () => {
      const { result } = renderFilter("?trophy=TROPHY_9_PLUS", { trophyRange: "TROPHY_2000_PLUS" });
      expect(result.current.filter.trophyRange).toBe("TROPHY_2000_PLUS");
    });

    it("값이 없으면 부르는 쪽의 기본값", () => {
      const { result } = renderFilter("", { tierRange: "RANKED_MYTHIC_PLUS", trophyRange: "TROPHY_500_PLUS" });
      expect(result.current.filter).toMatchObject({ tierRange: "RANKED_MYTHIC_PLUS", trophyRange: "TROPHY_500_PLUS" });
    });
  });

  it("전역 기본값과 같은 값은 부르는 쪽 기본값이 달라도 그 값으로 읽는다", () => {
    const { result } = renderFilter("?tier=TROPHY_1000_PLUS&trophy=TROPHY_1000_PLUS", {
      tierRange: "TROPHY_2000_PLUS",
      trophyRange: "TROPHY_2000_PLUS",
    });
    expect(result.current.filter).toMatchObject({ tierRange: "TROPHY_1000_PLUS", trophyRange: "TROPHY_1000_PLUS" });
  });

  it("옛 티어 이름(SOLO_RANK_*)은 새 이름으로 읽는다", () => {
    const { result } = renderFilter("?tier=SOLO_RANK_MYTHIC_PLUS", { tierRange: "TROPHY_2000_PLUS" });
    expect(result.current.filter.tierRange).toBe("RANKED_MYTHIC_PLUS");
  });

  it("고르면 주소에 쓰고 기본값이면 지운다(해시는 남는다)", () => {
    const { result } = renderFilter("#stats");
    act(() => result.current.setFilter({ trophyRange: "TROPHY_2000_PLUS" }));
    expect(window.location.search).toBe("?trophy=TROPHY_2000_PLUS");
    act(() => result.current.setFilter({ trophyRange: "TROPHY_1000_PLUS" }));
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#stats");
  });

  it("켜지 않은 키는 읽지도 쓰지도 않고, 모르는 키는 주소에 그대로 둔다", () => {
    const { result } = renderFilter("?event=15000007&trophy=TROPHY_2000_PLUS", {}, { tier: true, patch: true });
    expect(result.current.filter).toEqual({ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" });
    act(() => result.current.setFilter({ trophyRange: "TROPHY_500_PLUS" }));
    expect(window.location.search).toBe("?event=15000007&trophy=TROPHY_2000_PLUS");
    act(() => result.current.setFilter({ tierRange: "TROPHY_2000_PLUS" }));
    expect(window.location.search).toBe("?event=15000007&trophy=TROPHY_2000_PLUS&tier=TROPHY_2000_PLUS");
  });
});
