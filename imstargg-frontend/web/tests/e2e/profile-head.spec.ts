import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * 플레이어 · 클럽 머리(ProfileHero)의 얼굴 줄: 휴대폰 폭에서 갱신 상태가 바뀌어도 갱신 버튼 · 문구가 이름 · 태그 · 복사 버튼 · 유형 칩과
 * 겹치지 않고, 이름 자리가 README ProfileHero 의 100px 아래로 눌리지 않는다. 쪽 폭을 넘지 않는 겹침이라 overflow.spec 의 가로 넘침으로는 잡히지 않는다.
 * 갱신 응답만 바꿔 여섯 상태를 만든다. 지난 갱신은 가장 긴 글자(날짜 '2026.11.24')가 나오도록 30일 전이다.
 */

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../../../shared/tests/fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const WIDTHS = [360, 390, 430];
const MIN_NAME_WIDTH = 100;
const DAY_MS = 86_400_000;

type Renewal = { status: string; progressing: boolean; canRenew: boolean; renewedAt: string | null };

const COMPLETED = (renewedAt: Date): Renewal => ({ status: "COMPLETED", progressing: false, canRenew: true, renewedAt: renewedAt.toISOString() });
const DELAYED: Renewal = { status: "EXECUTING", progressing: true, canRenew: true, renewedAt: null };
const RUNNING: Renewal = { status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null };
const FAILED: Renewal = { status: "FAILED", progressing: false, canRenew: true, renewedAt: null };
const NOT_FOUND: Renewal = { status: "NOT_FOUND", progressing: false, canRenew: true, renewedAt: null };

/** 갱신 상태 조회 · 요청이 모두 지금 정한 응답을 받는다. 픽스처 API 밖의 요청(CDN 그림 · 분석)은 막는다. */
async function mockRenewal(page: Page, tag: string, initial: Renewal) {
  let current = initial;
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.route(
    (url) => url.pathname.endsWith("/renewal"),
    (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: { tag, requestedAt: new Date().toISOString(), executedAt: null, ...current },
      }),
  );
  return (next: Renewal) => {
    current = next;
  };
}

/** 얼굴 줄에서 서로 겹친 짝('태그 ↔ 문구')과 이름 자리의 폭. 문구는 보이는 글자의 상자로 잰다. */
async function measure(page: Page) {
  return page.evaluate(() => {
    const row = document.querySelector(".isg-profile__row")!;
    const boxes = (selector: string) =>
      Array.from(row.querySelectorAll(selector))
        .map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const r = el.matches("p") ? range.getBoundingClientRect() : el.getBoundingClientRect();
          return { what: (el.textContent || el.getAttribute("aria-label") || el.className).trim(), r };
        })
        // 744 이상에서만 보이는 조각과 화면 밖 상태 글자(isg-sr, 1px)는 뺀다.
        .filter(({ r }) => r.width > 1 && r.height > 1);
    const who = boxes(".isg-profile__name, .isg-profile__tagline > *, .isg-profile__who > .isg-tag");
    const renewal = boxes(".isg-refresh > button, .isg-refresh__meta");
    const overlaps = who.flatMap((a) =>
      renewal
        .filter((b) => a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5)
        .map((b) => `${a.what} ↔ ${b.what}`),
    );
    return { overlaps, counts: [who.length, renewal.length], nameWidth: row.querySelector(".isg-profile__who")!.getBoundingClientRect().width };
  });
}

for (const { type, tag, whoCount } of [
  // 이름 · 태그 · 복사 버튼, 클럽은 유형 칩까지
  { type: "player", tag: TAGS.playerOk, whoCount: 3 },
  { type: "club", tag: TAGS.clubOk, whoCount: 4 },
]) {
  test(`${type}: 360 · 390 · 430 에서 갱신 상태 여섯의 버튼 · 문구가 이름 · 태그 · 복사 버튼과 겹치지 않는다`, async ({ page }) => {
    const answer = await mockRenewal(page, tag, COMPLETED(new Date(Date.now() - 30 * DAY_MS)));
    await page.setViewportSize({ width: WIDTHS[0], height: 900 });
    await page.goto(`/${type}s/${encodeURIComponent(tag)}`);

    const refresh = page.locator(".isg-refresh");
    const button = refresh.getByRole("button");
    const lastAt = refresh.getByText(/최근 업데이트: \d{4}\.\d{2}\.\d{2}/);
    // 마운트 때 다시 읽은 지난 갱신 시각이 붙었으면 수화도 끝났다.
    await expect(lastAt).toBeVisible();

    const check = async (state: string, renewalCount = 2) => {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const { overlaps, counts, nameWidth } = await measure(page);
        expect.soft(counts, `${state} ${width}px 잰 상자 수`).toEqual([whoCount, renewalCount]);
        expect.soft(overlaps, `${state} ${width}px`).toEqual([]);
        expect.soft(nameWidth, `${state} ${width}px 이름 자리`).toBeGreaterThanOrEqual(MIN_NAME_WIDTH);
      }
    };

    await check("가능");

    answer(DELAYED);
    await button.click();
    await expect(refresh.getByText("갱신이 지연되고 있어요")).toBeVisible();
    await check("지연");

    for (const [state, response] of [
      ["실패", FAILED],
      ["게임에서 찾지 못함", NOT_FOUND],
    ] as const) {
      const answered = page.waitForResponse((res) => res.url().endsWith("/renewal") && res.request().method() === "POST");
      answer(response);
      await button.click();
      await answered;
      await expect(refresh).toHaveAttribute("data-state", "failed");
      // 지난 갱신 시각은 실패 문구 아래 줄이다(README RenewalButton).
      await expect(refresh.getByText("갱신하지 못했어요")).toBeVisible();
      await expect(lastAt).toBeVisible();
      await check(state, 3);
    }

    answer(RUNNING);
    await button.click();
    await expect(refresh.getByRole("button", { name: "갱신 중…" })).toBeVisible();
    await check("진행 중");

    answer(COMPLETED(new Date(Date.now() + DAY_MS)));
    await expect(refresh).toHaveAttribute("data-state", "done");
    await check("완료");
  });
}
