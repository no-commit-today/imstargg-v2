import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { hasBanRate } from "@/domains/statistics/banRate";
import type { BrawlerResultStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { sameStatsFilter, statsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { highestDiffRows, joinResultRows, type ResultStatsRow } from "@/domains/statistics/resultRows";
import { useRetry, type Retry } from "~/platform/useRetry";

/** 보이는 표와 머리의 값. 모두 한 조건의 것이다. */
export interface ShownResult {
  filter: StatsFilter;
  rows: ResultStatsRow[];
  /** 평소보다 승률이 높은 브롤러 셋까지. */
  best: ResultStatsRow[];
  showBan: boolean;
  battles: number;
  /** 이 패치가 목록에서 사라졌으면 null. */
  lastBattleAt: string | null;
}

type ResultStats = Pick<Retry<unknown>, "offline" | "failed" | "retrying" | "retry"> & {
  /** 다른 조건을 받는 동안에는 앞 조건의 것이다. 처음 받는 중이거나 받지 못했거나 조건이 없으면 null. */
  shown: ShownResult | null;
  /** 다른 조건을 받는 동안 앞 조건의 표를 보인다. */
  busy: boolean;
};

/** 한 조건의 두 통계. */
type Stats = { filter: StatsFilter; event: BrawlerResultStats; overall: BrawlerResultStats };

/** 이 이벤트의 통계와 견줄 모든 이벤트의 통계. 두 통계가 모두 새 조건의 것일 때 한꺼번에 바뀐다. */
export function useResultStats(eventId: number, filter: StatsFilter | null, patches: readonly StatsPatch[]): ResultStats {
  const event = useRetry(useQuery(statsQueries.brawlerResult(eventId, filter)));
  const overall = useRetry(useQuery(statsQueries.brawlerResult(null, filter)));

  // 조건과 한데 묶어 두어야 다른 조건끼리 뺀 차이가 비치지 않는다
  const [kept, setKept] = useState<Stats | null>(null);
  const isKept = kept !== null && sameStatsFilter(kept.filter, filter);
  if (filter && event.data && overall.data && !(isKept && kept.event === event.data && kept.overall === overall.data)) {
    setKept({ filter, event: event.data, overall: overall.data });
  }

  const rows = useMemo(() => (kept ? joinResultRows(kept.event.items, kept.overall.items) : []), [kept]);
  const best = useMemo(() => highestDiffRows(rows), [rows]);
  const missed = [event, overall].filter(({ offline, failed }) => offline || failed);
  const shown =
    filter && kept && missed.length === 0
      ? {
          filter: kept.filter,
          rows,
          best,
          showBan: hasBanRate(rows),
          battles: kept.event.totalBattleCount,
          lastBattleAt: patches.find((patch) => patch.patchDate === kept.filter.patchDate)?.lastBattleAt ?? null,
        }
      : null;
  return {
    offline: missed.some(({ offline }) => offline),
    failed: missed.some(({ failed }) => failed),
    retrying: missed.some(({ retrying }) => retrying),
    // 버튼 하나가 받지 못한 것만 다시 받는다
    retry: () => missed.forEach(({ retry }) => retry()),
    shown,
    busy: shown !== null && !isKept,
  };
}
