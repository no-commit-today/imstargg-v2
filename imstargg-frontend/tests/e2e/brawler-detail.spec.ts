import { expect, test, type Page } from "@playwright/test";

/**
 * `/brawlers/[id]` 픽스처 빌드 확인(화면 태스크 틀 7). 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * - 첫 HTML: 상세는 빌드 때 그리지 않고 첫 요청 때 만든다. 첫 요청이 쪽을 만들고, 그 뒤 요청의 HTML 에
 *   머리 승률 · 상성 표 첫 행 · 2인 표 첫 행이 있다(콜트 16000001 픽스처).
 * - 360 · 390 · 743 · 744 · 1023 · 1024 · 1440 에서 가로 넘침 0, 744 미만에서 누르는 대상 높이 44px 이상.
 * - 이벤트 · 티어를 바꿔도 이 쪽의 RSC 요청(`_rsc`)이 없다(통계만 다시 받는다).
 * - 이벤트 셀렉트 · 지표는 1024 이상은 머리 안, 미만은 지표 카드에 있다. 두 폭의 DOM 이 따로고 하나만 보인다.
 */

const PATH = "/brawlers/16000001";
const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1440];

async function open(page: Page, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(PATH);
  await expect(page.getByRole("heading", { level: 1, name: "콜트" })).toBeVisible();
}

/** 셀렉트 · 버튼을 누르기 전에 수화를 기다린다(rankings.spec 과 같다): 쪽 안의 단추가 모두 React 처리기를 받았으면 끝난 것이다. */
async function hydrated(page: Page) {
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
}

/**
 * `match` 에 맞는 요청을 붙들어 두었다가 `release()` 때 보낸다(rankings.spec 과 같다): 받는 동안의 화면을 시간에 기대지 않고 본다.
 * `requested` 는 첫 요청이 붙들렸을 때 풀린다. 맞지 않는 요청은 앞 규칙(밖 요청 막기)으로 넘긴다.
 */
async function hold(page: Page, match: (url: URL, headers: Record<string, string>) => boolean) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let hit!: () => void;
  const requested = new Promise<void>((resolve) => (hit = resolve));
  await page.route(
    () => true,
    async (route) => {
      if (!match(new URL(route.request().url()), route.request().headers())) return route.fallback();
      hit();
      await gate;
      await route.continue();
    },
  );
  return { requested, release };
}

/** `marker` 뒤 첫 행(`tr.isg-table__row`)의 HTML. */
function firstRowAfter(html: string, marker: string): string {
  const at = html.indexOf(marker);
  expect(at, marker).toBeGreaterThan(-1);
  const start = html.indexOf('class="isg-table__row"', at);
  return html.slice(start, html.indexOf("</tr>", start));
}

test("첫 요청 뒤 HTML 에 머리 승률 · 상성 표 첫 행 · 2인 표 첫 행이 있다", async ({ request }) => {
  const first = await request.get(PATH);
  expect(first.status()).toBe(200);
  const html = await (await request.get(PATH)).text();

  expect(html).toContain('<h1 class="isg-hero__name">콜트</h1>');
  // 지표 띠 두 자리(1024 이상 머리 안 · 미만 지표 카드)의 승률
  expect(html.match(/class="isg-keys__value">46\.2%</g)?.length).toBe(2);
  expect(html).toContain('<section class="isg-keycard" aria-label="지표">');
  expect(html).toContain("2,851,681전투 · 최근 업데이트: ");

  const hard = firstRowAfter(html, ">콜트에게 어려운 상대</h3>");
  expect(hard).toContain('aria-label="선더 프로그"');
  expect(hard).toContain(">27.7%<");
  const pair = firstRowAfter(html, ">함께하면 좋은 브롤러</h3>");
  expect(pair).toContain('aria-label="선더 프로그"');
  expect(pair).toContain(">64.2%<");

  expect(html).not.toContain("잘 맞는 이벤트");
  expect(html).not.toContain('href="#maps"');
});

test("없는 브롤러는 404 와 브롤러 없음 화면", async ({ request }) => {
  const res = await request.get("/brawlers/99999999");
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain("브롤러를 찾을 수 없어요");
});

for (const width of WIDTHS) {
  test(`${width}px: 가로 넘침이 없다`, async ({ page }) => {
    await open(page, width);
    await page.locator("details#ranking > summary").click();
    await expect(page.getByRole("table", { name: "콜트 랭킹" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

for (const width of WIDTHS.filter((w) => w < 744)) {
  test(`${width}px: 누르는 대상이 44px 이상이다(랭킹 펼침 · 3인 · 기어 더 보기 포함)`, async ({ page }) => {
    await open(page, width);
    await page.getByRole("radio", { name: "3인 조합" }).click();
    await page.getByRole("button", { name: /^기어 \d+개 더 보기$/ }).click();
    await page.locator("details#ranking > summary").click();
    await expect(page.getByRole("table", { name: "콜트 랭킹" })).toBeVisible();
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll<HTMLElement>("[role=button],a,button,[role=option],summary"))) {
        const r = el.getBoundingClientRect();
        // 보이지 않는 것(숨긴 자리 · isg-sr 1px)은 뺀다.
        if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).visibility === "hidden") continue;
        if (r.height < 44) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}" ${Math.round(r.height)}px`);
      }
      return out;
    });
    expect(small).toEqual([]);
  });
}

for (const width of [390, 1440]) {
  test(`${width}px: 3인 조합의 초상을 누르면 그 브롤러 상세로 간다`, async ({ page }) => {
    await open(page, width);
    await hydrated(page);
    if (width < 744) await page.getByRole("radio", { name: "3인 조합" }).click();
    const row = page.getByRole("table", { name: "함께하면 좋은 3인 조합" }).getByRole("row").nth(1);
    const links = row.getByRole("link");
    await expect(links).toHaveCount(2);
    const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(new Set(hrefs).size).toBe(2);
    await links.nth(1).locator(".isg-avatar").click();
    await expect(page).toHaveURL(new RegExp(`${hrefs[1]}$`));
  });
}

test("743 → 744: 세그먼트가 사라지고 상대 카드 둘이 나란히 선다. 1023 → 1024: 이벤트 셀렉트 · 지표가 머리 안으로 들어간다", async ({ page }) => {
  await open(page, 743);
  const heroEvent = page.locator("#overview").getByRole("combobox", { name: /^이벤트/ });
  const card = page.getByRole("region", { name: "지표" });
  const hard = page.getByRole("region", { name: "콜트에게 어려운 상대" });
  const easy = page.getByRole("region", { name: "콜트에게 쉬운 상대" });
  await expect(page.getByRole("radiogroup", { name: "상대 목록" })).toBeVisible();
  await expect(easy).toBeHidden();

  await page.setViewportSize({ width: 744, height: 900 });
  await expect(page.getByRole("radiogroup", { name: "상대 목록" })).toBeHidden();
  await expect(easy).toBeVisible();
  expect((await easy.boundingBox())!.y).toBe((await hard.boundingBox())!.y);

  await page.setViewportSize({ width: 1023, height: 900 });
  await expect(page.locator("#overview dl.isg-keys")).toBeHidden();
  await expect(heroEvent).toBeHidden();
  await expect(card).toBeVisible();
  await expect(card.getByRole("combobox", { name: /^이벤트/ })).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.locator("#overview dl.isg-keys")).toBeVisible();
  await expect(heroEvent).toBeVisible();
  await expect(card).toBeHidden();
});

// 744 미만의 상단 바는 화면 위에 붙는다: 목차로 옮긴 절의 제목이 바 밑에 숨지 않는다.
test("390px: 목차로 옮기면 절의 제목이 붙는 상단 바에 가리지 않는다", async ({ page }) => {
  await open(page, 390);
  await hydrated(page);
  for (const [link, id] of [
    ["이기는 법", "matchups"],
    ["빌드", "build"],
  ]) {
    await page.getByRole("navigation", { name: "목차" }).getByRole("link", { name: link }).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect.poll(() => page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(200);
    const top = await page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top);
    // 바가 숨어 있어도 다시 나오면 가리는 자리(바의 높이)를 본다.
    expect(top).toBeGreaterThanOrEqual(await page.locator(".isg-header__mobile").evaluate((el) => el.getBoundingClientRect().height));
    await page.evaluate(() => window.scrollTo(0, 0));
  }
});

test("이벤트 · 티어를 바꿔도 이 쪽의 RSC 요청이 없고 통계만 다시 받는다", async ({ page }) => {
  const rsc: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname === PATH && (url.searchParams.has("_rsc") || req.headers()["rsc"] === "1")) rsc.push(req.url());
  });
  await open(page, 1440);

  const headStats = page.waitForRequest((req) => /\/v1\/statistics\/brawler\/result\?.*eventId=/.test(req.url()));
  await page.getByRole("combobox", { name: /^이벤트/ }).click();
  await page.getByRole("option").nth(1).click();
  await headStats;
  await expect(page).toHaveURL(/\?event=\d+$/);

  const enemy = page.waitForRequest((req) => /\/v1\/statistics\/brawler\/enemy\/result\?.*TROPHY_2000_PLUS/.test(req.url()));
  await page.getByRole("combobox", { name: /^티어 구간/ }).click();
  await page.getByRole("option", { name: "트로피 2,000+" }).click();
  await enemy;
  await expect(page).toHaveURL(/tier=TROPHY_2000_PLUS/);
  await expect(page.getByRole("table", { name: "콜트에게 어려운 상대" })).not.toHaveAttribute("aria-busy", "true");

  expect(rsc).toEqual([]);
});

/**
 * 머리 자리의 높이(px, 소수 둘째 자리).
 * - hero: `#overview`(1024 이상은 티어 칸 · 지표 띠를 품는다), tier: 티어 칸, card: 지표 카드(1024 미만), keys: 보이는 지표 띠,
 *   keyCells: 보이는 띠의 칸마다, block: 머리 위에서 다음 묶음(통계 거르기) 위까지.
 */
async function headHeights(page: Page) {
  return page.evaluate(() => {
    const h = (el: Element | null | undefined) => (el ? Math.round(el.getBoundingClientRect().height * 100) / 100 : null);
    const shown = (el: Element) => getComputedStyle(el).display !== "none";
    const hero = document.querySelector("#overview")!;
    const keys = Array.from(document.querySelectorAll("dl.isg-keys")).find(shown);
    const next = document.querySelector('[role="group"][aria-label="통계 거르기"]')!;
    return {
      hero: h(hero),
      tier: h(hero.querySelector(".isg-hero__tier")),
      card: h(document.querySelector(".isg-keycard")),
      keys: h(keys),
      keyCells: keys ? Array.from(keys.querySelectorAll(".isg-keys__cell")).map((c) => h(c)) : [],
      block: Math.round((next.getBoundingClientRect().top - hero.getBoundingClientRect().top) * 100) / 100,
    };
  });
}

for (const width of [1440, 390]) {
  test(`${width}px: 값을 본 뒤 이벤트를 바꾸면 받는 동안 · 받은 뒤에도 머리 높이가 그대로다`, async ({ page }) => {
    await open(page, width);
    await hydrated(page);
    // 전투 수 · 최근 업데이트는 두 자리에 있고 하나만 보인다.
    const meta = page.getByText(/최근 업데이트: /).filter({ visible: true });
    await expect(meta).toHaveCount(1);
    const before = await headHeights(page);
    // 재는 자리를 못 찾으면 셋이 모두 null 로 같아 통과한다: 비교 전에 지표 띠를 찾았는지 본다.
    expect(before.keys, "지표 띠").not.toBeNull();
    expect(before.keyCells.length, "지표 칸").toBeGreaterThan(0);

    const head = await hold(page, (url) => url.pathname === "/v1/statistics/brawler/result" && url.searchParams.has("eventId"));
    await page.getByRole("combobox", { name: /^이벤트/ }).click();
    // 픽스처 로테이션의 첫 결과형 이벤트
    await page.getByRole("option", { name: "브롤볼 · 인기 급증" }).click();
    await head.requested;
    // 값을 보이던 머리라 덩어리가 지연 없이(--now) 선다. 두 띠(1024 이상 머리 안 · 미만 지표 카드) 모두 받는 중이다.
    await expect(page.locator('dl.isg-keys[aria-busy="true"]')).toHaveCount(2);
    await expect(page.locator(".isg-skeleton--now").first()).toBeAttached();
    const during = await headHeights(page);

    head.release();
    await expect(page.locator('dl.isg-keys[aria-busy="true"]')).toHaveCount(0);
    await expect(meta).toHaveCount(1);
    const after = await headHeights(page);
    expect(during).toEqual(before);
    expect(after).toEqual(before);
  });
}

// 744 미만 정보 창은 아래에서 올라오며 열린다(펼침 isg-reveal). 움직임 줄이기에서는 움직임 없이 바로 제자리다.
// 744 이상(누른 자리 아래)은 처음부터 열림 움직임이 없다.
test("정보 창: 390 은 펼침으로 열리고, 움직임 줄이기면 바로 제자리, 1440 은 움직임 없이 열린다", async ({ page }) => {
  await open(page, 390);
  await hydrated(page);
  const trigger = page.getByRole("button", { name: "콜트 정보" });
  const popover = page.locator(".isg-popover");
  const motion = () =>
    popover.evaluate((el) => {
      const style = getComputedStyle(el);
      return { name: style.animationName, running: el.getAnimations().length, opacity: style.opacity, transform: style.transform };
    });

  await trigger.click();
  await expect(popover).toBeVisible();
  // 움직임은 0.18초라 잴 때 이미 끝났을 수 있다: 이름만 본다.
  expect((await motion()).name).toBe("isg-reveal");
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await trigger.click();
  await expect(popover).toBeVisible();
  expect(await motion()).toEqual({ name: "none", running: 0, opacity: "1", transform: "none" });
  const opened = (await popover.boundingBox())!;
  // 화면 아래에 붙은 자리 그대로다.
  expect(opened.y + opened.height).toBeGreaterThan(900 / 2);
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await trigger.click();
  await expect(popover).toBeVisible();
  expect(await motion()).toEqual({ name: "none", running: 0, opacity: "1", transform: "none" });
});

// 경쟁전 밴률: 픽스처 API 는 경쟁전 구간에만 banRate 를 준다.
test("1440px: 마스터+ 면 머리 지표가 승률 · 픽률 · 밴률이고, 기본 조건이면 승률 · 픽률이다", async ({ page }) => {
  await open(page, 1440);
  const strip = page.locator("section.isg-hero dl.isg-keys");
  await expect(strip.locator("dt")).toHaveText(["승률", "픽률"]);
  await page.goto(`${PATH}?tier=RANKED_MASTERS_PLUS`);
  await expect(strip.locator("dt")).toHaveText(["승률", "픽률", "밴률"]);
});

test("390px: 마스터+ 면 지표 띠가 칸 넷의 두 줄(2×2)이라 기본 조건(한 줄 셋)보다 높다", async ({ page }) => {
  await open(page, 390);
  const strip = page.locator(".isg-keycard dl.isg-keys");
  await expect(strip.locator("dt")).toHaveText(["티어", "승률", "픽률"]);
  const one = (await strip.boundingBox())!.height;
  await page.goto(`${PATH}?tier=RANKED_MASTERS_PLUS`);
  await expect(strip.locator("dt")).toHaveText(["티어", "승률", "픽률", "밴률"]);
  await expect(strip.locator(".isg-skeleton")).toHaveCount(0);
  const two = (await strip.boundingBox())!.height;
  expect(two).toBeGreaterThan(one + 40);
  const tops = await strip.locator(".isg-keys__cell").evaluateAll((cells) => cells.map((c) => Math.round(c.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(2);
});
