import { rankedRankImagePath, rankedRankLabel, type RankedRank } from "@/domains/enums/rankedRank";
import type { PlayerRanked } from "@/domains/player/model";
import { formatNumber } from "@/lib/format";

export interface RankedRecordView {
  label: string;
  rank: { name: string; iconUrl: string };
  /** 지금 점수의 숫자 글자뿐("9,250"). 화면은 '엘로' 같은 말을 붙이지 않는다(설계 U5). 744 이상은 랭크 이름 옆, 미만은 첫 작은 줄 맨 앞. */
  elo: string;
  /** 시즌 최고 · 역대 최고(랭크가 있는 것만). 744 미만은 점수를 빼고 랭크 이름만 보인다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 64장). */
  best: { rank: string; elo: string }[];
}

/** 경쟁전 칸: 시즌 · 지금 랭크와 점수 · 최고. 경쟁전 기록이 없거나 지금 랭크가 없으면 null 이고 칸을 두지 않는다(결정 기록 71장). */
export function toRankedRecord(r: PlayerRanked | null): RankedRecordView | null {
  if (!r || r.current.rank === null) return null;
  return {
    // 시즌 번호가 0 으로 오는 계정이 있다: 없는 시즌 '시즌 0' 대신 번호를 뺀다.
    label: r.seasonId > 0 ? `경쟁전 시즌 ${r.seasonId}` : "경쟁전",
    rank: { name: rankedRankLabel(r.current.rank), iconUrl: rankedRankImagePath(r.current.rank) },
    elo: formatNumber(r.current.elo),
    best: [r.highestSeason, r.highestAllTime]
      .filter((x): x is { rank: RankedRank; elo: number } => x.rank !== null)
      .map((x) => ({ rank: rankedRankLabel(x.rank), elo: formatNumber(x.elo) })),
  };
}
