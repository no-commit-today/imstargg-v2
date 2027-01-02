// 앱 아이콘과 시작 화면 그림을 시안의 SVG 에서 뽑는다. 사용: pnpm icons (Playwright 의 크로미움이 있어야 한다)
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOGOS = path.join(root, "../../design-system/project/assets/Logos");
const MARKS = path.join(root, "../../design-mockups/project/img/app");
const PLATE = "#16181d";
const SIZE = 1024;
/** 안드로이드 앞 그림은 108dp 가운데 62dp 다(안전한 원 66dp 안). 시안 AppIcon. */
const ANDROID = 62 / 108;

const ICONS = [
  { file: "icon.png", svg: path.join(LOGOS, "icon.svg"), scale: 1, background: PLATE },
  { file: "android-icon-foreground.png", svg: path.join(MARKS, "app_mark.svg"), scale: ANDROID },
  { file: "android-icon-monochrome.png", svg: path.join(MARKS, "app_mark_white.svg"), scale: ANDROID },
  { file: "splash-icon.png", svg: path.join(MARKS, "app_mark.svg"), scale: 1 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
for (const { file, svg, scale, background } of ICONS) {
  const url = `data:image/svg+xml;base64,${readFileSync(svg).toString("base64")}`;
  const side = Math.round(SIZE * scale);
  await page.setContent(
    `<body style="margin:0;height:100vh;display:grid;place-items:center;background:${background ?? "transparent"}"><img src="${url}" width="${side}" height="${side}" style="display:block"></body>`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  await page.screenshot({ path: path.join(root, "assets", file), omitBackground: !background });
  console.log(`[icons] ${file}`);
}
await browser.close();
