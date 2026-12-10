import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * `/clubs/[tag]` · 클럽 없음 화면 픽스처 빌드 확인(화면 태스크 틀 7). 요청 때 그리는 쪽이라 첫 요청의 HTML 을 본다.
 * 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * - 첫 HTML: clubOk 머리 · 지표(평균 트로피) · 멤버 행 15 + [더 보기] · OG 그림, clubEmpty 평균 '–' · 상태 카드, clubNew [불러오기].
 * - 갱신 전이(픽스처 서버 시나리오, 클럽 갱신 상태만 처음으로 돌리고 차례로): 없음 → 불러오기 → 상세, 게임에 없는 클럽 태그.
 * - 360 · 390 · 768 · 1023 · 1024 · 1440 가로 넘침 0(멤버 전부 · 분포 보기 포함), 1024 미만 누르는 대상 44px 이상.
 */

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const url = (tag: string) => `/clubs/${encodeURIComponent(tag)}`;
const OK = url(TAGS.clubOk);
const WIDTHS = [360, 390, 768, 1023, 1024, 1440];
const MOCK = "http://127.0.0.1:4010";

async function open(page: Page, target: string, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(target);
  // 버튼을 누르기 전에 수화를 기다린다(player.spec 과 같다): 쪽 안의 단추가 모두 React 처리기를 받았으면 수화가 끝난 것이다.
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
}

/** 1024 미만 누르는 대상 높이(player.spec 과 같은 잣대). 보이지 않는 것(1024 경계로 숨은 벌 · isg-sr)은 뺀다. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("[role=button],a,button,[role=option],[role=radio],summary"))) {
      let r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).visibility === "hidden") continue;
      const after = getComputedStyle(el, "::after");
      if (after.position === "absolute" && after.content !== "none" && el.offsetParent) {
        r = (el.offsetParent as HTMLElement).getBoundingClientRect();
      }
      if (r.height < 44) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}" ${Math.round(r.height)}px`);
    }
    return out;
  });
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** 움직임(행 정렬 · 펼침 · 누름)이 끝난 뒤 잰다: 움직이는 동안 높이가 44 아래로 잡힌다(player.spec 과 같다). */
async function settle(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
}

async function resetClubRenewals() {
  // 클럽 갱신만 지운다: 플레이어 스펙이 다른 일꾼에서 같은 목 서버를 쓴다.
  const res = await fetch(`${MOCK}/__control/reset?type=club`, { method: "POST" });
  expect(res.status).toBe(200);
}

test.describe("/clubs/[tag] 첫 HTML", () => {
  test("clubOk: 머리 · 지표(평균 트로피) · 멤버 행 15 + [더 보기] · 랭킹 메뉴 · 하위 상단 바 제목 · OG 그림", async ({ request }) => {
    const res = await request.get(OK);
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toMatch(/<h1 id="club-name"[^>]*>푸른 하늘 모임<\/h1>/);
    expect(html).toContain('<p class="isg-header__title">푸른 하늘 모임</p>');
    expect(html).toMatch(/<a class="isg-header__nav-link" [^>]*aria-current="page"[^>]*><span [^>]*>랭킹</);
    expect(html).toContain('aria-label="클럽 핵심 지표"');
    // 픽스처 25명의 평균 41,520.92 → 41,521(반올림). 총 트로피 · 멤버 25/30 · 빈자리 5.
    expect(html).toContain('<p class="isg-kpi__label">평균 트로피</p><p class="isg-kpi__value">41,521</p>');
    expect(html).toContain("1,038,023");
    expect(html).toContain('<p class="isg-kpi__value">25/30</p><p class="isg-kpi__sub">빈자리 5</p>');
    expect(html).toContain('aria-label="클럽 멤버 목록"');
    expect(html.match(/class="isg-table__link"/g)?.length).toBe(15);
    // 트로피 높은 순: 첫 행은 60,903 의 멤버.
    const firstRow = html.match(/<tr [^>]*class="isg-table__row"[^>]*>([\s\S]*?)<\/tr>/)?.[1] ?? "";
    expect(firstRow).toContain('aria-label="용감한토끼28"');
    expect(firstRow).toContain(">60,903<");
    expect(html).toMatch(/>더 보기<\/button>/);
    expect(html).toMatch(/<h2 [^>]*class="isg-card__title[^"]*"[^>]*><span [^>]*>멤버<span [^>]*>25명<\/span><\/span><\/h2>/);
    expect(html).toContain('aria-label="트로피 구간별 멤버 수"');
    // 파일 그림은 Next 가 붙인다. 동적 자리의 '%23' 을 한 번 더 인코딩해(%2523) 내지만 그 주소도 그림을 낸다(Task 20 우려 7과 같다).
    expect(html).toMatch(/property="og:image" content="[^"]*\/clubs\/%(25)?23CQRRY22LV\/opengraph-image/);
    expect(html).not.toContain('name="robots"');
  });

  test("clubEmpty(멤버 0명): 평균 '–' · 빈자리 30 · 표 자리는 상태 카드", async ({ request }) => {
    const res = await request.get(url(TAGS.clubEmpty));
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toMatch(/<p class="isg-kpi__label">평균 트로피<\/p><p class="isg-kpi__value"><span class="text-ink-3">–<\/span><\/p>/);
    expect(html).toContain('<p class="isg-kpi__value">0/30</p><p class="isg-kpi__sub">빈자리 30</p>');
    expect(html).toContain("클럽 멤버가 없어요");
    expect(html).not.toContain('aria-label="클럽 멤버 목록"');
    expect(html).not.toMatch(/>더 보기<\/button>/);
  });

  test("OG · 트위터 그림 주소(첫 HTML 에 적힌 주소 포함)는 그림을 낸다", async ({ request }) => {
    const html = await (await request.get(OK)).text();
    const og = new URL(html.match(/property="og:image" content="([^"]+)"/)![1]);
    for (const target of [`${OK}/opengraph-image`, `${OK}/twitter-image`, `${og.pathname}${og.search}`]) {
      const res = await request.get(target);
      expect(res.status(), target).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
    }
  });

  // 주소로 들어온 잘못된 태그는 API 를 부르지 않고 '게임에 없는 태그' 다: 영숫자 밖 문자(백엔드 500) · 게임 문자 밖 영숫자(O, 백엔드 404).
  for (const [name, target] of [
    ["영숫자 밖 문자", "/clubs/abc!"],
    ["게임 문자 밖 영숫자(O)", url("#PO0L")],
  ]) {
    test(`${name}(${target}): 200 · '게임에 없는 클럽 태그예요' · [불러오기] 없음 · 색인 안 함`, async ({ request }) => {
      const res = await request.get(target);
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).toContain("게임에 없는 클럽 태그예요");
      expect(html).not.toContain("클럽 불러오기");
      expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
    });
  }
});

test.describe("클럽 없음 화면과 갱신 전이", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(resetClubRenewals);

  test("clubNew 첫 HTML 은 200 · '클럽 기록이 아직 없어요' · [불러오기] · 멤버 표 없음 · 색인 안 함", async ({ request }) => {
    const res = await request.get(url(TAGS.clubNew));
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("클럽 기록이 아직 없어요");
    expect(html).toContain(`aria-label="${TAGS.clubNew} 클럽 불러오기"`);
    expect(html).not.toContain('aria-label="클럽 멤버 목록"');
    expect(html).not.toContain('aria-label="클럽 핵심 지표"');
    expect(html).not.toContain('class="isg-header__title"');
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  });

  test("clubNew: 불러오기 → 상세(머리 · 멤버 표)로 바뀐다", async ({ page }) => {
    await open(page, url(TAGS.clubNew), 1440);
    await page.getByRole("button", { name: `${TAGS.clubNew} 클럽 불러오기` }).click();
    await expect(page.getByRole("table", { name: "클럽 멤버 목록" })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("h1#club-name")).toHaveText("새벽 연구소");
    await expect(page.getByRole("button", { name: "갱신", exact: true })).toBeVisible();
  });

  test("클럽이 아닌 태그: 불러오기 → 게임에 없는 클럽 태그(태그를 채운 검색 칸)", async ({ page }) => {
    await open(page, url(TAGS.tagPlayerOnly), 390);
    await page.getByRole("button", { name: `${TAGS.tagPlayerOnly} 클럽 불러오기` }).click();
    await expect(page.getByRole("heading", { name: "게임에 없는 클럽 태그예요" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("searchbox", { name: "클럽 태그" })).toHaveValue(TAGS.tagPlayerOnly);
  });

  for (const width of [360, 390, 768, 1024, 1440]) {
    test(`${width}px: 없음 화면 가로 넘침 0${width < 1024 ? " · 누르는 대상 44px" : ""}`, async ({ page }) => {
      await open(page, url(TAGS.clubNew), width);
      await expect(page.getByRole("heading", { name: "클럽 기록이 아직 없어요" })).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      if (width < 1024) expect(await smallTargets(page)).toEqual([]);
    });
  }
});

test.describe("/clubs/[tag] 모양", () => {
  for (const width of WIDTHS) {
    test(`${width}px: 멤버 전부를 편 뒤 · 분포 보기 · 멤버 0명 화면 가로 넘침이 없다`, async ({ page }) => {
      await open(page, OK, width);
      await page.getByRole("button", { name: "더 보기" }).click();
      await expect(page.locator("table[aria-label='클럽 멤버 목록'] .isg-table__link")).toHaveCount(25);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      if (width < 1024) {
        await page.getByRole("radio", { name: "트로피 분포" }).click();
        await expect(page.getByRole("list", { name: "트로피 구간별 멤버 수" })).toBeVisible();
        await expect(page.getByRole("table", { name: "클럽 멤버 목록" })).toBeHidden();
        expect(await overflow(page)).toBeLessThanOrEqual(0);
      }
      await open(page, url(TAGS.clubEmpty), width);
      await expect(page.getByText("클럽 멤버가 없어요")).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  }

  for (const width of WIDTHS.filter((w) => w < 1024)) {
    test(`${width}px: 누르는 대상이 44px 이상이다(멤버 전부 · 분포 보기 · 소개 펼침)`, async ({ page }) => {
      await open(page, OK, width);
      await page.getByRole("button", { name: "더 보기" }).click();
      await settle(page);
      expect(await smallTargets(page)).toEqual([]);
      await page.getByRole("radio", { name: "트로피 분포" }).click();
      await page.getByRole("heading", { name: "클럽 소개" }).click();
      await settle(page);
      expect(await smallTargets(page)).toEqual([]);
    });
  }

  test("1023 → 1024: 보기 전환 · 소개 접는 카드는 1024 미만만, 경로 · 소개 줄 · 순위 열은 1024 이상만, 멤버와 분포가 함께 보인다", async ({ page }) => {
    await open(page, OK, 1023);
    await expect(page.getByRole("radiogroup", { name: "보기 전환" })).toBeVisible();
    await expect(page.locator("details.isg-card--fold")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "경로" })).toBeHidden();
    await expect(page.getByRole("columnheader", { name: "순위" })).toBeHidden();
    await expect(page.getByRole("list", { name: "트로피 구간별 멤버 수" })).toBeHidden();
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect(page.getByRole("radiogroup", { name: "보기 전환" })).toBeHidden();
    await expect(page.locator("details.isg-card--fold")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "경로" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "순위" })).toBeVisible();
    await expect(page.getByRole("table", { name: "클럽 멤버 목록" })).toBeVisible();
    await expect(page.getByRole("list", { name: "트로피 구간별 멤버 수" })).toBeVisible();
  });

  test("정렬: 역할 머리를 누르면 회장이 첫 행이다", async ({ page }) => {
    await open(page, OK, 1440);
    await page.getByRole("columnheader", { name: "역할" }).getByRole("button").click();
    await expect(page.getByRole("columnheader", { name: "역할" })).toHaveAttribute("aria-sort", "descending");
    await expect(page.locator("table[aria-label='클럽 멤버 목록'] tbody tr").first()).toContainText("회장");
  });
});
