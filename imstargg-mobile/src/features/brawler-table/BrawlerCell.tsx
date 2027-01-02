import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { GameImage } from "~/ds/GameImage";
import { NameCell } from "~/ds/table/cells";

/** 브롤러 표의 이름 칸: 초상 · 이름 · 역할. */
export function BrawlerCell({ brawler }: { brawler: Brawler }): ReactNode {
  return (
    <NameCell
      leading={<BrawlerAvatar decorative name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} />}
      name={brawler.name}
      sub={<GameImage src={roleIconUrl(brawler.role)} style={[styles.role, WIDE_ROLES.has(brawler.role) && styles.wideRole]} />}
    />
  );
}

/** 그림이 높이보다 조금 넓은 역할. */
const WIDE_ROLES: ReadonlySet<BrawlerRole> = new Set<BrawlerRole>(["DAMAGE_DEALER", "ARTILLERY"]);

const styles = StyleSheet.create({
  role: { width: 16, height: 16 },
  wideRole: { width: 17 },
});
