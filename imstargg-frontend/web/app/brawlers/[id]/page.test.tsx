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
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  window.history.replaceState(null, "", "/brawlers/16000001");
  server.use(
    http.get("*/v1/brawlers/:id", ({ params: p }) =>
      p.id === "16000001"
        ? HttpResponse.json({ brawler: COLT, items: { gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null } })
        : new HttpResponse(null, { status: 404 }),
    ),
    http.get("*/v1/brawlers/:id/info", () => new HttpResponse(null, { status: 404 })),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({ content: [{ patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" }] }),
    ),
    http.get("*/v1/statistics/brawler/result", () =>
      HttpResponse.json({
        totalBattleCount: 5000,
        items: [{ brawler: COLT, battleCount: 1200, pickRate: 0.24, winRate: 0.512, starPlayerRate: 0.1, tierScore: 60, tier: "A" }],
      }),
    ),
    ...["enemy", "pair", "trio"].map((k) => http.get(`*/v1/statistics/brawler/${k}/result`, () => HttpResponse.json({ content: [] }))),
    http.get("*/v1/statistics/brawler/item/ownership", () =>
      HttpResponse.json({ gears: [], gadgets: [], starPowers: [], hyperCharges: [], buffies: [] }),
    ),
    http.get("*/v1/ranking/brawlers/:id", () => HttpResponse.json({ content: [] })),
    http.get("*/v1/events/rotation", () => HttpResponse.json({ content: [] })),
    http.get("*/v1/events/ranked", () => HttpResponse.json({ content: [] })),
  );
});

describe("/brawlers/[id]", () => {
  it("ISR 60초 · 빌드 때 그리지 않고 첫 요청 때 만든다", async () => {
    expect(revalidate).toBe(60);
    expect(dynamicParams).toBe(true);
    expect(await generateStaticParams()).toEqual([]);
  });

  it("헤더는 부모 메뉴(브롤러)를 켜고, 이름은 본문의 h1 이다 · 지표", async () => {
    renderWithRouter(await Page(params("16000001")), { pathname: "/brawlers/16000001" });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "콜트" })).toBeInTheDocument();
    expect(within(main).getAllByText("51.2%").length).toBeGreaterThan(0);
    expect(within(main).getByRole("heading", { level: 1 })).not.toHaveClass("isg-sr");
    for (const nav of screen.getAllByRole("navigation", { name: "주 메뉴" })) {
      expect(within(nav).getByRole("link", { name: "브롤러" })).toHaveAttribute("aria-current", "true");
    }
  });

  it("없는 브롤러 · 숫자가 아닌 id 는 notFound", async () => {
    await expect(Page(params("99999999"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Page(params("abc"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  it("메타데이터: 이름 + 검색어 제목, 머리 지표를 넣은 설명, 없는 브롤러는 noindex", async () => {
    const found = await generateMetadata(params("16000001"));
    expect(found.title).toBe("콜트 티어 · 승률 · 상성 · 조합 | ImStarGG");
    expect(found.description).toContain("티어 A · 승률 51.2% · 픽률 24.0%");
    expect(found.alternates?.canonical).toMatch(/\/brawlers\/16000001$/);
    const missing = await generateMetadata(params("99999999"));
    expect(missing.robots).toEqual({ index: false, follow: false });
  });

  it("이동 경로 JSON-LD: 홈 › 브롤러 › 이름(마지막은 canonical 주소)", async () => {
    const { container } = renderWithRouter(await Page(params("16000001")), { pathname: "/brawlers/16000001" });
    const script = container.querySelector('script[type="application/ld+json"]');
    const items = JSON.parse(script?.textContent ?? "{}").itemListElement as { name: string; item: string }[];
    expect(items.map((i) => i.name)).toEqual(["홈", "브롤러", "콜트"]);
    expect(items.at(-1)?.item).toBe("https://imstargg.test/brawlers/16000001");
  });
});
