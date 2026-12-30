import type { ReactNode } from "react";
import { View } from "react-native";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { NameCell, NumberCell } from "~/ds/table/cells";
import { AVERAGE_RANK_WIDTH, LAST_BATTLES_WIDTH, TROPHY_WIDTH, type TableColumn } from "~/ds/table/columns";
import { RankCell } from "~/ds/table/RankCell";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { MEMBER_COLUMNS } from "~/screens/club/clubView";
import { MemberRow, WaitingRow } from "~/screens/club/MemberRow";
import { BRAWLER_TABLES } from "./brawlers";
import { CLUB } from "./heads";
import { ENEMY_TABLES } from "./matchups";
import { OWNED_TABLES } from "./ownedBrawlers";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;

/** 표는 놓인 자리의 폭을 다 쓴다. */
const Wide = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <View aria-busy={busy} style={{ width: "100%" }}>{children}</View>;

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
  { key: "averageRank", title: "평균 순위", width: AVERAGE_RANK_WIDTH, sortable: true, description: "전투를 마친 순위의 평균이에요. 작을수록 좋아요." },
  { key: "battles", title: "전투", width: LAST_BATTLES_WIDTH, sortable: true },
] as const satisfies readonly TableColumn[];

export const TABLES = {
  ...BRAWLER_TABLES,
  ...ENEMY_TABLES,
  ...OWNED_TABLES,
  "ranking-head": <Wide><TableHead columns={RANKING_COLUMNS} /></Wide>,
  "ranking-first": (
    <Wide>
      <TableRow
        columns={RANKING_COLUMNS}
        label="1위, Moonlight, 별빛 클럽, 트로피 98,412"
        onPress={ignore}
        cells={{
          rank: <RankCell rank={1} change={0} />,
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
          rank: <RankCell rank={5} change={0} />,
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
          rank: <RankCell rank={5} change={0} />,
          name: <NameCell leading={<BrawlerAvatar decorative type="club" name="브롤 연구소" imageUrl={`${CDN}/club/badge/8000021.png`} />} name="브롤 연구소" />,
          trophies: <NumberCell strong>1,024,330</NumberCell>,
        }}
      />
    </Wide>
  ),
  "member-head": <Wide><TableHead columns={MEMBER_COLUMNS} sort={{ key: "trophies", order: "descending" }} onSort={ignore} /></Wide>,
  "member-row": <Wide><MemberRow member={CLUB.members[0]!} last={false} onPress={ignore} /></Wide>,
  "member-waiting": <Wide busy><WaitingRow width={72} last={false} /></Wide>,
  "average-rank-head": <Wide><TableHead columns={AVERAGE_RANK_COLUMNS} sort={{ key: "averageRank", order: "ascending" }} onSort={ignore} /></Wide>,
} satisfies Record<string, ReactNode>;
