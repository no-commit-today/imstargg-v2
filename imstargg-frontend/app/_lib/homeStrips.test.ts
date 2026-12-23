import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { RotationEvent } from "@/domains/event/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import type { StatsTier } from "@/domains/statistics/tier";
import { DEFAULT_BRAWLER_SORT, joinBrawlerRows, sortBrawlerRows } from "../brawlers/_lib/brawlerRows";
import { rotationCards } from "../events/_lib/eventCards";
import { soonestEvents, topBrawlers } from "./homeStrips";

const NOW = Date.parse("2026-12-23T09:00:00Z");
const MIN = 60_000;

const rot = (id: number, endsIn: number): RotationEvent => ({
  event: { id, mode: null, mapName: `맵 ${id}`, mapImageUrl: null },
  startTime: new Date(NOW - 24 * 60 * MIN).toISOString(),
  endTime: new Date(NOW + endsIn).toISOString(),
});

const brawler = (id: number, name = `브롤러 ${id}`): Brawler => ({
  id,
  name,
  rarity: "RARE",
  role: "TANK",
  portraitImageUrl: null,
  pinImageUrl: null,
});
const item = (id: number, tier: StatsTier | null, tierScore: number): BrawlerResultStatsItem => ({
  brawler: brawler(id),
  battleCount: 1000,
  pickRate: 0.1,
  winRate: 0.5,
  starPlayerRate: 0.1,
  tierScore,
  tier,
  banRate: null,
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

describe("topBrawlers", () => {
  const items = [
    item(1, "B", 40),
    item(2, null, 99),
    item(3, "S", 90),
    { ...item(4, "S", 95), brawler: null },
    item(5, "A", 70),
    item(6, "A", 70),
    item(7, "S", 91),
    item(8, "C", 20),
    item(9, "D", 5),
  ];
  const brawlers = [3, 1, 5, 6, 7, 8, 9].map((id) => brawler(id));

  it("티어 순서의 앞 여섯이고, 티어가 없는 줄과 브롤러가 빠진 줄은 뺀다", () => {
    expect(topBrawlers(brawlers, items).map((t) => [t.brawler.id, t.tier])).toEqual([
      [7, "S"],
      [3, "S"],
      [5, "A"],
      [6, "A"],
      [1, "B"],
      [8, "C"],
    ]);
  });

  it("브롤러는 목록의 값을 쓰고, 목록에 아직 없으면 통계에 실린 값을 쓴다", () => {
    const [first, second] = topBrawlers([brawler(7, "목록 이름")], [item(7, "S", 91), item(3, "S", 90)]);
    expect([first.brawler.name, second.brawler.name]).toEqual(["목록 이름", "브롤러 3"]);
  });

  it("브롤러 목록 화면을 처음 열었을 때의 앞 여섯과 같다", () => {
    const list = sortBrawlerRows(joinBrawlerRows(brawlers, items), DEFAULT_BRAWLER_SORT);
    expect(topBrawlers(brawlers, items).map((t) => t.brawler.id)).toEqual(list.slice(0, 6).map((r) => r.brawler.id));
  });
});
