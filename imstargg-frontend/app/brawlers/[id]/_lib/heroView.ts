import { rarityLabel, roleLabel } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import { findBrawlerRow } from "@/domains/statistics/brawlerRows";
import type { BrawlerResultStats } from "@/domains/statistics/model";
import type { StatsTier } from "@/domains/statistics/tier";
import { formatNumber, formatPercent } from "@/lib/format";
import { hasFinalConsonant } from "@/lib/korean";

/** 머리의 티어 · 지표 글자(README BrawlerHero · KeyMetric). */
export interface HeroMetrics {
  tier: StatsTier;
  /** 점수 숫자 글자("46", "92.4"). 머리는 '티어 점수 46', 지표 카드는 '46점'. */
  tierScore: string;
  winRate: string;
  pickRate: string;
  /** 픽률 보조 줄 '스타플레이어 15.3%'(1024 이상의 머리에만 둔다). */
  starPlayerRate: string;
  /** 이 브롤러의 전투 수('N전투'). 1인 통계 전체 전투 수가 아니다. */
  battles: string;
  /** 경쟁전 밴률 '4.1%'. 트로피 구간 · 밴 전투가 없는 범위면 null 이고 칸을 두지 않는다. */
  banRate: string | null;
}

/**
 * 1인 통계에서 이 브롤러 줄의 머리 지표. 줄이 없거나 티어가 없으면(표본 부족, 기준값은 서버에만 둔다) null —
 * 머리는 '데이터가 부족해요' 다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절).
 */
export function heroMetrics(stats: BrawlerResultStats, brawlerId: number): HeroMetrics | null {
  const row = findBrawlerRow(stats.items, brawlerId);
  if (row === null) return null;
  return {
    tier: row.tier,
    tierScore: formatNumber(row.tierScore),
    winRate: formatPercent(row.winRate),
    pickRate: formatPercent(row.pickRate),
    starPlayerRate: formatPercent(row.starPlayerRate),
    battles: formatNumber(row.battleCount),
    banRate: row.banRate === null ? null : formatPercent(row.banRate),
  };
}

/** 머리 보조 줄 '역할 · 희귀도'. */
export function heroMeta(brawler: Brawler): string {
  return `${roleLabel(brawler.role)} · ${rarityLabel(brawler.rarity)}`;
}

/** '콜트와' · '팸과'(대화상자 제목 '콜트와 함께하면 좋은 브롤러'). */
export function withPartner(name: string): string {
  return `${name}${hasFinalConsonant(name) ? "과" : "와"}`;
}
