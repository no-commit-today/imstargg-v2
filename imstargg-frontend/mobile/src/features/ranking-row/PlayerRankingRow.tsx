import { memo, type ReactNode } from "react";
import type { BrawlerRanking, PlayerRanking } from "@/domains/ranking/model";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { NameCell, NumberCell } from "~/ds/table/cells";
import type { TableColumn } from "~/ds/table/columns";
import { RankCell, rankText } from "~/ds/table/RankCell";
import { TableRow } from "~/ds/table/TableRow";

export const PLAYER_RANKING_COLUMNS: readonly TableColumn<"rank" | "name" | "trophies">[] = [
  { key: "rank", title: "순위", width: 56, align: "center" },
  { key: "name", title: "플레이어", width: "fill" },
  { key: "trophies", title: "트로피", width: 92 },
];

type Props = {
  ranking: PlayerRanking | BrawlerRanking;
  /** 다른 조건을 받는 동안의 앞 줄. */
  dim?: boolean;
  last?: boolean;
  /** 바뀌면 모든 줄이 다시 그려진다. */
  onPress: (tag: string) => void;
};

/** 플레이어와 브롤러별 랭킹의 한 줄. 누르면 플레이어로 간다. */
export const PlayerRankingRow = memo(function PlayerRankingRow({ ranking, dim, last, onPress }: Props): ReactNode {
  const { rank, rankChange, player, trophies } = ranking;
  const { tag, name, clubName, iconImageUrl } = player;
  // 지난 랭킹에 없던 줄은 변동이 null 로 온다
  const change = rankChange ?? "new";
  const club = clubName.trim() || "클럽 없음";
  const count = formatNumber(trophies);
  return (
    <TableRow
      columns={PLAYER_RANKING_COLUMNS}
      label={[rankText(rank, change), name, club, `트로피 ${count}`].join(", ")}
      onPress={() => onPress(tag)}
      dim={dim}
      last={last}
      cells={{
        rank: <RankCell rank={rank} change={change} />,
        name: <NameCell leading={<BrawlerAvatar decorative type="player" name={name} imageUrl={iconImageUrl} />} name={name} sub={club} />,
        trophies: <NumberCell strong>{count}</NumberCell>,
      }}
    />
  );
});
