// 스토어에 올릴 아이콘과 가로 그림, 휴대폰 화면을 store/ 에 뽑는다. 사용: pnpm store:images (Playwright 의 크로미움과 인터넷이 있어야 한다)
// 화면은 픽스처로 찍어 닉네임과 태그가 모두 지어낸 것이다. 게임 그림만 운영의 CDN 에서 받는다.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const [flag, port] = process.argv.slice(2);
const API = process.env.EXPO_PUBLIC_API_BASE_URL;
if (flag !== "--port" || !Number(port) || !API) {
  console.error("사용: node scripts/with-mock-api.mjs --port <n> node scripts/store-images.mjs --port <n>");
  process.exit(2);
}
const APP = `http://127.0.0.1:${port}`;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const MB = 1024 * 1024;

const ICON = { width: 512, height: 512, limit: MB };
const FEATURE = { width: 1024, height: 500, limit: 15 * MB };
const PHONE = { width: 1080, height: 1920, limit: 8 * MB };
const SCALE = 2.5;
/** 디자인 시스템의 밝은 테마 색. */
const { tokens } = JSON.parse(readFileSync(path.join(ROOT, "../../design-system/project/tokens.json"), "utf8")).color;
const [BRAND, INK] = ["brand", "ink"].map((name) => tokens.find((token) => token.name === name).value).map((value) => value.light ?? value);
/** 안드로이드의 상태 줄. 어두운 띠만 선다. */
const STATUS = 24;

/** 픽스처의 백분위는 누구에게나 트로피 상위 64.20% · 경쟁전 상위 0.35% 다. 거기에 어울리는 플레이어를 고른다. */
const PLAYER = "Y2PLV0P88";
/** 앞의 여섯 배틀은 시험이 보려는 것(지나치게 큰 값 · 모르는 모드)이라 건너뛴다. */
const SKIPPED = 6;
/** 그다음 배틀의 12분 뒤. 픽스처의 날짜가 '12분 전' 으로 보인다. */
const NOW = "2026-12-08T06:30:00+09:00";

/** 스토어에 보이는 차례. now 가 없으면 지금이다(픽스처 API 가 이벤트의 시각을 지금으로 옮긴다). */
const SCREENS = [
  { file: "phone-1-player-battles.png", url: `/players/${PLAYER}`, now: NOW },
  {
    file: "phone-2-brawlers.png",
    url: "/brawlers",
    now: NOW,
    // 모두 보면 첫 화면이 온통 S 다
    async arrange(page) {
      await page.getByRole("combobox", { name: /^역할/ }).click();
      await page.getByRole("radio", { name: "어쌔신", exact: true }).click();
    },
  },
  {
    file: "phone-3-brawler.png",
    url: "/brawlers/16000001",
    // 어려운 상대는 아래의 좋은 조합과 브롤러가 겹친다
    async arrange(page) {
      const easy = page.getByRole("radio", { name: "쉬운 상대", exact: true });
      await easy.click();
      await scrollTo(page, easy, STATUS + 52);
    },
  },
  { file: "phone-4-events.png", url: "/events" },
  { file: "phone-5-event.png", url: "/events/15000007" },
  {
    file: "phone-6-player-brawlers.png",
    url: `/players/${PLAYER}/brawlers`,
    now: NOW,
    async arrange(page) {
      // 먼저 밀어야 헤더가 숨은 채로 남는다
      await scrollTo(page, page.getByRole("tab", { name: /^브롤러/ }), STATUS + 4);
      await page.getByRole("button", { name: "콜트 더 보기" }).click();
    },
  },
];

/** 픽스처의 주소가 운영과 다른 그림. 플레이어 아이콘은 .png 이고, 명성은 그 등급의 플레이어 아이콘이다. */
const realPath = (pathname) => pathname.replace("/fame/solar.webp", "/player/icon/28000402.png").replace(/^(\/player\/icon\/\d+)\.webp$/, "$1.png");

const server = spawn(process.execPath, [path.join(ROOT, "scripts/serve-spa.mjs"), path.join(ROOT, "dist-web"), "--port", port], { stdio: ["ignore", "pipe", "inherit"] });
process.on("exit", () => server.kill());
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));
await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => fail(["미리보기를 띄우지 못했다"]))]);
// 갱신한 적이 있어야 머리에 '방금 전' 이 선다
await fetch(`${API}/v1/players/%23${PLAYER}/renewal`, { method: "POST" });

const browser = await chromium.launch();
const images = [
  ["icon.png", check("icon.png", await drawIcon(), ICON)],
  ["feature.png", check("feature.png", await drawFeature(), FEATURE)],
];
// 하나씩 찍는다. 앞의 장이 틀리면 거기서 멈춘다
for (const screen of SCREENS) images.push([screen.file, check(screen.file, await shoot(screen), PHONE)]);
await browser.close();

// 모두 맞은 뒤에 적는다. 앞에 뽑은 것과 섞이지 않는다
mkdirSync(path.join(ROOT, "store"), { recursive: true });
for (const [file, png] of images) {
  writeFileSync(path.join(ROOT, "store", file), png);
  console.log(`[store-images] ${file} ${(png.length / MB).toFixed(2)}MB`);
}
process.exit(0);

function fail(problems) {
  for (const problem of problems) console.error(`[store-images] ${problem}`);
  process.exit(1);
}

/** 앱의 아이콘을 그대로 줄인다. 모서리는 스토어가 깎는다. */
async function drawIcon() {
  const page = await browser.newPage({ viewport: { width: ICON.width, height: ICON.height } });
  const url = `data:image/png;base64,${readFileSync(path.join(ROOT, "assets/icon.png")).toString("base64")}`;
  await page.setContent(`<body style="margin:0"><img src="${url}" width="${ICON.width}" height="${ICON.height}" style="display:block"></body>`);
  await page.locator("img").evaluate((img) => img.decode());
  return page.screenshot();
}

/** 스토어 맨 위의 가로 그림. 게임의 그림과 이름은 넣지 않는다. 가장자리는 잘릴 수 있어 가운데에 모은다. */
async function drawFeature() {
  const embed = (file, type) => `data:${type};base64,${readFileSync(path.join(ROOT, file)).toString("base64")}`;
  const tile = (kind, text = "") => `<div class="tile ${kind}"><span>${text}</span></div>`;
  const page = await browser.newPage({ viewport: { width: FEATURE.width, height: FEATURE.height } });
  await page.setContent(`<style>
    @font-face { font-family: sans; font-weight: 800; src: url(${embed("src/ds/fonts/ImstarggSans-800.ttf", "font/ttf")}) }
    * { box-sizing: border-box; margin: 0 }
    body { height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; background: ${BRAND}; color: ${INK}; font: 800 62px/76px sans; letter-spacing: -0.02em; -webkit-font-smoothing: antialiased }
    .tiles { display: flex; gap: 14px; margin-bottom: 40px; font-size: 42px }
    .tile { width: 88px; height: 88px; border-radius: 20px; display: grid; place-items: center; transform: skewX(-8deg) }
    .tile span { transform: skewX(8deg) }
    .win { background: ${INK}; color: #fff }
    .loss { background: ${INK}24 }
    .next { background: #fff }
    img { display: block; margin-top: 32px }
  </style>
  <div class="tiles">${tile("loss", "패")}${tile("win", "승")}${tile("loss", "패")}${tile("win", "승")}${tile("win", "승")}${tile("next")}</div>
  다음 판, 조금 더 이기고 싶다면
  <img src="${embed("../../design-system/project/assets/Logos/logo-black.svg", "image/svg+xml")}" width="240">`);
  await page.evaluate(() => Promise.all([document.fonts.ready, document.images[0].decode()]));
  return page.screenshot();
}

async function shoot({ file, url, now, arrange }) {
  const context = await browser.newContext({
    baseURL: APP,
    viewport: { width: PHONE.width / SCALE, height: PHONE.height / SCALE },
    deviceScaleFactor: SCALE,
    isMobile: true,
    hasTouch: true,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  });
  const problems = [];
  await context.route(
    ({ protocol, origin }) => /^https?:$/.test(protocol) && origin !== APP && origin !== API,
    async (route) => {
      const target = new URL(route.request().url());
      if (target.origin !== "https://cdn.imstargg.com" || route.request().resourceType() !== "image") {
        problems.push(`바깥으로 나간 요청: ${target.href}`);
        return route.abort();
      }
      target.pathname = realPath(target.pathname);
      const response = await route.fetch({ url: target.href }).catch(() => null);
      if (response?.ok()) return route.fulfill({ response });
      problems.push(`받지 못한 그림: ${target.href}`);
      return route.abort();
    },
  );
  const page = await context.newPage();
  await page.route(`${API}/v1/players/*/battles?*`, (route) => {
    const query = new URL(route.request().url());
    query.searchParams.set("offset", Number(query.searchParams.get("offset")) + SKIPPED);
    return route.continue({ url: query.href });
  });
  // 세션이 닫히면 0 으로 돌아가므로 찍을 때까지 연 채로 둔다
  const device = await context.newCDPSession(page);
  await device.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: STATUS, bottom: 0 } });
  // 새 그림이 없으면 크로미움이 목록의 다음 줄을 몇 초씩 미룬다
  await page.addInitScript(() => void Object.defineProperty(window, "requestIdleCallback", { value: undefined }));
  if (now) await page.clock.setFixedTime(now);

  let png;
  try {
    await page.goto(url, { waitUntil: "networkidle" });
    // macOS 의 크로미움은 이것이 없으면 글자를 기기보다 굵게 그린다
    await page.addStyleTag({ content: "html { -webkit-font-smoothing: antialiased }" });
    await arrange?.(page);
    png = await settled(page);
  } catch (error) {
    // 받지 못한 것 때문에 멈췄으면 그 이름과 함께 적는다
    problems.push(error.message);
  }
  await context.unrouteAll({ behavior: "wait" });
  await context.close();
  if (problems.length) fail(problems.map((problem) => `${file}: ${problem}`));
  return png;
}

/** 요소의 윗변이 그 자리에 올 때까지 밀어 올린다. */
async function scrollTo(page, target, top) {
  const y = async () => (await target.boundingBox()).y;
  await page.mouse.move(PHONE.width / SCALE / 2, PHONE.height / SCALE / 2);
  await page.mouse.wheel(0, (await y()) - top);
  for (let i = 0; i < 20; i++) {
    if (Math.abs((await y()) - top) < 1) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`요소가 ${top} 이 아니라 ${await y()} 에 섰다`);
}

/** 글꼴과 보이는 그림이 모두 서고, 두 번 이어 찍은 것이 같을 때의 화면. */
async function settled(page) {
  await page.waitForFunction(() => {
    const visible = [...document.images].filter((img) => {
      const { top, bottom } = img.getBoundingClientRect();
      return img.checkVisibility() && bottom > 0 && top < innerHeight;
    });
    return document.fonts.status === "loaded" && visible.length > 0 && visible.every((img) => img.complete && img.naturalWidth > 0);
  });
  let last = await page.screenshot();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(300);
    const next = await page.screenshot();
    if (next.equals(last)) return next;
    last = next;
  }
  throw new Error("화면이 멈추지 않는다");
}

/** PNG 의 머리에서 크기와 색 형식을 읽는다. 2 가 투명 없는 RGB 다. */
function check(file, png, { width, height, limit }) {
  const problems = [];
  const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
  if (size[0] !== width || size[1] !== height) problems.push(`${file}: 크기가 ${size.join("×")} 다. ${width}×${height} 여야 한다`);
  if (png[25] !== 2) problems.push(`${file}: 투명이 들어 있다`);
  if (png.length > limit) problems.push(`${file}: ${(png.length / MB).toFixed(1)}MB 다. ${limit / MB}MB 를 넘지 않아야 한다`);
  if (problems.length) fail(problems);
  return png;
}
