import type { Locator, Page } from "@playwright/test";
import { COLT_PATH, waitForBrawler } from "../support/brawlers";
import { expect, test } from "../support/e2e";
import { hold, pick, select, waitForScrollEnd, withoutAnchor } from "../support/screen";

/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const shown = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });
const scroller = (page: Page) => shown(page, "scroll");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true }).filter({ visible: true });
/** 진행 중인 이벤트의 카드. */
const live = (page: Page) => page.getByRole("link", { name: / 남음$/ }).filter({ visible: true });
/** 표의 줄. */
const rows = (page: Page) => page.getByRole("link", { name: /, (티어 .|평균 순위 [\d.]+위), / }).filter({ visible: true });
const row = (page: Page, name: string) => page.getByRole("link", { name: new RegExp(`^${name}, .*(티어|평균 순위) `) }).filter({ visible: true });
/** 내용 안의 정렬 단추. 붙은 사본은 목록 밖에 있다. */
const sort = (page: Page, column: string) => scroller(page).getByRole("button", { name: new RegExp(`^${column} 정렬`) });
const topOf = async (one: Locator) => (await one.boundingBox())!.y;
/** 헤더가 다 숨을 때까지 기다린다. */
const waitForNoHeader = (page: Page) => expect.poll(() => topOf(shown(page, "header"))).toBe(-48);

/** 이것을 화면의 가운데로 밀고 밀기가 끝나기를 기다린다. */
async function toMiddle(page: Page, one: Locator) {
  await one.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await waitForNoHeader(page);
  await waitForScrollEnd(page);
}

// 시안에는 상태 줄 띠 40 이 있고 미리보기에는 없다
test("목록의 머리와 카드가 시안의 자리에 서고 값이 와도 움직이지 않는다", async ({ page }) => {
  const answer = await hold(page, "**/v1/events/*");
  await page.goto("/events");
  const waiting = scroller(page).locator('[aria-busy="true"]').first().locator("> *");
  await expect(waiting).toHaveCount(9);
  await page.evaluate(() => document.fonts.ready);
  const places = async (cards: Locator) => ({
    tops: await Promise.all([heading(page, "이벤트"), heading(page, "현재 진행 중")].map(topOf)),
    cards: await Promise.all([0, 1, 2, 3].map((i) => cards.nth(i).boundingBox())),
  });
  const near = (value: number) => expect.closeTo(value, 1);
  const cardAt = (x: number, y: number) => ({ x: near(x), y: near(y), width: near(121.33), height: near(191.67) });
  const SPOTS = { tops: [60, 128], cards: [cardAt(16, 164), cardAt(145.33, 164), cardAt(274.67, 164), cardAt(16, 363.67)] };
  expect(await places(waiting), "받는 동안").toEqual(SPOTS);
  answer();
  await expect(live(page)).toHaveCount(13);
  expect(await places(live(page)), "받은 뒤").toEqual(SPOTS);
});

for (const { type, id, hero, waiting } of [
  { type: "결과형", id: 15001330, hero: 236.25, waiting: "loading-brawlers" },
  { type: "순위형", id: 15000959, hero: 156, waiting: "loading-ranks" },
]) {
  test(`상세의 머리 · 거르기 · 표 머리가 시안의 자리에 서고 값이 와도 움직이지 않는다: ${type}`, async ({ page }) => {
    const [answerPatches, answerStats] = [await hold(page, "**/statistics/patches"), await hold(page, "**/statistics/brawler/**")];
    await page.goto(`/events/${id}`);
    const first = shown(page, waiting).locator("> *").first();
    await expect(first).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const places = async (line: Locator) => ({
      hero: await shown(page, "map-hero").boundingBox(),
      bar: await topOf(select(page, "티어 구간")),
      head: await topOf(sort(page, type === "결과형" ? "티어" : "평균 순위")),
      line: await line.boundingBox(),
    });
    const near = (value: number) => expect.closeTo(value, 0);
    const below = 60 + hero + 12;
    const SPOTS = { hero: { x: 16, y: 60, width: 380, height: near(hero) }, bar: near(below), head: near(below + 56), line: { x: 16, y: near(below + 100), width: 380, height: 48 } };
    expect(await places(first), "패치를 받기 전").toEqual(SPOTS);
    answerPatches();
    await expect(select(page, "패치")).toBeVisible();
    expect(await places(first), "통계를 받기 전").toEqual(SPOTS);
    answerStats();
    await expect(rows(page).first()).toBeVisible();
    expect(await places(rows(page).first()), "다 받은 뒤").toEqual(SPOTS);

    // 다른 구간을 받는 동안에는 앞 구간의 값이 그 자리에 있다
    const answerNext = await hold(page, "**/statistics/brawler/**");
    await pick(page, "티어 구간", "마스터+");
    expect(await places(rows(page).first()), "다른 구간을 받는 동안").toEqual(SPOTS);
    answerNext();
  });
}

for (const { type, map, brawler, column, open } of [
  { type: "결과형", map: "캐빈 피버, 브롤 하키", brawler: "콜트", column: "승률", open: true },
  { type: "순위형", map: "플라잉 판타지, 듀오 쇼다운", brawler: "브록", column: "전투", open: false },
]) {
  test(`목록 → 상세 → 브롤러 → 뒤로 뒤로 오면 구간 · 펼친 줄 · 자리가 그대로다: ${type}`, async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 640 });
    await page.goto("/events");
    const card = page.getByRole("link", { name: new RegExp(`^${map}`) }).filter({ visible: true });
    await toMiddle(page, card);
    const inList = await card.boundingBox();
    await card.click();
    await expect(page).toHaveURL(/\/events\/\d+$/);

    await pick(page, "티어 구간", "마스터+");
    await pick(page, "패치", "11월 3일 패치");
    await sort(page, column).click();
    if (open) await button(page, `${brawler} 더 보기`).click();
    await toMiddle(page, row(page, brawler));
    const look = async () => ({
      picked: await Promise.all(["티어 구간", "패치"].map((label) => select(page, label).getAttribute("aria-label"))),
      sorted: await sort(page, column).getAttribute("aria-label"),
      opened: await shown(page, "row-detail").count(),
      row: await row(page, brawler).boundingBox(),
      sticky: await topOf(shown(page, "sticky")),
    });
    const before = await look();
    expect(before).toMatchObject({ picked: ["티어 구간, 마스터+", "패치, 11월 3일 패치"], sorted: `${column} 정렬, 내림차순`, opened: open ? 1 : 0, sticky: 0 });
    await row(page, brawler).click();
    await expect(heading(page, brawler)).toBeVisible();

    await page.goBack();
    await expect(row(page, brawler)).toBeVisible();
    expect(await look()).toEqual(before);
    await page.goBack();
    await expect(card).toBeVisible();
    expect(await card.boundingBox()).toEqual(inList);
  });
}

test("브롤러 상세에서 고른 구간과 패치로 열린다", async ({ page }) => {
  await page.goto(COLT_PATH);
  await waitForBrawler(page);
  await pick(page, "티어 구간", "마스터+");
  await pick(page, "패치", "11월 3일 패치");
  const asked: string[] = [];
  page.on("request", (request) => {
    const { pathname, searchParams } = new URL(request.url());
    if (pathname.endsWith("/statistics/brawler/result")) asked.push(`${searchParams.get("tierRange")} ${searchParams.get("patchDate")}`);
  });
  const event = page.getByRole("link", { name: /, 전체 대비 / }).filter({ visible: true }).first();
  const map = (await event.getAttribute("aria-label"))!.split(", ")[0]!;
  await event.click();
  await expect(heading(page, map)).toBeVisible();
  await expect(rows(page).first()).toBeVisible();
  await expect(select(page, "티어 구간")).toHaveAccessibleName("티어 구간, 마스터+");
  await expect(select(page, "패치")).toHaveAccessibleName("패치, 11월 3일 패치");
  // 기본 조건을 먼저 묻고 바꾸지 않는다
  expect(new Set(asked)).toEqual(new Set(["RANKED_MASTERS_PLUS 2026-11-03"]));
  await page.goBack();
  await expect(heading(page, "콜트")).toBeVisible();
  await expect(select(page, "티어 구간")).toHaveAccessibleName("티어 구간, 마스터+");
});

for (const [scale, wide, narrow] of [[1, 5, 3], [1.3, 4, 2]] as const) {
  test(`보는 중에 접으면 카드의 수만 바뀐다: 글자 ${scale}배`, async ({ page }) => {
    const [open, closed] = [{ width: 800, height: 1280 }, { width: 360, height: 780 }];
    await page.setViewportSize(open);
    await page.goto(`/events?font-scale=${scale}`);
    await expect(live(page)).toHaveCount(13);
    const cards = scroller(page).getByRole("link");
    /** 두 묶음의 카드의 차례와, 첫 줄에 든 카드. */
    const look = async () => {
      const boxes = await cards.evaluateAll((all) => all.map((card) => ({ name: card.getAttribute("aria-label")!, ...card.getBoundingClientRect().toJSON() })));
      const first = boxes.filter(({ top }) => Math.abs(top - boxes[0]!.top) < 1);
      return { names: boxes.map(({ name }) => name), columns: first.length, ends: [first[0]!.left, first.at(-1)!.right].map(Math.round) };
    };
    const { names, ...unfolded } = await look();
    expect(names).toHaveLength(37);
    expect(unfolded).toEqual({ columns: wide, ends: [116, 684] });
    await page.setViewportSize(closed);
    await expect.poll(look).toEqual({ names, columns: narrow, ends: [16, 344] });
    await page.setViewportSize(open);
    await expect.poll(look).toEqual({ names, ...unfolded });
  });
}

// 0줄과 실패는 표보다 짧아, 두면 스크롤이 위로 당겨져 셀렉트가 화면의 가운데로 달아난다
for (const { type, id, url, shrunk } of [
  { type: "순위형", id: 15000959, url: "**/statistics/brawler/rank?**", shrunk: 0 },
  // 머리의 셋이 없어지고 생기는 만큼은 함께 옮겨 간다
  { type: "결과형", id: 15001330, url: "**/statistics/brawler/result?**", shrunk: 80.25 },
]) {
  test(`내린 채 구간을 바꿔 0줄이나 실패가 되어도 셀렉트가 손 밑에 있다: ${type}`, async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 780 });
    await page.route(url, (route) => {
      const { searchParams } = new URL(route.request().url());
      if (searchParams.get("tierRange") === "RANKED_MASTERS_PLUS") return route.fulfill({ json: { totalBattleCount: 0, items: [], content: [] } });
      return searchParams.get("tierRange") === "RANKED_MYTHIC_PLUS" ? route.fulfill({ status: 400 }) : route.fallback();
    });
    await page.goto(`/events/${id}`);
    await expect(rows(page).first()).toBeVisible();
    await withoutAnchor(page);
    const tier = select(page, "티어 구간");
    for (const top of [120, 8]) {
      // 셀렉트가 화면의 위 끝에서 이만큼 아래에 올 때까지 내린다
      const by = Math.floor(await topOf(tier)) - top;
      await scroller(page).evaluate((el, y) => void (el.scrollTop += y), by);
      await waitForNoHeader(page);
      await waitForScrollEnd(page);
      for (const [option, ready] of [
        ["마스터+", page.getByText("해당 조건에 통계 데이터가 없어요")],
        ["신화+", page.getByText("통계를 불러오지 못했어요")],
        ["트로피 1,000+", rows(page).first()],
      ] as const) {
        const before = await topOf(tier);
        await pick(page, "티어 구간", option);
        await expect(ready).toBeVisible();
        await waitForScrollEnd(page);
        const after = await topOf(tier);
        const what = `${top} · ${option}: ${before} → ${after}`;
        expect(Math.abs(after - before), what).toBeLessThan(shrunk + 0.5);
        // 화면 밖으로 나가지도, 도로 나온 헤더에 가리지도 않는다
        expect(after, what).toBeGreaterThanOrEqual((await topOf(shown(page, "header"))) + 48);
      }
    }
  });
}

test("내리면 표 머리가 붙고 켜진 메뉴를 누르면 목록이다", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 780 });
  await page.goto("/events/15001330");
  await expect(rows(page).first()).toBeVisible();
  await withoutAnchor(page);
  const scrollBy = (by: number) => scroller(page).evaluate((el, y) => void (el.scrollTop += y), by);
  const sticky = shown(page, "sticky");
  await scrollBy(await topOf(sort(page, "티어")));
  await waitForNoHeader(page);
  await expect(sticky).not.toBeInViewport();
  await scrollBy(1);
  await expect.poll(() => topOf(sticky)).toBe(0);
  await scrollBy(800);
  await waitForScrollEnd(page);
  // 붙은 사본으로 정렬해도 자리는 그대로다
  const y = await scroller(page).evaluate((el) => el.scrollTop);
  await sticky.getByRole("button", { name: "승률 정렬", includeHidden: true }).click();
  await expect(sort(page, "승률")).toHaveAccessibleName("승률 정렬, 내림차순");
  expect(await scroller(page).evaluate((el) => el.scrollTop)).toBe(y);
  // 올리면 나온 헤더 아래에 선다
  await scrollBy(-20);
  await expect.poll(() => topOf(sticky)).toBe(48);
  await page.getByRole("link", { name: "이벤트", exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(live(page)).toHaveCount(13);
  // 목록에서 뒤로 가면 상세가 아니라 홈이다
  await page.goBack();
  await expect(shown(page, "home-hero")).toBeVisible();
});
