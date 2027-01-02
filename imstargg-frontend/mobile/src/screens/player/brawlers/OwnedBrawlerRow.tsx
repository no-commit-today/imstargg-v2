import { memo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { trophyBadge } from "@/domains/player/ownedBuild";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { OwnedRow } from "@/features/owned-brawlers/ownedRows";
import { formatNumber, formatPercent } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { GameImage } from "~/ds/GameImage";
import { NameCell, NoValue, NumberCell } from "~/ds/table/cells";
import { DetailList } from "~/ds/table/DetailList";
import { TableRow } from "~/ds/table/TableRow";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { ItemSlots } from "./ItemSlots";
import { OWNED_COLUMNS } from "./ownedColumns";

type Props = {
  row: OwnedRow;
  /** 시즌 통계가 있는가. 없으면 전투와 승률이 '–' 다. */
  hasStats: boolean;
  /** 응답의 글자 그대로('10.00')다. 없으면 항목을 두지 않는다. */
  trophyPercentile: string | undefined;
  /** 다른 시즌을 받는 동안. delay-busy 를 지난 값이다. */
  waiting: boolean;
  last: boolean;
  open: boolean;
  /** 작은 줄에 파워와 트로피가 함께 드는가. 들지 않으면 파워는 펼친 내용에 선다. */
  powerFits: boolean;
  onToggle: (id: string) => void;
  onPress: (id: number) => void;
};

/** 보유 브롤러 한 줄. 줄을 누르면 그 브롤러로 간다. */
export const OwnedBrawlerRow = memo(function OwnedBrawlerRow({ row, hasStats, trophyPercentile, waiting, last, open, powerFits, onToggle, onPress }: Props): ReactNode {
  const { brawler, owned, winRate } = row;
  const unused = row.battles === 0;
  const trophies = formatNumber(owned.trophies);
  const battles = hasStats ? formatNumber(row.battles) : null;
  const rate = winRate === null ? null : formatPercent(winRate);
  const label = [
    brawler.name,
    roleLabel(brawler.role),
    `파워 ${owned.power}`,
    `트로피 ${trophies}`,
    `전투 ${battles ?? "기록 없음"}`,
    `승률 ${rate ?? "기록 없음"}`,
  ];
  return (
    <TableRow
      columns={OWNED_COLUMNS}
      // 모르는 역할은 이름이 비어 있다
      label={label.filter(Boolean).join(", ")}
      onPress={() => onPress(brawler.id)}
      dim={unused || waiting}
      last={last}
      cells={{
        name: (
          <NameCell
            leading={<BrawlerAvatar decorative name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} />}
            name={brawler.name}
            sub={
              <View style={styles.sub}>
                <GameImage src={roleIconUrl(brawler.role)} style={[styles.role, WIDE_ROLES.has(brawler.role) && styles.wideRole, unused && styles.faded]} />
                <Text type="data" color="ink-3" lines={1} style={styles.numbers}>{powerFits ? `P${owned.power} · ${trophies}` : trophies}</Text>
              </View>
            }
          />
        ),
        battles: battles === null ? <NoValue /> : <NumberCell>{battles}</NumberCell>,
        winRate: rate === null ? <NoValue /> : <NumberCell strong>{rate}</NumberCell>,
      }}
      expand={{
        open,
        label: `${brawler.name} 더 보기`,
        onToggle: () => onToggle(String(brawler.id)),
        detail: <Detail row={row} hasStats={hasStats} trophyPercentile={trophyPercentile} powerFits={powerFits} />,
      }}
    />
  );
});

function Detail({ row, hasStats, trophyPercentile, powerFits }: Pick<Props, "row" | "hasStats" | "trophyPercentile" | "powerFits">) {
  const { brawler, owned, victories, defeats, draws } = row;
  const { src, prestige } = trophyBadge(owned.prestigeLevel, owned.trophies);
  return (
    <DetailList
      items={[
        { term: "빌드", full: true, value: <ItemSlots brawler={brawler} owned={owned} /> },
        ...(powerFits ? [] : [{ term: "파워", value: String(owned.power) }]),
        ...(trophyPercentile === undefined
          ? []
          : [{ term: "트로피 상위", description: METRIC_DESCRIPTION.brawlerTrophyPercentile, value: `${trophyPercentile}%` }]),
        { term: "최고 트로피", value: formatNumber(owned.highestTrophies) },
        { term: "승-패-무", value: hasStats ? `${victories}-${defeats}-${draws}` : <NoValue /> },
        {
          term: "프레스티지",
          value:
            prestige === 0 ? (
              "0"
            ) : (
              <View accessible role="img" aria-label={`프레스티지 ${prestige}`} style={styles.prestige}>
                <GameImage src={src} style={StyleSheet.absoluteFill} />
                <Text type="label" color="header-ink" fixed>{prestige}</Text>
              </View>
            ),
        },
      ]}
    />
  );
}

/** 그림이 높이보다 조금 넓은 역할. */
const WIDE_ROLES: ReadonlySet<BrawlerRole> = new Set<BrawlerRole>(["DAMAGE_DEALER", "ARTILLERY"]);

const styles = StyleSheet.create({
  sub: { flexDirection: "row", alignItems: "center", gap: space[4] },
  // 글자는 줄의 가운데보다 조금 위에 선다
  role: { width: 16, height: 16, marginBottom: space[2] },
  wideRole: { width: 17 },
  faded: { opacity: 0.45 },
  numbers: { flexShrink: 1 },
  prestige: { alignItems: "center", justifyContent: "center", width: 18, height: 18 },
});
