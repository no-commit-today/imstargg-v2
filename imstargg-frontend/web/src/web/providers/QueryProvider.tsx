"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { NetworkError, ServerError } from "@/lib/http/errors";

/**
 * 클라이언트 쿼리의 다시 시도: 5xx · 네트워크 오류만 한 번 더. 4xx(404 포함)는 다시 물어도 같은 답이라 바로 실패로 그린다
 * (없음 · 잘못된 요청을 1초 넘게 '불러오는 중' 으로 두지 않는다). failureCount 는 이번 실패 앞의 실패 수다(처음 0).
 */
function retry(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && (error instanceof ServerError || error instanceof NetworkError);
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: QUERY_STALE_TIME.SHORT,
            refetchOnWindowFocus: false,
            retry,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {children}
      {process.env.NODE_ENV !== "production" ? (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />
      ) : null}
    </QueryClientProvider>
  );
}
