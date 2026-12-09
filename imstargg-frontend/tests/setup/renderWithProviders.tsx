import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import type { ReactElement } from "react";

export function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({
    // 운영 QueryProvider 와 같은 기본 신선 시간(쿼리 옵션은 기본과 다를 때만 staleTime 을 적는다).
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: QUERY_STALE_TIME.SHORT } },
  });
  const view = render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  return { ...view, queryClient };
}
