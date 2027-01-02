import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // 빌드 때만 바뀌어 들어가는 프레임워크 경계(실행하면 던진다). tests/setup/nextFontLocal.ts 참고.
      "next/font/local": fileURLToPath(new URL("./tests/setup/nextFontLocal.ts", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup/vitest.setup.ts"],
    css: false,
    // 루트의 *.test.ts 는 옆의 설정 파일(next.config.ts)을 본다.
    include: ["*.test.ts", "src/**/*.test.{ts,tsx}", "app/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    exclude: ["tests/e2e/**", "tests/e2e-prod/**", "node_modules/**"],
    env: {
      NEXT_PUBLIC_API_BASE_URL: "https://core-api.test",
      NEXT_PUBLIC_SITE_URL: "https://imstargg.test",
      NEXT_PUBLIC_APP_VERSION: "0.0.0-test",
    },
  },
});
