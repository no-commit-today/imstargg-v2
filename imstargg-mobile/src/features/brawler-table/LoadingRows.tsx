import type { ReactNode } from "react";
import { View } from "react-native";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { NameCell } from "~/ds/table/cells";
import { TableRow } from "~/ds/table/TableRow";
import { brawlerColumns } from "./brawlerColumns";

/** 줄마다의 이름의 폭. 좁은 화면에서는 이름 칸이 이보다 좁아 칸까지만 넓어진다. */
const NAMES = [72, 90, 56, 84, 64, 92, 60, 88, 76, 86, 68, 80];

/** 표의 줄이 올 자리. 머리는 진짜를 둔다. */
export function LoadingRows({ showPickRate }: { showPickRate: boolean }): ReactNode {
  const around = { paddingVertical: 3 * useFontScale() };
  return (
    <View testID="loading-brawlers" aria-busy>
      {NAMES.map((maxWidth, i) => (
        <TableRow
          key={i}
          columns={brawlerColumns(showPickRate)}
          last={i === NAMES.length - 1}
          cells={{
            name: (
              <NameCell
                leading={<Skeleton shape="portrait" />}
                name={<View style={[around, { maxWidth }]}><Skeleton height={14} /></View>}
                sub={<View style={around}><Skeleton width={16} height={12} /></View>}
              />
            ),
            tier: <Skeleton shape="avatar" width={24} height={24} corner={4} />,
            winRate: <Skeleton width={44} />,
            pickRate: <Skeleton width={36} />,
          }}
        />
      ))}
    </View>
  );
}
