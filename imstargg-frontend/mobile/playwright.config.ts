import { defineConfig } from "@playwright/test";

// 브라우저 미리보기(픽스처 API 로 만든 웹 출력)를 안드로이드 시안의 폭으로 본다. 로컬에서만 돌린다.
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3200",
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm build:fixture && pnpm start:fixture",
    url: "http://127.0.0.1:3200",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
