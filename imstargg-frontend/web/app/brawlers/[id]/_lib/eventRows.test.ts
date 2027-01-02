import { describe, expect, it } from "vitest";
import type { BattleEvent } from "@/domains/event/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { eventHref, toEventRowView } from "./eventRows";

const event = (id: number, mapName: string): BattleEvent => ({
  id,
  mode: { id: 1, name: "젬그랩", iconImageUrl: "https://cdn.test/mode/1.webp", resultType: "RESULT", colorKey: "gem-grab" },
  mapName,
  mapImageUrl: null,
});

describe("eventHref", () => {
  const PATCHES: StatsPatch[] = [
    { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
    { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
  ];
  it("고른 티어 구간과 패치를 싣고, 기본값은 뺀다", () => {
    expect(eventHref(7, { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }, PATCHES)).toBe("/events/7");
    expect(eventHref(7, { tierRange: "RANKED_MYTHIC_PLUS", patchDate: "2026-11-11" }, PATCHES)).toBe("/events/7?tier=RANKED_MYTHIC_PLUS");
    expect(eventHref(7, { tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-03" }, PATCHES)).toBe("/events/7?patch=2026-11-03");
    expect(eventHref(7, { tierRange: "RANKED_MASTERS_PLUS", patchDate: "2026-11-03" }, PATCHES)).toBe("/events/7?tier=RANKED_MASTERS_PLUS&patch=2026-11-03");
  });
});

describe("toEventRowView", () => {
  it("맵 이름 · 모드 · 승률 · 전체 대비 · 전투 수 글자", () => {
    expect(toEventRowView({ event: event(1, "캐빈 피버"), endTime: null, winRate: 0.4972, diff: 3.5, battleCount: 49411 })).toEqual({
      id: 1,
      mapName: "캐빈 피버",
      modeName: "젬그랩",
      mode: "gem-grab",
      modeIconUrl: "https://cdn.test/mode/1.webp",
      endTime: null,
      winRate: "49.7%",
      diff: "+3.5%p",
      battles: "49,411",
    });
  });
});
