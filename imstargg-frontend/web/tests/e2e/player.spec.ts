import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * `/players/[tag]` · `/players/[tag]/brawlers` · 없음 화면 픽스처 빌드 확인(화면 태스크 틀 7). 요청 때 그리는 쪽이라 첫 요청의 HTML 을 본다.
 * 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * - 첫 HTML: playerOk 머리 이름 · '최근 N전투 · W승 L패' · 첫 전투 행, 브롤러 탭 표 행, 두 탭의 OG 그림. playerNew 는 [불러오기].
 * - 갱신 전이(픽스처 서버 시나리오, 갱신 상태를 처음으로 돌리고 차례로): 없음 → 불러오기 → 상세(두 탭), 랭킹에서 누르면 저절로, 게임에 없는 태그 → [다시 검색],
 *   실패 → [다시 시도], 머리의 갱신 지연 → [다시 시도]. 다른 스펙 파일에 두지 않는다: 같은 목 서버의 플레이어 갱신을 지우는 초기화가
 *   다른 일꾼에서 겹치면 서로의 전이를 지운다(직렬은 한 파일 안에서만 지켜진다).
 * - 360 · 390 · 743 · 744 · 1023 · 1024 · 1190 · 1440 가로 넘침 0(펼친 전투 포함. 전투 줄은 카드 안에서도 잰다), 없음 화면 360 · 390 · 743 · 744 · 1024 · 1440, 744 미만 누르는 대상 44px 이상.
 * - 360 · 1440 머리의 '상위 N%' 그림이 글자와 같은 줄이고 경쟁전 점수가 하나만 보인다. 띠는 헤더에 붙고 기록 띠가 32px 걸친다.
 */

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../../../shared/tests/fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const url = (tag: string, tab = "") => `/players/${encodeURIComponent(tag)}${tab}`;
const OK = url(TAGS.playerOk);
const OK_BRAWLERS = url(TAGS.playerOk, "/brawlers");
/** 1190: 배틀 탭의 사이드가 전투 칼럼 옆에 붙기 시작하는 폭. */
const WIDTHS = [360, 390, 743, 744, 1023, 1024, 1190, 1440];
const MOCK = "http://127.0.0.1:4010";

async function open(page: Page, target: string, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(target);
  // 버튼을 누르기 전에 수화를 기다린다: 서버가 그린 단추를 수화 전에 누르면 아무 일도 없다(갱신 시험이 가끔 실패했다).
  // networkidle 은 쓰지 않는다: 셸의 아직 없는 주소(/rankings · /search) 미리 받기가 끝나지 않아 기다림이 풀리지 않는다.
  // 쪽 안의 단추가 모두 React 처리기를 받았으면 수화가 끝난 것이다.
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll("main button"));
    return buttons.length > 0 && buttons.every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps")));
  });
}

/**
 * 744 미만 누르는 대상 높이. 보드의 선수 이름 링크(`.l-player__link::after`)처럼 덮개가 줄 · 카드 전체를 누르는 자리로 만드는
 * 링크는 그 덮개(위치를 잡은 조상)의 높이를 잰다 — 실제로 누를 수 있는 높이다.
 */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("[role=button],a,button,[role=option],summary"))) {
      let r = el.getBoundingClientRect();
      // 보이지 않는 것(접힌 펼침 · isg-sr 1px · display:none)은 뺀다.
      if (r.width <= 1 || r.height <= 1 || getComputedStyle(el).visibility === "hidden") continue;
      const after = getComputedStyle(el, "::after");
      if (after.position === "absolute" && after.content !== "none" && el.offsetParent) {
        r = (el.offsetParent as HTMLElement).getBoundingClientRect();
      }
      // 펼친 내용이 움직이는 동안의 소수점 오차(43.99…)는 작은 것이 아니다.
      if (r.height < 43.9) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}" ${Math.round(r.height)}px`);
    }
    return out;
  });
}

/** 펼침 움직임(README '위에서 4px, 0.18초')이 끝난 뒤 잰다: 움직이는 동안 높이가 44 아래로 잡힌다. */
async function settle(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
}

async function resetRenewals() {
  // 플레이어 갱신만 지운다: 클럽 스펙이 다른 일꾼에서 같은 목 서버를 쓴다.
  const res = await fetch(`${MOCK}/__control/reset?type=player`, { method: "POST" });
  expect(res.status).toBe(200);
}

test.describe("/players/[tag] 첫 HTML", () => {
  test("playerOk 배틀 탭: 머리 이름 · 최근 N전투 승패 · 첫 전투 행 · OG 그림", async ({ request }) => {
    const res = await request.get(OK);
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toMatch(/<h1 id="player-name"[^>]*>방랑하는고래<\/h1>/);
    // 픽스처 첫 25전투 중 결과 · 순위가 없는 넷을 빼고 21전투.
    expect(html).toContain('<p class="isg-recent__title">최근 21전투 · <strong>7승 4무 10패</strong>');
    expect(html).toContain("41%");
    const first = html.slice(html.indexOf('<li class="isg-result-row"'));
    const row = first.slice(0, first.indexOf("</li>"));
    expect(row).toContain('data-result="defeat"');
    expect(row).toContain(">브롤볼<");
    expect(row).toContain(">인기 급증<");
    expect(row).toContain(">경쟁전<");
    expect(html.match(/<li class="isg-result-row"/g)?.length).toBe(25);
    expect(html).toContain('<nav class="isg-tabs" aria-label="플레이어 보기">');
    expect(html).toMatch(/property="og:image" content="[^"]*\/opengraph-image/);
    expect(html).toContain("K/D · 피해");
    for (const text of ["5 / 2", "965,354", "처치 5, 사망 2, 피해량 965,354"]) expect(row).toContain(text);
    // 그리지 않는 것: 유형 칩 · 모드 셀렉트.
    expect(html).not.toContain('aria-label="전투 유형"');
    expect(html).not.toContain("전체 모드");
  });

  test("playerOk 브롤러 탭: 같은 머리 · 역할 칸 · 보유 브롤러 표 · 같은 OG 그림", async ({ request }) => {
    const res = await request.get(OK_BRAWLERS);
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toMatch(/<h1 id="player-name"[^>]*>방랑하는고래<\/h1>/);
    expect(html).toContain('class="isg-roles"');
    expect(html.match(/class="isg-table__link"/g)?.length).toBe(14);
    // 공통 로더의 백분위가 표까지 내려온다: 픽스처의 브록(16000003) 트로피 상위 "10.00" 이 데스크탑 칸에 글자 그대로.
    const brock = html.slice(html.indexOf('data-row-key="16000003"'));
    expect(brock.slice(0, brock.indexOf("</tr>"))).toContain('<td class="isg-num isg-col-desktop">10.00%</td>');
    expect(html).toMatch(/property="og:image" content="[^"]*\/players\/%232LYV0CGPJ\/opengraph-image"/);
    expect(html).toMatch(/name="twitter:image" content="[^"]*\/players\/%232LYV0CGPJ\/twitter-image"/);
  });

  test("OG · 트위터 그림 주소는 그림을 낸다", async ({ request }) => {
    for (const name of ["opengraph-image", "twitter-image"]) {
      const res = await request.get(`${OK}/${name}`);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
    }
  });

  // 주소로 들어온 잘못된 태그는 API 를 부르지 않고 '게임에 없는 태그' 다: 영숫자 밖 문자(백엔드 500) · 게임 문자 밖 영숫자(O, 백엔드 404).
  for (const [name, target] of [
    ["영숫자 밖 문자", "/players/abc!"],
    ["게임 문자 밖 영숫자(O)", url("#PO0L", "/brawlers")],
  ]) {
    test(`${name}(${target}): 200 · '게임에 없는 플레이어 태그예요' · [불러오기] 없음 · 색인 안 함`, async ({ request }) => {
      const res = await request.get(target);
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).toContain("게임에 없는 플레이어 태그예요");
      expect(html).not.toContain("플레이어 불러오기");
      expect(html).not.toContain('class="isg-tabs"');
      expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
    });
  }
});

test.describe("없음 화면과 갱신 전이", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(resetRenewals);

  test("playerNew 첫 HTML 은 200 · 머리 대신 [불러오기](두 탭 모두)", async ({ request }) => {
    for (const target of [url(TAGS.playerNew), url(TAGS.playerNew, "/brawlers")]) {
      const res = await request.get(target);
      expect(res.status()).toBe(200);
      const html = await res.text();
      expect(html).toContain("플레이어 기록이 아직 없어요");
      expect(html).toContain(`aria-label="${TAGS.playerNew} 플레이어 불러오기"`);
      expect(html).not.toContain('class="isg-tabs"');
    }
  });

  test("playerNew: 불러오기 → 상세 머리로 바뀐다", async ({ page }) => {
    await open(page, url(TAGS.playerNew), 1440);
    await page.getByRole("button", { name: `${TAGS.playerNew} 플레이어 불러오기` }).click();
    await expect(page.getByRole("navigation", { name: "플레이어 보기" })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("h1#player-name")).not.toBeEmpty();
  });

  // 픽스처의 목록에는 저장되지 않은 플레이어가 없어, 한국 랭킹 응답의 첫 줄을 playerNew 로 바꿔 낸다.
  test("랭킹에서 누른 저장되지 않은 플레이어(playerNew)는 [불러오기] 없이 상세가 된다", async ({ page }) => {
    await page.route(/\/v1\/ranking\/players\?country=kr$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { content: { player: { tag: string; name: string } }[] };
      Object.assign(body.content[0].player, { tag: TAGS.playerNew, name: "목록에서 누른 플레이어" });
      await route.fulfill({ response, json: body });
    });
    await open(page, "/rankings", 1440);
    await page.getByRole("combobox", { name: /국가/ }).click();
    await page.getByRole("option", { name: "한국" }).click();
    await page.getByRole("link", { name: "목록에서 누른 플레이어", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${url(TAGS.playerNew)}$`));
    await expect(page.locator("h1#player-name")).not.toBeEmpty({ timeout: 15_000 });
  });

  test("주소로 바로 연 playerNew 는 저절로 불러오지 않는다", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "POST" && new URL(req.url()).pathname.endsWith("/renewal")) posts.push(req.url());
    });
    await open(page, url(TAGS.playerNew), 1440);
    await page.waitForTimeout(1_000);
    expect(posts).toEqual([]);
    await expect(page.getByRole("button", { name: `${TAGS.playerNew} 플레이어 불러오기` })).toBeEnabled();
    await expect(page.locator("h1#player-name")).toHaveCount(0);
  });

  test("playerNew 브롤러 탭: 불러오기 → 보유 브롤러 표로 바뀐다", async ({ page }) => {
    await open(page, url(TAGS.playerNew, "/brawlers"), 1440);
    await page.getByRole("button", { name: `${TAGS.playerNew} 플레이어 불러오기` }).click();
    await expect(page.getByRole("table", { name: "보유 브롤러" })).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(new RegExp(`${url(TAGS.playerNew, "/brawlers")}$`));
    await expect(page.getByRole("navigation", { name: "플레이어 보기" })).toBeVisible();
  });

  test("playerMissing: 불러오기 → 게임에 없는 태그(태그를 채운 검색 칸) → [다시 검색] 은 그 태그의 /search → 다시 들어오면 [불러오기]", async ({ page }) => {
    await open(page, url(TAGS.playerMissing), 390);
    await page.getByRole("button", { name: `${TAGS.playerMissing} 플레이어 불러오기` }).click();
    await expect(page.getByRole("heading", { name: "게임에 없는 플레이어 태그예요" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("searchbox", { name: "플레이어 태그" })).toHaveValue(TAGS.playerMissing);
    await expect(page.getByRole("link", { name: "다시 검색" })).toHaveAttribute("href", `/search?q=${encodeURIComponent(TAGS.playerMissing)}`);
    await page.getByRole("link", { name: "다시 검색" }).click();
    await expect(page).toHaveURL(new RegExp(`/search\\?q=${encodeURIComponent(TAGS.playerMissing)}$`));
    await page.getByRole("link", { name: `${TAGS.playerMissing} 플레이어 불러오기` }).click();
    await expect(page).toHaveURL(new RegExp(`${url(TAGS.playerMissing)}$`));
    await expect(page.getByRole("button", { name: `${TAGS.playerMissing} 플레이어 불러오기` })).toBeEnabled();
    await page.reload();
    await expect(page.getByRole("button", { name: `${TAGS.playerMissing} 플레이어 불러오기` })).toBeEnabled();
  });

  /** 이 쪽의 갱신 요청(POST)을 기다린다. */
  const renewalPost = (page: Page) =>
    page.waitForRequest((req) => req.method() === "POST" && /\/v1\/players\/[^/]+\/renewal$/.test(new URL(req.url()).pathname));

  test("playerFailed: 불러오기 → 불러오지 못했어요 + [다시 시도] → 갱신을 다시 요청하고 다시 실패 화면", async ({ page }) => {
    await open(page, url(TAGS.playerFailed), 1440);
    await page.getByRole("button", { name: `${TAGS.playerFailed} 플레이어 불러오기` }).click();
    await expect(page.getByText("불러오지 못했어요")).toBeVisible({ timeout: 15_000 });
    const retried = renewalPost(page);
    await page.getByRole("button", { name: "다시 시도" }).click();
    await retried;
    await expect(page.getByText("불러오지 못했어요")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
  });

  test("playerDelayed(프로필 있음): 전적 갱신 → 진행 중 → 지연 문구 + [다시 시도] → 갱신을 다시 요청하고 다시 지연 문구", async ({ page }) => {
    await open(page, url(TAGS.playerDelayed), 1440);
    await page.getByRole("button", { name: "전적 갱신" }).click();
    await expect(page.getByText("갱신이 지연되고 있어요")).toBeVisible({ timeout: 15_000 });
    const retried = renewalPost(page);
    await page.getByRole("button", { name: "다시 시도" }).click();
    await retried;
    await expect(page.getByText("갱신이 지연되고 있어요")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
  });

  for (const width of [360, 390, 743, 744, 1024, 1440]) {
    test(`${width}px: 없음 화면 가로 넘침 0${width < 744 ? " · 누르는 대상 44px" : ""}`, async ({ page }) => {
      await open(page, url(TAGS.playerNew), width);
      await expect(page.getByRole("heading", { name: "플레이어 기록이 아직 없어요" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      if (width < 744) expect(await smallTargets(page)).toEqual([]);
    });
  }
});

test.describe("/players/[tag] 모양", () => {
  /** 브롤볼(전투 수치 · 밴) · 핫존(5대5) · 녹아웃(값 없음) · 솔로 쇼다운(순위 카드)을 하나씩 편다. */
  async function expandBattles(page: Page) {
    for (const mode of ["브롤볼", "핫존", "녹아웃", "솔로 쇼다운"]) {
      await page.getByRole("button", { name: new RegExp(`^${mode} .*팀 상세$`) }).first().click();
    }
    await expect(page.getByRole("region", { name: /^우리 팀/ })).toHaveCount(3);
  }

  /**
   * 칸이 줄이나 카드 안쪽(여백 뺀 자리)의 오른쪽 끝을 넘는 전투 줄 · 선수 줄. 카드가 넘친 것을 가려 문서 폭으로는 보이지 않고, 줄은 grid 라 내용만큼 함께 늘어나
   * 줄의 끝만으로도 보이지 않는다. 핀 묶음은 넘치면 자르는 것이 정한 모양이라 뺀다.
   */
  async function overflowingRows(page: Page): Promise<string[]> {
    return page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll<HTMLElement>(".isg-result-row > div:first-child, .isg-result-row section li"));
      return rows.flatMap((row) => {
        const card = row.closest("section")!;
        const inset = [card, row.closest("ol, ul")!].reduce((sum, el) => sum + parseFloat(getComputedStyle(el).paddingRight), 0);
        const edge = Math.min(row.getBoundingClientRect().right, card.getBoundingClientRect().right - inset) + 0.5;
        const over = Array.from(row.querySelectorAll<HTMLElement>("*")).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1 && r.right > edge && el.closest(".isg-avatar-group") === null;
        });
        return over.length > 0 ? [`${(row.textContent ?? "").slice(0, 40)} | ${over[0].className}`] : [];
      });
    });
  }

  for (const width of WIDTHS) {
    test(`${width}px: 배틀 탭(전투 넷을 편 뒤) · 브롤러 탭 가로 넘침이 없다`, async ({ page }) => {
      await open(page, OK, width);
      await expandBattles(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      expect(await overflowingRows(page)).toEqual([]);
      await open(page, OK_BRAWLERS, width);
      await expect(page.getByRole("table", { name: "보유 브롤러" })).toBeVisible();
      if (width < 744) await page.getByRole("button", { name: /더 보기$/ }).first().click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }

  test("값이 없는 전투의 '–' 는 744 이상에만 있고, 미만의 둘째 줄에는 없다", async ({ page }) => {
    await open(page, OK, 390);
    const missing = page.locator(".isg-result-row").getByText("처치 · 사망 · 피해량 기록 없음").locator("..");
    expect(await missing.count()).toBeGreaterThan(0);
    await expect(missing.filter({ visible: true })).toHaveCount(0);
    await page.setViewportSize({ width: 744, height: 900 });
    await expect(missing.filter({ visible: true })).toHaveCount(await missing.count());
  });

  test("744px: 열이 다섯인 팀 표는 위아래로 쌓여 선수 이름이 보인다(폭 80 이상이거나 잘리지 않는다)", async ({ page }) => {
    await open(page, OK, 744);
    await expandBattles(page);
    const hidden = await page.locator(".isg-result-row").first().locator("section li a").evaluateAll((links) =>
      links.filter((a) => a.clientWidth < 80 && a.scrollWidth > a.clientWidth).map((a) => `${a.textContent} ${a.clientWidth}px`),
    );
    expect(hidden).toEqual([]);
    const tops = await page.locator(".isg-result-row").first().locator("section").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    expect(tops[1]).toBeGreaterThan(tops[0]);
  });

  for (const width of WIDTHS.filter((w) => w < 744)) {
    test(`${width}px: 누르는 대상이 44px 이상이다(펼친 전투 · 펼친 역할 칸 · 펼친 브롤러 행 포함)`, async ({ page }) => {
      await open(page, OK, width);
      await expandBattles(page);
      await settle(page);
      expect(await smallTargets(page)).toEqual([]);
      await open(page, OK_BRAWLERS, width);
      await page.locator(".isg-rolefold summary").click();
      await expect(page.getByRole("radiogroup", { name: "역할" })).toBeVisible();
      await page.getByRole("button", { name: /더 보기$/ }).first().click();
      await expect(page.locator("tr.isg-table__detail:not([hidden])").first()).toBeVisible();
      await settle(page);
      expect(await smallTargets(page)).toEqual([]);
    });
  }

  test("390px: 역할은 한 줄로 접혀 있고, 펼쳐 고르면 접히며 포커스가 줄로 간다. 화살표로 옮길 때는 접지 않고 Space 로 접는다", async ({ page }) => {
    await open(page, OK_BRAWLERS, 390);
    const line = page.locator(".isg-rolefold summary");
    const roles = page.getByRole("radiogroup", { name: "역할" });
    const rows = page.locator("tbody .isg-table__row");
    await expect(line).toContainText("전체 역할");
    await expect(roles).toBeHidden();

    await line.click();
    await expect(roles).toBeVisible();
    await page.getByRole("radio", { name: /대미지 딜러/ }).click();
    await expect(roles).toBeHidden();
    await expect(line).toBeFocused();
    await expect(line).toContainText("대미지 딜러");
    const damage = await rows.count();

    await page.keyboard.press("Enter");
    await expect(roles).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("radio", { name: /대미지 딜러/ })).toBeFocused();
    // Radix 는 화살표가 눌린 동안 포커스가 옮겨 간 칸을 고른다: 누른 채로 기다렸다가 뗀다.
    await page.keyboard.down("ArrowLeft");
    await expect(page.getByRole("radio", { name: /탱커/ })).toBeChecked();
    await page.keyboard.up("ArrowLeft");
    await expect(roles).toBeVisible();
    expect(await rows.count()).not.toBe(damage);
    await page.keyboard.press("Space");
    await expect(roles).toBeHidden();
    await expect(line).toBeFocused();
    await expect(line).toContainText("탱커");
  });

  test("744px: 역할은 접지 않고(줄 없음) 골라도 포커스가 칸에 남는다", async ({ page }) => {
    await open(page, OK_BRAWLERS, 744);
    await expect(page.locator(".isg-rolefold summary")).toBeHidden();
    const tank = page.getByRole("radio", { name: /탱커/ });
    await tank.click();
    await expect(tank).toBeChecked();
    await expect(tank).toBeFocused();
  });

  test("390px: 시즌 셀렉트는 전투 유형과 한 줄이고, 이름 칸과 정렬이 그 아래 한 줄이다", async ({ page }) => {
    await open(page, OK_BRAWLERS, 390);
    const top = async (el: ReturnType<Page["locator"]>) => Math.round((await el.boundingBox())!.y);
    const type = page.getByRole("radiogroup", { name: "전투 유형" });
    const name = page.locator("main .isg-search");
    expect(await top(page.getByRole("combobox", { name: /시즌/ }))).toBe(await top(type));
    expect(await top(page.getByRole("combobox", { name: /정렬/ }))).toBe(await top(name));
    expect(await top(name)).toBeGreaterThan(await top(type));
  });

  const record = (page: Page, label: RegExp) =>
    page.locator(".isg-profile__record").filter({ has: page.locator(".isg-profile__label", { hasText: label }) });

  test("머리의 기록 칸은 390 에서 둘 · 744 에서 2×2 · 1024 에서 네 칸 한 줄. 743 → 744: 아래 두 줄이 사라지고 모드별 승률은 접는 카드 → 사이드 카드", async ({ page }) => {
    const tops = async () =>
      page.locator(".isg-profile__record").evaluateAll((els) => els.filter((e) => e.getClientRects().length > 0).map((e) => Math.round(e.getBoundingClientRect().top)));
    await open(page, OK, 390);
    expect(await tops()).toHaveLength(2);
    expect(new Set(await tops()).size).toBe(1);
    await page.setViewportSize({ width: 743, height: 900 });
    await expect(page.getByText("쇼다운 승")).toBeVisible();
    await expect(record(page, /^승리$/)).toBeHidden();
    await expect(page.locator("details.isg-card--fold")).toBeVisible();
    await page.setViewportSize({ width: 744, height: 900 });
    await expect(page.getByText("쇼다운 승")).toBeHidden();
    await expect(record(page, /^승리$/)).toBeVisible();
    await expect(page.locator("details.isg-card--fold")).toBeHidden();
    await expect(page.getByRole("heading", { name: "모드별 승률" })).toBeVisible();
    expect(await tops()).toHaveLength(4);
    expect(new Set(await tops()).size).toBe(2);
    await page.setViewportSize({ width: 1024, height: 900 });
    expect(await tops()).toHaveLength(4);
    expect(new Set(await tops()).size).toBe(1);
  });

  for (const width of WIDTHS) {
    test(`${width}px: 머리의 띠는 헤더에 붙고 화면 폭을 다 쓰며 기록 띠가 32px 걸친다`, async ({ page }) => {
      await open(page, OK, width);
      const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
      const header = await box("header");
      const band = await box(".isg-profile__band");
      const records = await box(".isg-profile__records");
      expect(Math.round(band.y)).toBe(Math.round(header.y + header.height));
      expect(Math.round(band.width)).toBe(await page.evaluate(() => document.documentElement.clientWidth));
      expect(Math.round(band.y + band.height - records.y)).toBe(32);
    });
  }

  for (const width of [360, 1440]) {
    test(`${width}px: 머리의 '상위 N%' 는 그림과 글자가 한 줄이고 경쟁전 점수는 하나만 보인다`, async ({ page }) => {
      await open(page, OK, width);
      for (const [cell, percent] of [
        [record(page, /^트로피$/), "상위 64.20%"],
        [record(page, /^경쟁전/), "상위 0.35%"],
      ] as const) {
        const line = cell.locator(".isg-profile__sub", { hasText: percent });
        await expect(line).toBeVisible();
        const icon = (await line.locator("img").boundingBox())!;
        const text = (await line.getByText(percent).first().boundingBox())!;
        expect(icon.y).toBeGreaterThanOrEqual(text.y - 2);
        expect(icon.y + icon.height).toBeLessThanOrEqual(text.y + 22);
      }
      const scores = await record(page, /^경쟁전/)
        .locator(".isg-profile__aside, .isg-profile__narrow")
        .evaluateAll((els) => els.filter((e) => e.getClientRects().length > 0 && e.textContent!.includes("763")).length);
      expect(scores).toBe(1);
    });
  }

  test("390: 첫 화면에 방금 한 판(첫 전투 행)이 든다", async ({ page }) => {
    await open(page, OK, 390);
    const row = page.locator("li.isg-result-row").first();
    const box = (await row.boundingBox())!;
    // 결정 기록 `design-mockups/project/docs/DECISIONS.md` 64장: 첫 전투 행 아래가 상단 바 아래 788(= 화면 높이 안). 이 화면은 유형 칩이 없어 그보다 위다.
    expect(box.y + box.height).toBeLessThanOrEqual(900);
  });

  test("더 보기 · 탭 전환: 브롤러 탭의 유형을 바꾸면 주소 type=ranked 와 시즌 셀렉트", async ({ page }) => {
    await open(page, OK, 1440);
    const more = page.getByRole("button", { name: "더 보기" });
    await more.click();
    await expect(page.locator("li.isg-result-row")).toHaveCount(30);
    await expect(page.getByText("더 이상 기록이 없어요")).toBeVisible();
    await page.getByRole("navigation", { name: "플레이어 보기" }).getByRole("link", { name: /브롤러/ }).click();
    await expect(page.getByRole("table", { name: "보유 브롤러" })).toBeVisible();
    await page.getByRole("radio", { name: "경쟁전" }).click();
    await expect(page).toHaveURL(/type=ranked/);
    await expect(page.getByRole("combobox", { name: /시즌 13/ })).toBeVisible();
  });
});

test.describe("갱신 완료", () => {
  // playerOk 는 목 서버에서 늘 완료라 갱신 상태 초기화(위 직렬 묶음)와 상관없다: 요청 응답은 진행 중, 다음 조회는 요청 뒤 시각의 완료다.
  // 완료되면 RenewalButton 이 router.refresh() 로 서버 화면을 다시 받는다. 그 뒤에도 버튼이 다시 붙지 않고 '갱신했어요'가 남아야 한다.
  // 다시 받은 서버 화면이 실제로 붙었는지 보려고 그 RSC 응답의 이름(머리 h1)을 같은 바이트 길이의 다른 이름으로 바꿔 돌려준다.
  test("playerOk: 누른 갱신이 완료되면 '갱신했어요'(data-state=done · 알림 글자)이고, 서버 화면을 다시 받은 뒤에도 남는다. 버튼의 그림은 잠깐 체크다", async ({ page }) => {
    // 마운트 때 다시 읽는 갱신 상태 조회(브라우저 → 목 API). 이 응답이 오기 전에 누르지 않는다: 시험이 경합에 기대지 않게.
    const mountRenewal = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        decodeURIComponent(new URL(res.url()).pathname) === `/v1/players/${TAGS.playerOk}/renewal`,
    );
    await open(page, OK, 1440);
    await mountRenewal;
    const name = page.locator("h1#player-name");
    await expect(name).toHaveText("방랑하는고래");
    const refresh = page.locator(".isg-refresh");
    await expect(refresh).toHaveAttribute("data-state", "ready");
    await expect(refresh.getByRole("status")).toHaveText("");
    // 상태가 바뀔 때마다 적는다. 같은 노드에 표시를 달아 다시 붙지 않았는지도 본다.
    await refresh.evaluate((el) => {
      const w = window as unknown as { __refreshStates: (string | null)[] };
      w.__refreshStates = [el.getAttribute("data-state")];
      el.setAttribute("data-e2e-node", "kept");
      new MutationObserver(() => w.__refreshStates.push(el.getAttribute("data-state"))).observe(el, {
        attributes: true,
        attributeFilter: ["data-state"],
      });
    });
    // 버튼의 그림이 바뀐 차례도 적는다(체크는 2초뿐이라 그때를 맞춰 보지 않는다).
    await refresh.getByRole("button").evaluate((button) => {
      const w = window as unknown as { __icons: string[] };
      const icon = () => button.querySelector("svg")!.classList[1].replace("lucide-", "");
      w.__icons = [icon()];
      new MutationObserver(() => w.__icons.push(icon())).observe(button, { childList: true });
    });

    // 완료 뒤의 router.refresh(): 이 쪽 주소의 RSC 요청(미리 받기 아님).
    let refreshed = 0;
    await page.route(
      () => true,
      async (route) => {
        const req = route.request();
        const sent = req.headers();
        const isRefresh =
          decodeURIComponent(new URL(req.url()).pathname) === `/players/${TAGS.playerOk}` && sent["rsc"] === "1" && !sent["next-router-prefetch"];
        if (!isRefresh) return route.fallback();
        refreshed += 1;
        const res = await route.fetch();
        const body = (await res.text()).replaceAll("방랑하는고래", "새로받은고래");
        // 돌려줄 본문은 압축을 푼 글자라 압축 · 길이 머리는 뺀다.
        const headers = Object.fromEntries(
          Object.entries(res.headers()).filter(([key]) => !["content-encoding", "content-length", "transfer-encoding"].includes(key)),
        );
        await route.fulfill({ status: res.status(), headers, body });
      },
    );
    await page.getByRole("button", { name: "전적 갱신" }).click();
    await expect(refresh).toHaveAttribute("data-state", "done", { timeout: 15_000 });
    await expect(refresh.locator(".isg-refresh__meta")).toHaveText("갱신했어요");
    await expect(refresh.getByRole("status")).toHaveText("갱신했어요");

    // 다시 받은 서버 화면이 붙었다(머리 이름이 바뀐 응답의 것).
    await expect(name).toHaveText("새로받은고래");
    expect(refreshed).toBeGreaterThan(0);
    await expect(page.locator('.isg-refresh[data-e2e-node="kept"]')).toHaveCount(1);
    await expect(refresh).toHaveAttribute("data-state", "done");
    await expect(refresh.locator(".isg-refresh__meta")).toHaveText("갱신했어요");
    await expect(refresh.getByRole("status")).toHaveText("갱신했어요");
    // 상태 기록은 안정된 뒤에 본다(바로 읽으면 마지막 바뀜이 아직 적히지 않았을 수 있다).
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __refreshStates: string[] }).__refreshStates))
      .toEqual(["ready", "running", "done"]);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __icons: string[] }).__icons))
      .toEqual(["refresh-cw", "loader-circle", "check", "refresh-cw"]);
  });
});
