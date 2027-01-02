import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import Page, { dynamicParams, generateMetadata, generateStaticParams, revalidate } from "./page";

const COLT = {
  id: 16000001,
  name: { ko: "콜트", en: "COLT" },
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
};
const BALL = {
  id: 15001330,
  mode: { id: 5, name: { ko: "브롤볼" }, iconImageUrl: "https://cdn.test/mode/5.webp", resultType: "RESULT" },
  mapName: { ko: "인기 급증" },
  brawlStarsMapName: null,
  mapImageUrl: "https://cdn.test/map/15001330.webp",
};
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  window.history.replaceState(null, "", "/events/15001330");
  server.use(
    http.get("*/v1/events/rotation", () => HttpResponse.json({ content: [] })),
    http.get("*/v1/events/ranked", () => HttpResponse.json({ content: [] })),
    http.get("*/v1/events/:id", ({ params: p }) =>
      p.id === "15001330" ? HttpResponse.json(BALL) : new HttpResponse(null, { status: 404 }),
    ),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({ content: [{ patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" }] }),
    ),
    http.get("*/v1/statistics/brawler/result", () =>
      HttpResponse.json({
        totalBattleCount: 5000,
        items: [{ brawler: COLT, battleCount: 1200, pickRate: 0.24, winRate: 0.512, starPlayerRate: 0.1, tierScore: 60, tier: "A" }],
      }),
    ),
  );
});

describe("/events/[id]", () => {
  it("ISR 60초 · 빌드 때 그리지 않고 첫 요청 때 만든다", async () => {
    expect(revalidate).toBe(60);
    expect(dynamicParams).toBe(true);
    expect(await generateStaticParams()).toEqual([]);
  });

  it("헤더(부모인 이벤트 메뉴 켬) · 머리(맵 이름 h1 · 전투 수) · 표", async () => {
    renderWithRouter(await Page(params("15001330")), { pathname: "/events/15001330" });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "인기 급증" })).toBeInTheDocument();
    expect(within(main).getByRole("region", { name: "인기 급증" })).toHaveTextContent("5,000전투 · 최근 업데이트: ");
    expect(within(main).getByRole("table", { name: "이벤트 통계" })).toHaveTextContent("51.2%");
    expect(screen.getAllByRole("link", { name: "이벤트" }).some((a) => a.getAttribute("aria-current") === "true")).toBe(true);
  });

  it("없는 이벤트 · 숫자가 아닌 id 는 notFound", async () => {
    await expect(Page(params("99999999"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Page(params("abc"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  it("메타데이터: 맵 · 모드 + 검색어 제목, 위쪽 브롤러 설명, 없는 이벤트는 noindex", async () => {
    const found = await generateMetadata(params("15001330"));
    expect(found.title).toBe("인기 급증 (브롤볼) 추천 브롤러 · 티어 · 승률 | ImStarGG");
    expect(found.description).toBe("브롤스타즈 브롤볼 맵 인기 급증의 추천 브롤러: 콜트. 브롤러별 티어 · 승률 · 픽률.");
    expect(found.robots).toBeUndefined();
    expect(found.alternates?.canonical).toMatch(/\/events\/15001330$/);
    const missing = await generateMetadata(params("99999999"));
    expect(missing.robots).toEqual({ index: false, follow: false });
    const bad = await generateMetadata(params("abc"));
    expect(bad.robots).toEqual({ index: false, follow: false });
  });

  it("열려 있지 않고 통계도 없는 지난 맵은 noindex", async () => {
    server.use(http.get("*/v1/statistics/brawler/result", () => HttpResponse.json({ totalBattleCount: 0, items: [] })));
    const past = await generateMetadata(params("15001330"));
    expect(past.robots).toEqual({ index: false, follow: false });
  });

  it("이동 경로 JSON-LD: 홈 › 이벤트 › 맵 이름(마지막은 canonical 주소)", async () => {
    const { container } = renderWithRouter(await Page(params("15001330")), { pathname: "/events/15001330" });
    const script = container.querySelector('script[type="application/ld+json"]');
    const items = JSON.parse(script?.textContent ?? "{}").itemListElement as { name: string; item: string }[];
    expect(items.map((i) => i.name)).toEqual(["홈", "이벤트", "인기 급증"]);
    expect(items.at(-1)?.item).toBe("https://imstargg.test/events/15001330");
  });
});
