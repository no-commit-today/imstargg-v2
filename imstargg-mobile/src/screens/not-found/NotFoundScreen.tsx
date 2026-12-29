import { useRouter } from "expo-router";
import { StyleSheet } from "react-native";
import { routes } from "@/lib/routes";
import { Button } from "~/ds/Button";
import { PageState } from "~/ds/StateView";
import { space } from "~/ds/tokens";
import { Gutter } from "~/features/screen/Gutter";
import { ScreenScroll } from "~/features/screen/ScreenScroll";

/** 없는 주소로 왔다. */
export function NotFoundScreen() {
  const router = useRouter();
  return (
    <ScreenScroll menu={null}>
      <Gutter style={styles.page}>
        <PageState
          type="not-found"
          code="404"
          title="페이지를 찾을 수 없어요"
          actions={<Button variant="primary" role="link" onPress={() => router.dismissTo(routes.home())}>홈으로</Button>}
        />
      </Gutter>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({ page: { paddingTop: space[16] } });
