import { focusManager, QueryClient } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { NetworkError, ServerError } from "@/lib/http/errors";

/**
 * 5xx · 네트워크 오류만 한 번 더. 웹의 QueryProvider 와 같다.
 * 앱을 내린 동안의 실패로는 끝내지 않는다. 기기가 요청을 끊은 것일 수 있어, 멈춰 있다가 돌아오면 이어서 받는다.
 */
function retry(failureCount: number, error: unknown): boolean {
  return (failureCount < 1 || !focusManager.isFocused()) && (error instanceof ServerError || error instanceof NetworkError);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME.SHORT,
        // 가려진 화면은 조회를 보지 않는다. 기본값 5분이 지나 지워지면 돌아왔을 때 덩어리부터 다시 보인다
        gcTime: QUERY_STALE_TIME.HOUR,
        retry,
      },
      // 연결 없이 누른 갱신이 멈춰 있다가 연결될 때 저절로 가지 않고 바로 실패한다
      mutations: { networkMode: "always" },
    },
  });
}
