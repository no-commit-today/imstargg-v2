import players from "@fixtures/players.json";
import tags from "@fixtures/tags.json";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { overflowing, touchTargets } from "../support/layout";
import { waitForScrollEnd } from "../support/screen";

const PATH = `/players/${encodeURIComponent(tags.playerOk)}/brawlers`;
const CLUB = players.content.find(({ tag }) => tag === tags.playerOk)!.club!.name;
/** 머리의 클럽 이름은 줄어도 된다. */
const withoutClub = (lines: string[]) => lines.filter((line) => line !== `말줄임 screen-head "${CLUB}"`);
const row = (page: Page, name: string) => page.getByRole("link", { name: new RegExp(`^${name}, `) });
const field = (page: Page) => page.getByRole("searchbox", { name: "브롤러 이름 검색" });
/** 접힌 역할 줄. */
const roleLine = (page: Page) => page.getByRole("button", { name: /^역할, / });
const topOf = async (one: ReturnType<typeof row>) => (await one.boundingBox())!.y;
const scroller = (page: Page) => page.getByTestId("scroll").filter({ visible: true });

/** 내용 안의 표 머리. 붙은 사본은 목록 밖에 있다. */
const tableHead = (page: Page) => scroller(page).getByRole("button", { name: /^전투 정렬/ });
/** 헤더가 다 숨을 때까지 기다린다. */
const waitForNoHeader = (page: Page) => expect.poll(() => topOf(page.getByTestId("header").filter({ visible: true }))).toBe(-48);

async function open(page: Page, scale = 1) {
  await page.goto(`${PATH}?font-scale=${scale}`);
  await page.evaluate(() => document.fonts.ready);
}
async function openRows(page: Page, scale = 1) {
  await open(page, scale);
  await expect(row(page, "모티스")).toBeVisible();
}

/** 탭의 아래 끝에서 거르기의 줄마다와 표 머리까지. */
async function places(page: Page, roles = roleLine(page)) {
  const { y, height } = (await page.getByRole("tablist").boundingBox())!;
  const parts = [page.getByRole("radiogroup", { name: "전투 유형" }), page.getByTestId("name-line"), roles, tableHead(page)];
  return Promise.all(parts.map(async (part) => (await topOf(part)) - y - height));
}

test("거르기 줄과 표 머리가 시안의 자리에 서고 통계가 와도 움직이지 않는다", async ({ page }) => {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/brawler/ranked?**", async (route) => {
    await answered;
    await route.fallback();
  });
  await open(page);
  const waiting = page.getByTestId("loading-role");
  await expect(waiting).toBeVisible();
  // 개수가 오면 탭이 높아질 수 있다
  await expect(page.getByRole("tab", { name: "브롤러 14/109" })).toBeVisible();
  const SPOTS = [16, 72, 128, 188];
  expect(await places(page, waiting)).toEqual(SPOTS);
  const first = page.getByTestId("loading-brawlers").locator("> *").first();
  const before = (await first.boundingBox())!;
  answer();
  await expect(row(page, "모티스")).toBeVisible();
  expect(await places(page)).toEqual(SPOTS);
  expect(await row(page, "모티스").boundingBox()).toEqual(before);
});

test("받는 동안에도 덩어리가 칸을 넘지 않는다", async ({ page }) => {
  await page.route("**/brawler/ranked?**", () => undefined);
  await page.setViewportSize({ width: 360, height: 915 });
  await open(page, 1.3);
  await expect(page.getByTestId("loading-brawlers")).toBeVisible();
  await expect(page.getByRole("tab", { name: "브롤러 14/109" })).toBeVisible();
  expect(withoutClub(await page.evaluate(overflowing))).toEqual([]);
});

test("이름을 이어 치는 동안 칸의 초점과 글이 남는다", async ({ page }) => {
  await openRows(page);
  await field(page).click();
  const typed = "바이런";
  for (let i = 1; i <= typed.length; i += 1) {
    await page.keyboard.insertText(typed[i - 1]!);
    await expect(field(page)).toHaveValue(typed.slice(0, i));
    await expect(field(page)).toBeFocused();
  }
  await expect(page.getByRole("link", { name: /, 파워 / })).toHaveCount(1);
  await expect(row(page, "바이런")).toBeInViewport();
});

for (const height of [780, 640]) {
  test(`맨 위에서 눌러도, 맞는 줄이 없는 이름을 쳐도 적는 칸이 화면의 위쪽 절반에 있고, 다 지우고 나가면 놓아준다: 360 × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height });
    await openRows(page);
    const contentHeight = () => scroller(page).evaluate((el) => el.scrollHeight);
    // 줄이 없어 내용이 짧다
    await roleLine(page).click();
    await page.getByRole("radio", { name: /^투척수, / }).click();
    await expect(page.getByRole("button", { name: "초기화" })).toBeVisible();
    await scroller(page).evaluate((el) => (el.scrollTop = 0));
    const short = await contentHeight();
    // 상태 줄 띠 아래 12 다. 미리보기에는 띠가 없다
    const isKept = () => expect.poll(() => topOf(page.getByTestId("name-line"))).toBeCloseTo(12, 0);
    await field(page).click();
    await isKept();
    await expect(field(page)).toBeFocused();
    await page.keyboard.insertText("없는이름");
    await expect(page.getByText("‘없는이름’과 일치하는 브롤러가 없어요")).toBeVisible();
    await isKept();
    // 헤더가 그 위를 덮지 않는다
    await waitForNoHeader(page);
    await field(page).blur();
    await isKept();
    await page.getByRole("button", { name: "지우기", exact: true }).click();
    await expect(field(page)).toBeFocused();
    await isKept();
    // 놓아도 높이가 그대로라 당겨지지 않고, 그 뒤로는 어디로든 밀린다
    await field(page).blur();
    await isKept();
    expect(await contentHeight()).toBe(short);
    await scroller(page).evaluate((el) => (el.scrollTop = 0));
    await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBe(0);
  });
}

test("역할을 펼치면 머리줄이 붙는 자리도 그만큼 내려간다", async ({ page }) => {
  // 표 머리를 지나 더 내려갈 수 있는 높이다
  await page.setViewportSize({ width: 412, height: 640 });
  await openRows(page);
  /** 내용의 이 자리까지 내렸을 때 붙은 사본이 화면에 있는가. */
  const isStuckAt = async (y: number) => {
    await scroller(page).evaluate((el, to) => (el.scrollTop = to), y);
    // 헤더가 앞에서 이미 숨었으면 사본이 옮겨 오기 전에 잰다
    await waitForScrollEnd(page);
    await waitForNoHeader(page);
    return (await page.getByTestId("sticky").boundingBox())!.y === 0;
  };
  /** 맨 위에서 잰 표 머리의 자리. 여기까지 내리면 화면의 위 끝에 닿는다. */
  const headTop = async () => {
    await scroller(page).evaluate((el) => (el.scrollTop = 0));
    await waitForScrollEnd(page);
    return topOf(tableHead(page));
  };
  const folded = await headTop();
  expect([await isStuckAt(folded - 1), await isStuckAt(folded + 1)]).toEqual([false, true]);
  await headTop();
  await roleLine(page).click();
  await expect(page.getByRole("radio", { name: /^서포터, / })).toBeVisible();
  expect(await headTop()).toBe(folded + 216);
  expect([await isStuckAt(folded + 215), await isStuckAt(folded + 217)]).toEqual([false, true]);
});

test("정보 창 밖을 누르면 창만 닫히고 뒤의 줄로 가지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 640 });
  await openRows(page);
  await page.getByRole("button", { name: "콜트 더 보기" }).click();
  await page.getByRole("button", { name: "콜트 빌드 정보" }).click();
  const dialog = page.getByTestId("dialog");
  await expect(dialog.getByText("6연발 리볼버")).toBeVisible();
  const box = (await dialog.boundingBox())!;
  // 창 바로 위에 줄이 놓이게 한다. 덮인 줄은 역할로 찾아지지 않는다
  const behind = scroller(page).locator('[aria-label^="모티스, "]');
  const at = box.y / 2;
  await scroller(page).evaluate((el, by) => (el.scrollTop += by), (await topOf(behind)) + 24 - at);
  expect(await topOf(behind)).toBeCloseTo(at - 24, 0);
  await page.mouse.click(box.x + box.width / 2, at);
  await expect(dialog).toBeHidden();
  expect(new URL(page.url()).pathname).toBe(PATH);
  await expect(page.getByRole("button", { name: "콜트 더 보기" })).toHaveAttribute("aria-expanded", "true");
});

for (const width of [360, 375, 412]) {
  for (const scale of [1, 1.15, 1.3]) {
    test(`역할 칸과 한 줄을 펼쳐도 줄어든 글 · 넘침이 없고 누르는 범위가 48 이상이다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
      // 한 번에 다 보이는 높이다
      await page.setViewportSize({ width, height: 2000 });
      // 도는 꺾쇠는 잴 때마다 상자가 다르다
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openRows(page, scale);
      await roleLine(page).click();
      await page.getByRole("button", { name: "콜트 더 보기" }).click();
      await expect(page.getByRole("button", { name: "콜트 빌드 정보" })).toBeVisible();
      await expect(page.getByRole("link", { name: /, 파워 / })).toHaveCount(14);
      expect(withoutClub(await page.evaluate(overflowing))).toEqual([]);
      const targets = await page.evaluate(touchTargets);
      expect(targets.length).toBeGreaterThan(40);
      expect(targets.filter((one) => one.width < 48 || one.height < 48)).toEqual([]);
    });
  }
}

for (const height of [915, 780]) {
  test(`배틀 탭에서 내린 채 처음 옮겨도 누른 탭이 제자리에 있다: 412 × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 412, height });
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/brawler/ranked?**", async (route) => {
      await answered;
      await route.fallback();
    });
    await page.goto(PATH.replace(/\/brawlers$/, ""));
    await expect(page.getByTestId("battle").first()).toBeVisible();
    const tab = page.getByRole("tab", { name: "브롤러 14/109" });
    await expect(tab).toBeVisible();
    await scroller(page).evaluate((el) => void (el.scrollTop = 300));
    // 올라가는 헤더가 탭을 덮고 있으면 Playwright 가 누르려고 화면을 민다
    await waitForNoHeader(page);
    const before = await topOf(tab);
    await tab.click();
    await expect(page.getByTestId("loading-brawlers")).toBeVisible();
    expect(await topOf(tab)).toBe(before);
    answer();
    await expect(row(page, "모티스")).toBeVisible();
    expect(await topOf(tab)).toBe(before);
  });
}
