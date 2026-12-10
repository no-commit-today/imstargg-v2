import type { BrawlerItems } from "@/domains/brawler/model";
import type { PlayerBrawler } from "@/domains/player/model";
import type { BuffySlot, ItemSlot } from "@/ds/components";

/*
 * 보유 브롤러의 빌드 칸(README ItemSlots)과 트로피 배지. 칸 차례는 가젯 · 스타파워 · 하이퍼차지 · 기어 · 버피(디자인 시스템 차례).
 * 보유 아이템 그림은 버피를 가진 종류면 이미 버피 상태 그림이다(player 모델).
 */

export interface BuildSlots {
  gadgets: ItemSlot[];
  starPowers: ItemSlot[];
  hyperCharges: ItemSlot[];
  gears: ItemSlot[];
  buffies: BuffySlot[];
}

export function buildSlots(pb: PlayerBrawler): BuildSlots {
  const b = pb.buffies;
  return {
    gadgets: pb.gadgets.map((g) => ({ imageUrl: g.item.imageUrl, owned: g.owned, buffed: b?.gadget.owned ?? false })),
    starPowers: pb.starPowers.map((s) => ({ imageUrl: s.item.imageUrl, owned: s.owned, buffed: b?.starPower.owned ?? false })),
    hyperCharges: pb.hyperCharge
      ? [{ imageUrl: pb.hyperCharge.item.imageUrl, owned: pb.hyperCharge.owned, buffed: b?.hyperCharge.owned ?? false }]
      : [],
    gears: pb.gears.map((g) => ({ imageUrl: g.item.imageUrl, owned: g.owned })),
    buffies: b
      ? [
          { target: "gadget", imageUrl: b.gadget.item.imageUrl, owned: b.gadget.owned },
          { target: "star-power", imageUrl: b.starPower.item.imageUrl, owned: b.starPower.owned },
          { target: "hyper-charge", imageUrl: b.hyperCharge.item.imageUrl, owned: b.hyperCharge.owned },
        ]
      : [],
  };
}

/** 정보 창(BrawlerInfoTrigger `items`)에 넘기는 아이템 이름 · 그림. 주면 브롤러 상세를 따로 받지 않는다. */
export function buildItems(pb: PlayerBrawler): BrawlerItems {
  return {
    gadgets: pb.gadgets.map((g) => g.item),
    gears: pb.gears.map((g) => g.item),
    starPowers: pb.starPowers.map((s) => s.item),
    hyperCharge: pb.hyperCharge?.item ?? null,
    buffies: pb.buffies
      ? { gadget: pb.buffies.gadget.item, starPower: pb.buffies.starPower.item, hyperCharge: pb.buffies.hyperCharge.item }
      : null,
  };
}

const TROPHY_STEPS = [
  { min: 750, src: "/assets/icon_trophy_brawler_gold.webp" },
  { min: 500, src: "/assets/icon_trophy_brawler_silver.webp" },
  { min: 250, src: "/assets/icon_trophy_brawler_bronze.webp" },
  { min: 0, src: "/assets/icon_trophy_brawler_wood.webp" },
] as const;

/**
 * 트로피 칸의 배지(결정 기록 `design-mockups/project/docs/DECISIONS.md` 33장): 프레스티지가 있으면 단계 그림(3까지) 위에 숫자,
 * 없으면 250 단위 트로피 단계 그림.
 */
export function trophyBadge(prestigeLevel: number, trophies: number): { src: string; prestige: number } {
  if (prestigeLevel >= 1) {
    return { src: `/assets/icon_trophy_brawler_prestige_${Math.min(prestigeLevel, 3)}.webp`, prestige: prestigeLevel };
  }
  return { src: TROPHY_STEPS.find((s) => trophies >= s.min)!.src, prestige: 0 };
}
