import { describe, expect, it } from "vitest";
import type { FameTier } from "@/domains/player/dto";
import { fameLabel, fameTierLabel } from "@/domains/player/fameTierLabels";
import type { PlayerFame } from "@/domains/player/model";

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

describe("fameLabel", () => {
  const FAME: PlayerFame = { fame: 66242, tierName: "SOLAR FAME II", tier: "SOLAR", tierLevel: 2, tierImageUrl: null };

  it("아는 등급과 레벨이면 이름 '태양 명성 II', 짧은 이름 '태양 II'", () => {
    expect(fameLabel(FAME)).toEqual({ label: "태양 명성 II", short: "태양 II" });
  });

  it("등급이나 레벨이 없거나 범위 밖이면 둘 다 응답의 이름", () => {
    const raw = { label: "SOLAR FAME II", short: "SOLAR FAME II" };
    expect(fameLabel({ ...FAME, tier: null })).toEqual(raw);
    expect(fameLabel({ ...FAME, tierLevel: null })).toEqual(raw);
    expect(fameLabel({ ...FAME, tierLevel: 0 })).toEqual(raw);
    expect(fameLabel({ ...FAME, tierLevel: 4 })).toEqual(raw);
    expect(fameLabel({ ...FAME, tier: "COSMIC" as FameTier })).toEqual(raw);
  });
});
