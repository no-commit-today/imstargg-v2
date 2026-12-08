import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { ROLE_LABEL_KO, roleIconUrl } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { Rarity } from "@/ds/components";
import { routes } from "@/lib/routes";

/** 표 이름 칸(얼굴 · 이름 · 역할 아이콘)과 행 링크에 쓰는 값. */
export interface BrawlerCellView {
  id: number;
  href: string;
  name: string;
  rarity: Rarity | null;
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
    rarity: brawlerRarityKey(b.rarity),
    roleName: ROLE_LABEL_KO[b.role],
    roleIconUrl: roleIconUrl(b.role),
    portraitUrl: b.portraitImageUrl,
  };
}
