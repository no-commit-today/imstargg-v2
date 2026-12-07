"use client";

import { useQuery } from "@tanstack/react-query";
import { playerStatisticsApi } from "@/api/endpoints/playerStatistics";
import { queryKeys } from "@/domains/queryKeys";
import { toPlayerBrawlerStatsItem, toPlayerBrawlerRoleStatsItem } from "@/domain/statistics/player";

export type PlayerStatsBattleType = "RANKED" | "SOLO_RANKED";

interface BrawlerStatsParams {
  tag: string;
  battleType: PlayerStatsBattleType;
  brawlPassSeasonNumber: number | null;
  rankedSeasonId: number | null;
}

function resolveSeasonId(
  battleType: PlayerStatsBattleType,
  brawlPassSeasonNumber: number | null,
  rankedSeasonId: number | null,
): string {
  return battleType === "RANKED"
    ? brawlPassSeasonNumber?.toString() ?? ""
    : rankedSeasonId?.toString() ?? "";
}

export function usePlayerBrawlerStatistics({
  tag,
  battleType,
  brawlPassSeasonNumber,
  rankedSeasonId,
}: BrawlerStatsParams) {
  const seasonId = resolveSeasonId(battleType, brawlPassSeasonNumber, rankedSeasonId);
  const enabled = seasonId !== "";
  return useQuery({
    queryKey: queryKeys.player.seasonStats(tag, battleType === "RANKED" ? "trophy" : "ranked", seasonId),
    queryFn: ({ signal }) =>
      battleType === "RANKED"
        ? playerStatisticsApi.rankedBrawler(tag, brawlPassSeasonNumber!, { signal })
        : playerStatisticsApi.soloRankedBrawler(tag, rankedSeasonId!, { signal }),
    select: (dto) => dto.items.map(toPlayerBrawlerStatsItem).sort((a, b) => b.winRate - a.winRate),
    enabled,
  });
}

export function usePlayerBrawlerRoleStatistics({
  tag,
  battleType,
  brawlPassSeasonNumber,
  rankedSeasonId,
}: BrawlerStatsParams) {
  const seasonId = resolveSeasonId(battleType, brawlPassSeasonNumber, rankedSeasonId);
  const enabled = seasonId !== "";
  return useQuery({
    queryKey: queryKeys.player.seasonRoleStats(tag, battleType === "RANKED" ? "trophy" : "ranked", seasonId),
    queryFn: ({ signal }) =>
      battleType === "RANKED"
        ? playerStatisticsApi.rankedRole(tag, brawlPassSeasonNumber!, { signal })
        : playerStatisticsApi.soloRankedRole(tag, rankedSeasonId!, { signal }),
    select: (dto) => dto.items.map(toPlayerBrawlerRoleStatsItem),
    enabled,
  });
}
