import { Stack, usePathname } from "expo-router";
import { useState } from "react";
import { StatusBar } from "react-native";
import { loadFonts } from "~/ds/fonts/loadFonts";
import { useStill } from "~/ds/motion";
import { colors } from "~/ds/tokens";
import { RootProviders } from "~/features/root/RootProviders";
import { ScreenProviders } from "~/features/root/ScreenProviders";
import { UpdateScreen } from "~/features/root/UpdateScreen";
import { ScreenCrash } from "~/features/screen/ScreenCrash";
import { useOutdated } from "~/platform/minimumVersion";
import { createQueryClient } from "~/platform/queryClient";
import { setUpQueryManagers } from "~/platform/queryManagers";

setUpQueryManagers();
loadFonts();

/** 다른 화면으로 바로 들어와도 그 아래에 홈을 깐다. 화면 하나가 멈추면 그 화면만 오류가 된다. */
export const unstable_settings = { anchor: "index", screenErrorBoundary: ScreenCrash };

/** 뿌리와 떠 있는 창 안의 오류. */
export { RootCrash as ErrorBoundary } from "~/features/root/RootCrash";

export default function RootLayout() {
  const [client] = useState(createQueryClient);
  const location = usePathname();
  const still = useStill();
  const outdated = useOutdated();
  return (
    <RootProviders client={client} location={location}>
      <StatusBar barStyle="light-content" />
      {/* 화면들 위에 덮으면 아래의 조회가 계속 돌고 뒤로 가기가 아래 화면을 닫는다 */}
      {outdated ? (
        <UpdateScreen />
      ) : (
        // 가려진 화면은 모습만 남기고 조회 · 타이머 · 폴링을 멈춘다. 돌아오면 효과가 다시 돌고 낡은 조회만 받는다
        <Stack
          activityEnabled={1}
          screenLayout={({ children }) => <ScreenProviders>{children}</ScreenProviders>}
          screenOptions={{ headerShown: false, animation: still ? "none" : "default", contentStyle: { backgroundColor: colors.canvas } }}
        >
          {/* 결과는 같은 모양의 화면이라 옆에서 밀려오면 칸이 두 번 지나간다. 검색어가 없으면 위에서 정한 움직임을 덮지 않게 비운다 */}
          <Stack.Screen name="search" options={({ route: { params } }) => (params && "q" in params && params.q ? { animation: "none" } : {})} />
        </Stack>
      )}
    </RootProviders>
  );
}
