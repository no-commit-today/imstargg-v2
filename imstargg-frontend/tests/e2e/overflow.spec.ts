import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * 모든 주소 × 360 · 768 · 1024 · 1440 에서 가로 넘침이 없다(`scrollWidth <= clientWidth`). 화면 스펙들은 펼침 · 더 보기 같은
 * 동작 뒤를 재고, 여기는 주소 하나하나를 연 그대로의 모양을 한곳에서 잰다(새 주소가 생기면 여기에 더한다).
 * 픽스처 API(127.0.0.1:4010) 밖의 요청(CDN 그림 · 분석)은 막는다.
 * 없음 화면은 갱신하지 않는 태그(tagNeither)로 연다: playerNew · clubNew 는 player · club 스펙이 다른 일꾼에서 갱신해
 * 상세로 바뀌는 때가 있다(그 두 태그의 없음 화면 폭은 그 스펙의 직렬 묶음이 잰다).
 */

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const WIDTHS = [360, 768, 1024, 1440];
const enc = encodeURIComponent;
const q = (query: string) => `/search?q=${enc(query)}`;
/** 공백 없는 긴 검색어(80자): 상태 문구 · h1 이 칸 안에서 줄을 바꾼다. */
const LONG = "x".repeat(80);

type Route = { path: string; status?: number; ready?: string };

const ROUTES: Route[] = [
  { path: "/" },
  { path: "/about" },
  { path: "/terms" },
  { path: "/privacy" },
  { path: "/brawlers" },
  { path: "/brawlers/16000001" },
  { path: "/brawlers/99999999", status: 404, ready: "브롤러를 찾을 수 없어요" },
  { path: "/events" },
  { path: "/events/15001330" },
  { path: "/events/15000959" },
  { path: "/events/15000920", ready: "이 모드는 통계를 제공하지 않아요" },
  { path: "/events/99999999", status: 404, ready: "이벤트를 찾을 수 없어요" },
  { path: `/players/${enc(TAGS.playerOk)}` },
  { path: `/players/${enc(TAGS.playerOk)}/brawlers` },
  { path: `/players/${enc(TAGS.tagNeither)}`, ready: "플레이어 기록이 아직 없어요" },
  { path: `/players/${enc(TAGS.tagNeither)}/brawlers`, ready: "플레이어 기록이 아직 없어요" },
  { path: `/clubs/${enc(TAGS.clubOk)}` },
  { path: `/clubs/${enc(TAGS.clubEmpty)}`, ready: "클럽 멤버가 없어요" },
  { path: `/clubs/${enc(TAGS.tagNeither)}`, ready: "클럽 기록이 아직 없어요" },
  { path: "/rankings" },
  { path: "/rankings/clubs" },
  { path: "/rankings/brawlers" },
  { path: "/search" },
  { path: q("다") },
  { path: q(TAGS.tagPlayerOnly) },
  { path: q("zzz없음"), ready: "‘zzz없음’ 검색 결과가 없어요" },
  { path: q(LONG), ready: `‘${LONG}’ 검색 결과가 없어요` },
  { path: `/brawlers?q=${LONG}`, ready: `‘${LONG}’와 일치하는 브롤러가 없어요` },
  { path: "/no-such-page", status: 404 },
];

async function open(page: Page, route: Route, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const res = await page.goto(route.path);
  expect(res?.status(), route.path).toBe(route.status ?? 200);
  if (route.ready) await expect(page.getByText(route.ready).first()).toBeVisible();
  // 수화를 기다린다: 셸의 링크 · 단추가 React 처리기를 받았으면 클라이언트 부품이 그려진 뒤다.
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("a, button")).some((el) => Object.keys(el).some((k) => k.startsWith("__reactProps"))),
  );
  // 클라이언트가 받는 자리(불러오는 중)가 채워지고 움직임이 끝난 뒤 잰다. 울트라 전설 물결(isg-ultra)은 바탕색만 4초 움직여
  // 폭과 상관없어 기다리지 않는다(기다리면 주소마다 폭 하나에 4초씩 든다).
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => !(a instanceof CSSAnimation && a.animationName === "isg-ultra"))
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

/** 넘침 폭과, 넘칠 때 화면 밖으로 나간 바깥쪽 요소(부모는 안에 있는 것) 다섯까지. */
async function measure(page: Page): Promise<{ over: number; offenders: string[] }> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const over = root.scrollWidth - root.clientWidth;
    const offenders: string[] = [];
    if (over > 0) {
      const edge = root.clientWidth + 0.5;
      for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.right <= edge) continue;
        const parent = el.parentElement?.getBoundingClientRect();
        if (parent && parent.right > edge) continue;
        offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} right=${Math.round(r.right)}`);
        if (offenders.length >= 5) break;
      }
    }
    return { over, offenders };
  });
}

for (const route of ROUTES) {
  test(`${route.path}: 360 · 768 · 1024 · 1440 가로 넘침 0`, async ({ page }) => {
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    for (const width of WIDTHS) {
      await open(page, route, width);
      const { over, offenders } = await measure(page);
      expect(over, `${width}px ${offenders.join(" | ")}`).toBeLessThanOrEqual(0);
    }
  });
}
