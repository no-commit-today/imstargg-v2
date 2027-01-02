import patches from "@fixtures/statistics/patches.json";
import tags from "@fixtures/tags.json";
import type { Locator, Page } from "@playwright/test";
import { COLT_PATH, waitForBrawler } from "../support/brawlers";
import { expect, test } from "../support/e2e";
import { hold, select } from "../support/screen";

/** 지금 화면의 스크롤. 아래에 깔린 홈의 것은 가려져 있다. */
const scroller = (page: Page) => page.getByTestId("scroll").filter({ visible: true });
const topOf = async (one: Locator) => (await one.boundingBox())!.y;

type Still = {
  path: string;
  width: number;
  scale: number;
  /** 붙들 답. 적지 않으면 모두다. */
  held?: RegExp;
  ready: () => Promise<unknown>;
  places: () => Promise<Record<string, number>>;
};
/** 답을 붙든 채 열어 자리를 재고, 놓아준 뒤 다시 잰다. 어긋남은 0.5 까지 봐준다. */
async function expectStill(page: Page, { path, width, scale, held = /\/v1\//, ready, places }: Still) {
  const answer = await hold(page, held);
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

for (const width of [360, 412]) {
  for (const scale of [1, 1.3]) {
    const where = `폭 ${width} · 글자 ${scale}배`;
    test(`브롤러 목록은 값이 와도 아래가 밀리지 않는다: ${where}`, async ({ page }) => {
      const loaded = page.getByRole("link", { name: /, 티어 ., 승률 / }).filter({ visible: true });
      const rows = loaded.or(page.getByTestId("loading-brawlers").locator("> *"));
      await expectStill(page, {
        path: "/brawlers",
        width,
        scale,
        ready: () => expect(loaded.first()).toBeVisible(),
        places: async () => ({
          "이름 칸": await topOf(page.getByTestId("name-line")),
          "전투 수": await topOf(page.getByTestId("stats-line")),
          "표 머리": await topOf(scroller(page).getByRole("button", { name: /^티어 정렬/ })),
          "첫 줄": await topOf(rows.first()),
          "둘째 줄": await topOf(rows.nth(1)),
        }),
      });
    });

    /** 지금 화면의 것. */
    const shown = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });
    const headPlaces = async (page: Page) => ({
      "지표 카드": await topOf(shown(page, "key-card")),
      거르기: await topOf(select(page, "티어 구간")),
      목차: await topOf(scroller(page).getByRole("tablist")),
    });
    test(`이름을 모른 채 연 브롤러 상세는 값이 와도 머리가 밀리지 않는다: ${where}`, async ({ page }) => {
      await expectStill(page, { path: COLT_PATH, width, scale, ready: () => waitForBrawler(page), places: () => headPlaces(page) });
    });
    test(`브롤러 상세는 통계가 와도 절과 줄이 밀리지 않는다: ${where}`, async ({ page }) => {
      // 기다리는 줄은 머리 다음에 온다
      const first = (loaded: RegExp, waiting: string) => page.getByRole("link", { name: loaded }).or(page.getByTestId(waiting).first().locator("> *").nth(1)).first();
      await expectStill(page, {
        path: COLT_PATH,
        width,
        scale,
        held: /\/v1\/(statistics|events)\//,
        ready: () => waitForBrawler(page),
        places: async () => ({
          ...(await headPlaces(page)),
          "이기는 법": await topOf(page.getByTestId("section-matchups")),
          "상대의 첫 줄": await topOf(first(/, 승률 .*, 전투 /, "waiting-matchups")),
          이벤트: await topOf(page.getByTestId("section-maps")),
          "이벤트의 첫 줄": await topOf(first(/, 전체 대비 /, "waiting-events")),
          빌드: await topOf(page.getByTestId("section-build")),
          랭킹: await topOf(page.getByRole("button", { name: "콜트 랭킹 TOP 5" })),
        }),
      });
    });

    test(`이벤트 목록은 값이 와도 카드가 밀리지 않는다: ${where}`, async ({ page }) => {
      const loaded = page.getByRole("link", { name: / 남음$/ }).filter({ visible: true });
      // 둘째 묶음은 진행 중인 것이 아홉보다 많으면 내려간다
      const cards = loaded.or(scroller(page).locator('[aria-busy="true"]').first().locator("> *"));
      await expectStill(page, {
        path: "/events",
        width,
        scale,
        ready: () => expect(loaded).toHaveCount(13),
        places: async () => ({
          제목: await topOf(page.getByRole("heading", { name: "현재 진행 중" })),
          "첫 카드": await topOf(cards.first()),
          // 카드의 폭과 높이도 같다
          "아홉째 카드": await topOf(cards.nth(8)),
          "아홉째 카드의 왼쪽": (await cards.nth(8).boundingBox())!.x,
        }),
      });
    });

    for (const { type, id, column, line, waiting } of [
      { type: "결과형", id: 15000007, column: "티어", line: /, 티어 ., 승률 /, waiting: "loading-brawlers" },
      { type: "순위형", id: 15000959, column: "평균 순위", line: /, 평균 순위 [\d.]+위, /, waiting: "loading-ranks" },
    ]) {
      test(`${type} 이벤트는 통계가 와도 머리와 줄이 밀리지 않는다: ${where}`, async ({ page }) => {
        // 픽스처의 마지막 전투는 이레가 지나 시각이 날짜로 길어진다. 진행 중인 패치는 늘 방금이다
        const [latest, ...before] = patches.content;
        await page.route("**/statistics/patches", (route) => route.fulfill({ json: { content: [{ ...latest, lastBattleAt: new Date().toISOString() }, ...before] } }));
        const loaded = page.getByRole("link", { name: line }).filter({ visible: true });
        const rows = loaded.or(page.getByTestId(waiting).locator("> *"));
        await expectStill(page, {
          path: `/events/${id}`,
          width,
          scale,
          held: /\/v1\/statistics\//,
          ready: () => expect(loaded.first()).toBeVisible(),
          places: async () => ({
            "머리의 높이": (await shown(page, "map-hero").boundingBox())!.height,
            거르기: await topOf(select(page, "티어 구간")),
            "표 머리": await topOf(scroller(page).getByRole("button", { name: new RegExp(`^${column} 정렬`) })),
            "첫 줄": await topOf(rows.first()),
            "둘째 줄": await topOf(rows.nth(1)),
          }),
        });
      });
    }

    for (const [tab, path] of [["플레이어", "/rankings"], ["클럽", "/rankings/clubs"], ["브롤러별", "/rankings/brawlers"]] as const) {
      test(`${tab} 랭킹은 값이 와도 아래가 밀리지 않는다: ${where}`, async ({ page }) => {
        const loaded = page.getByRole("link", { name: /^\d+위, / }).filter({ visible: true });
        const rows = loaded.or(page.getByTestId("loading-rankings").locator("> *"));
        await expectStill(page, {
          path,
          width,
          scale,
          ready: () => expect(loaded.first()).toBeVisible(),
          places: async () => ({
            탭: await topOf(page.getByRole("tab", { name: tab, exact: true })),
            국가: await topOf(select(page, "국가")),
            "첫 줄": await topOf(rows.first()),
            "둘째 줄": await topOf(rows.nth(1)),
          }),
        });
      });
    }
  }
}
