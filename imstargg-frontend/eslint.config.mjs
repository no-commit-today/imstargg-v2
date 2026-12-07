import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      // queryKey 는 queryKeys.ts(src/domains) 로만 생성 — useQuery/useInfiniteQuery 에 인라인 배열 금지.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name=/^use(Query|InfiniteQuery)$/] Property[key.name='queryKey'] > ArrayExpression",
          message:
            "queryKey 는 queryKeys.* 로만 생성하세요 (src/domains/queryKeys.ts). 인라인 배열 리터럴 금지.",
        },
      ],
    },
  },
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
