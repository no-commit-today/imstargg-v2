import { describe, expect, it } from "vitest";
import type { RotationEvent } from "./model";
import { rotationRefetchInterval } from "./queries";

const NOW = Date.parse("2026-12-05T23:12:00Z");
const MINUTE = 60_000;
/** 지금부터 `minutes` 뒤에 끝나는 이벤트. 종료 시각만 본다. */
const endsIn = (minutes: number) => ({ endTime: new Date(NOW + minutes * MINUTE).toISOString() }) as RotationEvent;

describe("rotationRefetchInterval", () => {
  it("가장 이른 종료 시각 바로 뒤다", () => {
    expect(rotationRefetchInterval([endsIn(300), endsIn(10), endsIn(60)], NOW)).toBe(10 * MINUTE + 2_000);
  });

  it("이미 끝난 이벤트가 목록에 남아 있으면 1분마다다", () => {
    expect(rotationRefetchInterval([endsIn(300), endsIn(-1)], NOW)).toBe(MINUTE);
    expect(rotationRefetchInterval([endsIn(0)], NOW)).toBe(MINUTE);
  });

  it("목록이 비었거나 아직 없으면 다시 받지 않는다", () => {
    expect(rotationRefetchInterval([], NOW)).toBe(false);
    expect(rotationRefetchInterval(undefined, NOW)).toBe(false);
  });

  it("타이머가 받는 가장 긴 지연을 넘지 않는다(넘으면 쉬지 않고 불린다)", () => {
    expect(rotationRefetchInterval([endsIn(60 * 24 * 60)], NOW)).toBe(2 ** 31 - 1);
  });
});
