import { describe, expect, it, vi } from "vitest";
import { delay, http, HttpResponse } from "msw";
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

  it("누르기 전에 떠난 갱신 상태 조회(마운트)가 POST 뒤에 와도 진행 중을 옛 완료로 덮지 않는다", async () => {
    const OLD_DONE = dto();
    const MINE_RUNNING = dto({ status: "EXECUTING", progressing: true, canRenew: false, requestedAt: "2026-12-08T01:00:00Z", renewedAt: null });
    let posted = false;
    server.use(
      http.get(RENEWAL_URL, async () => {
        if (posted) return HttpResponse.json(MINE_RUNNING);
        await delay(200);
        return HttpResponse.json(OLD_DONE);
      }),
      http.post(RENEWAL_URL, () => {
        posted = true;
        return HttpResponse.json(MINE_RUNNING);
      }),
    );
    const onCompleted = vi.fn();
    const seen: string[] = [];
    const { queryClient, wrapper } = makeWrapper();
    const { result } = renderHook(
      () => {
        const renewal = useRenewal("player", TAG, { initial: OLD_DONE, onCompleted });
        seen.push(renewal.state.kind);
        return renewal;
      },
      { wrapper },
    );
    // 마운트 때 다시 읽는 조회가 떠난 채로 누른다
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    act(() => result.current.trigger());
    await waitFor(() => expect(result.current.state.kind).toBe("running"));
    const fromRunning = seen.length - 1;
    // 늦은 조회(옛 완료)가 올 시각이 지나도 한 번도 완료로 바뀌지 않고(완료 알림 · 새로 그리기 없음) 폴링이 이어진다
    await new Promise((r) => setTimeout(r, 300));
    expect(seen.slice(fromRunning)).not.toContain("completed");
    expect(onCompleted).not.toHaveBeenCalled();
    expect(result.current.state.kind).toBe("running");
    expect(currentInterval(queryClient)).toBe(500);
  });

  it("누를 때 취소한 갱신 상태 조회는 POST 가 실패하면 다시 읽는다", async () => {
    const OLD_DONE = dto();
    // 누르는 사이 서버에서 바뀐 상태(남의 갱신이 끝남). 취소된 마운트 조회 대신 이것을 다시 읽어야 한다.
    const NEWER_DONE = dto({ requestedAt: "2026-12-08T02:00:00Z", renewedAt: "2026-12-08T02:00:09Z" });
    let gets = 0;
    server.use(
      http.get(RENEWAL_URL, async () => {
        gets += 1;
        if (gets === 1) {
          await delay(200);
          return HttpResponse.json(OLD_DONE);
        }
        return HttpResponse.json(NEWER_DONE);
      }),
      http.post(RENEWAL_URL, () => new HttpResponse(null, { status: 500 })),
    );
    const { queryClient, wrapper } = makeWrapper();
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: OLD_DONE }), { wrapper });
    // 마운트 때 다시 읽는 조회가 떠난 채로 누른다(누름이 그 조회를 취소한다)
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    act(() => result.current.trigger());
    await waitFor(() => expect(result.current.triggerFailed).toBe(true));
    await waitFor(() => expect(result.current.state).toEqual({ kind: "completed", renewedAt: NEWER_DONE.renewedAt }));
    expect(gets).toBe(2);
  });

  /** 무효화를 세려고 그 태그의 상세를 구독해 둔다(무효화는 구독 중인 쿼리만 다시 부른다). */
  function useDetailHits() {
    let hits = 0;
    server.use(
      http.get(`*/v1/players/${ENC}`, () => {
        hits += 1;
        return HttpResponse.json({ ok: true });
      }),
    );
    const useSubscribe = () =>
      useQuery({
        queryKey: queryKeys.player.detail(TAG),
        queryFn: () => fetch(`https://core-api.test/v1/players/${ENC}`).then((r) => r.json()),
        staleTime: Infinity,
      });
    return { hits: () => hits, useSubscribe };
  }

  it.each([
    ["failed", () => HttpResponse.json(dto({ status: "FAILED", renewedAt: null })), "failed"],
    ["none(404)", () => new HttpResponse(null, { status: 404 }), "none"],
  ] as const)("진행 → %s 는 완료가 아니다: 무효화 · onCompleted 가 없다", async (_name, reply, kind) => {
    server.use(http.get(RENEWAL_URL, reply));
    const detail = useDetailHits();
    const onCompleted = vi.fn();
    const { wrapper } = makeWrapper();
    const { result } = renderHook(
      () => {
        detail.useSubscribe();
        return useRenewal("player", TAG, { initial: RUNNING, onCompleted });
      },
      { wrapper },
    );
    await waitFor(() => expect(detail.hits()).toBe(1));
    await waitFor(() => expect(result.current.state.kind).toBe(kind));
    await new Promise((r) => setTimeout(r, 100));
    expect(onCompleted).not.toHaveBeenCalled();
    expect(detail.hits()).toBe(1);
  });

  it.each([
    ["기록 없음(404)", null],
    ["앞서 끝난 완료", dto({ requestedAt: "2026-12-07T00:00:00Z", renewedAt: "2026-12-07T00:00:09Z" })],
    ["지연", DELAYED],
  ])("%s 에서 누른 요청의 응답이 바로 COMPLETED 여도 무효화 · onCompleted 가 한 번이다", async (_name, initial) => {
    const DONE = dto({ requestedAt: "2026-12-08T01:00:00Z", renewedAt: "2026-12-08T01:00:01Z" });
    let posted = false;
    server.use(
      http.get(RENEWAL_URL, () => {
        if (posted) return HttpResponse.json(DONE);
        return initial ? HttpResponse.json(initial) : new HttpResponse(null, { status: 404 });
      }),
      http.post(RENEWAL_URL, () => {
        posted = true;
        return HttpResponse.json(DONE);
      }),
    );
    const detail = useDetailHits();
    const onCompleted = vi.fn();
    const { queryClient, wrapper } = makeWrapper();
    const { result } = renderHook(
      () => {
        detail.useSubscribe();
        return useRenewal("player", TAG, { initial, onCompleted });
      },
      { wrapper },
    );
    await waitFor(() => expect(detail.hits()).toBe(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));

    act(() => result.current.trigger());
    await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(detail.hits()).toBe(2));
    // 무효화로 갱신 상태가 한 번 더 조회될 때까지 기다려도 그대로다
    await new Promise((r) => setTimeout(r, 100));
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(detail.hits()).toBe(2);
    expect(result.current.requestCompleted).toBe(true);
  });

  it("요청이 실패하면(500) 완료가 아니다: onCompleted 가 없다", async () => {
    server.use(
      http.get(RENEWAL_URL, () => HttpResponse.json(dto())),
      http.post(RENEWAL_URL, () => new HttpResponse(null, { status: 500 })),
    );
    const onCompleted = vi.fn();
    const { queryClient, wrapper } = makeWrapper();
    const { result } = renderHook(() => useRenewal("player", TAG, { initial: dto(), onCompleted }), { wrapper });
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    act(() => result.current.trigger());
    await waitFor(() => expect(result.current.triggerFailed).toBe(true));
    await new Promise((r) => setTimeout(r, 100));
    expect(onCompleted).not.toHaveBeenCalled();
    expect(result.current.requestCompleted).toBe(false);
  });

  it("지연에서 누른 요청이 실패해도, 진행 중이던 갱신이 그 뒤 완료로 끝나면 한 번 부른다", async () => {
    let failedPost = false;
    let getsAfter = 0;
    server.use(
      http.get(RENEWAL_URL, () => {
        if (failedPost && ++getsAfter >= 2) return HttpResponse.json(dto());
        return HttpResponse.json(DELAYED);
      }),
      http.post(RENEWAL_URL, () => {
        failedPost = true;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    const detail = useDetailHits();
    const onCompleted = vi.fn();
    const { wrapper } = makeWrapper();
    const { result } = renderHook(
      () => {
        detail.useSubscribe();
        return useRenewal("player", TAG, { initial: DELAYED, onCompleted });
      },
      { wrapper },
    );
    await waitFor(() => expect(detail.hits()).toBe(1));
    act(() => result.current.trigger());
    await waitFor(() => expect(result.current.triggerFailed).toBe(true));
    expect(onCompleted).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.state.kind).toBe("completed"), { timeout: 5000 });
    await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(detail.hits()).toBe(2));
  });

  describe("requestCompleted(이 훅에서 누른 요청이 끝났는가)", () => {
    // 요청 응답의 요청 시각보다 0.5초 앞선 완료. 문자열로 견주면 "05Z" > "05.500Z" 라 뒤로 읽힌다(소수 자릿수가 달라서).
    const REQUESTED_AT = "2026-12-08T01:00:05.500Z";
    const MINE_RUNNING = dto({ status: "EXECUTING", progressing: true, canRenew: false, requestedAt: REQUESTED_AT, renewedAt: null });
    const MINE_DONE = dto({ requestedAt: REQUESTED_AT, renewedAt: "2026-12-08T01:00:09.123456Z" });
    const EARLIER_DONE = dto({ requestedAt: "2026-12-08T01:00:00Z", renewedAt: "2026-12-08T01:00:05Z" });

    function useServer(afterPost: RenewalResponse[], opts: { postWait?: number } = {}) {
      let posted = false;
      let gets = 0;
      server.use(
        http.get(RENEWAL_URL, () => {
          if (!posted) return HttpResponse.json(dto());
          return HttpResponse.json(afterPost[Math.min(gets++, afterPost.length - 1)]);
        }),
        http.post(RENEWAL_URL, async () => {
          if (opts.postWait) await new Promise((r) => setTimeout(r, opts.postWait));
          posted = true;
          gets = 0;
          return HttpResponse.json(MINE_RUNNING);
        }),
        http.get(`*/v1/players/${ENC}`, () => HttpResponse.json({ ok: true })),
      );
    }

    it("처음부터 완료면 거짓, 누른 요청이 끝나면(완료 시각 ≥ 요청 시각) 참", async () => {
      useServer([MINE_RUNNING, MINE_DONE]);
      const { queryClient, wrapper } = makeWrapper();
      const { result } = renderHook(() => useRenewal("player", TAG, { initial: dto() }), { wrapper });
      expect(result.current.requestCompleted).toBe(false);
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(result.current.requestCompleted).toBe(false);

      act(() => result.current.trigger());
      await waitFor(() => expect(result.current.state.kind).toBe("running"));
      expect(result.current.requestCompleted).toBe(false);
      await waitFor(() => expect(result.current.requestCompleted).toBe(true), { timeout: 5000 });
    });

    it("요청 시각보다 앞서 끝난 완료(늦게 온 옛 조회)는 거짓이다", async () => {
      useServer([EARLIER_DONE]);
      const { queryClient, wrapper } = makeWrapper();
      const { result } = renderHook(() => useRenewal("player", TAG, { initial: dto() }), { wrapper });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      act(() => result.current.trigger());
      await waitFor(() => expect(result.current.state).toEqual({ kind: "completed", renewedAt: EARLIER_DONE.renewedAt }), {
        timeout: 5000,
      });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(result.current.requestCompleted).toBe(false);
    });

    it("진행 중으로 들어온 화면이 완료돼도(누르지 않음) 거짓이다", async () => {
      let gets = 0;
      server.use(
        http.get(RENEWAL_URL, () => HttpResponse.json(++gets >= 2 ? MINE_DONE : MINE_RUNNING)),
        http.get(`*/v1/players/${ENC}`, () => HttpResponse.json({ ok: true })),
      );
      const onCompleted = vi.fn();
      const { wrapper } = makeWrapper();
      const { result } = renderHook(() => useRenewal("player", TAG, { initial: MINE_RUNNING, onCompleted }), { wrapper });
      await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1), { timeout: 5000 });
      expect(result.current.state.kind).toBe("completed");
      expect(result.current.requestCompleted).toBe(false);
    });

    it.each([
      ["실패", () => HttpResponse.json(dto({ status: "FAILED", requestedAt: REQUESTED_AT, renewedAt: null })), "failed"],
      ["게임에 없음", () => HttpResponse.json(dto({ status: "NOT_FOUND", requestedAt: REQUESTED_AT, renewedAt: null })), "notFound"],
      ["기록 없음(404)", () => new HttpResponse(null, { status: 404 }), "none"],
    ] as const)("누른 갱신이 %s 으로 끝나면 표식을 버린다: 그 뒤 남의 갱신 완료가 조회돼도 거짓이다", async (_name, end, kind) => {
      // 내 요청 뒤에 받은 남의 갱신이 끝난 완료(완료 시각 ≥ 내 요청 시각). 화면을 새로 그리지 않은 채 다시 조회된 경우다.
      const OTHERS_DONE = dto({ requestedAt: "2026-12-08T01:00:20Z", renewedAt: "2026-12-08T01:00:29Z" });
      let posted = false;
      server.use(
        http.get(RENEWAL_URL, () => (posted ? end() : HttpResponse.json(dto()))),
        http.post(RENEWAL_URL, () => {
          posted = true;
          return HttpResponse.json(MINE_RUNNING);
        }),
      );
      const { queryClient, wrapper } = makeWrapper();
      const { result } = renderHook(() => useRenewal("player", TAG, { initial: dto() }), { wrapper });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      act(() => result.current.trigger());
      await waitFor(() => expect(result.current.state.kind).toBe("running"));
      await waitFor(() => expect(result.current.state.kind).toBe(kind), { timeout: 5000 });
      act(() => {
        queryClient.setQueryData(queryKeys.player.renewal(TAG), OTHERS_DONE);
      });
      await waitFor(() => expect(result.current.state.kind).toBe("completed"));
      expect(result.current.requestCompleted).toBe(false);
    });

    it("다시 누르면 바로 거짓이 된다", async () => {
      useServer([MINE_DONE], { postWait: 200 });
      const { queryClient, wrapper } = makeWrapper();
      const { result } = renderHook(() => useRenewal("player", TAG, { initial: dto() }), { wrapper });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      act(() => result.current.trigger());
      await waitFor(() => expect(result.current.requestCompleted).toBe(true), { timeout: 5000 });
      act(() => result.current.trigger());
      expect(result.current.requestCompleted).toBe(false);
      expect(result.current.triggering).toBe(true);
    });

    it("태그가 바뀌면 거짓이고, 같은 태그로 돌아와도 다시 참이 되지 않는다", async () => {
      useServer([MINE_RUNNING, MINE_DONE]);
      server.use(http.get("*/v1/players/%2322PPLL0/renewal", () => HttpResponse.json(dto({ tag: OTHER }))));
      const { queryClient, wrapper } = makeWrapper();
      const { result, rerender } = renderHook(({ tag }) => useRenewal("player", tag, { initial: dto({ tag }) }), {
        wrapper,
        initialProps: { tag: TAG },
      });
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      act(() => result.current.trigger());
      await waitFor(() => expect(result.current.requestCompleted).toBe(true), { timeout: 5000 });

      rerender({ tag: OTHER });
      expect(result.current.requestCompleted).toBe(false);
      rerender({ tag: TAG });
      expect(result.current.state.kind).toBe("completed");
      expect(result.current.requestCompleted).toBe(false);
    });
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
