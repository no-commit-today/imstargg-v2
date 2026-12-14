import { describe, expect, it } from "vitest";
import {
  STATS_TIER_RANGES,
  BRAWLER_TROPHY_RANGES,
  TIER_RANGE_ICONS,
  TIER_RANGE_LABELS,
  TROPHY_RANGE_LABELS,
  isRankedRange,
  parseTierRange,
  parseTrophyRange,
} from "@/domains/statistics/ranges";

describe("STATS_TIER_RANGES", () => {
  it("8개 tier range 를 트로피 숫자 순서로 가진다", () => {
    expect(STATS_TIER_RANGES).toEqual([
      "TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS",
      "TROPHY_2500_PLUS", "TROPHY_3000_PLUS",
      "RANKED_MYTHIC_PLUS", "RANKED_LEGENDARY_PLUS", "RANKED_MASTERS_PLUS",
    ]);
  });
});

describe("BRAWLER_TROPHY_RANGES", () => {
  it("4개 trophy range 를 가진다", () => {
    expect(BRAWLER_TROPHY_RANGES).toEqual([
      "TROPHY_500_PLUS", "TROPHY_1000_PLUS", "TROPHY_2000_PLUS", "TROPHY_3000_PLUS",
    ]);
  });
});

describe("LABELS", () => {
  it("모든 tier range 에 한글 라벨이 있다", () => {
    for (const r of STATS_TIER_RANGES) {
      expect(TIER_RANGE_LABELS[r]).toBeTruthy();
    }
  });
  it("새 트로피 구간의 라벨은 천 단위 쉼표를 쓴다", () => {
    expect(TIER_RANGE_LABELS.TROPHY_1500_PLUS).toBe("트로피 1,500+");
    expect(TIER_RANGE_LABELS.TROPHY_2500_PLUS).toBe("트로피 2,500+");
  });
  it("모든 trophy range 에 한글 라벨이 있다", () => {
    for (const r of BRAWLER_TROPHY_RANGES) {
      expect(TROPHY_RANGE_LABELS[r]).toBeTruthy();
    }
  });
});

describe("parseTierRange", () => {
  it("정상 값을 그대로 반환한다", () => {
    expect(parseTierRange("TROPHY_2000_PLUS")).toBe("TROPHY_2000_PLUS");
  });
  it("대소문자가 섞여도 정규화한다", () => {
    expect(parseTierRange("ranked_mythic_plus")).toBe("RANKED_MYTHIC_PLUS");
  });
  it("새 트로피 구간 값을 받는다", () => {
    expect(parseTierRange("TROPHY_1500_PLUS")).toBe("TROPHY_1500_PLUS");
    expect(parseTierRange("trophy_2500_plus")).toBe("TROPHY_2500_PLUS");
  });
  it("옛 경쟁전 구간 값을 새 값으로 받는다", () => {
    expect(parseTierRange("SOLO_RANK_MYTHIC_PLUS")).toBe("RANKED_MYTHIC_PLUS");
    expect(parseTierRange("SOLO_RANK_LEGENDARY_PLUS")).toBe("RANKED_LEGENDARY_PLUS");
    expect(parseTierRange("solo_rank_master_plus")).toBe("RANKED_MASTERS_PLUS");
  });
  it("새 경쟁전 구간 값을 받는다", () => {
    expect(parseTierRange("ranked_masters_plus")).toBe("RANKED_MASTERS_PLUS");
  });
  it("모르는 값은 기본 구간이다", () => {
    expect(parseTierRange("SOLO_RANK_BRONZE_PLUS")).toBe("TROPHY_1000_PLUS");
  });
  it("알 수 없는 값은 TROPHY_1000_PLUS 로 fallback", () => {
    expect(parseTierRange("FOO")).toBe("TROPHY_1000_PLUS");
  });
  it("undefined 는 TROPHY_1000_PLUS 로 fallback", () => {
    expect(parseTierRange(undefined)).toBe("TROPHY_1000_PLUS");
  });
});

describe("parseTrophyRange", () => {
  it("정상 값을 그대로 반환한다", () => {
    expect(parseTrophyRange("TROPHY_500_PLUS")).toBe("TROPHY_500_PLUS");
  });
  it("알 수 없는 값은 TROPHY_1000_PLUS 로 fallback", () => {
    expect(parseTrophyRange("FOO")).toBe("TROPHY_1000_PLUS");
  });
});

describe("TIER_RANGE_ICONS", () => {
  it("티어 구간 여덟 모두 그림이 있고, 트로피는 트로피 · 경쟁전은 각 등급 I 단계 그림(디자인 시스템 Game 자산 사본)", () => {
    expect(STATS_TIER_RANGES.map((r) => TIER_RANGE_ICONS[r])).toEqual([
      "/assets/icon_trophy.webp",
      "/assets/icon_trophy.webp",
      "/assets/icon_trophy.webp",
      "/assets/icon_trophy.webp",
      "/assets/icon_trophy.webp",
      "/assets/ranked_mythic_1.png",
      "/assets/ranked_legendary_1.png",
      "/assets/ranked_masters_1.png",
    ]);
  });
});

describe("isRankedRange", () => {
  it("경쟁전 구간 셋만 참이다", () => {
    expect(STATS_TIER_RANGES.filter(isRankedRange)).toEqual(["RANKED_MYTHIC_PLUS", "RANKED_LEGENDARY_PLUS", "RANKED_MASTERS_PLUS"]);
  });
});
