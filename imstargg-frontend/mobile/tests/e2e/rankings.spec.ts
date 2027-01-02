import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { hold, pick, select, waitForScrollEnd } from "../support/screen";

/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const shown = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });
const scroller = (page: Page) => shown(page, "scroll");
const rows = (page: Page) => page.getByRole("link", { name: /^\d+위, / }).filter({ visible: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
/** 표 머리의 글. 붙은 사본은 목록 밖에 있다. */
const title = (page: Page) => scroller(page).getByText("순위", { exact: true });
const topOf = async (one: Locator) => (await one.boundingBox())!.y;
/** 헤더가 다 숨을 때까지 기다린다. */
const waitForNoHeader = (page: Page) => expect.poll(() => topOf(shown(page, "header"))).toBe(-48);
const TABS = ["플레이어", "클럽", "브롤러별"];
const NOTHING = { json: { content: [] } };

/** 스크롤을 이만큼 내리고 밀기가 끝나기를 기다린다. */
async function scrollTo(page: Page, top: number) {
  await scroller(page).evaluate((el, y) => void (el.scrollTop = y), top);
  await waitForNoHeader(page);
  await waitForScrollEnd(page);
}

for (const [width, scale] of [[412, 1], [360, 1.3], [320, 1.3]] as const) {
  test(`내린 채 탭과 국가를 바꿔도 누른 것이 제자리다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    // 클럽은 어느 국가나, 플레이어는 일본만 0줄이다
    await page.route("**/v1/ranking/clubs?**", (route) => route.fulfill(NOTHING));
    await page.route("**/v1/ranking/players?country=jp", (route) => route.fulfill(NOTHING));
    await page.goto(`/rankings?font-scale=${scale}`);
    await expect(rows(page).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const nothing = page.getByText("랭킹 기록이 없어요");
    /** 누른 것의 자리. 머리가 두 줄인 화면은 탭마다 0.03 다르다. */
    const expectStill = async (one: Locator, press: () => Promise<unknown>, ready: Locator, what: string) => {
      const before = await topOf(one);
      expect(before, what).toBeGreaterThanOrEqual(0);
      await press();
      await expect(ready, what).toBeVisible();
      await waitForScrollEnd(page);
      expect(await topOf(one), what).toBeCloseTo(before, 0);
    };
    // 탭이 화면의 위 끝에 거의 닿을 때까지 내린다
    await scrollTo(page, Math.floor(await topOf(tab(page, "클럽"))) - 8);
    for (const [name, ready] of [["클럽", nothing], ["플레이어", rows(page).first()], ["클럽", nothing], ["브롤러별", rows(page).first()]] as const) {
      await expectStill(tab(page, name), () => tab(page, name).click(), ready, name);
    }
    await tab(page, "플레이어").click();
    for (const [country, ready] of [["일본", nothing], ["한국", rows(page).first()], ["일본", nothing], ["글로벌", rows(page).first()]] as const) {
      await expectStill(select(page, "국가"), () => pick(page, "국가", country), ready, country);
    }
  });
}

test("값이 와도 탭 · 셀렉트 · 표 머리가 움직이지 않는다", async ({ page }) => {
  const [answerBrawlers, answerRankings] = [await hold(page, "**/v1/brawlers"), await hold(page, "**/v1/ranking/**")];
  const waiting = shown(page, "loading-rankings").locator("> *").first();
  const places = async (line: Locator) => {
    const at = await Promise.all([page.getByRole("tablist"), select(page, "국가")].map((one) => one.boundingBox()));
    return { tabs: [at[0]!.x, at[0]!.y], country: [at[1]!.x, at[1]!.y], title: await topOf(title(page)), line: await line.boundingBox() };
  };
  // 시안에는 상태 줄 띠 40 이 있고 미리보기에는 없다. 브롤러별은 거르기 줄 56 만큼 아래다
  const spots = (country: [x: number, y: number], line: number) => ({
    tabs: [8, 120],
    country: [expect.closeTo(country[0], 1), country[1]],
    title: line - 30,
    line: { x: 16, y: line, width: 380, height: 48 },
  });
  const SPOTS = { 플레이어: spots([319.69, 120], 220), 클럽: spots([319.69, 120], 220), 브롤러별: spots([16, 176], 276) };
  await page.goto("/rankings");
  await expect(waiting).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const [name, spots] of Object.entries(SPOTS)) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
    expect(await places(waiting), `${name}: 받는 동안`).toEqual(spots);
  }
  answerBrawlers();
  await expect(select(page, "브롤러")).toBeVisible();
  expect(await places(waiting), "브롤러 목록이 온 뒤").toEqual(SPOTS.브롤러별);
  answerRankings();
  for (const [name, spots] of Object.entries(SPOTS)) {
    await tab(page, name).click();
    await expect(rows(page).first()).toBeVisible();
    expect(await places(rows(page).first()), `${name}: 받은 뒤`).toEqual(spots);
  }
});

// 앞은 국가가 탭 옆에, 뒤는 탭 아래에 선다
for (const width of [360, 320]) {
  test(`세 탭의 자리가 같다: ${width} · 1.3배`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await page.goto("/rankings?font-scale=1.3");
    await page.evaluate(() => document.fonts.ready);
    const seen: Record<string, number[]> = {};
    for (const name of TABS) {
      await tab(page, name).click();
      await expect(rows(page).first()).toBeVisible();
      const boxes = await Promise.all(TABS.map((one) => tab(page, one).boundingBox()));
      seen[name] = boxes.flatMap((box) => [box!.x, box!.y]);
      if (width === 320) seen[name].push(await topOf(select(page, "국가")));
    }
    const first = seen["플레이어"]!.map((value) => expect.closeTo(value, 0));
    expect(seen).toEqual({ 플레이어: first, 클럽: first, 브롤러별: first });
  });
}

test("줄 → 플레이어 → 뒤로 오면 자리와 탭이 그대로다", async ({ page }) => {
  // 저장된 플레이어와 클럽이라 갱신을 요청하지 않는다
  const requests: string[] = [];
  page.on("request", (request) => void (request.method() === "POST" && requests.push(request.url())));
  await page.setViewportSize({ width: 412, height: 780 });
  await page.goto("/rankings");
  for (const [name, rank, opened] of [["브롤러별", 20, "하얀부엉이68"], ["클럽", 25, "하늘 동호회 25"], ["플레이어", 40, "빠른다람쥐50"]] as const) {
    await scroller(page).evaluate((el) => void (el.scrollTop = 0));
    await tab(page, name).click();
    await pick(page, "국가", "한국");
    const row = page.getByRole("link", { name: new RegExp(`^${rank}위, .*${opened}`) }).filter({ visible: true });
    await expect(row).toBeAttached();
    await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await waitForNoHeader(page);
    await waitForScrollEnd(page);
    const look = async () => ({ row: await row.boundingBox(), sticky: await topOf(shown(page, "sticky")), country: await select(page, "국가").getAttribute("aria-label") });
    const before = await look();
    expect(before).toMatchObject({ sticky: 0, country: "국가, 한국" });
    await row.click();
    await expect(page.getByRole("heading", { name: opened, exact: true }).filter({ visible: true })).toBeVisible();
    await page.goBack();
    await expect(row).toBeVisible();
    await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
    expect(await look(), name).toEqual(before);
  }
  expect(requests).toEqual([]);
});

test("브롤러를 끝까지 밀어 고르면 그 브롤러의 랭킹을 묻는다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/rankings/brawlers");
  await expect(rows(page).first()).toBeVisible();
  const last = page.getByRole("radio", { name: "선더 프로그", exact: true });
  await select(page, "브롤러").click();
  const float = (await page.getByTestId("float").boundingBox())!;
  await page.mouse.move(float.x + float.width / 2, float.y + float.height / 2);
  await expect(async () => {
    await page.mouse.wheel(0, 1_500);
    await expect(last).toBeInViewport({ ratio: 1, timeout: 100 });
  }).toPass();
  const asked = page.waitForRequest("**/v1/ranking/brawlers/16000111?country=global");
  await last.click();
  await asked;
  await expect(select(page, "브롤러")).toHaveAccessibleName("브롤러, 선더 프로그");
  // 다시 열면 고른 줄이 보인다
  await select(page, "브롤러").click();
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(last).toHaveAttribute("aria-checked", "true");
});
