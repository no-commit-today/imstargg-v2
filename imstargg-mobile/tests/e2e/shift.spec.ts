import tags from "@fixtures/tags.json";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";

/** 지금 화면의 스크롤. 아래에 깔린 홈의 것은 가려져 있다. */
const scroller = (page: Page) => page.getByTestId("scroll").filter({ visible: true });
const topOf = async (one: Locator) => (await one.boundingBox())!.y;

/** 답을 붙든 채 열어 자리를 재고, 놓아준 뒤 다시 잰다. 어긋남은 0.5 까지 봐준다. */
async function expectStill(page: Page, { path, width, scale, ready, places }: { path: string; width: number; scale: number; ready: () => Promise<unknown>; places: () => Promise<Record<string, number>> }) {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/v1/**", async (route) => {
    await answered;
    await route.fallback();
  });
  await page.setViewportSize({ width, height: 915 });
  await page.goto(`${path}?font-scale=${scale}`);
  await page.evaluate(() => document.fonts.ready);
  // 덩어리는 300ms 뒤에 칠해진다. 사람이 보는 모습에서 잰다
  await page.waitForTimeout(400);
  const before = await places();
  answer();
  await ready();
  expect(await places()).toEqual(Object.fromEntries(Object.entries(before).map(([name, value]) => [name, expect.closeTo(value, 0)])));
}

// 360 · 1.3배는 경쟁전의 점수와 상위 % 가 두 줄로 꺾여 뺀다
for (const [width, scale] of [[360, 1], [412, 1], [412, 1.3]] as const) {
  test(`배틀 탭은 값이 와도 아래가 밀리지 않는다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
    const tabs = page.getByRole("tablist");
    const rows = page.getByTestId("battle").or(page.getByTestId("loading-battles").locator("> *"));
    /** 탭 다음의 첫 카드. */
    const summaryTop = () =>
      scroller(page).evaluate((list) => {
        const { bottom } = list.querySelector('[role="tablist"]')!.getBoundingClientRect();
        const cards = [...list.querySelectorAll("*")].filter((el) => getComputedStyle(el).borderTopLeftRadius === "16px");
        return cards.map((card) => card.getBoundingClientRect().top).find((top) => top >= bottom)!;
      });
    await expectStill(page, {
      path: `/players/${encodeURIComponent(tags.playerOk)}`,
      width,
      scale,
      ready: async () => {
        await expect(page.getByTestId("battle").first()).toBeVisible();
        await expect(page.getByRole("tab", { name: "브롤러 14/109" })).toBeVisible();
        await expect(page.getByText(/^상위 /)).toHaveCount(2);
        await expect(page.getByText("최근 업데이트: 방금 전")).toBeVisible();
      },
      places: async () => ({
        탭: await topOf(tabs),
        "요약 카드": await summaryTop(),
        "최근 전투": await topOf(page.getByRole("heading", { name: "최근 전투" })),
        "첫 줄": await topOf(rows.first()),
        // 기다리는 줄의 높이도 같다
        "둘째 줄": await topOf(rows.nth(1)),
      }),
    });
  });
}

for (const width of [360, 412]) {
  for (const scale of [1, 1.3]) {
    test(`클럽은 값이 와도 아래가 밀리지 않는다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
      const members = page.getByRole("link", { name: /, 트로피 [\d,]+$/ });
      // 기다리는 줄은 머리 다음에 온다
      const rows = members.or(scroller(page).locator('[aria-busy="true"]').last().locator("> *"));
      await expectStill(page, {
        path: `/clubs/${encodeURIComponent(tags.clubOk)}`,
        width,
        scale,
        ready: async () => {
          await expect(members.first()).toBeVisible();
          await expect(page.getByText("최근 업데이트: 방금 전")).toBeVisible();
        },
        places: async () => ({
          "머리의 높이": (await page.getByTestId("screen-head").filter({ visible: true }).boundingBox())!.height,
          "보기 전환": await topOf(page.getByRole("radiogroup", { name: "보기 전환" })),
          제목: await topOf(page.getByRole("heading", { name: "멤버", exact: true })),
          "표 머리": await topOf(page.getByRole("button", { name: "역할 정렬" })),
          "첫 줄": await topOf(rows.first()),
        }),
      });
    });
  }
}
