import type { BattleEvent } from "@/domains/event/model";
import { compareBrawlerTier } from "@/domains/statistics/sort";
import type { EventPageData, EventStats } from "./loadEventPage";

const TOP_COUNT = 3;

const modeName = (event: BattleEvent) => event.mode?.name ?? "이벤트";

/**
 * 기본 조건 통계의 위쪽 브롤러 이름(표의 처음 정렬과 같다). 결과형은 티어 내림차순(티어 없는 줄은 뺀다),
 * 순위형은 평균 순위 오름차순. 통계를 모으지 않는 모드 · 통계가 없으면 빈 배열.
 */
export function topBrawlerNames(stats: EventStats): string[] {
  if (stats.type === "result") {
    return (stats.event?.items ?? [])
      .filter((i) => i.brawler !== null && i.tier !== null)
      .sort((a, b) => compareBrawlerTier(a, b, -1))
      .slice(0, TOP_COUNT)
      .map((i) => i.brawler!.name);
  }
  if (stats.type === "rank") {
    return (stats.rank ?? [])
      .filter((r) => r.brawler !== null)
      .sort((a, b) => a.averageRank - b.averageRank)
      .slice(0, TOP_COUNT)
      .map((r) => r.brawler!.name);
  }
  return [];
}

/** 이벤트 상세 제목. 통계가 있는 모드는 그 쪽이 답하는 검색어(추천 브롤러 · 지표)를 붙인다. */
export function eventMetadataTitle(event: BattleEvent, stats: EventStats): string {
  const name = `${event.mapName} (${modeName(event)})`;
  if (stats.type === "result") return `${name} 추천 브롤러 · 티어 · 승률 | ImStarGG`;
  if (stats.type === "rank") return `${name} 추천 브롤러 · 평균 순위 | ImStarGG`;
  return `${name} | ImStarGG`;
}

/** 이벤트 상세 설명. 위쪽 브롤러가 있으면 이름을 넣는다. 지표를 어떻게 매기는지는 쓰지 않는다. */
export function eventMetadataDescription(event: BattleEvent, stats: EventStats): string {
  const head = `브롤스타즈 ${modeName(event)} 맵 ${event.mapName}`;
  if (stats.type === "unsupported") return `${head}.`;
  const metrics = stats.type === "result" ? "브롤러별 티어 · 승률 · 픽률" : "브롤러별 평균 순위";
  const top = topBrawlerNames(stats);
  if (top.length === 0) return `${head}의 ${metrics}.`;
  return `${head}의 추천 브롤러: ${top.join(" · ")}. ${metrics}.`;
}

/**
 * 색인하지 않을 이벤트: 지금 열려 있지 않고(로테이션 · 이번 시즌 경쟁전 맵이 아니다) 기본 조건 통계도 없는 쪽.
 * 지난 맵 대부분이 빈 표라 얇은 쪽이 대량으로 색인되지 않게 한다. 지금 열린 맵은 패치 직후 통계가 비어도 색인한다.
 */
export function isEventNoindex(data: Pick<EventPageData, "endTime" | "ranked" | "stats">): boolean {
  const open = data.endTime !== null || data.ranked;
  return !open && topBrawlerNames(data.stats).length === 0;
}
