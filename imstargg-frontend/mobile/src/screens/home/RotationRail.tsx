import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import type { RotationEvent } from "@/domains/event/model";
import { useStill } from "~/ds/motion";
import { sizes, space } from "~/ds/tokens";
import { useScreenReader } from "~/platform/useScreenReader";
import { RotationCard, RotationCardSkeleton } from "./RotationCard";
import { useFlow } from "./useFlow";

/** 이만큼까지는 한 화면에 다 들어 두 칸씩 놓는다. */
const STILL_COUNT = 4;
const GUTTER = sizes["gutter-mobile"];

/** 화면 끝까지 나가는 한 줄. 옆으로 민다. */
const Line = ({ testID, children }: { testID?: string; children: ReactNode }) => (
  <ScrollView testID={testID} horizontal showsHorizontalScrollIndicator={false} style={[styles.rail, styles.scroll]} contentContainerStyle={styles.line}>
    {children}
  </ScrollView>
);

type Props = { rotation: readonly RotationEvent[] };

/** 저절로 흐르고 손으로도 밀리는 한 줄. 끝없이 이어지게 같은 카드를 두 벌 놓는다. */
function FlowingLine({ rotation }: Props) {
  const { pan, moved, isCaught, onRailLayout, lapRef, onLapLayout } = useFlow({ count: rotation.length, start: GUTTER });
  const [room, setRoom] = useState(0);
  const measure = (event: LayoutChangeEvent) => {
    onRailLayout(event);
    setRoom(event.nativeEvent.layout.width);
  };
  const cards = rotation.map((one) => <RotationCard key={one.event.id} rotation={one} isCaught={isCaught} />);
  return (
    // 미리보기는 처음 준 touchAction 을 지운다. 폭을 잰 뒤 바뀌어야 줄 위의 세로 스크롤이 된다
    <GestureDetector gesture={pan} touchAction={room > 0 ? "pan-y" : "none"}>
      {/* 손은 가만히 있는 이 View 가 받는다. 움직이는 줄이 받으면 줄이 간 만큼 오른쪽이 듣지 않는다 */}
      <View testID="rail" collapsable={false} onLayout={measure} style={[styles.rail, styles.clip]}>
        <Animated.View testID="rail-line" style={[styles.moving, moved]}>
          <View ref={lapRef} collapsable={false} onLayout={onLapLayout} style={styles.lap}>{cards}</View>
          <View aria-hidden collapsable={false} style={styles.lap}>{cards}</View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/** 지금 진행 중인 이벤트. 다섯부터 한 줄로 흐르고, 움직임을 줄였거나 화면 읽기 도구를 쓰면 손으로만 민다. */
export function RotationRail({ rotation }: Props) {
  const still = useStill();
  const reading = useScreenReader();
  if (rotation.length <= STILL_COUNT) {
    return (
      <View style={styles.grid}>
        {rotation.map((one) => <View key={one.event.id} style={styles.half}><RotationCard rotation={one} fill /></View>)}
        {rotation.length % 2 ? <View style={styles.half} /> : null}
      </View>
    );
  }
  if (!still && !reading) return <FlowingLine rotation={rotation} />;
  return <Line testID="rail">{rotation.map((one) => <RotationCard key={one.event.id} rotation={one} />)}</Line>;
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
  // 위아래 4 는 카드가 닿는 범위를 넓힐 자리다. 줄은 밖으로 나간 hitSlop 을 자른다
  rail: { marginHorizontal: -GUTTER, marginVertical: -space[4] },
  scroll: { flexGrow: 0 },
  line: { gap: space[8], paddingHorizontal: GUTTER, paddingVertical: space[4] },
  clip: { overflow: "hidden", paddingVertical: space[4] },
  moving: { flexDirection: "row" },
  lap: { flexDirection: "row", flexShrink: 0, gap: space[8], minWidth: "100%", paddingRight: space[8] },
});
