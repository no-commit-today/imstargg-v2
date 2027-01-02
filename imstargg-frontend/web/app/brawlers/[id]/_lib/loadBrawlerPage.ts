import { brawlerApi } from "@/domains/brawler/api";
import type { BrawlerInfoResponse } from "@/domains/brawler/dto";
import { toBrawlerWithItems, type Brawler, type BrawlerItems } from "@/domains/brawler/model";
import { eventApi } from "@/domains/event/api";
import { toBattleEvent, toRotationEvent, type BattleEvent, type RotationEvent } from "@/domains/event/model";
import { rankingApi } from "@/domains/ranking/api";
import { toBrawlerRanking, type BrawlerRanking } from "@/domains/ranking/model";
import { statsApi, type BrawlerCombinationParams } from "@/domains/statistics/api";
import {
  toBrawlerResultStats,
  toEnemyResultStatsItem,
  toEventResultStatsItem,
  toItemOwnership,
  toPairResultStatsItem,
  toTrioResultStatsItem,
  type BrawlerResultStats,
  type EnemyResultStatsItem,
  type EventResultStatsItem,
  type ItemOwnership,
  type PairResultStatsItem,
  type TrioResultStatsItem,
} from "@/domains/statistics/model";
import { toStatsPatch, type StatsPatch } from "@/domains/statistics/patch";
import { DEFAULT_TIER_RANGE, DEFAULT_TROPHY_RANGE } from "@/domains/statistics/ranges";
import { CACHE_SECONDS } from "@/lib/cache";
import type { FetchOpts } from "@/lib/http/client";
import { isNotFound } from "@/lib/http/errors";
import { rethrowIfNextError } from "@/lib/http/rethrow";
import { DEFAULT_COUNTRY } from "./rankingRows";

export interface BrawlerPageData {
  brawler: Brawler;
  items: BrawlerItems;
  /**
   * 브롤러 정보 문서(받은 그대로 — 클라이언트 `brawlerQueries.info` 와 같은 모양). 404 면 null:
   * 정보 버튼과 빌드 줄의 정보 창을 두지 않는다.
   */
  info: BrawlerInfoResponse | null;
  /** 고를 수 있는 패치(최신순). 비어 있으면 통계 준비 중이고 아래 다섯은 null. */
  patches: StatsPatch[];
  /** 기본 조건(트로피 1,000+ · 최신 패치 · 모든 이벤트)의 1인 통계 응답 전체(`/brawlers` 와 같은 키 · 같은 모양). */
  stats: BrawlerResultStats | null;
  /** 기본 조건(트로피 1,000+ · 최신 패치)의 상성 · 2인 · 3인 응답 전체. 이벤트와 상관없다(API 에 이벤트가 없다). */
  enemy: EnemyResultStatsItem[] | null;
  pair: PairResultStatsItem[] | null;
  trio: TrioResultStatsItem[] | null;
  /** 기본 조건의 이벤트별 승률. 받지 못했으면 null 이고 브라우저가 다시 받는다. */
  eventStats: EventResultStatsItem[] | null;
  /** 아이템 보유율(브롤러 트로피 1,000+, 패치와 상관없다). */
  ownership: ItemOwnership;
  /** 글로벌 브롤러 랭킹 응답 전체(TOP 5 는 화면이 자른다). */
  ranking: BrawlerRanking[];
  /** '잘 맞는 이벤트' 가 견주는 이벤트: 트로피 구간은 지금 열린 이벤트, 경쟁전 구간은 이번 시즌 경쟁전 맵. */
  rotation: RotationEvent[];
  rankedEvents: BattleEvent[];
  /**
   * 서버가 그린 시각(ms). ISR 쪽은 만든 뒤 오래 남으므로 '최근 업데이트: n분 전' 의 첫 글자(서버 · 수화)를 이 시각으로 세고,
   * 머리 지표 쿼리의 `initialDataUpdatedAt` 으로 넘겨 오래된 값은 마운트에 다시 받는다.
   */
  renderedAt: number;
}

/**
 * 이벤트별 승률은 실패해도 쪽을 그린다: '잘 맞는 이벤트' 한 칸이 브롤러 상세 전체를 오류로 만들지 않게 한다.
 * 릴리스 때 프런트가 이 API 보다 먼저 나가는 몇 분에도 나머지 쪽은 그대로다.
 */
async function eventStatsOrNull(params: BrawlerCombinationParams, opts: FetchOpts): Promise<EventResultStatsItem[] | null> {
  try {
    return (await statsApi.eventResult(params, opts)).content.map(toEventResultStatsItem);
  } catch (e) {
    rethrowIfNextError(e);
    console.warn(`[loadBrawlerPage] 이벤트별 승률 조회 실패: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/**
 * `/brawlers/[id]` 첫 데이터. 숫자가 아닌 id · 없는 브롤러(404)는 null(→ notFound).
 * 브롤러를 먼저 받아 404 를 가른 뒤, 나머지를 함께 부른다(다른 호출의 오류가 404 보다 먼저 오지 않게).
 * 이벤트별 승률 말고는 실패를 삼키지 않는다: 서버 GET 은 두 번 다시 시도한 뒤에도 실패하면 던지고, ISR 다시 그리기가 실패해 앞 쪽이 남는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
 * '없음'은 성공한 빈 응답과 404(정보 문서)뿐이다.
 */
export async function loadBrawlerPage(id: string): Promise<BrawlerPageData | null> {
  if (!/^\d+$/.test(id)) return null;
  const hour = { next: { revalidate: CACHE_SECONDS.HOUR } };
  const short = { next: { revalidate: CACHE_SECONDS.SHORT } };

  let detail;
  try {
    detail = toBrawlerWithItems(await brawlerApi.get(id, hour));
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
  const brawlerId = detail.brawler.id;

  const info = brawlerApi.info(brawlerId, hour).catch((e: unknown) => {
    if (isNotFound(e)) return null;
    throw e;
  });
  const stats = statsApi.patches(short).then(async (res) => {
    const patches = res.content.map(toStatsPatch);
    const latest = patches[0]?.patchDate;
    if (latest === undefined) return { patches, stats: null, enemy: null, pair: null, trio: null, eventStats: null };
    const params = { tierRange: DEFAULT_TIER_RANGE, patchDate: latest };
    const combo = { brawlerId, ...params };
    const [result, enemy, pair, trio, eventStats] = await Promise.all([
      statsApi.brawlerResult(params, short),
      statsApi.enemyResult(combo, short),
      statsApi.pairResult(combo, short),
      statsApi.trioResult(combo, short),
      eventStatsOrNull(combo, short),
    ]);
    return {
      patches,
      stats: toBrawlerResultStats(result),
      enemy: enemy.content.map(toEnemyResultStatsItem),
      pair: pair.content.map(toPairResultStatsItem),
      trio: trio.content.map(toTrioResultStatsItem),
      eventStats,
    };
  });

  const [infoDoc, statsPart, ownership, ranking, rotation, ranked] = await Promise.all([
    info,
    stats,
    statsApi.itemOwnership({ brawlerId, trophyRange: DEFAULT_TROPHY_RANGE }, short),
    rankingApi.brawlers(brawlerId, DEFAULT_COUNTRY, short),
    eventApi.rotation(short),
    eventApi.ranked(hour),
  ]);

  return {
    brawler: detail.brawler,
    items: detail.items,
    info: infoDoc,
    ...statsPart,
    ownership: toItemOwnership(ownership),
    ranking: ranking.content.map(toBrawlerRanking),
    rotation: rotation.content.map(toRotationEvent),
    rankedEvents: ranked.content.map(toBattleEvent),
    renderedAt: Date.now(),
  };
}
