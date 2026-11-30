import type { RankedRankElo } from "@/domain/player/types";
import { rankedRankLabel } from "@/domain/battle/rankedRankLabels";
import { formatNumber } from "@/lib/format";
import RankedRankIcon from "@/components/primitives/RankedRankIcon";

const ELO_CLASS =
  "font-num font-bold text-[#14161B] tabular-nums [font-variant-numeric:tabular-nums]";

// 시즌 최고는 현재와 랭크나 엘로가 다를 때만 보인다. 현재가 null 이어도 시즌 최고는 따로 보인다.
function showHighestSeason(value: RankedRankElo, highestSeason?: RankedRankElo): highestSeason is RankedRankElo & {
  rank: NonNullable<RankedRankElo["rank"]>;
} {
  if (highestSeason === undefined || highestSeason.rank === null) return false;
  return highestSeason.rank !== value.rank || highestSeason.elo !== value.elo;
}

export function PlayerRankedRankElo({
  value,
  highestSeason,
}: {
  value: RankedRankElo;
  highestSeason?: RankedRankElo;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      {value.rank !== null ? (
        <>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-[#14161B]">
            <RankedRankIcon rank={value.rank} size={20} decorative />
            <span>{rankedRankLabel(value.rank)}</span>
          </span>
          <span className={ELO_CLASS}>{formatNumber(value.elo)}</span>
        </>
      ) : (
        <span className="text-sm text-[#8A90A0]">기록 없음</span>
      )}
      {showHighestSeason(value, highestSeason) && (
        <span className="text-xs text-[#5C6271]">
          {`시즌 최고 ${rankedRankLabel(highestSeason.rank)} ${formatNumber(highestSeason.elo)}`}
        </span>
      )}
    </div>
  );
}
