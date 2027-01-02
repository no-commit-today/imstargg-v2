import rotation from "@fixtures/events/rotation.json";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { overflowing, touchTargets } from "../support/layout";

const TITLE = "브롤스타즈 전적 · 브롤러 통계";
/** 내용보다 짧은 화면. 길면 하단이 화면 끝에 붙어 내용의 끝을 따르지 않는다. */
const LOW = { width: 412, height: 640 };

const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
/** 첫 이벤트와 첫 티어 상위의 카드. */
const eventCard = (page: Page) => link(page, / 남음$/).first();
const topCard = (page: Page) => link(page, /, 승률 /).first();
const footerOf = (page: Page) => page.getByTestId("footer");
async function edges(one: Locator) {
  const { x, y, width, height } = (await one.boundingBox())!;
  return { left: x, top: y, right: x + width, bottom: y + height };
}

/** 홈을 열고 두 묶음의 카드와 글꼴이 올 때까지 기다린다. */
async function open(page: Page, scale = 1) {
  await page.goto(`/?font-scale=${scale}`);
  await expect(eventCard(page)).toBeVisible();
  await expect(topCard(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test("홈이 픽스처를 그리고 콘솔 오류가 없다", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await expect(link(page, / 남음$/)).toHaveCount(rotation.content.length);
  await expect(link(page, /, 승률 /)).toHaveText([/선더 프로그.*67\.6%/, /빈스.*62\.0%/, /루.*59\.4%/]);
  // 머리의 셋과 티어 상위의 초상 셋, 흐르는 줄은 카드가 두 벌이라 이벤트마다 둘
  const images = page.locator("img");
  await expect(images).toHaveCount(6 + 2 * rotation.content.length);
  const waiting = () => images.evaluateAll((all: HTMLImageElement[]) => all.filter((one) => !one.naturalWidth).map(({ src }) => src));
  await expect.poll(waiting, "받지 못한 그림").toEqual([]);
  expect(errors).toEqual([]);
});

test("머리와 묶음, 하단 사이가 20 · 24 · 40 이다", async ({ page }) => {
  await page.setViewportSize(LOW);
  await open(page);
  const [head, events, event, tops, top, footer] = await Promise.all(
    [page.getByTestId("home-hero"), link(page, "이벤트 전체"), eventCard(page), link(page, "브롤러 전체"), topCard(page), footerOf(page)].map(edges),
  );
  expect(events!.top - head!.bottom, "머리와 진행 중").toBeCloseTo(20);
  expect(tops!.top - event!.bottom, "진행 중과 티어 상위").toBeCloseTo(24);
  expect(footer!.top - top!.bottom, "티어 상위와 하단").toBeCloseTo(40);
});

for (const scale of [1, 1.3]) {
  test(`값이 와도 하단이 움직이지 않는다: 글자 ${scale}배`, async ({ page }) => {
    await page.setViewportSize(LOW);
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/v1/**", async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto(`/?font-scale=${scale}`);
    await expect(link(page, "브롤러 전체")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const before = await edges(footerOf(page));
    await expect(eventCard(page)).toHaveCount(0);

    answer();
    await expect(eventCard(page)).toBeVisible();
    await expect(topCard(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await edges(footerOf(page))).toEqual({ ...before, top: expect.closeTo(before.top, 0), bottom: expect.closeTo(before.bottom, 0) });
  });
}

test("둘 다 받지 못하면 머리와 하단만 있고 하단이 화면 끝까지 닿는다", async ({ page }) => {
  await page.route("**/v1/**", (route) => route.fulfill({ status: 404 }));
  await page.goto("/");
  await expect(page.getByRole("heading")).toHaveText([TITLE]);
  await expect(page.getByRole("button")).toHaveText(["태그 찾는 법", "의견 보내기"]);
  await expect(page.getByRole("link")).toHaveText(["브롤러", "이벤트", "랭킹", "#태그 또는 이름", "검색", "소개", "이용약관", "개인정보처리방침", "Supercell's Fan Content Policy"]);
  expect((await edges(footerOf(page))).bottom).toBe(page.viewportSize()!.height);
});

test.describe("좁은 화면과 큰 글자", () => {
  // 흐르는 줄은 화면 밖의 카드가 넘침으로 세어진다
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  for (const width of [360, 412]) {
    for (const scale of [1, 1.3]) {
      test(`그림 둘이 로고 · 제목 · 검색 상자 · 버튼과 겹치지 않는다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
        await page.setViewportSize({ width, height: 915 });
        await open(page, scale);
        const shelly = await edges(page.locator('img[src*="shelly_default"]'));
        const spike = await edges(page.locator('img[src*="spike_default"]'));
        // 쉘리의 위 1/6 은 빈 자리다
        shelly.top += (shelly.bottom - shelly.top) / 6;
        for (const [name, one] of [
          ["로고", page.getByRole("img", { name: "ImStarGG" })],
          ["제목", page.getByRole("heading", { name: TITLE })],
          ["검색 상자", link(page, "통합 검색").locator("..")],
          ["버튼", page.getByRole("button", { name: "태그 찾는 법" })],
        ] as const) {
          const box = await edges(one);
          for (const [picture, art] of [["쉘리", shelly], ["스파이크", spike]] as const) {
            const apart = art.right <= box.left || box.right <= art.left || art.bottom <= box.top || box.bottom <= art.top;
            expect.soft(apart, `${picture} · ${name}`).toBe(true);
          }
        }
      });

      test(`넘치지 않고 누르는 범위가 48 이상이다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
        // 화면에 잘린 것은 재지 않으므로 하단까지 다 보이게 늘린다
        await page.setViewportSize({ width, height: 1200 });
        await open(page, scale);
        expect(await page.evaluate(overflowing)).toEqual([]);
        const targets = await page.evaluate(touchTargets);
        expect(targets.map(({ name }) => name)).toEqual(expect.arrayContaining(["통합 검색", "이벤트 전체", "브롤러 전체", "Supercell's Fan Content Policy"]));
        expect(targets.filter((target) => target.width < 48 || target.height < 48)).toEqual([]);
      });
    }
  }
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
