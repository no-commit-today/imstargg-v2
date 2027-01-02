import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { useQuery } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { eventQueries } from "@/domains/event/queries";
import { server } from "../../../../shared/tests/setup/msw";
import { QueryProvider } from "./QueryProvider";

/** 이벤트 하나를 받는 클라이언트 쿼리. 실패하면 'failed' 를 그린다. */
function Probe() {
  const query = useQuery(eventQueries.detail(15000001));
  return <p>{query.isError ? "failed" : query.isSuccess ? "ok" : "loading"}</p>;
}

/** 이벤트 주소에 차례로 replies 를 내고(마지막을 되풀이) 받은 수를 센다. */
function useEvent(reply: () => Response) {
  let calls = 0;
  server.use(
    http.get("*/v1/events/15000001", () => {
      calls += 1;
      return reply();
    }),
  );
  return () => calls;
}

/**
 * 클라이언트 쿼리의 다시 시도(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절): 4xx(404 포함)는 다시 시도해도 같은 답이라 바로 실패로 그린다.
 * 5xx · 네트워크 오류만 한 번 더 시도한다(기본 다시 시도 간격 1초).
 */
describe("QueryProvider 다시 시도", () => {
  it.each([
    ["404", 404],
    ["400", 400],
  ])("%s 는 다시 시도하지 않는다(요청 1번)", async (_name, status) => {
    const calls = useEvent(() => new HttpResponse(null, { status }));
    render(
      <QueryProvider>
        <Probe />
      </QueryProvider>,
    );
    expect(await screen.findByText("failed")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 1300));
    expect(calls()).toBe(1);
  });

  it.each([
    ["500", () => new HttpResponse(null, { status: 500 })],
    ["네트워크 오류", () => HttpResponse.error()],
  ])("%s 는 한 번 더 시도한다(요청 2번)", async (_name, reply) => {
    const calls = useEvent(reply);
    render(
      <QueryProvider>
        <Probe />
      </QueryProvider>,
    );
    expect(await screen.findByText("failed", undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(calls()).toBe(2);
  });
});
