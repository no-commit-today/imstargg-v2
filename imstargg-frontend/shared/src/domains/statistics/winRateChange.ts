import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { formatPercent } from "@/lib/format";

/** 승률을 견주는 전투 수 하한. 두 패치 모두 이만큼 있는 브롤러만 견준다. */
const MIN_BATTLES = 2000;

/** 브롤러 id → 그 패치에서 화면에 보이는 승률(%, 소수 한 자리). 전투가 하한보다 적은 브롤러는 없다. */
export type PatchWinRates = Readonly<Partial<Record<number, number>>>;

/** 한 브롤러의 앞 패치 → 지금 승률(%)과 그 차이(%p). 셋 다 소수 한 자리다. */
export interface WinRateChange {
  brawler: Brawler;
  previous: number;
  current: number;
  diff: number;
}

/** 표에 보이는 승률 글자의 숫자. 견주는 값을 여기서 읽어야 카드의 '53.0% → 55.8%' 와 '+2.8%p' 가 어긋나지 않는다. */
function shownWinRate(winRate: number): number {
  return parseFloat(formatPercent(winRate));
}

/** 바로 앞 패치(목록은 최신순). 가장 오래된 패치거나 목록에 없으면 null. */
export function previousPatchDate(patches: readonly StatsPatch[], patchDate: string): string | null {
  const index = patches.findIndex((p) => p.patchDate === patchDate);
  return index === -1 ? null : (patches[index + 1]?.patchDate ?? null);
}

/** 1인 통계에서 견줄 승률만 남긴다. 서버가 앞 패치 통계를 통째로 넘기지 않게 한다. */
export function toPatchWinRates(stats: BrawlerResultStats): PatchWinRates {
  const winRates: Partial<Record<number, number>> = {};
  for (const { brawler, battleCount, winRate } of stats.items) {
    if (brawler !== null && battleCount >= MIN_BATTLES) winRates[brawler.id] = shownWinRate(winRate);
  }
  return winRates;
}

/** 앞 패치보다 승률이 오른 · 내린 브롤러를 차이가 큰 것부터 `count` 까지. 보이는 승률이 같으면 어느 쪽에도 없다. */
export function winRateChanges(
  rows: readonly { brawler: Brawler; battleCount: number; winRate: number }[],
  previous: PatchWinRates | null,
  count = 4,
): { up: WinRateChange[]; down: WinRateChange[] } {
  const changes: WinRateChange[] = [];
  for (const { brawler, battleCount, winRate } of rows) {
    const before = previous?.[brawler.id];
    if (before === undefined || battleCount < MIN_BATTLES) continue;
    const current = shownWinRate(winRate);
    changes.push({ brawler, previous: before, current, diff: Math.round((current - before) * 10) / 10 });
  }
  return {
    up: changes.filter((c) => c.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, count),
    down: changes.filter((c) => c.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, count),
  };
}
