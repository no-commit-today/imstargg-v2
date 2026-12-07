import type {
  PlayerBrawlerStatisticsItemResponse,
  PlayerBrawlerStatisticsResponse,
} from "@/domains/statistics/dto";
import type { Brawler } from "@/domains/brawler/model";
import { toBrawler } from "@/domains/brawler/model";

export interface PlayerBrawlerStatsItem {
  brawler: Brawler | null;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  /** 승 ÷ 전체 전투(무승부 포함), 응답 그대로. */
  winRate: number;
}

/** 플레이어 한 시즌의 브롤러별 통계. 항목 순서는 응답 그대로다(정렬은 화면이 한다). */
export interface PlayerSeasonStats {
  totalBattleCount: number;
  items: PlayerBrawlerStatsItem[];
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

export function toPlayerSeasonStats(dto: PlayerBrawlerStatisticsResponse): PlayerSeasonStats {
  return { totalBattleCount: dto.totalBattleCount, items: dto.items.map(toPlayerBrawlerStatsItem) };
}
