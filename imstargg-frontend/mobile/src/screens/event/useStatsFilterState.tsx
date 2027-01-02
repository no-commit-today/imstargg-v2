import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { resolvePatchDate, type StatsPatch } from "@/domains/statistics/patch";
import { statsQueries, toStatsFilter, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE, type StatsTierRange } from "@/domains/statistics/ranges";
import { StatsFilterBar } from "~/features/stats-filter/StatsFilterBar";
import { useRetry, type Retry } from "~/platform/useRetry";

/** 주소로 받은 처음 조건. */
export type InitialFilter = {
  tierRange: StatsTierRange;
  /** 고르지 않았으면 null 이다. 새 패치가 등록되면 그 패치로 옮겨 간다. */
  patchDate: string | null;
};

interface StatsFilterState {
  /** 받는 중이거나 받지 못했으면 비어 있다. */
  patches: StatsPatch[];
  /** 조건이 없으면 통계를 부르지 않는다. 까닭은 셋이다: 패치를 아직 모른다(아래 둘이 모두 아니다) · 패치가 없다 · 받지 못했다. */
  filter: StatsFilter | null;
  /** 패치가 하나도 없다. */
  preparing: boolean;
  /** 패치를 받지 못했다. */
  blocked: Retry<unknown> | null;
  /** 처음 조건이 아니라 기본 구간과 최신 패치로 간다. */
  reset: () => void;
  /** 거르기 줄. 패치가 하나도 없으면 null. */
  bar: ReactNode;
}

const NONE: StatsPatch[] = [];

/** 패치 목록과 고른 조건. */
export function useStatsFilterState(initial: InitialFilter): StatsFilterState {
  const patchList = useRetry(useQuery(statsQueries.patches()));
  const patches = patchList.data ?? NONE;
  const [tierRange, setTierRange] = useState(initial.tierRange);
  const [pickedPatch, setPickedPatch] = useState(initial.patchDate);
  const patchDate = resolvePatchDate(patches, pickedPatch);
  const preparing = patchList.data?.length === 0;
  const blocked = patchList.offline || patchList.failed ? patchList : null;
  return {
    patches,
    filter: toStatsFilter({ tierRange, patchDate }),
    preparing,
    blocked,
    reset: () => {
      setTierRange(DEFAULT_TIER_RANGE);
      setPickedPatch(null);
    },
    bar: preparing ? null : (
      <StatsFilterBar
        tierRange={tierRange}
        onTierRangeChange={setTierRange}
        patches={blocked ? NONE : patchList.data}
        patchDate={patchDate}
        onPatchDateChange={setPickedPatch}
      />
    ),
  };
}
