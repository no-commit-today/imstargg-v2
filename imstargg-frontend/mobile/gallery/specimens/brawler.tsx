import type { ReactNode } from "react";
import { View } from "react-native";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { BrawlerHero } from "~/screens/brawler/BrawlerHero";
import { KeyCard, type KeyState } from "~/screens/brawler/KeyCard";
import { brawlerOf, NO_ITEMS } from "./brawlerInfo";
import { minutesAgo } from "./heads";

const ignore = () => undefined;
const COLT = brawlerOf(16000001, "콜트", "DAMAGE_DEALER");
const ROW: BrawlerStatsRow = { brawler: COLT, tier: "B", tierScore: 46, winRate: 0.462, pickRate: 0.2303, starPlayerRate: 0.1529, battleCount: 2_851_681, banRate: null };

const Wide = ({ children }: { children: ReactNode }) => <View style={{ width: "100%" }}>{children}</View>;
const Card = ({ state, ranked = false }: { state: KeyState; ranked?: boolean }) => (
  <Wide><KeyCard state={state} ranked={ranked} lastBattleAt={minutesAgo(130)} /></Wide>
);

export const BRAWLER_HERO: Record<string, ReactNode> = {
  colt: <Wide><BrawlerHero brawler={COLT} items={NO_ITEMS} /></Wide>,
  // 초상은 시안의 그림 폴더에 없다
  ultra: <Wide><BrawlerHero brawler={{ ...brawlerOf(16000102, "시리우스", "CONTROLLER"), rarity: "ULTRA_LEGENDARY", portraitImageUrl: null }} items={NO_ITEMS} /></Wide>,
  long: <Wide><BrawlerHero brawler={{ ...brawlerOf(16000009, "다이너마이크", "ARTILLERY"), rarity: "SUPER_RARE" }} items={NO_ITEMS} /></Wide>,
  waiting: <Wide><BrawlerHero brawler={undefined} items={null} /></Wide>,
};

export const KEY_CARD: Record<string, ReactNode> = {
  trophy: <Card state={{ type: "ok", row: ROW }} />,
  ranked: <Card state={{ type: "ok", row: { ...ROW, banRate: 0.041 } }} ranked />,
  waiting: <Card state={{ type: "loading", now: false }} />,
  insufficient: <Card state={{ type: "insufficient" }} />,
  preparing: <Card state={{ type: "preparing" }} />,
  failed: <Card state={{ type: "error", retrying: false, onRetry: ignore }} />,
};
