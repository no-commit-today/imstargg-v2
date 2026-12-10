"use client";

import type { ReactNode, Ref } from "react";
import { FilterBar, Select, type SelectOption } from "@/ds/components";
import {
  BRAWLER_TROPHY_RANGES,
  STATS_TIER_RANGES,
  TIER_RANGE_ICONS,
  TIER_RANGE_LABELS,
  TROPHY_RANGE_LABELS,
  parseTierRange,
  parseTrophyRange,
} from "@/domains/statistics/ranges";
import { formatPatchLabel, type StatsPatch } from "@/domains/statistics/patch";
import type { StatsFilterChange, StatsFilterState } from "./useStatsFilter";

const TIER_OPTIONS: SelectOption[] = STATS_TIER_RANGES.map((v) => ({
  value: v,
  label: TIER_RANGE_LABELS[v],
  iconUrl: TIER_RANGE_ICONS[v],
}));
/** 쪽 필터의 '트로피 1,000+' 와 갈리도록 값 글자에 기준을 붙인다(FilterBar README). */
const TROPHY_OPTIONS: SelectOption[] = BRAWLER_TROPHY_RANGES.map((v) => ({
  value: v,
  label: `브롤러 ${TROPHY_RANGE_LABELS[v]}`,
}));

export type StatsFilterBarProps = {
  filter: StatsFilterState;
  onChange: (change: StatsFilterChange) => void;
  patches: StatsPatch[];
  /** 브롤러 트로피 구간 셀렉트(옵션, 패치 뒤). `filter.trophyRange` 가 있어야 한다. */
  trophy?: boolean;
  /** 티어 구간 뒤 · 패치 앞 자리: 역할 셀렉트 등(브롤러 목록). */
  roleSlot?: ReactNode;
  /** 역할 뒤 · 패치 앞 자리: 이벤트 셀렉트 등. */
  eventSlot?: ReactNode;
  /** 첫 셀렉트(티어 구간)의 트리거: 상태 화면의 [초기화] 가 사라질 때 포커스를 여기로 옮긴다. */
  tierRef?: Ref<HTMLButtonElement>;
};

/**
 * 통계 필터 한 줄(README FilterBar · Select): 티어 구간 → (역할 · 이벤트) → 패치 → (트로피 구간) 순서의 셀렉트.
 * 고르면 바로 반영한다. 패치 목록이 비어 있으면 패치 셀렉트를 그리지 않는다.
 */
export function StatsFilterBar({ filter, onChange, patches, trophy, roleSlot, eventSlot, tierRef }: StatsFilterBarProps) {
  return (
    <FilterBar>
      <Select
        ref={tierRef}
        label="티어 구간"
        value={filter.tierRange}
        options={TIER_OPTIONS}
        onValueChange={(v) => onChange({ tierRange: parseTierRange(v) })}
      />
      {roleSlot}
      {eventSlot}
      {filter.patchDate ? (
        <Select
          label="패치"
          value={filter.patchDate}
          options={patches.map((p) => ({ value: p.patchDate, label: formatPatchLabel(p.patchDate) }))}
          onValueChange={(v) => onChange({ patchDate: v })}
        />
      ) : null}
      {trophy && filter.trophyRange ? (
        <Select
          label="트로피 구간"
          value={filter.trophyRange}
          options={TROPHY_OPTIONS}
          onValueChange={(v) => onChange({ trophyRange: parseTrophyRange(v) })}
        />
      ) : null}
    </FilterBar>
  );
}
