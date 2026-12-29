import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { brawlerQueries } from "@/domains/brawler/queries";
import { hasBanRate } from "@/domains/statistics/banRate";
import { joinBrawlerRows, type BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import type { BrawlerResultStats } from "@/domains/statistics/model";
import { resolvePatchDate, type StatsPatch } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, sameStatsFilter, statsQueries, toStatsFilter, type StatsFilter } from "@/domains/statistics/queries";
import type { StatsTierRange } from "@/domains/statistics/ranges";
import { useRetry, type Retry } from "~/platform/useRetry";

/** 보이는 표. 모두 한 조건의 것이다. */
export interface ShownStats {
  /** 같은 조건이면 같은 객체라 줄에 그대로 넘긴다. */
  filter: StatsFilter;
  /** 거르기 전의 모든 줄. */
  rows: BrawlerStatsRow[];
  showBan: boolean;
  battles: number;
  /** 이 패치가 목록에서 사라졌으면 null. */
  lastBattleAt: string | null;
}

interface BrawlerStats {
  patches: Retry<StatsPatch[]>;
  patchDate: string | null;
  /** 이 조건의 통계. 받지 못한 것과 다시 시도는 이것으로 본다. */
  stats: Retry<BrawlerResultStats>;
  /** 다른 조건을 받는 동안에는 앞 조건의 것이다. 처음 받는 중이거나 받지 못했거나 패치가 없으면 null. */
  shown: ShownStats | null;
  /** 다른 조건을 받는 동안 앞 조건의 표를 보인다. */
  busy: boolean;
  /** 패치가 없거나 기본 조건에 티어 있는 브롤러가 없다. 연결 없음과 실패보다 먼저 본다. */
  preparing: boolean;
}

const NONE: never[] = [];

/** 고른 조건의 브롤러 통계. `pickedPatch` 가 없으면 최신 패치다. */
export function useBrawlerStats(tierRange: StatsTierRange, pickedPatch: string | null): BrawlerStats {
  // 통계의 줄에도 브롤러가 실려 와, 목록은 기다리지 않고 받지 못해도 알리지 않는다
  const brawlers = useQuery(brawlerQueries.list()).data ?? NONE;
  const patches = useRetry(useQuery(statsQueries.patches()));
  const patchDate = resolvePatchDate(patches.data ?? NONE, pickedPatch);
  const filter = toStatsFilter({ tierRange, patchDate });
  const query = useQuery(statsQueries.brawlerResult(null, filter));
  const stats = useRetry(query);

  // keepPreviousData 는 화면에 알리지 않은 답까지 앞의 것으로 쳐서, 어느 조건의 값인지 따로 적으면 어긋난다
  const { data } = query;
  const [kept, setKept] = useState<{ filter: StatsFilter; data: BrawlerResultStats } | null>(null);
  const isKept = kept !== null && sameStatsFilter(kept.filter, filter);
  if (filter && data && !(isKept && kept.data === data)) setKept({ filter: isKept ? kept.filter : filter, data });

  const items = kept?.data.items;
  const rows = useMemo(() => joinBrawlerRows(brawlers, items ?? NONE), [brawlers, items]);
  // 패치가 모두 사라져도 앞 조건의 값은 남아 있다
  const shown =
    filter && kept && !stats.offline && !stats.failed
      ? {
          filter: kept.filter,
          rows,
          showBan: hasBanRate(rows),
          battles: kept.data.totalBattleCount,
          lastBattleAt: patches.data?.find((patch) => patch.patchDate === kept.filter.patchDate)?.lastBattleAt ?? null,
        }
      : null;
  const busy = shown !== null && !isKept;
  const empty = shown !== null && !busy && rows.length === 0;
  return {
    patches,
    patchDate,
    stats,
    shown,
    busy,
    // 패치가 없으면 통계를 부르지 않는다. 부르지 않은 조회는 연결이 끊길 때 연결 없음이 된다
    preparing: patches.data?.length === 0 || (empty && isDefaultStatsFilter(filter, patches.data ?? NONE)),
  };
}
