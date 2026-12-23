import { createElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, fakeRouter, renderWithRouter } from "../../tests/setup/nextRouter";
import { SiteHeader } from "./SiteHeader";

/* Vitest 의 pages 라우터 Link 는 대기가 없다: 프레임워크 경계인 useLinkStatus 만 바꿔 쪽 이동 대기를 본다(LinkPending.test). */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

beforeEach(() => {
  linkStatus.pending = false;
});

/** 서버가 내는 첫 HTML(헤더는 각 페이지가 서버에서 그린다). */
function serverHeader(ui: ReactElement, pathname = "/"): HTMLElement {
  const html = renderToString(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(RouterProvider, { router: fakeRouter(), pathname }, ui),
    ),
  );
  const page = document.createElement("div");
  page.innerHTML = html;
  return page;
}

const bars = (page: HTMLElement) => ({
  desktop: page.querySelector<HTMLElement>(".isg-header > .isg-header__desktop")!,
  mobile: page.querySelector<HTMLElement>(".isg-header > .isg-header__mobile")!,
});
const menuOf = (bar: HTMLElement) => Array.from(bar.querySelectorAll(".isg-header__nav-link"), (a) => a.textContent);

describe("SiteHeader (서버 HTML)", () => {
  it("두 막대가 같은 메뉴를 갖는다: 데스크탑은 글자 로고 · 검색 칸, 744 미만은 정사각 로고 · 검색 버튼", () => {
    const { desktop, mobile } = bars(serverHeader(<SiteHeader menu="events" />, "/events"));
    expect(menuOf(desktop)).toEqual(["브롤러", "이벤트", "랭킹"]);
    expect(menuOf(mobile)).toEqual(["브롤러", "이벤트", "랭킹"]);
    expect(desktop.querySelector(".isg-header__logo > img")).toHaveAttribute("src", "/assets/logo.svg");
    expect(mobile.querySelector(".isg-header__logo > img")).toHaveAttribute("src", "/assets/icon-small.svg");
    for (const bar of [desktop, mobile]) {
      expect(bar.querySelector(".isg-header__logo")).toHaveAttribute("href", "/");
      expect(bar.querySelector(".isg-header__logo > img")).toHaveAttribute("alt", "ImStarGG");
    }
    expect(desktop.querySelector(".isg-search.isg-search--onheader.isg-header__search")).not.toBeNull();
    const search = mobile.querySelector('a.isg-btn--icon[aria-label="통합 검색"]');
    expect(search).toHaveAttribute("href", "/search");
  });

  it("처음에는 숨지 않는다", () => {
    expect(serverHeader(<SiteHeader menu={null} />).querySelector(".isg-header")).not.toHaveAttribute("data-hidden");
  });

  it("home: 두 막대 모두 메뉴만 있다(로고와 검색은 본문에)", () => {
    const { desktop, mobile } = bars(serverHeader(<SiteHeader menu={null} variant="home" />));
    for (const bar of [desktop, mobile]) {
      expect(menuOf(bar)).toEqual(["브롤러", "이벤트", "랭킹"]);
      expect(bar.children).toHaveLength(1);
    }
  });

  it("search: 데스크탑 칸에 검색어를 채우고, 744 미만 막대에는 검색 버튼이 없다(칸이 본문에 있다)", () => {
    const { desktop, mobile } = bars(serverHeader(<SiteHeader menu={null} variant="search" query="콜트" />, "/search"));
    expect(desktop.querySelector("input")).toHaveAttribute("value", "콜트");
    expect(mobile.querySelector(".isg-header__logo")).not.toBeNull();
    expect(mobile.querySelector(".isg-btn--icon")).toBeNull();
    expect(mobile.querySelector("input")).toBeNull();
  });
});

describe("SiteHeader — 지금 메뉴", () => {
  const link = (name: string) =>
    screen.getAllByRole("navigation", { name: "주 메뉴" }).map((nav) => within(nav).getByRole("link", { name }));

  it("목록은 그 메뉴에만 aria-current=page 를 단다", () => {
    renderWithRouter(<SiteHeader menu="ranking" />, { pathname: "/rankings" });
    for (const a of link("랭킹")) expect(a).toHaveAttribute("aria-current", "page");
    for (const a of [...link("브롤러"), ...link("이벤트")]) expect(a).not.toHaveAttribute("aria-current");
  });

  it("상세는 부모 메뉴를 켜되 지금 쪽으로 읽히지 않는다(aria-current=true)", () => {
    renderWithRouter(<SiteHeader menu="brawlers" parent />, { pathname: "/brawlers/16000001" });
    for (const a of link("브롤러")) {
      expect(a).toHaveAttribute("aria-current", "true");
      expect(a).toHaveAttribute("href", "/brawlers");
    }
  });

  it("홈 · 플레이어 · 문서 화면은 아무것도 켜지 않는다", () => {
    const { container } = renderWithRouter(<SiteHeader menu={null} />, { pathname: "/about" });
    expect(container.querySelector("[aria-current]")).toBeNull();
  });
});

describe("SiteHeader — 쪽 이동 대기", () => {
  it("평소에는 대기 표지가 없다", () => {
    const { container } = renderWithRouter(<SiteHeader menu="brawlers" />, { pathname: "/brawlers" });
    expect(container.querySelector(".isg-pending")).toBeNull();
  });

  it("대기 중이면 메뉴 링크의 이름 뒤에 빈 표지를 둔다. 메뉴 이름은 그대로이고 로고 · 검색에는 없다", () => {
    linkStatus.pending = true;
    const { container } = renderWithRouter(<SiteHeader menu="brawlers" />, { pathname: "/brawlers" });
    const markers = Array.from(container.querySelectorAll(".isg-pending"));
    expect(markers).toHaveLength(6);
    for (const marker of markers) {
      expect(marker).toHaveAttribute("aria-hidden", "true");
      expect(marker.parentElement).toHaveClass("isg-header__nav-link");
      expect(marker.previousElementSibling).toHaveClass("isg-header__nav-label");
    }
    expect(menuOf(container.querySelector<HTMLElement>(".isg-header__mobile")!)).toEqual(["브롤러", "이벤트", "랭킹"]);
  });
});
