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

/** 보이는 그림이 모두 놓이고 받아지기를 기다린다. 미리보기의 그림은 칸이 선 다음 그림에서야 들어온다. */
export const waitForImages = (page: Page) =>
  expect
    .poll(() =>
      page
        .locator("[data-expoimage]")
        .filter({ visible: true })
        .evaluateAll((all) => all.filter((one) => ![...one.querySelectorAll("img")].some(({ complete, naturalWidth }) => complete && naturalWidth > 0)).length),
    )
    .toBe(0);

/** 브라우저가 읽던 줄을 붙잡지 않게 한다. 기기는 위의 것이 바뀌면 그만큼 밀린다. */
export const withoutAnchor = (page: Page) => page.addStyleTag({ content: "* { overflow-anchor: none !important }" });
