import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "~/ds/tokens";
import { useKeyboardHeight } from "~/platform/useKeyboardHeight";
import { Header, type HeaderProps } from "./Header";
import { HEADER_HEIGHT } from "./headerState";
import type { useScreenScroll } from "./useScreenScroll";

/** 목록 화면과 스크롤 화면이 함께 받는 것. */
export interface ScreenProps extends Omit<HeaderProps, "onPressCurrent"> {
  /** 머리줄 위에 오는 것. 화면 폭을 다 쓴다. */
  head?: ReactNode;
  /** 헤더 아래에 붙는 줄(표 머리줄 · 목차). 내용 안에 한 번, 붙은 사본(stuck)으로 한 번 그린다. */
  renderSticky?: (stuck: boolean) => ReactNode;
  /** 아래로 당기면 부른다. 끝날 때까지 동그라미가 돈다. */
  onRefresh?: () => Promise<unknown>;
}

interface Props extends HeaderProps, Pick<ReturnType<typeof useScreenScroll>, "headerStyle" | "stickyStyle"> {
  /** 붙은 머리줄의 사본. */
  sticky: ReactNode;
  children: ReactNode;
}

/** 상태 줄의 띠와 헤더, 그 아래에 붙는 머리줄, 스크롤되는 본문. */
export function ScreenShell({ sticky, headerStyle, stickyStyle, children, ...header }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  // 키보드가 떠도 창은 줄지 않는다. 틀을 줄여야 가린 줄까지 밀리고, 안드로이드가 적는 칸을 보이는 자리로 옮긴다
  const keyboard = useKeyboardHeight();
  return (
    <View style={styles.screen}>
      {/* 안드로이드의 읽기 도구는 위쪽 끝이 높은 것부터 읽는다. 메뉴가 먼저 읽히게 이 묶음을 본문보다 위에서 시작한다 */}
      <View testID="screen-top" collapsable={false} style={styles.top}>
        <Animated.View style={[{ marginTop: top }, headerStyle]}>
          {/* 먼저 그린다. 정렬 단추가 위로 넓힌 자리를 헤더가 덮어 메뉴의 누르는 높이가 줄지 않는다 */}
          {sticky ? (
            <Animated.View testID="sticky" aria-hidden collapsable={false} style={[styles.sticky, stickyStyle]}>
              {sticky}
            </Animated.View>
          ) : null}
          <Header {...header} />
        </Animated.View>
        <View testID="status-band" style={[styles.status, { height: top }]} />
      </View>
      <View testID="screen-body" style={[styles.body, { marginTop: top, marginBottom: keyboard && keyboard + bottom }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  top: { position: "absolute", top: 0, right: 0, left: 0, zIndex: 1, pointerEvents: "box-none" },
  // 흐름에서 뺀다. 붙지 않은 동안 헤더 아래에 빈 자리가 남으면 본문의 누름을 가로챈다
  sticky: { position: "absolute", top: HEADER_HEIGHT, right: 0, left: 0 },
  // 숨는 헤더가 이 뒤로 올라간다
  status: { position: "absolute", top: 0, right: 0, left: 0, backgroundColor: colors["header-bg"] },
  body: { flex: 1 },
});
