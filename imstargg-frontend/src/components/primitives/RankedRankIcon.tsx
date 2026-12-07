import Image from "next/image";
import type { RankedRank } from "@/domains/enums/rankedRank";
import { rankedRankImagePath, rankedRankLabel } from "@/domains/enums/rankedRank";

interface Props {
  rank: RankedRank;
  size?: number;
  decorative?: boolean;
}

export default function RankedRankIcon({ rank, size = 18, decorative = false }: Props) {
  return (
    <Image
      src={rankedRankImagePath(rank)}
      alt={decorative ? "" : rankedRankLabel(rank)}
      width={size}
      height={size}
      className="inline-block shrink-0 object-contain"
      style={{ height: size }}
      unoptimized
    />
  );
}
