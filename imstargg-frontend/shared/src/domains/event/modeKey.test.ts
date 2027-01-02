import { describe, expect, it } from "vitest";
import { toEventModeKey } from "@/domains/event/modeKey";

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
});
