import type { ReactNode } from "react";
import { View } from "react-native";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { NameCell } from "~/ds/table/cells";
import { TableRow } from "~/ds/table/TableRow";
import type { PLAYER_RANKING_COLUMNS } from "~/features/ranking-row/PlayerRankingRow";
import type { CLUB_RANKING_COLUMNS } from "./ClubRankingRow";

/** 줄마다의 이름의 폭. 좁은 화면에서는 이름 칸이 이보다 좁아 칸까지만 넓어진다. */
const NAMES = [72, 90, 56, 84, 64, 92, 60, 88, 76, 86, 68, 80, 72, 90];

/** 표의 줄이 올 자리. 머리는 진짜를 둔다. */
export function LoadingRows({ columns }: { columns: typeof PLAYER_RANKING_COLUMNS | typeof CLUB_RANKING_COLUMNS }): ReactNode {
  const around = { paddingVertical: 3 * useFontScale() };
  return (
    <View testID="loading-rankings" aria-busy>
      {NAMES.map((maxWidth, i) => (
        <TableRow
          key={i}
          columns={columns}
          last={i === NAMES.length - 1}
          cells={{
            rank: <Skeleton shape="avatar" width={24} height={24} corner={4} />,
            name: (
              <NameCell
                leading={<Skeleton shape="avatar" />}
                name={<View style={[around, { maxWidth }]}><Skeleton height={14} /></View>}
                sub={<View style={[around, { maxWidth: 64 }]}><Skeleton height={12} /></View>}
              />
            ),
            trophies: <Skeleton width={56} />,
          }}
        />
      ))}
    </View>
  );
}
