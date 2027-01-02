import type { Page } from "@playwright/test";
import { expect } from "./e2e";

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
