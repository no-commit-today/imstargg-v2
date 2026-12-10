import { describe, expect, it } from "vitest";
import { MODE_KEYS } from "@/ds/components";
import { EVENT_MODE_KEYS, toEventModeKey } from "@/domains/event/modeKey";

describe("toEventModeKey", () => {
  it("응답의 colorKey 를 모드 색 키로 받는다", () => {
    expect(toEventModeKey("gem-grab")).toBe("gem-grab");
    expect(toEventModeKey("clean-out")).toBe("clean-out");
  });

  it("색을 정하지 않은 모드(null) · 없는 값 · 모르는 키는 null", () => {
    expect(toEventModeKey(null)).toBeNull();
    expect(toEventModeKey(undefined)).toBeNull();
    expect(toEventModeKey("basketball")).toBeNull();
  });

  it("키는 디자인 시스템 ModeLabel 의 data-mode 아홉과 같다", () => {
    expect([...EVENT_MODE_KEYS].sort()).toEqual([...MODE_KEYS].sort());
  });
});
