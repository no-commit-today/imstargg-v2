import type { Page } from "@playwright/test";
// @ts-expect-error 앱의 타입에는 Node 의 것이 없다
import { Buffer } from "node:buffer";
// @ts-expect-error 위와 같다
import { existsSync } from "node:fs";

/** 운영의 그림 주소 → 저장소의 그림(design-mockups/project/img). */
const IMAGES: Record<string, string> = {
  "brawler/portrait": "brawler/portrait",
  "brawler/pin": "brawler/pin",
  "player/icon": "player",
  "club/badge": "club",
  "event/mode/icon": "event/mode",
};
/** 1×1 투명 PNG. */
const BLANK = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII=", "base64");

/** 운영의 그림을 저장소의 것으로 답한다. 저장소에 없는 그림은 받지 못한 것이고, blank 면 투명한 그림이다. */
export async function serveImages(page: Page, { blank = false }: { blank?: boolean } = {}): Promise<void> {
  await page.route("https://cdn.imstargg.com/**", (route) => {
    const [, folder, file] = /^\/(.+)\/([^/]+)$/.exec(new URL(route.request().url()).pathname)!;
    const path = `../design-mockups/project/img/${IMAGES[folder!]}/${file}`;
    return route.fulfill(blank && !existsSync(path) ? { contentType: "image/png", body: BLANK } : { path });
  });
}
