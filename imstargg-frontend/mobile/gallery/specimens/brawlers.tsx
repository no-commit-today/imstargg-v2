import { useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { useFontScale } from "~/ds/fontScale";
import { NameCell } from "~/ds/table/cells";
import type { TableColumn } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { space } from "~/ds/tokens";
import { brawlerColumns, pickRateFits } from "~/features/brawler-table/brawlerColumns";
import { LoadingRows } from "~/features/brawler-table/LoadingRows";
import { BrawlerDetail, BrawlerRow } from "~/screens/brawlers/BrawlerRow";
import { EnemyPins } from "~/screens/brawlers/HardEnemies";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;

/** 좌우 여백 안의 폭을 다 쓴다. */
const Wide = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <View aria-busy={busy} style={{ width: "100%" }}>{children}</View>;

const brawlerOf = (id: number, name: string, rarity: BrawlerRarity, role: BrawlerRole): Brawler => ({
  id,
  name,
  rarity,
  role,
  portraitImageUrl: `${CDN}/brawler/portrait/${id}.webp`,
  pinImageUrl: `${CDN}/brawler/pin/${id}.webp`,
});
const rowOf = (brawler: Brawler, winRate: number, pickRate: number): BrawlerStatsRow => ({
  brawler,
  tier: "S",
  tierScore: 80,
  winRate,
  pickRate,
  starPlayerRate: 0.182,
  battleCount: 120_640,
  banRate: 0.041,
});
const EL_PRIMO = brawlerOf(16000010, "엘 프리모", "RARE", "TANK");
const COLT_ROW = rowOf(brawlerOf(16000001, "콜트", "RARE", "DAMAGE_DEALER"), 0.558, 0.094);
const EL_PRIMO_ROW = rowOf(EL_PRIMO, 1, 0.001);
const ENEMIES = [brawlerOf(16000002, "불", "RARE", "TANK"), brawlerOf(16000018, "대릴", "SUPER_RARE", "TANK"), EL_PRIMO];
/** 이름이 긴 셋. 폭 360 에서 글자를 조금만 키워도 두 줄이 된다. */
const LONG_ENEMIES = [
  brawlerOf(16000009, "다이너마이크", "SUPER_RARE", "ARTILLERY"),
  brawlerOf(16000111, "선더 프로그", "LEGENDARY", "ARTILLERY"),
  EL_PRIMO,
];

/** 화면처럼 폭과 배율로 픽률의 열을 정한다. */
export function Fitting({ busy, children }: { busy?: boolean; children: (showPickRate: boolean) => ReactNode }) {
  const { width } = useWindowDimensions();
  return <Wide busy={busy}>{children(pickRateFits(width - space[16] * 2, useFontScale()))}</Wide>;
}

const Head = ({ busy, showPickRate }: { busy?: boolean; showPickRate: boolean }) => (
  <TableHead columns={brawlerColumns(showPickRate)} sort={{ key: "tier", order: "descending" }} onSort={ignore} busy={busy} />
);
/** 펼치면 상대를 조회하므로 닫아 둔다. 펼친 내용은 Detail 이 보인다. */
const Row = ({ row, last = false, showPickRate }: { row: BrawlerStatsRow; last?: boolean; showPickRate: boolean }) => (
  <BrawlerRow
    row={row}
    filter={{ tierRange: "RANKED_MASTERS_PLUS", patchDate: "2026-11-11" }}
    showBan
    showPickRate={showPickRate}
    waiting={false}
    last={last}
    open={false}
    onToggle={ignore}
    onPress={ignore}
  />
);
const Table = ({ showPickRate }: { showPickRate: boolean }) => (
  <>
    <Head showPickRate={showPickRate} />
    <Row row={COLT_ROW} showPickRate={showPickRate} />
    <Row row={EL_PRIMO_ROW} last showPickRate={showPickRate} />
  </>
);

const DETAIL_COLUMNS = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "toggle", title: "", width: 44 },
] as const satisfies readonly TableColumn[];
/** 이름과 단추뿐인 줄. 누르면 상대를 끼운 내용이 열린다. */
function Detail({ showPickRate }: { showPickRate: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Wide>
      <TableRow
        columns={DETAIL_COLUMNS}
        cells={{ name: <NameCell name="콜트" /> }}
        expand={{
          open,
          label: "콜트 더 보기",
          onToggle: () => setOpen(!open),
          detail: <BrawlerDetail row={COLT_ROW} showBan showPickRate={showPickRate} enemies={<EnemyPins enemies={ENEMIES} onPress={ignore} />} />,
        }}
      />
    </Wide>
  );
}

export const BRAWLER_TABLES = {
  "brawler-head": <Fitting>{(fits) => <Head showPickRate={fits} />}</Fitting>,
  "brawler-head-busy": <Fitting busy>{(fits) => <Head busy showPickRate={fits} />}</Fitting>,
  "brawler-row": <Fitting>{(fits) => <Row row={COLT_ROW} showPickRate={fits} />}</Fitting>,
  "brawler-detail": <Detail showPickRate />,
  brawlers: <Fitting>{(fits) => <Table showPickRate={fits} />}</Fitting>,
  "brawler-narrow": <Wide><Table showPickRate={false} /></Wide>,
  "brawler-narrow-detail": <Detail showPickRate={false} />,
  "brawler-long-enemies": <View style={{ width: 240 }}><EnemyPins enemies={LONG_ENEMIES} onPress={ignore} /></View>,
  "brawler-waiting": <Wide><LoadingRows showPickRate /></Wide>,
} satisfies Record<string, ReactNode>;
