import { expect, test, type Page } from "@playwright/test";

/**
 * `/brawlers` 픽스처 빌드 확인(화면 태스크 틀 7). 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * - 첫 HTML: 티어 있는 브롤러 행 수(픽스처 result-all.json 의 tier 있는 107행)와 첫 행 역할 · 승률 · 픽률 · 스타플레이어.
 * - 360 · 390 · 743 · 744 · 1023 · 1024 · 1199 · 1200 · 1440 에서 가로 넘침 0, 744 미만에서 누르는 대상 높이 44px 이상.
 */

const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1199, 1200, 1440];
const TIERED_ROWS = 107;

async function open(page: Page, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/brawlers");
  await expect(page.getByRole("table", { name: "브롤러 티어 표" })).toBeVisible();
}

/** 셀렉트 · 링크를 누르기 전에 수화를 기다린다(rankings.spec 과 같다): 쪽 안의 단추가 모두 React 처리기를 받았으면 끝난 것이다. */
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

test("첫 HTML 에 티어 있는 브롤러 행과 첫 행 역할 · 승률 · 픽률 · 스타플레이어가 있다", async ({ request }) => {
  const html = await (await request.get("/brawlers")).text();
  expect(html.match(/class="isg-table__link"/g)?.length).toBe(TIERED_ROWS);
  // 첫 행: 선더 프로그(16000111) 승률 0.6763… · 픽률 0.0229… · 스타플레이어 0.3093…
  const first = html.slice(html.indexOf('class="isg-table__row"'), html.indexOf('class="isg-table__detail"'));
  expect(first).toContain('aria-label="선더 프로그"');
  expect(first).toContain(">투척수<");
  expect(first).toContain(">67.6%<");
  expect(first).toContain(">2.3%<");
  expect(first).toContain(">30.9%<");
});

for (const width of WIDTHS) {
  test(`${width}px: 가로 넘침이 없다`, async ({ page }) => {
    await open(page, width);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

// 결정 기록 `design-mockups/project/docs/DECISIONS.md` F26: 필터 줄 끝 흐림은 실제로 넘칠 때만. 기본 값의 줄은 423px
// (티어 구간 셀렉트의 트로피 그림 20px + 틈 4px 을 더한 폭)이라 423 미만(360 · 390 · 414)은 넘치고 430 은 넘치지 않는다.
test("필터 줄 끝 흐림은 넘칠 때만 붙는다", async ({ page }) => {
  await open(page, 360);
  const bar = page.locator(".isg-filterbar");
  await expect(bar).toHaveAttribute("data-fade", "end");
  await page.setViewportSize({ width: 430, height: 900 });
  await expect(bar).not.toHaveAttribute("data-fade", /.*/);
  expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

for (const width of WIDTHS.filter((w) => w < 744)) {
  test(`${width}px: 누르는 대상이 44px 이상이다(펼친 행의 핀 링크 포함)`, async ({ page }) => {
    await open(page, width);
    await page.getByRole("button", { name: /더 보기$/ }).first().click();
    await expect(page.locator("tr.isg-table__detail:not([hidden]) a.isg-table__pin").first()).toBeVisible();
    // 펼침 움직임(위에서 4px, 0.18초)이 끝난 뒤 잰다: 움직이는 동안 높이가 44 아래(43.99…)로 잡힌다(player.spec 의 settle 과 같다).
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[role=button],a,button,[role=option]'))) {
        const r = el.getBoundingClientRect();
        // 보이지 않는 것(접힌 펼침 행 · isg-sr 1px)은 뺀다.
        if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).visibility === "hidden") continue;
        if (r.height < 44) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}" ${Math.round(r.height)}px`);
      }
      return out;
    });
    expect(small).toEqual([]);
  });
}

test("744px: 펼침 단추가 없고 상대 통계를 부르지 않는다", async ({ page }) => {
  const enemy: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/v1/statistics/brawler/enemy/result") enemy.push(req.url());
  });
  await open(page, 744);
  await hydrated(page);
  await expect(page.getByRole("button", { name: /더 보기$/ })).toHaveCount(0);
  expect(enemy).toEqual([]);
});

// 옆 칸(README TopList). 앞 패치의 답은 여기서 만든다: 최신 패치의 답에서 첫 행은 2%p 낮게, 둘째 행은 3%p 높게.
test("1200px: 티어를 바꾸면 오르내린 브롤러 카드가 표와 함께 서고, 1199 에서는 옆 칸이 없다", async ({ page }) => {
  await open(page, 1200);
  await hydrated(page);
  await page.route(
    (url) => url.pathname === "/v1/statistics/brawler/result" && url.searchParams.get("patchDate") === "2026-11-03",
    async (route) => {
      const response = await route.fetch({ url: route.request().url().replace("2026-11-03", "2026-11-11") });
      const body = await response.json();
      body.items[0].winRate -= 0.02;
      body.items[1].winRate += 0.03;
      await route.fulfill({ response, json: body });
    },
  );
  const table = page.getByRole("table", { name: "브롤러 티어 표" });
  await page.getByRole("combobox", { name: /^티어 구간/ }).click();
  await page.getByRole("option", { name: "트로피 2,000+" }).click();
  await expect(page).toHaveURL(/tier=TROPHY_2000_PLUS/);
  await expect(table).not.toHaveAttribute("aria-busy", "true");

  const side = page.getByRole("complementary", { name: "지난 패치와 비교" });
  const card = (name: string) => side.getByRole("region", { name }).getByRole("listitem");
  await expect(card("지난 패치보다 오른 브롤러")).toHaveText([/선더 프로그승률 65\.6% → 67\.6%\+2\.0%p/]);
  await expect(card("지난 패치보다 내린 브롤러")).toHaveText([/빈스승률 65\.0% → 62\.0%−3\.0%p/]);

  await page.setViewportSize({ width: 1199, height: 900 });
  await expect(side).toBeHidden();
  await expect(table).toBeVisible();
});

// shallow 주소 훅은 Next 의 이동(history.pushState)도 들어야 한다: 같은 쪽으로 가는 메뉴 링크를 누르면 주소가 기본 조건이 되고
// 셀렉트 · 표도 기본 조건으로 돌아온다(주소와 화면이 어긋나지 않는다).
for (const [width, menu] of [
  [1440, ".isg-header__desktop"],
  [390, ".isg-header__mobile"],
] as const) {
  test(`${width}px: 티어를 바꾼 뒤 '브롤러' 메뉴(${menu})로 /brawlers 에 오면 주소 · 셀렉트 · 표가 기본 조건이다`, async ({ page }) => {
    await open(page, width);
    await hydrated(page);
    const tier = page.getByRole("combobox", { name: /^티어 구간/ });
    await tier.click();
    await page.getByRole("option", { name: "트로피 2,000+" }).click();
    await expect(page).toHaveURL(/\/brawlers\?tier=TROPHY_2000_PLUS$/);
    await expect(tier).toContainText("트로피 2,000+");
    await expect(page.getByRole("table", { name: "브롤러 티어 표" })).not.toHaveAttribute("aria-busy", "true");

    await page.locator(menu).getByRole("link", { name: "브롤러" }).click();
    await expect(page).toHaveURL(/\/brawlers$/);
    await expect(tier).toContainText("트로피 1,000+");
    await expect(page.getByRole("table", { name: "브롤러 티어 표" })).not.toHaveAttribute("aria-busy", "true");
  });
}

// 받는 동안 메타 줄은 보이는 표(앞 조건)의 것이다. 티어만 바꾸면 패치 시각이 같아 앞뒤 글자가 같으므로 패치를 바꾼다
// (픽스처 결과는 조건과 상관없이 같아 전투 수는 그대로이고 최근 업데이트 시각만 패치를 따른다).
test("패치를 바꾸면 받는 동안 메타 줄은 앞 조건의 것이고, 새 결과가 오면 새 패치의 것이다", async ({ page }) => {
  await open(page, 1440);
  await hydrated(page);
  const table = page.getByRole("table", { name: "브롤러 티어 표" });
  // 전투 수 줄은 머리 띠에 있다(744 미만의 줄은 숨어 있다).
  const meta = page.locator(".isg-pagehead__meta");
  await expect(meta).toBeVisible();
  const before = (await meta.textContent())!;

  const patch = await hold(page, (url) => url.pathname === "/v1/statistics/brawler/result" && url.searchParams.get("patchDate") === "2026-11-03");
  await page.getByRole("combobox", { name: /^패치/ }).click();
  await page.getByRole("option", { name: "11월 3일 패치" }).click();
  await patch.requested;
  await expect(page).toHaveURL(/patch=2026-11-03/);
  await expect(table).toHaveAttribute("aria-busy", "true");
  await expect(meta).toHaveText(before);

  patch.release();
  await expect(table).not.toHaveAttribute("aria-busy", "true");
  await expect(meta).not.toHaveText(before);
  await expect(meta).toContainText("최근 업데이트: 2026.11.10");
});

// 링크 대기 표지(LinkPending)는 실제 next/link 의 useLinkStatus 로 선다: 행 링크(prefetch={false})의 다음 쪽 RSC 요청을 붙들어 둔 동안
// 그 링크 안에만 표지가 있고 행 글자가 대기 모양(ink-3)이 된다. 도착하면 남지 않고, 뒤로가기로 돌아온 목록에도 없다.
test("행 링크: 다음 쪽을 기다리는 동안 그 링크 안에만 대기 표지가 있고, 도착 · 뒤로가기 뒤에는 남지 않는다", async ({ page }) => {
  await open(page, 1440);
  await hydrated(page);
  const ink3 = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--ink-3)";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  const row = page.locator("tr.isg-table__row").first();
  const link = row.locator("a.isg-table__link");
  // 행 링크를 품은 칸(이름 칸). has 의 로케이터는 칸 안에서 찾는다.
  const cell = row.locator("td").filter({ has: page.locator("a.isg-table__link") });
  const href = (await link.getAttribute("href"))!;
  expect(href).toBe("/brawlers/16000111");
  await expect(cell).not.toHaveCSS("color", ink3);

  const next = await hold(page, (url, headers) => url.pathname === href && headers["rsc"] === "1");
  // 행 전체를 덮는 링크의 왼쪽 위(순위 칸)를 누른다.
  await link.click({ position: { x: 8, y: 8 } });
  await next.requested;
  await expect(link.locator("span.isg-pending")).toHaveCount(1);
  await expect(page.locator("span.isg-pending")).toHaveCount(1);
  await expect(link).toHaveCSS("cursor", "progress");
  await expect(cell).toHaveCSS("color", ink3);
  await expect(page).toHaveURL(/\/brawlers$/);

  next.release();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole("heading", { level: 1, name: "선더 프로그" })).toBeVisible();
  await expect(page.locator("span.isg-pending")).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL(/\/brawlers$/);
  await expect(page.getByRole("table", { name: "브롤러 티어 표" })).toBeVisible();
  await expect(page.locator("span.isg-pending")).toHaveCount(0);
  await expect(cell).not.toHaveCSS("color", ink3);
});

// 경쟁전 밴률(설계 docs/superpowers/specs/2026-12-14-brawler-ban-rate-screen-design.md): 픽스처 API 는 경쟁전 구간에만 banRate 를 준다.
test("1440px: 마스터+ 로 바꾸면 밴률 열이 서고, 트로피 1,000+ 로 돌아오면 사라진다", async ({ page }) => {
  await open(page, 1440);
  const table = page.getByRole("table", { name: "브롤러 티어 표" });
  const header = table.getByRole("columnheader", { name: /밴률/ });
  await expect(header).toHaveCount(0);
  await hydrated(page);
  const tier = page.getByRole("combobox", { name: /^티어 구간/ });
  await tier.click();
  await page.getByRole("option", { name: "마스터+" }).click();
  await expect(header).toBeVisible();
  await tier.click();
  await page.getByRole("option", { name: "트로피 1,000+" }).click();
  await expect(header).toHaveCount(0);
});

test("390px: 마스터+ 에서 첫 행을 펼치면 첫 항목이 밴률이다", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/brawlers?tier=RANKED_MASTERS_PLUS");
  const table = page.getByRole("table", { name: "브롤러 티어 표" });
  await expect(table).not.toHaveAttribute("aria-busy", "true");
  await hydrated(page);
  await table.locator(".isg-table__toggle").first().click();
  await expect(table.locator(".isg-table__detail:not([hidden]) dt").first()).toHaveText("밴률");
});
