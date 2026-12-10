import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import { BottomTabBar } from "./BottomTabBar";

/* Vitest 의 pages 라우터 Link 는 대기가 없다: 프레임워크 경계인 useLinkStatus 만 바꿔 쪽 이동 대기를 본다(LinkPending.test). */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

beforeEach(() => {
  linkStatus.pending = false;
});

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

  it("칸 아이콘은 span.isg-iconswap 안의 isg-icon 이고, 평소에는 대기 표지 · 진행 아이콘이 없다", () => {
    renderWithRouter(<BottomTabBar />, { pathname: "/" });
    const nav = screen.getByRole("navigation", { name: "주 메뉴" });
    for (const a of within(nav).getAllByRole("link")) {
      const swap = a.firstElementChild!;
      expect(swap).toHaveClass("isg-iconswap");
      expect(swap.children).toHaveLength(1);
      expect(swap.firstElementChild).toHaveClass("isg-icon");
    }
    expect(nav.querySelector(".isg-pending")).toBeNull();
    expect(nav.querySelector(".isg-icon--pending")).toBeNull();
  });

  it("쪽 이동 대기 중이면 칸 링크 안에 빈 표지 span.isg-pending[aria-hidden]과, 아이콘 칸에 진행 아이콘이 겹친다", () => {
    linkStatus.pending = true;
    renderWithRouter(<BottomTabBar />, { pathname: "/" });
    const link = screen.getByRole("link", { name: "브롤러" });
    const marker = link.querySelector(":scope > .isg-pending");
    expect(marker?.tagName.toLowerCase()).toBe("span");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    const swap = link.querySelector(":scope > .isg-iconswap")!;
    const [original, loader] = Array.from(swap.children);
    expect(original).toHaveClass("isg-icon", "lucide-skull");
    expect(loader).toHaveClass("isg-icon", "isg-icon--pending");
    // 이름은 그대로 글자다(표지 · 아이콘은 읽히지 않는다)
    expect(link.textContent).toBe("브롤러");
  });
});
