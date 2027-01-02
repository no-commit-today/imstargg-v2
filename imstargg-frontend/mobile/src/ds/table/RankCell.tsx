import { use, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { formatNumber } from "@/lib/format";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { DimContext } from "./cells";

/** 지난 랭킹에서 옮겨 온 계단 수. 양수가 오름이고, new 는 지난 랭킹에 없던 줄이다. */
export type RankChange = number | "new";

/** 바뀐 줄에 보이는 글과 읽는 글. 그대로면 없다. */
function changeOf(change: RankChange) {
  if (change === 0) return null;
  if (change === "new") return { mark: "신규", spoken: "신규 진입", tone: "ink-3" } as const;
  const steps = formatNumber(Math.abs(change));
  return change > 0 ? ({ mark: `▲${steps}`, spoken: `${steps}계단 오름`, tone: "up" } as const) : ({ mark: `▼${steps}`, spoken: `${steps}계단 내림`, tone: "down" } as const);
}

/** 줄을 읽는 문장에 넣는 순위와 변동. */
export function rankText(rank: number, change: RankChange): string {
  const moved = changeOf(change);
  return moved ? `${rank}위, ${moved.spoken}` : `${rank}위`;
}

/** 순위 칸. 1 · 2 · 3 은 배지이고, 바뀐 줄에만 아래에 변동을 적는다. 읽는 글은 줄이 rankText 로 적는다. */
export function RankCell({ rank, change }: { rank: number; change: RankChange }): ReactNode {
  const dim = use(DimContext);
  const moved = changeOf(change);
  return (
    <View style={styles.cell}>
      {rank === 1 || rank === 2 || rank === 3 ? <TierBadge rank={rank} /> : <Text type="body-compact" color={dim ? "ink-3" : "ink-2"}>{String(rank)}</Text>}
      {moved ? <Text type="rank-delta" color={dim ? "ink-3" : moved.tone}>{moved.mark}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { alignItems: "center", minWidth: 28 },
});
