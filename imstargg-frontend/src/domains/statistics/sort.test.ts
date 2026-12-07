import { describe, expect, it } from "vitest";
import {
  COMBO_SORT_BYS,
  COMBO_SORT_LABELS,
  compareBrawlerTier,
  initialComboSortOrder,
  type SortOrder,
  parseResultSortBy,
  parseSortOrder,
  sortComboStats,
  sortResultStats,
  withRank,
} from "@/domains/statistics/sort";

describe("parseResultSortBy", () => {
  it("PICK_RATE 를 그대로 반환", () => {
    expect(parseResultSortBy("PICK_RATE")).toBe("PICK_RATE");
  });
  it("WIN_RATE 를 그대로 반환", () => {
    expect(parseResultSortBy("WIN_RATE")).toBe("WIN_RATE");
  });
  it("소문자도 정규화", () => {
    expect(parseResultSortBy("win_rate")).toBe("WIN_RATE");
  });
  it("알 수 없는 값은 PICK_RATE 로 fallback", () => {
    expect(parseResultSortBy("FOO")).toBe("PICK_RATE");
  });
  it("AVERAGE_RANK 는 결과형에 없으므로 PICK_RATE 로 fallback", () => {
    expect(parseResultSortBy("AVERAGE_RANK")).toBe("PICK_RATE");
  });
});

describe("parseSortOrder", () => {
  it("ASC 를 그대로 반환", () => {
    expect(parseSortOrder("ASC")).toBe("ASC");
  });
  it("desc 도 DESC 로 정규화", () => {
    expect(parseSortOrder("desc")).toBe("DESC");
  });
  it("알 수 없는 값은 DESC 로 fallback", () => {
    expect(parseSortOrder("FOO")).toBe("DESC");
  });
});

describe("sortResultStats", () => {
  const items = [
    { id: "a", pickRate: 0.1, winRate: 0.7 },
    { id: "b", pickRate: 0.3, winRate: 0.5 },
    { id: "c", pickRate: 0.2, winRate: 0.9 },
  ];

  it("PICK_RATE 기준으로 정렬한다", () => {
    expect(sortResultStats(items, "PICK_RATE", "DESC").map((item) => item.id)).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  it("WIN_RATE 기준으로 정렬한다", () => {
    expect(sortResultStats(items, "WIN_RATE", "ASC").map((item) => item.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("입력 배열을 변경하지 않는다", () => {
    sortResultStats(items, "PICK_RATE", "DESC");

    expect(items.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});

describe("sortComboStats", () => {
  const items = [
    { id: "a", rank: 1, winRate: 0.7, pickRate: 0.1, battleCount: 300 },
    { id: "b", rank: 2, winRate: 0.5, pickRate: 0.3, battleCount: 100 },
    { id: "c", rank: 3, winRate: 0.9, pickRate: 0.2, battleCount: 200 },
  ];

  it("sortComboStats RANK ASC 는 응답 순서다", () => {
    expect(sortComboStats(items, "RANK", "ASC").map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("sortComboStats BATTLE_COUNT ASC", () => {
    expect(sortComboStats(items, "BATTLE_COUNT", "ASC").map((item) => item.id)).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  it("WIN_RATE·PICK_RATE 기준으로도 정렬한다", () => {
    expect(sortComboStats(items, "WIN_RATE", "DESC").map((item) => item.id)).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(sortComboStats(items, "PICK_RATE", "ASC").map((item) => item.id)).toEqual([
      "a",
      "c",
      "b",
    ]);
  });

  it("입력 배열을 변경하지 않는다", () => {
    sortComboStats(items, "RANK", "DESC");

    expect(items.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});

describe("withRank", () => {
  it("응답 순서대로 1부터 순위를 붙인다", () => {
    expect(withRank([{ id: "x" }, { id: "y" }]).map((item) => item.rank)).toEqual([1, 2]);
  });
});

describe("initialComboSortOrder", () => {
  it("RANK 는 ASC, 나머지는 DESC 다", () => {
    expect(initialComboSortOrder("RANK")).toBe("ASC");
    expect(initialComboSortOrder("WIN_RATE")).toBe("DESC");
    expect(initialComboSortOrder("PICK_RATE")).toBe("DESC");
    expect(initialComboSortOrder("BATTLE_COUNT")).toBe("DESC");
  });
});

describe("COMBO_SORT_LABELS", () => {
  it("모든 정렬 기준에 한글 라벨이 있다", () => {
    for (const by of COMBO_SORT_BYS) {
      expect(COMBO_SORT_LABELS[by]).toBeTruthy();
    }
    expect(COMBO_SORT_LABELS).toEqual({
      RANK: "순위",
      WIN_RATE: "승률",
      PICK_RATE: "픽률",
      BATTLE_COUNT: "전투수",
    });
  });
});

describe("compareBrawlerTier", () => {
  const s = { id: "s", tier: "S" as const, tierScore: 62 };
  const b = { id: "b", tier: "B" as const, tierScore: 50 };
  const high = { id: "high", tier: null, tierScore: 66 };
  const low = { id: "low", tier: null, tierScore: 46 };
  const sortedIds = (order: SortOrder) =>
    [low, b, null, high, s]
      .sort((x, y) => compareBrawlerTier(x, y, order))
      .map((x) => x?.id ?? "none");

  it("내림차순이면 등급 있는 행이 점수순으로 먼저 오고 등급 없는 행이 뒤에 온다", () => {
    expect(sortedIds("DESC")).toEqual(["s", "b", "high", "low", "none"]);
  });
  it("오름차순에서도 등급 없는 행은 아래다", () => {
    expect(sortedIds("ASC")).toEqual(["b", "s", "none", "low", "high"]);
  });
});
