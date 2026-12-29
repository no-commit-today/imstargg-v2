import { Stack, usePathname } from "expo-router";
import { useState } from "react";
import { StatusBar } from "react-native";
import { loadFonts } from "~/ds/fonts/loadFonts";
import { useStill } from "~/ds/motion";
import { colors } from "~/ds/tokens";
import { RootProviders } from "~/features/root/RootProviders";
import { ScreenProviders } from "~/features/root/ScreenProviders";
import { createQueryClient } from "~/platform/queryClient";
import { setUpQueryManagers } from "~/platform/queryManagers";

setUpQueryManagers();
loadFonts();

/** 다른 화면으로 바로 들어와도 그 아래에 홈을 깐다. */
export const unstable_settings = { anchor: "index" };

export default function RootLayout() {
  const [client] = useState(createQueryClient);
  const location = usePathname();
  const still = useStill();
  return (
    <RootProviders client={client} location={location}>
      <StatusBar barStyle="light-content" />
      {/* 가려진 화면은 모습만 남기고 조회 · 타이머 · 폴링을 멈춘다. 돌아오면 효과가 다시 돌고 낡은 조회만 받는다 */}
      <Stack
        activityEnabled={1}
        screenLayout={({ children }) => <ScreenProviders>{children}</ScreenProviders>}
        screenOptions={{ headerShown: false, animation: still ? "none" : "default", contentStyle: { backgroundColor: colors.canvas } }}
      />
    </RootProviders>
  );
}
