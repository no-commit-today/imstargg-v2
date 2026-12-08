import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../tests/setup/msw";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import Page, { revalidate } from "./page";

const brawler = (id: number, ko: string) => ({
  id,
  name: { ko, en: ko },
  rarity: "EPIC",
  role: "TANK",
  portraitImageUrl: null,
  pinImageUrl: null,
});
const item = (b: ReturnType<typeof brawler>, tier: string | null, winRate: number) => ({
  brawler: b,
  battleCount: 1000,
  pickRate: 0.05,
  winRate,
  starPlayerRate: 0.1,
  tierScore: tier ? 50 : 0,
  tier,
});

beforeEach(() => {
  window.history.replaceState(null, "", "/brawlers");
  const a = brawler(1, "가");
  const b = brawler(2, "나");
  const c = brawler(3, "다");
  server.use(
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [a, b, c] })),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({ content: [{ patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" }] }),
    ),
    http.get("*/v1/statistics/brawler/result", () =>
      HttpResponse.json({ totalBattleCount: 3000, items: [item(a, "S", 0.61), item(b, null, 0.7), item(c, "A", 0.52)] }),
    ),
  );
});

describe("/brawlers", () => {
  it("ISR 60초", () => {
    expect(revalidate).toBe(60);
  });

  it("헤더(브롤러 메뉴) · h1 · 등급 있는 행만 든 표를 그린다", async () => {
    renderWithRouter(await Page(), { pathname: "/brawlers" });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "브롤러" })).toBeInTheDocument();
    const table = within(main).getByRole("table", { name: "브롤러 티어 표" });
    // 행 링크(행 전체를 덮는 빈 링크)의 이름이 브롤러 이름이다. 등급 없는 '나' 는 빠진다.
    const rowLinks = within(table)
      .getAllByRole("link")
      .filter((a) => a.classList.contains("isg-table__link"));
    expect(rowLinks.map((a) => [a.getAttribute("aria-label"), a.getAttribute("href")])).toEqual([
      ["가", "/brawlers/1"],
      ["다", "/brawlers/3"],
    ]);
    expect(within(table).getByText("61.0%")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "브롤러" }).some((a) => a.getAttribute("aria-current") === "page")).toBe(true);
  });
});
