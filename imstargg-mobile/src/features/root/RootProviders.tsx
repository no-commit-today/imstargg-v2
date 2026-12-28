import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { SafeAreaProvider, type Metrics } from "react-native-safe-area-context";
import { FontScaleProvider } from "~/ds/fontScale";

type Props = {
  client: QueryClient;
  /** 지금 화면의 주소. */
  location: string;
  /** 기기가 알려 주기 전에 쓸 화면 크기와 안전 영역. */
  initialMetrics?: Metrics;
  children: ReactNode;
};

/** 화면이 기대는 것을 한 차례로 감싼다. 앱과 시험의 뿌리가 함께 쓴다. */
export function RootProviders({ client, initialMetrics, children }: Props) {
  return (
    <SafeAreaProvider initialMetrics={initialMetrics}>
      <QueryClientProvider client={client}>
        <FontScaleProvider>{children}</FontScaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
