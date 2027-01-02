import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** 웹과 ../shared 에 함께 거는 규칙. */
export const baseBlocks = [
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      // queryKey 는 queryKeys.ts(shared/src/domains) 로만 생성 — useQuery/useInfiniteQuery 에 인라인 배열 금지.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name=/^use(Query|InfiniteQuery)$/] Property[key.name='queryKey'] > ArrayExpression",
          message:
            "queryKey 는 queryKeys.* 로만 생성하세요 (shared/src/domains/queryKeys.ts). 인라인 배열 리터럴 금지.",
        },
      ],
    },
  },
];
