"use client";

import { useCallback, useMemo } from "react";
import { useShallowSearchParams } from "@/web/shallowSearch";
import {
  DEFAULT_TIER_RANGE,
  DEFAULT_TROPHY_RANGE,
  parseTierRange,
  parseTrophyRange,
  type BrawlerTrophyRange,
  type StatsTierRange,
} from "@/domains/statistics/ranges";
import { resolvePatchDate, type StatsPatch } from "@/domains/statistics/patch";

/** 주소에 담을 필터 키. 켠 키만 주소를 읽고 쓴다. */
export type StatsFilterKeys = { tier?: true; patch?: true; trophy?: true; event?: true };

export type StatsFilterDefaults = {
  tierRange?: StatsTierRange;
  trophyRange?: BrawlerTrophyRange;
};

export type StatsFilter = {
  tierRange: StatsTierRange;
  /** 패치 목록이 비어 있으면 null. */
  patchDate: string | null;
  trophyRange?: BrawlerTrophyRange;
  /** 주소에 없으면 null(전체). */
  eventId?: number | null;
};

export type StatsFilterChange = {
  tierRange?: StatsTierRange;
  patchDate?: string;
  trophyRange?: BrawlerTrophyRange;
  eventId?: number | null;
};

function parseEventId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

/**
 * 통계 화면의 필터 상태. 주소(`tier` · `patch` · `trophy` · `event`)가 원본이고 기본값은 주소에서 생략한다.
 * 기본 패치는 목록의 첫 항목(최신)이다. 주소의 값이 목록에 없거나 모르는 값이면 기본값으로 읽는다.
 */
export function useStatsFilter(
  keys: StatsFilterKeys,
  defaults: StatsFilterDefaults,
  patches: StatsPatch[],
): { filter: StatsFilter; setFilter: (change: StatsFilterChange) => void } {
  const tierDefault = defaults.tierRange ?? DEFAULT_TIER_RANGE;
  const trophyDefault = defaults.trophyRange ?? DEFAULT_TROPHY_RANGE;
  const patchDefault = patches[0]?.patchDate ?? "";

  const shallowDefaults = useMemo(() => {
    const d: Record<string, string> = {};
    if (keys.tier) d.tier = tierDefault;
    if (keys.patch) d.patch = patchDefault;
    if (keys.trophy) d.trophy = trophyDefault;
    if (keys.event) d.event = "";
    return d;
  }, [keys.tier, keys.patch, keys.trophy, keys.event, tierDefault, patchDefault, trophyDefault]);

  const [values, set] = useShallowSearchParams(shallowDefaults);

  const filter = useMemo<StatsFilter>(() => {
    const result: StatsFilter = {
      tierRange: keys.tier ? parseTierRange(values.tier) : tierDefault,
      patchDate: resolvePatchDate(patches, keys.patch ? values.patch : null),
    };
    if (keys.trophy) result.trophyRange = parseTrophyRange(values.trophy);
    if (keys.event) result.eventId = parseEventId(values.event ?? "");
    return result;
  }, [keys.tier, keys.patch, keys.trophy, keys.event, values, patches, tierDefault]);

  const setFilter = useCallback(
    (change: StatsFilterChange) => {
      const updates: Record<string, string | null> = {};
      if (change.tierRange !== undefined) updates.tier = change.tierRange;
      if (change.patchDate !== undefined) updates.patch = change.patchDate;
      if (change.trophyRange !== undefined) updates.trophy = change.trophyRange;
      if (change.eventId !== undefined) updates.event = change.eventId === null ? null : String(change.eventId);
      // 켜지 않은 키는 주소에 쓰지 않는다.
      for (const key of Object.keys(updates)) if (!(key in shallowDefaults)) delete updates[key];
      set(updates);
    },
    [set, shallowDefaults],
  );

  return { filter, setFilter };
}
