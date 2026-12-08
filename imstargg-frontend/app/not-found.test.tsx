import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../tests/setup/nextRouter";
import NotFound from "./not-found";

describe("404", () => {
  it("쪽 전체 상태: 404 · '페이지를 찾을 수 없어요' · 주 버튼 '홈으로'", () => {
    const { container } = renderWithRouter(<NotFound />);
    const main = screen.getByRole("main");
    const state = main.querySelector(".isg-state.isg-state--page");
    expect(state).toHaveAttribute("data-kind", "not-found");
    expect(within(main).getByRole("heading", { level: 1, name: "페이지를 찾을 수 없어요" })).toBeInTheDocument();
    expect(within(main).getByText("404")).toHaveAttribute("aria-hidden", "true");
    const home = within(main).getByRole("link", { name: "홈으로" });
    expect(home).toHaveAttribute("href", "/");
    expect(home).toHaveClass("isg-btn", "isg-btn--primary");
    // 헤더는 켠 메뉴가 없는 로고형(보드 NotFound*: HeaderDesktop none · TopBarMobile root).
    expect(container.querySelector(".isg-header")).not.toHaveClass("isg-header--sub");
    expect(container.querySelector('[aria-current="page"]')).toBeNull();
  });
});
