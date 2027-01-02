import { defineConfig } from "@playwright/test";

// 갤러리의 견본을 앱 시안과 견준다. 로컬에서만 돌린다. 견줄 자리는 tests/parts/boards.ts 에 있다.
const gallery = "http://127.0.0.1:3201";
const boards = "http://127.0.0.1:3202";
process.env.BOARDS_URL = boards;

export default defineConfig({
  testDir: "./tests/parts",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: gallery,
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    // 도는 아이콘은 잴 때마다 상자가 다르다
    contextOptions: { reducedMotion: "reduce" },
  },
  webServer: [
    {
      command: "pnpm build:gallery && node scripts/serve-spa.mjs dist-gallery --port 3201",
      url: gallery,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    { command: "node ../../design-mockups/tools/boards.mjs --port 3202", url: `${boards}/AppHome.dc.html`, reuseExistingServer: false },
  ],
});
