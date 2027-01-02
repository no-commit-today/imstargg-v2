import rotation from "@fixtures/events/rotation.json";
import type { Page } from "@playwright/test";
import { expect, test } from "../support/e2e";

/** 카드 하나가 지나가는 시간. */
const CARD_MS = 3500;
/** 줄이 한 프레임으로 셈하는 가장 긴 시간. */
const LONGEST_FRAME = 64;
/** 카드 사이. 자리를 읽을 때 붙는 끝수를 더했다. */
const GAP = 8.01;
/** 손가락의 표본 사이(ms). */
const SAMPLE_MS = 16;

interface Frame {
  t: number;
  /** 줄이 셈하는 시각. 64ms 보다 긴 프레임은 64ms 만 간다. */
  flowed: number;
  /** 줄이 왼쪽으로 간 거리. 감긴 것을 펴서 잇는다. */
  x: number;
  /** 두 벌을 합친 카드의 수. */
  count: number;
  /** 줄 안에서 카드가 덮지 않은 가장 넓은 자리. */
  gap: number;
  /** 가운데의 카드가 줄이 간 만큼에서 벗어난 거리. 사라졌으면 끝이 없다. */
  strayed: number;
  /** 프레임이 아니라 손을 뗀 순간이다. */
  lifted?: true;
}

/**
 * 화면을 열 때부터 프레임마다 줄과 카드의 자리를 적는다. 브라우저 안에서 돈다.
 * 줄의 것보다 먼저 읽으면 자리가 한 프레임 늦어, 늘 그 프레임의 맨 뒤에 부르게 한다.
 */
function recordRail(): void {
  const frames: Frame[] = [];
  Object.assign(window, { railFrames: frames });
  let seen: { name: string; left: number; right: number }[] = [];
  let before = 0;
  const read = () => {
    const line = document.querySelector<HTMLElement>('[data-testid="rail-line"]');
    if (!line) return null;
    const last = frames.at(-1);
    const at = new DOMMatrix(line.style.transform).m41;
    const lap = line.firstElementChild!.getBoundingClientRect().width;
    const by = before - at;
    // 가려지면 폭이 없어 감긴 것을 펴지 못한다
    const step = !last ? 0 : lap ? ((((by + lap / 2) % lap) + lap) % lap) - lap / 2 : by;
    before = at;
    if (!lap) return { x: (last?.x ?? 0) + step, count: 0, gap: 0, strayed: 0 };
    const rail = line.parentElement!.getBoundingClientRect();
    const cards = [...line.querySelectorAll('[role="link"]')]
      .map((card) => ({ name: card.getAttribute("aria-label")!, box: card.getBoundingClientRect() }))
      .map(({ name, box: { left, right } }) => ({ name, left: left - rail.left, right: right - rail.left }))
      .sort((one, two) => one.left - two.left);
    let covered = 0;
    let gap = 0;
    for (const { left, right } of cards) {
      gap = Math.max(gap, Math.min(left, rail.width) - covered);
      covered = Math.max(covered, Math.min(right, rail.width));
    }
    gap = Math.max(gap, rail.width - covered);
    const strayed = seen
      .filter(({ left, right }) => Math.min(left, left - step) > 20 && Math.max(right, right - step) < rail.width - 20)
      .map(({ name, left }) => Math.min(...cards.filter((card) => card.name === name).map((card) => Math.abs(card.left - (left - step)))));
    seen = cards;
    return { x: last ? last.x + step : 16 - at, count: cards.length, gap, strayed: Math.max(0, ...strayed) };
  };
  const native = window.requestAnimationFrame.bind(window);
  // 지금 프레임과 마지막으로 적은 프레임
  let [current, written] = [0, 0];
  const write = (t: number) => {
    current = written = t;
    const line = read();
    const last = frames.at(-1);
    if (line) frames.push({ t, flowed: last ? last.flowed + Math.min(t - last.t, 64) : 0, ...line });
    mine = native(write);
  };
  let mine = native(write);
  window.requestAnimationFrame = (run) => {
    const id = native((t) => {
      current = t;
      run(t);
    });
    // 이 프레임을 아직 적지 않았으면 적은 뒤에 저절로 맨 뒤가 된다
    if (current === written) {
      cancelAnimationFrame(mine);
      mine = native(write);
    }
    return id;
  };
  // 놓기 직전의 움직임까지 지난 자리에서 놓은 뒤를 잰다
  document.addEventListener("pointerup", () => {
    const last = frames.at(-1);
    const line = read();
    if (last && line) frames.push({ ...last, ...line, lifted: true });
  }, true);
}

const recorded = (page: Page) => page.evaluateHandle(() => (window as unknown as { railFrames: Frame[] }).railFrames);
/** 이 시각부터 적은 프레임. */
const framesFrom = async (page: Page, from = 0): Promise<Frame[]> => (await recorded(page)).evaluate((all, since) => all.filter(({ t }) => t >= since), from);
const lastFrame = async (page: Page): Promise<Frame> => (await recorded(page)).evaluate((all) => all.at(-1)!);
/** 마지막으로 손을 뗀 순간부터의 프레임. */
const framesAfterLift = async (page: Page): Promise<Frame[]> => (await recorded(page)).evaluate((all) => all.slice(all.findLastIndex(({ lifted }) => lifted)));
/** 줄의 시각으로 이만큼 지나기를 기다린다. 컴퓨터가 바쁘면 더 오래 걸린다. */
async function pass(page: Page, ms: number): Promise<void> {
  const { flowed } = await lastFrame(page);
  await (await recorded(page)).evaluate(
    (all, until) => new Promise<void>((resolve) => {
      const look = () => (all.at(-1)!.flowed >= until ? resolve() : setTimeout(look, 20));
      look();
    }),
    flowed + ms,
  );
}

/** 프레임마다의 빠르기(px/ms). */
const speeds = (frames: Frame[]) =>
  frames.slice(1).flatMap(({ x, flowed }, i) => {
    const ms = flowed - frames[i]!.flowed;
    return ms > 1 ? [(x - frames[i]!.x) / ms] : [];
  });
/** 줄이 저절로 흐르는 빠르기. */
const ownSpeed = (page: Page) =>
  page.getByTestId("rail-line").evaluate((line, card) => {
    const lap = line.firstElementChild!;
    return lap.getBoundingClientRect().width / lap.childElementCount / card;
  }, CARD_MS);

async function open(page: Page) {
  await page.addInitScript(recordRail);
  await page.goto("/");
  await expect(page.getByTestId("rail-line")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return ownSpeed(page);
}
/** 처음 여백을 지나 흐르기 시작한 줄. */
async function openFlowing(page: Page) {
  const own = await open(page);
  await expect.poll(async () => (await lastFrame(page)).x).toBeGreaterThan(20);
  return own;
}

/** 빠르기가 한쪽으로만 바뀐다. 튀거나 멈칫하지 않는다. */
function expectSteady(all: number[], way: "up" | "down") {
  const turns = all.slice(1).map((speed, i) => (speed - all[i]!) * (way === "up" ? 1 : -1));
  expect(Math.min(...turns), "거꾸로 바뀐 빠르기").toBeGreaterThan(-0.01);
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** 픽스처의 이벤트들. 첫째가 `ms` 뒤에 끝나고 나머지는 하루 뒤부터다. */
const endingIn = (ms: number, events: typeof rotation.content) => ({
  content: events.map((one, i) => ({ ...one, endTime: new Date(Date.now() + (i ? DAY * i : ms)).toISOString() })),
});
/** 이름이 짧은 다섯. */
const SHORT = rotation.content.filter(({ event }) => ["역전", "인기 급증", "암석 광산", "캐빈 피버", "오픈 필드"].includes(event.mapName.ko));
/** 카드가 읽히는 말의 이벤트. */
function idOf(label: string): number {
  const [map, mode] = label.split(", ");
  return rotation.content.find(({ event }) => event.mapName.ko === map && event.mode.name.ko === mode)!.event.id;
}

/** 좌표와 다른 자리에 그려진 모드 칸. 좌표가 맞아도 그림에 앞의 자리가 남을 수 있어, 찍은 그림에서 칸의 왼쪽 끝을 본다. */
async function misdrawn(page: Page): Promise<string[]> {
  const cells = await page.getByTestId("rail-line").locator('[role="link"]').evaluateAll((cards) =>
    cards
      .map((card) => ({ name: card.getAttribute("aria-label")!, cell: card.firstElementChild!.firstElementChild! }))
      .map(({ name, cell }) => ({ name, box: cell.getBoundingClientRect(), color: getComputedStyle(cell).backgroundColor }))
      .filter(({ box }) => box.left > 6 && box.right < innerWidth - 6)
      .map(({ name, box, color }) => ({ name, x: box.left, y: box.top + box.height / 2, color })),
  );
  expect(cells.length).toBeGreaterThan(1);
  const png = (await page.screenshot({ scale: "css" })).toString("base64");
  return page.evaluate(
    async ({ png, cells }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const pen = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
      pen.drawImage(image, 0, 0);
      const has = (x: number, y: number, color: string) => {
        const want = color.match(/\d+/g)!.map(Number);
        return [...pen.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3).every((value, i) => Math.abs(value - want[i]!) < 8);
      };
      return cells.filter(({ x, y, color }) => !has(x + 3, y, color) || has(x - 3, y, color)).map(({ name, x }) => `${name} ${x}`);
    },
    { png, cells },
  );
}

type Point = readonly [x: number, y: number];

/** 줄 위의 손가락. */
async function fingerOn(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const box = (await page.getByTestId("rail").boundingBox())!;
  const middle = box.y + box.height / 2;
  let at: Point = [0, 0];
  let clock = 0;
  // 누른 시각을 함께 보낸다. 컴퓨터가 바빠 늦게 닿아도 놓은 빠르기가 같다
  const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", points: Point[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })), timestamp: (clock += SAMPLE_MS) / 1000 });
  const step = ([x, y]: Point) => {
    at = [at[0] + x, at[1] + y];
    return send("touchMove", [at]);
  };
  const down = (x: number) => {
    at = [x, middle];
    clock = Date.now();
    return send("touchStart", [at]);
  };
  const up = () => send("touchEnd", []);
  const cancel = () => send("touchCancel", []);
  /** 표본마다 `by` 씩 민다. 하나가 닿은 뒤 다음을 보내 한데 뭉치지 않는다. */
  const move = async (by: Point, samples: number) => {
    for (let i = 0; i < samples; i++) {
      await page.waitForTimeout(SAMPLE_MS);
      await step(by);
    }
  };
  return {
    down,
    move,
    up,
    cancel,
    /** 밀다가 멈추지 않고 놓는다. 마지막 움직임과 떼는 것을 이어 보낸다. */
    flick: async (by: Point, samples: number) => {
      await move(by, samples - 1);
      await Promise.all([step(by), up()]);
    },
    /** 가운데쯤의 카드를 톡 누르고 그 이벤트를 준다. 손은 2 쯤 흔들린다. */
    tap: async () => {
      const cards = page.getByTestId("rail-line").locator('[role="link"]');
      // 카드 사이를 누르지 않게 한가운데를 고른다
      const { x, name } = await cards.evaluateAll((all) =>
        all
          .map((card) => ({ box: card.getBoundingClientRect(), name: card.getAttribute("aria-label")! }))
          .map(({ box, name }) => ({ x: box.left + box.width / 2, name }))
          .reduce((best, one) => (Math.abs(one.x - innerWidth / 2) < Math.abs(best.x - innerWidth / 2) ? one : best)),
      );
      await down(x);
      await move([1, 1], 2);
      await up();
      return idOf(name);
    },
    /** 둘째 손가락을 댄다. */
    second: (x: number) => send("touchStart", [at, [x, middle]]),
    /** 두 손가락을 함께 민다. */
    moveBoth: async ([x, y]: Point, other: number, samples: number) => {
      for (let i = 1; i <= samples; i++) {
        await page.waitForTimeout(SAMPLE_MS);
        await send("touchMove", [[at[0] + x * i, at[1] + y * i], [other + x * i, middle + y * i]]);
      }
    },
  };
}

type Finger = Awaited<ReturnType<typeof fingerOn>>;
/** 줄을 여러 번 밀어 이 거리까지 보낸다. 30 안쪽이면 그만둔다. */
async function dragTo(page: Page, finger: Finger, x: number) {
  const leftTo = async () => x - (await lastFrame(page)).x;
  for (let left = await leftTo(); left > 30; left = await leftTo()) {
    await finger.down(390);
    await finger.move([-Math.min(45, left / 7), 0], 8);
    await pass(page, 120);
    await finger.up();
  }
}

for (const [x, y] of [[20, 6], [12, 5.5]] as const) {
  test(`비스듬히 빠르게 밀어도 곧게 민 것과 같이 따라온다: (${x}, ${y})`, async ({ page }) => {
    await open(page);
    const finger = await fingerOn(page);
    const follow = async (by: Point) => {
      await finger.down(340);
      const from = await lastFrame(page);
      await finger.move([-by[0], by[1]], 8);
      await pass(page, 50);
      const to = await lastFrame(page);
      await finger.up();
      return to.x - from.x;
    };
    const straight = await follow([x, 0]);
    // 미는 것인 줄 안 첫 표본은 줄을 옮기지 않는다
    expect(straight).toBeCloseTo(x * 7, 0);
    expect(await follow([x, y])).toBeCloseTo(straight, 0);
  });
}

test("옆으로 밀기 시작했으면 뒤에 아래로 더 가도 놓지 않는다", async ({ page }) => {
  await open(page);
  const finger = await fingerOn(page);
  await finger.down(340);
  const from = await lastFrame(page);
  await finger.move([-10, 0], 3);
  await finger.move([-10, 30], 6);
  await pass(page, 50);
  expect((await lastFrame(page)).x - from.x).toBeCloseTo(80, 0);
  await finger.up();
});

test("다른 화면에 가려진 1.5초 동안 서 있고, 돌아오면 그 자리에서 이어 흐른다", async ({ page }) => {
  const own = await openFlowing(page);
  await page.getByRole("link", { name: "이벤트 전체" }).click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByTestId("rail-line")).toBeHidden();
  const hidden = await lastFrame(page);
  await pass(page, 1500);
  expect((await lastFrame(page)).x).toBe(hidden.x);

  await page.goBack();
  await expect(page.getByTestId("rail-line")).toBeVisible();
  await expect.poll(async () => (await lastFrame(page)).x).toBeGreaterThan(hidden.x + 10);
  const back = await framesFrom(page, hidden.t);
  const steps = back.slice(1).map(({ x }, i) => x - back[i]!.x);
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  // 돌아온 첫 프레임이 가려진 동안을 한꺼번에 가지 않는다
  expect(Math.max(...steps)).toBeLessThan(own * LONGEST_FRAME * 1.05);
});

test("손을 댄 채 화면이 가려져도 돌아오면 다시 흐른다", async ({ page }) => {
  await openFlowing(page);
  const finger = await fingerOn(page);
  await finger.down(200);
  await page.getByRole("link", { name: "이벤트 전체" }).dispatchEvent("click");
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByTestId("rail-line")).toBeHidden();
  // 떼면 톡 누른 것이 되어 그 자리에 온 목록의 카드가 열린다
  await finger.cancel();
  await page.goBack();
  await expect(page.getByTestId("rail-line")).toBeVisible();
  const { x } = await lastFrame(page);
  await expect.poll(async () => (await lastFrame(page)).x).toBeGreaterThan(x + 10);
});

test("줄 위에서 위아래로 밀면 화면이 스크롤되고 줄은 밀리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const own = await openFlowing(page);
  const finger = await fingerOn(page);
  const scrollTop = () => page.getByTestId("scroll").evaluate((scroll) => scroll.scrollTop);
  expect(await scrollTop()).toBe(0);
  const { t } = await lastFrame(page);
  await finger.down(180);
  await finger.move([4, -20], 10);
  await finger.up();
  await expect.poll(scrollTop).toBeGreaterThan(100);
  await pass(page, 200);
  const steps = speeds(await framesFrom(page, t));
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...steps)).toBeLessThan(own * 1.05);
});

test("2초 동안 첫 카드가 16 에 서 있다가 한 카드에 3.5초로 고르게 흐른다", async ({ page }) => {
  const own = await open(page);
  const card = page.getByTestId("rail-line").getByRole("link").first();
  expect((await card.boundingBox())!.x).toBe(16);
  await expect.poll(async () => (await lastFrame(page)).x, { timeout: 10_000 }).toBeGreaterThan(0);
  await pass(page, 3000);
  const frames = await framesFrom(page);
  const left = frames.findIndex(({ x }) => x !== 0);
  expect(left, "적은 자리가 모두 수다").toBeGreaterThan(0);
  const rested = frames[left]!.t - frames[0]!.t;
  const longest = Math.max(...frames.slice(1, left + 1).map(({ t }, i) => t - frames[i]!.t));
  expect(rested).toBeGreaterThan(2000);
  // 처음 몇 프레임은 줄이 세기 시작하기 전이다
  expect(rested).toBeLessThan(2000 + 5 * longest + LONGEST_FRAME);
  const flowing = speeds(frames.slice(left));
  expect(Math.min(...flowing)).toBeCloseTo(own, 2);
  expect(Math.max(...flowing)).toBeCloseTo(own, 2);
  expect(frames.at(-1)!.x / (frames.at(-1)!.flowed - frames[left - 1]!.flowed)).toBeCloseTo(own, 4);
});

test("손을 대면 멈추고, 떼면 서 있지 않고 서서히 떠난다", async ({ page }) => {
  const own = await openFlowing(page);
  const finger = await fingerOn(page);
  await finger.down(200);
  const { x, t } = await lastFrame(page);
  await pass(page, 800);
  expect(new Set((await framesFrom(page, t)).map((frame) => frame.x))).toEqual(new Set([x]));
  await finger.up();
  await pass(page, 2000);
  const leaving = speeds(await framesAfterLift(page));
  expect(leaving[0]).toBeLessThan(own / 2);
  expect(Math.min(...leaving), "선 프레임").toBeGreaterThan(0);
  expectSteady(leaving, "up");
  expect(leaving.at(-1)).toBeCloseTo(own, 2);
});

test("밀고 놓으면 미끄러지다 서지 않고 제 빠르기로 이어지고, 지나간 쪽이면 돌아선다", async ({ page }) => {
  const own = await openFlowing(page);
  const finger = await fingerOn(page);
  await finger.down(340);
  await finger.flick([-12, 0], 8);
  await pass(page, 2500);
  const onward = speeds(await framesAfterLift(page));
  // 손은 16ms 에 12 를 갔다
  expect(onward[0]).toBeGreaterThan(0.6);
  expect(onward[0]).toBeLessThan(0.76);
  expectSteady(onward, "down");
  expect(Math.min(...onward)).toBeGreaterThan(own * 0.9);
  expect(onward.at(-1)).toBeCloseTo(own, 2);

  await finger.down(60);
  await finger.flick([12, 0], 8);
  await pass(page, 2500);
  const back = speeds(await framesAfterLift(page));
  expect(back[0]).toBeLessThan(-0.6);
  expectSteady(back, "up");
  expect(back.at(-1)).toBeCloseTo(own, 2);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("열고 2초가 되기 전에 밀어 놓아도 미끄러진다", async ({ page }) => {
  await open(page);
  const finger = await fingerOn(page);
  expect((await lastFrame(page)).x, "아직 쉬는 줄").toBe(0);
  await finger.down(340);
  await finger.flick([-12, 0], 8);
  await pass(page, 200);
  expect(speeds(await framesAfterLift(page))[0]).toBeGreaterThan(0.6);
});

test("멈췄다 놓으면 미끄러지지 않는다", async ({ page }) => {
  const own = await openFlowing(page);
  const finger = await fingerOn(page);
  await finger.down(340);
  await finger.move([-12, 0], 8);
  await pass(page, 300);
  await finger.up();
  await pass(page, 1000);
  const leaving = speeds(await framesAfterLift(page));
  expect(Math.max(...leaving)).toBeLessThan(own * 1.05);
  expect(Math.min(...leaving)).toBeGreaterThan(0);
});

test("세게 밀어도 놓은 뒤에는 한 화면 폭까지다", async ({ page }) => {
  const own = await openFlowing(page);
  const finger = await fingerOn(page);
  await finger.down(400);
  await finger.flick([-60, 0], 6);
  await pass(page, 1500);
  const frames = await framesAfterLift(page);
  const [from, to] = [frames[0]!, frames.at(-1)!];
  expect(Math.max(...speeds(frames)), "놓은 빠르기").toBeGreaterThan(2);
  expect(to.x - from.x - own * (to.flowed - from.flowed), "제 빠르기 말고 더 간 거리").toBeCloseTo(page.viewportSize()!.width, 0);
});

test("손가락이 둘이면 줄을 놓는다", async ({ page }) => {
  const own = await openFlowing(page);
  const finger = await fingerOn(page);
  await finger.down(300);
  await finger.move([-12, 0], 4);
  await finger.second(100);
  await pass(page, 50);
  const { t } = await lastFrame(page);
  await finger.moveBoth([-12, 0], 100, 6);
  await pass(page, 300);
  const steps = speeds(await framesFrom(page, t));
  expect(Math.max(...steps)).toBeLessThan(own * 1.05);
  expect(Math.min(...steps), "선 프레임").toBeGreaterThan(0);
  await finger.up();
});

test("톡 누르면 이벤트로 가고, 민 것 · 0.8초 누른 것 · 미끄러지는 줄을 잡은 것은 가지 않고, 잠잠해진 뒤에는 간다", async ({ page }) => {
  const own = await openFlowing(page);
  const finger = await fingerOn(page);
  const stays = async (what: string) => {
    await pass(page, 100);
    expect(new URL(page.url()).pathname, what).toBe("/");
  };

  await finger.down(300);
  await finger.move([-12, 0], 8);
  await finger.up();
  await stays("민 것");

  await finger.down(200);
  await pass(page, 800);
  await finger.up();
  await stays("0.8초 누른 것");

  await finger.down(340);
  await finger.flick([-20, 0], 8);
  await finger.tap();
  await stays("미끄러지는 줄을 잡은 것");

  await expect.poll(async () => speeds(await framesAfterLift(page)).at(-1)).toBeGreaterThan(own * 0.9);
  const id = await finger.tap();
  await expect(page).toHaveURL(new RegExp(`/events/${id}$`));
  await page.goBack();
  await expect(page.getByTestId("rail-line")).toBeVisible();
});

test("한 바퀴를 넘어도 카드가 튀거나 가운데에서 사라지지 않는다", async ({ page }) => {
  const own = await openFlowing(page);
  const lap = own * CARD_MS * rotation.content.length;
  const finger = await fingerOn(page);
  await dragTo(page, finger, lap);
  await expect.poll(async () => (await lastFrame(page)).x, { timeout: 20_000 }).toBeGreaterThan(lap + 40);
  expect(Math.max(...(await framesFrom(page)).map(({ strayed }) => strayed))).toBeLessThan(0.1);
  expect(await widestGap(page)).toBeLessThanOrEqual(GAP);
  expect(Math.max(...speeds(await framesAfterLift(page)))).toBeLessThan(own * 1.05);
});

test("처음을 넘어 오른쪽으로도 밀린다", async ({ page }) => {
  await open(page);
  const finger = await fingerOn(page);
  await finger.down(60);
  const from = await lastFrame(page);
  await finger.move([40, 0], 8);
  await pass(page, 50);
  const to = await lastFrame(page);
  expect(to.x - from.x).toBeCloseTo(-280, 0);
  expect(to.gap).toBeLessThanOrEqual(GAP);
  // 첫 카드의 왼쪽에는 마지막 카드가 온다
  const line = page.getByTestId("rail-line");
  const [last, first] = await Promise.all([line.getByRole("link").last(), line.locator('[aria-hidden="true"]').locator('[role="link"]').first()].map((one) => one.boundingBox()));
  expect(first!.x - (last!.x + last!.width)).toBeCloseTo(8);
  expect(first!.x).toBeCloseTo(16 + 280, 0);
  await finger.up();
});

test("지나간 쪽으로 놓아 처음을 넘어 미끄러져도 왼쪽 끝이 비지 않는다", async ({ page }) => {
  await openFlowing(page);
  const finger = await fingerOn(page);
  await dragTo(page, finger, 260);
  await finger.down(60);
  await finger.flick([12, 0], 8);
  await pass(page, 1500);
  const frames = await framesAfterLift(page);
  expect(frames[0]!.x).toBeGreaterThan(16);
  expect(Math.min(...frames.map(({ x }) => x)), "가장 뒤로 간 자리").toBeLessThan(0);
  expect(Math.max(...frames.map(({ gap }) => gap)), "가장 넓은 빈 자리").toBeLessThanOrEqual(GAP);
});

test("다섯뿐이고 폭이 600 이어도 빈 자리가 지나가지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 915 });
  // 이름이 짧아 늘어나야 줄을 채운다
  await page.route("**/v1/events/rotation", (route) => route.fulfill({ json: endingIn(DAY, SHORT) }));
  const own = await open(page);
  expect(own * CARD_MS * 5, "한 벌의 폭").toBeCloseTo(600);
  const finger = await fingerOn(page);
  for (let i = 0; i < 3; i++) {
    await finger.down(560);
    await finger.move([-50, 0], 10);
    await pass(page, 120);
    await finger.up();
    await pass(page, 100);
  }
  expect((await lastFrame(page)).x).toBeGreaterThan(1200);
  expect(await widestGap(page)).toBeLessThanOrEqual(GAP);
});

test("남은 시간의 글자가 줄어 카드가 좁아진 뒤에도 한 바퀴를 고르게 넘는다", async ({ page }) => {
  // 카드의 시계(30초)를 1초로 돌린다
  await page.addInitScript(() => {
    const native = window.setInterval.bind(window);
    window.setInterval = ((run: TimerHandler, ms?: number) => native(run, ms === 30_000 ? 1000 : ms)) as typeof window.setInterval;
  });
  const endTime = new Date(Date.now() + 10 * HOUR + 5000).toISOString();
  // 폭이 이름이 아니라 남은 시간을 따르게 한다
  const content = SHORT.map((one) => ({ ...one, endTime, event: { ...one.event, mapName: { ko: "역", en: "T" } } }));
  await page.route("**/v1/events/rotation", (route) => route.fulfill({ json: { content } }));
  const wide = await open(page);
  await expect(page.getByRole("link", { name: /10시간 남음$/ })).toHaveCount(5);
  await expect(page.getByRole("link", { name: /9시간 남음$/ })).toHaveCount(5, { timeout: 10_000 });
  const own = await ownSpeed(page);
  expect(own).toBeLessThan(wide * 0.95);
  const finger = await fingerOn(page);
  const lap = own * CARD_MS * 5;
  await dragTo(page, finger, lap);
  // 좁아지기 전의 한 바퀴까지 지난다
  await expect.poll(async () => (await lastFrame(page)).x, { timeout: 20_000 }).toBeGreaterThan(wide * CARD_MS * 5 + 40);
  const frames = await framesAfterLift(page);
  // 감는 자리는 놓은 뒤에 지난다
  expect(frames[0]!.x).toBeLessThan(lap + 10);
  expect(Math.max(...frames.map(({ gap }) => gap)), "가장 넓은 빈 자리").toBeLessThanOrEqual(GAP);
  const steps = speeds(frames);
  expect(Math.min(...steps), "튄 프레임").toBeGreaterThanOrEqual(0);
  expect(Math.max(...steps), "튄 프레임").toBeLessThan(own * 1.05);
});

/** 이벤트가 차례로 이만큼씩이고, 가장 이른 것이 3초 뒤에 끝나 다시 묻는다. */
async function serveCounts(page: Page, ...counts: number[]) {
  await page.route("**/v1/events/rotation", (route) =>
    route.fulfill({ json: endingIn(3000, rotation.content.slice(0, counts.length > 1 ? counts.shift() : counts[0])) }),
  );
}
const eventCards = (page: Page) => page.getByRole("link", { name: / 남음$/ });
/** 처음 여백을 지난 뒤의 가장 넓은 빈 자리. */
const widestGap = async (page: Page) => Math.max(...(await framesFrom(page)).filter(({ x }) => x > 16).map(({ gap }) => gap));
/** 아홉이 다섯이 되는 동안 빈 자리가 없었다. 바뀌기 바로 앞의 줄은 다섯의 두 벌보다 더 가 있었다. */
async function expectFilled(page: Page) {
  const before = (await framesFrom(page)).findLast(({ count }) => count === 18)!;
  const lap = (await ownSpeed(page)) * CARD_MS * 5;
  expect(before.x + page.viewportSize()!.width).toBeGreaterThan(2 * lap + 50);
  expect(await widestGap(page), "가장 넓은 빈 자리").toBeLessThanOrEqual(GAP);
}

test("켜 둔 채 이벤트가 아홉에서 다섯으로, 셋으로 바뀌어도 빈 자리가 없고, 누른 카드의 이벤트로 간다", async ({ page }) => {
  await serveCounts(page, 9, 5, 3);
  const own = await open(page);
  await expect(eventCards(page)).toHaveCount(9);
  const finger = await fingerOn(page);
  // 바뀔 때까지 조금 더 흐른다
  await dragTo(page, finger, own * CARD_MS * 9 - 150);
  await expect(eventCards(page)).toHaveCount(5, { timeout: 10_000 });
  await pass(page, 500);
  await expectFilled(page);
  // 새 한 벌의 빠르기로 흐른다
  expect(speeds(await framesFrom(page)).at(-1)).toBeCloseTo(await ownSpeed(page), 2);
  const id = await finger.tap();
  await expect(page).toHaveURL(new RegExp(`/events/${id}$`));

  await page.goBack();
  await expect(eventCards(page)).toHaveCount(3, { timeout: 10_000 });
  await expect(page.getByTestId("rail")).toHaveCount(0);
  const last = eventCards(page).last();
  const left = idOf((await last.getAttribute("aria-label"))!);
  await last.tap();
  await expect(page).toHaveURL(new RegExp(`/events/${left}$`));
});

test("손을 대고 있는 동안 이벤트가 줄어도 빈 자리가 없다", async ({ page }) => {
  await serveCounts(page, 9, 5);
  const own = await open(page);
  const finger = await fingerOn(page);
  await dragTo(page, finger, own * CARD_MS * 9 - 150);
  await finger.down(200);
  await expect(eventCards(page)).toHaveCount(5, { timeout: 10_000 });
  await pass(page, 100);
  await expectFilled(page);
  await finger.up();
});

test("움직임 줄이기면 흐르는 줄이 없고 카드가 한 벌이다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByTestId("rail")).toBeVisible();
  await expect(page.getByTestId("rail-line")).toHaveCount(0);
  await expect(page.getByTestId("rail").locator('[role="link"]')).toHaveCount(rotation.content.length);
});

test("손을 대고 멈춘 줄이 좌표와 같은 자리에 그려진다", async ({ page }) => {
  await openFlowing(page);
  const finger = await fingerOn(page);
  for (const by of [-37, 53, -61, 29]) {
    await finger.down(200);
    await finger.move([by, 0], 3);
    await pass(page, 120);
    expect(await misdrawn(page), `${by} 씩 민 뒤`).toEqual([]);
    await finger.up();
    await pass(page, 200);
    // 오래 눌러 이벤트로 가지 않게 한다
    await finger.down(200);
    await pass(page, 600);
    expect(await misdrawn(page), `${by} 씩 민 뒤 다시 흐르다 잡은 때`).toEqual([]);
    await finger.up();
    await pass(page, 200);
  }
});
