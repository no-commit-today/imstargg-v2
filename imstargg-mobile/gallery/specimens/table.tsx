import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { useFontScale } from "~/ds/fontScale";
import { AVERAGE_RANK_WIDTH, LAST_BATTLES_WIDTH, type TableColumn } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { space } from "~/ds/tokens";
import { PLAYER_RANKING_COLUMNS, PlayerRankingRow } from "~/features/ranking-row/PlayerRankingRow";
import { MEMBER_COLUMNS } from "~/screens/club/clubView";
import { MemberRow, WaitingRow } from "~/screens/club/MemberRow";
import { ClubRankingRow, clubTagFits } from "~/screens/rankings/ClubRankingRow";
import { LoadingRows as RankingLoadingRows } from "~/screens/rankings/LoadingRows";
import { BRAWLER_TABLES } from "./brawlers";
import { EVENT_TABLES } from "./event";
import { CLUB } from "./heads";
import { ENEMY_TABLES } from "./matchups";
import { OWNED_TABLES } from "./ownedBrawlers";
import { CLUB_RANKINGS, PLAYER_RANKINGS } from "./rankingRows";

const ignore = () => undefined;

/** 표는 놓인 자리의 폭을 다 쓴다. */
const Wide = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <View aria-busy={busy} style={{ width: "100%" }}>{children}</View>;

/** 화면처럼 폭과 배율로 태그를 둘지 정한다. */
function FittingClub() {
  const { width } = useWindowDimensions();
  return <Wide><ClubRankingRow ranking={CLUB_RANKINGS[1]!} showTag={clubTagFits(width - space[16] * 2, useFontScale())} dim={false} last={false} onPress={ignore} /></Wide>;
}

const AVERAGE_RANK_COLUMNS = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "averageRank", title: "평균 순위", width: AVERAGE_RANK_WIDTH, sortable: true, description: "전투를 마친 순위의 평균이에요. 작을수록 좋아요." },
  { key: "battles", title: "전투", width: LAST_BATTLES_WIDTH, sortable: true },
] as const satisfies readonly TableColumn[];

export const TABLES = {
  ...BRAWLER_TABLES,
  ...ENEMY_TABLES,
  ...OWNED_TABLES,
  ...EVENT_TABLES,
  "ranking-head": <Wide><TableHead columns={PLAYER_RANKING_COLUMNS} /></Wide>,
  "ranking-first": <Wide><PlayerRankingRow ranking={PLAYER_RANKINGS[0]!} onPress={ignore} /></Wide>,
  "ranking-second": <Wide><PlayerRankingRow ranking={PLAYER_RANKINGS[1]!} onPress={ignore} /></Wide>,
  "ranking-new": <Wide><PlayerRankingRow ranking={PLAYER_RANKINGS[10]!} onPress={ignore} /></Wide>,
  "ranking-club": <FittingClub />,
  "ranking-club-narrow": <Wide><ClubRankingRow ranking={CLUB_RANKINGS[1]!} showTag={false} dim={false} last={false} onPress={ignore} /></Wide>,
  "ranking-waiting": <Wide><RankingLoadingRows columns={PLAYER_RANKING_COLUMNS} /></Wide>,
  "member-head": <Wide><TableHead columns={MEMBER_COLUMNS} sort={{ key: "trophies", order: "descending" }} onSort={ignore} /></Wide>,
  "member-row": <Wide><MemberRow member={CLUB.members[0]!} last={false} onPress={ignore} /></Wide>,
  "member-waiting": <Wide busy><WaitingRow width={72} last={false} /></Wide>,
  "average-rank-head": <Wide><TableHead columns={AVERAGE_RANK_COLUMNS} sort={{ key: "averageRank", order: "ascending" }} onSort={ignore} /></Wide>,
} satisfies Record<string, ReactNode>;
