export type RankedRank =
  | "BRONZE_1" | "BRONZE_2" | "BRONZE_3"
  | "SILVER_1" | "SILVER_2" | "SILVER_3"
  | "GOLD_1" | "GOLD_2" | "GOLD_3"
  | "DIAMOND_1" | "DIAMOND_2" | "DIAMOND_3"
  | "MYTHIC_1" | "MYTHIC_2" | "MYTHIC_3"
  | "LEGENDARY_1" | "LEGENDARY_2" | "LEGENDARY_3"
  | "MASTERS_1" | "MASTERS_2" | "MASTERS_3"
  | "PRO";

function rankedRankBase(rank: RankedRank): string {
  if (rank === "PRO") return "PRO";
  return rank.split("_")[0];
}

const RANK_BASE_LABEL: Record<string, string> = {
  BRONZE: "브론즈",
  SILVER: "실버",
  GOLD: "골드",
  DIAMOND: "다이아몬드",
  MYTHIC: "신화",
  LEGENDARY: "전설",
  MASTERS: "마스터",
  PRO: "프로",
};

const SEGMENT_ROMAN: Record<string, string> = { "1": "I", "2": "II", "3": "III" };

export function rankedRankSegmentNumber(rank: RankedRank): string | null {
  if (rank === "PRO") return null;
  const seg = rank.split("_")[1];
  return seg ?? null;
}

export function rankedRankLabel(rank: RankedRank): string {
  const base = RANK_BASE_LABEL[rankedRankBase(rank)];
  const segment = rankedRankSegmentNumber(rank);
  return segment === null ? base : `${base} ${SEGMENT_ROMAN[segment]}`;
}

/** 랭크 그림(public/assets/ranked) 경로. */
export function rankedRankImagePath(rank: RankedRank): string {
  return `/assets/ranked/${rank.toLowerCase()}.png`;
}
