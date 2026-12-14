import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import { brawlerMetadataDescription, brawlerMetadataTitle } from "./brawlerMetadata";
import type { HeroMetrics } from "./heroView";

const COLT: Brawler = {
  id: 16000001,
  name: "콜트",
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
};

const METRICS: HeroMetrics = {
  tier: "B",
  tierScore: "46",
  winRate: "46.2%",
  pickRate: "23.0%",
  starPlayerRate: "15.3%",
  battles: "2,851,681",
  banRate: null,
};

describe("brawlerMetadataTitle", () => {
  it("이름 뒤에 티어 · 승률 · 상성 · 조합을 둔다", () => {
    expect(brawlerMetadataTitle(COLT)).toBe("콜트 티어 · 승률 · 상성 · 조합 | ImStarGG");
  });
});

describe("brawlerMetadataDescription", () => {
  it("머리 지표가 있으면 티어 · 승률 · 픽률 숫자를 화면 글자 그대로 넣는다", () => {
    expect(brawlerMetadataDescription(COLT, METRICS)).toBe(
      "브롤스타즈 콜트(대미지 딜러 · 희귀) 티어 B · 승률 46.2% · 픽률 23.0%. 상대하기 어려운 브롤러, 잘 맞는 2 · 3인 조합, 가젯 · 스타파워 · 기어 보유율.",
    );
  });

  it("머리 지표가 없으면(통계 준비 중 · 데이터 부족) 숫자 없이 쓴다", () => {
    expect(brawlerMetadataDescription(COLT, null)).toBe(
      "브롤스타즈 콜트(대미지 딜러 · 희귀)의 티어 · 승률 · 픽률과 상대하기 어려운 브롤러, 잘 맞는 2 · 3인 조합, 가젯 · 스타파워 · 기어 보유율.",
    );
  });
});
