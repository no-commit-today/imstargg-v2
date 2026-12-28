import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { textStyles } from "~/ds/tokens";
import { overflowing, touchTargets } from "../support/layout";
import { ELLIPSIZED, NOT_PRESSABLE, PLACES, type Place } from "./boards";
import { differences } from "./compare";
import { measure } from "./measure";

type Placed = Exclude<Place, { none: string }>;

/** 운영의 그림 주소 → 저장소의 그림(design-mockups/project/img). */
const IMAGES: Record<string, string> = {
  "brawler/portrait": "brawler/portrait",
  "brawler/pin": "brawler/pin",
  "player/icon": "player",
  "club/badge": "club",
  "event/mode/icon": "event/mode",
};

const test = base.extend({
  page: async ({ page }, run) => {
    // 시안의 기기처럼 상태 줄 40 · 아래 24 를 비운다. 세션을 하나 더 열면 0 으로 돌아가므로 화면마다 이 하나만 쓴다
    const device = await page.context().newCDPSession(page);
    await device.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 40, bottom: 24 } });
    await page.route("https://cdn.imstargg.com/**", (route) => {
      const [, folder, file] = /^\/(.+)\/([^/]+)$/.exec(new URL(route.request().url()).pathname)!;
      return route.fulfill({ path: `../design-mockups/project/img/${IMAGES[folder!]}/${file}` });
    });
    await run(page);
  },
});

const ids = Object.keys(PLACES);
const placeOf = (id: string) => {
  const place = PLACES[id]!;
  return "none" in place ? null : place;
};
const partOf = (id: string) => id.split("/")[0]!;
const parts = [...new Set(ids.map(partOf))];
/** `/` 를 연 것만으로는 보이지 않는 모습: 화면 하나를 다 쓰는 견본과 눌러야 뜨는 창. */
const separate = ids.filter((id) => partOf(id) === "screen" || PLACES[id]!.press);

async function open(page: Page, url: string) {
  await page.goto(url);
  // 시안의 CSS 가 켜는 글자 다듬기. macOS 의 크로미움은 이것이 없으면 앱 쪽 글자만 굵게 그린다(잰 값은 같다)
  await page.addStyleTag({ content: "html { -webkit-font-smoothing: antialiased }" });
}

/** 글꼴과 그림을 다 받은 뒤에 재고 찍는다. 받지 못한 그림이 있으면 실패한다. */
async function drawn(one: Locator) {
  await expect(one).toBeVisible();
  await one.scrollIntoViewIfNeeded();
  // 고른 줄로 밀리는 목록은 줄을 다시 그리는 동안 그림이 한 번 거절될 수 있어, 그때 있는 그림으로 다시 본다
  const missing = () =>
    one.evaluate(async (el) => {
      await document.fonts.ready;
      const images = [el, ...el.querySelectorAll("*")].filter((inner) => inner instanceof HTMLImageElement && inner.checkVisibility()) as HTMLImageElement[];
      const received = await Promise.all(images.map((image) => image.decode().then(() => true, () => false)));
      return images.filter((_, i) => !received[i]).map(({ src }) => src);
    });
  await expect.poll(missing, "받지 못한 그림").toEqual([]);
  return one;
}

async function openGallery(page: Page, url: string) {
  await open(page, url);
  await expect(page.getByTestId("parts-gallery")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** 화면을 이 자리로 내리거나 올린다. 이어서 옮겨도 하나로 합쳐지지 않게 스크롤이 전해진 뒤에 돌아온다. */
const moveTo = (page: Page, y: number) =>
  page.getByTestId("scroll").evaluate((el, top) => {
    // react-native-web 은 이 요소의 scrollTo 를 기기의 것으로 바꿔 둔다
    el.scrollTop = top;
    return new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, y);
/** 옮기고, 붙은 머리줄이 제자리에 온 뒤에 돌아온다. */
async function scrollTo(page: Page, y: number) {
  await moveTo(page, y);
  await expect(page.getByTestId("sticky")).toBeInViewport({ ratio: 1 });
}
/** 붙은 머리줄까지 넣어 잰 누르는 범위. 사본은 읽히지 않게 가려 두어 재지 않으므로 재는 동안만 푼다. */
async function targetsWithSticky(page: Page) {
  const sticky = page.getByTestId("sticky");
  await sticky.evaluate((el) => el.removeAttribute("aria-hidden"));
  const targets = await page.evaluate(touchTargets);
  await sticky.evaluate((el) => el.setAttribute("aria-hidden", "true"));
  return targets;
}
/** 화면의 이 높이를 누르면 본문이 받는가. */
const reachesBody = (page: Page, y: number) => page.evaluate((top) => !!document.elementFromPoint(206, top)?.closest('[data-testid="scroll"]'), y);

/** 견본을 열고 잴 것을 돌려준다. */
async function openSpecimen(page: Page, id: string, query = "") {
  await open(page, `/${partOf(id) === "screen" ? id : partOf(id)}${query}`);
  const specimen = page.getByTestId(id);
  const { press, find, scroll } = PLACES[id]!;
  await expect(specimen).toBeVisible();
  if (scroll) await scrollTo(page, scroll);
  // 버튼의 진행 아이콘(150ms)과 덩어리(300ms)는 늦게 나타난다
  if (await specimen.locator('[aria-busy="true"]').count()) await page.waitForTimeout(600);
  if (press) await specimen.getByLabel(press).or(specimen.getByText(press)).first().click();
  return drawn(find ? page.getByTestId(find) : specimen.locator("> *").first());
}

async function openBoard(page: Page, { board, at, focus, press }: Placed) {
  const [name, controls] = board.split("?");
  await open(page, `${process.env.BOARDS_URL}/${name}.dc.html?${controls ?? ""}`);
  // 접힌 카드 안의 것은 펼쳐야 보인다
  await page.locator("details", { has: page.locator(at) }).evaluateAll((folded) => folded.forEach((card) => card.setAttribute("open", "")));
  if (focus) await page.locator(focus).filter({ visible: true }).first().focus();
  const found = page.locator(at).filter({ visible: true }).first();
  if (press) await found.evaluate((el) => el instanceof HTMLDetailsElement && el.setAttribute("open", ""));
  return drawn(found);
}

for (const id of ids) {
  const place = placeOf(id);
  if (!place) continue;
  test(`${id} 가 시안과 같다`, async ({ page, context }) => {
    const design = await openBoard(await context.newPage(), place);
    const mobile = await openSpecimen(page, id);
    expect(differences(await design.evaluate(measure), await mobile.evaluate(measure), place.skip)).toEqual([]);
  });
}

test("대화상자의 면이 시안과 같고, 화면 끝에서 멈추고 본문만 밀리고, 밖을 누르면 닫힌다", async ({ page, context }) => {
  /** 창의 면과 화면 끝까지의 거리. */
  const frame = (el: Element) => {
    const { left, top, right, bottom, width } = el.getBoundingClientRect();
    const { borderRadius, border, backgroundColor, boxShadow } = getComputedStyle(el);
    return { width, left, right: innerWidth - right, top, bottom: innerHeight - bottom, borderRadius, border, backgroundColor, boxShadow };
  };
  const board = await context.newPage();
  for (const [id, name, widest, low] of [["dialog/tag-guide", "AppTagGuide", 448, 220], ["dialog/table", "AppMatchups", 640, 340]] as const) {
    const design = await (await openBoard(board, { board: name, at: ".isg-dialog" })).evaluate(frame);
    await openSpecimen(page, id);
    const dialog = page.getByTestId("dialog");
    const roomy = await dialog.evaluate(frame);
    expect(roomy, id).toEqual({ ...design, top: roomy.top, bottom: roomy.top });
    expect(roomy, id).toMatchObject({ width: 380, left: 16, right: 16, borderRadius: "16px" });

    // 낮은 화면: 상태 줄 40 과 16 만큼 위아래를 똑같이 띄우고, 머리는 남고 본문의 끝까지 밀린다
    await page.setViewportSize({ width: 412, height: low });
    expect(await dialog.evaluate(frame), id).toMatchObject({ top: 56, bottom: 56 });
    const pushed = await dialog.evaluate((el) => {
      const scroller = [...el.querySelectorAll("*")].find((inner) => /auto|scroll/.test(getComputedStyle(inner).overflowY) && inner.scrollHeight > inner.clientHeight);
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
      return scroller?.scrollTop;
    });
    expect(pushed, id).toBeGreaterThan(0);
    await expect(dialog.getByTestId("dialog-head")).toBeInViewport({ ratio: 1 });

    await page.setViewportSize({ width: 800, height: 915 });
    expect(await dialog.evaluate(frame), id).toMatchObject({ width: widest, left: (800 - widest) / 2 });
    await page.setViewportSize({ width: 412, height: 915 });

    await page.mouse.click(206, roomy.top / 2);
    await expect(dialog, `${id}: 창 밖을 누르면 닫힌다`).toHaveCount(0);
  }
});

test("셀렉트의 긴 목록은 고른 줄이 다 보이게 열리고, 낮은 화면에서는 그 안으로 줄어든다", async ({ page }) => {
  const list = page.getByTestId("float");
  const row = (name: string) => list.getByRole("radio", { name });
  const inside = async (screen: number, name: string) => {
    await expect(row(name), `${screen}`).toBeInViewport({ ratio: 1 });
    const { y, height } = (await list.boundingBox())!;
    // 상태 줄 40 · 제스처 막대 24 와 화면 끝의 16
    expect(y, `${screen}`).toBeGreaterThanOrEqual(56);
    expect(y + height, `${screen}`).toBeLessThanOrEqual(screen - 40);
  };
  await openSpecimen(page, "select/long-last");
  await inside(915, "다이너마이크");

  await page.setViewportSize({ width: 412, height: 340 });
  await openSpecimen(page, "select/long-last");
  await inside(340, "다이너마이크");
  await row("발리").click();
  await expect(list).toHaveCount(0);
  await page.getByTestId("select/long-last").getByRole("combobox", { name: "브롤러, 발리" }).click();
  await inside(340, "발리");
});

test("머리칸의 물음표는 제 열과 옆 열의 정렬 글자를 덮지 않는다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]]) {
    await page.setViewportSize({ width: width!, height: 915 });
    const head = await openSpecimen(page, "table/average-rank-head", `?font-scale=${scale}`);
    const targets = await page.evaluate(touchTargets);
    const mark = targets.filter(({ name }) => name === "평균 순위 설명").at(-1)!;
    for (const title of ["평균 순위", "전투"]) {
      const { x, width: long } = (await head.getByText(title, { exact: true }).boundingBox())!;
      expect(mark.left >= x + long || mark.right <= x, `${width} · ${scale}배 · ${title}: ${x} ~ ${x + long} · 물음표 ${mark.left} ~ ${mark.right}`).toBe(true);
    }
  }
});

// touchTargets 는 누르는 것끼리만 견준다. 숫자 칸은 앞 칸 위로 번지므로 단추를 덮는지 따로 본다
test("옆 칸이 정렬 단추를 덮지 않는다", async ({ page }) => {
  for (const id of ["table/brawler-head", "table/owned-head", "table/member-head"]) {
    const buttons = (await openSpecimen(page, id)).getByRole("button");
    const reached = await buttons.evaluateAll((all) =>
      all.map((button) => {
        const { left, right, top } = button.getBoundingClientRect();
        return [left + 1, right - 1].every((x) => button.contains(document.elementFromPoint(x, top + 22)));
      }),
    );
    expect(reached.length, id).toBeGreaterThan(1);
    expect(reached, id).not.toContain(false);
  }
});

// overflowing 은 글끼리 붙은 것을 보지 않는다
test("보유 브롤러의 100.0% 가 앞의 전투 수에 붙지 않는다", async ({ page }) => {
  for (const scale of [1, 1.15, 1.3]) {
    const row = await openSpecimen(page, "table/owned-all-wins", `?font-scale=${scale}`);
    const battles = (await row.getByText("3", { exact: true }).boundingBox())!;
    const winRate = (await row.getByText("100.0%", { exact: true }).boundingBox())!;
    expect.soft(winRate.x - (battles.x + battles.width), `${scale}배`).toBeGreaterThan(2);
  }
});

test("머리는 헤더 바로 아래에서 화면 폭을 다 쓰고, 표는 시안처럼 좌우 16 을 비운다", async ({ page, context }) => {
  const across = async (one: Locator) => {
    const { x, width } = (await one.boundingBox())!;
    return { x, width };
  };
  const board = await context.newPage();
  await openBoard(board, { board: "AppRanking", at: "thead" });
  await openSpecimen(page, "screen/ranking");
  expect(await across(page.getByTestId("sticky").locator("> * > *"))).toEqual(await across(board.locator("thead > tr")));
  expect(await across(page.getByRole("link", { name: /^1위/ }))).toEqual(await across(board.locator("tbody > tr").first()));
  for (const id of ["screen/ranking", "screen/home"]) {
    await openSpecimen(page, id);
    expect(await page.getByTestId("screen-head").boundingBox(), id).toMatchObject({ x: 0, y: 88, width: 412 });
    expect(await reachesBody(page, 100), `${id}: 헤더 바로 아래`).toBe(true);
  }
});

test("내리면 헤더가 상태 줄 뒤로 숨고, 올리면 나온다. 붙은 줄은 그 바로 아래에 선다", async ({ page, context }) => {
  const span = async (one: Locator) => {
    const { x, y, width, height } = (await one.boundingBox())!;
    return { x, y, width, height };
  };
  const board = await context.newPage();
  await openBoard(board, { board: "AppScrolled", at: ".l-toc" });
  await openSpecimen(page, "screen/brawler");
  const [header, sticky] = [page.getByTestId("header"), page.getByTestId("sticky")];
  expect(await span(header)).toEqual(await span(board.locator(".isg-header")));
  expect(await span(sticky)).toEqual(await span(board.locator(".l-toc")));
  // 상태 줄의 띠가 숨은 헤더를 덮는다
  await expect(page.getByTestId("status-band")).toHaveCSS("background-color", "rgb(22, 24, 29)");
  expect(await page.evaluate(() => document.elementFromPoint(85, 30)?.getAttribute("data-testid"))).toBe("status-band");

  await scrollTo(page, 604);
  await expect.poll(() => span(header)).toEqual({ x: 0, y: 40, width: 412, height: 48 });
  expect(await span(sticky)).toEqual({ x: 0, y: 88, width: 412, height: 44 });

  // 머리줄이 붙기 전에 헤더만 숨은 자리
  await moveTo(page, 150);
  await moveTo(page, 250);
  await expect.poll(() => span(header)).toMatchObject({ y: -8 });
  await expect(sticky).not.toBeInViewport();
  expect(await reachesBody(page, 60)).toBe(true);
});

test("붙은 머리줄은 내용의 머리줄과 옆으로 같은 자리에 서고, 헤더의 누르는 자리를 뺏지 않는다", async ({ page }) => {
  await openSpecimen(page, "screen/club");
  const sticky = page.getByTestId("sticky");
  const title = (testID: string) => page.getByTestId(testID).getByText("트로피", { exact: true });
  for (const [y, top] of [[300, 40], [290, 88]] as const) {
    await scrollTo(page, y);
    await expect.poll(async () => (await sticky.boundingBox())!.y).toBe(top);
    expect((await title("sticky").boundingBox())!.x).toBe((await title("scroll").boundingBox())!.x);
  }
  // 헤더가 나와 있는 자리다
  const targets = await targetsWithSticky(page);
  for (const name of ["ImStarGG", "브롤러", "이벤트", "랭킹", "통합 검색"]) expect(targets.find((one) => one.name === name)!.height, name).toBe(48);
});

test("헤더 아래에 붙은 줄의 누르는 범위가 48 이상이다", async ({ page }) => {
  for (const [id, down, names] of [
    ["screen/brawler", 612, ["개요", "이기는 법", "이벤트", "빌드"]],
    ["screen/club", 300, ["역할 정렬", "트로피 정렬, 내림차순"]],
  ] as const) {
    await openSpecimen(page, id);
    // 내리면 상태 줄의 띠 아래에, 올리면 나온 헤더 아래에 붙는다
    for (const [y, top] of [[down, 40], [down - 10, 88]] as const) {
      await scrollTo(page, y);
      await expect.poll(async () => (await page.getByTestId("sticky").boundingBox())!.y).toBe(top);
      // 헤더의 메뉴에도 같은 이름이 있어 붙은 줄의 위쪽 끝보다 아래에 닿는 것만 본다
      const stuck = (await targetsWithSticky(page)).filter(({ name, bottom }) => names.some((one) => one === name) && bottom > top);
      expect(stuck.map(({ name }) => name), `${id} · ${y}`).toEqual(names);
      for (const { name, width, bottom, ...area } of stuck) {
        expect.soft(width, `${id} · ${y} · ${name}: 폭`).toBeGreaterThanOrEqual(48);
        // 위로 넓힌 것은 띠나 헤더가 덮는다
        expect.soft(bottom - Math.max(area.top, top), `${id} · ${y} · ${name}: 높이`).toBeGreaterThanOrEqual(48);
      }
    }
  }
});

test("넓은 화면에서 띠는 끝까지 닿고 안의 것은 600 안의 가운데에 선다", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 915 });
  await openSpecimen(page, "screen/ranking");
  await scrollTo(page, 300);
  await scrollTo(page, 290);
  const across = async (one: Locator) => {
    const { x, width } = (await one.boundingBox())!;
    return [x, x + width];
  };
  for (const band of ["header", "status-band", "sticky"]) expect(await across(page.getByTestId(band)), band).toEqual([0, 800]);
  expect(await across(page.getByRole("link", { name: "ImStarGG" }))).toEqual([108, 152]);
  expect(await across(page.getByRole("link", { name: "통합 검색" }))).toEqual([652, 696]);
  expect(await across(page.getByTestId("sticky").locator("> * > *"))).toEqual([116, 684]);
  expect(await across(page.getByRole("link", { name: /^12위/ }))).toEqual([116, 684]);
});

test("하단은 내용이 짧아도 화면 끝까지 닿고, 고지 글이 시안과 같다", async ({ page, context }) => {
  await openSpecimen(page, "screen/home");
  const footer = page.getByTestId("footer");
  const { x, y, width, height } = (await footer.boundingBox())!;
  expect({ x, width, bottom: y + height }).toEqual({ x: 0, width: 412, bottom: 915 });
  const board = await context.newPage();
  expect(height).toBe((await (await openBoard(board, { board: "AppFooter", at: "footer" })).boundingBox())!.height);
  for (const [at, mobile] of [
    [".l-stack-4.caption", footer.getByText(/비공식 팬 앱/).locator("..")],
    ["a[href='#fan-content-policy']", footer.getByRole("link", { name: "Supercell's Fan Content Policy" })],
  ] as const) {
    const design = await openBoard(board, { board: "AppFooter", at });
    expect(differences(await design.evaluate(measure), await mobile.evaluate(measure)), at).toEqual([]);
  }
});

test("하단의 첫 링크는 내용의 시작선에 서고 링크 사이는 24 다", async ({ page }) => {
  for (const [screen, start] of [[412, 16], [800, 116]] as const) {
    await page.setViewportSize({ width: screen, height: 915 });
    await openSpecimen(page, "screen/home");
    const [terms, privacy] = await Promise.all(["이용약관", "개인정보처리방침"].map((name) => page.getByText(name, { exact: true }).boundingBox()));
    expect(terms!.x, `${screen}`).toBe(start);
    expect(privacy!.x - (terms!.x + terms!.width), `${screen}`).toBeCloseTo(24);
    expect(await page.getByTestId("footer").boundingBox(), `${screen}`).toMatchObject({ x: 0, width: screen });
  }
});

test("하단의 링크는 아래 안전 영역이 0 인 기기에서도 누르는 범위가 48 이상이다", async ({ page }) => {
  const device = await page.context().newCDPSession(page);
  await device.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 40, bottom: 0 } });
  await openSpecimen(page, "screen/home");
  const targets = await page.evaluate(touchTargets);
  for (const name of ["이용약관", "개인정보처리방침", "Supercell's Fan Content Policy"]) {
    const { width, height } = targets.find((one) => one.name === name)!;
    expect.soft(Math.min(width, height), name).toBeGreaterThanOrEqual(48);
  }
});

test("켜진 메뉴를 다시 누르면 맨 위로 올라가고 헤더가 보인다", async ({ page }) => {
  await openSpecimen(page, "screen/ranking");
  await scrollTo(page, 3000);
  await scrollTo(page, 2990);
  await page.getByRole("link", { name: "랭킹" }).click();
  await expect.poll(() => page.getByTestId("scroll").evaluate((el) => el.scrollTop)).toBe(0);
  await expect(page.getByTestId("sticky")).not.toBeInViewport();
  await expect(page.getByTestId("header")).toBeInViewport({ ratio: 1 });
});

// 눈으로 보는 그림. 부품마다 한 장: 이름 · 시안 · 앱
for (const part of parts) {
  test(`${part} 를 나란히 찍는다`, async ({ page, context }) => {
    const board = await context.newPage();
    // 화면의 견본은 헤더나 붙은 줄만 재지만 그림은 화면째로 본다
    const shot = async (one: Locator) =>
      `<img style="max-width:100%;outline:1px dotted" src="data:image/png;base64,${(await (part === "screen" ? one.page() : one).screenshot({ animations: "disabled" })).toString("base64")}">`;
    let rows = "";
    for (const id of ids.filter((other) => partOf(other) === part)) {
      const place = PLACES[id]!;
      const design = "none" in place ? `<i>${place.none}</i>` : await shot(await openBoard(board, place));
      rows += `<b>${id}</b><div>${design}</div><div>${await shot(await openSpecimen(page, id))}</div>`;
    }
    const sheet = await context.newPage();
    await sheet.setViewportSize({ width: 1100, height: 100 });
    await sheet.setContent(
      `<meta name="viewport" content="width=device-width"><body style="margin:0;padding:16px;display:grid;grid-template-columns:auto 412px 412px;gap:16px;align-items:center;font-family:sans-serif">${rows}</body>`,
    );
    await sheet.locator("body").screenshot({ path: `test-results/parts/${part}.png` });
  });
}

for (const width of [360, 412]) {
  for (const scale of [1, 1.3]) {
    test(`폭 ${width} · 글자 ${scale}배에서 넘치지 않는다`, async ({ page }) => {
      const query = `?font-scale=${scale}`;
      const allowed = Object.keys(ELLIPSIZED).map((text) => `"${text}"`);
      const check = async (what: string) => {
        const lines = await page.evaluate(overflowing);
        expect.soft(lines.filter((line) => !(line.startsWith("말줄임") && allowed.some((text) => line.endsWith(text)))), what).toEqual([]);
      };
      await page.setViewportSize({ width, height: 915 });
      await openGallery(page, `/${query}`);
      const size = await page.getByTestId("text/data").locator("> *").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size, "배율이 걸린 글자 크기").toBeCloseTo(textStyles.data.fontSize * scale);
      await check("갤러리");
      for (const id of separate) {
        await openSpecimen(page, id, query);
        await check(id);
      }
    });
  }
}

for (const part of parts) {
  test(`${part} 의 누르는 범위가 48 이상이다`, async ({ page }) => {
    const targets: Awaited<ReturnType<typeof touchTargets>> = [];
    const collect = async () => targets.push(...(await page.evaluate(touchTargets)));
    if (part !== "screen") {
      await openGallery(page, `/${part}`);
      // 화면에 잘린 것은 재지 않으므로 다 보이게 늘린다
      const height = await page.getByTestId("parts-gallery").evaluate((el) => el.scrollHeight);
      await page.setViewportSize({ width: 412, height: height + 915 });
      await collect();
    }
    // 내린 화면의 헤더는 상태 줄의 띠 뒤에 있어 여기서 재지 않는다
    for (const id of separate.filter((other) => partOf(other) === part && !PLACES[other]!.scroll)) {
      await openSpecimen(page, id);
      await collect();
    }
    if (NOT_PRESSABLE.has(part)) expect(targets).toEqual([]);
    else expect(targets.length).toBeGreaterThan(0);
    expect(targets.filter(({ width, height }) => width < 48 || height < 48)).toEqual([]);
  });
}
