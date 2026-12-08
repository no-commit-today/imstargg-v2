import type {
  BrawlerEnemyResultStatisticsItemResponse,
  BrawlerItemOwnershipStatisticsResponse,
  BrawlerPairResultStatisticsItemResponse,
  BrawlerRankStatisticsResponse,
  BrawlerResultStatisticsItemResponse,
  BrawlerResultStatisticsResponse,
  BrawlerTrioResultStatisticsItemResponse,
} from "@/domains/statistics/dto";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler, type Brawler } from "@/domains/brawler/model";
import { parseBrawlerTier, type StatsTier } from "@/domains/statistics/tier";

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

function toBrawlerResultStatsItem(dto: BrawlerResultStatisticsItemResponse): BrawlerResultStatsItem {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    battleCount: dto.battleCount,
    pickRate: dto.pickRate,
    winRate: dto.winRate,
    starPlayerRate: dto.starPlayerRate,
    tierScore: dto.tierScore,
    tier: parseBrawlerTier(dto.tier),
  };
}

export function toBrawlerResultStatistics(
  dto: BrawlerResultStatisticsResponse,
): BrawlerResultStatistics {
  return {
    totalBattleCount: dto.totalBattleCount,
    items: dto.items.map(toBrawlerResultStatsItem),
  };
}

export function toBrawlerRankStats(dto: BrawlerRankStatisticsResponse): BrawlerRankStats {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    totalBattleCount: dto.totalBattleCount,
    averageRank: dto.averageRank,
  };
}

export function toPairResultStatsItem(
  dto: BrawlerPairResultStatisticsItemResponse,
): PairResultStatsItem {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    pairBrawler: dto.pairBrawler ? toBrawler(dto.pairBrawler) : null,
    battleCount: dto.battleCount,
    pickRate: dto.pickRate,
    winRate: dto.winRate,
  };
}

function toBrawlers(dtos: (BrawlerResponse | null)[]) {
  return dtos.filter((b): b is BrawlerResponse => b !== null).map(toBrawler);
}

export function toTrioResultStatsItem(
  dto: BrawlerTrioResultStatisticsItemResponse,
): TrioResultStatsItem {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    pairBrawlers: toBrawlers(dto.pairBrawlers),
    battleCount: dto.battleCount,
    pickRate: dto.pickRate,
    winRate: dto.winRate,
  };
}

export function toEnemyResultStatsItem(
  dto: BrawlerEnemyResultStatisticsItemResponse,
): EnemyResultStatsItem {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    enemyBrawler: dto.enemyBrawler ? toBrawler(dto.enemyBrawler) : null,
    battleCount: dto.battleCount,
    pickRate: dto.pickRate,
    winRate: dto.winRate,
  };
}

export function toItemOwnership(
  dto: BrawlerItemOwnershipStatisticsResponse,
): ItemOwnership {
  return {
    gears: dto.gears,
    gadgets: dto.gadgets,
    starPowers: dto.starPowers,
    hyperCharges: dto.hyperCharges,
    buffies: dto.buffies,
  };
}
