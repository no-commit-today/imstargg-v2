import type { BrawlerEnemyResultStatisticsItemResponse, BrawlerItemOwnershipStatisticsResponse, BrawlerPairResultStatisticsItemResponse, BrawlerRankStatisticsResponse, BrawlerResultStatisticsItemResponse, BrawlerResultStatisticsResponse, BrawlerTrioResultStatisticsItemResponse } from "@/api/types";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type {
  BrawlerRankStats,
  BrawlerResultStatsItem,
  BrawlerResultStatistics,
  EnemyResultStatsItem,
  ItemOwnership,
  PairResultStatsItem,
  TrioResultStatsItem,
} from "@/domain/statistics/types";
import { parseBrawlerTier } from "@/domain/statistics/tier";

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
