import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import { toBrawlerResultStats } from "@/domains/statistics/model";
import resultAll from "../../../../tests/fixtures/api/statistics/result-all.json";
import { heroMeta, heroMetrics, withPartner, withSubject } from "./heroView";

const stats = toBrawlerResultStats(resultAll as Parameters<typeof toBrawlerResultStats>[0]);

describe("heroMetrics", () => {
  it("이 브롤러 줄의 티어 · 점수 · 승률 · 픽률 · 스타플레이어 · 이 브롤러 전투 수(전체 전투 수가 아니다)", () => {
    expect(heroMetrics(stats, 16000001)).toEqual({
      tier: "B",
      tierScore: "46",
      winRate: "46.2%",
      pickRate: "23.0%",
      starPlayerRate: "15.3%",
      battles: "2,851,681",
      banRate: null,
    });
  });

  it("밴률은 소수 한 자리 %, 0 은 0.0%, 없으면 null", () => {
    const colt = resultAll.items.find((i) => i.brawler?.id === 16000001);
    const withBan = (banRate: number | null) =>
      toBrawlerResultStats({ totalBattleCount: 10, items: [{ ...colt, banRate }] } as Parameters<typeof toBrawlerResultStats>[0]);
    expect(heroMetrics(withBan(0.041), 16000001)?.banRate).toBe("4.1%");
    expect(heroMetrics(withBan(0), 16000001)?.banRate).toBe("0.0%");
    expect(heroMetrics(withBan(null), 16000001)?.banRate).toBeNull();
  });

  it("줄이 없거나 티어가 없으면(표본 부족, 기준값은 서버에만) null — 데이터 부족", () => {
    expect(heroMetrics(stats, 16000086)).toBeNull();
    expect(heroMetrics(stats, 1)).toBeNull();
  });

  it("점수의 소수는 그대로 쓴다", () => {
    const colt = resultAll.items.find((i) => i.brawler?.id === 16000001);
    const one = toBrawlerResultStats({
      totalBattleCount: 10,
      items: [{ ...colt, tierScore: 92.4, tier: "S" }],
    } as Parameters<typeof toBrawlerResultStats>[0]);
    expect(heroMetrics(one, 16000001)?.tierScore).toBe("92.4");
  });
});

describe("heroMeta", () => {
  const colt: Brawler = {
    id: 16000001,
    name: "콜트",
    rarity: "RARE",
    role: "DAMAGE_DEALER",
    portraitImageUrl: null,
    pinImageUrl: null,
  };
  it("'역할 · 희귀도'", () => {
    expect(heroMeta(colt)).toBe("대미지 딜러 · 희귀");
  });
});

describe("withSubject · withPartner (대화상자 제목의 조사)", () => {
  it("받침이 있으면 이 · 과, 없으면 가 · 와", () => {
    expect(withSubject("콜트")).toBe("콜트가");
    expect(withSubject("팸")).toBe("팸이");
    expect(withPartner("콜트")).toBe("콜트와");
    expect(withPartner("팸")).toBe("팸과");
  });
  it("한글로 끝나지 않으면 가 · 와", () => {
    expect(withSubject("R-T")).toBe("R-T가");
    expect(withPartner("R-T")).toBe("R-T와");
  });
});
