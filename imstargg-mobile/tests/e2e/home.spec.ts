import rotation from "@fixtures/events/rotation.json";
import { expect, test } from "@playwright/test";

test("홈이 픽스처의 로테이션을 그리고 콘솔 오류가 없다", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "지금 진행 중" })).toBeVisible();
  const { mode, mapName } = rotation.content[0]!.event;
  await expect(page.getByText(`${mode!.name.ko} · ${mapName.ko}`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("내용이 짧아도 하단이 화면 끝까지 닿는다", async ({ page }) => {
  await page.goto("/");
  const { mode, mapName } = rotation.content.at(-1)!.event;
  const last = (await page.getByText(`${mode!.name.ko} · ${mapName.ko}`).last().boundingBox())!;
  const footer = (await page.getByTestId("footer").boundingBox())!;
  expect(footer.y, "하단 앞에 남는 자리가 있다").toBeGreaterThan(last.y + last.height + 32);
  expect(footer.y + footer.height).toBe(page.viewportSize()!.height);
});

test("화면 주소는 바로 열리고, 없는 파일은 404 다", async ({ request }) => {
  const screen = await request.get("/players/2LYV0CGPJ");
  expect(screen.status()).toBe(200);
  expect(screen.headers()["content-type"]).toContain("text/html");
  expect((await request.get("/nope.js")).status()).toBe(404);
});

test("잘못된 주소 하나에 서버가 죽지 않는다", async ({ request }) => {
  expect((await request.get("/players/%E0%A4%A")).status()).toBe(400);
  expect((await request.get("/")).status()).toBe(200);
});
