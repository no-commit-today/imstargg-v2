import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import type { PlayerBrawler } from "@/domains/player/model";
import type { PlayerBrawlerStatsItem } from "@/domains/statistics/player";
import {
  DEFAULT_OWNED_SORT,
  filterOwnedRows,
  joinOwnedWithSeason,
  roleTotals,
  sortOwnedRows,
  type OwnedRow,
} from "./ownedRows";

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

describe("roleTotals", () => {
  const totals = roleTotals(joinOwnedWithSeason(OWNED, STATS));

  it("첫 줄은 전체의 합, 이어서 역할 일곱(디자인 시스템 차례): 승률 = 승 합 ÷ 전투 합(무승부도 전투에 든다)", () => {
    expect(totals.map((t) => [t.role, t.battles, t.winRate])).toEqual([
      [null, 304, 175 / 304],
      ["TANK", 0, null],
      ["DAMAGE_DEALER", 142, 88 / 142],
      ["ASSASSIN", 0, null],
      ["MARKSMAN", 0, null],
      ["ARTILLERY", 0, null],
      ["CONTROLLER", 81, 40 / 81],
      ["SUPPORT", 81, 47 / 81],
    ]);
  });

  it("같은 역할의 브롤러가 여럿이면 승과 전투를 더한 뒤에 나눈다(승률의 평균이 아니다)", () => {
    const rows = joinOwnedWithSeason([owned(BULL), owned(FRANK)], [stat(BULL, 10, 9, 1), stat(FRANK, 30, 3, 27)]);
    expect(roleTotals(rows).find((t) => t.role === "TANK")).toEqual({ role: "TANK", battles: 40, winRate: 12 / 40 });
  });

  it("전투가 0 이면 승률은 0 이 아니라 null: 보유 브롤러가 있는 역할도, 보유 브롤러가 없을 때의 전체도", () => {
    expect(totals.find((t) => t.role === "TANK")?.winRate).toBeNull();
    expect(roleTotals([])[0]).toEqual({ role: null, battles: 0, winRate: null });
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

  it("기준 값과 트로피가 모두 같으면 브롤러 id 를 같은 방향으로 본다", () => {
    const same = [FRANK, COLT, EMZ];
    const tied = joinOwnedWithSeason(same.map((b) => owned(b)), same.map((b) => stat(b, 10, 5, 5)));
    expect(names(sortOwnedRows(tied, { key: "battles", order: "descending" }))).toEqual(["엠즈", "프랭크", "콜트"]);
    expect(names(sortOwnedRows(tied, { key: "battles", order: "ascending" }))).toEqual(["콜트", "프랭크", "엠즈"]);
  });

  it("새 배열을 돌려준다", () => {
    const copy = [...rows];
    sortOwnedRows(rows, DEFAULT_OWNED_SORT);
    expect(rows).toEqual(copy);
  });
});
