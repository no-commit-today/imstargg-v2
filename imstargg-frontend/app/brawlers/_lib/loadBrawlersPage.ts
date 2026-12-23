import { brawlerApi } from "@/domains/brawler/api";
import { toBrawler, type Brawler } from "@/domains/brawler/model";
import { statsApi } from "@/domains/statistics/api";
import { toBrawlerResultStats, type BrawlerResultStats } from "@/domains/statistics/model";
import { toStatsPatch, type StatsPatch } from "@/domains/statistics/patch";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { previousPatchDate, toPatchWinRates, type PatchWinRates } from "@/domains/statistics/winRateChange";
import { rethrowIfNextError } from "@/lib/http/rethrow";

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
  /** 기본 조건의 바로 앞 패치 승률(옆 칸의 오르내림). 앞 패치가 없거나 받지 못했으면 null: 카드만 빠진다. */
  previousWinRates: PatchWinRates | null;
  /**
   * 서버가 그린 시각(ms). CDN 에 잠깐 남으므로 '최근 업데이트: n분 전' 의 첫 글자(서버 · 수화)를 이 시각으로 세고,
   * 통계 쿼리의 `initialDataUpdatedAt` 으로 넘겨 오래된 값은 마운트에 다시 받는다.
   */
  renderedAt: number;
}

const FRESH = { cache: "no-store" } as const;

/** 옆 칸 값을 기다리는 상한. 표와 함께 그리므로 다시 시도하지 않고, 넘으면 카드만 빠진다. */
export const SIDE_TIMEOUT_MS = 2000;

/** 앞 패치의 승률. 옆 칸만 쓰는 값이라 실패하거나 늦어도 쪽을 막지 않는다. */
async function loadPreviousWinRates(patchDate: string): Promise<PatchWinRates | null> {
  try {
    const opts = { ...FRESH, retry: 0, signal: AbortSignal.timeout(SIDE_TIMEOUT_MS) };
    return toPatchWinRates(toBrawlerResultStats(await statsApi.brawlerResult({ tierRange: DEFAULT_TIER_RANGE, patchDate }, opts)));
  } catch (e) {
    rethrowIfNextError(e);
    console.warn(`[loadBrawlersPage] 앞 패치(${patchDate}) 통계 조회 실패: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/**
 * `/brawlers` 첫 데이터(모두 no-store: 나이는 CDN 시간만으로 정한다, next.config.ts). 브롤러 목록과 (패치 → 통계 · 앞 패치 통계)를 함께 부른다.
 * 앞 패치 통계 말고는 실패를 삼키지 않는다: 서버 GET 은 두 번 다시 시도한 뒤에도 실패하면 던져 오류 화면을 그린다. 성공한 빈 패치 목록만 '통계 준비 중'이다.
 */
export async function loadBrawlersPage(): Promise<BrawlersPageData> {
  const patchesAndStats = statsApi.patches(FRESH).then(async (res) => {
    const patches = res.content.map(toStatsPatch);
    const latest = patches[0]?.patchDate;
    if (latest === undefined) return { patches, stats: null, previousWinRates: null };
    const previous = previousPatchDate(patches, latest);
    const [dto, previousWinRates] = await Promise.all([
      statsApi.brawlerResult({ tierRange: DEFAULT_TIER_RANGE, patchDate: latest }, FRESH),
      previous === null ? null : loadPreviousWinRates(previous),
    ]);
    return { patches, stats: toBrawlerResultStats(dto), previousWinRates };
  });
  const [list, rest] = await Promise.all([brawlerApi.list(FRESH), patchesAndStats]);
  return { brawlers: list.content.map(toBrawler), ...rest, renderedAt: Date.now() };
}
