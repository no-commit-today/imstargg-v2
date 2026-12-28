import { QueryClient } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { NetworkError, ServerError } from "@/lib/http/errors";

/** 5xx · 네트워크 오류만 한 번 더. 웹의 QueryProvider 와 같다. */
function retry(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && (error instanceof ServerError || error instanceof NetworkError);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { staleTime: QUERY_STALE_TIME.SHORT, retry } } });
}
