import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import type { PlayerBrawler } from "@/domains/player/model";
import type { PlayerBrawlerStatsItem } from "@/domains/statistics/player";
import {
  DEFAULT_OWNED_SORT,
  filterOwnedRows,
  joinOwnedWithSeason,
  roleCells,
  sortOwnedRows,
  type OwnedRow,
} from "./joinOwnedWithSeason";

function brawler(id: number, name: string, role: BrawlerRole = "TANK", rarity: BrawlerRarity = "EPIC"): Brawler {
  return { id, name, rarity, role, portraitImageUrl: null, pinImageUrl: null };
}

function owned(b: Brawler | null, o: Partial<PlayerBrawler> = {}): PlayerBrawler {
  return {
    brawler: b,
    power: 11,
    rank: 20,
    trophies: 800,
    highestTrophies: 900,
    prestigeLevel: 0,
    gadgets: [],
    gears: [],
    starPowers: [],
    hyperCharge: null,
    buffies: null,
    ...o,
  };
}

function stat(b: Brawler | null, games: number, w: number, l: number, d = 0): PlayerBrawlerStatsItem {
  return { brawler: b, totalBattleCount: games, victoryCount: w, defeatCount: l, drawCount: d, winRate: games ? w / games : 0 };
}

const COLT = brawler(16000001, "콜트", "DAMAGE_DEALER", "RARE");
const PAM = brawler(16000016, "팸", "SUPPORT");
const BULL = brawler(16000002, "불", "TANK", "RARE");
const FRANK = brawler(16000020, "프랭크", "TANK");
const EMZ = brawler(16000030, "엠즈", "CONTROLLER");

const OWNED = [
  owned(BULL, { trophies: 918, power: 10 }),
  owned(COLT, { trophies: 1248, power: 11 }),
  owned(PAM, { trophies: 1104, power: 9 }),
  owned(FRANK, { trophies: 840, power: 11 }),
  owned(EMZ, { trophies: 752, power: 10 }),
  owned(null),
];
const STATS = [stat(COLT, 142, 88, 52, 2), stat(PAM, 81, 47, 33, 1), stat(EMZ, 81, 40, 41), stat(brawler(16000099, "미보유"), 9, 9, 0)];

describe("joinOwnedWithSeason", () => {
  it("보유 브롤러마다 그 시즌 통계를 브롤러 id 로 잇는다(없으면 0전투), 브롤러가 빠진 줄은 뺀다", () => {
    const rows = joinOwnedWithSeason(OWNED, STATS);
    expect(rows.map((r) => [r.brawler.name, r.battles, r.victories, r.defeats, r.draws, r.winRate])).toEqual([
      ["불", 0, 0, 0, 0, null],
      ["콜트", 142, 88, 52, 2, 88 / 142],
      ["팸", 81, 47, 33, 1, 47 / 81],
      ["프랭크", 0, 0, 0, 0, null],
      ["엠즈", 81, 40, 41, 0, 40 / 81],
    ]);
  });

  it("통계가 없으면(받는 중 · 실패) 모든 줄이 통계 없음", () => {
    const rows = joinOwnedWithSeason(OWNED, null);
    expect(rows.every((r) => r.battles === 0 && r.winRate === null)).toBe(true);
  });
});

describe("roleCells", () => {
  it("전체 + 역할 일곱(디자인 시스템 차례): 전투 합, 승률 = 승 합 ÷ 전투 합", () => {
    const cells = roleCells(joinOwnedWithSeason(OWNED, STATS));
    expect(cells.map((c) => [c.value, c.name, c.battles, c.winRate])).toEqual([
      ["", "전체", 304, "57.6%"],
      ["TANK", "탱커", 0, null],
      ["DAMAGE_DEALER", "대미지 딜러", 142, "62.0%"],
      ["ASSASSIN", "어쌔신", 0, null],
      ["MARKSMAN", "저격수", 0, null],
      ["ARTILLERY", "투척수", 0, null],
      ["CONTROLLER", "컨트롤러", 81, "49.4%"],
      ["SUPPORT", "서포터", 81, "58.0%"],
    ]);
    expect(cells[0].iconUrl).toBeNull();
    // 744 미만의 접힌 줄에서만 '전체 역할' 이다. 다른 역할은 이름 그대로다.
    expect(cells.map((c) => c.lineName).filter(Boolean)).toEqual(["전체 역할"]);
    expect(cells[1].iconUrl).toBe("/assets/icon_class_tank.svg");
  });
});

describe("filterOwnedRows", () => {
  const rows = joinOwnedWithSeason(OWNED, STATS);
  it("역할 · 이름(대소문자 무시, 앞뒤 공백 무시)으로 거른다", () => {
    expect(filterOwnedRows(rows, { role: "TANK", query: "" }).map((r) => r.brawler.name)).toEqual(["불", "프랭크"]);
    expect(filterOwnedRows(rows, { role: null, query: " 콜 " }).map((r) => r.brawler.name)).toEqual(["콜트"]);
    expect(filterOwnedRows(rows, { role: null, query: "" })).toHaveLength(5);
  });
});

describe("sortOwnedRows", () => {
  const rows = joinOwnedWithSeason(OWNED, STATS);
  const names = (list: OwnedRow[]) => list.map((r) => r.brawler.name);

  it("기본은 전투 많은 순, 같으면 트로피 높은 순. 전투 0 인 줄은 늘 끝(그 안에서도 같은 규칙)", () => {
    expect(DEFAULT_OWNED_SORT).toEqual({ key: "battles", order: "descending" });
    expect(names(sortOwnedRows(rows, DEFAULT_OWNED_SORT))).toEqual(["콜트", "팸", "엠즈", "불", "프랭크"]);
  });

  it("오름차순이어도 전투 0 인 줄은 끝", () => {
    expect(names(sortOwnedRows(rows, { key: "battles", order: "ascending" }))).toEqual(["엠즈", "팸", "콜트", "프랭크", "불"]);
  });

  it("승률 · 트로피 · 파워 · 희귀도 · 이름 · 최신순(브롤러 id 내림차순)", () => {
    expect(names(sortOwnedRows(rows, { key: "winRate", order: "descending" }))).toEqual(["콜트", "팸", "엠즈", "불", "프랭크"]);
    expect(names(sortOwnedRows(rows, { key: "trophies", order: "descending" }))).toEqual(["콜트", "팸", "엠즈", "불", "프랭크"]);
    expect(names(sortOwnedRows(rows, { key: "power", order: "descending" }))).toEqual(["콜트", "엠즈", "팸", "프랭크", "불"]);
    expect(names(sortOwnedRows(rows, { key: "rarity", order: "descending" }))).toEqual(["팸", "엠즈", "콜트", "프랭크", "불"]);
    expect(names(sortOwnedRows(rows, { key: "name", order: "ascending" }))).toEqual(["엠즈", "콜트", "팸", "불", "프랭크"]);
    expect(names(sortOwnedRows(rows, { key: "latest", order: "descending" }))).toEqual(["엠즈", "팸", "콜트", "프랭크", "불"]);
  });

  it("새 배열을 돌려준다", () => {
    const copy = [...rows];
    sortOwnedRows(rows, DEFAULT_OWNED_SORT);
    expect(rows).toEqual(copy);
  });
});
