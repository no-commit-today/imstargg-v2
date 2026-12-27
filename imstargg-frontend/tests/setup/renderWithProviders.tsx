import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import type { ReactElement } from "react";

/**
 * 테스트용 쿼리 클라이언트로 그린다. 기본 gcTime 0 은 쓰지 않는 쿼리를 바로 지운다:
 * 캐시에 남은 쿼리(예: 실패만 남은 조건으로 돌아오기)를 보려면 `gcTime` 을 넘긴다.
 */
export function renderWithProviders(ui: ReactElement, options: { gcTime?: number } = {}) {
  const queryClient = new QueryClient({
    // 운영 QueryProvider 와 같은 기본 신선 시간 · 창 포커스(쿼리 옵션은 기본과 다를 때만 적는다).
    defaultOptions: {
      queries: { retry: false, gcTime: options.gcTime ?? 0, staleTime: QUERY_STALE_TIME.SHORT, refetchOnWindowFocus: false },
    },
  });
  const view = render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  return { ...view, queryClient };
}
