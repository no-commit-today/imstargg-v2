import type { ReactNode } from "react";
import { roleLabel } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { StatsTier } from "@/domains/statistics/tier";
import { formatPercent } from "@/lib/format";
import { NumberCell } from "~/ds/table/cells";
import { TableRow } from "~/ds/table/TableRow";
import { TierBadge } from "~/ds/TierBadge";
import { BrawlerCell } from "./BrawlerCell";
import { brawlerColumns } from "./brawlerColumns";

type Props = {
  brawler: Brawler;
  tier: StatsTier;
  winRate: number;
  pickRate: number;
  showPickRate: boolean;
  /** 다른 조건을 받는 동안. delay-busy 를 지난 값이다. */
  waiting: boolean;
  last: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  onPress: (id: number) => void;
  /** 펼치면 줄 아래에 보이는 것. */
  detail: ReactNode;
};

/**
 * 티어가 있는 브롤러 표의 한 줄. 줄을 누르면 그 브롤러로 간다.
 * detail 이 그릴 때마다 새것이라 memo 는 이것을 부르는 화면의 줄이 갖는다.
 */
export function TierRow({ brawler, tier, winRate, pickRate, showPickRate, waiting, last, open, onToggle, onPress, detail }: Props): ReactNode {
  const winRateText = formatPercent(winRate);
  const pickRateText = formatPercent(pickRate);
  const label = [brawler.name, roleLabel(brawler.role), `티어 ${tier}`, `승률 ${winRateText}`, `픽률 ${pickRateText}`];
  return (
    <TableRow
      columns={brawlerColumns(showPickRate)}
      // 모르는 역할은 이름이 비어 있다
      label={label.filter(Boolean).join(", ")}
      onPress={() => onPress(brawler.id)}
      dim={waiting}
      last={last}
      cells={{
        name: <BrawlerCell brawler={brawler} />,
        tier: <TierBadge tier={tier} />,
        winRate: <NumberCell strong>{winRateText}</NumberCell>,
        pickRate: <NumberCell>{pickRateText}</NumberCell>,
      }}
      expand={{ open, label: `${brawler.name} 더 보기`, onToggle: () => onToggle(String(brawler.id)), detail }}
    />
  );
}
