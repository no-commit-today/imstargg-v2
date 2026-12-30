import type { Page } from "@playwright/test";
import { expect } from "./e2e";

/** 지금 화면의 셀렉트. 아래에 깔린 화면의 것은 가려져 있다. */
export const select = (page: Page, label: string) => page.getByRole("combobox", { name: new RegExp(`^${label}, `) }).filter({ visible: true });

/** 셀렉트에서 고르고, 뜬 목록이 닫힐 때까지 기다린다. */
export async function pick(page: Page, label: string, option: string): Promise<void> {
  await select(page, label).click();
  await page.getByRole("radio", { name: option, exact: true }).click();
  await expect(page.getByTestId("float")).toHaveCount(0);
  await expect(select(page, label)).toHaveAccessibleName(`${label}, ${option}`);
}

/** 콜트. 픽스처에서 아이템과 통계가 온전한 브롤러다. */
export const COLT_PATH = "/brawlers/16000001";

/** 브롤러 상세의 값이 다 올 때까지 기다린다. 콜트처럼 이벤트가 셋, 기어가 셋보다 많은 브롤러에 쓴다. */
export async function waitForBrawler(page: Page): Promise<void> {
  const shown = (name: RegExp) => page.getByRole("button", { name }).filter({ visible: true });
  await expect(shown(/^이벤트 \d+개 더 보기$/)).toBeVisible();
  await expect(shown(/^기어 \d+개 더 보기$/)).toBeVisible();
  await expect(page.getByRole("link", { name: /승률 .*, 전투 / }).filter({ visible: true })).toHaveCount(10);
  await expect(page.getByTestId("key-card").filter({ visible: true })).toHaveAttribute("aria-busy", "false");
}

/** 답을 붙든다. 돌려준 것을 부르면 놓아준다. */
export async function hold(page: Page, url: string | RegExp): Promise<() => void> {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route(url, async (route) => {
    await answered;
    await route.fallback();
  });
  return answer;
}

/** 미리보기는 밀기가 끝난 것을 100ms 뒤에 한 번 더 알린다. 그 전에 화면을 떠나면 가려진 화면의 자리를 0 으로 읽는다. */
export const waitForScrollEnd = (page: Page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 150)))));

/** 브라우저가 읽던 줄을 붙잡지 않게 한다. 기기는 위의 것이 바뀌면 그만큼 밀린다. */
export const withoutAnchor = (page: Page) => page.addStyleTag({ content: "* { overflow-anchor: none !important }" });
