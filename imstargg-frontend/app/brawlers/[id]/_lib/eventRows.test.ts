import { describe, expect, it } from "vitest";
import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import type { EventResultStatsItem } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { bestEvents, eventHref, fromRanked, fromRotation, toEventRowView, type PlayableEvent } from "./eventRows";

const event = (id: number, mapName = `맵 ${id}`): BattleEvent => ({
  id,
  mode: { id: 1, name: "젬그랩", iconImageUrl: "https://cdn.test/mode/1.webp", resultType: "RESULT", colorKey: "gem-grab" },
  mapName,
  mapImageUrl: null,
});
const events = (...ids: number[]): PlayableEvent[] => fromRanked(ids.map((id) => event(id)));
const stat = (eventId: number, winRate: number, battleCount = 1000): EventResultStatsItem => ({ eventId, winRate, battleCount });
const ids = (result: ReturnType<typeof bestEvents>) => (result.type === "rows" ? result.rows.map((r) => r.event.id) : result.type);

describe("bestEvents", () => {
  it("모든 이벤트 승률보다 높은 이벤트만 차이가 큰 순으로 둔다", () => {
    const result = bestEvents(events(1, 2, 3), [stat(1, 0.51), stat(2, 0.45), stat(3, 0.55)], 0.5);
    expect(result).toEqual({
      type: "rows",
      rows: [
        { event: event(3), endTime: null, winRate: 0.55, diff: 5, battleCount: 1000 },
        { event: event(1), endTime: null, winRate: 0.51, diff: 1, battleCount: 1000 },
      ],
    });
  });

  it("보이는 승률로 0.1%p 부터다: 0.0%p 는 빠진다", () => {
    expect(ids(bestEvents(events(1, 2), [stat(1, 0.5004), stat(2, 0.5006)], 0.5))).toEqual([2]);
  });

  it("차이가 같으면 전투가 많은 쪽이 앞이다", () => {
    expect(ids(bestEvents(events(1, 2, 3), [stat(1, 0.55, 300), stat(2, 0.55, 900), stat(3, 0.55, 600)], 0.5))).toEqual([2, 3, 1]);
  });

  it("다섯까지다", () => {
    const stats = [1, 2, 3, 4, 5, 6].map((id) => stat(id, 0.5 + id / 100));
    expect(ids(bestEvents(events(1, 2, 3, 4, 5, 6), stats, 0.5))).toEqual([6, 5, 4, 3, 2]);
  });

  it("지금 할 수 없는 이벤트의 통계는 넣지 않고, 통계가 없는 이벤트(쇼다운 · 미지원 모드)도 넣지 않는다", () => {
    expect(ids(bestEvents(events(1, 2), [stat(1, 0.55), stat(9, 0.9)], 0.5))).toEqual([1]);
  });

  it("할 수 있는 이벤트의 통계가 하나도 없으면 데이터 부족이다", () => {
    expect(ids(bestEvents(events(1, 2), [stat(9, 0.9)], 0.5))).toBe("insufficient");
    expect(ids(bestEvents([], [stat(1, 0.9)], 0.5))).toBe("insufficient");
    // 1인 통계에 이 브롤러의 줄이 없다
    expect(ids(bestEvents(events(1), [stat(1, 0.9)], null))).toBe("insufficient");
  });

  it("통계는 있는데 평소보다 나은 이벤트가 없으면 데이터 부족이 아니다", () => {
    expect(ids(bestEvents(events(1, 2), [stat(1, 0.5), stat(2, 0.4)], 0.5))).toBe("none");
  });
});

describe("fromRotation", () => {
  it("종료 시각을 함께 둔다", () => {
    const rotation: RotationEvent[] = [{ event: event(1), startTime: "2026-12-05T00:00:00Z", endTime: "2026-12-06T08:00:00Z" }];
    expect(fromRotation(rotation)).toEqual([{ event: event(1), endTime: "2026-12-06T08:00:00Z" }]);
  });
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
