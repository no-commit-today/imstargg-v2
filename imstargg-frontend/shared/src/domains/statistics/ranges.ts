export const STATS_TIER_RANGES = [
  "TROPHY_1000_PLUS",
  "TROPHY_1500_PLUS",
  "TROPHY_2000_PLUS",
  "TROPHY_2500_PLUS",
  "TROPHY_3000_PLUS",
  "RANKED_MYTHIC_PLUS",
  "RANKED_LEGENDARY_PLUS",
  "RANKED_MASTERS_PLUS",
] as const;
export type StatsTierRange = (typeof STATS_TIER_RANGES)[number];

/** 경쟁전 구간(신화+ · 전설+ · 마스터+). 밴률은 이 구간에만 값이 있다. */
export function isRankedRange(range: StatsTierRange): boolean {
  return range.startsWith("RANKED_");
}

export const BRAWLER_TROPHY_RANGES = [
  "TROPHY_500_PLUS",
  "TROPHY_1000_PLUS",
  "TROPHY_2000_PLUS",
  "TROPHY_3000_PLUS",
] as const;
export type BrawlerTrophyRange = (typeof BRAWLER_TROPHY_RANGES)[number];

export const TIER_RANGE_LABELS: Record<StatsTierRange, string> = {
  TROPHY_1000_PLUS: "트로피 1,000+",
  TROPHY_1500_PLUS: "트로피 1,500+",
  TROPHY_2000_PLUS: "트로피 2,000+",
  TROPHY_2500_PLUS: "트로피 2,500+",
  TROPHY_3000_PLUS: "트로피 3,000+",
  RANKED_MYTHIC_PLUS: "신화+",
  RANKED_LEGENDARY_PLUS: "전설+",
  RANKED_MASTERS_PLUS: "마스터+",
};

const TROPHY_ICON = "/assets/icon_trophy.webp";

/**
 * 티어 구간 셀렉트의 값 · 줄 앞 그림(디자인 시스템 Select README). 트로피 구간은 트로피, 경쟁전 구간은 그 등급 I 단계 랭크 그림('+' 는 그 단계부터 위).
 * 그림은 디자인 시스템 Game 자산의 사본(`pnpm ds:sync` 가 public/assets 로 들인다)이다.
 */
export const TIER_RANGE_ICONS: Record<StatsTierRange, string> = {
  TROPHY_1000_PLUS: TROPHY_ICON,
  TROPHY_1500_PLUS: TROPHY_ICON,
  TROPHY_2000_PLUS: TROPHY_ICON,
  TROPHY_2500_PLUS: TROPHY_ICON,
  TROPHY_3000_PLUS: TROPHY_ICON,
  RANKED_MYTHIC_PLUS: "/assets/ranked_mythic_1.png",
  RANKED_LEGENDARY_PLUS: "/assets/ranked_legendary_1.png",
  RANKED_MASTERS_PLUS: "/assets/ranked_masters_1.png",
};

export const TROPHY_RANGE_LABELS: Record<BrawlerTrophyRange, string> = {
  TROPHY_500_PLUS: "500+",
  TROPHY_1000_PLUS: "1,000+",
  TROPHY_2000_PLUS: "2,000+",
  TROPHY_3000_PLUS: "3,000+",
};

export const DEFAULT_TIER_RANGE: StatsTierRange = "TROPHY_1000_PLUS";
export const DEFAULT_TROPHY_RANGE: BrawlerTrophyRange = "TROPHY_1000_PLUS";

function parseEnum<T extends string>(
  value: unknown,
  values: readonly T[],
  fallback: T,
): T {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toUpperCase();
  return (values as readonly string[]).includes(normalized) ? (normalized as T) : fallback;
}

const LEGACY_TIER_RANGES: Record<string, StatsTierRange> = {
  SOLO_RANK_MYTHIC_PLUS: "RANKED_MYTHIC_PLUS",
  SOLO_RANK_LEGENDARY_PLUS: "RANKED_LEGENDARY_PLUS",
  SOLO_RANK_MASTER_PLUS: "RANKED_MASTERS_PLUS",
};

export function parseTierRange(value: unknown): StatsTierRange {
  if (typeof value !== "string") return DEFAULT_TIER_RANGE;
  const normalized = value.trim().toUpperCase();
  return parseEnum(LEGACY_TIER_RANGES[normalized] ?? normalized, STATS_TIER_RANGES, DEFAULT_TIER_RANGE);
}

export function parseTrophyRange(value: unknown): BrawlerTrophyRange {
  return parseEnum(value, BRAWLER_TROPHY_RANGES, DEFAULT_TROPHY_RANGE);
}
