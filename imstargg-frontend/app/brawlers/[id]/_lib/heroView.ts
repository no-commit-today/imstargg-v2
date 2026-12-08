import type { BrawlerRarity } from "@/domains/brawler/dto";
import { RARITY_LABEL_KO, ROLE_LABEL_KO } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatistics } from "@/domains/statistics/model";
import type { StatsTier } from "@/domains/statistics/tier";
import type { Rarity } from "@/ds/components";
import { formatNumber, formatPercent } from "@/lib/format";

/** 머리의 티어 · 지표 글자(README BrawlerHero · KeyMetric). */
export interface HeroMetrics {
  tier: StatsTier;
  /** 점수 숫자 글자("46", "92.4"). 데스크탑은 '티어 점수 46', 모바일은 '46점'. */
  tierScore: string;
  winRate: string;
  pickRate: string;
  /** 픽률 보조 줄 '스타플레이어 15.3%'(1024 이상만 보인다). */
  starPlayerRate: string;
  /** 이 브롤러의 전투 수(메타 줄 'N전투'). 1인 통계 전체 전투 수가 아니다. */
  battles: string;
}

/**
 * 1인 통계에서 이 브롤러 줄의 머리 지표. 줄이 없거나 티어가 없으면(표본 부족, 기준값은 서버에만 둔다) null —
 * 머리는 '데이터가 부족해요' 다(데이터 공백 문서 2절).
 */
export function heroMetrics(stats: BrawlerResultStatistics, brawlerId: number): HeroMetrics | null {
  const item = stats.items.find((i) => i.brawler?.id === brawlerId);
  if (!item || item.tier === null) return null;
  return {
    tier: item.tier,
    tierScore: formatNumber(item.tierScore),
    winRate: formatPercent(item.winRate),
    pickRate: formatPercent(item.pickRate),
    starPlayerRate: formatPercent(item.starPlayerRate),
    battles: formatNumber(item.battleCount),
  };
}

/** 머리 보조 줄 '역할 · 희귀도'. */
export function heroMeta(brawler: Brawler): string {
  return `${ROLE_LABEL_KO[brawler.role]} · ${RARITY_LABEL_KO[brawler.rarity]}`;
}

// BrawlerAvatar · BrawlerHero README 의 희귀도 대응(브롤러 목록 _lib 와 같은 표, 중복 > 추상화)
const RARITY: Record<BrawlerRarity, Rarity> = {
  STARTING_BRAWLER: "starting",
  RARE: "rare",
  SUPER_RARE: "super-rare",
  EPIC: "epic",
  MYTHIC: "mythic",
  LEGENDARY: "legendary",
  ULTRA_LEGENDARY: "ultra",
};

export function rarityOf(rarity: BrawlerRarity): Rarity {
  return RARITY[rarity];
}

/** 마지막 글자에 받침이 있는가. 한글로 끝나지 않으면 없는 것으로 본다. */
function hasFinal(word: string): boolean {
  const code = word.trim().slice(-1).charCodeAt(0);
  return code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
}

/** '콜트가' · '팸이'(대화상자 제목 '콜트가 상대하기 어려운 브롤러'). */
export function withSubject(name: string): string {
  return `${name}${hasFinal(name) ? "이" : "가"}`;
}

/** '콜트와' · '팸과'(대화상자 제목 '콜트와 함께하면 좋은 브롤러'). */
export function withPartner(name: string): string {
  return `${name}${hasFinal(name) ? "과" : "와"}`;
}
