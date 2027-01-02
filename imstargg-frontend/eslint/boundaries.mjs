// 층별 `no-restricted-imports` 설정을 만든다(설계 4절 표). `src` 의 여섯 층과 `app` 이 한 블록씩이다.
// 같은 규칙이 뒤 블록에 덮여 사라지지 않도록 층마다 한 블록에 금지 패턴을 모두 합친다.
// 별칭(`@/…`)과 패키지만 본다. 상대 경로 우회 · 도메인 사이 방향 · 다른 최상위 경로의 `_components` · `_lib` ·
// 층이 아닌 `src` 폴더는 tests/architecture.test.ts 가 잡는다.

const ALIAS = {
  lib: ["@/lib", "@/lib/**"],
  web: ["@/web", "@/web/**"],
  ds: ["@/ds", "@/ds/**"],
  domains: ["@/domains", "@/domains/**"],
  features: ["@/features", "@/features/**"],
  shell: ["@/shell", "@/shell/**"],
  // 지운 옛 폴더 · 별칭. 어느 층도 다시 부르지 않는다.
  legacy: [
    "@/components",
    "@/components/**",
    "@/config",
    "@/config/**",
    "@/api",
    "@/api/**",
    "@/domain",
    "@/domain/**",
    "@/hooks",
    "@/hooks/**",
    "@/stores",
    "@/stores/**",
    "@app",
    "@app/**",
  ],
};

const ALLOWED = {
  lib: ["lib"],
  web: ["lib", "web"],
  ds: ["lib", "ds"],
  domains: ["lib", "domains"],
  features: ["lib", "web", "ds", "domains", "features"],
  shell: ["lib", "web", "ds", "features", "domains", "shell"],
  app: ["lib", "web", "ds", "domains", "features", "shell"],
};

const FILES = {
  lib: ["src/lib/**/*.{ts,tsx}"],
  web: ["src/web/**/*.{ts,tsx}"],
  ds: ["src/ds/**/*.{ts,tsx}"],
  domains: ["src/domains/**/*.{ts,tsx}"],
  features: ["src/features/**/*.{ts,tsx}"],
  shell: ["src/shell/**/*.{ts,tsx}"],
  app: ["app/**/*.{ts,tsx}"],
};

const REACT = ["react", "react/*", "react-dom", "react-dom/*"];
const NEXT = ["next", "next/*", "@next/*"];
const QUERY = ["@tanstack/*"];
const UI = ["radix-ui", "lucide-react", "next-themes"];
// features · shell 은 lucide-react · clsx 를 쓸 수 있다(그리는 도구). radix-ui 는 ds 만.
const UI_NO_ICONS = UI.filter((p) => p !== "lucide-react");

/** 층별 금지 패키지(`next/navigation` 같은 한 줄은 `without` 으로 뺀다). */
const PACKAGES = {
  lib: [...REACT, ...NEXT, ...QUERY, ...UI],
  web: [...UI],
  ds: [...QUERY, "next/navigation", "next/image", "@next/*"],
  domains: [...REACT, ...NEXT, ...UI],
  features: [...UI_NO_ICONS],
  shell: [...QUERY, ...UI_NO_ICONS],
  // app 은 패키지를 가리지 않는다(설계 4절: src 전체 + 같은 경로).
  app: [],
};

const group = (patterns, message) => ({ group: patterns, message });

/**
 * @param {keyof typeof ALLOWED} layer
 * @param {{ files?: string[]; ignores?: string[]; allowPackages?: string[]; extraPackages?: string[]; extraPatterns?: object[] }} [opts]
 */
export function restrict(layer, opts = {}) {
  const forbiddenAlias = Object.entries(ALIAS)
    .filter(([name]) => name === "legacy" || !ALLOWED[layer].includes(name))
    .flatMap(([, patterns]) => patterns);
  const packages = [...new Set([...PACKAGES[layer], ...(opts.extraPackages ?? [])])].filter(
    (p) => !(opts.allowPackages ?? []).includes(p),
  );
  const patterns = [
    group(forbiddenAlias, `${layer} 층이 import 할 수 있는 층은 ${ALLOWED[layer].join(" · ")} 뿐입니다 (imstargg-frontend/AGENTS.md 의 "층")`),
    ...(packages.length ? [group(packages, `${layer} 층에서 쓸 수 없는 패키지입니다 (imstargg-frontend/AGENTS.md 의 "층")`)] : []),
    ...(opts.extraPatterns ?? []),
  ];
  return {
    files: opts.files ?? FILES[layer],
    ignores: opts.ignores ?? ["**/*.test.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns }] },
  };
}

/**
 * 모바일 앱(imstargg-mobile)이 이름을 적어 함께 읽는 src/features 의 파일. lib · domains 와 이 목록의 파일만 부른다
 * (tests/architecture.test.ts). 릴리즈 도구(.claude/skills/release-management/scripts/_config.py)의 목록과 같아야 한다.
 * 모바일 앱의 린트도 이 목록을 읽는다. 그때 웹의 node_modules 가 없을 수 있어 이 파일은 패키지를 import 하지 않는다.
 */
export const SHARED_FEATURE_FILES = [
  "src/features/best-events/bestEvents.ts",
  "src/features/owned-brawlers/ownedRows.ts",
  "src/features/renewal/listOpen.ts",
  "src/features/search/groupText.ts",
  "src/features/search/recentOf.ts",
  "src/features/search/runSearch.ts",
  "src/features/search/searchView.ts",
];

/** 모바일 앱에 없거나 뜻이 다른 전역. */
const WEB_ONLY_GLOBALS = [
  "window",
  "document",
  "navigator",
  "location",
  "history",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "matchMedia",
  "getComputedStyle",
  "addEventListener",
  "removeEventListener",
  "process",
];

/** 모바일 앱이 함께 읽는 코드의 전역. env.ts 는 모바일 앱이 자기 파일로 갈아 끼우므로 뺀다. */
const sharedGlobals = {
  files: [...FILES.lib, ...FILES.domains, ...SHARED_FEATURE_FILES],
  ignores: ["**/*.test.{ts,tsx}", "src/lib/env.ts"],
  rules: {
    "no-restricted-globals": [
      "error",
      {
        globals: WEB_ONLY_GLOBALS.map((name) => ({ name, message: "모바일 앱이 함께 읽는 코드에서는 쓰지 않습니다" })),
        // globalThis.localStorage 처럼 돌아가는 것도 막는다.
        checkGlobalObject: true,
      },
    ],
  },
};

export const boundaryBlocks = [
  sharedGlobals,
  // lib: next 는 http/rethrow.ts 의 next/navigation 하나만(아래 블록).
  restrict("lib", { ignores: ["**/*.test.{ts,tsx}", "src/lib/http/rethrow.ts"] }),
  restrict("lib", {
    files: ["src/lib/http/rethrow.ts"],
    allowPackages: ["next", "next/*"],
    extraPackages: ["next/image", "next/link", "next/headers", "next/server", "next/og", "next/script", "next/font/*", "@next/*"],
  }),
  // web: UI 패키지는 금지, 테마 공급자 한 파일만 next-themes 를 감싼다.
  restrict("web", { ignores: ["**/*.test.{ts,tsx}", "src/web/providers/ThemeProvider.tsx"] }),
  restrict("web", { files: ["src/web/providers/ThemeProvider.tsx"], allowPackages: ["next-themes"] }),
  restrict("ds"),
  // domains: react · react-query 는 queries.ts 만.
  restrict("domains", {
    ignores: ["**/*.test.{ts,tsx}", "src/domains/*/queries.ts"],
    extraPackages: ["@tanstack/*"],
  }),
  restrict("domains", { files: ["src/domains/*/queries.ts"], allowPackages: ["react"] }),
  restrict("features"),
  // shell: domains/*/api 는 값도 타입도 부르지 않는다(타입만 허용은 구조 테스트가 본다).
  restrict("shell", {
    extraPatterns: [group(["@/domains/*/api", "@/domains/*/api/**"], "shell 은 domains/*/api 를 import 하지 않습니다")],
  }),
  restrict("app"),
];
