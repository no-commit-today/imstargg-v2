import { createElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, fakeRouter, renderWithRouter } from "../../tests/setup/nextRouter";
import { SiteHeader } from "./SiteHeader";

/** 서버가 내는 첫 HTML(헤더는 각 페이지가 서버에서 그린다). */
function serverHtml(ui: ReactElement, pathname = "/") {
  const client = new QueryClient();
  return renderToString(
    createElement(
      QueryClientProvider,
      { client },
      createElement(RouterProvider, { router: fakeRouter(), pathname }, ui),
    ),
  );
}

/** 속성 순서와 상관없이: 상단 바의 검색 아이콘 링크(`a.isg-btn--icon[href=/search][aria-label=통합 검색]`). */
function searchIconLinks(html: string): string[] {
  return (html.match(/<a [^>]*>/g) ?? []).filter(
    (tag) => tag.includes('class="isg-btn isg-btn--icon"') && tag.includes('href="/search"') && tag.includes('aria-label="통합 검색"'),
  );
}

describe("SiteHeader (서버 HTML)", () => {
  it("sub: 모바일 제목(p, h1 아님) · 뒤로 · 검색 링크가 첫 HTML 에 있다", () => {
    const html = serverHtml(<SiteHeader current="brawlers" variant="sub" title="콜트" />, "/brawlers/16000001");
    expect(html).toContain('class="isg-header isg-header--sub');
    expect(html).toMatch(/<p class="isg-header__title">콜트<\/p>/);
    expect(html).toContain('aria-label="뒤로"');
    expect(searchIconLinks(html)).toHaveLength(1);
    expect(html).not.toMatch(/<h1[^>]*>콜트/);
  });

  it("home: 모바일 상단 바가 없고 데스크탑 막대에는 로고 · 검색 칸 없이 메뉴만 있다", () => {
    const html = serverHtml(<SiteHeader current="home" variant="home" />);
    expect(html).not.toContain("isg-header__mobile");
    expect(html).not.toContain("isg-header__logo");
    expect(html).not.toContain("isg-header__search");
    expect(html).toContain("isg-header__desktop");
    expect(html).toContain('data-label="브롤러"');
  });

  it("root: 모바일 막대는 로고 링크 · 빈 칸 · 검색 링크, 데스크탑 막대는 로고 · 메뉴 · 통합 검색 칸", () => {
    const html = serverHtml(<SiteHeader current="events" variant="root" />, "/events");
    expect(html).toContain('class="isg-header"');
    expect(html).toContain("isg-header__spacer");
    expect(html.match(/class="isg-header__logo"/g)).toHaveLength(2);
    expect(html).toContain("isg-search isg-search--onheader isg-header__search");
    expect(html).not.toContain('aria-label="뒤로"');
    expect(searchIconLinks(html)).toHaveLength(1);
  });

  it("search: 모바일 막대가 뒤로 + 헤더 위 검색 칸(검색어 채움)이고 검색 아이콘 링크는 없다", () => {
    const html = serverHtml(<SiteHeader current="none" variant="search" query="콜트" />, "/search");
    expect(html).toContain('class="isg-header isg-header--search');
    expect(html).toContain('aria-label="뒤로"');
    // 데스크탑 칸 · 모바일 칸 둘 다 검색어를 채운다.
    expect(html.match(/value="콜트"/g)).toHaveLength(2);
    expect(searchIconLinks(html)).toHaveLength(0);
  });
});

describe("SiteHeader (상호작용)", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("데스크탑 메뉴는 current 칸에만 aria-current=page 를 단다", () => {
    renderWithRouter(<SiteHeader current="ranking" variant="root" />, { pathname: "/rankings" });
    const nav = screen.getAllByRole("navigation", { name: "주 메뉴" })[0];
    expect(within(nav).getByRole("link", { name: "랭킹" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "랭킹" })).toHaveAttribute("href", "/rankings");
    expect(within(nav).getByRole("link", { name: "브롤러" })).not.toHaveAttribute("aria-current");
    expect(within(nav).getByRole("link", { name: "이벤트" })).toHaveAttribute("href", "/events");
  });

  it("앞 화면이 없으면(주소로 바로 들어옴) 뒤로는 홈으로 간다", async () => {
    const user = userEvent.setup();
    const { router } = renderWithRouter(<SiteHeader current="brawlers" variant="sub" title="콜트" />);
    expect(window.history.length).toBe(1);
    await user.click(screen.getByRole("button", { name: "뒤로" }));
    expect(router.push).toHaveBeenCalledWith("/");
    expect(router.back).not.toHaveBeenCalled();
  });

  it("앞 화면이 있으면 뒤로는 브라우저 뒤로와 같다", async () => {
    window.history.pushState(null, "", "/brawlers/16000001");
    const user = userEvent.setup();
    const { router } = renderWithRouter(<SiteHeader current="brawlers" variant="sub" title="콜트" />);
    await user.click(screen.getByRole("button", { name: "뒤로" }));
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });
});
