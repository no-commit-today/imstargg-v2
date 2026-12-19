import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import {
  toEnemyResultStatsItem,
  toPairResultStatsItem,
  toTrioResultStatsItem,
  type EnemyResultStatsItem,
  type PairResultStatsItem,
} from "@/domains/statistics/model";
import enemyColt from "../../../../tests/fixtures/api/statistics/enemy/16000001.json";
import pairColt from "../../../../tests/fixtures/api/statistics/pair/16000001.json";
import trioColt from "../../../../tests/fixtures/api/statistics/trio/16000001.json";
import {
  CARD_ROWS,
  easyMatchups,
  hardMatchups,
  MATCHUP_MIN_BATTLES,
  pairMatchups,
  toMatchupView,
  trioMatchups,
  type MatchupRow,
} from "./matchupRows";

type Dto<F extends (dto: never) => unknown> = Parameters<F>[0];
const enemy = enemyColt.content.map((d) => toEnemyResultStatsItem(d as Dto<typeof toEnemyResultStatsItem>));
const pair = pairColt.content.map((d) => toPairResultStatsItem(d as Dto<typeof toPairResultStatsItem>));
const trio = trioColt.content.map((d) => toTrioResultStatsItem(d as Dto<typeof toTrioResultStatsItem>));

/** 카드에 보이는 다섯 줄의 '이름 승률 전투'. */
const card = (rows: MatchupRow[]) =>
  rows.slice(0, CARD_ROWS).map((r) => {
    const v = toMatchupView(r);
    return `${v.name} ${v.winRate} ${v.battles}`;
  });

const b = (id: number, name: string): Brawler => ({
  id,
  name,
  rarity: "EPIC",
  role: "TANK",
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: null,
});
const COLT = b(16000001, "콜트");

describe("콜트 픽스처(보드 BrawlerDesktop 와 같은 값)", () => {
  it("어려운 상대: 콜트 승률이 낮은 차례", () => {
    expect(card(hardMatchups(enemy))).toEqual([
      "선더 프로그 27.7% 39,660",
      "빈스 32.9% 40,913",
      "행크 35.5% 28,682",
      "루 37.4% 86,838",
      "올리 37.5% 18,850",
    ]);
  });

  it("쉬운 상대: 콜트 승률이 높은 차례", () => {
    expect(card(easyMatchups(enemy))).toEqual([
      "웬디 55.2% 3,311",
      "다이너마이크 53.2% 206,149",
      "모티스 52.9% 558,223",
      "셰이드 52.6% 43,443",
      "크로우 52.5% 130,939",
    ]);
  });

  it("2인: 조합 승률이 높은 차례", () => {
    expect(card(pairMatchups(pair))).toEqual([
      "선더 프로그 64.2% 19,297",
      "빈스 58.6% 22,498",
      "멜로디 56.6% 117,749",
      "행크 55.4% 17,310",
      "올리 55.3% 11,868",
    ]);
  });

  it("3인: 전투 300 이상을 조합 승률 차례로 다시 정렬(응답 차례는 멜로디 · 노리가 먼저), 이름은 쉼표로", () => {
    expect(card(trioMatchups(trio))).toEqual([
      "빈스, 선더 프로그 77.7% 367",
      "멜로디, 선더 프로그 73.0% 503",
      "그리프, 선더 프로그 70.5% 493",
      "스타 노바, 선더 프로그 69.7% 301",
      "멜로디, 노리 68.8% 1,536",
    ]);
  });

  it("전체 보기는 거른 줄 전부(카드는 그 앞 다섯)", () => {
    expect(hardMatchups(enemy)).toHaveLength(enemy.length);
    expect(trioMatchups(trio).length).toBe(trio.filter((t) => t.battleCount >= 300).length);
  });
});

describe("거르기 · 정렬 규칙", () => {
  const vs = (e: Brawler | null, winRate: number, battleCount: number): EnemyResultStatsItem => ({
    brawler: COLT,
    enemyBrawler: e,
    battleCount,
    pickRate: 0.01,
    winRate,
  });
  const with2 = (p: Brawler | null, winRate: number, battleCount: number): PairResultStatsItem => ({
    brawler: COLT,
    pairBrawler: p,
    battleCount,
    pickRate: 0.01,
    winRate,
  });

  it("상대 · 2인 하한은 2,000(목록 모바일 펼친 행 app/brawlers/_lib/brawlerRows 와 같은 값)", () => {
    expect(MATCHUP_MIN_BATTLES).toBe(2000);
  });

  it("상대 · 2인은 전투 2,000 이상만, 상대가 빠진 줄은 뺀다", () => {
    const items = [vs(b(1, "가"), 0.4, 1999), vs(b(2, "나"), 0.41, 2000), vs(null, 0.3, 5000)];
    expect(hardMatchups(items).map((r) => r.members[0].name)).toEqual(["나"]);
    expect(pairMatchups([with2(b(1, "가"), 0.7, 1999), with2(b(2, "나"), 0.6, 2000)]).map((r) => r.members[0].name)).toEqual([
      "나",
    ]);
  });

  it("같은 승률이면 받은 차례를 지킨다", () => {
    const items = [vs(b(1, "가"), 0.5, 3000), vs(b(2, "나"), 0.5, 3000), vs(b(3, "다"), 0.4, 3000)];
    expect(hardMatchups(items).map((r) => r.members[0].name)).toEqual(["다", "가", "나"]);
    expect(easyMatchups(items).map((r) => r.members[0].name)).toEqual(["가", "나", "다"]);
  });

  it("3인은 짝이 둘 다 있는 줄만", () => {
    const rows = trioMatchups([
      { brawler: COLT, pairBrawlers: [b(1, "가")], battleCount: 400, pickRate: 0.01, winRate: 0.9 },
      { brawler: COLT, pairBrawlers: [b(1, "가"), b(2, "나")], battleCount: 300, pickRate: 0.01, winRate: 0.6 },
      { brawler: COLT, pairBrawlers: [b(1, "가"), b(3, "다")], battleCount: 299, pickRate: 0.01, winRate: 0.8 },
    ]);
    expect(rows.map((r) => r.members.map((m) => m.name))).toEqual([["가", "나"]]);
  });
});

describe("toMatchupView", () => {
  it("한 명이면 행이 그 브롤러 상세 링크, 둘이면 행 링크 없이 사람마다 링크", () => {
    const one = toMatchupView({ key: "1", members: [b(1, "가")], winRate: 0.5, battleCount: 1234 });
    expect(one).toMatchObject({ href: "/brawlers/1", name: "가", winRate: "50.0%", battles: "1,234" });
    expect(one.members).toEqual([{ id: 1, href: "/brawlers/1", name: "가", rarity: "epic", portraitUrl: "https://cdn.test/portrait/1.webp" }]);
    const two = toMatchupView({ key: "1-2", members: [b(1, "가"), b(2, "나")], winRate: 0.5, battleCount: 1 });
    expect(two.href).toBeNull();
    expect(two.members.map((m) => m.href)).toEqual(["/brawlers/1", "/brawlers/2"]);
    expect(two.name).toBe("가, 나");
  });
});
