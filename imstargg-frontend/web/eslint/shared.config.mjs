import { defineConfig } from "eslint/config";
import { baseBlocks } from "./base.mjs";
import { sharedBoundaryBlocks } from "./boundaries.mjs";

/** ../shared 의 ESLint 설정. 그쪽 eslint.config.mjs 가 그대로 내보낸다. */
export default defineConfig([...baseBlocks, ...sharedBoundaryBlocks]);
