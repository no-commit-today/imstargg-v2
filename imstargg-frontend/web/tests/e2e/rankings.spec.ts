import { expect, test, type Page } from "@playwright/test";

/**
 * `/rankings` · `/rankings/clubs` · `/rankings/brawlers` 픽스처 빌드 확인(화면 태스크 틀 7). 픽스처 API(127.0.0.1:4010) 밖의 요청은 막는다.
 * - 첫 HTML: 목록 머리(제목 · 탭마다의 설명) · 표 이름 · 첫 순위 행 이름 · 받은 줄 전부([더 보기] 없음) · 지금 탭 · 셀렉트 · 옆 칸 다섯 줄씩 ·
 *   canonical(국가 없는 주소). 랭킹 갱신 시각은 없다.
 * - 국가 · 브롤러 바꾸기는 주소만 shallow 로 바꾸고(이 쪽의 RSC 요청 0) 랭킹 API 만 다시 부른다.
 * - 360 · 390 · 743 · 744 · 1023 · 1024 · 1199 · 1200 · 1440 가로 넘침 0, 744 미만 누르는 대상 44px 이상.
 * - 클럽 이름의 자리는 744 에서, 옆 칸은 1200 에서 갈린다.
 * 픽스처 랭킹은 국가와 상관없이 같은 줄이라 국가 전환은 요청 주소 · 표 이름 · 옆 칸 제목 · aria-busy 로 본다.
 */

const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1199, 1200, 1440];
const ROUTES = [
  {
    path: "/rankings",
    tab: "플레이어",
    desc: "트로피가 가장 많은 플레이어 200명이에요",
    label: "글로벌 플레이어 트로피 랭킹",
    first: "별빛여우11",
    rows: 50,
    selects: 1,
    side: ["한국 TOP 5", "클럽 TOP 5"],
  },
  {
    path: "/rankings/clubs",
    tab: "클럽",
    desc: "트로피가 가장 많은 클럽 200곳이에요",
    label: "글로벌 클럽 트로피 랭킹",
    first: "하늘 모임 1",
    rows: 30,
    selects: 1,
    side: ["한국 TOP 5", "플레이어 TOP 5"],
  },
  {
    path: "/rankings/brawlers",
    tab: "브롤러별",
    desc: "브롤러마다 트로피가 가장 높은 플레이어 200명이에요",
    label: "글로벌 쉘리 트로피 랭킹",
    first: "별빛여우11",
    rows: 50,
    selects: 2,
    side: ["한국 TOP 5", "클럽 TOP 5"],
  },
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
    test(`${r.path}: 목록 머리 · 표 이름 · 첫 순위 행 '${r.first}' · 받은 줄 전부 · 지금 탭 · 셀렉트 · 옆 칸 · canonical`, async ({ request }) => {
      const res = await request.get(r.path);
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).toContain(`aria-label="${r.label}"`);
      const firstRow = html.match(/<tr class="isg-table__row"[^>]*>([\s\S]*?)<\/tr>/)?.[1] ?? "";
      expect(firstRow).toContain(`aria-label="${r.first}"`);
      expect(firstRow).toMatch(/<td class="isg-table__rank isg-col-rank"><span class="isg-rank"><span class="isg-tier isg-tier--s" role="img" aria-label="1위">1<\/span>/);
      expect(html.match(/class="isg-table__link"/g)?.length).toBe(r.rows);
      expect(html).not.toContain(">더 보기</button>");
      expect(html).toMatch(new RegExp(`<a class="isg-tabs__tab"[^>]*aria-current="page"[^>]*><span class="isg-tabs__name" data-label="${r.tab}"`));
      expect(html).toContain(`<link rel="canonical" href="https://imstargg.test${r.path}"/>`);
      expect(html.match(/role="combobox"[^>]*aria-labelledby="[^"]*-label /g)?.length).toBe(r.selects);
      // 옆 칸은 목록마다 다섯 줄이다(받은 200줄을 넘기지 않는다).
      expect(Array.from(html.matchAll(/<h2 [^>]*class="isg-card__title">([^<]*)<\/h2>/g), (m) => m[1])).toEqual(r.side);
      expect(html.match(/class="isg-toplist__link"/g)?.length).toBe(r.side.length * 5);
      // 제목 안은 순위표 그림(꾸밈, alt="") 하나와 '트로피 랭킹' 뿐이다. 그림의 속성 차례에는 기대지 않는다.
      const heading = html.match(/<h1 class="isg-page-title">([\s\S]*?)<\/h1>/)?.[1] ?? "";
      const img = heading.match(/^(<img\b[^>]*\/>)트로피 랭킹$/)?.[1] ?? "";
      expect(img, heading).not.toBe("");
      expect(img).toContain(' src="/assets/icon_leaderboards.png"');
      expect(img).toContain(' alt=""');
      expect(html).toContain(`>${r.desc}</p>`);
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

    await page.locator(".isg-header__desktop").getByRole("link", { name: "랭킹" }).click();
    await expect(page).toHaveURL(/\/rankings$/);
    await expect(country).toContainText("글로벌");
    await expect(page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" })).toBeVisible();
  });

  test("브롤러 상세의 '전체 랭킹' 주소(?brawler · country)로 바로 들어오면 그 조건의 표", async ({ page }) => {
    await open(page, "/rankings/brawlers?brawler=16000001&country=kr", 390);
    await expect(page.getByRole("table", { name: "한국 콜트 트로피 랭킹" })).not.toHaveAttribute("aria-busy", "true");
    await expect(page.getByRole("combobox", { name: /^브롤러/ })).toContainText("콜트");
  });

  // 받는 동안은 보이는 데이터의 조건(앞 국가)으로 그린다: 표 이름 · 줄이 남고, 새 결과가 온 그림에서 새 이름 · 새 줄로 함께 바뀐다.
  test("/rankings: 국가를 바꾸면 받는 동안 앞 표 이름 · 줄 · aria-busy, 새 결과는 새 표 이름", async ({ page }) => {
    await open(page, "/rankings", 1440);
    const links = page.locator("table .isg-table__link");
    await expect(links).toHaveCount(50);

    const kr = await hold(page, (url) => url.pathname === "/v1/ranking/players" && url.searchParams.get("country") === "kr");
    await page.getByRole("combobox", { name: /국가/ }).click();
    await page.getByRole("option", { name: "한국" }).click();
    await kr.requested;
    await expect(page).toHaveURL(/\/rankings\?country=kr$/);
    const global = page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    await expect(global).toHaveAttribute("aria-busy", "true");
    await expect(links).toHaveCount(50);
    await expect(page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" })).toHaveCount(0);

    kr.release();
    const korea = page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" });
    await expect(korea).toBeVisible();
    await expect(korea).not.toHaveAttribute("aria-busy", "true");
    await expect(links).toHaveCount(50);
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

test.describe("옆 칸", () => {
  const titles = (page: Page) => page.getByRole("complementary", { name: "다른 랭킹" }).getByRole("heading", { level: 2 });

  test("/rankings: 한국을 받는 동안 앞 카드가 그대로이고, 새 표와 함께 첫 칸이 글로벌로 바뀐다", async ({ page }) => {
    await open(page, "/rankings", 1440);
    await expect(titles(page)).toHaveText(["한국 TOP 5", "클럽 TOP 5"]);
    const kr = await hold(page, (url) => url.pathname === "/v1/ranking/players" && url.searchParams.get("country") === "kr");
    await page.getByRole("combobox", { name: /국가/ }).click();
    await page.getByRole("option", { name: "한국" }).click();
    await kr.requested;
    await expect(page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" })).toHaveAttribute("aria-busy", "true");
    await expect(titles(page)).toHaveText(["한국 TOP 5", "클럽 TOP 5"]);

    kr.release();
    await expect(page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" })).toBeVisible();
    await expect(titles(page)).toHaveText(["글로벌 TOP 5", "클럽 TOP 5"]);
  });

  test("/rankings: '한국 TOP 5 전체 보기' 는 같은 쪽의 국가를 한국으로 바꾸고, 뒤로 가면 글로벌이다", async ({ page }) => {
    await open(page, "/rankings", 1440);
    await page.getByRole("link", { name: "한국 TOP 5 전체 보기" }).click();
    await expect(page).toHaveURL(/\/rankings\?country=kr$/);
    await expect(page.getByRole("combobox", { name: /국가/ })).toContainText("한국");
    await expect(page.getByRole("table", { name: "한국 플레이어 트로피 랭킹" })).toBeVisible();
    await expect(titles(page)).toHaveText(["글로벌 TOP 5", "클럽 TOP 5"]);

    await page.goBack();
    await expect(page).toHaveURL(/\/rankings$/);
    await expect(page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" })).toBeVisible();
    await expect(titles(page)).toHaveText(["한국 TOP 5", "클럽 TOP 5"]);
  });

  test("1199 까지는 표가 본문 폭을 다 쓰고, 1200 부터 오른쪽에 300px 로 선다", async ({ page }) => {
    await open(page, "/rankings", 1199);
    const side = page.locator(".isg-cols__side");
    const table = page.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    await expect(side).toBeHidden();
    expect((await table.boundingBox())?.width).toBe(1199 - 48);
    await page.setViewportSize({ width: 1200, height: 900 });
    await expect(side).toBeVisible();
    expect((await side.boundingBox())?.width).toBe(300);
    expect((await table.boundingBox())?.width).toBe(1200 - 48 - 24 - 300);
  });
});

test.describe("랭킹 모양", () => {
  for (const r of ROUTES) {
    for (const width of WIDTHS) {
      test(`${r.path} ${width}px: 가로 넘침 0${width < 744 ? " · 누르는 대상 44px" : ""}`, async ({ page }) => {
        await open(page, r.path, width);
        await expect(page.getByRole("table", { name: r.label })).toBeVisible();
        await settle(page);
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        if (width < 744) expect(await smallTargets(page)).toEqual([]);
      });
    }
  }

  test("743 → 744: 제목은 두 모양 모두 보이고, 순위표 그림과 클럽 열은 744 이상에만, 이름 아래 클럽은 미만에만 보인다", async ({ page }) => {
    await open(page, "/rankings", 743);
    const heading = page.getByRole("heading", { level: 1, name: "트로피 랭킹" });
    const icon = heading.locator("img");
    const clubColumn = page.getByRole("columnheader", { name: "클럽" });
    const clubLine = page.locator("tbody .isg-table__sub").first();
    await expect(heading).toBeVisible();
    await expect(icon).toBeHidden();
    await expect(clubColumn).toBeHidden();
    await expect(clubLine).toBeVisible();
    await page.setViewportSize({ width: 744, height: 900 });
    await expect(heading).toBeVisible();
    await expect(icon).toBeVisible();
    await expect(clubColumn).toBeVisible();
    await expect(clubLine).toBeHidden();
  });

  for (const width of [360, 390, 744, 1440]) {
    test(`/rankings ${width}px: 탭과 국가 셀렉트가 한 줄이고 셀렉트의 오른쪽 끝이 표와 맞는다`, async ({ page }) => {
      await open(page, "/rankings", width);
      const tabs = (await page.getByRole("navigation", { name: "랭킹 종류" }).boundingBox())!;
      const select = (await page.getByRole("combobox", { name: /국가/ }).boundingBox())!;
      const table = (await page.getByRole("table").boundingBox())!;
      expect(Math.abs(tabs.y + tabs.height / 2 - (select.y + select.height / 2))).toBeLessThanOrEqual(1);
      expect(tabs.x + tabs.width).toBeLessThanOrEqual(select.x);
      expect(Math.abs(select.x + select.width - (table.x + table.width))).toBeLessThanOrEqual(1);
    });
  }
});
