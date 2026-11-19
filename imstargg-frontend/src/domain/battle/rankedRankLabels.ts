import type { RankedRank } from "@/api/types";

const RANK_BASE_COLOR: Record<string, string> = {
  BRONZE: "#C77545",
  SILVER: "#9FAFC5",
  GOLD: "#F2B93B",
  DIAMOND: "#58D7E8",
  MYTHIC: "#B83BFF",
  LEGENDARY: "#FF3A3A",
  MASTERS: "#FFD447",
  PRO: "#FFD447",
};

const RANK_BASE_STICKER: Record<string, string> = {
  BRONZE: "/assets/icon_rank_sticker_bronze.webp",
  SILVER: "/assets/icon_rank_sticker_silver.webp",
  GOLD: "/assets/icon_rank_sticker_gold.webp",
  DIAMOND: "/assets/icon_rank_sticker_diamond.webp",
  MYTHIC: "/assets/icon_rank_sticker_mythic.webp",
  LEGENDARY: "/assets/icon_rank_sticker_legendary.webp",
  MASTERS: "/assets/icon_rank_sticker_masters.webp",
  PRO: "/assets/icon_rank_sticker_pro.webp",
};

function rankedRankBase(rank: RankedRank): string {
  if (rank === "PRO") return "PRO";
  return rank.split("_")[0];
}

export function rankedRankColor(rank: RankedRank): string {
  return RANK_BASE_COLOR[rankedRankBase(rank)];
}

export function rankedRankStickerImage(rank: RankedRank): string {
  return RANK_BASE_STICKER[rankedRankBase(rank)];
}

export function rankedRankSegmentNumber(rank: RankedRank): string | null {
  if (rank === "PRO") return null;
  const seg = rank.split("_")[1];
  return seg ?? null;
}

