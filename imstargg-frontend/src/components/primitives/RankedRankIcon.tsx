import Image from "next/image";
import type { RankedRank } from "@/api/types";
import { rankedRankLabel } from "@/domain/battle/rankedRankLabels";

interface Props {
  rank: RankedRank;
  size?: number;
  decorative?: boolean;
}

export default function RankedRankIcon({ rank, size = 18, decorative = false }: Props) {
  return (
    <Image
      src={`/assets/ranked/${rank.toLowerCase()}.png`}
      alt={decorative ? "" : rankedRankLabel(rank)}
      width={size}
      height={size}
      className="inline-block shrink-0 object-contain"
      style={{ height: size }}
      unoptimized
    />
  );
}
