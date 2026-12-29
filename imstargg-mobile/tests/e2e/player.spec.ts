import playerBattles from "@fixtures/player-battles.json";
import players from "@fixtures/players.json";
import tags from "@fixtures/tags.json";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { overflowing, overlapping } from "../support/layout";

const playerOf = (tag: string) => players.content.find((player) => player.tag === tag)!;
const nameOf = (tag: string) => playerOf(tag).name;
/** 좁으면 끝이 … 로 줄어도 되는 글: 맵 · 모드 · 플레이어 · 클럽의 이름. */
const NAMES = new Set([
  playerOf(tags.playerOk).club!.name,
  ...playerBattles.content.flatMap(({ event, teams }) => [event?.mapName.ko, event?.mode.name.ko, ...teams.flat().map(({ name }) => name)]),
]);
/** 지금 화면의 전투 줄. 아래에 깔린 화면의 것은 가려져 있다. */
const battles = (page: Page) => page.getByTestId("battle").filter({ visible: true });
/** 접힌 줄을 누르는 자리. 펼친 안쪽의 플레이어는 링크다. */
const rowButton = (page: Page, i: number) => battles(page).nth(i).getByRole("button");
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true }).filter({ visible: true });

async function open(page: Page, scale = 1) {
  await page.goto(`/players/${encodeURIComponent(tags.playerOk)}?font-scale=${scale}`);
  await expect(rowButton(page, 0)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
/** 이것이 놓인 카드의 위아래 끝. */
const cardOf = (one: Locator) =>
  one.evaluate((el) => {
    let card = el;
    while (getComputedStyle(card).borderTopLeftRadius !== "16px") card = card.parentElement!;
    const { top, bottom } = card.getBoundingClientRect();
    return { top, bottom };
  });

test("첫 줄은 x 24 · 폭 364 · 높이 64, 줄 사이는 4, 요약과 '최근 전투' 카드 사이는 16 이다", async ({ page }) => {
  await open(page);
  const [first, second] = [(await battles(page).nth(0).boundingBox())!, (await battles(page).nth(1).boundingBox())!];
  expect(first).toMatchObject({ x: 24, width: 364, height: 64 });
  expect(second.y - (first.y + first.height)).toBe(4);
  const [tabs, summary, list] = [(await page.getByRole("tablist").boundingBox())!, await cardOf(page.getByText("역할", { exact: true })), await cardOf(heading(page, "최근 전투"))];
  expect(summary.top - (tabs.y + tabs.height), "탭과 요약").toBe(16);
  expect(list.top - summary.bottom, "요약과 최근 전투").toBe(16);
  expect(first.y - list.top, "카드 머리").toBe(48);
  // 끝의 버튼과 모드별 승률까지 이어진다
  const more = page.getByRole("button", { name: "더 보기" });
  await more.click();
  const end = page.getByText("더 이상 기록이 없어요");
  await end.scrollIntoViewIfNeeded();
  await expect(battles(page)).toHaveCount(30);
  const last = (await battles(page).last().boundingBox())!;
  expect((await end.boundingBox())!.y - (last.y + last.height), "마지막 줄과 끝 글").toBe(12);
  const modes = (await page.getByRole("button", { name: "모드별 승률" }).boundingBox())!;
  const text = (await end.boundingBox())!;
  expect(modes.y - (text.y + text.height), "끝 글과 모드별 승률").toBe(32);
});

test("전투를 펼쳐 다른 플레이어로 갔다가 뒤로 오면 펼친 채다", async ({ page }) => {
  await open(page);
  await rowButton(page, 1).click();
  await rowButton(page, 0).click();
  const other = page.getByRole("link", { name: new RegExp(`^${nameOf(tags.pool01)}, `) }).filter({ visible: true }).first();
  await other.scrollIntoViewIfNeeded();
  const before = await other.boundingBox();
  await other.click();
  await expect(page).toHaveURL(new RegExp(`/players/${encodeURIComponent(tags.pool01)}`));
  await expect(heading(page, nameOf(tags.pool01))).toBeVisible();
  await expect(rowButton(page, 0)).toHaveAttribute("aria-expanded", "false");

  await page.goBack();
  await expect(heading(page, nameOf(tags.playerOk))).toBeAttached();
  for (const [i, expanded] of ["true", "true", "false"].entries()) await expect(rowButton(page, i)).toHaveAttribute("aria-expanded", expanded);
  // 내린 자리도 그대로다
  expect(await other.boundingBox()).toEqual(before);
});

for (const scale of [1, 1.3]) {
  test(`폭 360 에서 전투 셋을 펼쳐도 옆으로 넘치지 않는다: 글자 ${scale}배`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 915 });
    await open(page, scale);
    // 경쟁전 · 트로피전 · 솔로 쇼다운
    for (const i of [5, 1, 0]) await rowButton(page, i).click();
    await expect(page.getByTestId("battle-detail")).toHaveCount(3);
    const over = await page.evaluate(overflowing);
    expect(over.filter((line) => !NAMES.has(/^말줄임 .* "(.+)"$/.exec(line)?.[1]))).toEqual([]);
    for (const i of [0, 1, 5]) expect(await battles(page).nth(i).evaluate(overlapping, '[data-testid="star-player"]')).toEqual([]);
  });
}
