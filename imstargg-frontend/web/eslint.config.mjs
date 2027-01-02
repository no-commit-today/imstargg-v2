import { defineConfig, globalIgnores } from "eslint/config";
import { baseBlocks } from "./eslint/base.mjs";
import { boundaryBlocks } from "./eslint/boundaries.mjs";

const eslintConfig = defineConfig([
  ...baseBlocks,
  // 층 경계(설계 4절): 층마다 한 블록. 상대 경로 우회는 tests/architecture.test.ts 가 잡는다.
  ...boundaryBlocks,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
