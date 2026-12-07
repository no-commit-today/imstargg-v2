import { createElement, type ReactElement, type ReactNode } from "react";
import { vi } from "vitest";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { renderWithProviders } from "./renderWithProviders";

/**
 * `next/navigation` 은 프레임워크 경계라 대체를 허용한다. 모듈을 가로채지 않고 Next 가 훅 안에서 읽는
 * 컨텍스트(AppRouterContext · PathnameContext)에 가짜 라우터를 넣는다. 화면 테스트는 이렇게 쓴다:
 *
 *   const { router } = renderWithRouter(<Screen />, { pathname: "/players/%23ABC" });
 *   await user.click(...);
 *   expect(router.refresh).toHaveBeenCalledTimes(1);
 *   expect(router.push).toHaveBeenCalledWith("/search?q=%23ABC");
 *
 * 훅만 따로 렌더할 때는 `createElement(RouterProvider, { router: fakeRouter() }, children)` 를 wrapper 에 쓴다.
 * 파일 이름이 `.ts` 라 JSX 대신 createElement 를 쓴다.
 */
export type FakeRouter = { [K in keyof AppRouterInstance]: ReturnType<typeof vi.fn> } & AppRouterInstance;

export function fakeRouter(): FakeRouter {
  return {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  } as unknown as FakeRouter;
}

/** `search` 는 주소의 쿼리("?q=콜트" 또는 "q=콜트"). `useSearchParams` 가 읽는다. 없으면 빈 쿼리. */
export function RouterProvider(props: { router: FakeRouter; pathname?: string; search?: string; children?: ReactNode }) {
  return createElement(
    AppRouterContext.Provider,
    { value: props.router },
    createElement(
      PathnameContext.Provider,
      { value: props.pathname ?? "/" },
      createElement(SearchParamsContext.Provider, { value: new URLSearchParams(props.search ?? "") }, props.children),
    ),
  );
}

/** renderWithProviders(QueryClient) + 가짜 라우터. 돌려받는 `router` 의 push · refresh … 가 스파이다. */
export function renderWithRouter(
  ui: ReactElement,
  opts: { pathname?: string; search?: string; router?: FakeRouter } = {},
) {
  const router = opts.router ?? fakeRouter();
  const view = renderWithProviders(
    createElement(RouterProvider, { router, pathname: opts.pathname, search: opts.search }, ui),
  );
  return { ...view, router };
}
