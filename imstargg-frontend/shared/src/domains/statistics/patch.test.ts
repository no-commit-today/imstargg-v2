import { describe, expect, it } from "vitest";
import {
  formatPatchLabel,
  isRecentPatchDate,
  resolvePatchDate,
  toStatsPatch,
  type StatsPatch,
} from "@/domains/statistics/patch";

const patches: StatsPatch[] = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
];

describe("resolvePatchDate", () => {
  it("목록에 있는 값은 그 패치다", () => {
    expect(resolvePatchDate(patches, "2026-11-03")).toBe("2026-11-03");
  });

  it.each(["2026-10-01", "abc", "LAST_WEEK"])("목록에 없는 값(%s)은 가장 최근 패치다", (value) => {
    expect(resolvePatchDate(patches, value)).toBe("2026-11-11");
  });

  it.each([undefined, null, ""])("값이 없으면(%s) 가장 최근 패치다", (value) => {
    expect(resolvePatchDate(patches, value)).toBe("2026-11-11");
  });

  it("목록이 비었으면 패치가 없다", () => {
    expect(resolvePatchDate([], "2026-11-03")).toBeNull();
    expect(resolvePatchDate([], undefined)).toBeNull();
  });
});

describe("isRecentPatchDate", () => {
  it("가장 최근 패치인지 안다", () => {
    expect(isRecentPatchDate(patches, "2026-11-11")).toBe(true);
    expect(isRecentPatchDate(patches, "2026-11-03")).toBe(false);
    expect(isRecentPatchDate([], "2026-11-11")).toBe(false);
  });
});

describe("formatPatchLabel", () => {
  it("패치일을 'n월 n일 패치'로 표시한다", () => {
    expect(formatPatchLabel("2026-11-11")).toBe("11월 11일 패치");
    expect(formatPatchLabel("2026-01-05")).toBe("1월 5일 패치");
  });
});

describe("toStatsPatch", () => {
  it("응답을 패치로 바꾼다", () => {
    expect(toStatsPatch({ patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" })).toEqual(
      { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
    );
  });
});
