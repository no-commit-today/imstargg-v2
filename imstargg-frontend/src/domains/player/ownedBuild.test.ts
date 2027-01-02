import { describe, expect, it } from "vitest";
import type { PlayerBrawler } from "@/domains/player/model";
import { buildItems, buildSlots, trophyBadge } from "@/domains/player/ownedBuild";

const item = (id: number, name: string) => ({ id, name, imageUrl: `img/${id}`, rarity: null });

const COLT: PlayerBrawler = {
  brawler: { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null },
  power: 11,
  rank: 30,
  trophies: 1248,
  highestTrophies: 1310,
  prestigeLevel: 2,
  gadgets: [
    { item: item(1, "쾌속 장전기"), owned: true },
    { item: item(2, "실버 불렛"), owned: false },
  ],
  starPowers: [{ item: item(3, "스피드 부츠"), owned: true }],
  hyperCharge: { item: item(4, "쌍권총"), owned: true },
  gears: [{ item: item(5, "속도"), owned: false }],
  buffies: {
    gadget: { item: { type: "GADGET", imageUrl: "buffy/g" }, owned: true },
    starPower: { item: { type: "STAR_POWER", imageUrl: "buffy/s" }, owned: false },
    hyperCharge: { item: { type: "HYPER_CHARGE", imageUrl: "buffy/h" }, owned: true },
  } as PlayerBrawler["buffies"],
};

describe("buildSlots", () => {
  it("가젯 · 스타파워 · 하이퍼차지 · 기어 · 버피 칸. 버피를 가진 종류의 보유 칸에 buffed", () => {
    expect(buildSlots(COLT)).toEqual({
      gadgets: [
        { imageUrl: "img/1", owned: true, buffed: true },
        { imageUrl: "img/2", owned: false, buffed: true },
      ],
      starPowers: [{ imageUrl: "img/3", owned: true, buffed: false }],
      hyperCharges: [{ imageUrl: "img/4", owned: true, buffed: true }],
      gears: [{ imageUrl: "img/5", owned: false }],
      buffies: [
        { target: "gadget", imageUrl: "buffy/g", owned: true },
        { target: "star-power", imageUrl: "buffy/s", owned: false },
        { target: "hyper-charge", imageUrl: "buffy/h", owned: true },
      ],
    });
  });

  it("하이퍼차지 · 버피가 없는 브롤러는 그 칸이 없다", () => {
    const s = buildSlots({ ...COLT, hyperCharge: null, buffies: null });
    expect(s.hyperCharges).toEqual([]);
    expect(s.buffies).toEqual([]);
    expect(s.gadgets.every((g) => !g.buffed)).toBe(true);
  });
});

describe("buildItems", () => {
  it("정보 창에 넘길 아이템 이름 · 그림(BrawlerItems)", () => {
    const items = buildItems(COLT);
    expect(items.gadgets.map((g) => g.name)).toEqual(["쾌속 장전기", "실버 불렛"]);
    expect(items.hyperCharge?.name).toBe("쌍권총");
    expect(items.buffies?.gadget.imageUrl).toBe("buffy/g");
  });
});

describe("trophyBadge", () => {
  it("프레스티지가 있으면 단계 그림(3까지) + 숫자, 없으면 250 단위 트로피 단계 그림", () => {
    expect(trophyBadge(2, 1248)).toEqual({ src: "/assets/icon_trophy_brawler_prestige_2.webp", prestige: 2 });
    expect(trophyBadge(5, 3000)).toEqual({ src: "/assets/icon_trophy_brawler_prestige_3.webp", prestige: 5 });
    expect(trophyBadge(0, 918)).toEqual({ src: "/assets/icon_trophy_brawler_gold.webp", prestige: 0 });
    expect(trophyBadge(0, 500)).toEqual({ src: "/assets/icon_trophy_brawler_silver.webp", prestige: 0 });
    expect(trophyBadge(0, 250)).toEqual({ src: "/assets/icon_trophy_brawler_bronze.webp", prestige: 0 });
    expect(trophyBadge(0, 12)).toEqual({ src: "/assets/icon_trophy_brawler_wood.webp", prestige: 0 });
  });
});
