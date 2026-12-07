import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { server } from "../../../tests/setup/msw";
import { useRenewal } from "@/domains/renewal/queries";
import { queryKeys } from "@/domains/queryKeys";

const TAG = "#88J8Q9RPV";
const OTHER = "#22PPLL0";
const ENC = "%2388J8Q9RPV";

function body(overrides: Record<string, unknown>) {
  return {
    tag: TAG,
    status: "COMPLETED",
    progressing: false,
    canRenew: true,
    requestedAt: "2026-12-08T00:00:00Z",
    executedAt: null,
    completedAt: null,
    renewedAt: "2026-12-08T00:00:09Z",
    ...overrides,
  };
}

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe("useRenewal", () => {
  it("404 는 none 상태다", async () => {
    server.use(
      http.get(`*/v1/players/${ENC}/renewal`, () => new HttpResponse(null, { status: 404 })),
    );
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: null }), { wrapper });
    await waitFor(() => expect(result.current.state).toEqual({ kind: "none" }));
  });

  it("initial 로 첫 렌더부터 상태를 안다", () => {
    server.use(
      http.get(`*/v1/players/${ENC}/renewal`, () =>
        HttpResponse.json(body({ status: "EXECUTING", progressing: true, canRenew: false })),
      ),
    );
    const { wrapper } = makeWrapper();
    const initial = body({ status: "EXECUTING", progressing: true, canRenew: false });
    const { result } = renderHook(
      () => useRenewal("player", TAG, { initial: initial as never }),
      { wrapper },
    );
    expect(result.current.state.kind).toBe("running");
  });

  it("요청 → 실행 중 → 완료: onCompleted 한 번, 그 태그의 쿼리만 다시 불린다", async () => {
    let phase: "idle" | "running" | "done" = "idle";
    let detailHits = 0;
    let otherHits = 0;
    server.use(
      http.get(`*/v1/players/${ENC}/renewal`, () =>
        phase === "idle"
          ? new HttpResponse(null, { status: 404 })
          : HttpResponse.json(
              phase === "running"
                ? body({ status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null })
                : body({}),
            ),
      ),
      http.post(`*/v1/players/${ENC}/renewal`, () => {
        phase = "running";
        setTimeout(() => {
          phase = "done";
        }, 700);
        return HttpResponse.json(
          body({ status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null }),
        );
      }),
      http.get(`*/v1/players/${ENC}`, () => {
        detailHits += 1;
        return HttpResponse.json({ ok: true });
      }),
      http.get("*/v1/players/%2322PPLL0", () => {
        otherHits += 1;
        return HttpResponse.json({ ok: true });
      }),
    );

    const onCompleted = vi.fn();
    const { wrapper } = makeWrapper();
    const { result } = renderHook(
      () => {
        // 무효화는 구독 중인 쿼리만 다시 부른다 — 두 태그의 상세를 모두 구독해 둔다
        useQuery({
          queryKey: queryKeys.player.detail(TAG),
          queryFn: () => fetch(`https://core-api.test/v1/players/${ENC}`).then((r) => r.json()),
          staleTime: Infinity,
        });
        useQuery({
          queryKey: queryKeys.player.detail(OTHER),
          queryFn: () => fetch("https://core-api.test/v1/players/%2322PPLL0").then((r) => r.json()),
          staleTime: Infinity,
        });
        return useRenewal("player", TAG, { initial: null, onCompleted });
      },
      { wrapper },
    );

    await waitFor(() => expect(detailHits).toBe(1));
    expect(otherHits).toBe(1);
    await waitFor(() => expect(result.current.state.kind).toBe("none"));

    act(() => result.current.trigger());
    await waitFor(() => expect(result.current.state.kind).toBe("running"));
    await waitFor(() => expect(result.current.state.kind).toBe("completed"), { timeout: 5000 });

    await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(detailHits).toBe(2));
    expect(otherHits).toBe(1);
    // 무효화로 갱신 상태가 한 번 더 조회돼도 onCompleted 는 다시 불리지 않는다
    await new Promise((r) => setTimeout(r, 300));
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it("요청이 실패하면 triggerFailed 가 켜진다", async () => {
    server.use(
      http.get(`*/v1/players/${ENC}/renewal`, () => HttpResponse.json(body({}))),
      http.post(`*/v1/players/${ENC}/renewal`, () => new HttpResponse(null, { status: 500 })),
    );
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: null }), { wrapper });
    act(() => result.current.trigger());
    await waitFor(() => expect(result.current.triggerFailed).toBe(true));
  });
});
