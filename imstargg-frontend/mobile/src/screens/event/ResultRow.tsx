import { memo, type ReactNode } from "react";
import { formatPercentPoint } from "@/domains/statistics/compare";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { ResultStatsRow } from "@/domains/statistics/resultRows";
import { formatNumber, formatPercent } from "@/lib/format";
import { NoValue } from "~/ds/table/cells";
import { DetailList } from "~/ds/table/DetailList";
import { Text } from "~/ds/Text";
import { TierRow } from "~/features/brawler-table/TierRow";

type DetailProps = {
  row: ResultStatsRow;
  /** 밴률이 있는 표인가. 줄 하나가 아니라 표 전체로 정한다. */
  showBan: boolean;
  showPickRate: boolean;
  /** 다른 조건을 받는 동안. delay-busy 를 지난 값이다. */
  waiting: boolean;
};

type Props = DetailProps & {
  last: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  onPress: (id: number) => void;
};

/** 결과형 이벤트의 표의 한 줄. 줄을 누르면 그 브롤러로 간다. */
export const ResultRow = memo(function ResultRow({ row, showBan, showPickRate, waiting, last, open, onToggle, onPress }: Props): ReactNode {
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
      detail={<ResultDetail row={row} showBan={showBan} showPickRate={showPickRate} waiting={waiting} />}
    />
  );
});

/** 줄을 펼치면 보이는 것. */
export function ResultDetail({ row, showBan, showPickRate, waiting }: DetailProps): ReactNode {
  const { pickRate, banRate, diff, overallWinRate, battleCount } = row;
  return (
    <DetailList
      items={[
        ...(showPickRate ? [] : [{ term: "픽률", description: METRIC_DESCRIPTION.pickRate, value: formatPercent(pickRate) }]),
        ...(showBan ? [{ term: "밴률", description: METRIC_DESCRIPTION.banRate, value: rateOf(banRate) }] : []),
        {
          term: "전체 대비",
          description: METRIC_DESCRIPTION.overallDiff,
          value: diff === null ? <NoValue /> : <Text type="body-compact-strong" color={waiting ? "ink-3" : colorOf(diff)}>{formatPercentPoint(diff)}</Text>,
        },
        { term: "전체 승률", value: rateOf(overallWinRate) },
        { term: "전투", value: formatNumber(battleCount) },
      ]}
    />
  );
}

const rateOf = (rate: number | null) => (rate === null ? <NoValue /> : formatPercent(rate));

function colorOf(diff: number) {
  if (diff === 0) return "ink-2";
  return diff > 0 ? "up" : "down";
}
