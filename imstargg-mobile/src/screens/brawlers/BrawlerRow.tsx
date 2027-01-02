import { memo, type ReactNode } from "react";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { StatsFilter } from "@/domains/statistics/queries";
import { formatNumber, formatPercent } from "@/lib/format";
import { NoValue } from "~/ds/table/cells";
import { DetailList } from "~/ds/table/DetailList";
import { TierRow } from "~/features/brawler-table/TierRow";
import { HardEnemies } from "./HardEnemies";

type Props = {
  row: BrawlerStatsRow;
  /** 보이는 표의 조건. 펼치면 이것으로 상대를 묻는다. */
  filter: StatsFilter;
  /** 밴률이 있는 표인가. 줄 하나가 아니라 표 전체로 정한다. */
  showBan: boolean;
  showPickRate: boolean;
  /** 다른 조건을 받는 동안. delay-busy 를 지난 값이다. */
  waiting: boolean;
  last: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  onPress: (id: number) => void;
};

/** 브롤러 표의 한 줄. 줄을 누르면 그 브롤러로 간다. */
export const BrawlerRow = memo(function BrawlerRow({ row, filter, showBan, showPickRate, waiting, last, open, onToggle, onPress }: Props): ReactNode {
  const { brawler, tier, winRate, pickRate } = row;
  return (
    <TierRow
      brawler={brawler}
      tier={tier}
      winRate={winRate}
      pickRate={pickRate}
      showPickRate={showPickRate}
      waiting={waiting}
      last={last}
      open={open}
      onToggle={onToggle}
      onPress={onPress}
      detail={
        <BrawlerDetail
          row={row}
          showBan={showBan}
          showPickRate={showPickRate}
          enemies={<HardEnemies brawlerId={brawler.id} filter={filter} onPress={onPress} />}
        />
      }
    />
  );
});

type DetailProps = Pick<Props, "row" | "showBan" | "showPickRate"> & {
  /** 상대하기 어려운 브롤러의 자리. */
  enemies: ReactNode;
};

/** 줄을 펼치면 보이는 것. */
export function BrawlerDetail({ row, showBan, showPickRate, enemies }: DetailProps): ReactNode {
  const { pickRate, banRate, battleCount } = row;
  return (
    <DetailList
      items={[
        ...(showPickRate ? [] : [{ term: "픽률", description: METRIC_DESCRIPTION.pickRate, value: formatPercent(pickRate) }]),
        ...(showBan ? [{ term: "밴률", description: METRIC_DESCRIPTION.banRate, value: banRate === null ? <NoValue /> : formatPercent(banRate) }] : []),
        { term: "전투", value: formatNumber(battleCount) },
        { term: "상대하기 어려운 브롤러", full: true, value: enemies },
      ]}
    />
  );
}
