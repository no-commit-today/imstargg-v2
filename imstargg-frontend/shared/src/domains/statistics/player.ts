import type {
  PlayerBrawlerStatsItemResponse,
  PlayerBrawlerStatsResponse,
  PlayerPercentileResponse,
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
  dto: PlayerBrawlerStatsItemResponse,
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

export function toPlayerSeasonStats(dto: PlayerBrawlerStatsResponse): PlayerSeasonStats {
  return { totalBattleCount: dto.totalBattleCount, items: dto.items.map(toPlayerBrawlerStatsItem) };
}

/** 플레이어 백분위. 값은 응답의 글자 그대로(`"64.20"`), 없으면 null. 브롤러는 번호로 찾는다(값이 있는 브롤러만). */
export interface PlayerPercentile {
  trophy: string | null;
  ranked: string | null;
  brawlerTrophies: Readonly<Record<number, string>>;
}

export function toPlayerPercentile(res: PlayerPercentileResponse): PlayerPercentile {
  return {
    trophy: res.trophy,
    ranked: res.ranked,
    brawlerTrophies: Object.fromEntries(res.brawlers.map((b) => [b.brawlerId, b.trophy])),
  };
}
