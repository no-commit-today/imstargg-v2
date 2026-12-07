import type { BrawlerResponse, BrawlerRole } from "@/domains/brawler/dto";

// 통계 도메인 DTO. 통계 태스크(6)가 src/domains/statistics 로 옮긴다.
// 백엔드 com.imstargg.api.statistics.controller.response.* DTO와 동일.

// === Statistics ===
export type StatsTierRangeDto =
  | "TROPHY_1000_PLUS" | "TROPHY_1500_PLUS" | "TROPHY_2000_PLUS"
  | "TROPHY_2500_PLUS" | "TROPHY_3000_PLUS"
  | "RANKED_MYTHIC_PLUS" | "RANKED_LEGENDARY_PLUS" | "RANKED_MASTERS_PLUS";

export interface StatisticsPatchResponse {
  /** yyyy-MM-dd */
  patchDate: string;
  lastBattleAt: string;
}

export type BrawlerTrophyRangeDto =
  | "TROPHY_500_PLUS" | "TROPHY_1000_PLUS" | "TROPHY_2000_PLUS" | "TROPHY_3000_PLUS";

export interface BrawlerResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
  starPlayerRate: number;
  tierScore: number;
  tier: string | null; // "S" | "A" | "B" | "C" | "D", 표본 부족이면 null
}

export interface BrawlerResultStatisticsResponse {
  totalBattleCount: number;
  items: BrawlerResultStatisticsItemResponse[];
}

export interface BrawlerRankStatisticsResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  averageRank: number;
}

export interface BrawlerPairResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerTrioResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawlers: (BrawlerResponse | null)[];
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerEnemyResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  enemyBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerItemOwnershipStatisticsItemResponse {
  itemId: number;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerBuffyOwnershipStatisticsItemResponse {
  buffyType: string;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerItemOwnershipStatisticsResponse {
  gears: BrawlerItemOwnershipStatisticsItemResponse[];
  gadgets: BrawlerItemOwnershipStatisticsItemResponse[];
  starPowers: BrawlerItemOwnershipStatisticsItemResponse[];
  hyperCharges: BrawlerItemOwnershipStatisticsItemResponse[];
  buffies: BrawlerBuffyOwnershipStatisticsItemResponse[];
}

// === Player Statistics ===
export interface PlayerBrawlerStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export interface PlayerBrawlerStatisticsResponse {
  startBattleDate: string;
  endBattleDate: string;
  totalBattleCount: number;
  items: PlayerBrawlerStatisticsItemResponse[];
}

export interface PlayerBrawlerRoleStatisticsItemResponse {
  role: BrawlerRole;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export interface PlayerBrawlerRoleStatisticsResponse {
  startBattleDate: string;
  endBattleDate: string;
  totalBattleCount: number;
  items: PlayerBrawlerRoleStatisticsItemResponse[];
}
