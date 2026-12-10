import { describe, it, expect } from "vitest";
import {
  toBattleEvent,
  toBattleEventMode,
  toRotationEvent,
} from "@/domains/event/model";
import type { BattleEventModeResponse, BattleEventResponse, RotationBattleEventResponse } from "@/domains/event/dto";

const dtoMode = (overrides: Partial<BattleEventModeResponse> = {}): BattleEventModeResponse => ({
  id: 14000000,
  name: { ko: "젬 그랩", en: "Gem Grab" },
  iconImageUrl: "https://cdn/gem.png",
  resultType: "RESULT",
  colorKey: "gem-grab",
  ...overrides,
});

const dtoEvent = (overrides: Partial<BattleEventResponse> = {}): BattleEventResponse => ({
  id: 15000001,
  mode: dtoMode(),
  mapName: { ko: "광산 분쟁", en: "Hard Rock Mine" },
  brawlStarsMapName: "Hard Rock Mine",
  mapImageUrl: "https://cdn/hard-rock-mine.webp",
  ...overrides,
});

describe("toBattleEventMode", () => {
  it("flattens MessagesResponse name to ko-first", () => {
    const result = toBattleEventMode(dtoMode());
    expect(result).toEqual({
      id: 14000000,
      name: "젬 그랩",
      iconImageUrl: "https://cdn/gem.png",
      resultType: "RESULT",
      colorKey: "gem-grab",
    });
  });

  it("색을 정하지 않은 모드(colorKey null) · 모르는 키는 colorKey 를 null 로 매핑한다", () => {
    expect(toBattleEventMode(dtoMode({ colorKey: null })).colorKey).toBeNull();
    expect(toBattleEventMode(dtoMode({ colorKey: "basketball" })).colorKey).toBeNull();
  });

  it("통계를 모으지 않는 모드(resultType null)는 resultType 을 null 로 매핑한다", () => {
    const result = toBattleEventMode(dtoMode({ resultType: null }));
    expect(result.resultType).toBeNull();
  });

  it("resultType 이 응답에 없으면(undefined) null 로 정규화한다", () => {
    // 타입상 undefined 는 올 수 없지만 필드가 빠진 응답도 "통계 미지원" 으로 읽어야 한다
    const dto = dtoMode();
    delete (dto as { resultType?: unknown }).resultType;
    const result = toBattleEventMode(dto);
    expect(result.resultType).toBeNull();
  });

  it("preserves null iconImageUrl", () => {
    const result = toBattleEventMode(dtoMode({ iconImageUrl: null }));
    expect(result.iconImageUrl).toBeNull();
  });

  it("falls back to en when ko missing", () => {
    const result = toBattleEventMode(dtoMode({ name: { en: "Gem Grab" } }));
    expect(result.name).toBe("Gem Grab");
  });
});

describe("toBattleEvent", () => {
  it("flattens mapName and maps mode", () => {
    const result = toBattleEvent(dtoEvent());
    expect(result.id).toBe(15000001);
    expect(result.mapName).toBe("광산 분쟁");
    expect(result.mode?.name).toBe("젬 그랩");
  });

  it("preserves null mode", () => {
    const result = toBattleEvent(dtoEvent({ mode: null }));
    expect(result.mode).toBeNull();
  });

  it("mapImageUrl 을 그대로 옮긴다", () => {
    expect(toBattleEvent(dtoEvent({ mapImageUrl: "m" })).mapImageUrl).toBe("m");
  });

  it("mapImageUrl 이 null 이거나 응답에 없으면 null 이다", () => {
    expect(toBattleEvent(dtoEvent({ mapImageUrl: null })).mapImageUrl).toBeNull();
    const dto = dtoEvent();
    delete (dto as { mapImageUrl?: unknown }).mapImageUrl;
    expect(toBattleEvent(dto).mapImageUrl).toBeNull();
  });

  it("mapName 메시지가 비면 원본 맵 이름을 쓴다", () => {
    const result = toBattleEvent(dtoEvent({ mapName: {} }));
    expect(result.mapName).toBe("Hard Rock Mine");
  });

  it("returns (unknown) when mapName messages and brawlStarsMapName are both empty", () => {
    const result = toBattleEvent(dtoEvent({ mapName: {}, brawlStarsMapName: null }));
    expect(result.mapName).toBe("(unknown)");
  });

  it("원본 맵 이름 필드가 없는 응답(백엔드 배포 전)도 (unknown) 으로 읽는다", () => {
    const dto = dtoEvent({ mapName: {} });
    delete (dto as { brawlStarsMapName?: unknown }).brawlStarsMapName;
    const result = toBattleEvent(dto);
    expect(result.mapName).toBe("(unknown)");
  });
});

describe("toRotationEvent", () => {
  it("preserves ISO startTime/endTime and maps inner event", () => {
    const dto: RotationBattleEventResponse = {
      event: dtoEvent(),
      startTime: "2026-04-28T00:00:00Z",
      endTime: "2026-04-29T00:00:00Z",
    };
    const result = toRotationEvent(dto);
    expect(result.startTime).toBe("2026-04-28T00:00:00Z");
    expect(result.endTime).toBe("2026-04-29T00:00:00Z");
    expect(result.event.mapName).toBe("광산 분쟁");
  });
});
