import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import type { EventModeKey } from "@/domains/event/modeKey";
import { diffPercentPoint, formatPercentPoint } from "@/domains/statistics/compare";
import type { EventResultStatsItem } from "@/domains/statistics/model";
import { isRecentPatchDate, type StatsPatch } from "@/domains/statistics/patch";
import type { StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 카드에 보이는 이벤트 수. */
const EVENT_ROWS = 5;
/** 744 미만에서 펼치기 전에 보이는 수(보드 BrawlerMobile). */
export const EVENT_ROWS_MOBILE = 3;

/** 고른 티어 구간에서 할 수 있는 이벤트. 로테이션이면 종료 시각이 있고, 경쟁전 맵이면 null 이다. */
export interface PlayableEvent {
  event: BattleEvent;
  endTime: string | null;
}

export const fromRotation = (rotation: readonly RotationEvent[]): PlayableEvent[] =>
  rotation.map(({ event, endTime }) => ({ event, endTime }));

export const fromRanked = (events: readonly BattleEvent[]): PlayableEvent[] => events.map((event) => ({ event, endTime: null }));

/** 잘 맞는 이벤트 한 줄. */
export interface EventRow extends PlayableEvent {
  winRate: number;
  /** 이 이벤트의 승률 − 모든 이벤트의 승률(%p, 소수 한 자리). 늘 0 보다 크다. */
  diff: number;
  battleCount: number;
}

export type BestEvents =
  | { type: "rows"; rows: EventRow[] }
  /** 할 수 있는 이벤트 가운데 통계가 있는 것이 하나도 없다. */
  | { type: "insufficient" }
  /** 통계는 있는데 평소보다 승률이 높은 이벤트가 없다. 전투가 모자란 것이 아니라 '데이터가 부족해요' 는 틀린 말이다. */
  | { type: "none" };

/**
 * 할 수 있는 이벤트 가운데 이 브롤러의 승률이 평소(모든 이벤트)보다 높은 것을 차이가 큰 순으로 다섯까지.
 * 전투가 모자란 이벤트는 서버가 이미 뺐고(기준값은 서버에만 있다), 승률이 없는 쇼다운과 통계를 모으지 않는 모드는 통계 줄이 없어 저절로 빠진다.
 * 차이는 이벤트 상세의 '전체 대비' 와 같은 계산이라 두 화면의 숫자가 같다.
 */
export function bestEvents(
  playable: readonly PlayableEvent[],
  stats: readonly EventResultStatsItem[],
  overallWinRate: number | null,
): BestEvents {
  const byEvent = new Map(stats.map((s) => [s.eventId, s]));
  const rows: EventRow[] = [];
  for (const { event, endTime } of playable) {
    const stat = byEvent.get(event.id);
    const diff = stat ? diffPercentPoint(stat.winRate, overallWinRate) : null;
    if (stat === undefined || diff === null) continue;
    rows.push({ event, endTime, winRate: stat.winRate, diff, battleCount: stat.battleCount });
  }
  if (rows.length === 0) return { type: "insufficient" };
  const better = rows.filter((r) => r.diff > 0).sort((a, b) => b.diff - a.diff || b.battleCount - a.battleCount);
  return better.length === 0 ? { type: "none" } : { type: "rows", rows: better.slice(0, EVENT_ROWS) };
}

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
