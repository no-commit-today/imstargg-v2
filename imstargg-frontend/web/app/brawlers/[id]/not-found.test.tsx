import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import BrawlerNotFound from "./not-found";

describe("없는 브롤러", () => {
  it("쪽 전체 상태: 404 · '브롤러를 찾을 수 없어요' · 주 버튼 '브롤러 목록', 켠 메뉴 없음", () => {
    const { container } = renderWithRouter(<BrawlerNotFound />);
    const main = screen.getByRole("main");
    expect(main.querySelector(".isg-state.isg-state--page")).toHaveAttribute("data-type", "not-found");
    expect(within(main).getByRole("heading", { level: 1, name: "브롤러를 찾을 수 없어요" })).toBeInTheDocument();
    const list = within(main).getByRole("link", { name: "브롤러 목록" });
    expect(list).toHaveAttribute("href", "/brawlers");
    expect(list).toHaveClass("isg-btn", "isg-btn--primary");
    expect(container.querySelector('[aria-current="page"]')).toBeNull();
  });
});
