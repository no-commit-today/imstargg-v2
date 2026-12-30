import { expect, test as base, type CDPSession, type Locator, type Page } from "@playwright/test";
import { space, textStyles } from "~/ds/tokens";
import { serveImages } from "../support/images";
import { overflowing, overlapping, touchTargets } from "../support/layout";
import { drawRowsByTimer } from "../support/lists";
import { ELLIPSIZED, NOT_PRESSABLE, PLACES, ROW_FILLS, type Place, type Skip } from "./boards";
import { differences } from "./compare";
import { measure } from "./measure";

type Placed = Exclude<Place, { none: string }>;

const setInsets = (device: CDPSession, bottom: number) => device.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 40, bottom } });

const test = base.extend<{ device: CDPSession }>({
  // 시안의 기기처럼 상태 줄 40 · 아래 24 를 비운다. 세션을 하나 더 열면 0 으로 돌아가므로 화면마다 이 하나만 쓴다
  device: [
    async ({ page }, run) => {
      const device = await page.context().newCDPSession(page);
      await setInsets(device, 24);
      await run(device);
    },
    { auto: true },
  ],
  page: async ({ page }, run) => {
    await serveImages(page);
    await drawRowsByTimer(page);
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
  const { press, find, inside = "> *", scroll } = PLACES[id]!;
  await expect(specimen).toBeVisible();
  if (scroll) await scrollTo(page, scroll);
  // 버튼의 진행 아이콘(150ms)과 덩어리(300ms)는 늦게 나타난다
  if (await specimen.locator('[aria-busy="true"]').count()) await page.waitForTimeout(600);
  if (press) await specimen.getByLabel(press).or(specimen.getByText(press)).first().click();
  return drawn(find ? page.getByTestId(find) : specimen.locator(inside).first());
}

async function openBoard(page: Page, { board, at, focus, press }: Placed) {
  const [name, controls] = board.split("?");
  await open(page, `${process.env.BOARDS_URL}/${name}.dc.html?${controls ?? ""}`);
  // 접힌 카드 안의 것은 펼쳐야 보인다
  await page.locator("details", { has: page.locator(at) }).evaluateAll((folded) => folded.forEach((card) => card.setAttribute("open", "")));
  if (focus) await page.locator(focus).filter({ visible: true }).first().focus();
  const found = page.locator(at).filter({ visible: true }).first();
  if (press) await found.evaluate((el) => [el, ...el.querySelectorAll("details")].forEach((one) => one instanceof HTMLDetailsElement && one.setAttribute("open", "")));
  // 글 속의 조각은 상자가 글자의 높이다. 앱의 글자처럼 줄의 높이로 잰다
  await found.evaluate((el: HTMLElement) => getComputedStyle(el).display === "inline" && (el.style.display = "inline-block"));
  return drawn(found);
}

for (const id of ids) {
  const place = placeOf(id);
  if (!place) continue;
  test(`${id} 가 시안과 같다`, async ({ page, context }) => {
    const design = await openBoard(await context.newPage(), place);
    const mobile = await openSpecimen(page, id);
    expect(differences(await design.evaluate(measure), await mobile.evaluate(measure), place.skip, !!place.byPlace)).toEqual([]);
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
  for (const [id, name, widest, low] of [["tag-guide/player", "AppTagGuide", 448, 220], ["dialog/table", "AppMatchups", 640, 340]] as const) {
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

test("태그 찾는 법은 좁은 화면과 큰 글자에서도 마지막 그림까지 밀린다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 640 });
    const dialog = await openSpecimen(page, "tag-guide/club", `?font-scale=${scale}`);
    const last = dialog.getByRole("img", { name: "클럽 정보 화면의 클럽 태그" });
    await expect(last, `${width} · ${scale}배`).not.toBeInViewport({ ratio: 1 });
    await page.mouse.move(width / 2, 320);
    await page.mouse.wheel(0, 2000);
    await expect(last, `${width} · ${scale}배`).toBeInViewport({ ratio: 1 });
  }
});

test("자판이 뜨면 창이 그 위에 서고, 낮은 화면에서는 머리가 남고 글의 끝까지 밀린다", async ({ page }) => {
  for (const [width, height, scale] of [[412, 915, 1], [360, 640, 1.3], [320, 568, 1.3]] as const) {
    const device = `${width} × ${height} · ${scale}배`;
    await page.setViewportSize({ width, height });
    const dialog = await openSpecimen(page, "dialog/keyboard", `?font-scale=${scale}`);
    // 창이 선 뒤에 자판이 뜬다. 자판 300 과 제스처 막대 24 와 16 이다
    await expect.poll(async () => (await boxOf(dialog)).bottom, device).toBeLessThanOrEqual(height - 340);
    const { top, bottom } = await boxOf(dialog);
    expect(top, device).toBeGreaterThanOrEqual(56);
    if (height === 915) expect(top - 56, "남는 자리의 가운데").toBeCloseTo(height - 340 - bottom, 0);
    const count = dialog.getByText(/ \/ 1,950$/);
    if (height < 915) await expect(count, device).not.toBeInViewport({ ratio: 1 });
    await count.scrollIntoViewIfNeeded();
    await expect(count, device).toBeInViewport({ ratio: 1 });
    expect((await boxOf(count)).bottom, device).toBeLessThan(bottom);
    await expect(dialog.getByTestId("dialog-head"), device).toBeInViewport({ ratio: 1 });
  }
});

test("정보 창은 쓸 수 있는 높이를 다 쓰고 끝까지 밀어도 머리가 남는다", async ({ page }) => {
  const dialog = await openSpecimen(page, "brawler-info/top");
  expect(await dialog.boundingBox()).toEqual({ x: 16, y: 56, width: 380, height: 803 });
  const last = dialog.getByText("하이퍼차지 동안 더 빠르게 총알을 발사합니다.");
  await expect(last).not.toBeInViewport();
  await page.mouse.move(206, 457);
  await page.mouse.wheel(0, 5000);
  await expect(last).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByTestId("dialog-head")).toBeInViewport({ ratio: 1 });
  // 내용보다 높은 화면에서도 내용만큼 줄지 않는다
  await page.setViewportSize({ width: 412, height: 2000 });
  expect(await boxOf(dialog)).toMatchObject({ top: 56, height: 1888 });
});

test("빌드에서 연 창은 가젯 · 버피가 머리 바로 아래에 선다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 915 });
    const dialog = await openSpecimen(page, "brawler-info/items", `?font-scale=${scale}`);
    const items = dialog.getByTestId("info-items");
    const head = await boxOf(dialog.getByTestId("dialog-head"));
    // 4 는 본문의 위 여백이다
    await expect.poll(async () => (await boxOf(items)).top - head.bottom, `${width} · ${scale}배`).toBeCloseTo(4, 0);
    expect(await items.evaluate((el) => el.checkVisibility({ opacityProperty: true })), `${width} · ${scale}배: 투명하지 않다`).toBe(true);
  }
});

test("못 받은 창은 98 로 줄고 이름이 초상의 가운데에 선다", async ({ page }) => {
  const dialog = await openSpecimen(page, "brawler-info/failed");
  expect((await boxOf(dialog)).height).toBe(98);
  const [face, name] = [await boxOf(dialog.locator("img").first()), await boxOf(dialog.getByRole("heading", { name: "콜트" }))];
  expect([face.width, face.height, name.left - face.right]).toEqual([52, 32, 12]);
  expect(name.top + name.bottom).toBe(face.top + face.bottom);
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
    // 좁은 견본에도 같은 이름의 물음표가 있다
    const { top, bottom } = await boxOf(head);
    const mark = targets.find((target) => target.name === "평균 순위 설명" && target.top < bottom && target.bottom > top)!;
    for (const title of ["평균 순위", "전투"]) {
      const { x, width: long } = (await head.getByText(title, { exact: true }).boundingBox())!;
      expect(mark.left >= x + long || mark.right <= x, `${width} · ${scale}배 · ${title}: ${x} ~ ${x + long} · 물음표 ${mark.left} ~ ${mark.right}`).toBe(true);
    }
  }
});

// 숫자 칸은 앞 칸 위로 번지게 두어, 제목이 그만큼 넘어도 넘침으로 세지 않는다
test("평균 순위의 제목이 이름 칸을 넘지 않는다", async ({ page }) => {
  for (const id of ["table/average-rank-head", "table/average-rank-narrow"]) {
    for (const scale of [1, 1.15, 1.3]) {
      const head = await openSpecimen(page, id, `?font-scale=${scale}`);
      const name = await boxOf(head.getByText("브롤러", { exact: true }).locator("../.."));
      const title = await boxOf(head.getByRole("button", { name: "평균 순위 정렬, 오름차순" }));
      expect.soft(title.left - name.right, `${id} · ${scale}배`).toBeGreaterThanOrEqual(0);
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

test("일곱 자리 전투 수가 앞 숫자와 겹치지 않는다", async ({ page }) => {
  for (const scale of [1, 1.15, 1.3]) {
    const row = await openSpecimen(page, "table/enemy-seven-digits", `?font-scale=${scale}`);
    const winRate = (await row.getByText("27.7%", { exact: true }).boundingBox())!;
    const battles = (await row.getByText("1,234,567", { exact: true }).boundingBox())!;
    expect.soft(battles.x - (winRate.x + winRate.width), `${scale}배`).toBeGreaterThan(2);
  }
});

test("이벤트가 셋이거나 브롤러가 둘이어도 카드의 폭이 그대로다", async ({ page }) => {
  const widths = async (id: string) =>
    (await openSpecimen(page, id)).getByRole("link").evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().width));
  // 폭 380 을 사이 8 로 나눈 둘
  expect(await widths("home/rotation-few")).toEqual([186, 186, 186]);
  const three = await widths("home/top");
  expect(three).toHaveLength(3);
  expect(await widths("home/top-few")).toEqual(three.slice(0, 2));
});

test("긴 맵 이름의 카드는 폭 176 에서 끝이 줄어든다", async ({ page }) => {
  // 이름의 폭에만 글자 배율을 곱한다
  for (const [scale, width] of [[1, 176], [1.3, 48 + 128 * 1.3]] as const) {
    const card = (await openSpecimen(page, "home/rotation-long", `?font-scale=${scale}`)).getByRole("link").first();
    expect((await card.boundingBox())!.width, `${scale}배`).toBeCloseTo(width, 1);
    const isCut = await card.getByText("끝없이 펼쳐진 모래 언덕").evaluate((name) => name.scrollWidth > name.clientWidth);
    expect(isCut, `${scale}배`).toBe(true);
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
  for (const [y, top] of [[420, 40], [410, 88]] as const) {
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
    ["screen/club", 420, ["역할 정렬", "트로피 정렬, 내림차순"]],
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
  await moveTo(page, 0);
  // 탭은 첫 글자가, 셀렉트는 오른쪽 끝이 표의 끝에 맞는다
  expect((await across(page.getByRole("tablist")))[0]).toBe(108);
  expect((await across(page.getByRole("combobox")))[1]).toBe(684);
});

test("하단은 내용이 짧아도 화면 끝까지 닿고 높이가 시안과 같다", async ({ page, context }) => {
  await openSpecimen(page, "screen/home");
  const footer = page.getByTestId("footer");
  const { x, y, width, height } = (await footer.boundingBox())!;
  expect({ x, width, bottom: y + height }).toEqual({ x: 0, width: 412, bottom: 915 });
  const design = await openBoard(await context.newPage(), { board: "AppFooter", at: "footer" });
  expect(height).toBe((await design.boundingBox())!.height);
});

const FOOTER_LINKS = ["소개", "이용약관", "개인정보처리방침", "의견 보내기"];

test("하단의 첫 링크는 내용의 시작선에 서고 링크 사이는 24 다", async ({ page }) => {
  for (const [screen, start] of [[412, 16], [800, 116]] as const) {
    await page.setViewportSize({ width: screen, height: 915 });
    await openSpecimen(page, "screen/home");
    const links = await Promise.all(FOOTER_LINKS.map((name) => boxOf(page.getByText(name, { exact: true }))));
    expect(links[0]!.left, `${screen}`).toBe(start);
    links.slice(1).forEach(({ left }, i) => expect(left - links[i]!.right, `${screen} · ${FOOTER_LINKS[i]} 뒤`).toBeCloseTo(24));
    expect(await page.getByTestId("footer").boundingBox(), `${screen}`).toMatchObject({ x: 0, width: screen });
  }
});

test("하단의 링크가 들지 않으면 시안처럼 다음 줄로 간다", async ({ page, context }) => {
  const board = await context.newPage();
  // 시안의 글자는 커지지 않아 폭을 줄여 견준다
  for (const one of [page, board]) await one.setViewportSize({ width: 300, height: 915 });
  const { inside, ...place } = PLACES["footer/all"] as Placed;
  const design = await openBoard(board, place);
  const mobile = await openSpecimen(page, "footer/all");
  expect(differences(await design.evaluate(measure), await mobile.evaluate(measure))).toEqual([]);
  const [first, last] = await Promise.all(["소개", "의견 보내기"].map((name) => boxOf(mobile.getByText(name, { exact: true }))));
  expect(last!.top - first!.top).toBe(48);
});

test("하단의 링크가 들지 않으면 다음 줄로 가고 누르는 범위가 48 이상이다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 915 });
  await openSpecimen(page, "footer/all", "?font-scale=1.3");
  await page.evaluate(() => document.fonts.ready);
  const links = await Promise.all(FOOTER_LINKS.map((name) => boxOf(page.getByText(name, { exact: true }))));
  expect(links.map(({ top }) => top - links[0]!.top)).toEqual([0, 0, 0, 48]);
  expect(links[3]!.left).toBe(links[0]!.left);
  const targets = (await page.evaluate(touchTargets)).filter(({ name }) => FOOTER_LINKS.includes(name));
  expect(targets.map(({ height }) => height)).toEqual([48, 48, 48, 48]);
});

test("하단의 링크는 아래 안전 영역이 0 인 기기에서도 누르는 범위가 48 이상이다", async ({ page, device }) => {
  await setInsets(device, 0);
  await openSpecimen(page, "screen/home");
  const targets = await page.evaluate(touchTargets);
  for (const name of [...FOOTER_LINKS, "Supercell's Fan Content Policy"]) {
    const { width, height } = targets.find((one) => one.name === name)!;
    expect.soft(Math.min(width, height), name).toBeGreaterThanOrEqual(48);
  }
});

test("소개의 제목 · 글 · 버튼이 시안과 같은 자리에 같은 모양으로 선다", async ({ page, context }) => {
  const board = await context.newPage();
  await openBoard(board, { board: "AppAbout", at: "article" });
  await openSpecimen(page, "screen/about");
  // 앱의 글은 낱말 가운데에서도 꺾인다. 줄마다 견주게 시안처럼 낱말에서만 꺾는다
  await page.addStyleTag({ content: "* { word-break: keep-all }" });
  // 버전은 올릴 때마다 바뀐다
  const version = await page.getByText(/^버전 \d+\.\d+\.\d+$/).textContent();
  await board.locator("[aria-labelledby='about-app'] > p").evaluate((el, text) => void (el.textContent = text), version);
  const sectionOf = (title: string) => page.getByRole("heading", { name: title, exact: true }).locator("..");
  for (const [at, one] of [
    ["h1", page.getByRole("heading", { name: "소개", exact: true })],
    ["article > div.l-stack-12", page.getByText("다음 판, 조금 더 이기고 싶다면").locator("..")],
    ["[aria-labelledby='about-disclaimer']", sectionOf("면책 안내")],
    ["[aria-labelledby='about-contact']", sectionOf("문의")],
    ["[aria-labelledby='about-app']", sectionOf("앱 정보")],
  ] as const) {
    const design = await drawn(board.locator(at));
    const mobile = await drawn(one);
    expect(differences(await design.evaluate(measure), await mobile.evaluate(measure)), at).toEqual([]);
    // 시안은 문서가, 앱은 본문이 밀린다
    const [want, got] = await Promise.all([design.evaluate((el) => el.getBoundingClientRect().top + scrollY), mobile.evaluate((el) => el.getBoundingClientRect().top + el.closest('[data-testid="scroll"]')!.scrollTop)]);
    expect(got, at).toBeCloseTo(want, 0);
  }
});

test("라이선스 창의 머리와 첫 줄들이 시안과 같다", async ({ page, context }) => {
  const design = await openBoard(await context.newPage(), { board: "AppAbout?licenses=open", at: ".isg-dialog" });
  const mobile = await openSpecimen(page, "licenses/all");
  const list = mobile.getByRole("heading", { name: "MIT", exact: true }).locator("..");
  const same = async (what: string, want: Locator, got: Locator) => {
    expect(differences(await want.evaluate(measure), await got.evaluate(measure)), what).toEqual([]);
    const [board, app] = [await boxOf(want), await boxOf(got)];
    expect(app.top - (await boxOf(mobile)).top, what).toBeCloseTo(board.top - (await boxOf(design)).top, 0);
  };
  await same("머리", design.locator(".isg-dialog__head"), mobile.getByTestId("dialog-head"));
  await same("라이선스의 이름", design.locator("h3"), list.locator("> *").first());
  for (let i = 0; i < 5; i++) {
    const [want, got] = [design.locator(".l-library").nth(i), list.locator("> *").nth(i + 1)];
    // 라이브러리를 더하고 올리면 이름이 바뀐다. 시안에 앱의 글을 넣고 견준다
    const texts = await got.locator("> *").allTextContents();
    await want.locator("p").evaluateAll((all, next) => all.forEach((el, n) => (el.textContent = next[n]!)), texts);
    await same(texts[0]!, want, got);
  }
});

test("의견 창의 쓴 것 · 보내는 중 · 실패 · 보냄이 시안과 같다", async ({ page, context }) => {
  const board = await context.newPage();
  let answer!: (status: number) => void;
  await page.route("**/v1/feedback", async (route) => {
    const status = await new Promise<number>((resolve) => (answer = resolve));
    await route.fulfill({ status, json: { id: 1 } });
  });
  const dialog = await openSpecimen(page, "feedback/empty");
  const send = dialog.getByRole("button", { name: "보내기" });
  const same = async (state: string) => {
    const design = await openBoard(board, { board: `AppFeedback?state=${state}`, at: ".isg-dialog" });
    // 진행 아이콘은 시안에서도 150ms 뒤에 나타난다
    if (state === "sending") for (const one of [design, dialog]) await expect(one.locator('[aria-busy="true"] svg')).toBeVisible();
    expect.soft(differences(await design.evaluate(measure), await (await drawn(dialog)).evaluate(measure)), state).toEqual([]);
  };
  await openBoard(board, { board: "AppFeedback?state=filled", at: ".isg-dialog" });
  await dialog.getByRole("radio", { name: "불만족", exact: true }).click();
  await dialog.getByRole("textbox", { name: "의견" }).fill(await board.getByRole("textbox", { name: "의견" }).inputValue());
  await same("filled");
  await send.click();
  await expect(send).toHaveAttribute("aria-busy", "true");
  await same("sending");
  answer(500);
  await expect(dialog.getByText("의견을 보내지 못했어요")).toBeVisible();
  await same("failed");
  await send.click();
  await expect(send).toHaveAttribute("aria-busy", "true");
  answer(201);
  await expect(dialog.getByText("의견을 보냈어요")).toBeVisible();
  await same("sent");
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

test("오류 화면의 제목이 시안과 같은 높이에 선다", async ({ page, context }) => {
  const design = await openBoard(await context.newPage(), { board: "AppError", at: ".isg-state__title" });
  await openSpecimen(page, "screen/failure");
  const title = await drawn(page.getByRole("heading", { name: "문제가 발생했어요" }));
  expect((await title.boundingBox())!.y).toBe((await design.boundingBox())!.y);
});

test("최근 검색의 칸과 줄이 시안과 같은 자리에 선다", async ({ page, context }) => {
  const board = await context.newPage();
  await openSpecimen(page, "screen/search");
  await drawn(page.getByTestId("scroll"));
  const row = (name: RegExp) => page.getByRole("link", { name }).locator("..");
  const item = (n: number) => `.isg-searchdrop__item:nth-child(${n})`;
  // 이벤트의 글과 초상 · 모드 칸의 색은 웹을 따라 시안과 다르다
  const ONLY_PLACE = new Set([item(2), item(3)]);
  for (const [at, mobile] of [
    [".isg-search", page.getByRole("searchbox").locator("..")],
    [".isg-searchdrop", page.getByTestId("search-panel")],
    [".isg-searchdrop__head", page.getByRole("heading", { name: "최근 검색" }).locator("..")],
    [item(1), row(/^HelloWorld, /)],
    [item(2), row(/^뜨거운 감자, /)],
    [item(3), row(/^콜트, /)],
    [item(4), row(/^브롤 연구소, /)],
  ] as const) {
    const design = await openBoard(board, { board: "AppSearchRecent", at });
    expect.soft(await mobile.boundingBox(), at).toEqual(await design.boundingBox());
    if (at === ".isg-searchdrop" || ONLY_PLACE.has(at)) continue;
    expect.soft(differences(await design.evaluate(measure), await mobile.evaluate(measure)), at).toEqual([]);
  }
});

/** 미리보기의 묶음. */
const previewGroups = (page: Page) => page.getByTestId("search-panel").locator("> *");
const boxOf = async (one: Locator) => {
  const { x, y, width, height } = (await one.boundingBox())!;
  return { left: x, top: y, right: x + width, bottom: y + height, width, height };
};

test("여러 줄 칸은 이름 · 여섯 줄 · 적은 만큼이 8 사이로 서고, 길면 칸 안에서 밀린다", async ({ page }) => {
  for (const [width, scale] of [[412, 1], [360, 1.3], [320, 1.3]] as const) {
    const device = `${width} · ${scale}배`;
    await page.setViewportSize({ width, height: 915 });
    await openGallery(page, `/text-area?font-scale=${scale}`);
    for (const [state, written] of [["empty", "0"], ["filled", "50"], ["full", "1,950"]] as const) {
      const area = page.getByTestId(`text-area/${state}`);
      const input = area.getByRole("textbox", { name: "의견" });
      const [label, box, count] = [await boxOf(area.getByText("의견", { exact: true })), await boxOf(input), await boxOf(area.getByText(`${written} / 1,950`))];
      expect.soft([label.height, box.top - label.bottom, box.height, count.top - box.bottom, count.height].map(Math.round), `${device} · ${state}`).toEqual(
        [20 * scale, 8, 120 * scale + 24, 8, 16 * scale].map(Math.round),
      );
      expect.soft([box.left, count.right], `${device} · ${state}`).toEqual([label.left, box.right]);
      const hidden = await input.evaluate((el) => el.scrollHeight - el.clientHeight);
      expect.soft(hidden > 0, `${device} · ${state}: 칸 안에서 밀린다`).toBe(state === "full");
    }
    await expect(page.getByTestId("text-area/empty").getByRole("textbox")).toHaveCSS("background-color", "rgb(242, 244, 246)");
  }
});

test("미리보기의 머리는 32, 줄은 56, 묶음 사이는 13 이고 글은 결과 표보다 얇고 작다", async ({ page }) => {
  const look = (one: Locator) =>
    one.evaluate((el) => {
      const { fontSize, lineHeight, fontWeight } = getComputedStyle(el);
      return `${fontSize} ${lineHeight} ${fontWeight}`;
    });
  for (const id of ["screen/search-preview", "screen/search-waiting"]) {
    await openSpecimen(page, id);
    const groups = await previewGroups(page).all();
    expect(groups, id).toHaveLength(4);
    let above: number | null = null;
    for (const group of groups) {
      const head = await boxOf(group.locator("> *").first());
      expect(head.height, id).toBe(32);
      if (above !== null) expect(head.top - above, id).toBe(13);
      above = (await boxOf(group)).bottom;
    }
  }
  // 기다리는 줄: 얼굴 32 와 줄의 45%
  for (const group of await previewGroups(page).all()) {
    const row = group.locator("> *").nth(1);
    const { left, height } = await boxOf(row);
    expect(height).toBe(56);
    const [face, words] = [await boxOf(row.locator("> *").first()), await boxOf(row.locator("> *").nth(1))];
    expect([face.left - left, face.width, face.height, words.left - face.right, words.width]).toEqual([16, 32, 32, 12, 171]);
  }

  // 글자를 키워도 줄이 온 자리가 밀리지 않는다
  const firstRow = async (id: string) => {
    await openSpecimen(page, id, "?font-scale=1.3");
    return boxOf(previewGroups(page).first().locator("> *").nth(1));
  };
  expect(await firstRow("screen/search-waiting")).toEqual(await firstRow("screen/search-preview"));

  await openSpecimen(page, "screen/search-preview");
  const panel = page.getByTestId("search-panel");
  for (const row of await panel.getByRole("link").all()) expect((await boxOf(row)).height).toBe(56);
  expect(await look(panel.getByText("콜트장인"))).toBe("14px 20px 400");
  expect(await look(panel.getByText("#VP2GQ0LYC · 마스터 II"))).toBe("12px 16px 400");
  expect(await look(panel.getByText("42,096"))).toBe("12px 16px 400");
  // 끝: 그림 16 과 글의 사이는 트로피 8, 불러오기 2 이고 줄의 오른쪽 16 에서 끝난다
  for (const [id, text, gap] of [["screen/search-preview", "42,096", 8], ["screen/search-preview-tag", "불러오기", 2]] as const) {
    await openSpecimen(page, id);
    const [words, icon] = [await boxOf(panel.getByText(text)), await boxOf(panel.getByText(text).locator("..").locator("svg"))];
    const [first, last] = words.left < icon.left ? [words, icon] : [icon, words];
    expect([icon.width, last.left - first.right, 412 - last.right], text).toEqual([16, gap, 16]);
  }
});

test("미리보기는 폭 800 에서 면은 끝까지, 줄은 600 안의 가운데다", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 915 });
  await openSpecimen(page, "screen/search-preview");
  expect(await boxOf(page.getByTestId("search-panel"))).toMatchObject({ left: 0, right: 800 });
  const rows = page.getByTestId("search-panel").getByRole("link");
  expect(await rows.count()).toBe(9);
  for (const row of await rows.all()) expect(await boxOf(row)).toMatchObject({ left: 100, right: 700 });
});

test("검색 결과의 칸 · 태그 찾는 법 · 카드 머리 · 더 보기가 시안과 같은 자리에 선다", async ({ page, context }) => {
  const board = await context.newPage();
  const design = (at: string) => openBoard(board, { board: "AppSearch", at });
  await openSpecimen(page, "screen/search-result");
  await drawn(page.getByTestId("scroll"));
  const head = (title: string) => page.getByRole("heading", { name: title }).locator("../..");
  const card = (n: number) => `.l-st-result > .isg-card:nth-child(${n})`;
  for (const [at, mobile] of [
    [".isg-search", page.getByRole("searchbox").locator("..")],
    [".l-guide > .isg-btn", page.getByRole("button", { name: "태그 찾는 법" }).locator("> *")],
    ...["브롤러", "플레이어", "클럽"].flatMap((title, i) => [
      [`${card(i + 1)} .isg-card__head`, head(title)] as const,
      [`${card(i + 1)} thead > tr`, head(title).locator("+ *")] as const,
    ]),
    [".l-more", page.getByRole("button", { name: "더 보기" }).locator("..")],
  ] as const) {
    const want = await design(at);
    expect.soft(await mobile.boundingBox(), at).toEqual(await want.boundingBox());
    const skip = /tr$|more$/.test(at) ? { fills: ROW_FILLS } : {};
    const different = differences(await want.evaluate(measure), await mobile.evaluate(measure), skip);
    // 시안의 '티어' 는 칸의 왼쪽에 붙어 아래의 배지와 어긋난다. 앱은 배지와 함께 가운데다
    expect.soft(different.filter((line) => !line.includes('"티어".x')), at).toEqual([]);
  }
});

test("랭크 그림과 이름이 시안과 같은 자리다", async ({ page, context }) => {
  const at = '.isg-table__row:has-text("#VP2GQ0LYC")';
  const design = await openBoard(await context.newPage(), { board: "AppSearch", at });
  const mobile = await openSpecimen(page, "search-result/player-rank");
  const ranks = [design.locator(".l-subrank"), mobile.getByText("마스터 II").locator("..")] as const;
  expect(differences(await ranks[0].evaluate(measure), await ranks[1].evaluate(measure))).toEqual([]);
  /** 줄의 왼쪽 위에서 잰 랭크의 자리와 작은 줄이 끝나는 곳. */
  const place = async (row: Locator, rank: Locator) => {
    const [outer, inner] = [await boxOf(row), await boxOf(rank)];
    const club = (await row.evaluate(measure)).texts.find(({ text }) => text.includes("브롤 연구소"))!;
    return [inner.left - outer.left, inner.top - outer.top, club.x + club.width];
  };
  const [want, got] = [await place(design, ranks[0]), await place(mobile, ranks[1])];
  want.forEach((value, i) => expect.soft(got[i]).toBeCloseTo(value, 0));
});

test("폭 360 에서 태그는 온전하고 클럽부터 줄어든다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 915 });
  /** 이 견본에서 … 로 줄어든 글. */
  const cut = async (id: string, scale: number) => {
    await openSpecimen(page, id, `?font-scale=${scale}`);
    return (await page.evaluate(overflowing)).filter((line) => line.startsWith(`말줄임 ${id} `)).map((line) => /"(.+)"$/.exec(line)![1]);
  };
  expect(await cut("search-result/player-rank", 1)).toEqual(["· 브롤 연구소"]);
  // 글자를 키우면 클럽의 자리가 없어지고 랭크까지 준다
  expect(await cut("search-result/player-rank", 1.3)).toEqual(["마스터 II"]);

  // 클럽의 줄은 태그가 줄고 멤버 수가 한 줄로 남는다
  expect(await cut("search-result/club", 1)).toEqual([]);
  expect(await cut("search-result/club", 1.3)).toEqual(["#2PQ9L8YV"]);
  const members = page.getByTestId("search-result/club").getByText("· 멤버 27/30");
  expect((await boxOf(members)).height).toBeCloseTo(textStyles.data.lineHeight * 1.3, 1);
});

/** 화면 견본의 표 머리줄. 붙은 사본이 아니라 내용 안의 것이다. */
const tableHead = (page: Page) => page.locator('[data-testid="screen-head"] + * > *');
/** 랭킹 견본의 한 줄. */
const rankingRow = (page: Page, rank: number) => page.getByRole("link", { name: new RegExp(`^${rank}위`) }).locator("..");
const headerTop = async (page: Page) => (await page.getByTestId("header").boundingBox())!.y;
const stickyTop = async (page: Page) => (await page.getByTestId("sticky").boundingBox())!.y;
/** 손가락으로 표를 잡고 이만큼 민다. 음수면 위로 밀어 화면이 내려간다. fling 은 빠르게 밀고 놓아 미끄러지게 한다. */
const swipe = (device: CDPSession, distance: number, fling = false) =>
  device.send("Input.synthesizeScrollGesture", { x: 206, y: 600, yDistance: distance, speed: fling ? 20_000 : 800, preventFling: !fling, gestureSourceType: "touch" });
/** 네 변의 안쪽 끝과 가운데를 덮은 것이 없는가. */
const isOnTop = (one: Locator) =>
  one.evaluate((el) => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    return [[x, top + 2], [right - 2, y], [x, bottom - 2], [left + 2, y], [x, y]].every(([at, down]) => el.contains(document.elementFromPoint(at!, down!)));
  });

test("랭킹의 제목 · 탭 · 셀렉트 · 표가 시안과 같은 자리에 같은 모양으로 선다", async ({ page, context }) => {
  const board = await context.newPage();
  await openSpecimen(page, "screen/ranking");
  await drawn(page.getByTestId("scroll"));
  for (const [at, mobile] of [
    [".isg-pagehead__text", page.getByRole("heading", { name: "트로피 랭킹" }).locator("..")],
    [".isg-tabs", page.getByRole("tablist")],
    [".isg-select", page.getByRole("combobox")],
    ["thead > tr", tableHead(page)],
    ...[1, 2, 4, 5, 11].map((rank) => [`.isg-table__row:nth-child(${rank})`, rankingRow(page, rank)] as const),
  ] as const) {
    const design = await openBoard(board, { board: "AppRanking", at });
    expect.soft(await mobile.boundingBox(), at).toEqual(await design.boundingBox());
    const skip = at === "thead > tr" ? { fills: ROW_FILLS } : {};
    expect.soft(differences(await design.evaluate(measure), await mobile.evaluate(measure), skip), at).toEqual([]);
  }
});

test("클럽 랭킹의 설명 · 탭 · 셀렉트 · 표가 시안과 같은 자리에 같은 모양으로 선다", async ({ page, context }) => {
  const board = await context.newPage();
  await openSpecimen(page, "screen/ranking");
  await page.getByRole("tab", { name: "클럽" }).tap();
  await drawn(page.getByTestId("scroll"));
  for (const [at, mobile] of [
    [".isg-pagehead__text", page.getByRole("heading", { name: "트로피 랭킹" }).locator("..")],
    [".isg-tabs", page.getByRole("tablist")],
    [".isg-select", page.getByRole("combobox")],
    ["thead > tr", tableHead(page)],
    ...[1, 2, 3, 4].map((rank) => [`.isg-table__row:nth-child(${rank})`, rankingRow(page, rank)] as const),
  ] as const) {
    const design = await openBoard(board, { board: "AppRanking?tab=clubs", at });
    expect.soft(await mobile.boundingBox(), at).toEqual(await design.boundingBox());
    const skip = at === "thead > tr" ? { fills: ROW_FILLS } : {};
    expect.soft(differences(await design.evaluate(measure), await mobile.evaluate(measure), skip), at).toEqual([]);
  }
});

test("국가가 탭 옆에 들지 않으면 시안처럼 탭 아래의 거르기 줄로 간다", async ({ page, context }) => {
  const board = await context.newPage();
  // 보드의 글자는 커지지 않으므로 1배에서 들지 않는 폭으로 견준다
  for (const one of [page, board]) await one.setViewportSize({ width: 290, height: 915 });
  await openSpecimen(page, "screen/ranking");
  const design = await openBoard(board, { board: "AppRanking?country=below", at: ".isg-select" });
  const country = page.getByRole("combobox");
  expect(differences(await design.evaluate(measure), await country.evaluate(measure))).toEqual([]);
  // 설명이 두 줄인 탭이 있는 폭이라 앱은 머리를 더 높게 잡는다. 탭에서부터 잰다
  const below = async (select: Locator, tabs: Locator) => {
    const [one, from] = [(await select.boundingBox())!, (await tabs.boundingBox())!];
    return { x: one.x, y: one.y - from.y };
  };
  expect(await below(country, page.getByRole("tablist"))).toEqual(await below(design, board.locator(".isg-tabs")));
});

test("브롤러별 랭킹은 거르기 줄과 열린 목록의 자리가 시안과 같다", async ({ page, context }) => {
  const board = await context.newPage();
  await openSpecimen(page, "screen/ranking");
  await page.getByRole("tab", { name: "브롤러별" }).tap();
  const brawler = page.getByRole("combobox", { name: "브롤러, 쉘리" });
  for (const [at, mobile] of [
    [".isg-tabs", page.getByRole("tablist")],
    [".isg-filterbar > .isg-select", page.getByRole("combobox", { name: "국가, 글로벌" })],
    [".isg-select-wrap > .isg-select", brawler],
    ["thead > tr", tableHead(page)],
    [".isg-table__row:nth-child(5)", rankingRow(page, 5)],
  ] as const) {
    const design = await openBoard(board, { board: "AppSelectLong", at });
    expect.soft(await mobile.boundingBox(), at).toEqual(await design.boundingBox());
  }
  await brawler.tap();
  expect(await page.getByTestId("float").boundingBox()).toEqual(await board.locator(".isg-menu").boundingBox());
  await page.getByRole("radio", { name: "콜트" }).tap();
  await expect(page.getByRole("combobox", { name: "브롤러, 콜트" })).toBeVisible();
  // 머리줄은 거르기 줄의 56 만큼 더 내려야 붙는다
  await moveTo(page, 232);
  await expect(page.getByTestId("sticky")).not.toBeInViewport();
  await scrollTo(page, 233);
});

test("49 를 내리면 헤더가 숨고, 머리줄이 띠 아래에 붙고, 올리면 헤더가 나온다", async ({ page, device }) => {
  await openSpecimen(page, "screen/ranking");
  await page.mouse.move(206, 600);
  await page.mouse.wheel(0, 48);
  await expect.poll(() => page.getByTestId("scroll").evaluate((el) => el.scrollTop)).toBe(48);
  expect(await headerTop(page)).toBe(40);
  await page.mouse.wheel(0, 1);
  await expect.poll(() => headerTop(page)).toBe(-8);
  await expect(page.getByTestId("sticky")).not.toBeInViewport();

  await swipe(device, -300);
  await expect.poll(() => stickyTop(page)).toBe(40);
  expect(await headerTop(page)).toBe(-8);
  await swipe(device, 60);
  await expect.poll(() => headerTop(page)).toBe(40);
  expect(await stickyTop(page)).toBe(88);
});

test("셀렉트의 목록은 누른 자리에 맞고 헤더와 머리줄 위에 그려진다", async ({ page }) => {
  await openSpecimen(page, "screen/ranking");
  const country = page.getByRole("combobox", { name: /^국가/ });
  const list = page.getByTestId("float");
  const choose = async (name: string) => {
    await list.getByRole("radio", { name }).tap();
    await expect(list).toHaveCount(0);
    await expect(country).toHaveAccessibleName(`국가, ${name}`);
  };
  // 맨 위, 그리고 헤더가 숨은 자리
  for (const [scroll, header, name] of [[0, 40, "한국"], [100, -8, "글로벌"]] as const) {
    await moveTo(page, scroll);
    await expect.poll(() => headerTop(page)).toBe(header);
    const { x, y, width, height } = (await country.boundingBox())!;
    await country.tap();
    const opened = (await list.boundingBox())!;
    expect({ top: opened.y, right: opened.x + opened.width }).toEqual({ top: y + height + space[4], right: x + width });
    expect(await isOnTop(list), `${scroll} 을 내린 자리`).toBe(true);
    await choose(name);
  }

  // 낮은 화면에서는 위로 떠 헤더에 걸친다. 셀렉트가 보이는 동안은 머리줄이 붙지 않으므로 연 채로 내려 겹친다
  await page.setViewportSize({ width: 412, height: 300 });
  await moveTo(page, 0);
  await country.tap();
  // 붙은 머리줄은 40 ~ 84, 헤더는 40 ~ 88 이다
  expect((await list.boundingBox())!.y + 2).toBeLessThan(84);
  expect(await isOnTop(list), "헤더 위").toBe(true);
  await scrollTo(page, 400);
  await expect.poll(() => stickyTop(page)).toBe(40);
  expect(await isOnTop(list), "붙은 머리줄 위").toBe(true);
  await choose("한국");
});

test("200줄의 끝까지 세게 내려도 마지막 줄이 온전하고 제스처 막대에 가리지 않는다", async ({ page, device }) => {
  const last = rankingRow(page, 200);
  for (const bottom of [0, 24, 48]) {
    await setInsets(device, bottom);
    await openSpecimen(page, "screen/ranking");
    await expect.poll(async () => {
      await swipe(device, -500, true);
      return page.getByTestId("scroll").evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
    }).toBe(0);
    // 화면 끝의 여백 32 와 막대의 자리만큼 위에서 끝난다
    const { y, height } = (await last.boundingBox())!;
    expect(y + height, `${bottom}`).toBe(915 - 32 - bottom);
    expect(await isOnTop(last), `${bottom}`).toBe(true);
    expect(await page.evaluate(overflowing), `${bottom}`).toEqual([]);
  }
});

test("랭킹은 좁은 화면과 큰 글자에서도 넘치지 않고 누르는 범위가 48 이상이다", async ({ page }) => {
  // 바쁜 컴퓨터에서는 조합 하나가 5초를 넘는다
  test.setTimeout(90_000);
  const names = Object.keys(ELLIPSIZED).map((text) => `"${text}"`);
  for (const [width, scale] of [[320, 1], [320, 1.3], [360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 915 });
    await openSpecimen(page, "screen/ranking", `?font-scale=${scale}`);
    // 클럽의 멤버 수는 폭 320 에 글자를 키울 때만 끝이 줄어든다
    const members = width === 320 && scale > 1 ? /"멤버 \d+\/30"$/ : null;
    const check = async (where: string) => {
      const lines = await page.evaluate(overflowing);
      const isAllowed = (line: string) => line.startsWith("말줄임") && (names.some((name) => line.endsWith(name)) || !!members?.test(line));
      expect.soft(lines.filter((line) => !isAllowed(line)), `${width} · ${scale}배 · ${where}`).toEqual([]);
    };
    for (const type of ["플레이어", "클럽", "브롤러별"]) {
      await page.getByRole("tab", { name: type }).tap();
      await check(type);
      const small = (await page.evaluate(touchTargets)).filter((target) => target.width < 48 || target.height < 48);
      expect.soft(small, `${width} · ${scale}배 · ${type}`).toEqual([]);
    }
    const length = () => page.getByTestId("scroll").evaluate((el) => el.scrollHeight);
    const before = await length();
    await moveTo(page, 1_000_000);
    await expect(rankingRow(page, 200)).toBeInViewport({ ratio: 1 });
    // 줄 높이를 틀리게 알리면 줄을 그릴 때마다 화면의 길이가 바뀐다
    expect.soft(await length(), `${width} · ${scale}배 · 화면의 길이`).toBe(before);
    await check("세 자리 순위");
  }
});

test("줄을 누르면 열리고, 줄에서 밀기 시작하면 밀리기만 한다", async ({ page, device }) => {
  await openSpecimen(page, "screen/ranking");
  await swipe(device, -200);
  await expect.poll(() => page.getByTestId("scroll").evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  await expect(page).toHaveURL(/ranking$/);
  await rankingRow(page, 8).tap();
  await expect(page).toHaveURL(/club$/);
});

test("클럽의 보기 전환 · 제목 · 표 · 더 보기 · 소개가 시안과 같은 자리에 같은 모양으로 선다", async ({ page, context }) => {
  // 보드를 자리마다 새로 연다
  test.setTimeout(90_000);
  const board = await context.newPage();
  // 소개까지 한 화면에 든다. 밀지 않아야 자리를 견줄 수 있다
  for (const one of [page, board]) await one.setViewportSize({ width: 412, height: 1500 });
  const compare = async (name: string, places: readonly (readonly [at: string, mobile: Locator, skip?: Skip])[]) => {
    for (const [at, mobile, skip] of places) {
      const design = await openBoard(board, { board: name, at });
      // 시안의 덩어리도 300ms 뒤에 나타난다
      if (await design.locator(".isg-skeleton").count()) await board.waitForTimeout(600);
      expect.soft(await mobile.boundingBox(), `${name} ${at}`).toEqual(await design.boundingBox());
      expect.soft(differences(await design.evaluate(measure), await mobile.evaluate(measure), skip), `${name} ${at}`).toEqual([]);
    }
  };
  const views = page.getByRole("radiogroup", { name: "보기 전환" });
  const member = (name: string) => page.getByRole("link", { name: new RegExp(`^${name}, `) }).locator("..");
  await openSpecimen(page, "screen/club");
  await expect(member("Moonlit")).toBeVisible();
  await drawn(page.getByTestId("scroll"));
  await compare("AppClub", [
    [".isg-seg", views],
    ["#members-title", page.getByRole("heading", { name: "멤버" }).locator("..")],
    ["thead > tr", tableHead(page), { fills: ROW_FILLS }],
    [".isg-table__row:nth-child(1)", member("별빛토끼")],
    [".isg-table__row:nth-child(15)", member("Moonlit")],
    [".l-more", page.getByRole("button", { name: "더 보기" }).locator(".."), { fills: ROW_FILLS }],
    [".l-more > .isg-btn", page.getByRole("button", { name: "더 보기" })],
    [".isg-card--fold", page.getByRole("button", { name: "클럽 소개" }).locator("..")],
  ]);

  // 구간이 시안과 달라 화면에서는 카드의 자리만, 줄의 모양은 견본에서 견준다
  await page.getByRole("radio", { name: "트로피 분포" }).tap();
  const cardTop = async (one: Locator) => {
    const { x, y, width } = (await one.boundingBox())!;
    return { x, y, width };
  };
  const card = page.getByRole("heading", { name: "트로피 분포" }).locator("../../..");
  expect.soft(await cardTop(card)).toEqual(await cardTop(await openBoard(board, { board: "AppClub?view=dist", at: ".l-view-dist" })));
  const distribution = await openSpecimen(page, "trophy-distribution/middle");
  for (const [n, label] of [[1, "5만+, 1명"], [4, "3.5–4만, 9명"]] as const) {
    const design = await openBoard(board, { board: "AppClub?view=dist", at: `.l-dist__row:nth-child(${n})` });
    expect.soft(differences(await design.evaluate(measure), await distribution.getByLabel(label).evaluate(measure)), label).toEqual([]);
  }

  await openSpecimen(page, "screen/club-waiting");
  // 덩어리뿐인 줄이라 바탕을 끄면 견줄 것이 없다. 흰 면이 아니라 그 안의 줄을 견준다
  const waitingRow = (n: number) => page.locator('[aria-busy="true"]').last().locator("> *").nth(n - 1).locator("> *");
  await compare("AppLoadingClub", [
    [".isg-seg", views],
    ["thead > tr", tableHead(page), { fills: ROW_FILLS }],
    [".isg-table__row:nth-child(1)", waitingRow(1)],
    [".isg-table__row:nth-child(8)", waitingRow(8)],
  ]);
});

test("클럽은 넘치지 않고 누르는 범위가 48 이상이다", async ({ page }) => {
  test.setTimeout(90_000);
  const allowed = Object.keys(ELLIPSIZED).map((text) => `"${text}"`);
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    // 잘린 것은 재지 않으므로 모두 편 표와 펼친 소개가 한 화면에 들게 한다
    await page.setViewportSize({ width, height: 2600 });
    await openSpecimen(page, "screen/club", `?font-scale=${scale}`);
    const check = async (state: string, count: number) => {
      const lines = await page.evaluate(overflowing);
      expect.soft(lines.filter((line) => !(line.startsWith("말줄임") && allowed.some((text) => line.endsWith(text)))), `${width} · ${scale}배 · ${state}`).toEqual([]);
      const targets = await page.evaluate(touchTargets);
      expect.soft(targets.filter(({ name }) => / 트로피 [\d,]+$/.test(name)), `${width} · ${scale}배 · ${state}: 멤버`).toHaveLength(count);
      expect.soft(targets.filter((target) => target.width < 48 || target.height < 48), `${width} · ${scale}배 · ${state}`).toEqual([]);
    };
    await expect(page.getByRole("link", { name: /^Moonlit, / })).toBeVisible();
    await check("처음", 15);
    await page.getByRole("button", { name: "더 보기" }).tap();
    await expect(page.getByRole("link", { name: /^종이비행기, / })).toBeVisible();
    await check("모두 편 것", 28);
    await page.getByRole("button", { name: "클럽 소개" }).tap();
    await expect(page.getByText(/^매일 저녁 9시/)).toBeVisible();
    await check("펼친 소개", 28);
    await page.getByRole("radio", { name: "트로피 분포" }).tap();
    await expect(page.getByText("필요 트로피 30,000")).toBeVisible();
    await check("분포", 0);
  }
});

// 분포는 멤버보다 짧다. 스크롤이 위로 당겨지면 누른 칸이 달아난다
test("내린 채 보기를 바꿔도 누른 칸이 그 자리에 있다", async ({ page }) => {
  await openSpecimen(page, "screen/club");
  const views = page.getByRole("radiogroup", { name: "보기 전환" });
  // 가운데와, 상태 줄 띠에 위쪽 반이 가린 자리다
  for (const y of [150, 328]) {
    await moveTo(page, y);
    const { x, y: top, width } = (await views.boundingBox())!;
    const press = (at: number) => page.touchscreen.tap(x + width * at, top + 34);
    await press(0.75);
    await expect(page.getByRole("heading", { name: "트로피 분포" })).toBeVisible();
    expect((await views.boundingBox())!.y, `${y} 을 내린 자리`).toBe(top);
    await press(0.25);
    await expect(page.getByRole("heading", { name: "멤버" })).toBeVisible();
    expect((await views.boundingBox())!.y, `${y} 을 내린 자리`).toBe(top);
  }
});

/** 머리의 부품과 그 견본들에 있는 누를 것의 수. 기다리는 견본에는 없다. */
const HEADS = {
  // 복사 열하나, 갱신 열하나
  "profile-hero": 22,
  // 복사 여섯, 갱신 여섯, 물음표 여섯, 클럽 여섯
  "player-head": 24,
} as const;
/** 머리의 견본을 이 기기에서 모두 연다. */
async function openHeads(page: Page, width: number, scale: number, part: keyof typeof HEADS = "profile-hero") {
  await page.setViewportSize({ width, height: 915 });
  await openGallery(page, `/${part}?font-scale=${scale}`);
  // 덩어리(300ms)는 늦게 나타난다
  await page.waitForTimeout(600);
}
/** 화면에 잘린 것은 재지 못하므로 견본이 다 보이게 늘린다. */
async function showAll(page: Page, width: number) {
  const height = await page.getByTestId("parts-gallery").evaluate((el) => el.scrollHeight);
  await page.setViewportSize({ width, height: height + 915 });
}
const heightOf = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!.height;

for (const part of ["profile-hero", "player-head"] as const) {
  test(`${part} 의 글 · 그림 · 버튼이 겹치지 않고, 넘치지 않고, 누르는 범위가 48 이상이다`, async ({ page }) => {
    test.setTimeout(90_000);
    const heads = ids.filter((id) => partOf(id) === part);
    const allowed = Object.keys(ELLIPSIZED).map((text) => `"${text}"`);
    for (const width of [360, 375, 412]) {
      for (const scale of [1, 1.15, 1.3]) {
        const device = `${width} · ${scale}배`;
        await openHeads(page, width, scale, part);
        const lines = await page.evaluate(overflowing);
        expect.soft(lines.filter((line) => !(line.startsWith("말줄임") && allowed.some((text) => line.endsWith(text)))), device).toEqual([]);
        for (const id of heads) expect.soft(await page.getByTestId(id).evaluate(overlapping, undefined), `${device} · ${id}`).toEqual([]);
        await showAll(page, width);
        const targets = await page.evaluate(touchTargets);
        expect.soft(targets, device).toHaveLength(HEADS[part]);
        expect.soft(targets.filter((target) => target.width < 48 || target.height < 48), device).toEqual([]);
      }
    }
  });
}

// touchTargets 는 누르는 것끼리만 견준다. 물음표의 상자는 위아래 줄에 걸치므로 글이 덮는지 따로 본다
test("플레이어 머리의 물음표를 위아래 줄이 덮지 않는다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await openHeads(page, width, scale, "player-head");
    await showAll(page, width);
    const covered = await page.getByRole("button", { name: /^상위 .+ 설명$/ }).evaluateAll((marks) =>
      marks.map((mark) => {
        const { left, right, top, bottom } = mark.getBoundingClientRect();
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        const points = [[left + 1, top + 1], [right - 1, top + 1], [left + 1, bottom - 1], [right - 1, bottom - 1], [x, top + 1], [x, bottom - 1], [x, y]];
        return points.filter(([at, down]) => !mark.contains(document.elementFromPoint(at!, down!))).length;
      }),
    );
    expect.soft(covered, `${width} · ${scale}배`).toEqual([0, 0, 0, 0, 0, 0]);
  }
});

test("좁고 글자가 크면 이름 묶음은 얼굴의 가운데에, 버튼과 문구는 그 12 아래 한 줄에 선다", async ({ page }) => {
  await openHeads(page, 360, 1.3);
  for (const [state, last] of [["ready", "#88J8Q9RPV"], ["failed", "#88J8Q9RPV"], ["club", "가입 신청 필요"]] as const) {
    const head = page.getByTestId(`profile-hero/${state}`);
    const [face, name, bottom] = await Promise.all([head.locator("img").first(), head.getByRole("heading"), head.getByText(last)].map(boxOf));
    const button = await boxOf(head.getByRole("button", { name: /갱신|다시 시도/ }));
    const status = await boxOf(head.getByText(/^최근 업데이트/).locator(".."));
    // 칩은 글자보다 위아래로 2 × 배율씩 크다
    const whoBottom = bottom!.bottom + (state === "club" ? 2 * 1.3 : 0);
    const middle = ({ top, bottom: end }: { top: number; bottom: number }) => (top + end) / 2;
    expect.soft((name!.top + whoBottom) / 2, `${state}: 얼굴의 가운데`).toBeCloseTo(middle(face!), 0);
    expect.soft(button.left, state).toBe(16);
    expect.soft(button.top - Math.max(face!.bottom, whoBottom), `${state}: 얼굴 줄과의 사이`).toBeCloseTo(12, 0);
    expect.soft(status.left - button.right, `${state}: 버튼과 문구의 사이`).toBeCloseTo(12, 0);
    // 걸치는 카드가 버튼을 덮지 않는다. 카드의 안쪽 여백 12 까지다
    const label = await boxOf(head.getByText(/^(총 )?트로피$/));
    expect.soft(label.top - button.bottom, `${state}: 버튼과 카드 안의 글 사이`).toBeCloseTo(24, 0);
    expect.soft(middle(status), `${state}: 버튼의 가운데`).toBeCloseTo(middle(button), 0);
  }
});

test("갱신의 상태가 바뀌어도 머리의 높이가 같다", async ({ page }) => {
  const states = ["ready", "running", "done", "delayed", "none", "unknown", "waiting"];
  // 버튼 옆에서는 실패만 두 줄이라 문구 한 줄과 틈 2 만큼 높다. 얼굴 아래에서는 버튼이 두 줄보다 높다
  for (const [width, scale, taller] of [[360, 1, 18], [412, 1, 18], [412, 1.3, 16 * 1.3 + 2], [360, 1.15, 0], [360, 1.3, 0], [375, 1.3, 0]] as const) {
    await openHeads(page, width, scale);
    const [ready, ...others] = await Promise.all(states.map((state) => heightOf(page, `profile-hero/${state}`)));
    others.forEach((height, i) => expect.soft(height, `${width} · ${scale}배 · ${states[i + 1]}`).toBeCloseTo(ready!, 0));
    expect.soft(await heightOf(page, "profile-hero/failed"), `${width} · ${scale}배 · failed`).toBeCloseTo(ready! + taller, 0);
  }
});

test("값이 와도 머리의 높이가 같다", async ({ page }) => {
  for (const width of [360, 412]) {
    for (const scale of [1, 1.15, 1.3]) {
      await openHeads(page, width, scale);
      const height = await heightOf(page, "profile-hero/club");
      expect.soft(await heightOf(page, "profile-hero/club-waiting"), `${width} · ${scale}배`).toBeCloseTo(height, 0);
      if (width === 412 && scale === 1) expect(height).toBe(242);
    }
  }
});

test("값이 와도 플레이어 머리의 높이가 같다", async ({ page }) => {
  // 점수와 백분위가 두 줄로 꺾이면 높아진다. 견본의 한 자리 백분위(0.35)는 360 의 1.3배에서, 두 자리는 1.1배부터 꺾인다
  for (const [width, scale] of [[412, 1], [412, 1.15], [412, 1.3], [360, 1], [360, 1.15]] as const) {
    await openHeads(page, width, scale, "player-head");
    const height = await heightOf(page, "player-head/found");
    for (const state of ["waiting", "percentile-waiting"]) {
      expect.soft(await heightOf(page, `player-head/${state}`), `${width} · ${scale}배 · ${state}`).toBeCloseTo(height, 0);
    }
    if (width === 412 && scale === 1) expect(height).toBe(246);
  }
});

test("탭의 개수를 기다리거나 받지 못해도 높이가 같다", async ({ page }) => {
  for (const scale of [1, 1.3]) {
    await openGallery(page, `/tabs?font-scale=${scale}`);
    const height = await heightOf(page, "tabs/count");
    for (const state of ["count-waiting", "count-unknown"]) {
      expect.soft(await heightOf(page, `tabs/${state}`), `${scale}배 · ${state}`).toBeCloseTo(height, 1);
    }
  }
});

test("받는 동안의 요약과 다섯 줄이 시안과 같다", async ({ page, context }) => {
  const board = await context.newPage();
  for (const at of [".isg-card.l-recent", ".l-battles"]) {
    const design = await openBoard(board, { board: "AppLoadingPlayer", at });
    const loading = await openSpecimen(page, "loading-battles/all");
    const mobile = at === ".l-battles" ? page.getByTestId("loading-battles") : loading.locator("> * > *").first();
    expect.soft(differences(await design.evaluate(measure), await mobile.evaluate(measure)), at).toEqual([]);
  }
});

test("값이 와도 요약 아래가 밀리지 않는다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 915 });
    const query = `?font-scale=${scale}`;
    const summary = await boxOf(await openSpecimen(page, "recent-summary/all", query));
    const loading = await openSpecimen(page, "loading-battles/all", query);
    expect.soft((await boxOf(loading.locator("> * > *").first())).height, `${width} · ${scale}배`).toBeCloseTo(summary.height, 0);
    // 다섯 줄의 높이도 진짜 줄과 같다
    const waiting = await boxOf(page.getByTestId("loading-battles").locator("> *").first());
    await openSpecimen(page, "battle-row/defeat-open", query);
    const row = await boxOf(page.getByTestId("battle-row/defeat-open").getByRole("button"));
    expect.soft(waiting.height, `${width} · ${scale}배 · 줄`).toBeCloseTo(row.height, 0);
  }
});

test("전투 줄의 글과 그림이 겹치지 않는다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 915 });
    await openGallery(page, `/battle-row?font-scale=${scale}`);
    for (const id of ids.filter((one) => partOf(one) === "battle-row")) {
      expect.soft(await page.getByTestId(id).evaluate(overlapping, '[data-testid="star-player"]'), `${width} · ${scale}배 · ${id}`).toEqual([]);
    }
  }
});

test("경쟁전 전투의 그림은 랭크 여섯의 높이만 시안과 다르다", async ({ page, context }) => {
  const design = await (await openBoard(await context.newPage(), placeOf("battle-row/ranked-open")!)).evaluate(measure);
  const mobile = await (await openSpecimen(page, "battle-row/ranked-open")).evaluate(measure);
  const ranks = [[8, 164.5], [11, 212.5], [13, 260.5], [18, 416.5], [20, 464.5], [22, 512.5]] as const;
  expect(differences(design, mobile)).toEqual(ranks.map(([i, y]) => `marks[${i}].y: 시안 ${y} · 앱 ${y + 2.5}`));
});

test("브롤러 머리의 색 면과 초상과 정보 버튼이 시안과 같은 자리다", async ({ page, context }) => {
  const design = await (await openBoard(await context.newPage(), placeOf("brawler-hero/colt")!)).evaluate(measure);
  const mobile = await (await openSpecimen(page, "brawler-hero/colt")).evaluate(measure);
  const [portrait, icon] = design.marks;
  const tone = design.fills[1]!;
  expect(mobile.marks[0]).toMatchObject({ x: tone.x, y: tone.y, height: tone.height, color: `선 none · 채움 ${tone.color}` });
  expect(mobile.marks[0]!.width).toBeCloseTo(tone.width, 1);
  // 앱의 그림 요소는 창을 다 채우고 그 안의 왼쪽 아래에 그린다. 그려진 폭으로 견준다
  const drawnPortrait = await page.getByTestId("brawler-hero/colt").locator("img").evaluate((img: HTMLImageElement) => {
    const { objectFit, objectPosition } = getComputedStyle(img);
    return { objectFit, objectPosition, width: (img.naturalWidth / img.naturalHeight) * img.clientHeight };
  });
  expect(drawnPortrait).toEqual({ objectFit: "contain", objectPosition: "0px 100%", width: expect.closeTo(portrait!.width, 0) });
  expect(mobile.marks[1]).toMatchObject({ x: portrait!.x, y: portrait!.y, height: portrait!.height });
  expect(mobile.marks[2]).toEqual(icon);
});

test("폭 360 의 긴 이름이 시안과 같은 크기로 줄어 온전하다", async ({ page, context }) => {
  const board = await context.newPage();
  for (const one of [page, board]) await one.setViewportSize({ width: 360, height: 915 });
  const place = placeOf("brawler-hero/long")!;
  const design = await (await openBoard(board, place)).evaluate(measure);
  const mobile = await (await openSpecimen(page, "brawler-hero/long")).evaluate(measure);
  // 이름 칸 80.4 를 1배의 폭 115.2 로 나눈 만큼이다
  expect(mobile.texts[0]).toMatchObject({ text: "다이너마이크", size: expect.closeTo((20 * 80.4) / 115.2, 1) });
  // 브라우저는 글꼴의 위아래를 정수로 반올림해 줄의 가운데를 잡고, 앱은 반올림하지 않는다
  expect(differences(design, mobile, place.skip)).toEqual(['texts[0] "다이너마이크".baseline: 시안 41 · 앱 41.79']);
});

test("이름을 모르는 머리의 색 면과 덩어리가 시안과 같은 자리다", async ({ page, context }) => {
  const design = await openBoard(await context.newPage(), placeOf("brawler-hero/waiting")!);
  // 시안의 덩어리도 늦게 나타난다. 앱의 것을 기다린 뒤에 함께 잰다
  const mobile = await openSpecimen(page, "brawler-hero/waiting");
  const [want, got] = [await design.evaluate(measure), await mobile.evaluate(measure)];
  const tone = want.fills.splice(1, 1)[0]!;
  const { x, y, width, height, color } = got.marks.shift()!;
  expect({ x, y, width, height, color }).toEqual({ x: tone.x, y: tone.y, width: expect.closeTo(tone.width, 1), height: tone.height, color: `선 none · 채움 ${tone.color}` });
  expect(want.fills).toHaveLength(3);
  expect(differences(want, got)).toEqual([]);
});

/** 이벤트 머리를 시안의 이 보드와 견준다. 색 면은 시안이 바탕으로, 앱이 그림으로 칠해 따로 견준다. */
async function heroDifferences(page: Page, board: Page, name: string, id: string) {
  const design = await openBoard(board, { board: name, at: ".isg-maphero" });
  // 시안의 덩어리도 늦게 나타난다. 앱의 것을 기다린 뒤에 함께 잰다
  const hero = await openSpecimen(page, id);
  const [want, got] = [await design.evaluate(measure), await hero.evaluate(measure)];
  const tone = want.fills.splice(1, 1)[0]!;
  const { x, y, width, height, color } = got.marks.shift()!;
  expect({ x, y, width, color }, `${id}: 색 면`).toEqual({ x: tone.x, y: tone.y, width: tone.width, color: `선 none · 채움 ${tone.color}` });
  expect(height, `${id}: 색 면의 높이`).toBeCloseTo(tone.height, 0);
  return differences(want, got);
}

test("이벤트 머리의 색 면 · 그림 · 덩어리가 시안과 같은 자리다", async ({ page, context }) => {
  const board = await context.newPage();
  for (const state of ["result", "rank", "unsupported", "empty", "waiting", "rank-waiting", "unknown"]) {
    const id = `map-hero/${state}`;
    expect.soft(await heroDifferences(page, board, placeOf(id)!.board, id), id).toEqual([]);
  }
});

test("값이 와도 이벤트 머리의 높이가 같다", async ({ page }) => {
  // 폭 320 의 1.3배는 전투 수의 줄이 두 줄로 꺾여 뺀다
  for (const [width, scale] of [[320, 1], [360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 915 });
    await openGallery(page, `/map-hero?font-scale=${scale}`);
    expect.soft(await heightOf(page, "map-hero/waiting"), `${width} · ${scale}배`).toBeCloseTo(await heightOf(page, "map-hero/result"), 0);
    expect.soft(await heightOf(page, "map-hero/rank-waiting"), `${width} · ${scale}배 · 순위형`).toBeCloseTo(await heightOf(page, "map-hero/rank"), 0);
  }
});

test("이벤트 머리의 글과 그림이 겹치거나 넘치지 않고 누르는 범위가 48 이상이다", async ({ page }) => {
  const allowed = Object.keys(ELLIPSIZED).map((text) => `"${text}"`);
  for (const [width, scale] of [[320, 1], [320, 1.3], [360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    const device = `${width} · ${scale}배`;
    await page.setViewportSize({ width, height: 3000 });
    await openGallery(page, `/map-hero?font-scale=${scale}`);
    const lines = await page.evaluate(overflowing);
    expect.soft(lines.filter((line) => !(line.startsWith("말줄임") && allowed.some((text) => line.endsWith(text)))), device).toEqual([]);
    for (const id of ids.filter((one) => partOf(one) === "map-hero")) {
      // 색 면 위의 맵과 칩은 얹은 것이다
      const over = await page.getByTestId(id).evaluate(overlapping, '[data-testid="hero-map"]');
      // 차이는 줄이지 않는 글이라, 폭 320 에서 두 자리가 이어지면 2.5 겹친다
      expect.soft(over.filter((line) => width > 320 || !/^"\+1\d\.\d%p" × "\+1\d\.\d%p" 2\.5 /.test(line)), `${device} · ${id}`).toEqual([]);
    }
    const targets = await page.evaluate(touchTargets);
    // 셋이 있는 견본 셋에 여덟이다
    expect.soft(targets, device).toHaveLength(8);
    expect.soft(targets.filter((target) => target.width < 48 || target.height < 48), device).toEqual([]);
  }
});

test("글자를 키운 좁은 화면의 이벤트 카드는 시안처럼 한 줄에 둘이다", async ({ page, context }) => {
  const board = await context.newPage();
  for (const one of [page, board]) await one.setViewportSize({ width: 360, height: 915 });
  await openGallery(page, "/event-card?font-scale=1.3");
  const design = await openBoard(board, { board: "AppMaps?columns=two", at: ".isg-event" });
  const { width } = (await page.getByTestId("event-card/gem-grab").getByRole("link").boundingBox())!;
  expect(width).toBeCloseTo((await design.boundingBox())!.width, 1);
});

// 칩은 흐름에서 뺀 것이라 overflowing 이 보지 않는다. 미리보기는 카드에서 멈추지만 기기는 칸의 폭까지 커져 8 만큼 잘린다
test("가장 긴 남은 시간도 카드 안에 들고, 값이 와도 카드의 크기가 같다", async ({ page }) => {
  for (const [width, scale] of [[320, 1], [320, 1.3], [360, 1], [360, 1.15], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    const device = `${width} · ${scale}배`;
    await page.setViewportSize({ width, height: 915 });
    await openGallery(page, `/event-card?font-scale=${scale}`);
    const card = page.getByTestId("event-card/long").getByRole("link");
    const { right } = await boxOf(card);
    const written = await card.getByText("1분 미만 남음").evaluate((text) => {
      const line = document.createRange();
      line.selectNodeContents(text);
      return line.getBoundingClientRect().right;
    });
    // 칩의 오른쪽 여백 8 까지다
    expect.soft(written + 8, device).toBeLessThanOrEqual(right);
    const [waiting, shown] = await Promise.all(["event-card/waiting", "event-card/long"].map((id) => boxOf(page.getByTestId(id).locator("> *"))));
    expect.soft([waiting!.right, waiting!.height], device).toEqual([shown!.right, shown!.height].map((value) => expect.closeTo(value, 0)));
  }
});

test("기다리는 지표 카드는 전투 수 덩어리의 높이만 시안과 다르다", async ({ page, context }) => {
  const design = await openBoard(await context.newPage(), placeOf("key-card/waiting")!);
  // 시안의 덩어리도 늦게 나타난다. 앱의 것을 기다린 뒤에 함께 잰다
  const mobile = await openSpecimen(page, "key-card/waiting");
  expect(differences(await design.evaluate(measure), await mobile.evaluate(measure))).toEqual(["fills[1].y: 시안 12 · 앱 14", "fills[1].height: 시안 16 · 앱 12"]);
});

test("받는 중이거나 값이 없어도 지표 카드의 높이가 같다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 915 });
    await openGallery(page, `/key-card?font-scale=${scale}`);
    const height = await heightOf(page, "key-card/trophy");
    for (const state of ["waiting", "insufficient", "preparing", "failed"]) {
      expect.soft(await heightOf(page, `key-card/${state}`), `${width} · ${scale}배 · ${state}`).toBeCloseTo(height, 0);
    }
  }
});

test("기다리는 상대의 다섯 줄이 시안과 같다", async ({ page, context }) => {
  const board = await context.newPage();
  await openSpecimen(page, "matchups/waiting");
  for (const n of [1, 2, 3, 4, 5]) {
    const design = await openBoard(board, { board: "AppLoadingBrawler", at: `.l-mcard .isg-table__row:nth-child(${n})` });
    // 시안의 덩어리도 300ms 뒤에 나타난다
    await board.waitForTimeout(600);
    // 표 머리 다음의 줄에서 바탕을 칠하는 면의 안쪽
    const mobile = page.getByTestId("waiting-matchups").locator("> *").nth(n).locator("> *");
    expect.soft(differences(await design.evaluate(measure), await mobile.evaluate(measure)), `${n}째 줄`).toEqual([]);
  }
});

test("기다리는 이벤트의 세 줄이 시안과 같다", async ({ page, context }) => {
  const board = await context.newPage();
  await openSpecimen(page, "best-events/waiting");
  for (const n of [1, 2, 3]) {
    const design = await openBoard(board, { board: "AppLoadingBrawler?rest=shown", at: `#maps .isg-table__row:nth-child(${n})` });
    // 시안의 덩어리도 300ms 뒤에 나타난다
    await board.waitForTimeout(600);
    // 표 머리 다음의 줄에서 바탕을 칠하는 면의 안쪽
    const mobile = page.getByTestId("waiting-events").locator("> *").nth(n).locator("> *");
    expect.soft(differences(await design.evaluate(measure), await mobile.evaluate(measure)), `${n}째 줄`).toEqual([]);
  }
});

test("값이 와도 상대와 조합의 카드 아래가 밀리지 않는다", async ({ page }) => {
  for (const [width, scale] of [[360, 1], [360, 1.3], [412, 1], [412, 1.3]] as const) {
    await page.setViewportSize({ width, height: 915 });
    await openGallery(page, `/matchups?font-scale=${scale}`);
    const height = await heightOf(page, "matchups/enemy");
    for (const state of ["waiting", "trio"]) expect.soft(await heightOf(page, `matchups/${state}`), `${width} · ${scale}배 · ${state}`).toBeCloseTo(height, 0);
  }
});

test("자리가 모자라면 맵만 줄고 모드 이름은 온전하다", async ({ page }) => {
  const row = await openSpecimen(page, "battle-row/longest");
  // 이 폭에서 줄어드는 글은 견본을 모두 보아도 이것 하나다
  expect(await page.evaluate(overflowing)).toEqual(['말줄임 battle "플라잉 판타지"']);
  expect(await row.getByText("플라잉 판타지").evaluate((name) => name.scrollWidth > name.clientWidth)).toBe(true);
});

// 눈으로 보는 그림. 부품마다 한 장: 이름 · 시안 · 앱
for (const part of parts) {
  test(`${part} 를 나란히 찍는다`, async ({ page, context }) => {
    const specimens = ids.filter((id) => partOf(id) === part);
    // 견본마다 두 화면을 차례로 연다
    test.setTimeout(30_000 + specimens.length * 5_000);
    const board = await context.newPage();
    // 화면의 견본은 헤더나 붙은 줄만 재지만 그림은 화면째로 본다
    const shot = async (one: Locator) =>
      `<img style="max-width:100%;outline:1px dotted" src="data:image/png;base64,${(await (part === "screen" ? one.page() : one).screenshot({ animations: "disabled" })).toString("base64")}">`;
    let rows = "";
    for (const id of specimens) {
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
      test.setTimeout(30_000 + separate.length * 5_000);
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
