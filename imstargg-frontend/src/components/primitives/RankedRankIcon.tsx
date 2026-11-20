import Image from "next/image";
import type { RankedRank } from "@/api/types";
import { rankedRankColor, rankedRankStickerImage, rankedRankSegmentNumber } from "@/domain/battle/rankedRankLabels";

interface Props {
  rank: RankedRank;
  size?: number;
}

export default function RankedRankIcon({ rank, size = 18 }: Props) {
  const segment = rankedRankSegmentNumber(rank);
  return (
    <span style={{ position: "relative", display: "inline-block", width: size, height: size }}>
      <Image
        src={rankedRankStickerImage(rank)}
        alt=""
        role="img"
        width={size}
        height={size}
        unoptimized
      />
      {segment && (
        <span
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: rankedRankColor(rank),
            fontFamily: "var(--font-num)",
            fontWeight: 800,
            fontSize: size * 0.45,
          }}
        >
          {segment}
        </span>
      )}
    </span>
  );
}
