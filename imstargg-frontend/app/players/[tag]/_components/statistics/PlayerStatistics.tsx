"use client";

import { useEffect, useMemo, useState } from "react";
import { useBrawlPassSeasons, useRankedSeasons } from "@/hooks/queries/useSeasons";
import {
  usePlayerBrawlerStatistics,
  usePlayerBrawlerRoleStatistics,
  type PlayerStatsBattleType,
} from "@/hooks/queries/usePlayerStatistics";
import { PlayerStatisticsControls } from "./PlayerStatisticsControls";
import { PlayerBrawlerRoleSummary } from "./PlayerBrawlerRoleSummary";
import { PlayerBrawlerStatsList } from "./PlayerBrawlerStatsList";

export function PlayerStatistics({ tag }: { tag: string }) {
  const [battleType, setBattleType] = useState<PlayerStatsBattleType>("RANKED");
  const [brawlPassSeasonNumber, setBrawlPassSeasonNumber] = useState<number | null>(null);
  const [rankedSeasonId, setRankedSeasonId] = useState<number | null>(null);

  const { data: brawlPassSeasonsData } = useBrawlPassSeasons();
  const { data: rankedSeasonsData } = useRankedSeasons();
  const brawlPassSeasons = useMemo(
    () => brawlPassSeasonsData?.content ?? [],
    [brawlPassSeasonsData],
  );
  const rankedSeasons = useMemo(
    () => rankedSeasonsData?.content ?? [],
    [rankedSeasonsData],
  );

  // 첫 로드 시 default = 가장 최신 시즌 (백엔드는 첫 시즌부터 순서대로 반환)
  useEffect(() => {
    if (brawlPassSeasonNumber === null && brawlPassSeasons.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 시즌 목록이 처음 도착할 때 한 번만 기본값을 채운다
      setBrawlPassSeasonNumber(brawlPassSeasons[brawlPassSeasons.length - 1].number);
    }
  }, [brawlPassSeasons, brawlPassSeasonNumber]);
  useEffect(() => {
    if (rankedSeasonId === null && rankedSeasons.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 시즌 목록이 처음 도착할 때 한 번만 기본값을 채운다
      setRankedSeasonId(rankedSeasons[rankedSeasons.length - 1].id);
    }
  }, [rankedSeasons, rankedSeasonId]);

  const brawlerQuery = usePlayerBrawlerStatistics({
    tag, battleType, brawlPassSeasonNumber, rankedSeasonId,
  });
  const roleQuery = usePlayerBrawlerRoleStatistics({
    tag, battleType, brawlPassSeasonNumber, rankedSeasonId,
  });

  const brawlerItems = brawlerQuery.data ?? [];
  const roleItems = roleQuery.data ?? [];

  const isError = brawlerQuery.isError || roleQuery.isError;

  return (
    <div className="space-y-4 py-4">
      <PlayerStatisticsControls
        battleType={battleType}
        onBattleTypeChange={setBattleType}
        brawlPassSeasons={brawlPassSeasons}
        rankedSeasons={rankedSeasons}
        brawlPassSeasonNumber={brawlPassSeasonNumber}
        rankedSeasonId={rankedSeasonId}
        onBrawlPassChange={setBrawlPassSeasonNumber}
        onRankedSeasonChange={setRankedSeasonId}
      />
      {isError ? (
        <div className="rounded-lg border border-[#D8DCE5] bg-white px-4 py-8 text-center text-sm text-[#5C6271]">
          통계를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
        </div>
      ) : (
        <>
          <PlayerBrawlerRoleSummary items={roleItems} />
          <PlayerBrawlerStatsList items={brawlerItems} />
        </>
      )}
    </div>
  );
}
