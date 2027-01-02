import type { EventModeKey } from "@/domains/event/modeKey";
import { formatPercentPoint } from "@/domains/statistics/compare";
import { isRecentPatchDate, type StatsPatch } from "@/domains/statistics/patch";
import type { StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import type { EventRow } from "@/features/best-events/bestEvents";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 744 미만에서 펼치기 전에 보이는 수(보드 BrawlerMobile). */
export const EVENT_ROWS_MOBILE = 3;

/**
 * 이벤트 상세 주소에 고른 티어 구간 · 패치를 싣는다(기본값은 뺀다, `useStatsFilter` 와 같은 키).
 * 싣지 않으면 신화+ 의 승률을 눌렀는데 트로피 1,000+ 의 다른 승률이 나온다.
 */
export function eventHref(eventId: number, filter: StatsFilter, patches: StatsPatch[]): string {
  const sp = new URLSearchParams();
  if (filter.tierRange !== DEFAULT_TIER_RANGE) sp.set("tier", filter.tierRange);
  if (!isRecentPatchDate(patches, filter.patchDate)) sp.set("patch", filter.patchDate);
  const qs = sp.toString();
  return qs ? `${routes.event(eventId)}?${qs}` : routes.event(eventId);
}

/** 표 한 줄의 글자 · 그림. 남은 시간은 시각마다 바뀌어 그리는 부품이 만든다. */
export interface EventRowView {
  id: number;
  mapName: string;
  modeName: string | null;
  mode: EventModeKey | null;
  modeIconUrl: string | null;
  endTime: string | null;
  winRate: string;
  /** "+3.5%p". */
  diff: string;
  battles: string;
}

export function toEventRowView({ event, endTime, winRate, diff, battleCount }: EventRow): EventRowView {
  return {
    id: event.id,
    mapName: event.mapName,
    modeName: event.mode?.name ?? null,
    mode: event.mode?.colorKey ?? null,
    modeIconUrl: event.mode?.iconImageUrl ?? null,
    endTime,
    winRate: formatPercent(winRate),
    diff: formatPercentPoint(diff),
    battles: formatNumber(battleCount),
  };
}
