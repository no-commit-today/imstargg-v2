import { expect, test } from "@playwright/test";

/**
 * 운영 스모크(`pnpm test:e2e:prod`, playwright.prod.config.ts). 사람이 돌린다: dev 서버(3000)가 `/proxy-api` 로 운영 API 를 부른다.
 * 읽기만 한다 — 갱신 · 피드백 같은 쓰기, 플레이어 · 클럽 태그는 쓰지 않는다. 운영 데이터는 바뀌므로 값 대신 꼴(상태 200 ·
 * 제목 · 행이 하나 이상)만 본다. 광고 · 분석 요청은 막는다(운영 지표에 시험 방문이 남지 않게).
 */

test.beforeEach(async ({ page }) => {
  await page.route(/googlesyndication|googletagmanager|google-analytics|doubleclick|adtrafficquality/, (route) => route.abort());
});

test("홈이 뜬다: 통합 검색 칸", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle(/ImStarGG/);
  await expect(page.getByRole("searchbox", { name: "통합 검색" }).first()).toBeVisible();
});

test("/brawlers 가 뜬다: 브롤러 티어 표에 행이 있다", async ({ page }) => {
  const res = await page.goto("/brawlers");
  expect(res?.status()).toBe(200);
  const table = page.getByRole("table", { name: "브롤러 티어 표" });
  await expect(table).toBeVisible({ timeout: 15_000 });
  await expect(table.locator('a[href^="/brawlers/"]').first()).toBeVisible();
});

test("/events 가 뜬다: 진행 중 · 경쟁전 맵 카드가 있다", async ({ page }) => {
  const res = await page.goto("/events");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "이벤트" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("region", { name: "현재 진행 중" }).locator('a[href^="/events/"]').first()).toBeVisible();
  await expect(page.getByRole("region", { name: "경쟁전 맵" }).locator('a[href^="/events/"]').first()).toBeVisible();
});
