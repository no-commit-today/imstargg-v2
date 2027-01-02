import { useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import type { Brawler, BrawlerItem, Buffy } from "@/domains/brawler/model";
import type { PlayerBrawler } from "@/domains/player/model";
import type { OwnedRow, OwnedSortKey, RoleTotal } from "@/features/owned-brawlers/ownedRows";
import { useFontScale } from "~/ds/fontScale";
import { TableHead } from "~/ds/table/TableHead";
import { useExpandedRows } from "~/ds/table/useExpandedRows";
import { space } from "~/ds/tokens";
import { ItemSlots } from "~/screens/player/brawlers/ItemSlots";
import { OWNED_COLUMNS, powerFits, type OwnedColumn } from "~/screens/player/brawlers/ownedColumns";
import { OwnedBrawlerRow } from "~/screens/player/brawlers/OwnedBrawlerRow";
import { RoleFilter } from "~/screens/player/brawlers/RoleFilter";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;

/** 좌우 여백 안의 폭을 다 쓴다. */
const Wide = ({ children }: { children: ReactNode }) => <View style={{ width: "100%" }}>{children}</View>;

const brawlerOf = (id: number, name: string, role: BrawlerRole): Brawler => ({
  id,
  name,
  rarity: "RARE",
  role,
  portraitImageUrl: `${CDN}/brawler/portrait/${id}.webp`,
  pinImageUrl: null,
});
/** 버피를 가진 종류의 아이템은 버피 상태의 그림으로 온다. */
type ItemFolder = "gadget/buffy" | "starpower/buffy" | "hypercharge" | "gear";
const itemOf = (folder: ItemFolder, id: number, name: string, owned = true): { item: BrawlerItem; owned: boolean } => ({
  item: { id, name, imageUrl: `${CDN}/${folder}/${id}.webp`, rarity: null },
  owned,
});
const buffyOf = (type: Buffy["type"], folder: string, owned = true) => ({ item: { type, imageUrl: `${CDN}/brawler/${folder}/16000001.webp` }, owned });

const COLT = brawlerOf(16000001, "콜트", "DAMAGE_DEALER");
const OWNED_COLT: PlayerBrawler = {
  brawler: COLT,
  power: 11,
  rank: 1,
  trophies: 1248,
  highestTrophies: 1310,
  prestigeLevel: 2,
  gadgets: [itemOf("gadget/buffy", 23000273, "쾌속 장전기"), itemOf("gadget/buffy", 23000319, "실버 불렛")],
  starPowers: [itemOf("starpower/buffy", 23000077, "스피드 부츠"), itemOf("starpower/buffy", 23000138, "매그넘 스페셜")],
  hyperCharge: itemOf("hypercharge", 23000614, "쌍권총"),
  gears: [itemOf("gear", 62000000, "속도"), itemOf("gear", 62000003, "시야"), itemOf("gear", 62000001, "회복", false)],
  buffies: {
    gadget: buffyOf("GADGET", "buffy_gadget"),
    starPower: buffyOf("STAR_POWER", "buffy_starpower"),
    hyperCharge: buffyOf("HYPER_CHARGE", "buffy_hypercharge", false),
  },
};
const COLT_ROW: OwnedRow = { brawler: COLT, owned: OWNED_COLT, battles: 142, victories: 88, defeats: 52, draws: 2, winRate: 88 / 142 };
/** 응답은 그 브롤러의 기어를 모두 준다. 저장소의 그림은 여섯이라 하나를 되풀이한다. */
const SEVEN_GEARS = [
  ...OWNED_COLT.gears,
  itemOf("gear", 62000002, "대미지"),
  itemOf("gear", 62000004, "보호막", false),
  itemOf("gear", 62000017, "가젯 충전"),
  itemOf("gear", 62000000, "속도", false),
];

/** 화면처럼 폭과 배율로 파워의 자리를 정하고, 단추를 누르면 펼친다. */
function Line({ row }: { row: OwnedRow }) {
  const { width } = useWindowDimensions();
  const scale = useFontScale();
  const { expanded, toggle } = useExpandedRows();
  return (
    <Wide>
      <OwnedBrawlerRow
        row={row}
        hasStats
        trophyPercentile="4.52"
        waiting={false}
        last={false}
        open={expanded.has(String(row.brawler.id))}
        powerFits={powerFits(width - space[16] * 2, scale)}
        onToggle={toggle}
        onPress={ignore}
      />
    </Wide>
  );
}

export const OWNED_TABLES = {
  "owned-head": (
    <Wide>
      <TableHead<OwnedColumn, OwnedSortKey> columns={OWNED_COLUMNS} sort={{ key: "battles", order: "descending" }} onSort={ignore} />
    </Wide>
  ),
  "owned-row": <Line row={COLT_ROW} />,
  "owned-all-wins": <Line row={{ ...COLT_ROW, battles: 3, victories: 3, defeats: 0, draws: 0, winRate: 1 }} />,
  "owned-dim": (
    <Line
      row={{
        brawler: brawlerOf(16000002, "불", "TANK"),
        owned: { ...OWNED_COLT, power: 10, trophies: 918 },
        battles: 0,
        victories: 0,
        defeats: 0,
        draws: 0,
        winRate: null,
      }}
    />
  ),
  "owned-detail": <Line row={COLT_ROW} />,
  "owned-gears": <Line row={{ ...COLT_ROW, owned: { ...OWNED_COLT, gears: SEVEN_GEARS } }} />,
} satisfies Record<string, ReactNode>;

export const ITEM_SLOTS: Record<string, ReactNode> = {
  colt: <ItemSlots brawler={COLT} owned={OWNED_COLT} />,
};

const ROLE_TOTALS: readonly RoleTotal[] = [
  { role: null, battles: 679, winRate: 0.577 },
  { role: "TANK", battles: 126, winRate: 0.524 },
  { role: "DAMAGE_DEALER", battles: 238, winRate: 0.613 },
  { role: "ASSASSIN", battles: 33, winRate: 0.455 },
  { role: "MARKSMAN", battles: 132, winRate: 0.598 },
  { role: "ARTILLERY", battles: 0, winRate: null },
  { role: "CONTROLLER", battles: 40, winRate: 0.575 },
  { role: "SUPPORT", battles: 110, winRate: 0.573 },
];

function ChoosingRole() {
  const [role, choose] = useState<BrawlerRole | null>(null);
  return <Wide><RoleFilter totals={ROLE_TOTALS} value={role} onValueChange={choose} busy={false} /></Wide>;
}

export const ROLE_FILTER: Record<string, ReactNode> = {
  closed: <ChoosingRole />,
  open: <ChoosingRole />,
};
