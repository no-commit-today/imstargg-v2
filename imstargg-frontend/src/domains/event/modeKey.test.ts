import { describe, expect, it } from "vitest";
import { MODE_KEYS } from "@/ds/components";
import { EVENT_MODE_KEYS, eventModeKey } from "@/domains/event/modeKey";

describe("eventModeKey", () => {
  it("모드 번호를 모드 색 키로 바꾼다(젬그랩은 0 이다)", () => {
    expect(eventModeKey(0)).toBe("gem-grab");
    expect(eventModeKey(2)).toBe("heist");
    expect(eventModeKey(3)).toBe("bounty");
    expect(eventModeKey(5)).toBe("brawl-ball");
    expect(eventModeKey(17)).toBe("hot-zone");
    expect(eventModeKey(20)).toBe("knockout");
    expect(eventModeKey(45)).toBe("brawl-hockey");
  });

  it("같은 모드의 다른 판은 같은 키다(솔로 · 듀오 · 트리오 쇼다운, 5대5 녹아웃 · 5대5 클린 아웃)", () => {
    expect([6, 9, 38].map(eventModeKey)).toEqual(["showdown", "showdown", "showdown"]);
    expect(eventModeKey(35)).toBe("knockout");
    expect(eventModeKey(31)).toBe("clean-out");
    expect(eventModeKey(25)).toBe("clean-out");
  });

  it("색을 정하지 않은 모드(바스켓 브롤 · 브롤 아레나 · 모르는 번호)와 모드가 없으면 null", () => {
    expect(eventModeKey(22)).toBeNull();
    expect(eventModeKey(48)).toBeNull();
    expect(eventModeKey(999)).toBeNull();
    expect(eventModeKey(null)).toBeNull();
    expect(eventModeKey(undefined)).toBeNull();
  });

  it("키는 디자인 시스템 ModeLabel 의 data-mode 아홉과 같다", () => {
    expect([...EVENT_MODE_KEYS].sort()).toEqual([...MODE_KEYS].sort());
  });
});
