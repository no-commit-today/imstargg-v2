import { createElement, Suspense, use, useState, type ReactElement } from "react";
import { act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeRouter, renderWithRouter, type FakeRouter } from "./nextRouter";

/**
 * 이동 대기를 시험한다. 진짜 라우터는 `startTransition` 안의 `router.push` 가 다음 쪽이 올 때까지 전환을 붙들어 `isPending` 이 참이다.
 * 가짜 라우터의 push 는 바로 끝나므로, push 가 불리면 (전환 안에서) 풀리지 않은 약속을 읽는 자식을 그려 전환을 붙든다.
 * `finish()` 가 약속을 풀면 전환이 끝나고 `isPending` 이 거짓이 된다.
 * 멈춘 렌더는 기다리는 `act` 안에서 시작해야 풀릴 때 다시 그려지므로, 누르기는 `user.click` 대신 `press(요소)` 를 쓴다.
 */
export function renderWithPendingNavigation(ui: ReactElement, opts: { pathname?: string; search?: string } = {}) {
  const router: FakeRouter = fakeRouter();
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

  router.push.mockImplementation(() => {
    gate = new Promise<void>((resolve) => (release = resolve));
    setGate(gate);
  });

  const view = renderWithRouter(createElement(Harness), { ...opts, router });
  return {
    ...view,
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
