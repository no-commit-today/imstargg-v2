import type { RankedRank } from "@/api/types";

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
