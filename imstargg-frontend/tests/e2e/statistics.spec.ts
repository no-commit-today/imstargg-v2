import { expect, test } from "@playwright/test";

test("/brawlers 메타 표가 렌더된다", async ({ page }) => {
  await page.goto("/brawlers");
  await expect(page.getByRole("heading", { name: "브롤러 메타" })).toBeVisible({
    timeout: 15_000,
  });
  // 첫 번째 데이터 행이 등장
  const firstRow = page.locator('a[href^="/brawlers/"]').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
});

test("/brawlers 에 패치 선택과 최근 업데이트가 보인다", async ({ page }) => {
  await page.goto("/brawlers");
  await expect(page.getByRole("combobox", { name: "패치 선택" })).toBeVisible({
    timeout: 15_000,
  });
  // 상대 시간은 마운트 뒤에만 그린다
  await expect(page.getByText(/최근 업데이트:/)).toBeVisible({ timeout: 15_000 });
});

test("/brawlers 에 2인·3인 조합 탭이 없다", async ({ page }) => {
  await page.goto("/brawlers");
  await expect(page.locator('a[href^="/brawlers/"]').first()).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("tab", { name: "2인 조합" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "3인 조합" })).toHaveCount(0);
});

test("/brawlers tier 변경 시 URL 갱신", async ({ page }) => {
  await page.goto("/brawlers");
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: "트로피 2,000+" }).click();
  await expect(page).toHaveURL(/tier=TROPHY_2000_PLUS/);
});

test("/brawlers/[id] 상세 통계가 모두 렌더된다", async ({ page }) => {
  await page.goto("/brawlers");
  const firstLink = page.locator('a[href^="/brawlers/"]').first();
  await firstLink.click();
  await expect(page.getByRole("heading", { name: "조합", exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("heading", { name: "3인 조합" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "카운터" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "아이템" })).toBeVisible();
  await expect(page.getByText(/최근 업데이트:/)).toBeVisible();
  // 일별 추이 차트는 패치 통계로 바꾸며 없앴다
  await expect(page.getByRole("heading", { name: "일별 트렌드" })).toHaveCount(0);
});

test("조합 표 승률 헤더 클릭 시 정렬 방향이 토글된다", async ({ page }) => {
  // 정렬은 URL 동기화 없이 클라이언트 상태로만 동작한다 (커밋 6a74115e)
  // 초기 정렬은 순위(RANK ASC) 라 승률 헤더는 처음엔 비활성(화살표 없음)이고,
  // 새 열을 처음 누르면 DESC(▼), 같은 열을 다시 누르면 ASC(▲) 가 된다.
  await page.goto("/brawlers/16000000");
  const pairTable = page
    .locator("div.data-table")
    .filter({ has: page.getByRole("heading", { name: "조합", exact: true }) });
  const winRateHeader = pairTable.getByRole("button", { name: "승률" });
  await expect(winRateHeader).toBeVisible({ timeout: 15_000 });
  await expect(winRateHeader).not.toContainText("▼");
  await expect(winRateHeader).not.toContainText("▲");
  await winRateHeader.click();
  await expect(winRateHeader).toContainText("▼");
  await winRateHeader.click();
  await expect(winRateHeader).toContainText("▲");
});

test("/brawlers/[id] 다른 패치를 고르면 URL 에 patch 가 들어간다", async ({ page }) => {
  await page.goto("/brawlers/16000000");
  const patchSelect = page.getByRole("combobox", { name: "패치 선택" });
  await expect(patchSelect).toBeVisible({ timeout: 15_000 });
  await patchSelect.click();
  const options = page.getByRole("option");
  await expect(options.first()).toBeVisible();
  // 가장 최근 패치는 주소에서 생략하므로 두 번째 패치를 고른다
  test.skip((await options.count()) < 2, "고를 수 있는 패치가 하나뿐이다");
  await options.nth(1).click();
  await expect(page).toHaveURL(/[?&]patch=\d{4}-\d{2}-\d{2}/);
});
