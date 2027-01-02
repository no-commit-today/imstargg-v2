import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, type Metrics } from "react-native-safe-area-context";
import { FontScaleProvider } from "~/ds/fontScale";
import { OverlayRoot } from "~/ds/overlay/OverlayRoot";

type Props = {
  client: QueryClient;
  /** 지금 화면의 주소. 바뀌면 떠 있는 창이 모두 닫힌다. */
  location: string;
  /** 기기가 알려 주기 전에 쓸 화면 크기와 안전 영역. */
  initialMetrics?: Metrics;
  children: ReactNode;
};

/** 화면이 기대는 것을 한 차례로 감싼다. 앱과 시험의 뿌리가 함께 쓴다. */
export function RootProviders({ client, location, initialMetrics, children }: Props) {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={initialMetrics}>
        <QueryClientProvider client={client}>
          <FontScaleProvider>
            {/* 창은 여기에 그려지므로 창 안에서도 쓰는 것은 모두 이보다 바깥에 둔다 */}
            <OverlayRoot location={location}>{children}</OverlayRoot>
          </FontScaleProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
