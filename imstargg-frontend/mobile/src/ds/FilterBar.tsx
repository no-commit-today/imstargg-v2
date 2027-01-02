import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { sizes, space } from "./tokens";
import { TOUCH_MIN } from "./touch";

/** 거르는 셀렉트를 한 줄에 둔다. 넘치면 이 줄만 옆으로 밀리고, 좌우 여백만큼 밖으로 뻗어 화면 끝까지 밀린다. */
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.bar} contentContainerStyle={styles.items}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexGrow: 0,
    // 넘친 것을 자르는 줄 안에서는 hitSlop 이 듣지 않는다. 줄을 누르는 범위만큼 높이고 차지하는 높이는 셀렉트에 맞춘다
    height: TOUCH_MIN,
    marginVertical: (sizes["control-h"] - TOUCH_MIN) / 2,
    marginHorizontal: -sizes["gutter-mobile"],
  },
  items: { alignItems: "center", gap: space[8], paddingHorizontal: sizes["gutter-mobile"] },
});
