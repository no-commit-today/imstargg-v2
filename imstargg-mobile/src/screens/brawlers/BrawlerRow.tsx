import { memo, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { StatsFilter } from "@/domains/statistics/queries";
import { formatNumber, formatPercent } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { GameImage } from "~/ds/GameImage";
import { NameCell, NoValue, NumberCell } from "~/ds/table/cells";
import { DetailList } from "~/ds/table/DetailList";
import { TableRow } from "~/ds/table/TableRow";
import { TierBadge } from "~/ds/TierBadge";
import { brawlerColumns } from "./brawlerColumns";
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
  const { brawler, tier } = row;
  const winRate = formatPercent(row.winRate);
  const pickRate = formatPercent(row.pickRate);
  const label = [brawler.name, roleLabel(brawler.role), `티어 ${tier}`, `승률 ${winRate}`, `픽률 ${pickRate}`];
  return (
    <TableRow
      columns={brawlerColumns(showPickRate)}
      // 모르는 역할은 이름이 비어 있다
      label={label.filter(Boolean).join(", ")}
      onPress={() => onPress(brawler.id)}
      dim={waiting}
      last={last}
      cells={{
        name: (
          <NameCell
            leading={<BrawlerAvatar decorative name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} />}
            name={brawler.name}
            sub={<GameImage src={roleIconUrl(brawler.role)} style={[styles.role, WIDE_ROLES.has(brawler.role) && styles.wideRole]} />}
          />
        ),
        tier: <TierBadge tier={tier} />,
        winRate: <NumberCell strong>{winRate}</NumberCell>,
        pickRate: <NumberCell>{pickRate}</NumberCell>,
      }}
      expand={{
        open,
        label: `${brawler.name} 더 보기`,
        onToggle: () => onToggle(String(brawler.id)),
        detail: (
          <BrawlerDetail
            row={row}
            showBan={showBan}
            showPickRate={showPickRate}
            enemies={<HardEnemies brawlerId={brawler.id} filter={filter} onPress={onPress} />}
          />
        ),
      }}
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

/** 그림이 높이보다 조금 넓은 역할. */
const WIDE_ROLES: ReadonlySet<BrawlerRole> = new Set<BrawlerRole>(["DAMAGE_DEALER", "ARTILLERY"]);

const styles = StyleSheet.create({
  role: { width: 16, height: 16 },
  wideRole: { width: 17 },
});
