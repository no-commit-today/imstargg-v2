import type { Brawler } from "@/domains/brawler/model";
import type { RotationEvent } from "@/domains/event/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import { compareBrawlerTier } from "@/domains/statistics/sort";
import type { StatsTier } from "@/domains/statistics/tier";

/*
 * 홈의 두 묶음에 놓을 이벤트와 브롤러. 이벤트 목록 · 브롤러 목록을 처음 열었을 때와 같은 순서여야 한다(DS README HomeStrip).
 * 다른 주소의 `_lib` 는 부르지 않으므로 계산을 짧게 되풀이하고, 두 화면과 같은 순서인지는 homeStrips.test.ts 가 지킨다.
 */

/** 744 미만은 앞 셋만 보인다(CSS). */
const TOP_BRAWLER_COUNT = 6;

export interface TopBrawler {
  brawler: Brawler;
  tier: StatsTier;
  winRate: number;
}

/** 모든 이벤트를 곧 끝나는 순서로. 서버가 그릴 때 이미 끝난 것은 뒤로 보낸다. */
export function soonestEvents(rotation: readonly RotationEvent[], renderedAt: number): RotationEvent[] {
  const ended = (r: RotationEvent) => Number(Date.parse(r.endTime) <= renderedAt);
  return [...rotation].sort((a, b) => ended(a) - ended(b) || Date.parse(a.endTime) - Date.parse(b.endTime));
}

/** 티어 순서의 앞 여섯. 티어가 없는 줄(표본 부족)과 브롤러가 빠진 줄은 뺀다. */
export function topBrawlers(brawlers: readonly Brawler[], items: readonly BrawlerResultStatsItem[]): TopBrawler[] {
  const byId = new Map(brawlers.map((b) => [b.id, b]));
  return [...items]
    .sort((a, b) => compareBrawlerTier(a, b, -1))
    .flatMap(({ brawler, tier, winRate }) =>
      brawler === null || tier === null ? [] : [{ brawler: byId.get(brawler.id) ?? brawler, tier, winRate }],
    )
    .slice(0, TOP_BRAWLER_COUNT);
}
