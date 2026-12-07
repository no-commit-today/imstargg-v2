"use client";

import { useEffect, useState } from "react";
import type { BattleEventModeResultType } from "@/domains/event/dto";
import {
  DEFAULT_TIER_RANGE,
  parseTierRange,
  TIER_RANGE_LABELS,
} from "@/domains/statistics/ranges";
import {
  isRecentPatchDate,
  resolvePatchDate,
  type StatsPatch,
} from "@/domains/statistics/patch";
import type {
  BrawlerRankStats,
  BrawlerResultStatistics,
} from "@/domains/statistics/model";
import {
  useEventRankStats,
  useEventResultStats,
} from "@/domains/statistics/queries";
import type { StatsFilter } from "@/domains/statistics/queries";
import { applySearchShallow } from "@/web/shallowSearch";
import { StatsFilterSelectorView } from "@app/_components/statistics/StatsFilterSelector";
import { StatsPreparing } from "@app/_components/statistics/StatsPreparing";
import { EventResultStatsTable } from "./EventResultStatsTable";
import { EventRankStatsTable } from "./EventRankStatsTable";

type Props = {
  eventId: number;
  resultType: BattleEventModeResultType;
  patches: StatsPatch[];
  initialResult: BrawlerResultStatistics | null;
  initialRank: BrawlerRankStats[] | null;
};

export function EventStatsPanel(props: Props) {
  // 고를 패치가 없으면 통계를 요청하지 않는다.
  if (props.patches.length === 0) {
    return (
      <section className="space-y-4">
        <h2 className="text-lg font-bold">{statsTitle(props.resultType)}</h2>
        <StatsPreparing />
      </section>
    );
  }
  return <PatchStatsPanel {...props} />;
}

function statsTitle(resultType: BattleEventModeResultType): string {
  return resultType === "RANK" ? "이벤트 통계 (순위형)" : "이벤트 통계";
}

function PatchStatsPanel({
  eventId,
  resultType,
  patches,
  initialResult,
  initialRank,
}: Props) {
  const recentPatchDate = patches[0].patchDate;
  const [filter, setFilter] = useState<StatsFilter>({
    tier: DEFAULT_TIER_RANGE,
    patchDate: recentPatchDate,
  });

  useEffect(() => {
    const sync = () => {
      const sp = new URLSearchParams(window.location.search);
      setFilter({
        tier: parseTierRange(sp.get("tier") ?? undefined),
        patchDate: resolvePatchDate(patches, sp.get("patch")) ?? recentPatchDate,
      });
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [patches, recentPatchDate]);

  const isRank = resultType === "RANK";
  const resultStats = useEventResultStats(
    eventId,
    filter,
    patches,
    initialResult ?? undefined,
    !isRank,
  );
  const rankStats = useEventRankStats(
    eventId,
    filter,
    patches,
    initialRank ?? undefined,
    isRank,
  );
  const stats = isRank ? rankStats : resultStats;
  // 보일 숫자가 없으면(미리 받은 통계가 없어 응답을 기다리거나 못 받았으면) 준비 안내를 보인다.
  const preparing = stats.data === undefined;
  // 필터를 바꾼 뒤 기다리는 동안은 앞 필터의 숫자(keepPreviousData)가 남는다.
  // 새 라벨 아래 앞 숫자가 보이므로 표를 흐리게 둔다. 꺼진 쿼리는 조회하지 않아 보지 않는다.
  const showingPrevious = stats.isPlaceholderData;

  function handleFilterChange(next: StatsFilter) {
    setFilter(next);
    applySearchShallow({
      tier: next.tier === DEFAULT_TIER_RANGE ? null : next.tier,
      patch: isRecentPatchDate(patches, next.patchDate) ? null : next.patchDate,
      date: null,
    });
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">{statsTitle(resultType)}</h2>
          <p className="text-xs text-[#5C6271]">{TIER_RANGE_LABELS[filter.tier]} 기준</p>
        </div>
        <StatsFilterSelectorView
          tier={filter.tier}
          patchDate={filter.patchDate}
          patches={patches}
          onSelect={handleFilterChange}
        />
      </div>
      {preparing ? (
        <StatsPreparing />
      ) : (
        <div aria-busy={showingPrevious} className={showingPrevious ? "opacity-55" : undefined}>
          {isRank ? (
            <EventRankStatsTable items={rankStats.data ?? []} />
          ) : (
            <EventResultStatsTable items={resultStats.data?.items ?? []} />
          )}
        </div>
      )}
    </section>
  );
}
