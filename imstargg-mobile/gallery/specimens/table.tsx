import type { ReactNode } from "react";
import { FlatList, View } from "react-native";
import { BrawlerAvatar, type Rarity } from "~/ds/BrawlerAvatar";
import { NameCell, NumberCell } from "~/ds/table/cells";
import { LAST_BATTLES_WIDTH, RATE_WIDTH, TROPHY_WIDTH, type TableColumn } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { MEMBER_COLUMNS } from "~/screens/club/clubView";
import { MemberRow, WaitingRow } from "~/screens/club/MemberRow";
import { BRAWLER_TABLES } from "./brawlers";
import { CLUB } from "./heads";
import { OWNED_TABLES } from "./ownedBrawlers";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;

/** 표는 놓인 자리의 폭을 다 쓴다. */
const Wide = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <View aria-busy={busy} style={{ width: "100%" }}>{children}</View>;

const Portrait = ({ id, name, rarity }: { id: number; name: string; rarity: Rarity }) => (
  <BrawlerAvatar decorative name={name} rarity={rarity} imageUrl={`${CDN}/brawler/portrait/${id}.webp`} />
);
const PlayerIcon = ({ id, name }: { id: number; name: string }) => (
  <BrawlerAvatar decorative type="player" name={name} imageUrl={`${CDN}/player/icon/${id}.png`} />
);

export const RANKING_COLUMNS = [
  { key: "rank", title: "순위", width: 56, align: "center" },
  { key: "name", title: "플레이어", width: "fill" },
  { key: "trophies", title: "트로피", width: 92 },
] as const satisfies readonly TableColumn[];
const CLUB_RANKING_COLUMNS = [
  { key: "rank", title: "순위", width: 56, align: "center" },
  { key: "name", title: "클럽", width: "fill" },
  { key: "trophies", title: "트로피", width: TROPHY_WIDTH },
] as const satisfies readonly TableColumn[];

const AVERAGE_RANK_COLUMNS = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "averageRank", title: "평균 순위", width: 80, sortable: true, description: "전투를 마친 순위의 평균이에요. 작을수록 좋아요." },
  { key: "battles", title: "전투", width: LAST_BATTLES_WIDTH, sortable: true },
] as const satisfies readonly TableColumn[];

const ENEMY_COLUMNS = [
  { key: "name", title: "상대", width: "fill" },
  { key: "winRate", title: "승률", width: RATE_WIDTH, description: "이 브롤러를 상대한 콜트의 승률이에요." },
  { key: "battles", title: "전투", width: LAST_BATTLES_WIDTH },
] as const satisfies readonly TableColumn[];

type Enemy = { id: number; name: string; rarity: Rarity; winRate: string; battles: string };
const THUNDER_FROG: Enemy = { id: 16000111, name: "선더 프로그", rarity: "legendary", winRate: "27.7%", battles: "39,660" };
const ENEMIES: readonly Enemy[] = [
  THUNDER_FROG,
  { id: 16000110, name: "빈스", rarity: "mythic", winRate: "32.9%", battles: "40,913" },
  { id: 16000069, name: "행크", rarity: "epic", winRate: "35.5%", battles: "28,682" },
  { id: 16000041, name: "루", rarity: "mythic", winRate: "37.4%", battles: "86,838" },
  { id: 16000090, name: "올리", rarity: "mythic", winRate: "37.5%", battles: "18,850" },
  { id: 16000051, name: "애쉬", rarity: "epic", winRate: "37.9%", battles: "19,109" },
  { id: 16000078, name: "멜로디", rarity: "mythic", winRate: "39.0%", battles: "172,799" },
  { id: 16000062, name: "버스터", rarity: "mythic", winRate: "39.4%", battles: "15,481" },
  { id: 16000100, name: "지지", rarity: "mythic", winRate: "39.5%", battles: "30,475" },
  { id: 16000031, name: "미스터 P", rarity: "mythic", winRate: "39.7%", battles: "66,510" },
];
const EnemyRow = ({ id, name, rarity, winRate, battles }: Enemy) => (
  <TableRow
    columns={ENEMY_COLUMNS}
    label={`${name}, 승률 ${winRate}, 전투 ${battles}`}
    onPress={ignore}
    cells={{
      name: <NameCell leading={<Portrait id={id} name={name} rarity={rarity} />} name={name} />,
      winRate: <NumberCell strong>{winRate}</NumberCell>,
      battles: <NumberCell>{battles}</NumberCell>,
    }}
  />
);

/** 대화상자에 담는 표. 머리는 밀리는 자리 밖에 두어 남긴다. */
export const ENEMY_TABLE = (
  <>
    <TableHead columns={ENEMY_COLUMNS} />
    <FlatList data={ENEMIES} keyExtractor={({ name }) => name} renderItem={({ item }) => <EnemyRow {...item} />} style={{ flexGrow: 0 }} />
  </>
);

export const TABLES = {
  ...BRAWLER_TABLES,
  ...OWNED_TABLES,
  "ranking-head": <Wide><TableHead columns={RANKING_COLUMNS} /></Wide>,
  "ranking-first": (
    <Wide>
      <TableRow
        columns={RANKING_COLUMNS}
        label="1위, Moonlight, 별빛 클럽, 트로피 98,412"
        onPress={ignore}
        cells={{
          rank: <TierBadge rank={1} />,
          name: <NameCell leading={<PlayerIcon id={28000624} name="Moonlight" />} name="Moonlight" sub="별빛 클럽" />,
          trophies: <NumberCell strong>98,412</NumberCell>,
        }}
      />
    </Wide>
  ),
  "ranking-fifth": (
    <Wide>
      <TableRow
        columns={RANKING_COLUMNS}
        label="5위, Nova, 별빛 클럽, 트로피 95,770"
        onPress={ignore}
        cells={{
          rank: <Text type="body-compact" color="ink-2">5</Text>,
          name: <NameCell leading={<PlayerIcon id={28000175} name="Nova" />} name="Nova" sub="별빛 클럽" />,
          trophies: <NumberCell strong>95,770</NumberCell>,
        }}
      />
    </Wide>
  ),
  "ranking-club": (
    <Wide>
      <TableRow
        columns={CLUB_RANKING_COLUMNS}
        label="5위, 브롤 연구소, 트로피 1,024,330"
        onPress={ignore}
        cells={{
          rank: <Text type="body-compact" color="ink-2">5</Text>,
          name: <NameCell leading={<BrawlerAvatar decorative type="club" name="브롤 연구소" imageUrl={`${CDN}/club/badge/8000021.png`} />} name="브롤 연구소" />,
          trophies: <NumberCell strong>1,024,330</NumberCell>,
        }}
      />
    </Wide>
  ),
  "member-head": <Wide><TableHead columns={MEMBER_COLUMNS} sort={{ key: "trophies", order: "descending" }} onSort={ignore} /></Wide>,
  "member-row": <Wide><MemberRow member={CLUB.members[0]!} last={false} onPress={ignore} /></Wide>,
  "member-waiting": <Wide busy><WaitingRow width={72} last={false} /></Wide>,
  "enemy-head": <Wide><TableHead columns={ENEMY_COLUMNS} /></Wide>,
  "enemy-row": <Wide><EnemyRow {...THUNDER_FROG} /></Wide>,
  "enemy-seven-digits": <Wide><EnemyRow {...THUNDER_FROG} battles="1,234,567" /></Wide>,
  "average-rank-head": <Wide><TableHead columns={AVERAGE_RANK_COLUMNS} sort={{ key: "averageRank", order: "ascending" }} onSort={ignore} /></Wide>,
} satisfies Record<string, ReactNode>;
