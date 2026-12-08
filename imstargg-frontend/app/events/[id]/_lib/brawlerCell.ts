import type { BrawlerRarity } from "@/domains/brawler/dto";
import { ROLE_LABEL_KO, ROLE_META } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { Rarity } from "@/ds/components";
import { routes } from "@/lib/routes";

// BrawlerAvatar README 의 희귀도 대응(화면마다 복제한다, 중복 > 추상화)
const RARITY: Record<BrawlerRarity, Rarity> = {
  STARTING_BRAWLER: "starting",
  RARE: "rare",
  SUPER_RARE: "super-rare",
  EPIC: "epic",
  MYTHIC: "mythic",
  LEGENDARY: "legendary",
  ULTRA_LEGENDARY: "ultra",
};

/** 표 이름 칸(얼굴 · 이름 · 역할 아이콘)과 행 링크에 쓰는 값. */
export interface BrawlerCellView {
  id: number;
  href: string;
  name: string;
  rarity: Rarity;
  /** 역할 이름: 화면에 쓰지 않고 아이콘의 alt · title 이다. */
  roleName: string;
  roleIconUrl: string;
  portraitUrl: string | null;
}

export function brawlerCell(b: Brawler): BrawlerCellView {
  return {
    id: b.id,
    href: routes.brawler(b.id),
    name: b.name,
    rarity: RARITY[b.rarity],
    roleName: ROLE_LABEL_KO[b.role],
    roleIconUrl: `/assets/${ROLE_META[b.role].icon}`,
    portraitUrl: b.portraitImageUrl,
  };
}
