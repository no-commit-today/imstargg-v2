import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * 지표 설명(디자인 시스템 README MetricDescription): 물음표에 마우스 · 손가락이 닿고, 설명이 화면 안에 뜬다.
 * 표 머리의 물음표는 다음 열과의 사이에 걸려 있어, 다음 머리 칸이 덮으면 닿지 않는다(2026-12-24 시안에서 있던 일). 눌러도 정렬되지 않는다.
 */

const EVENT = "/events/15001330"; // 브롤볼 · 인기 급증
const BRAWLER = "/brawlers/16000001"; // 콜트
const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../../../shared/tests/fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const PLAYER = `/players/${encodeURIComponent(TAGS.playerOk)}`;

async function open(page: Page, target: string, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(target);
  await page.waitForFunction(() => Array.from(document.querySelectorAll(".isg-metric-btn")).some((b) => Object.keys(b).some((k) => k.startsWith("__reactProps"))));
}

const marks = (page: Page) => page.locator(".isg-metric-btn").filter({ visible: true });
/** 떠 있는 상자. 안의 role=tooltip 은 화면 밖의 사본이다. */
const box = (page: Page) => page.locator(".isg-metric-desc");

/** 상자 하나가 화면 안에 떠 있다. */
async function expectInside(page: Page) {
  await expect(box(page)).toHaveCount(1);
  const at = (await box(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(at.x).toBeGreaterThanOrEqual(8);
  expect(at.x + at.width).toBeLessThanOrEqual(width - 8);
  expect(at.y).toBeGreaterThanOrEqual(0);
  expect(at.y + at.height).toBeLessThanOrEqual(height);
}

/** 정렬 버튼의 이름 끝과 그 열 숫자의 끝이 같은 선이다(물음표가 숫자를 밀지 않는다). */
const headerOffset = (th: Locator) =>
  th.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector(".isg-table__sort")!.firstChild!);
    const cell = el.closest("table")!.querySelector(`tbody tr td:nth-child(${(el as HTMLTableCellElement).cellIndex + 1})`)!;
    const value = document.createRange();
    value.selectNodeContents(cell);
    return Math.round(range.getBoundingClientRect().right - value.getBoundingClientRect().right);
  });

for (const [target, width, names] of [
  [EVENT, 1440, ["픽률 설명", "전체 대비 설명"]],
  [EVENT, 744, ["픽률 설명", "전체 대비 설명"]],
  ["/brawlers", 1440, ["픽률 설명", "스타플레이어 설명"]],
  ["/brawlers", 744, ["픽률 설명", "스타플레이어 설명"]],
  ["/brawlers?tier=RANKED_MASTERS_PLUS", 744, ["픽률 설명", "밴률 설명", "스타플레이어 설명"]],
  [BRAWLER, 1440, ["픽률 설명", "승률 설명", "승률 설명", "조합 승률 설명", "조합 승률 설명", "전체 대비 설명", "보유율 설명"]],
  [BRAWLER, 390, ["픽률 설명", "승률 설명", "조합 승률 설명", "보유율 설명"]],
  [`${PLAYER}/brawlers`, 744, null],
] as const) {
  test(`${target} ${width}px: 물음표마다 마우스가 닿고 설명이 화면 안에 뜬다`, async ({ page }) => {
    await open(page, target, width);
    const labels = () => marks(page).evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    // 플레이어의 '상위 N%' 는 값이 이름에 들어 있다: 머리의 둘과 표의 하나.
    if (names) await expect.poll(labels).toEqual(names);
    else await expect.poll(labels).toEqual([expect.stringMatching(/^상위 [\d.]+% 설명$/), expect.stringMatching(/^상위 [\d.]+% 설명$/), "트로피 상위 설명"]);
    for (const mark of await marks(page).all()) {
      await mark.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await mark.hover();
      await expectInside(page);
      // 상자 위로 옮겨 읽을 수 있게, 물음표를 나간 뒤 한 번 더 움직였을 때 닫힌다: 손처럼 이어서 움직인다.
      await page.mouse.move(2, 2, { steps: 5 });
      await expect(box(page)).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("표 머리: 이름은 숫자와 같은 선에 있고, 물음표를 눌러도 정렬되지 않는다. 다른 곳을 누르면 닫힌다", async ({ page }) => {
  await open(page, EVENT, 1440);
  const th = page.getByRole("columnheader", { name: "전체 대비" });
  expect(Math.abs(await headerOffset(th))).toBeLessThanOrEqual(1);
  expect(Math.abs(await headerOffset(page.getByRole("columnheader", { name: "전투" })))).toBeLessThanOrEqual(1);
  await th.getByRole("button", { name: "전체 대비 설명" }).click();
  await expect(box(page)).toContainText("모든 이벤트에서의 승률과 견준 차이예요");
  await expect(th).not.toHaveAttribute("aria-sort");
  await page.mouse.click(5, 5);
  await expect(box(page)).toHaveCount(0);
});

test("휴대폰: 목록 표 머리에는 없고, 펼친 행과 플레이어 머리의 물음표를 누르면 뜬다", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await open(page, EVENT, 390);
  await expect(marks(page)).toHaveCount(0);
  await page.getByRole("button", { name: /더 보기$/ }).first().tap();
  await expect(marks(page)).toHaveCount(1);
  const mark = marks(page).first();
  const size = (await mark.boundingBox())!;
  expect([Math.round(size.width), Math.round(size.height)]).toEqual([44, 44]);
  await mark.tap();
  await expect(box(page)).toContainText("모든 이벤트에서의 승률과 견준 차이예요");
  await expectInside(page);

  await open(page, PLAYER, 390);
  for (const [i, text] of ["트로피가 위에서", "경쟁전 점수가 위에서"].entries()) {
    await marks(page).nth(i).tap();
    await expect(box(page)).toContainText(text);
    await expectInside(page);
  }
  await context.close();
});
