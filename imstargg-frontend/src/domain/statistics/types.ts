import type { Brawler } from "@/domains/brawler/model";
import type { StatsTier } from "@/domain/statistics/tier";

export interface BrawlerResultStatsItem {
  brawler: Brawler | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
  starPlayerRate: number;
  tierScore: number;
  tier: StatsTier | null;
}

export interface BrawlerResultStatistics {
  totalBattleCount: number;
  items: BrawlerResultStatsItem[];
}

export interface BrawlerRankStats {
  brawler: Brawler | null;
  totalBattleCount: number;
  averageRank: number;
}

export interface PairResultStatsItem {
  brawler: Brawler | null;
  pairBrawler: Brawler | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface TrioResultStatsItem {
  brawler: Brawler | null;
  pairBrawlers: Brawler[];
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface EnemyResultStatsItem {
  brawler: Brawler | null;
  enemyBrawler: Brawler | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface ItemOwnershipItem {
  itemId: number;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BuffyOwnershipItem {
  buffyType: string;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface ItemOwnership {
  gears: ItemOwnershipItem[];
  gadgets: ItemOwnershipItem[];
  starPowers: ItemOwnershipItem[];
  hyperCharges: ItemOwnershipItem[];
  buffies: BuffyOwnershipItem[];
}
