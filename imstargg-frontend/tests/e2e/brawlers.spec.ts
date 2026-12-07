import { expect, test, type Page } from "@playwright/test";

/**
 * `/brawlers` 픽스처 빌드 확인(화면 태스크 틀 7). 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * - 첫 HTML: 등급 있는 브롤러 행 수(픽스처 result-all.json 의 tier 있는 107행)와 첫 행 승률 · 픽률.
 * - 360 · 390 · 768 · 1023 · 1024 · 1440 에서 가로 넘침 0, 1024 미만에서 누르는 대상 높이 44px 이상.
 */

const WIDTHS = [360, 390, 768, 1023, 1024, 1440];
const GRADED_ROWS = 107;

async function open(page: Page, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/brawlers");
  await expect(page.getByRole("table", { name: "브롤러 티어 표" })).toBeVisible();
}

test("첫 HTML 에 등급 있는 브롤러 행과 첫 행 승률 · 픽률이 있다", async ({ request }) => {
  const html = await (await request.get("/brawlers")).text();
  expect(html.match(/class="isg-table__link"/g)?.length).toBe(GRADED_ROWS);
  // 첫 행: 선더 프로그(16000111) 승률 0.6763… · 픽률 0.0229…
  const first = html.slice(html.indexOf('class="isg-table__row"'), html.indexOf('class="isg-table__detail"'));
  expect(first).toContain('aria-label="선더 프로그"');
  expect(first).toContain(">67.6%<");
  expect(first).toContain(">2.3%<");
  expect(html).not.toContain("상대하기 어려운 브롤러</th>");
});

for (const width of WIDTHS) {
  test(`${width}px: 가로 넘침이 없다`, async ({ page }) => {
    await open(page, width);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

// 결정 기록 F26: 필터 줄 끝 흐림은 실제로 넘칠 때만. 기본 값의 줄은 399px 이라 399 미만(360 · 390)은 넘치고 414 는 넘치지 않는다.
test("필터 줄 끝 흐림은 넘칠 때만 붙는다", async ({ page }) => {
  await open(page, 360);
  const bar = page.locator(".isg-filterbar");
  await expect(bar).toHaveAttribute("data-fade", "end");
  await page.setViewportSize({ width: 414, height: 900 });
  await expect(bar).not.toHaveAttribute("data-fade", /.*/);
  expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

for (const width of WIDTHS.filter((w) => w < 1024)) {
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
