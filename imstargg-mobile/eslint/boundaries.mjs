// 층별 `no-restricted-imports` 설정을 만든다(설계 4절). app → screens → features → ds, 그 아래가 queries · platform · 공유 코드다.
// 같은 규칙이 뒤 블록에 덮여 사라지지 않도록 층마다 한 블록에 금지 패턴을 모두 합친다.
// 자기 층은 `./` 로만 부른다(화면끼리 · 기능끼리 부르지 않게). ds 안에서만 `~/ds` 로도 부른다.
// 테스트를 뺀 모든 층에서 `../` 를 막아 상대 경로로 층을 건너지 못하게 한다. 동적 import 는 eslint.config.mjs 가 막는다.
// 층이 아닌 폴더는 그 자체로 오류다. 새 폴더가 조용히 규칙 밖에 놓이지 않게 한다.
// 웹의 `@/features` 는 웹의 SHARED_FEATURE_FILES 에 적은 파일만 부른다. 웹의 검사가 그 파일만 브라우저에 기대지 않게 지킨다.
// src/app 에는 테스트도 두지 않는다. Expo Router 가 경로로 읽어 번들에 넣는다.

import { SHARED_FEATURE_FILES } from "../../imstargg-frontend/eslint/boundaries.mjs";

const ALIAS = {
  app: ["~/app", "~/app/**"],
  screens: ["~/screens", "~/screens/**"],
  features: ["~/features", "~/features/**"],
  ds: ["~/ds", "~/ds/**"],
  queries: ["~/queries", "~/queries/**"],
  platform: ["~/platform", "~/platform/**"],
  lib: ["@/lib", "@/lib/**"],
  domains: ["@/domains", "@/domains/**"],
  sharedFeatures: ["@/features", "@/features/**"],
};

const ALLOWED = {
  app: ["screens", "features", "ds", "queries", "platform", "lib", "domains"],
  screens: ["features", "ds", "queries", "platform", "lib", "domains", "sharedFeatures"],
  features: ["ds", "queries", "platform", "lib", "domains", "sharedFeatures"],
  ds: ["ds", "lib"],
  queries: ["lib", "domains"],
  platform: ["lib"],
};

const REACT = ["react", "react/*"];
const NATIVE = ["react-native", "react-native/*", "react-native-*", "expo", "expo/*", "expo-*", "expo-*/*", "@expo/*"];
const QUERY = ["@tanstack/*"];
const ROUTER = ["expo-router", "expo-router/*"];

/** 층별 금지 패키지. queries 는 React 도 기기도 모르는 순수 파일이다. */
const PACKAGES = {
  app: [],
  screens: [],
  features: [],
  ds: [...QUERY, ...ROUTER],
  queries: [...REACT, ...NATIVE],
  platform: [...ROUTER],
};

/** 기기의 글자 부품을 그대로 쓰면 글꼴 · 굵기 · 배율이 빠진다. 감싸는 ds 에서만 부른다. */
const NATIVE_TEXT = { name: "react-native", importNames: ["Text", "TextInput"], message: "글자는 ~/ds/Text 로 그립니다" };

const group = (patterns, message) => ({ group: patterns, message });

/** 앱에서 부르는 이름으로 바꾼 목록: `@/features/search/runSearch` */
const LISTED = SHARED_FEATURE_FILES.map((file) => file.replace(/^src/, "@").replace(/\.ts$/, ""));

const unlistedSharedFeatures = {
  regex: `^(?!(${LISTED.join("|")})$)@/features(/|$)`,
  caseSensitive: true,
  message: "웹의 SHARED_FEATURE_FILES 에 적은 파일만 부릅니다 (imstargg-frontend/eslint/boundaries.mjs)",
};

/** @param {keyof typeof ALLOWED} layer */
function restrict(layer) {
  const forbidden = Object.entries(ALIAS)
    .filter(([name]) => !ALLOWED[layer].includes(name))
    .flatMap(([, patterns]) => patterns);
  const allowed = ALLOWED[layer].map((name) => ALIAS[name][0]).join(" · ");
  const patterns = [
    group(forbidden, `${layer} 층이 import 할 수 있는 층은 ${allowed} 뿐입니다 (imstargg-mobile/AGENTS.md 의 "층")`),
    ...(ALLOWED[layer].includes("sharedFeatures") ? [unlistedSharedFeatures] : []),
    group(["../*"], "상위 폴더는 ~/ 로 부르세요 (층 규칙이 상대 경로를 보지 못합니다)"),
    group(["@fixtures/*"], "픽스처는 테스트에서만 부릅니다"),
    ...(PACKAGES[layer].length ? [group(PACKAGES[layer], `${layer} 층에서 쓸 수 없는 패키지입니다 (imstargg-mobile/AGENTS.md 의 "층")`)] : []),
  ];
  return {
    files: [`src/${layer}/**/*.{ts,tsx}`],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns, paths: layer === "ds" ? [] : [NATIVE_TEXT] }] },
  };
}

const LAYERS = Object.keys(ALLOWED);

const outsideLayers = {
  files: ["src/**/*.{ts,tsx}"],
  ignores: LAYERS.map((layer) => `src/${layer}/**`),
  rules: {
    "no-restricted-syntax": [
      "error",
      { selector: "Program", message: `src 아래에는 층만 둡니다: ${LAYERS.join(" · ")} (imstargg-mobile/AGENTS.md 의 "층")` },
    ],
  },
};

const routeTests = {
  files: ["src/app/**/*.test.{ts,tsx}"],
  rules: {
    "no-restricted-syntax": [
      "error",
      { selector: "Program", message: "src/app 의 테스트는 tests/ 에 둡니다. Expo Router 가 src/app 의 파일을 모두 경로로 읽습니다" },
    ],
  },
};

export const boundaryBlocks = [...LAYERS.map(restrict), outsideLayers, routeTests];
