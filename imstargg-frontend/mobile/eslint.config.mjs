import { defineConfig, globalIgnores } from "eslint/config";
import expo from "eslint-config-expo/flat.js";
import { boundaryBlocks } from "./eslint/boundaries.mjs";

const codeRules = [
  {
    selector: "CallExpression[callee.name=/^use(Query|InfiniteQuery)$/] Property[key.name='queryKey'] > ArrayExpression",
    message: "queryKey 는 queryKeys.* 로만 만드세요 (shared/src/domains/queryKeys.ts).",
  },
  {
    selector: "ImportExpression",
    message: "동적 import 를 쓰지 않습니다 (층 규칙이 보지 못하고, 번들도 나누지 않습니다)",
  },
];

/** 이름이 맞는 스타일 값과 JSX 속성에 바로 적은 값. 조건식 · 계산식 · `??` · `as const` 안의 것도 두 겹까지 본다(`on ? (c ?? "white") : c`). */
const written = (property, attribute, value) => {
  const owner = `:matches(Property[key.name=${property}], JSXAttribute[name.name=${attribute}])`;
  // 견주는 식(`tone === "up"`)의 글자는 값이 아니다
  const inside = ":matches(ConditionalExpression, BinaryExpression[operator=/^[-+*\\/%]$/], LogicalExpression, TSAsExpression)";
  const depths = ["", `${inside} > `, `${inside} > ${inside} > `];
  return ["", "JSXExpressionContainer > "].flatMap((box) => depths.map((depth) => `${owner} > ${box}${depth}${value}`)).join(", ");
};
const COLOR = "/(^|[^0-9a-zA-Z])(#[0-9a-fA-F]{3,8}($|[^0-9a-zA-Z])|(rgb|hsl|hwb)a?[(])/";
const TYPE = "/^(fontFamily|fontSize|fontWeight|lineHeight|letterSpacing)$/";
const COLOR_MESSAGE = "색은 ~/ds/tokens 의 이름으로 부르세요 (없는 색은 scripts/sync-ds.mjs 에 원본의 자리를 더합니다)";
const designRules = [
  { selector: `:matches(Literal[value=${COLOR}], TemplateElement[value.raw=${COLOR}])`, message: COLOR_MESSAGE },
  {
    // JSX 의 color 는 우리 부품에 이름("ink-2")을 넘기는 자리라 보지 않는다
    selector: written("/(^color|^fill|^stroke|Color)$/", "/(^fill|^stroke|Color)$/", "Literal[value=/^[a-z]/i][value!='transparent'][value!='none']"),
    message: COLOR_MESSAGE,
  },
  { selector: written(TYPE, TYPE, ":matches(Literal, UnaryExpression[argument.type='Literal'])"), message: "글자는 ~/ds/tokens 의 textStyles 로 쓰세요" },
];

export default defineConfig([
  ...expo,
  // eslint-plugin-react 7.37.5 는 버전을 스스로 찾을 때 ESLint 10 에서 없어진 getFilename 을 불러 멈춘다. 버전을 적으면 찾지 않는다.
  { settings: { react: { version: "19.3" } } },
  { files: ["**/*.ts", "**/*.tsx"], rules: { "no-restricted-syntax": ["error", ...codeRules] } },
  // 시험은 값을 적어 견준다. 생성물은 값의 자리다
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "src/ds/tokens.ts"],
    rules: { "no-restricted-syntax": ["error", ...codeRules, ...designRules] },
  },
  ...boundaryBlocks,
  globalIgnores(["dist/**", "dist-web/**", "dist-gallery/**", ".expo/**", "android/**", "ios/**", "expo-env.d.ts"]),
]);
