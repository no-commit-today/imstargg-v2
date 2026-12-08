import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { EventCard } from "./EventCard";

/*
 * 카드 링크의 `prefetch` 가 next/link 까지 가는지 next/link 의 미리 받기를 실제로 돌려 본다(DataTable.prefetch.test.tsx 와 같은 방법).
 * Vitest 의 next/link 는 pages 라우터 Link 이고 RouterContext 의 router.prefetch 를 부른다. 화면에 보이는 링크의 미리 받기는
 * 운영 빌드에서만 돌아 그리는 동안 NODE_ENV 를 production 으로 둔다. 같은 자리의 기본 링크(대조)가 미리 받아지면 미리 받기가 돌고 있다.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

function renderWithPrefetchSpy(ui: ReactNode) {
  const prefetchSpy = vi.fn(() => Promise.resolve());
  const router = { prefetch: prefetchSpy, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
  vi.stubEnv("NODE_ENV", "production");
  render(<RouterContext.Provider value={router}>{ui}</RouterContext.Provider>);
  return prefetchSpy;
}

const card = (href: string, prefetch?: false) => (
  <EventCard href={href} mode="brawl-ball" modeName="브롤볼" mapName="인기 급증" mapImageUrl={null} prefetch={prefetch} />
);
/** 미리 받은 주소(첫 인자)들. */
const hrefs = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => (c as unknown[])[0]);

describe("EventCard — 미리 받기", () => {
  it("넘기지 않으면 next/link 기본대로 화면에 보이는 카드 링크를 미리 받는다", async () => {
    const prefetch = renderWithPrefetchSpy(card("/events/15000001"));
    await waitFor(() => expect(prefetch).toHaveBeenCalledWith("/events/15000001", "/events/15000001", expect.anything()));
  });

  it("prefetch={false} 면 카드 링크를 미리 받지 않는다(같은 자리의 기본 링크는 미리 받는다)", async () => {
    const prefetch = renderWithPrefetchSpy(
      <>
        <Link href="/control-event-card">대조</Link>
        {card("/events/15000002", false)}
      </>,
    );
    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-event-card"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs(prefetch)).toEqual(["/control-event-card"]);
  });
});
