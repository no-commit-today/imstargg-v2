import { memo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import type { ClubRanking } from "@/domains/ranking/model";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { NameCell, NumberCell } from "~/ds/table/cells";
import { columnWidth, TROPHY_WIDTH, type TableColumn } from "~/ds/table/columns";
import { RankCell, rankText } from "~/ds/table/RankCell";
import { TableRow } from "~/ds/table/TableRow";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";

const RANK_WIDTH = 56;

export const CLUB_RANKING_COLUMNS: readonly TableColumn<"rank" | "name" | "trophies">[] = [
  { key: "rank", title: "순위", width: RANK_WIDTH, align: "center" },
  { key: "name", title: "클럽", width: "fill" },
  { key: "trophies", title: "트로피", width: TROPHY_WIDTH },
];

/** 이름 칸에서 글 밖의 것: 왼쪽 8 · 배지 32 · 사이 8 · 오른쪽 4. */
const BESIDE_NAME = 52;
/** 1배에서 잰 넓은 글자의 열 자 태그와 '· 멤버 30/30' 의 폭. */
const TAG_AND_MEMBERS = 156.5;

/** 이름 아래에 열 자 태그와 멤버 수가 함께 드는가. 줄마다 달라지지 않게 화면이 한 번 정한다. */
export const clubTagFits = (tableWidth: number, scale: number): boolean =>
  TAG_AND_MEMBERS * scale + space[4] <= tableWidth - RANK_WIDTH - columnWidth(TROPHY_WIDTH, scale) - BESIDE_NAME;

type Props = {
  ranking: ClubRanking;
  /** clubTagFits 의 답. 거짓이면 멤버 수만 둔다. */
  showTag: boolean;
  /** 다른 국가를 받는 동안의 앞 줄. */
  dim: boolean;
  last: boolean;
  /** 바뀌면 모든 줄이 다시 그려진다. */
  onPress: (tag: string) => void;
};

/** 클럽 랭킹의 한 줄. 누르면 클럽으로 간다. */
export const ClubRankingRow = memo(function ClubRankingRow({ ranking, showTag, dim, last, onPress }: Props): ReactNode {
  const { rank, rankChange, tag, name, badgeImageUrl, memberCount, trophies } = ranking;
  // 지난 랭킹에 없던 줄은 변동이 null 로 온다
  const change = rankChange ?? "new";
  const members = `멤버 ${memberCount}/${CLUB_MAX_MEMBERS}`;
  const count = formatNumber(trophies);
  return (
    <TableRow
      columns={CLUB_RANKING_COLUMNS}
      label={[rankText(rank, change), name, members, `트로피 ${count}`].join(", ")}
      onPress={() => onPress(tag)}
      dim={dim}
      last={last}
      cells={{
        rank: <RankCell rank={rank} change={change} />,
        name: (
          <NameCell
            leading={<BrawlerAvatar decorative type="club" name={name} imageUrl={badgeImageUrl} />}
            name={name}
            sub={
              showTag ? (
                <View style={styles.sub}>
                  <Text type="data" color="ink-3" lines={1} style={styles.tag}>{tag}</Text>
                  <Text type="data" color="ink-3" style={styles.members}>{`· ${members}`}</Text>
                </View>
              ) : (
                members
              )
            }
          />
        ),
        trophies: <NumberCell strong>{count}</NumberCell>,
      }}
    />
  );
});

const styles = StyleSheet.create({
  sub: { flexDirection: "row", gap: space[4] },
  // 넓은 글자만 이어진 태그는 딱 맞는 폭에서 조금 넘친다. 멤버 수를 밀지 않고 끝이 준다
  tag: { flexShrink: 1 },
  // 기기의 글자는 저절로 줄지 않는다. 미리보기도 같게 한다
  members: { flexShrink: 0 },
});
