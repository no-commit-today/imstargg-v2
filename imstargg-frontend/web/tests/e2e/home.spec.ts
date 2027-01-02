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
    // 카드 폭은 글자를 따른다: 글자 뒤에 빈 자리를 두지 않는다(DS README HomeStrip).
    const spare = await rail.locator(".isg-now").first().locator("li").evaluateAll((items) =>
      items.map((li) => {
        const card = li.getBoundingClientRect();
        const texts = Array.from(li.querySelectorAll(".isg-now__name, .isg-now__sub > :not(.isg-sr)"), (el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().right;
        });
        return card.right - Math.max(...texts);
      }),
    );
    expect(Math.max(...spare)).toBeLessThan(18);
    expect((await rail.locator("li").first().boundingBox())!.height).toBe(width < 744 ? 44 : 68);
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

/** 흐르는 줄의 자리. shift(from) 은 그때부터 카드가 오른쪽으로 옮겨 간 거리다(한 바퀴를 넘어도 이어서 센다). */
async function railOf(page: Page) {
  const rail = page.locator(".isg-nowrail");
  const left = () => rail.locator("li").first().evaluate((el) => el.getBoundingClientRect().left);
  const lap = await rail.locator(".isg-now").first().evaluate((el) => el.getBoundingClientRect().width);
  const shift = async (from: number) => {
    const by = (((await left()) - from) % lap + lap) % lap;
    return Math.round(by > lap / 2 ? by - lap : by);
  };
  const moves = async () => {
    const from = await left();
    await page.waitForTimeout(400);
    return shift(from);
  };
  const box = (await rail.boundingBox())!;
  /**
   * 멈춘 줄에서 좌표와 다른 자리에 그려진 카드 수. 좌표는 맞는데 화면에는 앞의 자리가 남는 일이 있어(Chrome, 2026-12-23) 찍은 그림에서
   * 모드 색 칸의 왼쪽 끝을 본다: 안쪽 3px 은 칸의 색, 바깥 3px 은 칸의 색이 아니다.
   */
  const misdrawn = async () => {
    const cells = await rail.locator(".isg-now__mode").evaluateAll(
      (els, { from, to }) =>
        els
          .map((el) => ({ at: el.getBoundingClientRect(), color: getComputedStyle(el).backgroundColor }))
          .filter(({ at }) => at.left - 3 > from && at.right < to)
          .map(({ at, color }) => ({ x: at.left, y: at.top + at.height / 2, color })),
      { from: Math.max(box.x, 0) + 40, to: box.x + box.width - 80 },
    );
    expect(cells.length).toBeGreaterThan(0);
    const png = (await page.screenshot({ scale: "css" })).toString("base64");
    return page.evaluate(
      async ({ png, cells }) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const pen = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
        pen.drawImage(image, 0, 0);
        const has = (x: number, y: number, color: string) => {
          const want = color.match(/\d+/g)!.map(Number);
          return pen.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3).every((v, i) => Math.abs(v - want[i]) < 8);
        };
        return cells.filter(({ x, y, color }) => !has(x + 3, y, color) || has(x - 3, y, color)).length;
      },
      { png, cells },
    );
  };
  return { rail, left, shift, moves, misdrawn, x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("지금 진행 중(마우스): 왼쪽으로 흐르고, 올리면 멈추고, 끌면 양쪽으로 밀리고, 나가면 그 자리에서 다시 흐른다", async ({ page }) => {
  await open(page, 1440);
  const { left, shift, moves, misdrawn, x, y } = await railOf(page);
  await expect.poll(moves, { timeout: 10_000 }).toBeLessThan(0);
  await expect(page.locator(".isg-strip").first().getByRole("button")).toHaveCount(0);

  // 처음 올릴 때는 맞고 두 번째부터 어긋난 일이 있었다: 여러 번 드나든다.
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(x, y);
    await expect.poll(moves).toBe(0);
    expect(await misdrawn(), `${i + 1}번째 올림`).toBe(0);
    await page.mouse.move(5, 5);
    await expect.poll(moves).toBeLessThan(0);
  }
  await page.mouse.move(x, y);
  await expect.poll(moves).toBe(0);
  // 오른쪽으로 끌면 이미 지나간 이벤트가 나온다(첫 카드보다 앞으로도).
  for (const by of [-250, 300, 500]) {
    const from = await left();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + by, y, { steps: 8 });
    await page.mouse.up();
    expect(await shift(from)).toBe(by);
    expect(await misdrawn()).toBe(0);
  }
  // 트랙패드의 옆 밀기도 양쪽으로 된다.
  for (const by of [200, -350]) {
    const from = await left();
    await page.mouse.wheel(by, 0);
    await expect.poll(() => shift(from)).toBe(-by);
    expect(await misdrawn()).toBe(0);
  }
  // 끌고 놓은 것은 누른 것이 아니다.
  await page.waitForTimeout(300);
  expect(new URL(page.url()).pathname).toBe("/");

  const from = await left();
  await page.mouse.move(5, 5);
  await expect.poll(moves).toBeLessThan(0);
  expect(Math.abs(await shift(from))).toBeLessThan(150);

  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await expect(page).toHaveURL(/\/events\/\d+$/);
});

test("지금 진행 중(손가락): 누르고 있으면 멈추고, 밀면 밀리고, 톡 누르면 이벤트로 간다", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await open(page, 390);
  const { rail, left, shift, moves, misdrawn, y } = await railOf(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 195) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await expect.poll(moves, { timeout: 10_000 }).toBeLessThan(0);

  // 3초가 지나도 손을 떼기 전에는 멈춰 있고, 떼어도 링크로 가지 않는다.
  await touch("touchStart");
  const held = await left();
  await page.waitForTimeout(3500);
  expect(Math.abs(await shift(held))).toBeLessThanOrEqual(1);
  expect(await misdrawn()).toBe(0);
  await touch("touchEnd");
  await page.waitForTimeout(300);
  expect(new URL(page.url()).pathname).toBe("/");

  // 오른쪽으로 밀면 지나간 이벤트가 나온다.
  await touch("touchStart");
  for (let i = 1; i <= 10; i++) await touch("touchMove", 195 + i * 15);
  await touch("touchEnd");
  await expect.poll(() => shift(held)).toBeGreaterThan(80);
  await expect(rail).not.toHaveAttribute("data-paused", "true", { timeout: 6000 });
  await expect.poll(moves).toBeLessThan(0);

  await page.touchscreen.tap(195, y);
  await expect(page).toHaveURL(/\/events\/\d+$/);
  await context.close();
});

test("지금 진행 중(손가락): 세로로 흔들려도 손을 따라오고, 놓으면 미끄러지다 서지 않고 제 빠르기로 이어진다", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await open(page, 390);
  const { rail, left, shift, moves, y } = await railOf(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, dy = 0) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y + dy }] });
  await expect.poll(moves, { timeout: 10_000 }).toBeLessThan(0);

  await touch("touchStart", 340);
  const from = await left();
  for (let i = 1; i <= 12; i++) {
    await touch("touchMove", 340 - i * 20, i * 4);
    // 손과 줄이 붙어 다닌다. 첫 움직임만 밀리고 얼어붙던 일이 있었다(iPhone, 2026-12-24).
    await expect.poll(() => shift(from)).toBe(-i * 20);
  }
  /** 프레임마다 왼쪽으로 간 거리. CSS 가 다시 흘리기 시작하고 30프레임까지 잰다. */
  const frames = rail.evaluate(
    (el) =>
      new Promise<{ t: number; by: number }[]>((resolve) => {
        const list = el.querySelector(".isg-now")!;
        const lap = list.getBoundingClientRect().width;
        const seen: { t: number; by: number }[] = [];
        let last = list.getBoundingClientRect().left;
        let after = 0;
        const step = (t: number) => {
          const now = list.getBoundingClientRect().left;
          seen.push({ t, by: (((last - now) % lap) + lap * 1.5) % lap - lap / 2 });
          last = now;
          if (!(el as HTMLElement).dataset.paused) after++;
          if (after < 30) requestAnimationFrame(step);
          else resolve(seen);
        };
        requestAnimationFrame(step);
      }),
  );
  // 던지듯 마지막 셋을 이어서 보내고 놓는다.
  for (let i = 13; i <= 15; i++) await touch("touchMove", 340 - i * 20, i * 4);
  await touch("touchEnd");
  const seen = await frames;
  const pace = (list: typeof seen) => list.slice(1).reduce((sum, { by }) => sum + by, 0) / (list.at(-1)!.t - list[0].t);
  const own = pace(seen.slice(-30));
  const lifted = seen.findIndex((_, i) => i > 0 && seen.slice(0, i).reduce((sum, { by }) => sum + by, 0) >= 59);
  const glide = seen.slice(lifted);
  // 스스로 흐르는 만큼을 빼고도 더 미끄러지되, 한 화면을 넘지 않는다.
  const extra = glide.reduce((sum, { by }) => sum + by, 0) - own * (glide.at(-1)!.t - glide[0].t);
  expect(extra).toBeGreaterThan(30);
  expect(extra).toBeLessThanOrEqual(390);
  // 놓은 뒤 어느 0.2초도 서거나 제 빠르기보다 느리지 않다: 멈췄다가 다시 떠나던 것을 없앴다(사람 지적 2026-12-24). CSS 가 넘겨받을 때도 그렇다.
  for (let i = 0; i + 12 <= glide.length; i += 6) expect(pace(glide.slice(i, i + 12)), `${i}번째 프레임부터`).toBeGreaterThan(own * 0.7);
  await expect.poll(moves).toBeLessThan(0);
  expect(new URL(page.url()).pathname).toBe("/");
  await context.close();
});

test("지금 진행 중: 흘러간 뒤에도 키보드로 간 카드가 화면 안에 보인다", async ({ page }) => {
  await open(page, 390);
  const { misdrawn } = await railOf(page);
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
  expect(await misdrawn()).toBe(0);
  await page.keyboard.press("Shift+Tab");
  await expect(cards.nth(count - 2)).toBeFocused();
  await expect(cards.nth(count - 2)).toBeInViewport({ ratio: 0.99 });
});

test("움직임 줄이기: 흐르지 않고 한 벌만 있는 미는 줄이다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, 390);
  await expect(page.locator(".isg-nowrail > .isg-now").filter({ visible: true })).toHaveCount(1);
});
