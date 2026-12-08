import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { server } from "../../../tests/setup/msw";
import { useRenewal } from "@/domains/renewal/queries";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { queryKeys } from "@/domains/queryKeys";

const TAG = "#88J8Q9RPV";
const OTHER = "#22PPLL0";
const ENC = "%2388J8Q9RPV";
const RENEWAL_URL = `*/v1/players/${ENC}/renewal`;

function dto(overrides: Partial<RenewalResponse> = {}): RenewalResponse {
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

const RUNNING = dto({ status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null });
const DELAYED = dto({ status: "PENDING", progressing: true, canRenew: true, renewedAt: null });

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

/** 구독 중인 갱신 쿼리의 refetchInterval 이 지금 돌려주는 값 */
function currentInterval(queryClient: QueryClient): number | false | undefined {
  const query = queryClient.getQueryCache().find({ queryKey: queryKeys.player.renewal(TAG) });
  const interval = query?.observers[0]?.options.refetchInterval;
  return typeof interval === "function" ? interval(query!) : interval;
}

describe("useRenewal", () => {
  it("404 는 none 상태다", async () => {
    server.use(http.get(RENEWAL_URL, () => new HttpResponse(null, { status: 404 })));
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: null }), { wrapper });
    await waitFor(() => expect(result.current.state).toEqual({ kind: "none" }));
  });

  it("initial 로 첫 렌더부터 상태를 안다", () => {
    const { wrapper } = makeWrapper();
    server.use(http.get(RENEWAL_URL, () => HttpResponse.json(RUNNING)));
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: RUNNING }), {
      wrapper,
    });
    expect(result.current.state.kind).toBe("running");
  });

  it("요청 → 실행 중 → 완료: onCompleted 한 번, 그 태그의 쿼리만 다시 불린다", async () => {
    let phase: "idle" | "running" | "done" = "idle";
    let runningGets = 0;
    let detailHits = 0;
    let otherHits = 0;
    server.use(
      http.get(RENEWAL_URL, () => {
        if (phase === "idle") return new HttpResponse(null, { status: 404 });
        if (phase === "running") {
          runningGets += 1;
          if (runningGets >= 3) phase = "done";
          return HttpResponse.json(RUNNING);
        }
        return HttpResponse.json(dto());
      }),
      http.post(RENEWAL_URL, () => {
        phase = "running";
        return HttpResponse.json(RUNNING);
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
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it("initial 이 running 이면(서버 렌더 경로) 완료될 때 onCompleted 가 정확히 한 번 불린다", async () => {
    let gets = 0;
    server.use(
      http.get(RENEWAL_URL, () => {
        gets += 1;
        return HttpResponse.json(gets >= 3 ? dto() : RUNNING);
      }),
    );
    const onCompleted = vi.fn();
    const { wrapper } = makeWrapper();
    const { result } = renderHook(
      () => useRenewal("player", TAG, { initial: RUNNING, onCompleted }),
      { wrapper },
    );
    expect(result.current.state.kind).toBe("running");
    await waitFor(() => expect(result.current.state.kind).toBe("completed"), { timeout: 5000 });
    await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
    // 무효화로 한 번 더 조회될 때까지 기다린 뒤에도 그대로
    await waitFor(() => expect(gets).toBeGreaterThanOrEqual(4));
    expect(onCompleted).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["completed", dto(), "completed"],
    ["failed", dto({ status: "FAILED", renewedAt: null }), "failed"],
    ["notFound", dto({ status: "NOT_FOUND", renewedAt: null }), "notFound"],
  ] as const)(
    "initial 이 %s 이면 onCompleted 는 불리지 않고 폴링하지 않는다",
    async (_name, initial, kind) => {
      let gets = 0;
      server.use(
        http.get(RENEWAL_URL, () => {
          gets += 1;
          return HttpResponse.json(initial);
        }),
      );
      const onCompleted = vi.fn();
      const { queryClient, wrapper } = makeWrapper();
      const { result } = renderHook(() => useRenewal("player", TAG, { initial, onCompleted }), {
        wrapper,
      });
      expect(result.current.state.kind).toBe(kind);
      // 마운트 때 한 번 다시 읽는 조회가 끝나길 기다린다
      await waitFor(() => expect(gets).toBe(1));
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(currentInterval(queryClient)).toBe(false);
      expect(gets).toBe(1);
      expect(onCompleted).not.toHaveBeenCalled();
    },
  );

  it("running · delayed 는 500ms 로 폴링하고 끝나면 멈춘다", async () => {
    server.use(http.get(RENEWAL_URL, () => HttpResponse.json(dto())));
    const { queryClient, wrapper } = makeWrapper();
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: RUNNING }), {
      wrapper,
    });
    expect(currentInterval(queryClient)).toBe(500);
    await waitFor(() => expect(result.current.state.kind).toBe("completed"));
    expect(currentInterval(queryClient)).toBe(false);
    act(() => {
      queryClient.setQueryData(queryKeys.player.renewal(TAG), DELAYED);
    });
    expect(currentInterval(queryClient)).toBe(500);
  });

  it("delayed 여도 trigger 하면 POST 가 나간다", async () => {
    let posts = 0;
    server.use(
      http.get(RENEWAL_URL, () => HttpResponse.json(DELAYED)),
      http.post(RENEWAL_URL, () => {
        posts += 1;
        return HttpResponse.json(RUNNING);
      }),
    );
    const { wrapper } = makeWrapper();
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: DELAYED }), {
      wrapper,
    });
    expect(result.current.state.kind).toBe("delayed");
    act(() => result.current.trigger());
    await waitFor(() => expect(posts).toBe(1));
  });

  it("요청이 실패하면 triggerFailed 가 켜지고, 같은 태그의 다른 인스턴스도 본다", async () => {
    server.use(
      http.get(RENEWAL_URL, () => HttpResponse.json(dto())),
      http.post(RENEWAL_URL, () => new HttpResponse(null, { status: 500 })),
    );
    const { wrapper } = makeWrapper();
    const { result } = renderHook(
      () => ({
        button: useRenewal("player", TAG, { initial: null }),
        caption: useRenewal("player", TAG, { initial: null }),
      }),
      { wrapper },
    );
    act(() => result.current.button.trigger());
    await waitFor(() => expect(result.current.button.triggerFailed).toBe(true));
    expect(result.current.caption.triggerFailed).toBe(true);
  });
});
