import type { GearRarity } from "@/domains/brawler/dto";
import type { BrawlerItem, BrawlerItems, Buffy } from "@/domains/brawler/model";
import { buffyTypeLabel } from "@/domains/brawler/buffyTypeLabel";
import type {
  BuffyOwnershipItem,
  ItemOwnership,
  ItemOwnershipItem,
} from "@/domains/statistics/model";

export type BrawlerDisplayItemType =
  | "gadget"
  | "starPower"
  | "gear"
  | "hyperCharge"
  | "buffy";

export type BrawlerDisplayItem = {
  key: string;
  type: BrawlerDisplayItemType;
  /** 가젯·스타파워·하이퍼차지·기어의 아이템 id */
  id?: number;
  /** 버피 카드의 유형 */
  buffyType?: string;
  name: string;
  imageUrl: string | null;
  gearRarity?: GearRarity;
  ownership?: {
    rate: number;
    ownerCount: number;
    totalCount: number;
  };
};

export type BrawlerItemSection = {
  key: string;
  title: string;
  items: BrawlerDisplayItem[];
};

export type BrawlerItemGroup = {
  key: "gadgets-starPowers" | "gears" | "hyperCharge-buffies";
  sections: BrawlerItemSection[];
};

function toOwnership(ownership: ItemOwnershipItem | BuffyOwnershipItem | undefined) {
  if (!ownership) return undefined;
  return {
    rate: ownership.ownershipRate,
    ownerCount: ownership.ownerCount,
    totalCount: ownership.totalCount,
  };
}

function findByItemId(items: ItemOwnershipItem[], itemId: number) {
  return items.find((item) => item.itemId === itemId);
}

function findByBuffyType(items: BuffyOwnershipItem[], buffyType: string) {
  return items.find((item) => item.buffyType === buffyType);
}

function isBuffy(value: Buffy | undefined): value is Buffy {
  return Boolean(value && typeof value === "object" && typeof value.type === "string");
}

function toDisplayItem(
  type: Exclude<BrawlerDisplayItemType, "buffy">,
  item: BrawlerItem,
  ownership: ItemOwnershipItem | undefined,
): BrawlerDisplayItem {
  return {
    key: `${type}:${item.id}`,
    type,
    id: item.id,
    name: item.name,
    imageUrl: item.imageUrl,
    gearRarity: item.rarity ?? undefined,
    ownership: toOwnership(ownership),
  };
}

function toBuffyDisplayItem(
  buffy: Buffy,
  ownership: BuffyOwnershipItem | undefined,
): BrawlerDisplayItem {
  return {
    key: `buffy:${buffy.type}`,
    type: "buffy",
    buffyType: buffy.type,
    name: buffyTypeLabel(buffy.type),
    imageUrl: buffy.imageUrl ?? null,
    ownership: toOwnership(ownership),
  };
}

function toBuffyItems(items: BrawlerItems, ownership: ItemOwnership) {
  if (!items.buffies) return [];

  return [
    items.buffies?.gadget,
    items.buffies?.starPower,
    items.buffies?.hyperCharge,
  ]
    .filter(isBuffy)
    .map((buffy) =>
      toBuffyDisplayItem(buffy, findByBuffyType(ownership.buffies, buffy.type)),
    );
}

export function buildBrawlerItemGroups(
  items: BrawlerItems,
  ownership: ItemOwnership,
): BrawlerItemGroup[] {
  return [
    {
      key: "gadgets-starPowers",
      sections: [
        {
          key: "gadgets",
          title: "가젯",
          items: items.gadgets.map((item) =>
            toDisplayItem("gadget", item, findByItemId(ownership.gadgets, item.id)),
          ),
        },
        {
          key: "starPowers",
          title: "스타파워",
          items: items.starPowers.map((item) =>
            toDisplayItem(
              "starPower",
              item,
              findByItemId(ownership.starPowers, item.id),
            ),
          ),
        },
      ],
    },
    {
      key: "gears",
      sections: [
        {
          key: "gears",
          title: "기어",
          items: items.gears.map((item) =>
            toDisplayItem("gear", item, findByItemId(ownership.gears, item.id)),
          ),
        },
      ],
    },
    {
      key: "hyperCharge-buffies",
      sections: [
        {
          key: "hyperCharge",
          title: "하이퍼차지",
          items: items.hyperCharge
            ? [
                toDisplayItem(
                  "hyperCharge",
                  items.hyperCharge,
                  findByItemId(ownership.hyperCharges, items.hyperCharge.id),
                ),
              ]
            : [],
        },
        {
          key: "buffies",
          title: "버피",
          items: toBuffyItems(items, ownership),
        },
      ],
    },
  ];
}

export type BuildSectionKey = "gadgets" | "starPowers" | "hyperCharge" | "gears" | "buffies";

export interface BuildSection {
  key: BuildSectionKey;
  title: string;
  items: BrawlerDisplayItem[];
}

/** 묶음 차례(ItemSlots: 가젯 → 스타파워 → 하이퍼차지 → 기어 → 버피, 시안 결정 기록 `design-mockups/project/docs/DECISIONS.md` 29장). */
const BUILD_SECTION_ORDER: readonly BuildSectionKey[] = ["gadgets", "starPowers", "hyperCharge", "gears", "buffies"];

/** 보유율 높은 차례(없는 것은 끝), 같으면 받은 차례. */
function byOwnership(a: BrawlerDisplayItem, b: BrawlerDisplayItem): number {
  return (b.ownership?.rate ?? -1) - (a.ownership?.rate ?? -1);
}

/**
 * 빌드 묶음. 보유율은 `buildBrawlerItemGroups` 가 아이템 id · 버피 유형으로 잇고, 여기서는 묶음 차례를 정하고 묶음 안을
 * 보유율 차례로 둔다. 버피는 가젯 · 스타파워 · 하이퍼차지 차례 그대로다. 아이템이 없는 묶음은 두지 않는다.
 */
export function toBuildSections(items: BrawlerItems, ownership: ItemOwnership): BuildSection[] {
  const byKey = new Map(
    buildBrawlerItemGroups(items, ownership)
      .flatMap((g) => g.sections)
      .map((s) => [s.key, s]),
  );
  const sections: BuildSection[] = [];
  for (const key of BUILD_SECTION_ORDER) {
    const section = byKey.get(key);
    if (!section || section.items.length === 0) continue;
    const ordered = key === "buffies" ? section.items : [...section.items].sort(byOwnership);
    sections.push({ key, title: section.title, items: ordered });
  }
  return sections;
}
