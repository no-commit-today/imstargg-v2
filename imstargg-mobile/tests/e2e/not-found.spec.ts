import { expect, test } from "@playwright/test";

for (const path of ["/nope", "/_sitemap"]) {
  test(`${path} 는 '페이지를 찾을 수 없어요' 이고 홈으로는 홈이다`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();
    await page.getByRole("link", { name: "홈으로" }).tap();
    await expect(page.getByRole("heading", { name: "지금 진행 중" })).toBeVisible();
    await expect(page).toHaveURL("/");
  });
}
