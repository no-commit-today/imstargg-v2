import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStats } from "@/domains/statistics/model";
import { previousPatchDate, toPatchWinRates, winRateChanges } from "@/domains/statistics/winRateChange";

const brawler = (id: number): Brawler => ({
  id,
  name: `브롤러 ${id}`,
  rarity: "EPIC",
  role: "TANK",
  portraitImageUrl: null,
  pinImageUrl: null,
});
const row = (id: number, winRate: number, battleCount = 2000) => ({ brawler: brawler(id), winRate, battleCount });
const stats = (rows: { brawler: Brawler | null; winRate: number; battleCount: number }[]): BrawlerResultStats => ({
  totalBattleCount: 10000,
  items: rows.map((r) => ({ ...r, pickRate: 0.05, starPlayerRate: 0.1, tierScore: 50, tier: "A", banRate: null })),
});

describe("previousPatchDate", () => {
  const patches = ["2026-11-11", "2026-11-03", "2026-10-20"].map((patchDate) => ({ patchDate, lastBattleAt: "2026-12-05T23:50:26Z" }));

  it("목록(최신순)에서 바로 다음 항목이 앞 패치다", () => {
    expect(previousPatchDate(patches, "2026-11-11")).toBe("2026-11-03");
    expect(previousPatchDate(patches, "2026-11-03")).toBe("2026-10-20");
  });

  it("가장 오래된 패치 · 목록에 없는 패치 · 빈 목록이면 null", () => {
    expect(previousPatchDate(patches, "2026-10-20")).toBeNull();
    expect(previousPatchDate(patches, "2026-01-01")).toBeNull();
    expect(previousPatchDate([], "2026-11-11")).toBeNull();
  });
});

describe("toPatchWinRates", () => {
  it("브롤러마다 화면에 보이는 승률(%)만 남긴다: 전투 2,000회 미만 · 브롤러가 빠진 줄은 없다", () => {
    expect(toPatchWinRates(stats([row(1, 0.52996), row(2, 0.5, 1999), { brawler: null, winRate: 0.6, battleCount: 9000 }]))).toEqual({ 1: 53 });
  });
});

describe("winRateChanges", () => {
  it("오른 것은 많이 오른 순서, 내린 것은 많이 내린 순서로 나눈다", () => {
    const previous = toPatchWinRates(stats([row(1, 0.53), row(2, 0.509), row(3, 0.528), row(4, 0.521)]));
    const { up, down } = winRateChanges([row(1, 0.558), row(2, 0.478), row(3, 0.551), row(4, 0.496)], previous);
    expect(up).toEqual([
      { brawler: brawler(1), previous: 53, current: 55.8, diff: 2.8 },
      { brawler: brawler(3), previous: 52.8, current: 55.1, diff: 2.3 },
    ]);
    expect(down).toEqual([
      { brawler: brawler(2), previous: 50.9, current: 47.8, diff: -3.1 },
      { brawler: brawler(4), previous: 52.1, current: 49.6, diff: -2.5 },
    ]);
  });

  it("차이는 보이는 두 승률(소수 한 자리)의 차이다: 원래 값의 차이를 따로 반올림하지 않는다", () => {
    // 원래 값의 차이는 0.10%p 가 안 되지만 보이는 값은 53.0 → 53.1 이다.
    const { up } = winRateChanges([row(1, 0.53051)], toPatchWinRates(stats([row(1, 0.53049)])));
    expect(up.map((c) => [c.previous, c.current, c.diff])).toEqual([[53, 53.1, 0.1]]);
  });

  it("보이는 승률이 같으면 어느 쪽에도 넣지 않는다", () => {
    expect(winRateChanges([row(1, 0.5304)], toPatchWinRates(stats([row(1, 0.5296)])))).toEqual({ up: [], down: [] });
  });

  it("두 패치 모두 전투가 2,000회 이상인 브롤러만 견준다", () => {
    const previous = toPatchWinRates(stats([row(1, 0.5, 2000), row(2, 0.5, 1999), row(3, 0.5, 5000)]));
    const { up } = winRateChanges([row(1, 0.51, 2000), row(2, 0.6, 5000), row(3, 0.6, 1999), row(4, 0.7, 5000)], previous);
    expect(up.map((c) => c.brawler.id)).toEqual([1]);
  });

  it("넷까지만 두고, 차이가 같으면 받은 순서를 지킨다", () => {
    const ids = [1, 2, 3, 4, 5];
    const previous = toPatchWinRates(stats(ids.map((id) => row(id, 0.5))));
    const { up, down } = winRateChanges(ids.map((id) => row(id, id === 5 ? 0.52 : 0.51)), previous);
    expect(up.map((c) => c.brawler.id)).toEqual([5, 1, 2, 3]);
    expect(down).toEqual([]);
  });

  it("앞 패치가 없으면 둘 다 비어 있다", () => {
    expect(winRateChanges([row(1, 0.558)], null)).toEqual({ up: [], down: [] });
  });
});
