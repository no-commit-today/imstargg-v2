import { Stack, usePathname } from "expo-router";
import { useState } from "react";
import { StatusBar } from "react-native";
import { loadFonts } from "~/ds/fonts/loadFonts";
import { colors } from "~/ds/tokens";
import { RootProviders } from "~/features/root/RootProviders";
import { createQueryClient } from "~/platform/queryClient";
import { setUpQueryManagers } from "~/platform/queryManagers";

setUpQueryManagers();
loadFonts();

/** 다른 화면으로 바로 들어와도 그 아래에 홈을 깐다. */
export const unstable_settings = { anchor: "index" };

export default function RootLayout() {
  const [client] = useState(createQueryClient);
  const location = usePathname();
  return (
    <RootProviders client={client} location={location}>
      <StatusBar barStyle="light-content" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
    </RootProviders>
  );
}
