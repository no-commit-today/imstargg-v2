import { expect, test, type Page } from "@playwright/test";

/**
 * `/brawlers/[id]` 픽스처 빌드 확인(화면 태스크 틀 7). 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * - 첫 HTML: 상세는 빌드 때 그리지 않고 첫 요청 때 만든다. 첫 요청이 쪽을 만들고, 그 뒤 요청의 HTML 에
 *   머리 승률 · 상성 표 첫 행 · 2인 표 첫 행이 있다(콜트 16000001 픽스처).
 * - 360 · 390 · 768 · 1023 · 1024 · 1440 에서 가로 넘침 0, 1024 미만에서 누르는 대상 높이 44px 이상.
 * - 이벤트 · 티어를 바꿔도 이 쪽의 RSC 요청(`_rsc`)이 없다(통계만 다시 받는다).
 */

const PATH = "/brawlers/16000001";
const WIDTHS = [360, 390, 768, 1023, 1024, 1440];

async function open(page: Page, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(PATH);
  await expect(page.getByRole("heading", { level: 1, name: "콜트" })).toBeVisible();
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
  // 머리 지표 띠(1024 이상 머리 안 · 1024 미만 셀렉트 아래) 두 자리의 승률
  expect(html.match(/class="isg-keys__value">46\.2%</g)?.length).toBe(2);
  expect(html).toContain("2,851,681전투 · 최근 업데이트: ");

  const hard = firstRowAfter(html, ">상대하기 어려운 브롤러</h3>");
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

for (const width of WIDTHS.filter((w) => w < 1024)) {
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

test("1023 → 1024: 지표 띠 자리가 바뀌고 세그먼트가 사라진다", async ({ page }) => {
  await open(page, 1023);
  const strips = page.locator("dl.isg-keys");
  await expect(strips).toHaveCount(2);
  await expect(page.locator("#overview dl.isg-keys")).toBeHidden();
  await expect(page.getByRole("radiogroup", { name: "상대 목록" })).toBeVisible();
  await expect(page.getByRole("region", { name: "상대하기 쉬운 브롤러" })).toBeHidden();

  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.locator("#overview dl.isg-keys")).toBeVisible();
  await expect(page.locator("dl.isg-keys").nth(1)).toBeHidden();
  await expect(page.getByRole("radiogroup", { name: "상대 목록" })).toBeHidden();
  await expect(page.getByRole("region", { name: "상대하기 쉬운 브롤러" })).toBeVisible();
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
  await expect(page.getByRole("table", { name: "상대하기 어려운 브롤러" })).not.toHaveAttribute("aria-busy", "true");

  expect(rsc).toEqual([]);
});
