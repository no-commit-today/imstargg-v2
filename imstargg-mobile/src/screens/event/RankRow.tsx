import { memo, type ReactNode } from "react";
import { roleLabel } from "@/domains/brawler/labels";
import { formatAverageRank, type RankStatsRow } from "@/domains/statistics/rankRows";
import { formatNumber } from "@/lib/format";
import { NumberCell } from "~/ds/table/cells";
import { TableRow } from "~/ds/table/TableRow";
import { BrawlerCell } from "~/features/brawler-table/BrawlerCell";
import { rankColumns } from "./rankColumns";

type Props = {
  row: RankStatsRow;
  showBattles: boolean;
  /** 다른 조건을 받는 동안. delay-busy 를 지난 값이다. */
  waiting: boolean;
  last: boolean;
  onPress: (id: number) => void;
};

/** 순위형 표의 한 줄. 줄을 누르면 그 브롤러로 간다. */
export const RankRow = memo(function RankRow({ row, showBattles, waiting, last, onPress }: Props): ReactNode {
  const { brawler } = row;
  const averageRank = formatAverageRank(row.averageRank);
  const battles = formatNumber(row.battleCount);
  const label = [brawler.name, roleLabel(brawler.role), `평균 순위 ${averageRank}`, `전투 ${battles}`];
  return (
    <TableRow
      columns={rankColumns(showBattles)}
      // 모르는 역할은 이름이 비어 있다
      label={label.filter(Boolean).join(", ")}
      onPress={() => onPress(brawler.id)}
      dim={waiting}
      last={last}
      cells={{
        name: <BrawlerCell brawler={brawler} />,
        averageRank: <NumberCell strong>{averageRank}</NumberCell>,
        battleCount: <NumberCell>{battles}</NumberCell>,
      }}
    />
  );
});
