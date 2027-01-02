import { useIsFocused } from "expo-router";
import type { ReactNode } from "react";
import { ScreenShownContext } from "~/ds/overlay/Overlay";

/** 화면마다 감싼다. 아래에 깔린 화면도 살아 있으므로 지금 보이는지를 떠 있는 창에 알린다. */
export function ScreenProviders({ children }: { children: ReactNode }) {
  return <ScreenShownContext value={useIsFocused()}>{children}</ScreenShownContext>;
}
