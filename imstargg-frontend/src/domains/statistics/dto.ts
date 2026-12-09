import type { BrawlerResponse } from "@/domains/brawler/dto";

// 백엔드 com.imstargg.api.statistics.controller.response.* DTO와 동일.

// === Stats ===
export type StatsTierRangeDto =
  | "TROPHY_1000_PLUS" | "TROPHY_1500_PLUS" | "TROPHY_2000_PLUS"
  | "TROPHY_2500_PLUS" | "TROPHY_3000_PLUS"
  | "RANKED_MYTHIC_PLUS" | "RANKED_LEGENDARY_PLUS" | "RANKED_MASTERS_PLUS";

export interface StatsPatchResponse {
  /** yyyy-MM-dd */
  patchDate: string;
  lastBattleAt: string;
}

export type BrawlerTrophyRangeDto =
  | "TROPHY_500_PLUS" | "TROPHY_1000_PLUS" | "TROPHY_2000_PLUS" | "TROPHY_3000_PLUS";

export interface BrawlerResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
  starPlayerRate: number;
  tierScore: number;
  tier: string | null; // "S" | "A" | "B" | "C" | "D", 표본 부족이면 null
}

export interface BrawlerResultStatsResponse {
  totalBattleCount: number;
  items: BrawlerResultStatsItemResponse[];
}

export interface BrawlerRankStatsResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  averageRank: number;
}

export interface BrawlerPairResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerTrioResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawlers: (BrawlerResponse | null)[];
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerEnemyResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  enemyBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerItemOwnershipStatsItemResponse {
  itemId: number;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerBuffyOwnershipStatsItemResponse {
  buffyType: string;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerItemOwnershipStatsResponse {
  gears: BrawlerItemOwnershipStatsItemResponse[];
  gadgets: BrawlerItemOwnershipStatsItemResponse[];
  starPowers: BrawlerItemOwnershipStatsItemResponse[];
  hyperCharges: BrawlerItemOwnershipStatsItemResponse[];
  buffies: BrawlerBuffyOwnershipStatsItemResponse[];
}

// === Player Stats ===
export interface PlayerBrawlerStatsItemResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export interface PlayerBrawlerStatsResponse {
  startBattleDate: string;
  endBattleDate: string;
  totalBattleCount: number;
  items: PlayerBrawlerStatsItemResponse[];
}
