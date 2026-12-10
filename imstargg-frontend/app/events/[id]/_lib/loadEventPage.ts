import { eventApi } from "@/domains/event/api";
import type { BattleEventModeResultType } from "@/domains/event/dto";
import { toBattleEvent, type BattleEvent } from "@/domains/event/model";
import { statsApi } from "@/domains/statistics/api";
import {
  toBrawlerRankStats,
  toBrawlerResultStats,
  type BrawlerRankStats,
  type BrawlerResultStats,
} from "@/domains/statistics/model";
import { toStatsPatch, type StatsPatch } from "@/domains/statistics/patch";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { CACHE_SECONDS } from "@/lib/cache";
import { isNotFound } from "@/lib/http/errors";

/**
 * 모드의 통계 유형에 따른 첫 통계. 패치가 비어 있으면(통계 준비 중) 통계는 null 이다.
 * 클라이언트의 `statsQueries.brawlerResult(eventId | null, 기본 조건)` · `brawlerRank(eventId, 기본 조건)` 과
 * 같은 키 · 같은 모양이라 그 쿼리의 initialData 로 넘긴다.
 */
export type EventStats =
  /** 통계를 모으지 않는 모드(`resultType == null`) 또는 모드가 없는 이벤트: 통계를 부르지 않는다. */
  | { type: "unsupported" }
  /** 결과형: 이 이벤트 1인 통계 + 같은 조건 모든 이벤트 1인 통계('전체 대비 %p'). */
  | { type: "result"; patches: StatsPatch[]; event: BrawlerResultStats | null; overall: BrawlerResultStats | null }
  /** 순위형: 평균 순위. 전체 전투 수는 응답에 없다. */
  | { type: "rank"; patches: StatsPatch[]; rank: BrawlerRankStats[] | null };

export interface EventPageData {
  event: BattleEvent;
  /** 지금 열린 이벤트(로테이션)면 종료 시각, 아니면 null(남은 시간 칩 없음). */
  endTime: string | null;
  /**
   * 서버가 그린 시각(ms). 남은 시간 칩 · '최근 업데이트: n분 전' 의 첫 글자를 이 시각으로 계산하고(목록과 같다),
   * 통계 쿼리의 `initialDataUpdatedAt` 으로 넘겨 오래된 값은 마운트에 다시 받는다.
   */
  renderedAt: number;
  /** 이번 시즌 경쟁전 맵(`/v1/events/ranked`)인지. 목록을 받지 못하면 false(경쟁전 칩만 빠진다). */
  ranked: boolean;
  stats: EventStats;
}

const SHORT = { next: { revalidate: CACHE_SECONDS.SHORT } };

function loadStats(eventId: number, resultType: BattleEventModeResultType | null): Promise<EventStats> {
  if (resultType === null) return Promise.resolve({ type: "unsupported" });
  return statsApi.patches(SHORT).then(async (res): Promise<EventStats> => {
    const patches = res.content.map(toStatsPatch);
    const latest = patches[0]?.patchDate;
    if (resultType === "RANK") {
      if (latest === undefined) return { type: "rank", patches, rank: null };
      const rank = await statsApi.brawlerRank({ eventId, tierRange: DEFAULT_TIER_RANGE, patchDate: latest }, SHORT);
      return { type: "rank", patches, rank: rank.content.map(toBrawlerRankStats) };
    }
    if (latest === undefined) return { type: "result", patches, event: null, overall: null };
    const [event, overall] = await Promise.all([
      statsApi.brawlerResult({ eventId, tierRange: DEFAULT_TIER_RANGE, patchDate: latest }, SHORT),
      statsApi.brawlerResult({ tierRange: DEFAULT_TIER_RANGE, patchDate: latest }, SHORT),
    ]);
    return { type: "result", patches, event: toBrawlerResultStats(event), overall: toBrawlerResultStats(overall) };
  });
}

/**
 * `/events/[id]` 첫 데이터. 숫자가 아닌 id · 없는 이벤트(404)는 null(→ notFound).
 * 이벤트를 먼저 받아 404 와 통계 유형을 가른 뒤, 로테이션(남은 시간) · 경쟁전 맵(상태 칩)과 그 유형의 통계를 함께 부른다.
 * 경쟁전 맵 목록은 실패해도 쪽을 그린다(`rankedOrEmpty`, 목록 화면과 같은 HOUR 캐시).
 * 통계를 모으지 않는 모드는 통계를 하나도 부르지 않는다(패치도). 실패를 삼키지 않는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
 */
export async function loadEventPage(id: string): Promise<EventPageData | null> {
  if (!/^\d+$/.test(id)) return null;
  let event: BattleEvent;
  try {
    event = toBattleEvent(await eventApi.get(id, { next: { revalidate: CACHE_SECONDS.HOUR } }));
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
  const [rotation, ranked, stats] = await Promise.all([
    eventApi.rotation(SHORT),
    eventApi.rankedOrEmpty({ next: { revalidate: CACHE_SECONDS.HOUR } }),
    loadStats(event.id, event.mode?.resultType ?? null),
  ]);
  return {
    event,
    endTime: rotation.content.find((r) => r.event.id === event.id)?.endTime ?? null,
    renderedAt: Date.now(),
    ranked: ranked.content.some((e) => e.id === event.id),
    stats,
  };
}
