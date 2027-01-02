import { describe, expect, it } from "vitest";
import type { BrawlerItems } from "@/domains/brawler/model";
import type { ItemOwnership } from "@/domains/statistics/model";
import { buildBrawlerItemGroups, toBuildSections } from "@/domains/statistics/itemOwnership";

const items: BrawlerItems = {
  gadgets: [
    { id: 11, name: "Gadget A", imageUrl: "/gadget-a.webp", rarity: null },
  ],
  gears: [
    { id: 21, name: "Gear A", imageUrl: "/gear-a.webp", rarity: "EPIC" },
  ],
  starPowers: [
    { id: 31, name: "Star Power A", imageUrl: "/star-power-a.webp", rarity: null },
  ],
  hyperCharge: {
    id: 41,
    name: "Hyper Charge A",
    imageUrl: "/hyper-charge-a.webp",
    rarity: null,
  },
  buffies: {
    gadget: { type: "GADGET", imageUrl: "/buffy-gadget.webp" },
    starPower: { type: "STAR_POWER", imageUrl: "/buffy-star-power.webp" },
    hyperCharge: { type: "HYPER_CHARGE", imageUrl: "/buffy-hyper-charge.webp" },
  },
};

const emptyOwnership: ItemOwnership = {
  gadgets: [],
  gears: [],
  starPowers: [],
  hyperCharges: [],
  buffies: [],
};

describe("buildBrawlerItemGroups", () => {
  it("returns item groups in detail row order", () => {
    const groups = buildBrawlerItemGroups(items, emptyOwnership);

    expect(groups.map((group) => group.key)).toEqual([
      "gadgets-starPowers",
      "gears",
      "hyperCharge-buffies",
    ]);
  });

  it("matches normal item ownership by itemId", () => {
    const groups = buildBrawlerItemGroups(items, {
      ...emptyOwnership,
      gadgets: [
        { itemId: 11, ownershipRate: 0.42, ownerCount: 42, totalCount: 100 },
      ],
    });

    const gadget = groups[0].sections[0].items[0];

    expect(gadget).toMatchObject({
      key: "gadget:11",
      type: "gadget",
      name: "Gadget A",
      imageUrl: "/gadget-a.webp",
      ownership: { rate: 0.42, ownerCount: 42, totalCount: 100 },
    });
  });

  it("leaves ownership undefined when no matching ownership exists", () => {
    const groups = buildBrawlerItemGroups(items, {
      ...emptyOwnership,
      gears: [
        { itemId: 999, ownershipRate: 0.99, ownerCount: 99, totalCount: 100 },
      ],
    });

    const gear = groups[1].sections[0].items[0];

    expect(gear).toMatchObject({
      key: "gear:21",
      type: "gear",
      name: "Gear A",
      gearRarity: "EPIC",
    });
    expect(gear.ownership).toBeUndefined();
  });

  it("matches buffy ownership by buffyType", () => {
    const groups = buildBrawlerItemGroups(items, {
      ...emptyOwnership,
      buffies: [
        {
          buffyType: "STAR_POWER",
          ownershipRate: 0.12,
          ownerCount: 12,
          totalCount: 100,
        },
      ],
    });

    const buffy = groups[2].sections[1].items[1];

    expect(buffy).toMatchObject({
      key: "buffy:STAR_POWER",
      type: "buffy",
      name: "스타파워",
      imageUrl: "/buffy-star-power.webp",
      ownership: { rate: 0.12, ownerCount: 12, totalCount: 100 },
    });
  });

  it("아이템 카드에 아이템 id 가 실린다", () => {
    const groups = buildBrawlerItemGroups(items, emptyOwnership);

    expect(groups[0].sections[0].items[0].id).toBe(11);
    expect(groups[0].sections[1].items[0].id).toBe(31);
    expect(groups[1].sections[0].items[0].id).toBe(21);
    expect(groups[2].sections[0].items[0].id).toBe(41);
  });

  it("버피 카드에 유형이 실린다", () => {
    const groups = buildBrawlerItemGroups(items, emptyOwnership);

    expect(groups[2].sections[1].items.map((item) => item.buffyType)).toEqual([
      "GADGET",
      "STAR_POWER",
      "HYPER_CHARGE",
    ]);
  });

  it("handles null hyperCharge and still includes buffies when present", () => {
    const groups = buildBrawlerItemGroups(
      { ...items, hyperCharge: null },
      emptyOwnership,
    );

    const thirdGroup = groups[2];

    expect(thirdGroup.sections[0].items).toEqual([]);
    expect(thirdGroup.sections[1].items.map((item) => item.key)).toEqual([
      "buffy:GADGET",
      "buffy:STAR_POWER",
      "buffy:HYPER_CHARGE",
    ]);
  });

  it("handles null buffies without throwing", () => {
    const groups = buildBrawlerItemGroups(
      { ...items, buffies: null },
      emptyOwnership,
    );

    expect(groups[2].sections[1].items).toEqual([]);
  });

  it("handles partial runtime buffies without throwing", () => {
    const partialItems = {
      ...items,
      buffies: {
        starPower: { type: "STAR_POWER", imageUrl: "/buffy-star-power.webp" },
      },
    } as unknown as BrawlerItems;

    const groups = buildBrawlerItemGroups(partialItems, emptyOwnership);

    expect(groups[2].sections[1].items).toEqual([
      expect.objectContaining({
        key: "buffy:STAR_POWER",
        type: "buffy",
        name: "스타파워",
      }),
    ]);
  });
});

describe("toBuildSections", () => {
  const none: BrawlerItems = { gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null };

  it("보유율 높은 차례, 같으면 받은 차례, 없는 것은 0% 뒤", () => {
    const gadget = (id: number) => ({ id, name: `가젯 ${id}`, imageUrl: null, rarity: null });
    const owned = (itemId: number, ownershipRate: number) => ({ itemId, ownershipRate, ownerCount: 1, totalCount: 2 });
    const [section] = toBuildSections(
      { ...none, gadgets: [gadget(1), gadget(2), gadget(3), gadget(4)] },
      { ...emptyOwnership, gadgets: [owned(2, 0.5), owned(3, 0.5), owned(4, 0)] },
    );

    expect(section.items.map((item) => item.id)).toEqual([2, 3, 4, 1]);
  });

  it("버피는 차례 그대로이고 빈 묶음은 뺀다", () => {
    const buffy = (buffyType: string, ownershipRate: number) => ({ buffyType, ownershipRate, ownerCount: 1, totalCount: 10 });
    const sections = toBuildSections(
      { ...items, gadgets: [], starPowers: [] },
      { ...emptyOwnership, buffies: [buffy("GADGET", 0.1), buffy("STAR_POWER", 0.2), buffy("HYPER_CHARGE", 0.3)] },
    );

    expect(sections.map((section) => [section.key, section.title])).toEqual([
      ["hyperCharge", "하이퍼차지"],
      ["gears", "기어"],
      ["buffies", "버피"],
    ]);
    expect(sections[2].items.map((item) => item.buffyType)).toEqual(["GADGET", "STAR_POWER", "HYPER_CHARGE"]);
    expect(toBuildSections(none, emptyOwnership)).toEqual([]);
  });
});
