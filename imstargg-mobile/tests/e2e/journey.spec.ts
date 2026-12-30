import clubs from "@fixtures/clubs.json";
import players from "@fixtures/players.json";
import tags from "@fixtures/tags.json";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";

const nameOf = (tag: string) => players.content.find((player) => player.tag === tag)!.name;
const PLAYER = nameOf(tags.playerOk);
const NEW = nameOf(tags.playerNew);
const CLUB = clubs.content.find(({ tag }) => tag === tags.clubOk)!.name;
/** 같은 클럽의 다른 멤버. */
const MEMBER = nameOf(tags.pool01);

/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true }).filter({ visible: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name }).filter({ visible: true });
const battles = (page: Page) => page.getByTestId("battle").filter({ visible: true });
/** 최근 검색의 줄. 헤더의 메뉴는 빠진다. */
const recents = (page: Page) => page.getByTestId("search-panel").filter({ visible: true }).getByRole("link");

// 갱신은 픽스처 API 의 상태를 바꾼다. 플레이어의 갱신을 쓰는 시험은 모두 이 파일에 두고 차례로 돌린다
test.describe.configure({ mode: "default" });
test.beforeEach(async ({ request }) => {
  expect((await request.post("http://127.0.0.1:4021/__control/reset?type=player")).ok()).toBe(true);
});

/** 홈의 칸에서 이름이나 태그로 찾아 미리보기의 줄을 고른다. */
async function pickFromHome(page: Page, text: string, row: string | RegExp) {
  await page.goto("/");
  await link(page, "통합 검색").click();
  await page.getByRole("searchbox", { name: "통합 검색" }).fill(text);
  await link(page, row).click();
}

test("홈에서 이름으로 찾은 플레이어를 갱신하고, 클럽과 다른 멤버를 지나 뒤로 오면 온 길의 거꾸로다", async ({ page }) => {
  // 먼저 본 것이 있다. 새 주소를 열지 않으므로 한 번만 남긴다
  const before = { type: "player", key: tags.tagBoth, name: nameOf(tags.tagBoth), imageUrl: null, sub: tags.tagBoth, addedAt: 1 };
  await page.addInitScript((entry) => window.localStorage.setItem("search-recents.v1.json", entry), JSON.stringify([before]));
  await pickFromHome(page, PLAYER, new RegExp(`^${PLAYER}, `));
  await expect(heading(page, PLAYER)).toBeVisible();
  await button(page, "전적 갱신").click();
  await expect(page.getByText("갱신했어요")).toBeVisible();
  await link(page, `클럽 ${CLUB}`).click();
  await expect(heading(page, CLUB)).toBeVisible();
  await link(page, new RegExp(`^${MEMBER}, `)).click();
  await expect(heading(page, MEMBER)).toBeVisible();

  await page.goBack();
  await expect(heading(page, CLUB)).toBeVisible();
  await page.goBack();
  await expect(heading(page, PLAYER)).toBeVisible();
  await page.goBack();
  // 목록에서 연 클럽과 멤버는 남지 않는다
  await expect(recents(page)).toHaveCount(2);
  await expect(recents(page).first()).toHaveAccessibleName(`${PLAYER}, ${tags.playerOk}`);
  await page.goBack();
  await expect(heading(page, "지금 진행 중")).toBeVisible();
  await expect(page).toHaveURL("/");
});

/** 저장된 적 없는 플레이어를 찾아 불러온다. */
async function loadNew(page: Page) {
  await pickFromHome(page, tags.playerNew, `${tags.playerNew} 플레이어 불러오기`);
  await expect(heading(page, "플레이어 기록이 아직 없어요")).toBeVisible();
  await button(page, `${tags.playerNew} 플레이어 불러오기`).click();
  await expect(heading(page, NEW)).toBeVisible();
}

test("기록이 없는 플레이어를 불러오면 머리와 전투가 보인다", async ({ page }) => {
  await loadNew(page);
  await expect(page.getByText("최근 업데이트: 방금 전")).toBeVisible();
  await expect(battles(page).first()).toBeVisible();
});

test("불러온 뒤 결과로 돌아오면 불러오기가 아니라 그 플레이어의 줄이고, 같은 태그를 다시 쳐도 그렇다", async ({ page }) => {
  const row = new RegExp(`^${NEW}, ${tags.playerNew}`);
  const load = `${tags.playerNew} 플레이어 불러오기`;
  await page.goto("/search");
  const field = page.getByRole("searchbox", { name: "통합 검색" }).filter({ visible: true });
  // 미리보기도 0건을 받아 둔다
  await field.fill(tags.playerNew);
  await expect(link(page, load)).toBeVisible();
  await page.keyboard.press("Enter");
  await link(page, load).click();
  await button(page, load).click();
  await expect(heading(page, NEW)).toBeVisible();

  await page.goBack();
  await expect(link(page, row)).toBeVisible();
  await expect(link(page, load)).toHaveCount(0);
  await page.goBack();
  await field.fill(tags.playerNew);
  await expect(link(page, row)).toBeVisible();
  await expect(link(page, load)).toHaveCount(0);
});

test("새로 고쳐도 최근 검색이 남는다", async ({ page }) => {
  await loadNew(page);
  await page.goBack();
  await expect(recents(page)).toHaveAccessibleName(`${NEW}, ${tags.playerNew}`);
  await page.reload();
  await expect(recents(page)).toHaveAccessibleName(`${NEW}, ${tags.playerNew}`);
});

test("네 화면을 도는 동안 콘솔 오류가 없다", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  const dialog = page.getByTestId("dialog");
  const closeDialog = async () => {
    await dialog.getByRole("button", { name: "닫기" }).click();
    await expect(dialog).toHaveCount(0);
  };
  await page.goto("/");
  await expect(link(page, /, 승률 /)).toHaveCount(3);
  await button(page, "태그 찾는 법").click();
  await closeDialog();

  await link(page, "통합 검색").click();
  await page.getByRole("searchbox", { name: "통합 검색" }).fill("고래");
  await page.keyboard.press("Enter");
  await link(page, new RegExp(`^${PLAYER}, `)).click();

  await battles(page).first().getByRole("button").click();
  // 남은 줄이 그려지는 동안에는 누르는 버튼이 밀린다
  await expect(battles(page)).toHaveCount(25);
  await button(page, "더 보기").click();
  await expect(page.getByText("더 이상 기록이 없어요")).toBeAttached();
  await button(page, "모드별 승률").click();
  await page.getByRole("tab", { name: "브롤러 14/109" }).click();
  await button(page, "콜트 더 보기").click();
  await button(page, "콜트 빌드 정보").click();
  await expect(dialog.getByText("6연발 리볼버")).toBeVisible();
  await closeDialog();

  await link(page, `클럽 ${CLUB}`).click();
  await button(page, "더 보기").click();
  await button(page, "역할 정렬").click();
  await page.getByRole("radio", { name: "트로피 분포" }).click();
  await button(page, "클럽 소개").click();
  await link(page, "ImStarGG").click();
  await expect(heading(page, "지금 진행 중")).toBeVisible();
  expect(errors).toEqual([]);
});
