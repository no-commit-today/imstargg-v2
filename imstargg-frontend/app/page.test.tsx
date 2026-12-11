import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithRouter } from "../tests/setup/nextRouter";
import Page from "./page";

describe("홈", () => {
  it("히어로 로고 · 화면 밖 h1 · 검색 칸 + [검색] · '태그 찾는 법' 만 있다", () => {
    const { container } = renderWithRouter(<Page />);
    const hero = screen.getByRole("region", { name: "브롤스타즈 전적 · 브롤러 통계" });
    expect(within(hero).getByRole("img", { name: "ImStarGG" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "브롤스타즈 전적 · 브롤러 통계" })).toHaveClass("isg-sr");

    const main = screen.getByRole("main");
    const form = within(main).getByRole("search");
    expect(within(form).getByRole("searchbox", { name: "통합 검색" })).toBeInTheDocument();
    expect(within(form).getByRole("button", { name: "검색" })).toHaveAttribute("type", "submit");
    expect(within(main).getByRole("button", { name: "태그 찾는 법" })).toHaveAttribute("aria-haspopup", "dialog");

    // 설명 문장 없음(메모리 결정 · 보드): 본문에 문단이 없고 옛 부제도 없다.
    expect(main.querySelectorAll("p")).toHaveLength(0);
    expect(screen.queryByText(/메타 검색/)).toBeNull();
    // 헤더: 모바일 상단 바 없음, 데스크탑 막대는 로고 · 검색 칸 없이 메뉴만.
    expect(container.querySelector(".isg-header__mobile")).toBeNull();
    expect(container.querySelector(".isg-header__logo")).toBeNull();
    expect(container.querySelector(".isg-header__search")).toBeNull();
  });

  it("JSON-LD: WebSite 의 SearchAction 은 통합 검색 주소를 가리키고(설계 8절), Organization 과 한 그래프다", () => {
    const { container } = renderWithRouter(<Page />);
    const script = container.querySelector('script[type="application/ld+json"]');
    const graph = JSON.parse(script?.textContent ?? "{}")["@graph"] as Record<string, unknown>[];
    expect(graph.map((n) => n["@type"])).toEqual(["WebSite", "Organization"]);
    expect(graph[0].potentialAction).toEqual({
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: "https://imstargg.test/search?q={search_term_string}" },
      "query-input": "required name=search_term_string",
    });
  });

  it("'태그 찾는 법' 을 누르면 대화상자가 열린다", async () => {
    const user = userEvent.setup();
    renderWithRouter(<Page />);
    await user.click(screen.getByRole("button", { name: "태그 찾는 법" }));
    expect(await screen.findByRole("dialog", { name: "태그 찾는 법" })).toBeInTheDocument();
  });
});
