import { brawlerApi } from "@/domains/brawler/api";
import { toBrawler, type Brawler } from "@/domains/brawler/model";
import { statsApi } from "@/domains/statistics/api";
import { toBrawlerResultStats, type BrawlerResultStats } from "@/domains/statistics/model";
import { toStatsPatch, type StatsPatch } from "@/domains/statistics/patch";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { CACHE_SECONDS } from "@/lib/cache";

export interface BrawlersPageData {
  /** 브롤러 기준정보(통계 행의 이름 · 그림 · 역할). */
  brawlers: Brawler[];
  /** 고를 수 있는 패치(최신순). 비어 있으면 통계 준비 중. */
  patches: StatsPatch[];
  /**
   * 기본 조건(트로피 1,000+ · 최신 패치 · 전체 이벤트)의 1인 통계. 패치가 없으면 null.
   * 클라이언트의 `statsQueries.brawlerResult(null, 기본 조건)` 과 같은 키 · 같은 모양이라 그 쿼리의 initialData 로 넘긴다.
   */
  stats: BrawlerResultStats | null;
  /**
   * 서버가 그린 시각(ms). ISR 쪽은 만든 뒤 오래 남으므로 '최근 업데이트: n분 전' 의 첫 글자(서버 · 수화)를 이 시각으로 세고,
   * 통계 쿼리의 `initialDataUpdatedAt` 으로 넘겨 오래된 값은 마운트에 다시 받는다.
   */
  renderedAt: number;
}

/**
 * `/brawlers` 첫 데이터. 브롤러 목록과 (패치 → 통계)를 함께 부른다.
 * 실패를 삼키지 않는다: 서버 GET 은 두 번 다시 시도한 뒤에도 실패하면 던지고, 빌드 · ISR 다시 그리기가 실패해
 * 앞 쪽이 그대로 남는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). 성공한 빈 패치 목록만 '통계 준비 중'이다.
 */
export async function loadBrawlersPage(): Promise<BrawlersPageData> {
  const short = { next: { revalidate: CACHE_SECONDS.SHORT } };
  const patchesAndStats = statsApi.patches(short).then(async (res) => {
    const patches = res.content.map(toStatsPatch);
    const latest = patches[0]?.patchDate;
    if (latest === undefined) return { patches, stats: null };
    const dto = await statsApi.brawlerResult({ tierRange: DEFAULT_TIER_RANGE, patchDate: latest }, short);
    return { patches, stats: toBrawlerResultStats(dto) };
  });
  const [list, rest] = await Promise.all([
    brawlerApi.list({ next: { revalidate: CACHE_SECONDS.HOUR } }),
    patchesAndStats,
  ]);
  return { brawlers: list.content.map(toBrawler), ...rest, renderedAt: Date.now() };
}
