import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const CONFIG = fileURLToPath(import.meta.url);
const WEB = path.dirname(CONFIG);
const SHARED = path.join(WEB, "../shared");

/**
 * 웹과 모바일 앱이 함께 읽는 코드(../shared)를 tsconfig.json 의 paths 와 같게 푼다: `@/` 는 웹의 src 에서 먼저 찾고 없으면 shared 의 src 에서 찾는다.
 * shared 에는 설치한 것이 없어 거기서 부르는 패키지는 웹의 것을 쓴다.
 */
const shared: Plugin = {
  name: "shared",
  enforce: "pre",
  async resolveId(source, importer, options) {
    if (source.startsWith("@/")) {
      for (const root of [WEB, SHARED]) {
        const found = await this.resolve(path.join(root, "src", source.slice(2)), importer, { ...options, skipSelf: true });
        if (found) return found;
      }
      return null;
    }
    const isPackage = !source.startsWith(".") && !source.startsWith("\0") && !path.isAbsolute(source);
    if (isPackage && importer?.startsWith(SHARED)) return this.resolve(source, CONFIG, { ...options, skipSelf: true });
    return null;
  },
};

export default defineConfig({
  plugins: [shared, react()],
  resolve: {
    alias: {
      // 빌드 때만 바뀌어 들어가는 프레임워크 경계(실행하면 던진다). tests/setup/nextFontLocal.ts 참고.
      "next/font/local": fileURLToPath(new URL("./tests/setup/nextFontLocal.ts", import.meta.url)),
    },
  },
  server: { fs: { allow: [".."] } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup/vitest.setup.ts"],
    css: false,
    // 루트의 *.test.ts 는 옆의 설정 파일(next.config.ts)을 본다. 공유 코드의 시험도 여기서 돌린다.
    include: ["*.test.ts", "{src,app,tests}/**/*.test.{ts,tsx}", "../shared/{src,tests}/**/*.test.{ts,tsx}"],
    exclude: ["tests/e2e/**", "tests/e2e-prod/**", "node_modules/**"],
    env: {
      NEXT_PUBLIC_API_BASE_URL: "https://core-api.test",
      NEXT_PUBLIC_SITE_URL: "https://imstargg.test",
      NEXT_PUBLIC_APP_VERSION: "0.0.0-test",
    },
  },
});
