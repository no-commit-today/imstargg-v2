import { describe, expect, it } from "vitest";
import type { Player } from "@/domains/player/model";
import { toProfileView } from "./headerView";

const PLAYER: Player = {
  tag: "#2LYV0CGPJ",
  name: "방랑하는고래",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: "https://cdn.test/icon.webp",
  trophies: 57493,
  highestTrophies: 59976,
  expLevel: 352,
  expPoints: 1,
  victories3vs3: 14830,
  victoriesSolo: 1843,
  victoriesDuo: 841,
  totalPrestigeLevel: 35,
  ranked: {
    seasonId: 13,
    current: { rank: "MASTERS_2", elo: 9250 },
    highestSeason: { rank: "MASTERS_3", elo: 9512 },
    highestAllTime: { rank: "PRO", elo: 11979 },
  },
  fame: { fame: 66242, tierName: "SOLAR", tier: "SOLAR", tierLevel: 2, tierImageUrl: "https://cdn.test/fame.webp" },
  club: { tag: "#CQRRY22LV", name: "푸른 하늘 모임" },
};

describe("toProfileView", () => {
  it("레벨 · 프레스티지 · 명성 · 승리 수 · 클럽(고정 그림 링크)", () => {
    const v = toProfileView(PLAYER);
    expect(v).toMatchObject({
      name: "방랑하는고래",
      tag: "#2LYV0CGPJ",
      iconUrl: "https://cdn.test/icon.webp",
      level: "352",
      prestige: "35",
      fame: { label: "태양 명성 II", short: "태양 II", points: "66,242", imageUrl: "https://cdn.test/fame.webp" },
      victories3vs3: "14,830",
      victoriesSolo: "1,843",
      victoriesDuo: "841",
      victoriesShowdown: "2,684",
      club: { tag: "#CQRRY22LV", name: "푸른 하늘 모임", href: "/clubs/%23CQRRY22LV" },
    });
  });

  it("명성 등급 이름을 모르면 응답 이름, 명성 · 클럽이 없으면 null", () => {
    const v = toProfileView({
      ...PLAYER,
      fame: { fame: 10, tierName: "NEW TIER", tier: null, tierLevel: null, tierImageUrl: null },
      club: null,
    });
    expect(v.fame).toEqual({ label: "NEW TIER", short: "NEW TIER", points: "10", imageUrl: null });
    expect(toProfileView({ ...PLAYER, fame: null }).fame).toBeNull();
    expect(v.club).toBeNull();
  });
});
