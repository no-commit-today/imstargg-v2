import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { sizes } from "~/ds/tokens";

/** 넓은 화면에서 내용이 차지하는 폭. 좌우 여백까지다. */
export const CONTENT_MAX = 600;

/** 내용이 서는 자리. 띠는 화면 끝까지 닿으므로 스크롤 전체가 아니라 내용마다 감싼다. */
export function Gutter({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }): ReactNode {
  return <View style={[styles.gutter, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  gutter: { width: "100%", maxWidth: CONTENT_MAX, alignSelf: "center", paddingHorizontal: sizes["gutter-mobile"] },
});
