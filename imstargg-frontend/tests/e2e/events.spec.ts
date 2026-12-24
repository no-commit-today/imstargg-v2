import { expect, test, type Page } from "@playwright/test";

/**
 * `/events` · `/events/[id]` 픽스처 빌드 확인(화면 태스크 틀 7). 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * 픽스처 API 는 로테이션 시각을 자기가 뜬 때로 옮겨 낸다(남은 시간 칩이 있다). 칩 글자는 시각에 따라 바뀌어 꼴만 본다.
 * - 첫 HTML: 로테이션 카드 수(13) · 첫 카드 맵 이름(끝나는 순서), 경쟁전 맵 카드 수(24), 두 묶음의 설명.
 * - 상세 첫 요청 뒤 HTML: 결과형 머리의 브롤러 셋 · 첫 행 승률 · 전체 대비 %p, 순위형 첫 행 평균 순위, 미지원 상태, 없는 이벤트 404.
 * - 360 · 390 · 743 · 744 · 1023 · 1024 · 1440 가로 넘침 0, 744 미만 누르는 대상 44px 이상.
 */

const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1440];
const RESULT_EVENT = "/events/15001330"; // 브롤볼 · 인기 급증
const RANK_EVENT = "/events/15000959"; // 솔로 쇼다운 · 플라잉 판타지
const UNSUPPORTED_EVENT = "/events/15000920"; // 5대5 클린 아웃 · 대형 전투 분지

async function open(page: Page, path: string, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
}

/** 태그와 React 의 글자 경계 표시를 뺀 글자. */
const textOf = (html: string) => html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "");

async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("[role=button],a,button,[role=option]"))) {
      const r = el.getBoundingClientRect();
      // 보이지 않는 것(접힌 펼침 행 · isg-sr 1px · display:none)은 뺀다.
      if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).visibility === "hidden") continue;
      // 펼친 내용이 움직이는 동안의 소수점 오차(43.99…)는 작은 것이 아니다.
      if (r.height < 43.9) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}" ${Math.round(r.height)}px`);
    }
    return out;
  });
}

test.describe("/events", () => {
  test("첫 HTML 에 로테이션 카드(끝나는 순서) · 경쟁전 맵 카드가 있다", async ({ request }) => {
    const html = await (await request.get("/events")).text();
    const rankedAt = html.indexOf('id="ranked"');
    const rotation = html.slice(html.indexOf('id="rotation"'), rankedAt);
    const ranked = html.slice(rankedAt);
    expect(rotation.match(/<a class="isg-event isg-mode"/g)?.length).toBe(13);
    expect(ranked.match(/<a class="isg-event isg-mode"/g)?.length).toBe(24);
    // 첫 카드: 가장 먼저 끝나는 젬그랩 · 암석 광산(같이 끝나는 수천 걸음의 여정보다 앞, 받은 차례).
    const first = rotation.slice(rotation.indexOf('<a class="isg-event'));
    expect(first.slice(0, first.indexOf("</a>"))).toMatch(/href="\/events\/15000007"[\s\S]*isg-mode__sub">암석 광산</);
    // 요청 때 그리므로 첫 HTML 의 로테이션에 이미 끝난 맵(칩 없음)이 없다.
    expect(rotation.match(/isg-event__left/g)?.length).toBe(13);
    expect(ranked).not.toContain("isg-event__left");
    // 묶음 제목 옆에는 개수가 아니라 설명이 선다.
    expect(textOf(rotation)).toContain("곧 끝나는 맵부터 보여요");
    expect(textOf(ranked)).toContain("이번 시즌 경쟁전에 나오는 맵이에요");
  });

  for (const width of WIDTHS) {
    test(`${width}px: 가로 넘침이 없다`, async ({ page }) => {
      await open(page, "/events", width);
      await expect(page.getByRole("region", { name: "현재 진행 중" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }

  for (const width of WIDTHS.filter((w) => w < 744)) {
    test(`${width}px: 누르는 대상이 44px 이상이다`, async ({ page }) => {
      await open(page, "/events", width);
      await expect(page.getByRole("region", { name: "현재 진행 중" })).toBeVisible();
      expect(await smallTargets(page)).toEqual([]);
    });
  }

  test("743 → 744: 제목은 늘 보이고 맵 이름 칸은 744 이상에만 첫 묶음 제목 줄 오른쪽 끝에 선다", async ({ page }) => {
    await open(page, "/events", 743);
    const field = page.getByRole("searchbox", { name: "맵 이름 검색" });
    await expect(page.getByRole("heading", { level: 1, name: "이벤트" })).toBeVisible();
    await expect(field).toBeHidden();
    await page.setViewportSize({ width: 744, height: 900 });
    await expect(page.getByRole("heading", { level: 1, name: "이벤트" })).toBeVisible();
    await expect(field).toBeVisible();
    const box = (await page.locator("label.isg-search", { has: field }).boundingBox())!;
    const title = (await page.getByRole("heading", { level: 2, name: "현재 진행 중" }).boundingBox())!;
    expect([box.width, box.x + box.width]).toEqual([240, 720]);
    expect(Math.abs(box.y + box.height / 2 - (title.y + title.height / 2))).toBeLessThanOrEqual(1);
  });

  test("1440: 맵 이름으로 찾으면 목록 대신 결과", async ({ page }) => {
    await open(page, "/events", 1440);
    await page.getByRole("searchbox", { name: "맵 이름 검색" }).fill("감자");
    const results = page.getByRole("region", { name: "검색 결과" });
    await expect(results.locator("a.isg-event")).toHaveCount(1);
    await expect(results).toContainText("뜨거운 감자");
    await expect(page.getByRole("region", { name: "현재 진행 중" })).toBeHidden();
    // 744 미만에는 지울 칸이 없다: 찾던 채로 폭이 줄면 거르지 않은 목록이 보인다.
    await page.setViewportSize({ width: 743, height: 900 });
    await expect(results).toBeHidden();
    await expect(page.getByRole("region", { name: "현재 진행 중" }).locator("a.isg-event")).toHaveCount(13);
    await expect(page.getByRole("region", { name: "현재 진행 중" })).toBeVisible();
  });
});

test.describe("/events/[id]", () => {
  test("결과형: 첫 요청 뒤 HTML 에 머리(전투 수 · 브롤러 셋) · 첫 행 역할 · 승률과 전체 대비가 있다", async ({ request }) => {
    const res = await request.get(RESULT_EVENT);
    expect(res.status()).toBe(200);
    const html = await res.text();
    const hero = html.slice(html.indexOf('<section class="isg-maphero isg-mode" data-mode="brawl-ball"'), html.indexOf("</section>"));
    expect(textOf(hero)).toContain("290,962전투 · 최근 업데이트: ");
    // 전체 대비가 큰 순서의 셋.
    const best = hero.slice(hero.indexOf("평소보다 승률이 높은 브롤러"));
    expect(best.match(/isg-maphero__pick-name">([^<]+)</g)?.map((m) => m.slice(m.indexOf(">") + 1, -1))).toEqual(["롤라", "앰버", "코스모"]);
    expect(best.match(/<strong>[^<]+/g)?.map((m) => m.slice("<strong>".length))).toEqual(["+8.8%p", "+5.7%p", "+5.4%p"]);
    expect(html.match(/class="isg-table__link"/g)?.length).toBe(109);
    const first = html.slice(html.indexOf('class="isg-table__row"'), html.indexOf('class="isg-table__detail"'));
    expect(first).toContain('aria-label="선더 프로그"');
    expect(first).toContain(">71.6%<");
    expect(first).toContain('isg-table__role-name">투척수<');
    expect(first).toMatch(/isg-table__diff--up[^>]*title="전체 승률 67\.6%"[^>]*>\+4\.0%p</);
    expect(html).not.toContain("함께하면 좋은 브롤러");
    expect(html).not.toContain('aria-busy="true"');
  });

  test("순위형: 평균 순위 · 전투, 머리에 전체 전투 수와 브롤러 셋이 없다", async ({ request }) => {
    const html = await (await request.get(RANK_EVENT)).text();
    const first = html.slice(html.indexOf('class="isg-table__row"'));
    expect(first.slice(0, first.indexOf("</tr>"))).toMatch(/aria-label="쉘리"[\s\S]*>3\.2위<[\s\S]*>1,200</);
    expect(textOf(html)).toContain("최근 업데이트: ");
    expect(textOf(html)).not.toMatch(/\d전투 · 최근 업데이트/);
    expect(html).not.toContain("평소보다 승률이 높은 브롤러");
    expect(html).not.toContain("isg-table__toggle");
  });

  test("통계 미지원 모드: 머리와 상태 문구만, 브롤러 셋 · 필터 줄 없음", async ({ request }) => {
    const html = await (await request.get(UNSUPPORTED_EVENT)).text();
    expect(html).toContain("이 모드는 통계를 제공하지 않아요");
    expect(html).not.toContain("평소보다 승률이 높은 브롤러");
    expect(html).not.toContain('class="isg-filterbar"');
    expect(html).not.toContain("<table");
  });

  test("없는 이벤트 · 숫자 아닌 id 는 404 와 이벤트 없음 화면", async ({ request }) => {
    for (const path of ["/events/99999999", "/events/abc"]) {
      const res = await request.get(path);
      expect(res.status()).toBe(404);
      expect(await res.text()).toContain("이벤트를 찾을 수 없어요");
    }
  });

  for (const width of WIDTHS) {
    test(`${width}px: 가로 넘침이 없다(결과형 · 순위형)`, async ({ page }) => {
      for (const path of [RESULT_EVENT, RANK_EVENT]) {
        await open(page, path, width);
        await expect(page.getByRole("table", { name: "이벤트 통계" })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      }
    });
  }

  for (const width of WIDTHS.filter((w) => w < 744)) {
    test(`${width}px: 누르는 대상이 44px 이상이다(펼친 행 포함)`, async ({ page }) => {
      await open(page, RESULT_EVENT, width);
      await page.getByRole("button", { name: "선더 프로그 더 보기" }).click();
      await expect(page.locator("tr.isg-table__detail:not([hidden])").first()).toBeVisible();
      expect(await smallTargets(page)).toEqual([]);
      await open(page, RANK_EVENT, width);
      await expect(page.getByRole("table", { name: "이벤트 통계" })).toBeVisible();
      expect(await smallTargets(page)).toEqual([]);
    });
  }

  test("머리의 브롤러를 누르면 그 브롤러 상세로 간다", async ({ page }) => {
    await open(page, RESULT_EVENT, 390);
    await page.getByRole("region", { name: "인기 급증" }).getByRole("link", { name: /롤라/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "롤라" })).toBeVisible();
    await expect(page).toHaveURL(/\/brawlers\/\d+$/);
  });

  test("743 → 744: 경로는 744 이상에만, 펼침 단추는 744 미만에만", async ({ page }) => {
    await open(page, RESULT_EVENT, 743);
    await expect(page.getByRole("navigation", { name: "경로" })).toBeHidden();
    await expect(page.getByRole("button", { name: "선더 프로그 더 보기" })).toBeVisible();
    await page.setViewportSize({ width: 744, height: 900 });
    await expect(page.getByRole("navigation", { name: "경로" })).toBeVisible();
    await expect(page.getByRole("button", { name: "선더 프로그 더 보기" })).toBeHidden();
  });

  test("티어를 바꿔도 이 쪽의 RSC 요청이 없고 두 통계만 다시 받는다", async ({ page }) => {
    await open(page, RESULT_EVENT, 1440);
    await expect(page.getByRole("table", { name: "이벤트 통계" })).toBeVisible();
    const rsc: string[] = [];
    const stats: string[] = [];
    // 티어를 고른 뒤의 요청만 센다: ISR 쪽이 60초보다 오래됐으면 마운트에 기본 조건 통계를 다시 받는다(initialDataUpdatedAt).
    let picked = false;
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.searchParams.has("_rsc") && url.pathname === RESULT_EVENT) rsc.push(r.url());
      if (picked && url.pathname === "/v1/statistics/brawler/result") stats.push(url.search);
    });
    await page.getByRole("combobox", { name: /티어 구간/ }).click();
    picked = true;
    await page.getByRole("option", { name: "트로피 2,000+" }).click();
    await expect(page).toHaveURL(/tier=TROPHY_2000_PLUS/);
    await expect(page.getByRole("table", { name: "이벤트 통계" })).not.toHaveAttribute("aria-busy", "true");
    expect(stats).toHaveLength(2);
    expect(stats.every((s) => s.includes("tierRange=TROPHY_2000_PLUS"))).toBe(true);
    expect(rsc).toEqual([]);
  });
});

// 경쟁전 밴률: 픽스처 API 는 경쟁전 구간에만 banRate 를 준다(이벤트를 가리지 않는다).
test("1440px 결과형: 마스터+ 면 픽률 뒤 · 전체 대비 앞에 밴률 열, 기본 조건에는 없다", async ({ page }) => {
  await open(page, RESULT_EVENT, 1440);
  const table = page.getByRole("table", { name: "이벤트 통계" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader", { name: /밴률/ })).toHaveCount(0);
  await open(page, `${RESULT_EVENT}?tier=RANKED_MASTERS_PLUS`, 1440);
  await expect(table.getByRole("columnheader", { name: /밴률/ })).toBeVisible();
  const heads = (await table.getByRole("columnheader").allTextContents()).map((t) => t.trim());
  const at = heads.indexOf("픽률");
  expect(heads.slice(at, at + 3)).toEqual(["픽률", "밴률", "전체 대비"]);
});

test("390px 결과형: 마스터+ 에서 첫 행을 펼치면 첫 항목이 밴률이다", async ({ page }) => {
  await open(page, `${RESULT_EVENT}?tier=RANKED_MASTERS_PLUS`, 390);
  const table = page.getByRole("table", { name: "이벤트 통계" });
  await expect(table).toBeVisible();
  await expect(table).not.toHaveAttribute("aria-busy", "true");
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
  await table.locator(".isg-table__toggle").first().click();
  await expect(table.locator(".isg-table__detail:not([hidden]) dt").first()).toHaveText("밴률");
});
