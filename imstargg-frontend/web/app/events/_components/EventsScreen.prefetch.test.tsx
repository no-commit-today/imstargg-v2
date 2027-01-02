import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { BattleEvent } from "@/domains/event/model";
import { RouterProvider, fakeRouter } from "../../../tests/setup/nextRouter";
import { EventsScreen } from "./EventsScreen";

/*
 * 목록 카드(로테이션 · 경쟁전 맵)는 이벤트 상세를 미리 받지 않는다(조정자 결정 2026-12-08, 브롤러 행과 같다): 상세는 첫 요청 때
 * 만들어 화면에 보이는 카드(픽스처 37장)마다 미리 받으면 쪽을 그만큼 만든다. BrawlersTable.prefetch.test.tsx 와 같은 방법:
 * Vitest 의 next/link 는 pages 라우터 Link 이고 RouterContext 의 router.prefetch 를 부른다(화면의 useRouter 는 app 라우터 가짜).
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

const ev = (id: number, map: string): BattleEvent => ({
  id,
  mode: { id: 5, name: "브롤볼", iconImageUrl: null, resultType: "RESULT", colorKey: "brawl-ball" },
  mapName: map,
  mapImageUrl: null,
});

describe("EventsScreen — 카드 미리 받기", () => {
  it("로테이션 · 경쟁전 맵 카드를 미리 받지 않는다(같은 자리의 기본 링크는 미리 받는다)", async () => {
    const prefetch = vi.fn(() => Promise.resolve());
    const pagesRouter = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
    vi.stubEnv("NODE_ENV", "production");
    const now = Date.now();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider router={fakeRouter()} pathname="/events">
          <RouterContext.Provider value={pagesRouter}>
            <Link href="/control-events">대조</Link>
            <EventsScreen
              rotation={[{ event: ev(15001330, "인기 급증"), startTime: new Date(now).toISOString(), endTime: new Date(now + 3_600_000).toISOString() }]}
              ranked={[ev(15000118, "핀볼 드림")]}
              renderedAt={now}
            />
          </RouterContext.Provider>
        </RouterProvider>
      </QueryClientProvider>,
    );
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(
      expect.arrayContaining(["/events/15001330", "/events/15000118"]),
    );
    await waitFor(() => expect(prefetch).toHaveBeenCalledWith("/control-events", "/control-events", expect.anything()));
    await new Promise((r) => setTimeout(r, 200));
    expect(prefetch.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["/control-events"]);
  });
});
