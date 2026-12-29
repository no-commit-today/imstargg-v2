import clubs from "@fixtures/clubs.json";
import tags from "@fixtures/tags.json";
import type { Page } from "@playwright/test";
import { sortMembers } from "@/domains/club/members";
import { toClub } from "@/domains/club/model";
import type { ClubResponse } from "@/domains/club/dto";
import { expect, test } from "../support/e2e";

const clubOf = (tag: string) => toClub(clubs.content.find((club) => club.tag === tag) as ClubResponse);
const CLUB = clubOf(tags.clubOk);
const [BY_ROLE, BY_TROPHIES] = (["role", "trophies"] as const).map((key) => sortMembers(CLUB.members, { key, order: "descending" })) as [typeof CLUB.members, typeof CLUB.members];
/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true }).filter({ visible: true });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true });
const members = (page: Page) => page.getByRole("link", { name: /, 트로피 [\d,]+$/ }).filter({ visible: true });
const open = (page: Page, tag: string) => page.goto(`/clubs/${encodeURIComponent(tag)}`);

test.describe("불러오기", () => {
  // 갱신은 픽스처 API 의 상태를 바꾼다. 클럽의 갱신을 쓰는 시험은 모두 여기에 두고 차례로 돌린다
  test.describe.configure({ mode: "default" });
  test.beforeEach(async ({ request }) => {
    expect((await request.post("http://127.0.0.1:4021/__control/reset?type=club")).ok()).toBe(true);
  });

  test("`clubNew` 를 불러오면 상세가 된다", async ({ page }) => {
    const { name, members: all } = clubOf(tags.clubNew);
    await open(page, tags.clubNew);
    await expect(heading(page, "클럽 기록이 아직 없어요")).toBeVisible();
    await button(page, `${tags.clubNew} 클럽 불러오기`).click();
    await expect(heading(page, name)).toBeVisible();
    await expect(members(page)).toHaveCount(all.length);
    await expect(page.getByText("최근 업데이트: 방금 전")).toBeVisible();
  });

  test("클럽이 아닌 태그(`tagPlayerOnly`)를 불러오면 `게임에 없는 클럽 태그예요` 와 태그를 채운 칸이다", async ({ page }) => {
    await open(page, tags.tagPlayerOnly);
    await button(page, `${tags.tagPlayerOnly} 클럽 불러오기`).click();
    await expect(heading(page, "게임에 없는 클럽 태그예요")).toBeVisible();
    await expect(page.getByRole("searchbox", { name: "클럽 태그" })).toHaveValue(tags.tagPlayerOnly);
  });
});

test("`clubOk` 를 역할로 정렬해 회장을 누르면 그 플레이어이고, 뒤로 오면 정렬이 남아 있다", async ({ page }) => {
  const { name, tag } = BY_ROLE[0]!;
  await open(page, tags.clubOk);
  await expect(members(page).first()).toHaveAccessibleName(new RegExp(`^${BY_TROPHIES[0]!.name}, `));
  await button(page, "역할 정렬").click();
  await expect(members(page).first()).toHaveAccessibleName(new RegExp(`^${name}, 회장, `));
  await members(page).first().click();
  await expect(page).toHaveURL(new RegExp(`/players/${encodeURIComponent(tag)}`));
  await expect(heading(page, name)).toBeVisible();

  await page.goBack();
  await expect(heading(page, CLUB.name)).toBeVisible();
  await expect(members(page).first()).toHaveAccessibleName(new RegExp(`^${name}, 회장, `));
  await expect(button(page, "역할 정렬, 내림차순")).toBeVisible();
});

test("더 보기를 누르고 끝까지 내리면 25번째 멤버가 있다", async ({ page }) => {
  await open(page, tags.clubOk);
  await expect(members(page)).toHaveCount(15);
  await button(page, "더 보기").click();
  await expect(members(page)).toHaveCount(25);
  await page.getByTestId("scroll").filter({ visible: true }).evaluate((list) => void (list.scrollTop = list.scrollHeight));
  await expect(members(page).last()).toHaveAccessibleName(new RegExp(`^${BY_TROPHIES[24]!.name}, `));
  await expect(members(page).last()).toBeInViewport();
});
