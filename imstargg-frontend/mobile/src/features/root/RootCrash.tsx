import type { ErrorBoundaryProps } from "expo-router";
import { StatusBar, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "~/ds/Button";
import { FontScaleProvider } from "~/ds/fontScale";
import { PageState } from "~/ds/StateView";
import { colors, sizes, space } from "~/ds/tokens";

/**
 * 뿌리가 멈췄다. 떠 있는 창은 화면의 경계 밖에 그려져 창 안의 오류도 여기까지 온다. 없으면 앱이 꺼진다.
 * `RootProviders` 의 밖이라 헤더도 조회도 없다. 다시 시도하면 뿌리가 새로 붙어 창이 닫히고 홈부터 선다.
 */
export function RootCrash({ retry }: ErrorBoundaryProps) {
  const { top } = useSafeAreaInsets();
  return (
    <FontScaleProvider>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.page, { paddingTop: top + space[16] }]}>
        <PageState
          type="error"
          title="문제가 발생했어요"
          actions={<Button variant="primary" icon="refresh-cw" onPress={() => void retry()}>다시 시도</Button>}
        />
      </View>
    </FontScaleProvider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: sizes["gutter-mobile"], backgroundColor: colors.canvas },
});
