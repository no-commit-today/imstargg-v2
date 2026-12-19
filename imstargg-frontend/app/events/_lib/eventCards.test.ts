import { describe, expect, it } from "vitest";
import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import { nextRefreshTarget, remainingLabel, rotationCards, toEventCard } from "./eventCards";
import type { EventModeKey } from "@/domains/event/modeKey";

/** 시안의 남은 시간 기준 시각(결정 기록 `design-mockups/project/docs/DECISIONS.md` 15장, 한국 12-06 08:12). */
const NOW = Date.parse("2026-12-05T23:12:00Z");

const COLOR: Partial<Record<number, EventModeKey>> = { 0: "gem-grab", 3: "bounty", 5: "brawl-ball", 31: "clean-out", 35: "knockout" };
const ev = (id: number, map: string, modeId: number | null, modeName = "모드"): BattleEvent => ({
  id,
  mode: modeId === null ? null : { id: modeId, name: modeName, iconImageUrl: `https://cdn.test/mode/${modeId}.webp`, resultType: "RESULT", colorKey: COLOR[modeId] ?? null },
  mapName: map,
  mapImageUrl: `https://cdn.test/map/${id}.webp`,
});
const rot = (event: BattleEvent, endTime: string): RotationEvent => ({ event, startTime: "2026-12-05T00:00:00Z", endTime });

describe("remainingLabel", () => {
  it("큰 단위 하나 + '남음'(EventCard 규칙)", () => {
    expect(remainingLabel("2026-12-06T08:00:00Z", NOW)).toBe("8시간 남음");
    expect(remainingLabel("2026-12-06T00:00:00Z", NOW)).toBe("48분 남음");
    expect(remainingLabel("2026-12-08T00:00:00Z", NOW)).toBe("2일 남음");
    expect(remainingLabel(new Date(NOW + 30_000).toISOString(), NOW)).toBe("1분 미만 남음");
  });

  it("끝났으면 칩을 두지 않는다(null) — '종료 남음' 이 나오지 않게", () => {
    expect(remainingLabel("2026-12-05T23:12:00Z", NOW)).toBeNull();
    expect(remainingLabel("2026-12-05T20:00:00Z", NOW)).toBeNull();
  });
});

describe("toEventCard", () => {
  it("모드 색 키 · 모드 이름 · 그림 · 맵 이름 · 상세 주소", () => {
    expect(toEventCard(ev(15000920, "대형 전투 분지", 31, "5대5 클린 아웃"), "12시간 남음")).toEqual({
      id: 15000920,
      href: "/events/15000920",
      mode: "clean-out",
      modeName: "5대5 클린 아웃",
      modeIconUrl: "https://cdn.test/mode/31.webp",
      mapName: "대형 전투 분지",
      mapImageUrl: "https://cdn.test/map/15000920.webp",
      remaining: "12시간 남음",
    });
  });

  it("색을 정하지 않은 모드는 키가 null(회색 띠), 경쟁전 맵은 칩이 없다", () => {
    const card = toEventCard(ev(15000387, "역전", 22, "바스켓 브롤"));
    expect(card.mode).toBeNull();
    expect(card.remaining).toBeNull();
  });

  it("모드가 없는 이벤트는 '이벤트' 글자 · 그림 없음", () => {
    const card = toEventCard(ev(1, "맵", null));
    expect([card.mode, card.modeName, card.modeIconUrl]).toEqual([null, "이벤트", null]);
  });
});

describe("rotationCards", () => {
  it("끝나는 순서(같으면 받은 순서)로 놓고 남은 시간 칩을 단다. 서버가 그릴 때 이미 끝난 이벤트는 칩 없이 맨 뒤다", () => {
    const cards = rotationCards(
      [
        rot(ev(15001330, "인기 급증", 5), "2026-12-06T08:00:00Z"),
        rot(ev(15000007, "암석 광산", 0), "2026-12-06T00:00:00Z"),
        rot(ev(15001102, "수천 걸음의 여정", 35), "2026-12-06T00:00:00Z"),
        rot(ev(15000001, "끝난 맵", 3), "2026-12-05T20:00:00Z"),
      ],
      { now: NOW, renderedAt: NOW },
    );
    expect(cards.map((c) => [c.mapName, c.remaining])).toEqual([
      ["암석 광산", "48분 남음"],
      ["수천 걸음의 여정", "48분 남음"],
      ["인기 급증", "8시간 남음"],
      ["끝난 맵", null],
    ]);
  });

  it("보는 동안 끝난 이벤트는 칩만 빠지고 자리는 그대로다(카드가 움직이지 않는다)", () => {
    const rotation = [rot(ev(1, "먼저 끝남", 0), "2026-12-06T00:00:00Z"), rot(ev(2, "나중에 끝남", 5), "2026-12-06T08:00:00Z")];
    const order = (now: number) => rotationCards(rotation, { now, renderedAt: NOW }).map((c) => [c.mapName, c.remaining]);
    expect(order(NOW)).toEqual([["먼저 끝남", "48분 남음"], ["나중에 끝남", "8시간 남음"]]);
    expect(order(Date.parse("2026-12-06T00:30:00Z"))).toEqual([["먼저 끝남", null], ["나중에 끝남", "7시간 남음"]]);
  });
});

describe("nextRefreshTarget", () => {
  const A = Date.parse("2026-12-06T00:00:00Z");
  const B = Date.parse("2026-12-06T08:00:00Z");
  const rotation = [rot(ev(1, "a", 0), "2026-12-06T08:00:00Z"), rot(ev(2, "b", 0), "2026-12-06T00:00:00Z")];

  it("아직 부르지 않았으면 가장 이른 종료 시각(이미 지났어도 한 번), 로테이션이 비면 null", () => {
    expect(nextRefreshTarget(rotation, null, NOW)).toBe(A);
    expect(nextRefreshTarget(rotation, null, B + 1)).toBe(A);
    expect(nextRefreshTarget([], null, NOW)).toBeNull();
  });

  it("한 번 부른 뒤로는 그보다 늦고 아직 지나지 않은 종료 시각 — 다시 받은 값이 그대로여도 다음 종료에 다시 받는다", () => {
    expect(nextRefreshTarget(rotation, A, A + 2_000)).toBe(B);
  });

  it("부른 종료 시각과 같거나 이미 지난 종료 시각은 다시 고르지 않는다(고리 없음)", () => {
    expect(nextRefreshTarget(rotation, B, B + 2_000)).toBeNull();
    // 모두 끝난 옛 목록: 한 번 부른 뒤 남은 종료 시각이 모두 지났으면 더 부르지 않는다.
    expect(nextRefreshTarget(rotation, A, B + 60_000)).toBeNull();
  });
});
