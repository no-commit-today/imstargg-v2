import { describe, expect, it } from "vitest";
import type { FameTier } from "@/domains/player/dto";
import { fameTierLabel } from "@/domains/player/fameTierLabels";

describe("fameTierLabel", () => {
  it.each([
    ["GLOBAL", "글로벌 명성 I"],
    ["LUNAR", "달 명성 I"],
    ["MARTIAN", "화성 명성 I"],
    ["SATURNIAN", "토성 명성 I"],
    ["SOLAR", "태양 명성 I"],
    ["METEORIC", "유성 명성 I"],
    ["ALIEN", "외계 명성 I"],
    ["STARR_FORCE", "스타 포스 명성 I"],
  ] as [FameTier, string][])("%s 레벨 1 은 '%s' 이다", (tier, expected) => {
    expect(fameTierLabel(tier, 1)).toEqual({ label: expected, short: expected.replace(" 명성", "") });
  });

  it("레벨을 로마 숫자로 옮긴다", () => {
    expect(fameTierLabel("SOLAR", 2)).toEqual({ label: "태양 명성 II", short: "태양 II" });
    expect(fameTierLabel("STARR_FORCE", 3)).toEqual({ label: "스타 포스 명성 III", short: "스타 포스 III" });
  });

  it("모르는 등급과 범위 밖 레벨은 null 이다", () => {
    expect(fameTierLabel("COSMIC" as FameTier, 1)).toBeNull();
    expect(fameTierLabel("SOLAR", 0)).toBeNull();
    expect(fameTierLabel("SOLAR", 4)).toBeNull();
  });
});
