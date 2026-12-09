import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import { AppHeader } from "./AppHeader";

/* Vitest 의 pages 라우터 Link 는 대기가 없다: 프레임워크 경계인 useLinkStatus 만 바꿔 쪽 이동 대기를 본다(LinkPending.test). */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

beforeEach(() => {
  linkStatus.pending = false;
});

const menu = () => screen.getByRole("navigation", { name: "주 메뉴" });

describe("AppHeader — 쪽 이동 대기", () => {
  it("평소에는 메뉴 링크에 대기 표지가 없다", () => {
    renderWithRouter(<AppHeader current="brawlers" mobile="root" />, { pathname: "/brawlers" });
    expect(menu().querySelector(".isg-pending")).toBeNull();
  });

  it("대기 중이면 메뉴 링크마다 이름 뒤에 빈 표지 span.isg-pending[aria-hidden], 메뉴 이름은 그대로", () => {
    linkStatus.pending = true;
    renderWithRouter(<AppHeader current="brawlers" mobile="root" />, { pathname: "/brawlers" });
    const links = within(menu()).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["브롤러", "이벤트", "랭킹"]);
    for (const a of links) {
      expect(a).toHaveClass("isg-header__nav-link");
      const [label, marker] = Array.from(a.children);
      expect(label).toHaveClass("isg-header__nav-label");
      expect(marker.tagName.toLowerCase()).toBe("span");
      expect(marker).toHaveClass("isg-pending");
      expect(marker).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("대기 표지는 메뉴 링크에만 둔다(로고 · 검색 아이콘 링크에는 없다)", () => {
    linkStatus.pending = true;
    const { container } = renderWithRouter(<AppHeader current={null} mobile="root" />, { pathname: "/about" });
    for (const logo of container.querySelectorAll(".isg-header__logo")) expect(logo.querySelector(".isg-pending")).toBeNull();
    expect(screen.getByRole("link", { name: "통합 검색" }).querySelector(".isg-pending")).toBeNull();
    expect(container.querySelectorAll(".isg-pending")).toHaveLength(3);
  });
});
