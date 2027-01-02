import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "../../shared/tests/setup/msw";
import { renderWithRouter } from "../tests/setup/nextRouter";
import Page from "./page";

const brawler = (id: number) => ({ id, name: { ko: `브롤러 ${id}` }, rarity: "RARE", role: "TANK", portraitImageUrl: null, pinImageUrl: null });
const IDS = [1, 2, 3, 4, 5, 6, 7];

const failed = () => new HttpResponse(null, { status: 500 });
const renderHome = async () => renderWithRouter(await Page());
const strips = () => screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);
const cards = (strip: string) => within(within(screen.getByRole("region", { name: strip })).getByRole("list")).getAllByRole("link");

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  server.use(
    http.get("*/v1/events/rotation", () =>
      HttpResponse.json({
        content: IDS.map((id) => ({
          event: { id, mode: null, mapName: { ko: `맵 ${id}` }, brawlStarsMapName: null, mapImageUrl: null },
          startTime: new Date(Date.now() - 3_600_000).toISOString(),
          endTime: new Date(Date.now() + (10 - id) * 3_600_000).toISOString(),
        })),
      }),
    ),
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: IDS.map(brawler) })),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({ content: [{ patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" }] }),
    ),
    http.get("*/v1/statistics/brawler/result", () =>
      HttpResponse.json({
        totalBattleCount: 1000,
        items: IDS.map((id) => ({ brawler: brawler(id), battleCount: 100, pickRate: 0.1, winRate: 0.5, starPlayerRate: 0.1, tierScore: id, tier: "A" })),
      }),
    ),
  );
});
afterEach(() => vi.restoreAllMocks());

function expectHero() {
  const hero = within(screen.getByRole("main")).getByRole("region", { name: "브롤스타즈 전적 · 브롤러 통계" });
  expect(within(hero).getByRole("heading", { level: 1, name: "브롤스타즈 전적 · 브롤러 통계" })).toBeInTheDocument();
  const form = within(hero).getByRole("search");
  expect(within(form).getByRole("searchbox", { name: "통합 검색" })).toBeInTheDocument();
  expect(within(form).getByRole("button", { name: "검색" })).toHaveAttribute("type", "submit");
  expect(within(hero).getByRole("button", { name: "태그 찾는 법" })).toHaveAttribute("aria-haspopup", "dialog");
  return hero;
}

describe("홈", () => {
  it("머리: 로고 · h1 · 검색 칸 + [검색] · '태그 찾는 법'. 양옆 그림은 꾸밈이고 먼저 받는다. 헤더에는 로고와 검색이 없다", async () => {
    const { container } = await renderHome();
    const hero = expectHero();
    // 이름이 있는 그림은 로고뿐이다.
    expect(within(hero).getAllByRole("img").map((img) => img.getAttribute("alt"))).toEqual(["ImStarGG"]);
    const art = Array.from(hero.querySelectorAll(".isg-home__art"));
    expect(art.map((img) => img.getAttribute("src"))).toEqual(["/assets/shelly_default.webp", "/assets/spike_default.webp"]);
    for (const img of art) expect(img).toHaveAttribute("loading", "eager");
    expect(container.querySelector(".isg-header__logo, .isg-header__search")).toBeNull();
  });

  it("지금 진행 중은 모든 이벤트를 곧 끝나는 순서로, 티어 상위는 여섯이다", async () => {
    await renderHome();
    expect(strips()).toEqual(["지금 진행 중", "이번 패치 티어 상위"]);
    expect(cards("지금 진행 중").map((a) => a.getAttribute("href"))).toEqual([7, 6, 5, 4, 3, 2, 1].map((id) => `/events/${id}`));
    expect(cards("이번 패치 티어 상위").map((a) => a.getAttribute("href"))).toEqual(
      [7, 6, 5, 4, 3, 2].map((id) => `/brawlers/${id}`),
    );
  });

  it("한쪽이 실패하면 그 묶음만 없고 오류 문구도 없다", async () => {
    server.use(http.get("*/v1/events/rotation", failed));
    await renderHome();
    expectHero();
    expect(strips()).toEqual(["이번 패치 티어 상위"]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("비어도 그 묶음만 없다", async () => {
    server.use(http.get("*/v1/statistics/patches", () => HttpResponse.json({ content: [] })));
    await renderHome();
    expect(strips()).toEqual(["지금 진행 중"]);
  });

  it("API 가 모두 실패해도 머리는 그대로다", async () => {
    server.use(http.get("*/v1/*", failed));
    await renderHome();
    expectHero();
    expect(strips()).toEqual([]);
  });

  it("JSON-LD: WebSite 의 SearchAction 은 통합 검색 주소를 가리키고(설계 8절), Organization 과 한 그래프다", async () => {
    const { container } = await renderHome();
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
    await renderHome();
    await user.click(screen.getByRole("button", { name: "태그 찾는 법" }));
    expect(await screen.findByRole("dialog", { name: "태그 찾는 법" })).toBeInTheDocument();
  });
});
