import { act, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { onTestFinished, vi } from "vitest";

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: QUERY_STALE_TIME.SHORT } } });
}

/**
 * ISR 쪽 흉내: `serverAt` 시각에 서버 HTML 을 만들고(`renderToString`), `clientAt` 시각에 그 HTML 을 수화한다.
 * 시각은 Date 만 바꾼다(타이머 · MSW 는 그대로). 서버 · 브라우저는 QueryClient 를 따로 쓴다.
 * 수화가 어긋나 클라이언트가 다시 그린 경우(`onRecoverableError`)를 `errors` 로 돌려준다. 테스트가 끝나면(실패해도) 내리고 지운다.
 */
export async function hydrateAt(ui: () => ReactElement, serverAt: number, clientAt: number) {
  vi.useFakeTimers({ toFake: ["Date"] });
  const errors: unknown[] = [];
  const container = document.createElement("div");
  let root: ReturnType<typeof hydrateRoot> | null = null;
  try {
    vi.setSystemTime(serverAt);
    container.innerHTML = renderToString(<QueryClientProvider client={client()}>{ui()}</QueryClientProvider>);
    document.body.appendChild(container);
    const serverHtml = container.innerHTML;
    vi.setSystemTime(clientAt);
    await act(async () => {
      root = hydrateRoot(container, <QueryClientProvider client={client()}>{ui()}</QueryClientProvider>, {
        onRecoverableError: (e) => errors.push(e),
      });
    });
    onTestFinished(() => {
      act(() => root?.unmount());
      container.remove();
    });
    return { container, serverHtml, errors };
  } finally {
    vi.useRealTimers();
  }
}
