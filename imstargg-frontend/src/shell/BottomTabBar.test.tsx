import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import { BottomTabBar } from "./BottomTabBar";

function current(pathname: string): string | null {
  renderWithRouter(<BottomTabBar />, { pathname });
  const nav = screen.getByRole("navigation", { name: "주 메뉴" });
  const on = within(nav)
    .getAllByRole("link")
    .filter((a) => a.getAttribute("aria-current") === "page");
  expect(on.length).toBeLessThanOrEqual(1);
  return on[0]?.textContent ?? null;
}

describe("BottomTabBar", () => {
  it("홈 · 브롤러 · 이벤트 · 랭킹 네 칸이 각 목록 주소로 간다", () => {
    renderWithRouter(<BottomTabBar />, { pathname: "/" });
    const nav = screen.getByRole("navigation", { name: "주 메뉴" });
    expect(nav).toHaveClass("isg-tabbar");
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["홈", "/"],
      ["브롤러", "/brawlers"],
      ["이벤트", "/events"],
      ["랭킹", "/rankings"],
    ]);
    for (const a of links) expect(a).toHaveClass("isg-tabbar__item");
  });

  it("/rankings/clubs 에서는 랭킹 칸이 지금 칸이다", () => {
    expect(current("/rankings/clubs")).toBe("랭킹");
  });

  it("주소마다 지금 칸을 정한다", () => {
    expect(current("/")).toBe("홈");
  });

  it.each([
    ["/brawlers", "브롤러"],
    ["/brawlers/16000001", "브롤러"],
    ["/events/15000026", "이벤트"],
    ["/rankings", "랭킹"],
    ["/rankings/brawlers", "랭킹"],
    ["/clubs/%23CQRRY22LV", "랭킹"],
  ])("%s → %s", (pathname, label) => {
    expect(current(pathname)).toBe(label);
  });

  it.each(["/players/%232LYV0CGPJ", "/search", "/about", "/brawlersx"])("%s 에서는 켜진 칸이 없다", (pathname) => {
    expect(current(pathname)).toBeNull();
  });
});
