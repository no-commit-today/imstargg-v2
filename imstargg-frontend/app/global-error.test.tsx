import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeRouter, RouterProvider } from "../tests/setup/nextRouter";
import GlobalError from "./global-error";

describe("global-error (루트 레이아웃까지 실패)", () => {
  it("헤더 · 하단 없이 오류 쪽 상태와 [다시 시도] · [홈으로] 를 자체 html · body 로 그린다", () => {
    const html = renderToString(
      createElement(RouterProvider, { router: fakeRouter() }, <GlobalError error={new Error("boom")} reset={() => {}} />),
    );
    expect(html).toMatch(/^<html lang="ko"/);
    expect(html).toContain('data-kind="error"');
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
});
