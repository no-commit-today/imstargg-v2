import type { Page } from "@playwright/test";
// @ts-expect-error 앱의 타입에는 Node 의 것이 없다
import { Buffer } from "node:buffer";
// @ts-expect-error 위와 같다
import { existsSync } from "node:fs";

/** 운영의 그림 폴더 → 저장소의 그림(design-mockups/project/img)에서 파일 이름의 앞부분. 아이템은 한 폴더에 종류를 앞에 붙여 둔다. */
const IMAGES: Record<string, string> = {
  "brawler/portrait": "brawler/portrait/",
  "brawler/pin": "brawler/pin/",
  "player/icon": "player/",
  "club/badge": "club/",
  "event/mode/icon": "event/mode/",
  "event/map": "event/map/",
  gadget: "item/gadget-",
  starpower: "item/starpower-",
  hypercharge: "item/hypercharge-",
  gear: "item/gear-",
  "gadget/buffy": "item/buffystate-",
  "starpower/buffy": "item/buffystate-",
  "hypercharge/buffy": "item/buffystate-",
  "brawler/buffy_gadget": "item/brawler-buffy_gadget-",
  "brawler/buffy_starpower": "item/brawler-buffy_starpower-",
  "brawler/buffy_hypercharge": "item/brawler-buffy_hypercharge-",
};
/** 1×1 투명 PNG. */
const BLANK = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII=", "base64");

/** 운영의 그림을 저장소의 것으로 답한다. 저장소에 없는 그림은 받지 못한 것이고, blank 면 투명한 그림이다. */
export async function serveImages(page: Page, { blank = false }: { blank?: boolean } = {}): Promise<void> {
  await page.route("https://cdn.imstargg.com/**", (route) => {
    const [, folder, file] = /^\/(.+)\/([^/]+)$/.exec(new URL(route.request().url()).pathname)!;
    const path = `../../design-mockups/project/img/${IMAGES[folder!]}${file}`;
    return route.fulfill(blank && !existsSync(path) ? { contentType: "image/png", body: BLANK } : { path });
  });
}
