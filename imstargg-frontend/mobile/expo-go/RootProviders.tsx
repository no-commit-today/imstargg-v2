import { useFonts } from "expo-font";
import type { ComponentProps } from "react";
import { FONTS } from "~/ds/fonts/loadFonts.web";
import { RootProviders as AppRootProviders } from "~/features/root/RootProviders";

/** Expo Go 에는 앱의 글꼴이 들어 있지 않다. 올린 뒤에 그린다. metro.config.js 가 EXPO_GO=1 일 때만 앱의 뿌리와 바꾼다. */
export function RootProviders(props: ComponentProps<typeof AppRootProviders>) {
  const [loaded, error] = useFonts(FONTS);
  return loaded || error ? <AppRootProviders {...props} /> : null;
}
