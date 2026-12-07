"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_TIER_RANGE,
  parseTierRange,
  TIER_RANGE_LABELS,
} from "@/domain/statistics/enums";
import {
  isRecentPatchDate,
  resolvePatchDate,
  type StatsPatch,
} from "@/domain/statistics/patch";
import { applySearchShallow } from "@/web/shallowSearch";
import {
  useBrawlerStats,
  type BrawlerStatsInitial,
  type StatsFilter,
} from "@/hooks/queries/useBrawlerStats";
import { StatsFilterSelectorView } from "@app/_components/statistics/StatsFilterSelector";
import { StatsPreparing } from "@app/_components/statistics/StatsPreparing";
import { PairStatsTable } from "./PairStatsTable";
import { EnemyStatsTable } from "./EnemyStatsTable";
import { TrioStatsTable } from "./TrioStatsTable";

type Props = {
  brawlerId: number;
  patches: StatsPatch[];
  initial: BrawlerStatsInitial | null;
};

export function BrawlerStatsPanel({ brawlerId, patches, initial }: Props) {
  // 고를 패치가 없으면 통계를 요청하지 않는다.
  if (patches.length === 0) {
    return (
      <section className="space-y-4">
        <h2 className="section-title">통계</h2>
        <StatsPreparing />
      </section>
    );
  }
  return <PatchStatsPanel brawlerId={brawlerId} patches={patches} initial={initial} />;
}

function PatchStatsPanel({ brawlerId, patches, initial }: Props) {
  const recentPatchDate = patches[0].patchDate;
  // useSearchParams 대신 useState + popstate 동기화 — 정적 프리렌더에서
  // CSR bailout 없이 기본값 통계가 HTML 에 포함되게 한다.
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

  const { pair, trio, enemy } = useBrawlerStats(brawlerId, filter, patches, initial ?? undefined);
  // 보일 숫자가 없으면(미리 받은 통계가 없어 응답을 기다리거나 못 받았으면) 준비 안내를 보인다.
  // 서버가 통계를 한꺼번에 받듯이 셋 중 하나라도 없으면 셋 모두 안내로 바꾼다.
  const preparing = [pair, trio, enemy].some((q) => q.data === undefined);
  // 필터를 바꾼 뒤 기다리는 동안은 앞 필터의 숫자(keepPreviousData)가 남는다.
  // 새 라벨 아래 앞 숫자가 보이므로, 셋 중 하나라도 앞 숫자면 표 전체를 흐리게 둔다.
  const showingPrevious = [pair, trio, enemy].some((q) => q.isPlaceholderData);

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
          <h2 className="section-title">통계</h2>
          <p className="ml-[14px] text-xs text-[#5C6271]">
            {TIER_RANGE_LABELS[filter.tier]} 기준
          </p>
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
        <div
          aria-busy={showingPrevious}
          className={`grid grid-cols-1 gap-3 lg:grid-cols-2${showingPrevious ? " opacity-55" : ""}`}
        >
          <PairStatsTable items={pair.data ?? []} />
          <EnemyStatsTable items={enemy.data ?? []} />
          <TrioStatsTable items={trio.data ?? []} />
        </div>
      )}
    </section>
  );
}
