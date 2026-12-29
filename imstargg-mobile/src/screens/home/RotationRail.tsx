import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import type { RotationEvent } from "@/domains/event/model";
import { sizes, space } from "~/ds/tokens";
import { RotationCard, RotationCardSkeleton } from "./RotationCard";

/** 이만큼까지는 한 화면에 다 들어 두 칸씩 놓는다. */
const STILL_COUNT = 4;
const GUTTER = sizes["gutter-mobile"];

/** 화면 끝까지 나가는 한 줄. 옆으로 민다. */
const Line = ({ testID, children }: { testID?: string; children: ReactNode }) => (
  <ScrollView testID={testID} horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.line}>
    {children}
  </ScrollView>
);

/** 지금 진행 중인 이벤트. 다섯부터 한 줄로 늘어놓는다. */
export function RotationRail({ rotation }: { rotation: readonly RotationEvent[] }) {
  if (rotation.length > STILL_COUNT) {
    return <Line testID="rail">{rotation.map((one) => <RotationCard key={one.event.id} rotation={one} />)}</Line>;
  }
  return (
    <View style={styles.grid}>
      {rotation.map((one) => <View key={one.event.id} style={styles.half}><RotationCard rotation={one} /></View>)}
      {rotation.length % 2 ? <View style={styles.half} /> : null}
    </View>
  );
}

/** 받는 동안의 줄. */
export const RotationRailSkeleton = () => (
  <View aria-busy>
    <Line>{[0, 1, 2, 3, 4].map((i) => <RotationCardSkeleton key={i} />)}</Line>
  </View>
);

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space[8] },
  half: { flexBasis: "40%", flexGrow: 1 },
  // 위아래 4 는 카드가 닿는 범위를 넓힐 자리다. 스크롤은 밖으로 나간 hitSlop 을 자른다
  rail: { flexGrow: 0, marginHorizontal: -GUTTER, marginVertical: -space[4] },
  line: { gap: space[8], paddingHorizontal: GUTTER, paddingVertical: space[4] },
});
