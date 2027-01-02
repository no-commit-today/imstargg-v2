import { brawlerApi } from "@/domains/brawler/api";
import { toBrawler } from "@/domains/brawler/model";
import { eventApi } from "@/domains/event/api";
import { toRotationEvent, type RotationEvent } from "@/domains/event/model";
import { soonestEvents } from "@/domains/event/rotation";
import { statsApi } from "@/domains/statistics/api";
import { topBrawlers, type TopBrawler } from "@/domains/statistics/brawlerRows";
import { toBrawlerResultStats } from "@/domains/statistics/model";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import type { FetchOpts } from "@/lib/http/client";
import { rethrowIfNextError } from "@/lib/http/rethrow";

/** 744 미만은 앞 셋만 보인다(CSS). */
const TOP_BRAWLER_COUNT = 6;

export interface HomePageData {
  /** '지금 진행 중' 의 모든 이벤트(곧 끝나는 순서). 하나도 없거나 받지 못했으면 빈 목록이고 묶음을 두지 않는다. */
  rotation: RotationEvent[];
  /** '이번 패치 티어 상위' 여섯까지. 하나도 없거나 받지 못했으면 빈 목록이고 묶음을 두지 않는다. */
  topBrawlers: TopBrawler[];
  /** 서버가 그린 시각(ms). 남은 시간의 첫 글자를 이 시각으로 계산해 수화 때 서버 HTML 과 같게 한다. */
  renderedAt: number;
}

/**
 * 묶음을 기다리는 상한(다시 시도까지 더해). 넘으면 그 묶음 없이 답한다: 홈은 검색이 먼저라 느린 API 가 머리를 붙들지 않는다.
 * 묶음이 빠진 응답도 CDN 에 60초 남는다(next.config.ts). 다음 요청이 다시 그리므로 받아들인다.
 */
export const HOME_TIMEOUT_MS = 2000;

/** 실패는 화면에 드러나지 않으므로(묶음이 조용히 없다) 경고 한 줄로 남긴다. */
async function orEmpty<T>(name: string, group: Promise<T[]>): Promise<T[]> {
  try {
    return await group;
  } catch (e) {
    rethrowIfNextError(e);
    console.warn(`[loadHomePage] ${name} 조회 실패, 묶음 없이 그린다: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    return [];
  }
}

async function loadRotation(opts: FetchOpts): Promise<RotationEvent[]> {
  return (await eventApi.rotation(opts)).content.map(toRotationEvent);
}

/** 브롤러 목록 화면의 기본 조건(트로피 1,000+ · 최신 패치 · 전체 이벤트)과 같다. */
async function loadTopBrawlers(opts: FetchOpts): Promise<TopBrawler[]> {
  const loadStatsItems = async () => {
    const latest = (await statsApi.patches(opts)).content[0]?.patchDate;
    if (latest === undefined) return [];
    return toBrawlerResultStats(await statsApi.brawlerResult({ tierRange: DEFAULT_TIER_RANGE, patchDate: latest }, opts)).items;
  };
  const [brawlers, items] = await Promise.all([brawlerApi.list(opts), loadStatsItems()]);
  return topBrawlers(brawlers.content.map(toBrawler), items, TOP_BRAWLER_COUNT);
}

/**
 * 홈 첫 데이터(모두 no-store: 나이는 CDN 시간만으로 정한다, next.config.ts). 두 묶음은 서로 기대지 않고, 실패 · 시간 초과는 그 묶음만 비운다.
 * 기다렸다가 한 번에 그린다(스트리밍하지 않는다): CDN 이 응답을 통째로 60초 두므로, 흘려보내면 값이 이미 든 HTML 을 받는 사람도
 * 모두 덩어리부터 보고 자바스크립트가 없으면 덩어리만 본다.
 */
export async function loadHomePage(): Promise<HomePageData> {
  const opts: FetchOpts = { cache: "no-store", signal: AbortSignal.timeout(HOME_TIMEOUT_MS) };
  const [rotation, top] = await Promise.all([
    orEmpty("로테이션", loadRotation(opts)),
    orEmpty("티어 상위", loadTopBrawlers(opts)),
  ]);
  const renderedAt = Date.now();
  return { rotation: soonestEvents(rotation, renderedAt), topBrawlers: top, renderedAt };
}
