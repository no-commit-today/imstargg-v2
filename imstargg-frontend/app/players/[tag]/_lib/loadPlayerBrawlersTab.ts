import { seasonApi } from "@/domains/season/api";
import { playerSeasonStats } from "@/domains/statistics/api";
import { toPlayerSeasonStats, type PlayerSeasonStats } from "@/domains/statistics/player";
import { CACHE_SECONDS } from "@/lib/cache";
import { isNotFound } from "@/lib/http/errors";

export interface PlayerBrawlersTabData {
  /** 브롤 패스 시즌 번호(트로피전), 최신이 앞. */
  brawlPassSeasons: number[];
  /** 경쟁전 시즌 id, 최신이 앞. */
  rankedSeasons: number[];
  /**
   * 기본 조건(트로피전 · 최신 브롤 패스 시즌)의 통계. 클라이언트의 `statsQueries.playerSeasonStats(tag, "trophy", season)`
   * 과 같은 키 · 같은 모양이라 initialData 로 넘긴다. 시즌이 없으면 null.
   */
  stats: { season: number; value: PlayerSeasonStats } | null;
}

const EMPTY: PlayerSeasonStats = { totalBattleCount: 0, items: [] };

/**
 * 브롤러 탭의 첫 데이터: 시즌 목록 → 시즌 통계 두 단계(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). 시즌 목록은 기준정보(1시간), 통계는 60초.
 * 경쟁전 시즌 목록도 함께 받아 유형을 바꿀 때 셀렉트가 바로 선다. 통계 404 는 빈 통계, 그 밖의 실패는 던진다.
 */
export async function loadPlayerBrawlersTab(tag: string): Promise<PlayerBrawlersTabData> {
  const hour = { next: { revalidate: CACHE_SECONDS.HOUR } };
  const brawlPass = seasonApi.brawlPass(hour).then((r) => r.content.map((s) => s.number).reverse());
  const [brawlPassSeasons, rankedSeasons, stats] = await Promise.all([
    brawlPass,
    seasonApi.ranked(hour).then((r) => r.content.map((s) => s.id).reverse()),
    brawlPass.then(async (seasons) => {
      const season = seasons[0];
      if (season === undefined) return null;
      try {
        const dto = await playerSeasonStats(tag, "trophy", season, { next: { revalidate: CACHE_SECONDS.SHORT } });
        return { season, value: toPlayerSeasonStats(dto) };
      } catch (e) {
        if (isNotFound(e)) return { season, value: EMPTY };
        throw e;
      }
    }),
  ]);
  return { brawlPassSeasons, rankedSeasons, stats };
}
