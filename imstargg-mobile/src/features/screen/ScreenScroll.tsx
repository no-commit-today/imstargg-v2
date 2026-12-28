import { useRef, type ReactNode } from "react";
import { RefreshControl, StyleSheet, View, type ScrollViewInstance } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { space } from "~/ds/tokens";
import { HEADER_HEIGHT } from "./headerState";
import { ScreenShell, type ScreenProps } from "./ScreenShell";
import { useRefresh, useScreenScroll } from "./useScreenScroll";

interface Props extends ScreenProps {
  /** 하단. 내용이 짧아도 화면 끝에 닿고, 제스처 막대의 자리는 하단이 스스로 칠한다. */
  footer?: ReactNode;
  children?: ReactNode;
}

/** 한 번에 다 그리는 화면. 화면 끝까지 닿는 띠가 있어 여백은 부르는 쪽이 Gutter 로 준다. */
export function ScreenScroll({ head, renderSticky, onRefresh, footer, children, ...header }: Props): ReactNode {
  const scroller = useRef<ScrollViewInstance>(null);
  const { bottom } = useSafeAreaInsets();
  const { onScroll, onHeadLayout, ...moved } = useScreenScroll();
  const refresh = useRefresh(onRefresh);
  return (
    <ScreenShell {...header} {...moved} sticky={renderSticky?.(true)} onPressCurrent={() => scroller.current?.scrollTo({ y: 0, animated: true })}>
      <Animated.ScrollView
        ref={scroller}
        testID="scroll"
        onScroll={onScroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={onRefresh ? <RefreshControl {...refresh} progressViewOffset={HEADER_HEIGHT} /> : undefined}
        contentContainerStyle={[styles.content, { paddingBottom: footer ? 0 : space[32] + bottom }]}
      >
        <View testID="screen-head" collapsable={false} onLayout={onHeadLayout}>{head}</View>
        {renderSticky?.(false)}
        {children}
        {footer ? <View style={styles.beforeFooter} /> : null}
        {footer}
      </Animated.ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: HEADER_HEIGHT },
  beforeFooter: { flexGrow: 1, minHeight: space[32] },
});
