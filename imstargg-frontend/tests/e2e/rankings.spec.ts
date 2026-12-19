import { expect, test, type Page } from "@playwright/test";

/**
 * `/rankings` · `/rankings/clubs` · `/rankings/brawlers` 픽스처 빌드 확인(화면 태스크 틀 7). 픽스처 API(127.0.0.1:4010) 밖의 요청은 막는다.
 * - 첫 HTML(ISR): 표 이름 · 첫 순위 행 이름 · 20행 + [더 보기] · 지금 탭 · canonical(국가 없는 주소). 랭킹 갱신 시각은 없다.
 * - 국가 · 브롤러 바꾸기는 주소만 shallow 로 바꾸고(이 쪽의 RSC 요청 0) 랭킹 API 만 다시 부른다.
 * - 360 · 390 · 743 · 744 · 1023 · 1024 · 1440 가로 넘침 0, 744 미만 누르는 대상 44px 이상.
 * 픽스처 랭킹은 국가와 상관없이 같은 줄이라 국가 전환은 요청 주소 · 표 이름 · aria-busy 로 본다.
 */

const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1440];
const ROUTES = [
  { path: "/rankings", tab: "플레이어", label: "글로벌 플레이어 트로피 랭킹", first: "별빛여우11" },
  { path: "/rankings/clubs", tab: "클럽", label: "글로벌 클럽 트로피 랭킹", first: "하늘 모임 1" },
  { path: "/rankings/brawlers", tab: "브롤러별", label: "글로벌 쉘리 트로피 랭킹", first: "별빛여우11" },
];

async function open(page: Page, target: string, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(target);
  // 셀렉트를 누르기 전에 수화를 기다린다(club.spec 과 같다).
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
}

/** 744 미만 누르는 대상 높이(club.spec 과 같은 잣대). 보이지 않는 것(isg-sr · 숨은 열)은 뺀다. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("[role=button],a,button,[role=option],[role=radio],summary"))) {
      let r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).visibility === "hidden") continue;
      const after = getComputedStyle(el, "::after");
      if (after.position === "absolute" && after.content !== "none" && el.offsetParent) {
        r = (el.offsetParent as HTMLElement).getBoundingClientRect();
      }
      if (r.height < 44) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}" ${Math.round(r.height)}px`);
    }
    return out;
  });
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function settle(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
}

/**
 * `match` 에 맞는 요청을 붙들어 두었다가 `release()` 때 보낸다: 받는 동안의 화면을 시간에 기대지 않고 본다.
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

test.describe("랭킹 첫 HTML", () => {
  for (const r of ROUTES) {
    test(`${r.path}: 표 이름 · 첫 순위 행 '${r.first}' · 20행 + [더 보기] · 지금 탭 · canonical`, async ({ request }) => {
      const res = await request.get(r.path);
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).toContain(`aria-label="${r.label}"`);
      const firstRow = html.match(/<tr class="isg-table__row"[^>]*>([\s\S]*?)<\/tr>/)?.[1] ?? "";
      expect(firstRow).toContain(`aria-label="${r.first}"`);
      expect(firstRow).toMatch(/<td class="isg-table__rank isg-col-rank">1<\/td>/);
      expect(html.match(/class="isg-table__link"/g)?.length).toBe(20);
      expect(html).toMatch(/>더 보기<\/button>/);
      expect(html).toMatch(new RegExp(`<a class="isg-tabs__tab"[^>]*aria-current="page"[^>]*><span class="isg-tabs__name" data-label="${r.tab}"`));
      expect(html).toContain(`<link rel="canonical" href="https://imstargg.test${r.path}"/>`);
      // 제목 안은 순위표 그림(꾸밈, alt="") 하나와 '랭킹' 뿐이다. 그림의 속성 차례에는 기대지 않는다.
      const heading = html.match(/<h1 class="isg-sr title-1 md:not-sr-only">([\s\S]*?)<\/h1>/)?.[1] ?? "";
      const img = heading.match(/^(<img\b[^>]*\/>)랭킹$/)?.[1] ?? "";
      expect(img, heading).not.toBe("");
      expect(img).toContain(' src="/assets/icon_leaderboards.png"');
      expect(img).toContain(' alt=""');
      expect(html).not.toContain("최근 업데이트");
      expect(html).not.toContain('name="robots"');
    });
  }
});

test.describe("국가 · 브롤러 바꾸기", () => {
  test("/rankings: 국가를 바꾸면 주소만 shallow(?country=kr), 이 쪽 RSC 요청 없이 랭킹만 다시 받는다", async ({ page }) => {
    await open(page, "/rankings", 1440);
    const rsc: string[] = [];
    const api: string[] = [];
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.pathname === "/rankings" && (url.searchParams.has("_rsc") || req.headers()["rsc"] === "1")) rsc.push(req.url());
      if (url.pathname.startsWith("/v1/ranking/")) api.push(`${url.pathname}${url.search}`);
    });
    await page.getByRole("combobox", { name: /국가/ }).click();
    await page.getByRole("option", { name: "한국" }).click();
    await expect(page).toHaveURL(/\/rankings\?country=kr$/);
    const table = page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    await expect(table).toBeVisible();
    await expect(table).not.toHaveAttribute("aria-busy", "true");
    expect(api).toEqual(["/v1/ranking/players?country=kr"]);
    expect(rsc).toEqual([]);
  });

  test("/rankings/brawlers: 브롤러를 바꾸면 ?brawler=id, 그 브롤러 랭킹만 다시 받는다(RSC 없음)", async ({ page }) => {
    await open(page, "/rankings/brawlers", 1440);
    const rsc: string[] = [];
    const api: string[] = [];
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.pathname === "/rankings/brawlers" && (url.searchParams.has("_rsc") || req.headers()["rsc"] === "1")) rsc.push(req.url());
      if (url.pathname.startsWith("/v1/ranking/")) api.push(`${url.pathname}${url.search}`);
    });
    await page.getByRole("combobox", { name: /^브롤러/ }).click();
    await page.getByRole("option", { name: "콜트", exact: true }).click();
    await expect(page).toHaveURL(/\/rankings\/brawlers\?brawler=16000001$/);
    await expect(page.getByRole("table", { name: "글로벌 콜트 트로피 랭킹" })).not.toHaveAttribute("aria-busy", "true");
    expect(api).toEqual(["/v1/ranking/brawlers/16000001?country=global"]);
    expect(rsc).toEqual([]);
  });

  // shallow 주소 훅은 Next 의 이동(history.pushState)도 들어야 한다(brawlers.spec 과 같은 경우).
  test("/rankings: 국가를 바꾼 뒤 헤더 '랭킹' 메뉴로 /rankings 에 오면 주소 · 셀렉트 · 표가 글로벌이다", async ({ page }) => {
    await open(page, "/rankings", 1440);
    const country = page.getByRole("combobox", { name: /국가/ });
    await country.click();
    await page.getByRole("option", { name: "한국" }).click();
    await expect(page).toHaveURL(/\/rankings\?country=kr$/);
    await expect(page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" })).not.toHaveAttribute("aria-busy", "true");

    await page.locator(".isg-header__nav").getByRole("link", { name: "랭킹" }).click();
    await expect(page).toHaveURL(/\/rankings$/);
    await expect(country).toContainText("글로벌");
    await expect(page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" })).toBeVisible();
  });

  test("브롤러 상세의 '전체 랭킹' 주소(?brawler · country)로 바로 들어오면 그 조건의 표", async ({ page }) => {
    await open(page, "/rankings/brawlers?brawler=16000001&country=kr", 390);
    await expect(page.getByRole("table", { name: "한국 콜트 트로피 랭킹" })).not.toHaveAttribute("aria-busy", "true");
    await expect(page.getByRole("combobox", { name: /^브롤러/ })).toContainText("콜트");
  });

  test("[더 보기]는 20행씩(받아 둔 50행: 20 → 40 → 50)", async ({ page }) => {
    await open(page, "/rankings", 1440);
    const links = page.locator("table .isg-table__link");
    await expect(links).toHaveCount(20);
    await page.getByRole("button", { name: "더 보기" }).click();
    await expect(links).toHaveCount(40);
    await expect(links.nth(20)).toBeFocused();
    await page.getByRole("button", { name: "더 보기" }).click();
    await expect(links).toHaveCount(50);
    await expect(page.getByRole("button", { name: "더 보기" })).toHaveCount(0);
  });

  // 받는 동안은 보이는 데이터의 조건(앞 국가)으로 그린다: 표 이름 · 펼친 40행이 남고, 새 결과가 온 그림에서 새 이름 · 20행으로 함께 바뀐다.
  test("/rankings: 40행으로 펼친 뒤 국가를 바꾸면 받는 동안 앞 표 이름 · 40행 · aria-busy, 새 결과는 새 표 이름 · 20행", async ({ page }) => {
    await open(page, "/rankings", 1440);
    const links = page.locator("table .isg-table__link");
    await page.getByRole("button", { name: "더 보기" }).click();
    await expect(links).toHaveCount(40);

    const kr = await hold(page, (url) => url.pathname === "/v1/ranking/players" && url.searchParams.get("country") === "kr");
    await page.getByRole("combobox", { name: /국가/ }).click();
    await page.getByRole("option", { name: "한국" }).click();
    await kr.requested;
    await expect(page).toHaveURL(/\/rankings\?country=kr$/);
    const global = page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    await expect(global).toHaveAttribute("aria-busy", "true");
    await expect(links).toHaveCount(40);
    await expect(page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" })).toHaveCount(0);

    kr.release();
    const korea = page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    await expect(korea).toBeVisible();
    await expect(korea).not.toHaveAttribute("aria-busy", "true");
    await expect(links).toHaveCount(20);
    await expect(global).toHaveCount(0);
  });

  // 새 결과로 표를 다시 세우면(key) 앞 표가 지워진다: 그 안에 있던 포커스가 문서 처음으로 빠지지 않고 새 표의 첫 행 링크로 간다.
  test("/rankings: 국가를 받는 동안 앞 표의 행 링크에 있던 포커스는 새 표의 첫 행 링크로 간다", async ({ page }) => {
    await open(page, "/rankings", 1440);
    const kr = await hold(page, (url) => url.pathname === "/v1/ranking/players" && url.searchParams.get("country") === "kr");
    await page.getByRole("combobox", { name: /국가/ }).click();
    await page.getByRole("option", { name: "한국" }).click();
    await kr.requested;
    const global = page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    await expect(global).toHaveAttribute("aria-busy", "true");
    const held = global.locator(".isg-table__link").nth(3);
    await held.focus();
    await expect(held).toBeFocused();

    kr.release();
    const korea = page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    await expect(korea).not.toHaveAttribute("aria-busy", "true");
    await expect(global).toHaveCount(0);
    await expect(korea.locator(".isg-table__link").first()).toBeFocused();
  });
});

test.describe("랭킹 모양", () => {
  for (const r of ROUTES) {
    for (const width of WIDTHS) {
      test(`${r.path} ${width}px: 가로 넘침 0${width < 744 ? " · 누르는 대상 44px" : ""}`, async ({ page }) => {
        await open(page, r.path, width);
        await expect(page.getByRole("table", { name: r.label })).toBeVisible();
        if (r.path === "/rankings") await page.getByRole("button", { name: "더 보기" }).click();
        await settle(page);
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        if (width < 744) expect(await smallTargets(page)).toEqual([]);
      });
    }
  }

  test("743 → 744: h1 '랭킹'은 744 이상에만 보인다, 네 열은 두 모양 모두", async ({ page }) => {
    await open(page, "/rankings", 743);
    await expect(page.getByRole("heading", { level: 1, name: "랭킹" })).toHaveClass(/isg-sr/);
    expect(await page.getByRole("heading", { level: 1, name: "랭킹" }).evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(1);
    await expect(page.getByRole("columnheader", { name: "순위" })).toBeVisible();
    await page.setViewportSize({ width: 744, height: 900 });
    expect(await page.getByRole("heading", { level: 1, name: "랭킹" }).evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(20);
    await expect(page.getByRole("columnheader", { name: "변동" })).toBeVisible();
  });
});
