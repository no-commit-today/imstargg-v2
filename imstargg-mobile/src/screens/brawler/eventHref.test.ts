import type { StatsPatch } from "@/domains/statistics/patch";
import { eventHref } from "./eventHref";

const PATCHES: StatsPatch[] = ["2026-11-11", "2026-11-03"].map((patchDate) => ({ patchDate, lastBattleAt: `${patchDate}T00:00:00Z` }));

test("고른 구간과 패치를 싣고, 기본 구간과 최신 패치는 뺀다", () => {
  expect(eventHref(15001222, { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, PATCHES)).toBe("/events/15001222");
  expect(eventHref(15001222, { tierRange: "RANKED_MYTHIC_PLUS", patchDate: "2026-11-11" }, PATCHES)).toBe("/events/15001222?tier=RANKED_MYTHIC_PLUS");
  expect(eventHref(15001222, { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-03" }, PATCHES)).toBe("/events/15001222?patch=2026-11-03");
  expect(eventHref(15001222, { tierRange: "TROPHY_1500_PLUS", patchDate: "2026-11-03" }, PATCHES)).toBe("/events/15001222?tier=TROPHY_1500_PLUS&patch=2026-11-03");
});
