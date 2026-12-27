import type { ReactElement } from "react";
import { vi } from "vitest";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { renderWithProviders } from "./renderWithProviders";

/**
 * 링크를 눌러 이동하는 시험용. Vitest 의 `next/link` 는 pages 라우터 Link 라, RouterContext 에 가짜 라우터를 주면
 * 누를 때 `onNavigate` 와 `push` 가 앱 라우터와 같은 조건(같은 탭으로 옮길 때만)으로 불린다.
 */
export function renderWithPagesRouter(ui: ReactElement) {
  const push = vi.fn(() => Promise.resolve(true));
  const prefetch = vi.fn(() => Promise.resolve());
  const router = { push, prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
  const view = renderWithProviders(<RouterContext.Provider value={router}>{ui}</RouterContext.Provider>);
  return { ...view, push };
}
