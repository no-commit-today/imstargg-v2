import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import EventNotFound from "./not-found";

describe("없는 이벤트", () => {
  it("쪽 전체 상태: 404 · '이벤트를 찾을 수 없어요' · 주 버튼 '이벤트 목록', 켠 메뉴 없음", () => {
    const { container } = renderWithRouter(<EventNotFound />);
    const main = screen.getByRole("main");
    expect(main.querySelector(".isg-state.isg-state--page")).toHaveAttribute("data-kind", "not-found");
    expect(within(main).getByRole("heading", { level: 1, name: "이벤트를 찾을 수 없어요" })).toBeInTheDocument();
    const list = within(main).getByRole("link", { name: "이벤트 목록" });
    expect(list).toHaveAttribute("href", "/events");
    expect(list).toHaveClass("isg-btn", "isg-btn--primary");
    expect(container.querySelector('[aria-current="page"]')).toBeNull();
  });
});
