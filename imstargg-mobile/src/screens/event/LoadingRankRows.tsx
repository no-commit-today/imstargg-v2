import type { ReactNode } from "react";
import { View } from "react-native";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { NameCell } from "~/ds/table/cells";
import { TableRow } from "~/ds/table/TableRow";
import { rankColumns } from "./rankColumns";

/** 줄마다의 이름의 폭. 좁은 화면에서는 이름 칸이 이보다 좁아 칸까지만 넓어진다. */
const NAMES = [72, 90, 56, 84, 64, 92, 60, 88, 76, 86, 68, 80];

/** 순위형 표의 줄이 올 자리. 머리는 진짜를 둔다. */
export function LoadingRankRows({ showBattles }: { showBattles: boolean }): ReactNode {
  const around = { paddingVertical: 3 * useFontScale() };
  return (
    <View testID="loading-ranks" aria-busy>
      {NAMES.map((maxWidth, i) => (
        <TableRow
          key={i}
          columns={rankColumns(showBattles)}
          last={i === NAMES.length - 1}
          cells={{
            name: (
              <NameCell
                leading={<Skeleton shape="portrait" />}
                name={<View style={[around, { maxWidth }]}><Skeleton height={14} /></View>}
                sub={<View style={around}><Skeleton width={16} height={12} /></View>}
              />
            ),
            averageRank: <Skeleton width={36} />,
            battleCount: <Skeleton width={48} />,
          }}
        />
      ))}
    </View>
  );
}
