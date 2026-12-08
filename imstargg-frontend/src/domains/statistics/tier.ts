export const STATS_TIERS = ["S", "A", "B", "C", "D"] as const;
export type StatsTier = (typeof STATS_TIERS)[number];

export const TIER_COLOR: Record<StatsTier, string> = {
  S: "#FFC60A",
  A: "#FF3A3A",
  B: "#FF8A1F",
  C: "#2BD576",
  D: "#5C6271",
};

/** 1인 브롤러 통계의 등급. 표본 부족(등급 없음)은 D 로 뭉개지 않고 null 로 남긴다. */
export function parseBrawlerTier(value: unknown): StatsTier | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return (STATS_TIERS as readonly string[]).includes(normalized) ? (normalized as StatsTier) : null;
}
