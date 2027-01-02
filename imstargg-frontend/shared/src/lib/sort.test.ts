import { describe, expect, it } from "vitest";
import { nextSortOrder } from "@/lib/sort";

describe("nextSortOrder — README 순서", () => {
  it("쉬는 열은 내림차순부터, 그 뒤로 오름차순 · 내림차순을 오간다", () => {
    expect(nextSortOrder(null)).toBe("descending");
    expect(nextSortOrder("descending")).toBe("ascending");
    expect(nextSortOrder("ascending")).toBe("descending");
  });
});
