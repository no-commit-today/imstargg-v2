import { describe, expect, it } from "vitest";
import type { RotationEvent } from "@/domains/event/model";
import { rotationCards } from "../events/_lib/eventCards";
import { soonestEvents } from "./homeStrips";

const NOW = Date.parse("2026-12-23T09:00:00Z");
const MIN = 60_000;

const rot = (id: number, endsIn: number): RotationEvent => ({
  event: { id, mode: null, mapName: `맵 ${id}`, mapImageUrl: null },
  startTime: new Date(NOW - 24 * 60 * MIN).toISOString(),
  endTime: new Date(NOW + endsIn).toISOString(),
});

describe("soonestEvents", () => {
  const rotation = [rot(1, 500 * MIN), rot(2, -MIN), rot(3, 48 * MIN), rot(4, 48 * MIN), rot(5, 900 * MIN), rot(6, 240 * MIN)];

  it("모든 이벤트를 곧 끝나는 순서로 둔다(같으면 받은 순서). 이미 끝난 것은 뒤로 간다", () => {
    expect(soonestEvents(rotation, NOW).map((r) => r.event.id)).toEqual([3, 4, 6, 1, 5, 2]);
  });

  it("이벤트 목록 화면과 같은 차례다", () => {
    const list = rotationCards(rotation, { now: NOW, renderedAt: NOW });
    expect(soonestEvents(rotation, NOW).map((r) => r.event.id)).toEqual(list.map((c) => c.id));
  });
});
