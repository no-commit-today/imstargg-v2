import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";

/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const footer = (page: Page) => page.getByTestId("footer").filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true }).filter({ visible: true });
const dialog = (page: Page) => page.getByTestId("dialog");
const OPINION = "콜트로 이겼는데 전적에는 졌다고 나와요.";

/** 만족도와 글을 적는다. */
async function write(page: Page, rating: string, content: string) {
  await dialog(page).getByRole("radio", { name: rating, exact: true }).click();
  await dialog(page).getByRole("textbox", { name: "의견" }).fill(content);
}

test("홈의 하단에서 소개로 가 의견을 보낸다", async ({ page }) => {
  // 픽스처 API 가 받는다. 다른 데로 가면 e2e.ts 가 막는다
  const sent: { url: string; body: { rating: string; content: string } }[] = [];
  page.on("request", (request) => void (request.method() === "POST" && sent.push({ url: request.url(), body: request.postDataJSON() })));
  await page.goto("/");
  await footer(page).getByRole("link", { name: "소개" }).click();
  await expect(page).toHaveURL("/about");
  await expect(heading(page, "소개")).toBeVisible();

  await page.getByTestId("scroll").filter({ visible: true }).getByRole("button", { name: "의견 보내기" }).first().click();
  await write(page, "불만족", OPINION);
  await dialog(page).getByRole("button", { name: "보내기" }).click();
  await expect(dialog(page).getByText("의견을 보냈어요")).toBeVisible();
  expect(sent).toEqual([
    { url: "http://127.0.0.1:4021/v1/feedback", body: { rating: "DISSATISFIED", content: expect.stringMatching(new RegExp(`^${OPINION}\\n\\[앱 \\d+\\.\\d+\\.\\d+ · .+\\]$`)) } },
  ]);

  await dialog(page).getByRole("button", { name: "닫기" }).last().click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page).toHaveURL("/about");
  await page.goBack();
  await expect(heading(page, "지금 진행 중")).toBeVisible();
});

test("홈에서 적다 밖을 눌러 닫은 의견을 소개에서 이어 쓴다", async ({ page }) => {
  await page.goto("/");
  await footer(page).getByRole("button", { name: "의견 보내기" }).click();
  await write(page, "만족", OPINION);
  await page.mouse.click(206, 40);
  await expect(dialog(page)).toHaveCount(0);
  await footer(page).getByRole("link", { name: "소개" }).click();
  await expect(heading(page, "소개")).toBeVisible();
  await footer(page).getByRole("button", { name: "의견 보내기" }).click();
  await expect(dialog(page).getByRole("radio", { name: "만족", exact: true })).toBeChecked();
  await expect(dialog(page).getByRole("textbox", { name: "의견" })).toHaveValue(OPINION);
});

test("화면보다 긴 의견 창은 보내기까지 밀리고 머리는 남는다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("/about?font-scale=1.3");
  await footer(page).getByRole("button", { name: "의견 보내기" }).click();
  await write(page, "매우 불만족", `${OPINION}\n`.repeat(40));
  const send = dialog(page).getByRole("button", { name: "보내기" });
  await dialog(page).getByRole("radio", { name: "매우 만족" }).scrollIntoViewIfNeeded();
  await expect(send).not.toBeInViewport({ ratio: 1 });
  // 적는 칸 밖을 잡고 민다. 칸 위에서는 칸 안의 글이 밀린다
  const chip = (await dialog(page).getByRole("radio", { name: "매우 만족" }).boundingBox())!;
  await page.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2);
  await page.mouse.wheel(0, 2_000);
  await expect(send).toBeInViewport({ ratio: 1 });
  await expect(dialog(page).getByTestId("dialog-head")).toBeInViewport({ ratio: 1 });
});

test("라이선스 창을 열어 끝까지 밀고 닫는다", async ({ page }) => {
  await page.goto("/about");
  const open = page.getByRole("button", { name: "오픈소스 라이선스" });
  await open.click();
  await expect(dialog(page).getByRole("heading", { name: "오픈소스 라이선스" })).toBeVisible();
  const licenses = dialog(page).getByRole("heading");
  await expect(licenses.nth(1)).toBeInViewport({ ratio: 1 });
  await page.mouse.move(206, 457);
  await expect(async () => {
    await page.mouse.wheel(0, 8_000);
    await expect(licenses.last()).toBeInViewport({ timeout: 100 });
  }).toPass();
  await expect(dialog(page).getByTestId("dialog-head")).toBeInViewport({ ratio: 1 });
  await dialog(page).getByRole("button", { name: "닫기" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(open).toBeInViewport();
  await expect(page).toHaveURL("/about");
});
