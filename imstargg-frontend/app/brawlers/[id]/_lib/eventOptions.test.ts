import { describe, expect, it } from "vitest";
import type { BattleEvent, BattleEventMode, RotationEvent } from "@/domains/event/model";
import { parseEventChoice, selectableEvents, toEventOptions } from "./eventOptions";

const mode = (id: number, name: string, resultType: BattleEventMode["resultType"]): BattleEventMode => ({
  id,
  name,
  iconImageUrl: null,
  resultType,
  colorKey: null,
});
const GEM = mode(1, "젬그랩", "RESULT");
const SOLO = mode(2, "솔로 쇼다운", "RANK");
const WIPEOUT = mode(3, "5대5 클린 아웃", null);
const event = (id: number, mapName: string, m: BattleEventMode | null): BattleEvent => ({ id, mode: m, mapName, mapImageUrl: null });
const rotating = (e: BattleEvent): RotationEvent => ({ event: e, startTime: "2026-12-08T00:00:00Z", endTime: "2026-12-09T00:00:00Z" });

describe("selectableEvents", () => {
  it("지금 열린 맵 → 경쟁전 맵 차례이고, 두 목록에 다 있으면 지금 열린 맵 쪽에만 둔다", () => {
    const rock = event(15000007, "암석 광산", GEM);
    const curve = event(15000115, "이중 곡선", GEM);
    const hot = event(15001383, "침몰한 항구", GEM);
    const list = selectableEvents([rotating(rock), rotating(hot)], [curve, rock]);
    expect(list.map((e) => e.id)).toEqual([15000007, 15001383, 15000115]);
  });

  it("결과형 모드만 둔다(순위형 · 통계를 모으지 않는 모드 · 모드 없음은 머리 지표가 없다)", () => {
    const list = selectableEvents(
      [rotating(event(1, "플라잉 판타지", SOLO)), rotating(event(2, "대형 전투 분지", WIPEOUT)), rotating(event(3, "모름", null))],
      [event(4, "이중 곡선", GEM)],
    );
    expect(list.map((e) => e.id)).toEqual([4]);
  });
});

describe("toEventOptions", () => {
  it("'모든 이벤트'(값 \"\") 뒤에 '모드 · 맵' 글자", () => {
    expect(toEventOptions([event(15000007, "암석 광산", GEM)])).toEqual([
      { value: "", label: "모든 이벤트" },
      { value: "15000007", label: "젬그랩 · 암석 광산" },
    ]);
  });

  it("모드 그림을 글자 앞에 둔다. 모드나 그림이 없으면 글자만", () => {
    const icon = "https://cdn.example/gem.png";
    const options = toEventOptions([
      event(15000007, "암석 광산", { ...GEM, iconImageUrl: icon }),
      event(15000008, "그림 없음", GEM),
      event(15000009, "모드 없음", null),
    ]);
    expect(options.map((o) => o.iconUrl)).toEqual([undefined, icon, undefined, undefined]);
  });
});

describe("parseEventChoice", () => {
  const events = [event(15000007, "암석 광산", GEM)];
  it("목록에 있는 id 만 그 이벤트이고, 없거나 지난 이벤트는 모든 이벤트(null)", () => {
    expect(parseEventChoice(events, 15000007)).toBe(15000007);
    expect(parseEventChoice(events, 15000999)).toBeNull();
    expect(parseEventChoice(events, null)).toBeNull();
    expect(parseEventChoice(events, undefined)).toBeNull();
  });
});
