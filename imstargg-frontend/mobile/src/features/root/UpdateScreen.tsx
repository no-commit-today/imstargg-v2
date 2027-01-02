import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "~/ds/Button";
import { Gutter } from "~/ds/Gutter";
import { PageState } from "~/ds/StateView";
import { colors } from "~/ds/tokens";
import { openLink, STORE_URL } from "~/platform/openLink";

/** 이 버전은 더 쓸 수 없다. 갈 수 있는 곳이 없으므로 헤더도 두지 않는다. */
export function UpdateScreen() {
  const { top } = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <View testID="status-band" style={[styles.status, { height: top }]} />
      {/* 화면을 나눠 써 낮아져도 버튼까지 밀린다 */}
      <ScrollView contentContainerStyle={styles.content}>
        <Gutter>
          <PageState type="update" title="업데이트가 필요해요" actions={<Button variant="primary" onPress={() => openLink(STORE_URL)}>업데이트</Button>} />
        </Gutter>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  status: { backgroundColor: colors["header-bg"] },
  content: { flexGrow: 1, justifyContent: "center" },
});
