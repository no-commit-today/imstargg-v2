import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * `/search` 픽스처 빌드 확인(화면 태스크 틀 7). 요청 때 그리는 쪽이라 첫 요청의 HTML 을 본다. 픽스처 API 밖의 요청은 막는다.
 * - 첫 HTML: 검색어 '다'(픽스처에서 네 묶음 모두 걸린다)의 묶음 머리 차례 · 첫 줄, `#태그` 의 '불러오기 ›' 줄, 0건 문구, 색인 안 함.
 * - 태그 네 경우(플레이어만 · 클럽만 · 둘 다 · 둘 다 없음, 설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 9절)와 `#` 없는 태그.
 * - 검색 칸의 자리: 744 미만은 본문 첫 줄, 이상은 헤더. 숨은 칸은 포커스를 받지 않는다.
 * - 더 보기(검색어 '은': 플레이어 23명 → 20 + 3), 결과를 누르면 최근 검색, 744 미만 홈 검색 칸 → /search.
 * - 360 · 390 · 743 · 744 · 1023 · 1024 · 1440 가로 넘침 0, 744 미만 누르는 대상 44px 이상.
 */

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../../../shared/tests/fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1440];
const q = (query: string) => `/search?q=${encodeURIComponent(query)}`;

async function open(page: Page, target: string, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(target);
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
}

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

/** 묶음 카드(section[aria-labelledby])의 첫 행 링크 이름. */
function firstRowIn(html: string, group: string): string | null {
  const id = html.match(new RegExp(`<h2 id="([^"]+)" class="isg-card__title">${group}</h2>`))?.[1];
  if (!id) return null;
  const at = html.indexOf(`aria-labelledby="${id}"`, html.indexOf(`id="${id}"`));
  const row = html.slice(at).match(/class="isg-table__link"[^>]*aria-label="([^"]+)"|aria-label="([^"]+)"[^>]*class="isg-table__link"/);
  return row ? (row[1] ?? row[2]) : null;
}

test.describe("/search 첫 HTML", () => {
  test("이름 검색 '다': h1 · 묶음 머리 차례(브롤러 · 이벤트 · 플레이어 · 클럽) · 묶음마다 첫 줄 · 색인 안 함", async ({ request }) => {
    const res = await request.get(q("다"));
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain(">&#x27;다&#x27; 검색 결과</h1>");
    const heads = [...html.matchAll(/<h2 id="[^"]+" class="isg-card__title">([^<]+)<\/h2>/g)].map((m) => m[1]);
    expect(heads).toEqual(["브롤러", "이벤트", "플레이어", "클럽"]);
    expect(firstRowIn(html, "브롤러")).toBe("다이너마이크");
    expect(firstRowIn(html, "이벤트")).toBe("플라잉 판타지");
    expect(firstRowIn(html, "플레이어")).toBe("둘다있는여우");
    expect(firstRowIn(html, "클럽")).toBe("둘다있는곳");
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
    expect(html).toContain("태그 찾는 법");
  });

  test("#태그(둘 다 없음): 플레이어 · 클럽 묶음에 '불러오기 ›' 줄, 브롤러 · 이벤트 묶음 없음", async ({ request }) => {
    const html = await (await request.get(q(TAGS.tagNeither))).text();
    expect(html).toContain(`aria-label="${TAGS.tagNeither} 플레이어 불러오기"`);
    expect(html).toContain(`aria-label="${TAGS.tagNeither} 클럽 불러오기"`);
    expect(html).toContain(`href="/players/${encodeURIComponent(TAGS.tagNeither)}"`);
    expect(html).toMatch(/>불러오기<svg/);
    expect(html).not.toContain('class="isg-card__title">브롤러</h2>');
  });

  test("0건: '‘…’ 검색 결과가 없어요'", async ({ request }) => {
    const html = await (await request.get(q("zzz없음"))).text();
    expect(html).toContain("‘zzz없음’ 검색 결과가 없어요");
    expect(html).not.toContain('class="isg-card__title"');
  });
});

test.describe("태그 네 경우", () => {
  const cases = [
    { name: "플레이어만", tag: TAGS.tagPlayerOnly, player: "혼자하는참새", club: null },
    { name: "클럽만", tag: TAGS.tagClubOnly, player: null, club: "클럽만있는곳" },
    { name: "둘 다", tag: TAGS.tagBoth, player: "둘다있는여우", club: "둘다있는곳" },
    { name: "둘 다 없음", tag: TAGS.tagNeither, player: null, club: null },
  ];
  for (const c of cases) {
    test(`${c.name}: 있는 쪽은 결과 줄, 없는 쪽은 '불러오기 ›'`, async ({ request }) => {
      const html = await (await request.get(q(c.tag))).text();
      expect(firstRowIn(html, "플레이어")).toBe(c.player ?? `${c.tag} 플레이어 불러오기`);
      expect(firstRowIn(html, "클럽")).toBe(c.club ?? `${c.tag} 클럽 불러오기`);
    });
  }

  test("# 없이 붙여 넣은 태그도 0건이면 태그로 다시 찾아 '불러오기 ›'", async ({ request }) => {
    const bare = TAGS.tagNeither.slice(1).toLowerCase();
    const html = await (await request.get(q(bare))).text();
    expect(html).toContain(`aria-label="${TAGS.tagNeither} 플레이어 불러오기"`);
    expect(html).toContain(`aria-label="${TAGS.tagNeither} 클럽 불러오기"`);
  });
});

test.describe("/search 검색 칸의 자리", () => {
  test("743px: 본문 첫 줄에 있고, 들어오면 바로 포커스가 간다. 결과를 볼 때는 포커스를 가져가지 않는다", async ({ page }) => {
    await open(page, q("다"), 743);
    const field = page.getByRole("searchbox", { name: "통합 검색" });
    await expect(field).toHaveCount(1);
    await expect(field).toHaveValue("다");
    await expect(field).not.toBeFocused();
    const top = await field.evaluate((el) => ({
      inMain: el.closest("main") !== null,
      gap: el.closest("label")!.getBoundingClientRect().top - document.querySelector(".isg-header")!.getBoundingClientRect().bottom,
    }));
    expect(top).toEqual({ inMain: true, gap: 12 });
    await open(page, "/search", 743);
    await expect(field).toBeFocused();
    await expect(page.getByRole("region", { name: "통합 검색" })).toBeVisible();
  });

  test("744px: 헤더 칸 하나만 보이고 숨은 본문 칸이 포커스를 가져가지 않는다", async ({ page }) => {
    await open(page, "/search", 744);
    const field = page.getByRole("searchbox", { name: "통합 검색" });
    await expect(field).toHaveCount(1);
    expect(await field.evaluate((el) => el.closest("header") !== null)).toBe(true);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await expect(page.getByRole("region", { name: "통합 검색" })).toHaveCount(0);
  });
});

test.describe("/search 동작", () => {
  test("더 보기: '은' 플레이어 23명 → 20행 + [더 보기] → 23행(offset 20)", async ({ page }) => {
    await open(page, q("은"), 1440);
    const players = page.getByRole("region", { name: "플레이어" });
    await expect(players.locator(".isg-table__link")).toHaveCount(20);
    const asked = page.waitForRequest((req) => /\/v1\/player\/search\?.*offset=20/.test(req.url()));
    await players.getByRole("button", { name: "더 보기" }).click();
    await asked;
    await expect(players.locator(".isg-table__link")).toHaveCount(23);
    await expect(players.getByRole("button", { name: "더 보기" })).toHaveCount(0);
  });

  test("744 미만: 결과 줄을 누르면 최근 검색에 남고, q 없는 /search 의 목록(문서 흐름)에 보인다", async ({ page }) => {
    await open(page, q("다"), 390);
    await page.getByRole("region", { name: "플레이어" }).getByRole("link", { name: "둘다있는여우" }).click();
    await expect(page).toHaveURL(new RegExp(`/players/${encodeURIComponent(TAGS.tagBoth)}$`));
    await open(page, "/search", 390);
    const list = page.getByRole("region", { name: "통합 검색" });
    await expect(list).toHaveClass(/isg-searchdrop--page/);
    await expect(list.getByRole("link", { name: /둘다있는여우/ })).toBeVisible();
    expect(await list.evaluate((el) => el.closest("main") !== null && el.closest("header") === null)).toBe(true);
    await expect(page.getByRole("button", { name: "태그 찾는 법" })).toBeHidden();
    // 거터까지 편 목록(음수 여백)이 쪽을 넘치지 않고, 줄 · 지우기 · 모두 지우기가 44px 이상이다.
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
  });

  test("744 미만 홈 검색 칸(안내 '#태그 또는 이름')을 누르면 /search 의 검색 화면", async ({ page }) => {
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/");
    const field = page.getByRole("searchbox", { name: "통합 검색" });
    await expect(field).toHaveAttribute("placeholder", "#태그 또는 이름");
    await field.click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole("heading", { level: 1, name: "통합 검색" })).toBeAttached();
  });
});

test.describe("/search 모양", () => {
  const targets = [q("다"), q(TAGS.tagPlayerOnly), q("zzz없음")];
  for (const width of WIDTHS) {
    test(`${width}px: 결과 · 태그 · 0건 가로 넘침 0${width < 744 ? " · 누르는 대상 44px" : ""}`, async ({ page }) => {
      for (const target of targets) {
        await open(page, target, width);
        expect(await overflow(page), target).toBeLessThanOrEqual(0);
        if (width < 744) expect(await smallTargets(page), target).toEqual([]);
      }
    });
  }

  test("743 → 744: h1 은 744 이상에만 보이고, 플레이어 클럽 · 랭크 열은 744 이상에만", async ({ page }) => {
    await open(page, q("다"), 743);
    const players = page.getByRole("region", { name: "플레이어" });
    await expect(players.getByRole("columnheader", { name: "클럽" })).toBeHidden();
    await expect(players.getByRole("columnheader", { name: "랭크" })).toBeHidden();
    await page.setViewportSize({ width: 744, height: 900 });
    await expect(players.getByRole("columnheader", { name: "클럽" })).toBeVisible();
    await expect(players.getByRole("columnheader", { name: "랭크" })).toBeVisible();
    expect(await page.getByRole("heading", { level: 1 }).evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(20);
  });
});
