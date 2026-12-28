import { defineConfig, globalIgnores } from "eslint/config";
import expo from "eslint-config-expo/flat.js";
import { boundaryBlocks } from "./eslint/boundaries.mjs";

export default defineConfig([
  ...expo,
  // eslint-plugin-react 7.37.5 는 버전을 스스로 찾을 때 ESLint 10 에서 없어진 getFilename 을 불러 멈춘다. 버전을 적으면 찾지 않는다.
  { settings: { react: { version: "19.3" } } },
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name=/^use(Query|InfiniteQuery)$/] Property[key.name='queryKey'] > ArrayExpression",
          message: "queryKey 는 queryKeys.* 로만 만드세요 (웹의 src/domains/queryKeys.ts).",
        },
        {
          selector: "ImportExpression",
          message: "동적 import 를 쓰지 않습니다 (층 규칙이 보지 못하고, 번들도 나누지 않습니다)",
        },
      ],
    },
  },
  ...boundaryBlocks,
  globalIgnores(["dist/**", "dist-web/**", ".expo/**", "android/**", "ios/**", "expo-env.d.ts"]),
]);
