import { describe, it, expect } from "vitest";
import { routes } from "@/lib/routes";

describe("routes.player / routes.club", () => {
  it("태그를 canonical %23 인코딩 경로로 만든다", () => {
    expect(routes.player("#88J8Q9RPV")).toBe("/players/%2388J8Q9RPV");
    expect(routes.club("#2U8CVLQQ9")).toBe("/clubs/%232U8CVLQQ9");
  });

  it("# 없는 태그도 정규화해 동일한 경로를 만든다", () => {
    expect(routes.player("88J8Q9RPV")).toBe("/players/%2388J8Q9RPV");
    expect(routes.club("2u8cvlqq9")).toBe("/clubs/%232U8CVLQQ9");
  });
});

describe("routes 나머지", () => {
  it("고정 주소", () => {
    expect(routes.home()).toBe("/");
    expect(routes.rankings()).toBe("/rankings");
    expect(routes.clubRankings()).toBe("/rankings/clubs");
    expect(routes.brawlerRankings()).toBe("/rankings/brawlers");
    expect(routes.about()).toBe("/about");
    expect(routes.terms()).toBe("/terms");
    expect(routes.privacy()).toBe("/privacy");
  });
  it("playerBrawlers 는 태그를 인코딩한다", () => {
    expect(routes.playerBrawlers("#88J8Q9RPV")).toBe("/players/%2388J8Q9RPV/brawlers");
  });
  it("search 는 질의를 인코딩하고 없으면 생략한다", () => {
    expect(routes.search()).toBe("/search");
    expect(routes.search("")).toBe("/search");
    expect(routes.search("#2PP Q")).toBe("/search?q=%232PP%20Q");
  });
});
