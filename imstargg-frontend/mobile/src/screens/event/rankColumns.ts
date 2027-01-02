import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { AVERAGE_RANK_WIDTH, columnWidth, LAST_AVERAGE_RANK_WIDTH, LAST_BATTLES_WIDTH, type TableColumn } from "~/ds/table/columns";
import { threeLettersFit } from "~/features/brawler-table/brawlerColumns";

export type RankColumn = "name" | "averageRank" | "battleCount";

const NAME: TableColumn<RankColumn> = { key: "name", title: "브롤러", width: "fill" };
const AVERAGE_RANK: TableColumn<RankColumn> = { key: "averageRank", title: "평균 순위", width: AVERAGE_RANK_WIDTH, sortable: true, description: METRIC_DESCRIPTION.averageRank };
const COLUMNS: readonly TableColumn<RankColumn>[] = [NAME, AVERAGE_RANK, { key: "battleCount", title: "전투", width: LAST_BATTLES_WIDTH, sortable: true }];
const WITHOUT_BATTLES: readonly TableColumn<RankColumn>[] = [NAME, { ...AVERAGE_RANK, width: LAST_AVERAGE_RANK_WIDTH }];

/** 순위형 표의 열. 전투의 열이 없으면 전투는 줄의 읽는 문장에만 있다. */
export const rankColumns = (showBattles: boolean): readonly TableColumn<RankColumn>[] => (showBattles ? COLUMNS : WITHOUT_BATTLES);

/** 전투의 열을 두어도 세 글자 이름이 드는가. 줄마다 달라지지 않게 화면이 한 번 정한다. */
export const battlesFit = (tableWidth: number, scale: number): boolean =>
  threeLettersFit(tableWidth - columnWidth(AVERAGE_RANK_WIDTH, scale) - columnWidth(LAST_BATTLES_WIDTH, scale), scale);
