import { createElement, Suspense, use, useState, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeRouter, RouterProvider } from "../tests/setup/nextRouter";
import GlobalError from "./global-error";

/**
 * 다시 받는 동안을 붙든다(tests/setup/pendingNavigation 과 같은 방식). 자체 html · body 를 그려 document 에 붙여야 해서 따로 둔다.
 * router.refresh 가 불리면 (전환 안에서) 풀리지 않은 약속을 읽는 자식을 그려 전환을 붙들고, finish() 가 푼다.
 */
function renderWithPendingRefresh(ui: ReactElement) {
  const router = fakeRouter();
  let gate: Promise<void> | null = null;
  let release: () => void = () => {};
  let setGate: (p: Promise<void> | null) => void = () => {};
  function Wait({ promise }: { promise: Promise<void> | null }) {
    if (promise) use(promise);
    return null;
  }
  function Harness() {
    const [promise, set] = useState<Promise<void> | null>(null);
    setGate = set;
    return createElement(Suspense, { fallback: null }, createElement(Wait, { promise }), ui);
  }
  router.refresh.mockImplementation(() => {
    gate = new Promise<void>((resolve) => (release = resolve));
    setGate(gate);
  });
  render(createElement(RouterProvider, { router }, createElement(Harness)), { container: document });
  return {
    router,
    async press(element: Element) {
      await act(async () => {
        await userEvent.setup().click(element);
      });
    },
    async finish() {
      await act(async () => {
        release();
        await gate;
      });
    },
  };
}

describe("global-error (루트 레이아웃까지 실패)", () => {
  it("헤더 · 하단 없이 오류 쪽 상태와 [다시 시도] · [홈으로] 를 자체 html · body 로 그린다", () => {
    const html = renderToString(
      createElement(RouterProvider, { router: fakeRouter() }, <GlobalError error={new Error("boom")} reset={() => {}} />),
    );
    expect(html).toMatch(/^<html lang="ko"/);
    expect(html).toContain('data-type="error"');
    expect(html).toContain('<h1 class="isg-state__title">문제가 발생했어요</h1>');
    expect(html).toContain("다시 시도");
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>홈으로<\/a>|<a[^>]*class="isg-btn isg-btn--secondary"[^>]*>홈으로/);
    expect(html).not.toContain("isg-header");
    expect(html).not.toContain("isg-tabbar");
  });

  it("[다시 시도] 는 서버 값을 다시 받고(router.refresh) 경계를 지운다(reset)", async () => {
    const router = fakeRouter();
    const reset = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    // 자체 html · body 를 그리므로 document 에 그대로 붙인다(jsdom 은 html 안의 html 을 경고만 한다).
    render(createElement(RouterProvider, { router }, <GlobalError error={new Error("boom")} reset={reset} />), {
      container: document,
    });

    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("[다시 시도] 는 다시 받는 동안(전환) 진행 중이고, 다시 눌러도 refresh 를 겹쳐 부르지 않는다", async () => {
    const reset = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { router, press, finish } = renderWithPendingRefresh(<GlobalError error={new Error("boom")} reset={reset} />);
    const retry = screen.getByRole("button", { name: "다시 시도" });
    expect(retry).not.toHaveAttribute("aria-busy");
    await press(retry);
    expect(retry).toHaveAttribute("aria-busy", "true");
    await press(retry);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
    await finish();
    expect(retry).not.toHaveAttribute("aria-busy");
    spy.mockRestore();
  });
});
