import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import type { StatsTier } from "@/domains/statistics/tier";
import {
  DEFAULT_RESULT_SORT,
  formatPercentPoint,
  highestDiffRows,
  joinResultRows,
  sortResultRows,
  toResultRowView,
  visibleResultSort,
  type ResultStatRow,
} from "./resultRows";

const brawler = (id: number, name: string, role: Brawler["role"] = "DAMAGE_DEALER", rarity: Brawler["rarity"] = "EPIC"): Brawler => ({
  id,
  name,
  rarity,
  role,
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: `https://cdn.test/pin/${id}.webp`,
});
const FROG = brawler(16000111, "선더 프로그", "ARTILLERY", "LEGENDARY");
const VINS = brawler(16000105, "빈스", "DAMAGE_DEALER", "MYTHIC");
const COLT = brawler(16000001, "콜트", "DAMAGE_DEALER", "RARE");
const PAM = brawler(16000016, "팸", "SUPPORT");

const item = (b: Brawler | null, tier: StatsTier | null, score: number, win: number, pick = 0.05, battles = 1000): BrawlerResultStatsItem => ({
  brawler: b,
  battleCount: battles,
  pickRate: pick,
  winRate: win,
  starPlayerRate: 0.1,
  tierScore: score,
  tier,
  banRate: null,
});

describe("joinResultRows", () => {
  it("이벤트 통계 순서대로 전체 승률을 잇고 차이(%p)를 낸다. 티어 없는 행 · 브롤러 없는 행은 뺀다", () => {
    const rows = joinResultRows(
      [
        item(FROG, "S", 95, 0.716, 0.053, 15349),
        item(COLT, null, 0, 0.7, 0.001, 120),
        item(null, "A", 50, 0.5),
        item(VINS, "S", 90, 0.664, 0.036, 10431),
        item(PAM, "B", 40, 0.5),
      ],
      [item(VINS, "A", 60, 0.62), item(FROG, "S", 80, 0.676), item(COLT, "C", 20, 0.49)],
    );
    expect(rows.map((r) => [r.brawler.name, r.tier, r.winRate, r.overallWinRate, r.diff])).toEqual([
      ["선더 프로그", "S", 0.716, 0.676, 4],
      ["빈스", "S", 0.664, 0.62, 4.4],
      ["팸", "B", 0.5, null, null],
    ]);
  });

  it("전체 통계의 티어가 없어도(표본 부족) 승률은 잇는다", () => {
    const rows = joinResultRows([item(COLT, "A", 60, 0.55)], [item(COLT, null, 0, 0.5)]);
    expect(rows[0].overallWinRate).toBe(0.5);
    expect(rows[0].diff).toBe(5);
  });
});

describe("formatPercentPoint", () => {
  it("부호를 늘 붙이고(빼기는 U+2212) 소수 한 자리 + %p, 0 은 ±", () => {
    expect(formatPercentPoint(4)).toBe("+4.0%p");
    expect(formatPercentPoint(-0.6)).toBe("−0.6%p");
    expect(formatPercentPoint(0)).toBe("±0.0%p");
  });

  it("반올림해 0 이 되는 작은 음수 차는 '−0.0%p' 가 아니다", () => {
    const [row] = joinResultRows([item(COLT, "A", 60, 0.5)], [item(COLT, "A", 60, 0.5004)]);
    expect(toResultRowView(row).diff).toBe("±0.0%p");
  });
});

describe("sortResultRows", () => {
  const rows: ResultStatRow[] = joinResultRows(
    [item(FROG, "S", 95, 0.716, 0.053, 15349), item(VINS, "S", 90, 0.664, 0.036, 10431), item(PAM, "B", 40, 0.55, 0.08, 20000)],
    [item(FROG, "S", 80, 0.676), item(VINS, "A", 60, 0.62)],
  );

  it("처음 정렬은 티어 내림차순(티어 점수)", () => {
    expect(DEFAULT_RESULT_SORT).toEqual({ key: "tier", order: "descending" });
    expect(sortResultRows(rows, DEFAULT_RESULT_SORT).map((r) => r.brawler.name)).toEqual(["선더 프로그", "빈스", "팸"]);
  });

  it("전체 대비는 차이가 없는 행(전체 승률 없음)을 방향과 상관없이 끝에 둔다", () => {
    expect(sortResultRows(rows, { key: "diff", order: "descending" }).map((r) => r.brawler.name)).toEqual(["빈스", "선더 프로그", "팸"]);
    expect(sortResultRows(rows, { key: "diff", order: "ascending" }).map((r) => r.brawler.name)).toEqual(["선더 프로그", "빈스", "팸"]);
  });

  it("승률 · 픽률 · 전투로 정렬한 새 배열", () => {
    expect(sortResultRows(rows, { key: "pickRate", order: "descending" }).map((r) => r.brawler.name)).toEqual(["팸", "선더 프로그", "빈스"]);
    expect(sortResultRows(rows, { key: "battleCount", order: "ascending" }).map((r) => r.brawler.name)).toEqual(["빈스", "선더 프로그", "팸"]);
    expect(sortResultRows(rows, { key: "winRate", order: "ascending" }).map((r) => r.brawler.name)).toEqual(["팸", "빈스", "선더 프로그"]);
    expect(rows.map((r) => r.brawler.name)).toEqual(["선더 프로그", "빈스", "팸"]);
  });
});

describe("highestDiffRows", () => {
  const SHELLY = brawler(16000000, "쉘리");
  const diffs = (pairs: [Brawler, number, number | null][]) =>
    joinResultRows(
      pairs.map(([b, win]) => item(b, "A", 50, win)),
      pairs.flatMap(([b, , overall]) => (overall === null ? [] : [item(b, "A", 50, overall)])),
    );
  const names = (rows: ResultStatRow[]) => highestDiffRows(rows).map((r) => r.brawler.name);

  it("전체 대비가 큰 순서로 셋, 같은 값은 받은 순서", () => {
    expect(names(diffs([[FROG, 0.52, 0.5], [VINS, 0.55, 0.5], [COLT, 0.51, 0.5], [PAM, 0.52, 0.5], [SHELLY, 0.505, 0.5]]))).toEqual([
      "빈스",
      "선더 프로그",
      "팸",
    ]);
  });

  it("보이는 값이 +0.1%p 이상인 행만: 0 · 반올림해 0 · 내림 · 전체 승률이 없는 행은 뺀다", () => {
    expect(names(diffs([[FROG, 0.5, 0.5], [VINS, 0.5004, 0.5], [COLT, 0.49, 0.5], [PAM, 0.9, null], [SHELLY, 0.501, 0.5]]))).toEqual(["쉘리"]);
    expect(names(diffs([[FROG, 0.5, 0.5], [COLT, 0.49, 0.5]]))).toEqual([]);
  });
});

describe("경쟁전 밴률", () => {
  const withBan = (i: BrawlerResultStatsItem, banRate: number | null): BrawlerResultStatsItem => ({ ...i, banRate });

  it("행의 밴률은 이벤트 통계의 값이고 모든 이벤트 통계의 값은 쓰지 않는다", () => {
    const rows = joinResultRows(
      [withBan(item(FROG, "S", 95, 0.7), 0.3), withBan(item(VINS, "S", 90, 0.6), null)],
      [withBan(item(FROG, "S", 80, 0.6), 0.9), withBan(item(VINS, "A", 60, 0.6), 0.9)],
    );
    expect(rows.map((r) => r.banRate)).toEqual([0.3, null]);
  });

  it("밴률 정렬은 내림 · 오름 모두 값이 없는 행이 끝이고 같은 값은 받은 순서", () => {
    const rows = joinResultRows(
      [
        withBan(item(FROG, "S", 95, 0.7), 0.2),
        withBan(item(VINS, "S", 90, 0.6), null),
        withBan(item(COLT, "A", 60, 0.5), 0.6),
        withBan(item(PAM, "B", 40, 0.5), 0.2),
      ],
      [],
    );
    const names = (sorted: ResultStatRow[]) => sorted.map((r) => r.brawler.name);
    expect(names(sortResultRows(rows, { key: "banRate", order: "descending" }))).toEqual(["콜트", "선더 프로그", "팸", "빈스"]);
    expect(names(sortResultRows(rows, { key: "banRate", order: "ascending" }))).toEqual(["선더 프로그", "팸", "콜트", "빈스"]);
  });

  it("밴률 글자는 소수 한 자리 %, 없으면 null", () => {
    const [a, b] = joinResultRows([withBan(item(FROG, "S", 95, 0.7), 0.3), withBan(item(VINS, "S", 90, 0.6), null)], []);
    expect(toResultRowView(a).banRate).toBe("30.0%");
    expect(toResultRowView(b).banRate).toBeNull();
  });

  it("밴률 열이 없으면 밴률 정렬은 기본 정렬로 보인다", () => {
    expect(visibleResultSort({ key: "banRate", order: "descending" }, false)).toEqual(DEFAULT_RESULT_SORT);
    expect(visibleResultSort({ key: "banRate", order: "descending" }, true)).toEqual({ key: "banRate", order: "descending" });
    expect(visibleResultSort({ key: "diff", order: "ascending" }, false)).toEqual({ key: "diff", order: "ascending" });
  });
});

describe("toResultRowView", () => {
  it("글자 · 주소 · 그림. 짝(함께하면 좋은 브롤러) 값은 두지 않는다", () => {
    const [row] = joinResultRows([item(FROG, "S", 95, 0.7163, 0.0529, 15349)], [item(FROG, "S", 80, 0.6763)]);
    const view = toResultRowView(row);
    expect(view).toEqual({
      id: 16000111,
      href: "/brawlers/16000111",
      name: "선더 프로그",
      rarity: "legendary",
      roleName: "투척수",
      roleIconUrl: expect.stringMatching(/^\/assets\/.+\.svg$/),
      portraitUrl: "https://cdn.test/portrait/16000111.webp",
      tier: "S",
      winRate: "71.6%",
      pickRate: "5.3%",
      diff: "+4.0%p",
      overallWinRate: "67.6%",
      battles: "15,349",
      banRate: null,
    });
    expect(Object.keys(view)).not.toContain("pairs");
  });

  it("전체 승률이 없으면 차이 · 전체 승률 글자가 null", () => {
    const [row] = joinResultRows([item(PAM, "B", 40, 0.5)], []);
    const view = toResultRowView(row);
    expect([view.diff, view.overallWinRate]).toEqual([null, null]);
  });
});
