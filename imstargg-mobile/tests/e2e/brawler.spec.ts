import type { Locator, Page } from "@playwright/test";
import { COLT_PATH, waitForBrawler } from "../support/brawlers";
import { expect, test } from "../support/e2e";
import { overflowing, touchTargets } from "../support/layout";
import { hold, pick, select, waitForScrollEnd, withoutAnchor } from "../support/screen";

/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const scroller = (page: Page) => page.getByTestId("scroll").filter({ visible: true });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true }).filter({ visible: true });
const section = (page: Page, key: "matchups" | "maps" | "build") => page.getByTestId(`section-${key}`).filter({ visible: true });
const sticky = (page: Page) => page.getByTestId("sticky").filter({ visible: true });
const topOf = async (one: Locator) => (await one.boundingBox())!.y;
const scrollTop = (page: Page) => scroller(page).evaluate((el) => el.scrollTop);
const scrollBy = (page: Page, by: number) => scroller(page).evaluate((el, y) => void (el.scrollTop += y), by);

/** 목차의 칸마다의 절과 그 제목. */
const CONTENTS = {
  "이기는 법": { key: "matchups", title: "이기는 법" },
  이벤트: { key: "maps", title: "잘 맞는 이벤트" },
  빌드: { key: "build", title: "빌드" },
} as const;
/** 누른 절이 서는 자리. 목차 44 의 아래 8 이다. 미리보기에는 상태 줄 띠가 없다. */
const LANDING = 52;
/** 목차의 칸을 누른다. 붙어 있으면 붙은 사본을 누른다. */
async function pressContents(page: Page, label: string) {
  const stuck = (await topOf(sticky(page))) >= 0;
  await (stuck ? sticky(page) : scroller(page)).getByRole("tab", { name: label, exact: true, includeHidden: true }).click();
}
/** 켜진 칸이 이것 하나인가. 붙은 사본도 같다. */
async function expectCurrent(page: Page, label: string) {
  for (const place of [scroller(page), sticky(page)]) await expect(place.locator('[role="tab"][aria-selected="true"]')).toHaveText(label);
}

async function open(page: Page, scale = 1) {
  await page.goto(`${COLT_PATH}?font-scale=${scale}`);
  await waitForBrawler(page);
  await page.evaluate(() => document.fonts.ready);
}

test("네 칸 모두 제목이 목차 아래 같은 자리에 선다", async ({ page }) => {
  await open(page);
  const header = page.getByTestId("header").filter({ visible: true });
  // 아래로도 위로도 옮기고, 헤더가 나와 있을 때도 누른다
  for (const label of ["이기는 법", "이벤트", "빌드", "이벤트", "이기는 법", "빌드", "이기는 법"] as const) {
    const { key, title } = CONTENTS[label];
    await pressContents(page, label);
    await expect.poll(() => topOf(section(page, key)), label).toBeCloseTo(LANDING, 0);
    await expectCurrent(page, label);
    // 헤더는 숨고, 붙은 목차는 제목을 덮지 않는다
    await expect.poll(() => topOf(header)).toBe(-48);
    expect(await topOf(sticky(page))).toBe(0);
    expect(await topOf(heading(page, title)), title).toBeGreaterThanOrEqual(LANDING);
  }
  await scrollBy(page, -30);
  await expect.poll(() => topOf(header)).toBe(0);
  await pressContents(page, "이벤트");
  await expect.poll(() => topOf(section(page, "maps"))).toBeCloseTo(LANDING, 0);
  await expect.poll(() => topOf(header)).toBe(-48);

  await pressContents(page, "개요");
  await expect.poll(() => scrollTop(page)).toBe(0);
  await expectCurrent(page, "개요");
  await expect.poll(() => topOf(header)).toBe(0);
  await expect(sticky(page)).not.toBeInViewport();
});

test("이름도 모르는 동안 누른 절은 값이 다 와도 목차 아래에 있고, 손으로 밀면 놓아준다", async ({ page }) => {
  const answer = await hold(page, "**/v1/**");
  await page.goto(COLT_PATH);
  await withoutAnchor(page);
  await expect(page.getByTestId("key-card").filter({ visible: true })).toHaveAttribute("aria-busy", "true");
  await pressContents(page, "빌드");
  await expectCurrent(page, "빌드");
  answer();
  await waitForBrawler(page);
  await expect.poll(() => topOf(section(page, "build"))).toBeCloseTo(LANDING, 0);
  await expectCurrent(page, "빌드");
  // 읽는 중에 위의 것이 길어져도 누른 절로 되돌아가지 않는다
  await scrollBy(page, 40);
  await expect.poll(() => topOf(section(page, "build"))).toBeCloseTo(LANDING - 40, 0);
  await waitForScrollEnd(page);
  const y = await scrollTop(page);
  await button(page, /^이벤트 \d+개 더 보기$/).evaluate((el: HTMLElement) => el.click());
  await expect.poll(() => topOf(section(page, "build"))).toBeGreaterThan(LANDING);
  await waitForScrollEnd(page);
  expect(await scrollTop(page)).toBe(y);
});

test("목록에서 와 읽는 중에 아이템을 받지 못해도 내려 둔 자리가 그대로고, 다시 받으면 빌드가 채워진다", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 640 });
  let isBroken = true;
  await page.route("**/v1/brawlers/16000001", (route) => (isBroken ? route.fulfill({ status: 500 }) : route.fallback()));
  const answer = await hold(page, "**/v1/brawlers/16000001");
  await page.goto("/brawlers");
  await page.getByRole("link", { name: /^콜트, / }).click();
  await expect(heading(page, "콜트")).toBeVisible();
  await withoutAnchor(page);
  await page.getByRole("radio", { name: "쉬운 상대" }).click();
  const card = heading(page, "콜트에게 쉬운 상대");
  await expect(card).toBeVisible();
  await expect(section(page, "matchups").getByRole("link")).toHaveCount(10);
  await scrollBy(page, (await topOf(card)) - 20);
  await waitForScrollEnd(page);
  const [y, top] = [await topOf(card), await scrollTop(page)];
  expect(y).toBeCloseTo(20, 0);

  answer();
  await expect(section(page, "build").getByText("통계를 불러오지 못했어요")).toBeVisible();
  await waitForScrollEnd(page);
  expect([await topOf(card), await scrollTop(page)]).toEqual([y, top]);

  isBroken = false;
  // 누르려고 화면을 밀지 않는다
  await section(page, "build").getByRole("button", { name: "다시 시도" }).evaluate((el: HTMLElement) => el.click());
  await expect(button(page, /^기어 \d+개 더 보기$/)).toBeVisible();
  await waitForScrollEnd(page);
  expect([await topOf(card), await scrollTop(page)]).toEqual([y, top]);
});

test("받는 중에 누른 절은 위의 카드가 짧아져도 목차 아래에 있다", async ({ page }) => {
  await page.route("**/brawler/event/result?**", (route) => route.fulfill({ json: { content: [] } }));
  const answer = await hold(page, /\/v1\/(statistics|events)\//);
  await page.goto(COLT_PATH);
  await withoutAnchor(page);
  await expect(heading(page, "콜트에게 어려운 상대")).toBeVisible();
  await pressContents(page, "빌드");
  await expect.poll(() => topOf(section(page, "build"))).toBeCloseTo(LANDING, 0);
  const { height } = (await section(page, "maps").boundingBox())!;
  answer();
  await expect(section(page, "maps").getByText("데이터가 부족해요")).toBeAttached();
  await expect(button(page, /^기어 \d+개 더 보기$/)).toBeVisible();
  expect((await section(page, "maps").boundingBox())!.height).toBeLessThan(height);
  await expect.poll(() => topOf(section(page, "build"))).toBeCloseTo(LANDING, 0);
  await expectCurrent(page, "빌드");
});

test("값이 와도 절이 움직이지 않는다", async ({ page }) => {
  const [answerPatches, answerStats] = [await hold(page, "**/statistics/patches"), await hold(page, /\/v1\/(statistics\/brawler|events)\//)];
  await page.goto(COLT_PATH);
  await expect(heading(page, "콜트에게 어려운 상대")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // 시안의 자리에서 상태 줄 띠 40 을 뺀 것이다. 이벤트의 더 보기 60 은 시안에 없다
  const SPOTS = { 머리: 64, "지표 카드": 172, 거르기: 278, 목차: 334, "이기는 법": 402, 이벤트: 1258, 빌드: 1578, 랭킹: 2458 };
  const places = async () => ({
    머리: await topOf(page.getByTestId("brawler-hero").filter({ visible: true })),
    "지표 카드": await topOf(page.getByTestId("key-card").filter({ visible: true })),
    거르기: await topOf(select(page, "티어 구간")),
    목차: await topOf(scroller(page).getByRole("tablist")),
    "이기는 법": await topOf(section(page, "matchups")),
    이벤트: await topOf(section(page, "maps")),
    빌드: await topOf(section(page, "build")),
    랭킹: await topOf(button(page, "콜트 랭킹 TOP 5")),
  });
  expect(await places(), "패치를 받기 전").toEqual(SPOTS);
  answerPatches();
  await expect(select(page, "패치")).toBeVisible();
  expect(await places(), "통계를 받기 전").toEqual(SPOTS);
  answerStats();
  await waitForBrawler(page);
  expect(await places(), "다 받은 뒤").toEqual(SPOTS);

  // 다른 구간을 받는 동안과 받은 뒤에도 그렇다
  const answerNext = await hold(page, "**/statistics/brawler/**");
  await pick(page, "티어 구간", "트로피 1,500+");
  await expect(page.getByTestId("key-card").filter({ visible: true })).toHaveAttribute("aria-busy", "true");
  expect(await places(), "다른 구간을 받는 동안").toEqual(SPOTS);
  answerNext();
  await expect(page.getByTestId("key-card").filter({ visible: true })).toHaveAttribute("aria-busy", "false");
  await expect(scroller(page).locator('[aria-busy="true"]')).toHaveCount(0);
  expect(await places(), "다른 구간을 받은 뒤").toEqual(SPOTS);
});

const LONGEST = { 다이너마이크: 16000009, "래리 & 로리": 16000077, "선더 프로그": 16000111, 코델리우스: 16000070, 스프라우트: 16000037 };
test("가장 긴 이름 다섯이 폭 360 에서 온전하다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const scale of [1, 1.3]) {
    for (const [name, id] of Object.entries(LONGEST)) {
      const where = `${name} · 글자 ${scale}배`;
      await page.goto(`/brawlers/${id}?font-scale=${scale}`);
      const title = heading(page, name);
      await expect(title, where).toBeVisible();
      expect((await page.evaluate(overflowing)).filter((line) => line.includes("brawler-hero") || line.includes("hero-meta")), where).toEqual([]);
      // 보이는 것은 글자 위에 겹친 그림이다
      const art = title.locator("xpath=following-sibling::*");
      await expect(art.locator("text").last(), where).toHaveText(name);
      const [drawn, box, info] = [(await art.locator("text").last().boundingBox())!, (await title.locator("..").boundingBox())!, (await button(page, `${name} 정보`).boundingBox())!];
      expect(drawn.x + drawn.width, where).toBeLessThanOrEqual(box.x + box.width);
      expect(box.x + box.width, where).toBeLessThanOrEqual(info.x);
    }
  }
});

test("상세 → 상대 → 뒤로 오면 구간 · 고른 칸 · 자리가 그대로다", async ({ page }) => {
  await open(page);
  await pick(page, "티어 구간", "마스터+");
  await pick(page, "패치", "11월 3일 패치");
  await page.getByRole("radio", { name: "쉬운 상대" }).click();
  await page.getByRole("radio", { name: "3인 조합" }).click();
  await expect(heading(page, "함께하면 좋은 3인 조합")).toBeVisible();
  // 목차를 누른 적이 있어도 손으로 민 자리로 돌아온다
  await pressContents(page, "이기는 법");
  await expect.poll(() => topOf(section(page, "matchups"))).toBeCloseTo(LANDING, 0);
  await scrollBy(page, 60);
  await waitForScrollEnd(page);
  const enemy = scroller(page).getByRole("link", { name: /, 승률 .*, 전투 / }).first();
  const name = (await enemy.getAttribute("aria-label"))!.split(", ")[0]!;
  const before = await enemy.boundingBox();
  await enemy.click();
  await expect(heading(page, name)).toBeVisible();
  // 이어 간 화면은 처음 모습이다
  await expect(select(page, "티어 구간")).toHaveAccessibleName("티어 구간, 트로피 1,000+");
  expect(await scrollTop(page)).toBe(0);
  const next = scroller(page).getByRole("link", { name: /, 승률 .*, 전투 / }).first();
  const other = (await next.getAttribute("aria-label"))!.split(", ")[0]!;
  await next.click();
  await expect(heading(page, other)).toBeVisible();

  await page.goBack();
  await expect(heading(page, name)).toBeVisible();
  await page.goBack();
  await expect(heading(page, "콜트에게 쉬운 상대")).toBeVisible();
  await expect(select(page, "티어 구간")).toHaveAccessibleName("티어 구간, 마스터+");
  await expect(select(page, "패치")).toHaveAccessibleName("패치, 11월 3일 패치");
  for (const picked of ["쉬운 상대", "3인 조합"]) await expect(page.getByRole("radio", { name: picked }).filter({ visible: true })).toHaveAttribute("aria-checked", "true");
  await expectCurrent(page, "이기는 법");
  expect(await enemy.boundingBox()).toEqual(before);
  expect(await topOf(sticky(page))).toBe(0);
});

test("보는 중에 접어도 읽던 절이 켜져 있다", async ({ page }) => {
  const [wide, narrow] = [{ width: 800, height: 1280 }, { width: 360, height: 780 }];
  await page.setViewportSize(wide);
  await open(page, 1.3);
  await withoutAnchor(page);
  // 큰 화면은 끝에 닿아 누른 절이 아래에 서 있다. 접으면 목차 아래로 온다
  await pressContents(page, "빌드");
  await expectCurrent(page, "빌드");
  await expect.poll(() => topOf(section(page, "build"))).toBeGreaterThan(LANDING + 100);
  await page.setViewportSize(narrow);
  await expect.poll(() => topOf(section(page, "build"))).toBeCloseTo(LANDING, 0);
  await expectCurrent(page, "빌드");

  // 누른 뒤 손으로 밀어 다음 절까지 읽는다. 랭킹까지 펴 끝에 닿지 않게 한다
  await page.setViewportSize(wide);
  await button(page, "콜트 랭킹 TOP 5").click();
  await expect(page.getByRole("link", { name: /^1위, / })).toBeAttached();
  await pressContents(page, "이기는 법");
  await expect.poll(() => topOf(section(page, "matchups"))).toBeCloseTo(LANDING, 0);
  await scrollBy(page, (await topOf(section(page, "maps"))) - 20);
  await expectCurrent(page, "이벤트");
  await waitForScrollEnd(page);
  await page.setViewportSize(narrow);
  await expect.poll(() => scroller(page).evaluate((el) => el.clientWidth)).toBe(narrow.width);
  await waitForScrollEnd(page);
  await expectCurrent(page, "이벤트");
  expect(await topOf(section(page, "maps"))).toBeCloseTo(20, 0);
});

for (const scale of [1, 1.3]) {
  test(`붙은 목차의 누르는 범위가 48 이상이다: 글자 ${scale}배`, async ({ page }) => {
    for (const width of [320, 360, 412]) {
      await page.setViewportSize({ width, height: 780 });
      await open(page, scale);
      await pressContents(page, "이벤트");
      const header = page.getByTestId("header").filter({ visible: true });
      await expect.poll(() => topOf(header)).toBe(-48);
      for (const top of [0, 48]) {
        // 올리면 나온 헤더 아래에 붙는다
        if (top) await scrollBy(page, -20);
        await expect.poll(() => topOf(sticky(page))).toBe(top);
        // 사본은 읽히지 않게 가려 두어 재지 않으므로 재는 동안만 푼다
        await sticky(page).evaluate((el) => el.removeAttribute("aria-hidden"));
        const targets = await page.evaluate(touchTargets);
        await sticky(page).evaluate((el) => el.setAttribute("aria-hidden", "true"));
        // 헤더의 메뉴에도 같은 이름이 있어 붙은 자리보다 아래에 닿는 것만 본다
        const names = ["개요", ...Object.keys(CONTENTS)];
        const stuck = targets.filter((one) => names.includes(one.name) && one.bottom > top);
        expect(stuck.map((one) => one.name), `폭 ${width} · ${top}`).toEqual(names);
        for (const one of stuck) {
          expect.soft(one.width, `폭 ${width} · ${top} · ${one.name}`).toBeGreaterThanOrEqual(48);
          // 위로 넓힌 것은 띠나 헤더가 덮는다
          expect.soft(one.bottom - Math.max(one.top, top), `폭 ${width} · ${top} · ${one.name}`).toBeGreaterThanOrEqual(48);
        }
      }
    }
  });
}
