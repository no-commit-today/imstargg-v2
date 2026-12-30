import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { hold, pick, select, waitForScrollEnd, withoutAnchor } from "../support/screen";

/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const scroller = (page: Page) => page.getByTestId("scroll").filter({ visible: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
/** 표의 줄. 첫 줄은 티어가 가장 높은 선더 프로그다. */
const rows = (page: Page) => page.getByRole("link", { name: /, 티어 ., 승률 / }).filter({ visible: true });
const row = (page: Page, name: string) => page.getByRole("link", { name: new RegExp(`^${name}, .*티어 `) }).filter({ visible: true });
const field = (page: Page) => page.getByRole("searchbox", { name: "브롤러 이름 검색" });
/** 내용 안의 정렬 단추. 붙은 사본은 목록 밖에 있다. */
const sort = (page: Page, column: string) => scroller(page).getByRole("button", { name: new RegExp(`^${column} 정렬`) });
const sticky = (page: Page) => page.getByTestId("sticky").filter({ visible: true });
const topOf = async (one: Locator) => (await one.boundingBox())!.y;
/** 헤더가 다 숨을 때까지 기다린다. */
const waitForNoHeader = (page: Page) => expect.poll(() => topOf(page.getByTestId("header").filter({ visible: true }))).toBe(-48);

async function open(page: Page, scale = 1) {
  await page.goto(`/brawlers?font-scale=${scale}`);
  await expect(rows(page).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test("거르기 줄 · 이름 칸 · 전투 수 · 표 머리가 시안의 자리에 서고 값이 와도 움직이지 않는다", async ({ page }) => {
  const [answerPatches, answerStats] = [await hold(page, "**/statistics/patches"), await hold(page, "**/statistics/brawler/result?**")];
  await page.goto("/brawlers");
  const waiting = page.getByTestId("loading-brawlers").locator("> *").first();
  await expect(waiting).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  /** 거르기 줄의 끝에 선 것: 패치의 덩어리나 셀렉트. */
  const patch = select(page, "역할").locator("xpath=following-sibling::*[last()]");
  const places = async (first: Locator) => ({
    tops: await Promise.all([select(page, "티어 구간"), page.getByTestId("name-line"), page.getByTestId("stats-line"), sort(page, "티어"), first].map(topOf)),
    lefts: await Promise.all([select(page, "티어 구간"), select(page, "역할"), patch].map(async (one) => (await one.boundingBox())!.x)),
    row: await first.boundingBox(),
  });
  // 시안에는 상태 줄 띠 40 이 있고 미리보기에는 없다
  const SPOTS = { tops: [64, 112, 168, 196, 240], lefts: [16, expect.closeTo(176.4, 1), expect.closeTo(248.6, 1)], row: { x: 16, y: 240, width: 380, height: 48 } };
  expect(await places(waiting), "패치를 받기 전").toEqual(SPOTS);
  answerPatches();
  await expect(select(page, "패치")).toBeVisible();
  expect(await places(waiting), "통계를 받기 전").toEqual(SPOTS);
  answerStats();
  await expect(rows(page).first()).toBeVisible();
  expect(await places(rows(page).first()), "다 받은 뒤").toEqual(SPOTS);
});

test("목록 → 상세 → 뒤로 오면 거르기 · 펼친 줄 · 자리가 그대로다", async ({ page }) => {
  // 이름으로 거른 줄도 붙잡은 자리를 지나 더 밀린다
  await page.setViewportSize({ width: 412, height: 640 });
  await open(page);
  /** 이 줄을 화면의 가운데로 민 뒤 상세에 다녀온다. */
  const visit = async (name: string) => {
    await row(page, name).evaluate((el) => el.scrollIntoView({ block: "center" }));
    await waitForNoHeader(page);
    await waitForScrollEnd(page);
    const places = async () => ({ row: await row(page, name).boundingBox(), sticky: await topOf(sticky(page)) });
    const before = await places();
    await row(page, name).click();
    await expect(page).toHaveURL(/\/brawlers\/\d+$/);
    await expect(page.getByRole("heading", { name, exact: true }).filter({ visible: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/brawlers\?/);
    expect(await places(), name).toEqual(before);
  };
  await pick(page, "티어 구간", "마스터+");
  await pick(page, "패치", "11월 3일 패치");
  await pick(page, "역할", "대미지 딜러");
  await sort(page, "승률").click();
  await button(page, "콜트 더 보기").click();
  await visit("콜트");
  await expect(select(page, "티어 구간")).toHaveAccessibleName("티어 구간, 마스터+");
  await expect(select(page, "패치")).toHaveAccessibleName("패치, 11월 3일 패치");
  await expect(select(page, "역할")).toHaveAccessibleName("역할, 대미지 딜러");
  await expect(sort(page, "승률")).toHaveAccessibleName("승률 정렬, 내림차순");
  await expect(button(page, "콜트 더 보기")).toHaveAttribute("aria-expanded", "true");

  await pick(page, "역할", "전체 역할");
  await field(page).fill("리");
  await expect(rows(page)).toHaveCount(14);
  await visit("노리");
  await expect(field(page)).toHaveValue("리");
  await expect(rows(page)).toHaveCount(14);
});

test("줄을 두 번 이어 눌러도 상세는 한 장이다", async ({ page }) => {
  await open(page);
  // 새 화면이 뜨기 전에 두 번째 손가락이 닿는다
  await rows(page).first().evaluate((el: HTMLElement) => {
    el.click();
    el.click();
  });
  await expect(page.getByRole("heading", { name: "선더 프로그", exact: true }).filter({ visible: true })).toBeVisible();
  await page.goBack();
  await expect(rows(page).first()).toBeVisible();
  await expect(page).toHaveURL(/\/brawlers\?/);
});

test("'전체 역할' 로 돌아가면 줄이 돌아온다", async ({ page }) => {
  // 끝의 역할을 고르면 뜬 목록이 끝으로 밀려 첫 줄이 가려지는 높이다
  await page.setViewportSize({ width: 360, height: 480 });
  await open(page);
  const before = await rows(page).first().getAttribute("aria-label");
  await pick(page, "역할", "서포터");
  await expect(select(page, "역할")).toHaveText("서포터");
  await expect(row(page, "그레이")).toBeVisible();
  await expect(rows(page)).toHaveCount(11);
  await pick(page, "역할", "전체 역할");
  await expect(select(page, "역할")).toHaveText("역할");
  await expect(rows(page).first()).toHaveAttribute("aria-label", before!);
  await expect(rows(page).nth(11)).toBeAttached();
});

test("내리면 머리줄이 붙고, 켜진 메뉴를 다시 누르면 맨 위다", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 780 });
  await open(page);
  const scrollBy = (by: number) => scroller(page).evaluate((el, y) => void (el.scrollTop += y), by);
  const first = await topOf(sort(page, "티어"));
  await scrollBy(first);
  await waitForNoHeader(page);
  await expect(sticky(page)).not.toBeInViewport();
  await scrollBy(1);
  await expect.poll(() => topOf(sticky(page))).toBe(0);
  await scrollBy(1200);
  // 이어서 올리면 한 번에 내린 것으로 합쳐져 헤더가 나오지 않는다
  await waitForScrollEnd(page);
  // 올리면 나온 헤더 아래에 선다
  await scrollBy(-20);
  await expect.poll(() => topOf(sticky(page))).toBe(48);
  // 붙은 사본으로도 정렬한다. 읽기 도구에는 하나로만 보인다
  const y = await scroller(page).evaluate((el) => el.scrollTop);
  await sticky(page).getByRole("button", { name: "픽률 정렬", includeHidden: true }).click();
  await expect(sort(page, "픽률")).toHaveAccessibleName("픽률 정렬, 내림차순");
  expect(await scroller(page).evaluate((el) => el.scrollTop)).toBe(y);
  await page.getByRole("link", { name: "브롤러", exact: true }).filter({ visible: true }).click();
  await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBe(0);
  await expect(sticky(page)).not.toBeInViewport();
  await expect(rows(page).first()).toHaveAccessibleName(/^모티스, /);
});

test("내린 채 구간과 역할을 바꿔 줄이 줄어도 누른 셀렉트가 제자리다", async ({ page }) => {
  await page.route("**/statistics/brawler/result?**", (route) => {
    const range = new URL(route.request().url()).searchParams.get("tierRange");
    if (range === "RANKED_MASTERS_PLUS") return route.fulfill({ json: { totalBattleCount: 0, items: [] } });
    return range === "RANKED_MYTHIC_PLUS" ? route.fulfill({ status: 400 }) : route.fallback();
  });
  await open(page);
  await withoutAnchor(page);
  // 셀렉트가 화면의 위 끝에 거의 닿을 때까지 내린다
  await scroller(page).evaluate((el) => void (el.scrollTop = 56));
  await waitForNoHeader(page);
  await waitForScrollEnd(page);
  for (const [label, option, ready] of [
    ["티어 구간", "마스터+", page.getByText("해당 조건에 통계 데이터가 없어요")],
    ["티어 구간", "신화+", page.getByText("통계를 불러오지 못했어요")],
    ["티어 구간", "트로피 1,000+", rows(page).first()],
    // 열한 줄은 한 화면보다 짧다
    ["역할", "서포터", row(page, "그레이")],
  ] as const) {
    await pick(page, label, option);
    await expect(ready).toBeVisible();
    await waitForScrollEnd(page);
    expect(await topOf(select(page, label)), option).toBe(8);
  }
});

test("적는 칸이 위쪽에 있다: 360 × 640", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page);
  // 칸의 줄은 위 끝에서 8 이다. 거르기 줄의 끝이 비치지 않는다. 상태 줄 띠는 미리보기에 없다
  const isKept = async () => {
    await expect.poll(() => topOf(page.getByTestId("name-line"))).toBeCloseTo(8, 0);
    const bar = (await select(page, "티어 구간").locator("> *").first().boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(0.5);
  };
  await field(page).click();
  await isKept();
  await expect(field(page)).toBeFocused();
  await waitForNoHeader(page);
  await page.keyboard.insertText("없는이름");
  await expect(page.getByText("‘없는이름’과 일치하는 브롤러가 없어요")).toBeVisible();
  await isKept();
  // 문구와 버튼이 자판이 덮는 아래쪽 300 위에 있다
  const clear = (await button(page, "검색어 지우기").boundingBox())!;
  expect(clear.y + clear.height).toBeLessThanOrEqual(340);
  await button(page, "검색어 지우기").click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("");
  await expect(rows(page).first()).toBeVisible();
  await isKept();
  await field(page).blur();
  await scroller(page).evaluate((el) => void (el.scrollTop = 0));
  await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBe(0);
  await expect.poll(() => topOf(page.getByTestId("name-line"))).toBe(112);
});

for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
  test(`펼친 줄은 상대가 와도 높이가 그대로다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
    await page.setViewportSize({ width, height: 915 });
    await open(page, scale);
    const answer = await hold(page, "**/enemy/result?**");
    await button(page, "빈스 더 보기").click();
    const detail = page.getByTestId("row-detail");
    await expect(detail.locator('[aria-busy="true"]')).toBeVisible();
    const places = async () => [(await detail.boundingBox())!.height, await topOf(row(page, "루"))];
    const before = await places();
    answer();
    await expect(detail.getByRole("link")).toHaveCount(3);
    expect(await places()).toEqual(before);
  });
}

test("보는 중에 접어도 이름 · 펼친 줄이 남고 픽률의 자리만 바뀐다", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 1280 });
  await open(page, 1.3);
  await withoutAnchor(page);
  await sort(page, "픽률").click();
  await field(page).fill("콜");
  await button(page, "콜트 더 보기").click();
  const detail = page.getByTestId("row-detail");
  await expect(detail.getByRole("link")).toHaveCount(3);
  const names = () => rows(page).evaluateAll((all) => all.map((one) => one.getAttribute("aria-label")!.split(", ")[0]));
  /** 적은 이름과 펼친 줄, 이름 칸에서 표 머리까지. */
  const look = async () => ({
    name: await field(page).inputValue(),
    open: await button(page, "콜트 더 보기").getAttribute("aria-expanded"),
    head: (await topOf(sort(page, "티어"))) - (await topOf(page.getByTestId("name-line"))),
  });
  const nameTop = () => topOf(page.getByTestId("name-line"));
  const wide = await look();
  expect(wide).toMatchObject({ name: "콜", open: "true" });
  const top = await nameTop();
  expect(await names()).toEqual(["콜트", "콜레트"]);
  await expect(sort(page, "픽률")).toHaveAccessibleName("픽률 정렬, 내림차순");
  await expect(detail.getByText("픽률", { exact: true })).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 780 });
  // 열이 없어진 정렬은 티어로 보인다
  await expect(sort(page, "픽률")).toHaveCount(0);
  await expect(sort(page, "티어")).toHaveAccessibleName("티어 정렬, 내림차순");
  expect(await names()).toEqual(["콜레트", "콜트"]);
  await expect(detail.getByText("픽률", { exact: true })).toBeVisible();
  await expect(detail).toContainText(/^픽률23\.0%/);
  expect(await look()).toEqual(wide);
  expect(await nameTop()).toBe(top);

  await page.setViewportSize({ width: 800, height: 1280 });
  await expect(sort(page, "픽률")).toHaveAccessibleName("픽률 정렬, 내림차순");
  await expect(detail.getByText("픽률", { exact: true })).toHaveCount(0);
  expect(await names()).toEqual(["콜트", "콜레트"]);
  expect(await look()).toEqual(wide);
});
