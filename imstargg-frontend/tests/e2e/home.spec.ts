import { expect, test, type Page } from "@playwright/test";

/**
 * 홈 픽스처 빌드 확인. 픽스처 API 밖의 요청은 막는다. 첫 HTML · CDN 헤더는 first-html.spec, 검색 칸 → /search 는 search.spec 이 본다.
 * - 묶음: 지금 진행 중은 이벤트 목록의 모든 이벤트가 왼쪽으로 흐르는 한 줄, 티어 상위는 브롤러 목록의 앞 여섯(744 미만은 셋만 보인다).
 * - 머리: 양옆 그림이 모든 폭에서 보이고 검색 칸 · '태그 찾는 법' 과 겹치지 않는다.
 * - 744 이상: 칸에 포커스가 가면 칸 면 4px 아래, 면의 왼쪽 끝에 맞춰 목록이 뜬다.
 */

const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1199, 1200, 1440];

async function open(page: Page, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
}

test("두 묶음은 이벤트 목록의 진행 중 이벤트 · 브롤러 목록의 앞 여섯과 같은 차례다", async ({ request }) => {
  const ids = async (path: string, kind: "events" | "brawlers") => {
    const html = await (await request.get(path)).text();
    return [...new Set([...html.matchAll(new RegExp(`href="/${kind}/(\\d+)"`, "g"))].map((m) => m[1]))];
  };
  const events = await ids("/", "events");
  expect(events.length).toBeGreaterThan(4);
  expect(events).toEqual((await ids("/events", "events")).slice(0, events.length));
  const brawlers = await ids("/", "brawlers");
  expect(brawlers).toHaveLength(6);
  expect(brawlers).toEqual((await ids("/brawlers", "brawlers")).slice(0, 6));
});

for (const width of WIDTHS) {
  test(`${width}px: 가로 넘침 0 · 카드 수 · 그림이 칸과 겹치지 않는다`, async ({ page }) => {
    await open(page, width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    // 한 줄이고, 화면 좌우 끝까지 나간다.
    const rail = page.locator(".isg-nowrail");
    const box = (await rail.boundingBox())!;
    expect(box.height).toBeLessThan(80);
    expect(Math.round(box.width)).toBe(Math.min(width, 1280));
    await expect(page.locator(".isg-best__card").filter({ visible: true })).toHaveCount(width < 744 ? 3 : 6);

    const art = page.locator(".isg-home__art");
    await expect(art).toHaveCount(2);
    for (const img of await art.all()) {
      await expect(img).toBeInViewport({ ratio: 1 });
      expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    }
    const hits = await page.evaluate(() => {
      // 쉘리 그림은 위쪽 1/6 이 빈 자리다(DS README HomeHero): 보이는 머리부터 잰다.
      const boxes = Array.from(document.querySelectorAll<HTMLElement>(".isg-home__art"), (el) => {
        const r = el.getBoundingClientRect();
        return el.matches(".isg-home__art--left") ? new DOMRect(r.x, r.y + r.height / 6, r.width, (r.height * 5) / 6) : r;
      });
      const texts = Array.from(document.querySelectorAll<HTMLElement>(".isg-home__logo, .isg-home__say, .isg-home__form, .isg-home__guide > button"));
      return texts
        .filter((el) => {
          const t = el.getBoundingClientRect();
          return boxes.some((b) => b.left < t.right && t.left < b.right && b.top < t.bottom && t.top < b.bottom);
        })
        .map((el) => el.className);
    });
    expect(hits).toEqual([]);
  });
}

for (const width of [744, 1440]) {
  test(`${width}px: 검색 칸에 포커스가 가면 칸 면 바로 아래에 최근 검색이 묶음 위로 뜨고, 바깥을 누르면 닫힌다`, async ({ page }) => {
    await open(page, width);
    await page.getByRole("searchbox", { name: "통합 검색" }).click();
    const drop = page.getByRole("region", { name: "통합 검색" });
    await expect(drop).toBeVisible();
    const form = (await page.getByRole("search").boundingBox())!;
    const box = (await drop.boundingBox())!;
    expect(Math.round(box.x - form.x)).toBe(0);
    expect(Math.round(box.y - (form.y + form.height))).toBe(4);
    expect(Math.round(box.width)).toBe(480);
    await page.locator(".isg-home__say").click();
    await expect(drop).toHaveCount(0);
  });
}

test("지금 진행 중: 왼쪽으로 흐르고, 마우스를 올리면 멈추고, 밀면 민 자리에서 다시 흐르고, 단추로 멈춘다", async ({ page }) => {
  await open(page, 1440);
  const rail = page.locator(".isg-nowrail");
  const left = () => rail.locator("li").first().evaluate((el) => el.getBoundingClientRect().left);
  const moves = async () => {
    const from = await left();
    await page.waitForTimeout(400);
    return Math.round((await left()) - from);
  };
  await expect.poll(moves, { timeout: 10_000 }).toBeLessThan(0);

  await rail.hover();
  await expect.poll(moves).toBe(0);
  const before = await left();
  await rail.evaluate((el) => {
    el.scrollLeft = 300;
  });
  await page.mouse.move(5, 5);
  // 밀린 만큼을 움직임으로 옮겨 스크롤은 0 으로 돌아가고 자리는 이어진다.
  await expect.poll(() => rail.evaluate((el) => el.scrollLeft), { timeout: 10_000 }).toBe(0);
  expect(await left()).toBeLessThan(before - 290);

  await page.getByRole("button", { name: "움직임 멈추기" }).click();
  await expect.poll(moves).toBe(0);
});

test("지금 진행 중: 흘러간 뒤에도 키보드로 간 카드가 화면 안에 보인다", async ({ page }) => {
  await open(page, 390);
  const cards = page.locator(".isg-nowrail > .isg-now").first().getByRole("link");
  // 첫 카드가 화면 왼쪽으로 다 나갈 때까지 흐르게 둔다.
  await expect.poll(() => cards.first().evaluate((el) => el.getBoundingClientRect().right), { timeout: 20_000 }).toBeLessThan(0);
  await page.getByRole("link", { name: "이벤트 전체" }).focus();
  const count = await cards.count();
  for (let i = 0; i < count; i++) {
    await page.keyboard.press("Tab");
    await expect(cards.nth(i)).toBeFocused();
    await expect(cards.nth(i)).toBeInViewport({ ratio: 0.99 });
  }
  await page.keyboard.press("Shift+Tab");
  await expect(cards.nth(count - 2)).toBeFocused();
  await expect(cards.nth(count - 2)).toBeInViewport({ ratio: 0.99 });
});

test("움직임 줄이기: 흐르지 않고 한 벌만 있는 미는 줄이다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, 390);
  await expect(page.locator(".isg-nowrail > .isg-now").filter({ visible: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "움직임 멈추기" })).toHaveCount(0);
});
