import { expect, test, type Page } from "@playwright/test";

/**
 * 하단 메뉴의 배치. 1024 미만은 누르는 상자가 44×44 이상이면서 글자 사이 간격이 모두 같고, 줄마다 첫 글자가 내용 왼쪽 선에 맞는다.
 * 1024 이상은 상자가 글자 그대로이고 간격 16 이다. 글자 자리는 상자가 아니라 글자 범위(Range)로 잰다.
 */

type Rect = { left: number; right: number; top: number; bottom: number; width: number; height: number };
type Item = { box: Rect; text: Rect };

async function measure(page: Page, width: number): Promise<{ contentLeft: number; items: Item[]; over: number }> {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/about");
  const nav = page.getByRole("navigation", { name: "하단 메뉴" });
  await expect(nav).toBeVisible();
  return nav.evaluate((el) => {
    const rect = (r: DOMRect) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height });
    const content = el.parentElement as HTMLElement;
    const contentLeft = content.getBoundingClientRect().left + parseFloat(getComputedStyle(content).paddingLeft);
    const items = Array.from(el.children).map((child) => {
      const range = document.createRange();
      range.selectNodeContents(child);
      return { box: rect(child.getBoundingClientRect()), text: rect(range.getBoundingClientRect()) };
    });
    const root = document.documentElement;
    return { contentLeft, items, over: root.scrollWidth - root.clientWidth };
  });
}

/** 같은 줄(상자 위가 같은)끼리 묶는다. */
function rows(items: Item[]): Item[][] {
  const out: Item[][] = [];
  for (const item of items) {
    const row = out.find((r) => Math.abs(r[0].box.top - item.box.top) < 1);
    if (row) row.push(item);
    else out.push([item]);
  }
  return out;
}

for (const width of [360, 768]) {
  test(`${width}: 하단 메뉴는 누르는 상자 44×44 이상 · 겹침 없음 · 글자 간격이 모두 같고 줄 첫 글자가 내용 선에 맞는다`, async ({ page }) => {
    const { contentLeft, items, over } = await measure(page, width);
    expect(items).toHaveLength(4);
    expect(over).toBeLessThanOrEqual(0);
    for (const { box } of items) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const gaps: number[] = [];
    for (const row of rows(items)) {
      expect(row[0].text.left).toBeCloseTo(contentLeft, 0);
      for (let i = 1; i < row.length; i++) {
        expect(row[i].box.left).toBeGreaterThanOrEqual(row[i - 1].box.right - 0.5);
        gaps.push(row[i].text.left - row[i - 1].text.right);
      }
    }
    expect(gaps.length).toBeGreaterThan(0);
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0], 0);
  });
}

for (const width of [1024, 1440]) {
  test(`${width}: 하단 메뉴는 상자가 글자 그대로 · 간격 16 · 첫 글자가 내용 선에 맞는다`, async ({ page }) => {
    const { contentLeft, items, over } = await measure(page, width);
    expect(over).toBeLessThanOrEqual(0);
    expect(items[0].text.left).toBeCloseTo(contentLeft, 0);
    for (const { box, text } of items) {
      expect(box.left).toBeCloseTo(text.left, 0);
      expect(box.right).toBeCloseTo(text.right, 0);
    }
    for (let i = 1; i < items.length; i++) {
      expect(items[i].box.left - items[i - 1].box.right).toBeCloseTo(16, 0);
    }
  });
}
