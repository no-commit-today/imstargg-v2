import tags from "@fixtures/tags.json";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { expect, test } from "../support/e2e";
import { overflowing, touchTargets } from "../support/layout";

const OFFLINE = "인터넷에 연결되지 않았어요";
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** 지금 화면의 칸. 아래에 깔린 화면의 것은 가려져 있다. */
const field = (page: Page) => page.getByRole("searchbox", { name: "통합 검색" });
const panel = (page: Page) => page.getByTestId("search-panel").filter({ visible: true });
const scroll = (page: Page) => page.getByTestId("scroll").filter({ visible: true });
const resultUrl = (q: string, scale = 1) => `/search?q=${encodeURIComponent(q)}&font-scale=${scale}`;
/** 결과의 줄. 헤더의 메뉴는 빠진다. */
const rowsIn = (one: Locator) => one.getByRole("link").evaluateAll((rows) => rows.map((row) => row.getAttribute("aria-label")));

async function openResult(page: Page, q: string, scale?: number) {
  await page.goto(resultUrl(q, scale));
  await expect(panel(page)).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

test("검색을 열면 칸에 바로 초점이 가고, 결과를 볼 때와 상세에서 돌아왔을 때는 가지 않는다", async ({ page }) => {
  await page.goto("/");
  await link(page, "통합 검색").click();
  await expect(field(page)).toBeFocused();
  await page.keyboard.type("둘다");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(link(page, /^둘다있는여우, /)).toBeVisible();
  await expect(field(page)).toHaveValue("둘다");
  await expect(field(page)).not.toBeFocused();

  await link(page, /^둘다있는여우, /).click();
  await expect(page).toHaveURL(/\/players\//);
  await page.goBack();
  await expect(link(page, /^둘다있는여우, /)).toBeVisible();
  await expect(field(page)).not.toBeFocused();

  await page.goBack();
  await expect(panel(page).getByRole("heading", { name: "최근 검색" })).toBeVisible();
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).not.toBeFocused();
});

test("결과를 보다 글을 이어 쳐도 초점과 글이 끊기지 않는다", async ({ page }) => {
  await openResult(page, "다");
  await expect(link(page, /^다이너마이크, /)).toBeVisible();
  // 글보다 넓은 칸의 가운데를 누르면 글 끝에 선다
  await field(page).click();
  for (const text of ["다이", "다이너", "다이너마"]) {
    await page.keyboard.type(text.at(-1)!);
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue(text);
    await expect(panel(page).getByRole("link", { name: /^다이너마이크, / })).toBeVisible();
  }
  // 앞 글의 결과로 돌아와도 같은 칸이다
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("Backspace");
  await expect(panel(page)).toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("다");
});

test("'다' 는 다이너마이크 · 플라잉 판타지 · 둘다있는여우 · 둘다있는곳이 저마다 첫 줄이다", async ({ page }) => {
  await openResult(page, "다");
  await expect(link(page, /^둘다있는곳, /)).toBeAttached();
  const firsts = await scroll(page).evaluate((list) => {
    const [rows, firstRows] = [[...list.querySelectorAll('[role="heading"], [role="link"]')], [] as string[]];
    rows.forEach((one, i) => one.role === "heading" && firstRows.push(`${one.textContent}: ${rows[i + 1]?.ariaLabel?.split(",")[0]}`));
    return firstRows;
  });
  expect(firsts).toEqual(["브롤러: 다이너마이크", "이벤트: 플라잉 판타지", "플레이어: 둘다있는여우", "클럽: 둘다있는곳"]);
});

test("`tagNeither` 는 `#` 이 없어도 불러오기 둘이다", async ({ page }) => {
  for (const q of [tags.tagNeither, tags.tagNeither.slice(1)]) {
    await openResult(page, q);
    await expect(link(page, /불러오기$/)).toHaveCount(2);
    expect(await rowsIn(scroll(page))).toEqual([`${tags.tagNeither} 플레이어 불러오기`, `${tags.tagNeither} 클럽 불러오기`]);
  }
});

test("'은' 은 스무 줄 뒤에 더 보기가 있고 누르면 스물세 줄이다", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => request.url().includes("/v1/player/search") && asked.push(new URL(request.url()).searchParams.get("offset")!));
  await openResult(page, "은");
  const more = button(page, "더 보기");
  await expect(more).toBeAttached();
  const last = page.getByRole("link").filter({ visible: true }).last();
  // 끝까지 내려도 저절로 받지 않는다
  await scroll(page).evaluate((list) => (list.scrollTop = list.scrollHeight));
  await expect(more).toBeInViewport({ ratio: 1 });
  await expect(last).toHaveAccessibleName(/^붉은부엉이69, /);
  await page.waitForTimeout(300);
  expect(asked).toEqual(["0"]);

  const { y } = (await more.locator("..").boundingBox())!;
  await more.click();
  // 새 줄은 버튼이 있던 자리에서 이어지고, 보던 자리가 튀지 않는다
  await expect(link(page, /^작은펭귄73, /)).toBeInViewport({ ratio: 1 });
  expect((await link(page, /^작은펭귄73, /).boundingBox())!.y).toBe(y);
  await scroll(page).evaluate((list) => (list.scrollTop = list.scrollHeight));
  await expect(last).toHaveAccessibleName(/^깊은펭귄79, /);
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(more).toHaveCount(0);

  // 상세에 다녀와도 더 본 줄과 내린 자리가 그대로다
  await last.click();
  await expect(page).toHaveURL(/\/players\//);
  await page.goBack();
  await expect(last).toHaveAccessibleName(/^깊은펭귄79, /);
  await expect(last).toBeInViewport({ ratio: 1 });
  expect(asked).toEqual(["0", "20"]);
});

test("고른 줄은 최근 검색에 남아 새로 열어도 있고, 지우면 새로 열어도 없다", async ({ page }) => {
  await page.goto("/search");
  await field(page).fill("둘다");
  await panel(page).getByRole("link", { name: /^둘다있는곳, / }).click();
  await expect(page).toHaveURL(/\/clubs\//);
  await openResult(page, "둘다");
  await link(page, /^둘다있는여우, /).click();
  await expect(page).toHaveURL(/\/players\//);

  const [player, club] = [`둘다있는여우, ${tags.tagBoth}`, `둘다있는곳, ${tags.tagBoth}`];
  await page.goto("/search");
  await expect(panel(page).getByRole("link")).toHaveCount(2);
  expect(await rowsIn(panel(page))).toEqual([player, club]);
  await button(page, "둘다있는여우 지우기").click();
  await expect(panel(page).getByRole("link")).toHaveCount(1);
  await page.reload();
  await expect(link(page, club)).toBeVisible();
  expect(await rowsIn(panel(page))).toEqual([club]);
});

/** 화면이 연결을 알 때까지 기다린다. */
const setOffline = async (context: BrowserContext, page: Page, offline: boolean) => {
  await context.setOffline(offline);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(!offline);
};

test("연결을 끊고 찾으면 알리고, 이으면 저절로 보인다", async ({ page, context }) => {
  await page.goto("/search");
  await expect(field(page)).toBeFocused();
  await setOffline(context, page, true);
  await page.keyboard.type("은");
  await expect(panel(page).getByText(OFFLINE)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(scroll(page).getByText(OFFLINE)).toBeVisible();
  await expect(field(page)).toHaveValue("은");
  await setOffline(context, page, false);
  await expect(link(page, /^작은여우13, /)).toBeVisible();
  await expect(page.getByText(OFFLINE).filter({ visible: true })).toHaveCount(0);

  // 더 보기도 같다. 받은 줄은 남는다
  const more = button(page, "더 보기");
  await more.scrollIntoViewIfNeeded();
  await setOffline(context, page, true);
  await more.click();
  await expect(page.getByText(OFFLINE).filter({ visible: true })).toBeInViewport({ ratio: 1 });
  await expect(button(page, "다시 시도")).toBeEnabled();
  await expect(link(page, /^붉은부엉이69, /)).toBeInViewport({ ratio: 1 });
  await setOffline(context, page, false);
  await expect(link(page, /^깊은펭귄79, /)).toBeAttached();
  await expect(page.getByText(OFFLINE).filter({ visible: true })).toHaveCount(0);
});

/** 기기에 남은 최근 검색. 이름과 그림은 열 때 픽스처의 것으로 바뀐다. */
const RECENTS = [
  { type: "player", key: tags.tagBoth, name: "둘다있는여우", sub: tags.tagBoth },
  { type: "club", key: tags.clubOk, name: "모임", sub: tags.clubOk },
  { type: "brawler", key: "16000001", name: "콜트", sub: "대미지 딜러" },
].map((entry, i) => ({ ...entry, imageUrl: null, addedAt: 3 - i }));
/** 띄어쓰기 없는 라틴 글자. 한글은 저절로 꺾여 넘침이 드러나지 않는다. */
const LONG = "w".repeat(100);
/** 결과의 작은 줄에서 … 로 줄어들어도 되는 글. 읽는 문장에는 온전하다. 이름 · 숫자 · 버튼은 여기 없어 줄면 실패한다. */
const ELLIPSIZED = [
  // 플레이어는 좁으면 클럽부터 줄고, 클럽의 자리가 다 없어지면 랭크가 준다
  /^· /,
  /^(브론즈|실버|골드|다이아몬드|신화|전설|마스터) I+$/,
  // 클럽은 태그가 줄고 멤버 수가 남는다
  /^#[0-9A-Z]+$/,
];

/** 재는 모습마다: 주소의 검색어, 칸에 칠 글, 다 왔을 때 보이는 것, 재야 할 누르는 것. */
const LOOKS = [
  { name: "최근 검색", q: "", ready: /^콜트, 대미지 딜러$/, targets: ["모두 지우기", "콜트 지우기"] },
  { name: "미리보기", q: "", typed: "다", ready: /^다이너마이크, /, targets: ["지우기"] },
  { name: "미리보기의 불러오기", q: "", typed: tags.tagNeither, ready: /클럽 불러오기$/, targets: ["지우기"] },
  { name: "결과", q: "다", ready: /^둘다있는곳, /, targets: ["태그 찾는 법"] },
  { name: "더 보기", q: "은", ready: /^붉은부엉이69, /, targets: ["더 보기"] },
  { name: "태그", q: tags.tagPlayerOnly, ready: /클럽 불러오기$/, targets: ["태그 찾는 법"] },
  { name: "0건", q: LONG, ready: null, targets: ["태그 찾는 법"] },
];

for (const width of [360, 412]) {
  for (const scale of [1, 1.3]) {
    test(`최근 검색 · 미리보기 · 결과 · 태그 · 0건이 넘치지 않고 누르는 범위가 48 이상이다: 폭 ${width} · 글자 ${scale}배`, async ({ page }) => {
      const check = async (name: string, wanted: readonly string[]) => {
        const over = (await page.evaluate(overflowing)).filter((line) => !ELLIPSIZED.some((one) => one.test(/^말줄임 scroll "(.+)"$/.exec(line)?.[1] ?? "")));
        expect.soft(over, name).toEqual([]);
        const targets = await page.evaluate(touchTargets);
        expect.soft(targets.map((target) => target.name), name).toEqual(expect.arrayContaining(["통합 검색", ...wanted]));
        expect.soft(targets.filter((target) => target.width < 48 || target.height < 48), name).toEqual([]);
      };
      await page.addInitScript((recents) => window.localStorage.setItem("search-recents.v1.json", recents), JSON.stringify(RECENTS));
      await page.route("**/v1/player/search?*offset=20*", (route) => route.fulfill({ status: 404 }));
      // 화면에 잘린 것은 재지 않으므로 스무 줄이 다 보이게 늘린다
      await page.setViewportSize({ width, height: 2200 });
      for (const { name, q, typed, ready, targets } of LOOKS) {
        await page.goto(resultUrl(q, scale));
        if (typed) await field(page).fill(typed);
        await expect(ready ? link(page, ready) : page.getByText(`‘${LONG}’ 검색 결과가 없어요`), name).toBeVisible();
        await check(name, targets);
      }

      await page.goto(resultUrl("은", scale));
      await button(page, "더 보기").click();
      await expect(page.getByText("플레이어를 불러오지 못했어요")).toBeVisible();
      await check("더 보기의 실패", ["다시 시도"]);
    });
  }
}
