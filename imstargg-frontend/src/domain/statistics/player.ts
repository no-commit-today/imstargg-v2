import type {
  PlayerBrawlerRoleStatisticsItemResponse,
  PlayerBrawlerStatisticsItemResponse,
  BrawlerRole,
} from "@/api/types";
import type { Brawler } from "@/domain/brawler/types";
import { toBrawler } from "@/domain/brawler/mappers";

export interface PlayerBrawlerStatsItem {
  brawler: Brawler | null;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export interface PlayerBrawlerRoleStatsItem {
  role: BrawlerRole;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export function toPlayerBrawlerStatsItem(
  dto: PlayerBrawlerStatisticsItemResponse,
): PlayerBrawlerStatsItem {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    totalBattleCount: dto.totalBattleCount,
    victoryCount: dto.victoryCount,
    defeatCount: dto.defeatCount,
    drawCount: dto.drawCount,
    winRate: dto.winRate,
  };
}

export function toPlayerBrawlerRoleStatsItem(
  dto: PlayerBrawlerRoleStatisticsItemResponse,
): PlayerBrawlerRoleStatsItem {
  return {
    role: dto.role,
    totalBattleCount: dto.totalBattleCount,
    victoryCount: dto.victoryCount,
    defeatCount: dto.defeatCount,
    drawCount: dto.drawCount,
    winRate: dto.winRate,
  };
}
