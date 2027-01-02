import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../../../shared/tests/fixtures/api/tags.json"), "utf8")) as Record<string, string>;

/**
 * 손가락으로 쓰는 넓은 기기(iPad 등, pointer: coarse): 744 부터 데스크탑 모양이지만 누르는 대상은 44px 이상이다.
 * 744 미만의 44px 는 화면 스펙들이 본다. 글 줄 안의 링크만 뺀다(디자인 시스템 README '모양').
 */

test.use({ hasTouch: true });

const enc = encodeURIComponent;
const PLAYER = `/players/${enc(TAGS.playerOk)}`;
const PATHS = [
  "/",
  "/about",
  "/terms",
  "/privacy",
  "/brawlers",
  "/brawlers/16000001",
  "/events",
  "/events/15001330",
  "/events/15000959",
  PLAYER,
  `${PLAYER}/brawlers`,
  `/players/${enc(TAGS.tagNeither)}`,
  `/clubs/${enc(TAGS.clubOk)}`,
  "/rankings",
  "/rankings/clubs",
  "/rankings/brawlers",
  `/search?q=${enc("다")}`,
];

async function open(page: Page, target: string, width: number) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(target);
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("a, button")).some((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))),
  );
}

/** 누를 수 있는 높이: 상자와, 자기 안에 위치를 잡은 덮개(::after) 가운데 큰 쪽. 덮개가 바깥 줄 · 카드를 채우면 그 상자를 잰다. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("a,button,[role=button],[role=option],summary"))) {
      const box = el.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1 || getComputedStyle(el).visibility === "hidden") continue;
      if (getComputedStyle(el).display === "inline" && el.closest("p, dd, .isg-prose")) continue;
      const after = getComputedStyle(el, "::after");
      const covered = after.content !== "none" && after.position === "absolute";
      const height = Math.max(box.height, covered ? parseFloat(after.height) : 0);
      if (height < 43.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? "").trim().slice(0, 20)}" ${Math.round(height)}px`);
    }
    return out;
  });
}

for (const width of [744, 1024]) {
  for (const target of PATHS) {
    test(`${width}px ${decodeURIComponent(target)}: 누르는 대상 44px 이상 · 가로 넘침 0`, async ({ page }) => {
      await open(page, target, width);
      expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
      if (target === PLAYER) await page.getByRole("button", { name: /^브롤볼 .*팀 상세$/ }).first().click();
      // 끝없이 도는 움직임(홈의 흐르는 줄)은 기다리지 않는다.
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => undefined)),
        ),
      );
      expect(await smallTargets(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}
