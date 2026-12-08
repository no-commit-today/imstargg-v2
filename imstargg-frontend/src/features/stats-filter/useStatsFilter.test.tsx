import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { StatsPatch } from "@/domains/statistics/patch";
import { useStatsFilter, type StatsFilterDefaults, type StatsFilterKeys } from "./useStatsFilter";

const PATCHES: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-01T00:00:00Z" },
  { patchDate: "2026-10-14", lastBattleAt: "2026-11-10T00:00:00Z" },
];

const ALL_KEYS: StatsFilterKeys = { tier: true, patch: true, trophy: true, event: true };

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

  describe("event", () => {
    it("숫자면 eventId, 아니면 null(전체)", () => {
      expect(renderFilter("?event=15000007").result.current.filter.eventId).toBe(15000007);
      expect(renderFilter("?event=abc").result.current.filter.eventId).toBeNull();
      expect(renderFilter("").result.current.filter.eventId).toBeNull();
    });

    it("고르면 주소에 event 를 쓰고, null 이면 지운다(해시는 남는다)", () => {
      const { result } = renderFilter("#stats");
      act(() => result.current.setFilter({ eventId: 15000007 }));
      expect(window.location.search).toBe("?event=15000007");
      expect(result.current.filter.eventId).toBe(15000007);
      act(() => result.current.setFilter({ eventId: null }));
      expect(window.location.search).toBe("");
      expect(window.location.hash).toBe("#stats");
      expect(result.current.filter.eventId).toBeNull();
    });

    it("켜지 않은 키는 읽지도 쓰지도 않는다", () => {
      const { result } = renderFilter("?event=15000007", {}, { tier: true, patch: true });
      expect(result.current.filter.eventId).toBeUndefined();
      act(() => result.current.setFilter({ eventId: 1 }));
      expect(window.location.search).toBe("?event=15000007");
    });
  });
});
