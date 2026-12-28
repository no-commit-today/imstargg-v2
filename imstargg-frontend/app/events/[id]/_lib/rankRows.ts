import { formatAverageRank, type RankStatRow } from "@/domains/statistics/rankRows";
import { formatNumber } from "@/lib/format";
import { brawlerCell, type BrawlerCellView } from "./brawlerCell";

export interface RankRowView extends BrawlerCellView {
  averageRank: string;
  battles: string;
}

export function toRankRowView(row: RankStatRow): RankRowView {
  return { ...brawlerCell(row.brawler), averageRank: formatAverageRank(row.averageRank), battles: formatNumber(row.battleCount) };
}
