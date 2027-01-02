import type { Brawler } from "@/domains/brawler/model";
import { heroMeta, type HeroMetrics } from "./heroView";

const COVERS = "상대하기 어려운 브롤러, 잘 맞는 2 · 3인 조합, 가젯 · 스타파워 · 기어 보유율";

/** 브롤러 상세 제목. 이름 뒤에 이 쪽이 답하는 검색어(티어 · 승률 · 상성 · 조합)를 둔다. */
export function brawlerMetadataTitle(brawler: Brawler): string {
  return `${brawler.name} 티어 · 승률 · 상성 · 조합 | ImStarGG`;
}

/**
 * 브롤러 상세 설명. 기본 조건의 머리 지표(화면에 보이는 값 그대로)가 있으면 숫자를 넣고, 없으면(통계 준비 중 · 데이터 부족) 뺀다.
 * 지표를 어떻게 매기는지는 쓰지 않는다.
 */
export function brawlerMetadataDescription(brawler: Brawler, metrics: HeroMetrics | null): string {
  const head = `브롤스타즈 ${brawler.name}(${heroMeta(brawler)})`;
  if (!metrics) return `${head}의 티어 · 승률 · 픽률과 ${COVERS}.`;
  return `${head} 티어 ${metrics.tier} · 승률 ${metrics.winRate} · 픽률 ${metrics.pickRate}. ${COVERS}.`;
}
