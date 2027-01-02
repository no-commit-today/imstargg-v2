import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

/**
 * 첫 HTML 만으로 표가 보이는가(설계: 목록 · 랭킹 · 상세의 첫 HTML 에 표 행, 홈은 두 묶음의 카드). 화면마다의 행 수 · 값은 그 화면 스펙이
 * 첫 응답의 글자로 고정하고, 여기서는 데이터와 상관없는 공통 잣대만 본다.
 * - 자바스크립트를 끈 브라우저로 연다: 글자가 HTML 에 있어도 스트리밍의 숨은 조각(`<div hidden>`)에 있으면 보이지 않는다.
 *   첫 화면의 표 행(이벤트 목록은 카드 · 플레이어 배틀 탭은 전투 줄)이 보이고, 불러오는 중(`aria-busy="true"`)인 자리가 없다.
 * - 상세(브롤러 · 이벤트)는 빌드 때 그리지 않고 첫 요청이 만든다. 한 번 불러 만든 뒤 두 번째 응답(다시 그린 캐시)을 본다.
 * - 브롤러 상세의 패치 · 트로피 구간을 바꿔도 이 쪽의 RSC 요청(`_rsc`)이 없다(이벤트 · 티어는 brawler-detail.spec).
 */

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../../../shared/tests/fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const player = (tab = "") => `/players/${encodeURIComponent(TAGS.playerOk)}${tab}`;
const BRAWLER = "/brawlers/16000001";

const PAGES = [
  { path: "/", rows: "a.isg-now__card" },
  { path: "/", rows: "a.isg-best__card" },
  { path: "/brawlers", rows: ".isg-table__row" },
  { path: "/events", rows: 'section[aria-labelledby="rotation"] a.isg-event' },
  { path: "/events", rows: 'section[aria-labelledby="ranked"] a.isg-event' },
  { path: "/rankings", rows: ".isg-table__row" },
  { path: "/rankings/clubs", rows: ".isg-table__row" },
  { path: "/rankings/brawlers", rows: ".isg-table__row" },
  { path: BRAWLER, rows: ".isg-table__row", generated: true },
  { path: "/events/15001330", rows: ".isg-table__row", generated: true },
  { path: "/events/15000959", rows: ".isg-table__row", generated: true },
  { path: player(), rows: "li.isg-result-row" },
  { path: player("/brawlers"), rows: ".isg-table__row" },
  { path: `/clubs/${encodeURIComponent(TAGS.clubOk)}`, rows: ".isg-table__row" },
];

test.describe("자바스크립트 없이 본 첫 HTML", () => {
  test.use({ javaScriptEnabled: false });

  for (const p of PAGES) {
    test(`${p.path} ${p.rows}${p.generated ? "(첫 요청 뒤)" : ""}: 행이 보이고 불러오는 중인 자리가 없다`, async ({ page, request }) => {
      if (p.generated) expect((await request.get(p.path)).status()).toBe(200);
      await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
      const res = await page.goto(p.path);
      expect(res?.status()).toBe(200);
      const rows = page.locator(p.rows);
      await expect(rows.first()).toBeVisible();
      expect(await rows.count()).toBeGreaterThan(0);
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    });
  }
});

for (const path of ["/", "/brawlers", "/events", "/rankings", "/rankings/clubs", "/rankings/brawlers"]) {
  test(`${path}: 빌드 때 HTML 이 아니라 요청 때마다 새로 그리고 CDN 에만 둔다`, async ({ request }) => {
    const renderedAt = async () => {
      const res = await request.get(path);
      expect(res.headers()["cache-control"]).toBe("s-maxage=60, stale-while-revalidate=60");
      return Number(/renderedAt\\?":(\d{13})/.exec(await res.text())?.[1]);
    };
    const before = Date.now();
    const first = await renderedAt();
    expect(first).toBeGreaterThanOrEqual(before);
    expect(await renderedAt()).toBeGreaterThan(first);
  });
}

test("/sitemap.xml: 요청 때 만들고 CDN 에만 둔다", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.headers()["cache-control"]).toBe("s-maxage=60, stale-while-revalidate=60");
  expect(await res.text()).toContain("/events/15001330</loc>");
});

test("브롤러 상세: 패치 · 트로피 구간을 바꾸면 주소만 바뀌고 이 쪽의 RSC 요청이 없다", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BRAWLER);
  await expect(page.getByRole("heading", { level: 1, name: "콜트" })).toBeVisible();
  // 셀렉트를 누르기 전에 수화를 기다린다(player.spec 과 같다).
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
  const rsc: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname === BRAWLER && (url.searchParams.has("_rsc") || req.headers()["rsc"] === "1")) rsc.push(req.url());
  });

  const patchStats = page.waitForRequest((req) => /\/v1\/statistics\/brawler\/enemy\/result\?.*patchDate=2026-11-03/.test(req.url()));
  await page.getByRole("combobox", { name: /^패치/ }).click();
  await page.getByRole("option", { name: "11월 3일 패치" }).click();
  await patchStats;
  await expect(page).toHaveURL(/[?&]patch=2026-11-03(&|$)/);

  const ownership = page.waitForRequest((req) => /\/v1\/statistics\/brawler\/item\/ownership\?.*TROPHY_2000_PLUS/.test(req.url()));
  await page.getByRole("combobox", { name: /^트로피 구간/ }).click();
  await page.getByRole("option", { name: "브롤러 2,000+" }).click();
  await ownership;
  await expect(page).toHaveURL(/[?&]trophy=TROPHY_2000_PLUS(&|$)/);
  await expect(page.getByRole("table", { name: "콜트에게 어려운 상대" })).not.toHaveAttribute("aria-busy", "true");

  expect(rsc).toEqual([]);
});
