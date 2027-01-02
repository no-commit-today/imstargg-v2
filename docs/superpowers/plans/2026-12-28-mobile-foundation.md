# 모바일 앱 바탕(1단계) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 빈 Expo 앱 `imstargg-mobile` 이 웹의 공유 코드로 로테이션을 받아 브라우저 미리보기에 그리고, 안드로이드 릴리즈 빌드 · CI · 릴리즈 도구까지 이어진다.

**Architecture:** `imstargg-mobile` 은 자기 `package.json` 과 lockfile 을 가진 새 폴더다. 웹의 `src/lib` · `src/domains` 를 복사하지 않고 `../imstargg-frontend/src` 에서 읽는다. 별칭은 `tsconfig.json` 의 `paths` 한 곳에만 적고 Metro · Jest 가 그것을 읽는다. 웹에는 요청 상한 시간을 받을 자리 하나만 더한다.

**Tech Stack:** Expo SDK 58(58.1.5) · React Native 0.88.2 · React 19.3.0 · Expo Router · TanStack Query 5 · TypeScript 6.0 · pnpm 11.2.2 · Node 24 · Jest 30(`jest-expo`) + React Native Testing Library 14 · Playwright 1.59.1 · ESLint 10 · knip 6.

**Spec:** `docs/superpowers/specs/2026-12-27-mobile-app-design.md` (이 계획은 9절의 1). 이슈 [#284](https://github.com/no-commit-today/imstargg-v2/issues/284).

**시험본:** 이 계획의 설정과 코드는 2026-12-28 에 버릴 프로젝트에서 함께 돌려 확인했다. 그 파일은 이 워크트리의 `.superpowers/mobile-app/foundation-final/` 에 있다(git 이 무시한다. 없으면 이 계획만으로 만든다). 있으면 옮긴 뒤 단계마다 검사하고, 계획과 다르면 계획을 따른다. 끝 상태의 파일이라 뒤 태스크의 것은 그 태스크에서 옮긴다. `_web/` 의 `env.ts` · `client.ts` 는 Task 1 의 웹 파일이고 `imstargg-mobile` 에 넣지 않는다. `_web/timeout.test.ts` 에는 첫 테스트만 있어 나머지 넷은 새로 쓴다.

## Global Constraints

- 폴더 이름은 `imstargg-mobile`, 앱 ID 는 `com.imstargg.app`, 앱 이름은 `ImStarGG`, 시작 버전은 `1.0.0-SNAPSHOT`, `versionCode` 는 1.
- 에뮬레이터 · Maestro 를 쓰지 않는다. 화면은 브라우저 미리보기로 본다.
- 안드로이드에서만 되는 라이브러리를 쓰지 않는다. Expo 가 SDK 58 에 정한 버전을 쓴다(`expo install --check` 가 0건).
- `android/` · `ios/` 는 커밋하지 않는다. `expo prebuild` 로 만든다.
- 저장소 루트에 `package.json` · `pnpm-lock.yaml` · `pnpm-workspace.yaml` 을 만들지 않는다. Next 가 루트를 작업 폴더로 잡아 웹 빌드가 달라진다.
- 저장소는 공개다. 서명 키 · `.env*` 를 커밋하지 않는다. `.env*` 파일은 읽지도 않는다. 값은 명령 앞에 준다: 운영 `EXPO_PUBLIC_API_BASE_URL=https://api.imstargg.com`, 검사 `https://core-api.test`.
- 웹의 동작은 바뀌지 않는다. 웹을 고친 태스크는 `imstargg-frontend/` 에서 `pnpm typecheck && pnpm lint && pnpm knip && pnpm test:run` 을 돌린다.
- 새 이름은 `docs/superglossary/glossary.md` 를 따른다. '모바일 앱' 은 `mobile` 이다.
- 커밋은 태스크가 끝났다는 보고 뒤에 조정자가 한다. 커밋 시각과 push 는 사용자에게 먼저 묻는다. 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. 종료 키워드를 쓰지 않고 PR 본문에 `Refs #284` 를 적는다.
- `rm -rf` 는 막혀 있다. 자기가 만든 파일만 하나씩 지운다.

## Review Focus

1. API 주소를 주지 않고 만든 번들: 켤 때 죽는 앱이 나오지 않고 **만들 때** 멈춘다. → Task 2.
2. 웹의 `node_modules` 가 있는 컴퓨터: 공유 코드의 훅도 모바일 앱의 react · QueryClient 를 쓴다. → Task 2.
3. 응답 본문을 받다가 연결이 멎음: 끝없이 기다리지 않고 네트워크 오류가 된다. → Task 1 · 3.
4. 연결이 없는 채로 켬: '연결 없음' 이고, 연결되면 저절로 받는다. → Task 3.
5. 며칠 뒤로 가 있다가 돌아옴: 새것이 아닌 조회만 다시 받는다. → Task 3.

---

### Task 0: 설계 · 계획 · 시안을 먼저 커밋한다

이 단계들이 읽는 파일이 아직 `develop` 에 없다(아이콘의 SVG, 설계 문서, 용어 사전의 `mobile` 줄).

- [ ] **Step 1:** 최신 `develop` 에서 `feature/284-mobile-foundation` 을 만들고 다음을 넣는다: `docs/superpowers/specs/2026-12-27-mobile-app-design.md`, 두 계획, `docs/superglossary/glossary.md`, 사용자가 확인한 결정 기록(`docs/superdomain/adr/2026-12-28-mobile-app-expo-reads-web-source.md`), `design-mockups/` 의 앱 시안(`project/App*.dc.html`, `project/app.css`, `project/img/app/`, 새 핀 · 랭크 그림, `project/canvas.json`, `project/docs/DECISIONS.md`, `tools/asset_map.json`). `.impeccable/` 은 넣지 않는다.
- [ ] **Step 2:** `node design-mockups/tools/check-boards.mjs design-mockups/project` 가 모두 OK 이고 `node --test design-mockups/tools/check-boards.test.mjs` 가 통과한다.
- [ ] **Step 3: 커밋** `docs(mobile): 모바일 앱의 설계 · 계획 · 시안을 적는다`

---

### Task 1: 웹의 HTTP 클라이언트가 요청 상한 시간을 받는다

**Files:**
- Modify: `imstargg-frontend/src/lib/env.ts`, `imstargg-frontend/src/lib/http/client.ts`
- Create: `imstargg-frontend/src/lib/http/timeout.test.ts`

**Interfaces:**
- Produces: `Env` 에 `REQUEST_TIMEOUT_MS?: number`(요청 하나의 상한, ms. 웹은 비워 둔다). `client.ts` 가 `@/lib/http/rethrow` 를 별칭으로 부른다(모바일 앱이 이 파일을 갈아 끼운다).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `timeout.test.ts` 는 `fetch` 를 막고 `env` 의 값을 테스트마다 바꾼 뒤 되돌린다.

```ts
it("웹은 받은 신호를 그대로 넘긴다", …)
// REQUEST_TIMEOUT_MS 가 없을 때 fetch 의 init.signal 이 넘긴 signal 과 같은 객체(toBe)

it("상한 시간이 지나면 네트워크 오류다", …)
// REQUEST_TIMEOUT_MS = 20, fetch 는 signal 이 끊길 때만 거절 → rejects.toBeInstanceOf(NetworkError)

it("본문을 받는 중에 상한 시간이 지나도 네트워크 오류다", …)
// 200 응답의 본문이 signal 이 끊길 때 오류를 낸다 → rejects.toBeInstanceOf(NetworkError)

it("모양이 틀린 응답은 네트워크 오류로 바꾸지 않는다", …)
// 상한 안에 온 200 응답의 본문이 "not json" → rejects.toBeInstanceOf(SyntaxError)

it("부른 쪽이 취소해도 끊긴다", …)
// REQUEST_TIMEOUT_MS = 60_000, AbortController 를 abort → fetch 가 받은 signal.aborted 가 true
```

- [ ] **Step 2: 실패를 본다.** `pnpm exec vitest run src/lib/http/timeout.test.ts` → 상한 시간 테스트가 시간 초과로 실패한다.
- [ ] **Step 3: 구현한다.** `client.ts` 에 비공개 함수 `attemptSignal(signal: AbortSignal | undefined): AbortSignal | undefined` 를 둔다. 상한이 없으면 받은 신호 그대로, 있으면 `AbortSignal.timeout` 과 `AbortSignal.any` 로 합친다. 다시 시도할 때마다 새 상한을 건다. `res.json()` 이 던졌고 신호가 끊겼으면 `NetworkError`, 아니면 그대로 던진다. `./rethrow` 를 `@/lib/http/rethrow` 로 바꾼다. `parseEnv` 는 고치지 않는다.
- [ ] **Step 4: 웹 검사 넷과 `pnpm build:fixture` 를 돌린다.** 모두 통과해야 한다(CI 에는 웹 빌드가 없다).
- [ ] **Step 5: 커밋** `refactor(frontend): 요청 상한 시간을 받을 자리를 두고 rethrow 를 별칭으로 부른다`

---

### Task 2: `imstargg-mobile` 이 웹의 소스를 읽어 로테이션을 그린다

**Files:**
- Create: `imstargg-mobile/` 의 `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `app.json`, `app.config.js`, `tsconfig.json`, `metro.config.js`, `eslint.config.mjs`, `eslint/boundaries.mjs`, `knip.json`, `.gitignore`
- Create: `scripts/render-icons.mjs`, `assets/{icon,android-icon-foreground,android-icon-monochrome,splash-icon}.png`
- Create: `src/app/_layout.tsx`, `src/app/index.tsx`, `src/platform/{env,rethrow,queryClient}.ts`, `src/screens/home/HomeScreen.tsx`
- Test: `tests/setup/{env.js,api.ts,render.tsx}`, `src/screens/home/HomeScreen.test.tsx`, `src/platform/sharedCode.test.tsx`

**Interfaces:**
- Consumes: Task 1 의 `Env.REQUEST_TIMEOUT_MS`.
- Produces:
  - `createQueryClient(): QueryClient` (`~/platform/queryClient`)
  - `mockApi(replies: Record<string, object | (() => Response | Promise<Response>)>)` (`tests/setup/api`): `fetch` 만 막는다. 정하지 않은 경로는 네트워크 오류다.
  - `renderScreen(ui: ReactElement)` (`tests/setup/render`): 실제 `createQueryClient()` 로 감싼다. 끝나면 `clear()`. RNTL 14 라 `await` 한다.
  - `HomeScreen` 은 설정을 확인하는 임시 화면이다. 디자인은 4단계에서 입힌다.

**설정에서 정한 값**

- `package.json`: `packageManager` 는 `pnpm@11.2.2`, `main` 은 `expo-router/entry`.
  - dependencies: `@tanstack/react-query ^5.100.5`, `expo ~58.1.5`, `expo-constants ~58.0.16`, `expo-linking ~58.0.18`, `expo-router ~58.1.2`, `expo-splash-screen ~58.0.16`, `expo-system-ui ~58.0.7`, `react 19.3.0`, `react-dom 19.3.0`, `react-native 0.88.2`, `react-native-gesture-handler ~3.3.0`, `react-native-reanimated 4.7.1`, `react-native-safe-area-context ~5.11.1`, `react-native-screens ~4.31.0`, `react-native-web ~0.21.4`, `react-native-worklets 0.13.3`
  - devDependencies: `@playwright/test 1.59.1`, `@react-native/jest-preset 0.88.2`, `@testing-library/react-native ^14.1.1`, `@types/jest ^30.0.0`, `@types/react ~19.3.0`, `eslint ^10`, `eslint-config-expo ~58.0.4`, `jest ^30.5.2`, `jest-expo ~58.0.18`, `knip ^6.53.0`, `test-renderer 1.3.0`, `typescript ~6.0.3`
  - reanimated · worklets · gesture-handler 는 부르는 곳이 없어도 적는다. 적지 않으면 pnpm 이 SDK 58 에 맞지 않는 최신판을 깔고 네이티브 빌드에 들어간다. `expo-system-ui` 가 없으면 안드로이드가 밝은 테마 고정을 무시한다.

| script | 명령 |
|---|---|
| `start` / `android` | `expo start` / `expo run:android` |
| `typecheck` / `lint` / `knip` | `tsc --noEmit` / `eslint --max-warnings 0 .` / `knip` |
| `test` / `test:run` | `jest --watch` / `jest --ci` |
| `bundle` | `expo export --platform android --platform web --output-dir dist` |
| `prebuild:android` | `expo prebuild --platform android --clean` |
| `icons` | `node scripts/render-icons.mjs` |

- `package.json` 의 `jest`: `preset: "jest-expo"`, `setupFiles: ["<rootDir>/tests/setup/env.js"]`, `restoreMocks: true`, `testPathIgnorePatterns: ["/node_modules/", "<rootDir>/tests/e2e/"]`. `tests/setup/env.js` 는 `EXPO_PUBLIC_API_BASE_URL` 에 `https://core-api.test` 를 넣는다.
- `pnpm-workspace.yaml`: `packages: [.]`, `allowBuilds: {"@parcel/watcher": false}`. 없으면 pnpm 11 의 설치가 실패한다.
- `tsconfig.json`: `expo/tsconfig.base` 를 잇고 `strict: true`, `types: ["jest", "expo/types"]`. `paths` 는 아래 그대로다. `react` 의 순서와 `/index` 를 바꾸면 Metro 나 tsc 가 실패한다(타입 검사는 앞의 것을, Metro · Jest 는 뒤의 것을 쓴다).

```json
{
  "~/*": ["./src/*"],
  "@/lib/env": ["./src/platform/env.ts"],
  "@/lib/http/rethrow": ["./src/platform/rethrow.ts"],
  "@/lib/*": ["../imstargg-frontend/src/lib/*"],
  "@/domains/*": ["../imstargg-frontend/src/domains/*"],
  "@fixtures/*": ["../imstargg-frontend/tests/fixtures/api/*"],
  "react": ["./node_modules/@types/react/index", "./node_modules/react"],
  "react/*": ["./node_modules/@types/react/*", "./node_modules/react/*"],
  "@tanstack/react-query": ["./node_modules/@tanstack/react-query"]
}
```

- `metro.config.js`: `getDefaultConfig(__dirname)` 의 `watchFolders` 에 `../imstargg-frontend/src` 를 더한다. `EXPO_PUBLIC_API_BASE_URL` 이 없으면 `EXPO_PUBLIC_API_BASE_URL 이 없어요` 로 던진다. `resolveRequest` 는 쓰지 않는다.
- `app.json`: `name ImStarGG`, `slug imstargg-mobile`, `scheme imstargg`, `orientation portrait`, `userInterfaceStyle light`, `icon ./assets/icon.png`, `android.package com.imstargg.app`, `android.versionCode 1`, 적응형 아이콘의 바탕 `#16181d` 와 앞 그림 · 한 색 그림, `ios.bundleIdentifier com.imstargg.app`, `web: {output: "single", bundler: "metro"}`, 플러그인 `["expo-router", {"asyncRoutes": false}]` 와 `expo-splash-screen`(바탕 `#16181d`, 그림 `./assets/splash-icon.png`, `imageWidth 160`). `asyncRoutes` 를 켜 두면 연결을 끊은 뒤 처음 여는 화면이 미리보기에서 뜨지 않는다. `typedRoutes` 는 켜지 않는다(공유 코드의 `routes` 가 `string` 을 준다). `reactCompiler` 도 켜지 않는다.
- `app.config.js`: `package.json` 의 `version` 에서 `-SNAPSHOT` 을 떼어 넣기만 한다.
- `eslint.config.mjs`: `eslint-config-expo/flat.js` 에 `settings.react.version: "19.3"` 을 적는다(없으면 ESLint 10 에서 멈춘다). 웹과 같은 '인라인 queryKey 금지' 를 둔다. `globalIgnores` 로 `dist/**`, `dist-web/**`, `.expo/**`, `android/**`, `ios/**`, `expo-env.d.ts` 를 뺀다.
- `eslint/boundaries.mjs`: 웹과 같은 방식(`no-restricted-imports`, 층마다 한 블록). `../` 는 테스트를 뺀 모든 층에서 막는다.

| 층(`src/<층>`) | 부를 수 있는 층 | 금지 패키지 |
|---|---|---|
| `app` | screens · features · ds · queries · platform · `@/lib` · `@/domains` | 없음 |
| `screens` · `features` | 아래 층 모두 · `@/lib` · `@/domains` · `@/features` | 없음 |
| `ds` | ds · `@/lib` | `@tanstack/*`, `expo-router` |
| `queries` | `@/lib` · `@/domains` | react · react-native · expo 계열 |
| `platform` | `@/lib` | `expo-router` |

- `knip.json`: `entry: ["scripts/*.mjs"]`, `metro.config` 를 실행하지 않게 `metro: {config: [], entry: ["metro.config.js"]}`, `ignore: ["src/platform/rethrow.ts", "src/platform/env.ts"]`(웹의 파일이 별칭으로만 읽어 knip 이 보지 못한다), `ignoreExportsUsedInFile: true`.
- `.gitignore`: `/node_modules`, `.expo/`, `dist/`, `dist-web/`, `expo-env.d.ts`, `/android`, `/ios`, `*.jks`, `*.keystore`, `*.p8`, `*.p12`, `*.key`, `*.mobileprovision`, `.env*`, `/coverage`, `test-results/`, `playwright-report/`, `*.tsbuildinfo`, `.DS_Store`.
- `src/platform/env.ts`: 공유 코드가 읽는 이름 그대로 `env` 를 낸다. `NEXT_PUBLIC_API_BASE_URL`(없으면 던진다), `NEXT_PUBLIC_SITE_URL "https://imstargg.com"`, `NEXT_PUBLIC_APP_VERSION`(`expo-constants` 의 버전), `REQUEST_TIMEOUT_MS 15_000`(근거 없이 고른 값이다. 4단계에서 실제 휴대폰으로 다시 본다).
- `src/platform/rethrow.ts`: `rethrowIfNextError(e: unknown): void` 는 아무 일도 하지 않는다.
- `createQueryClient()`: `staleTime` 은 `QUERY_STALE_TIME.SHORT`, 5xx · 네트워크 오류만 한 번 다시 시도. 포커스로 다시 받는 것은 TanStack 의 기본값(켜짐)이다. 웹은 꺼져 있다.

- [ ] **Step 1: 설정 파일을 만들고 설치한다.** `pnpm install` 뒤 `pnpm exec expo install --check` 가 0건인지 본다.
- [ ] **Step 2: 실패하는 테스트를 쓴다.** 픽스처는 `@fixtures/events/rotation.json` 이다.

```tsx
// HomeScreen.test.tsx
test("받은 로테이션을 그린다", …)
// header '지금 진행 중', 첫 줄 '<모드> · <맵>'(픽스처의 한국어 이름), fetch 1번
test("5xx 는 한 번만 다시 시도하고 오류를 보인다", …)   // '문제가 발생했어요', fetch 2번
test("404 는 다시 시도하지 않는다", …)                 // '문제가 발생했어요', fetch 1번

// sharedCode.test.tsx — useRenewal("player", "#2PP") 를 부르는 작은 컴포넌트를 renderScreen 으로 그린다
test("공유 코드의 훅은 모바일 앱의 react 와 QueryClient 를 쓴다", …)
```

- [ ] **Step 3: 실패를 본다.** `pnpm test:run` → `HomeScreen` 을 찾지 못해 실패한다.
- [ ] **Step 4: 화면과 `src/platform` 을 만들고 통과시킨다.** `HomeScreen` 은 `useQuery(eventQueries.rotation())` 로 받아 제목과 줄만 그린다. `src/app/index.tsx` 는 `HomeScreen` 을 다시 내보내기만 한다.
- [ ] **Step 5: 덫을 확인한다.** `tsconfig.json` 에서 `@tanstack/react-query` 줄을 잠깐 지우면 `sharedCode.test.tsx` 가 실패해야 한다(웹의 `node_modules` 가 있는 컴퓨터에서). 되돌린다.
- [ ] **Step 6: 아이콘을 뽑는다.** `render-icons.mjs` 는 Playwright 의 크로미움으로 SVG 를 1024 정사각 PNG 넷으로 그린다. `icon` 의 원본은 `../design-system/project/assets/Logos/icon.svg`, 나머지 셋은 `../design-mockups/project/img/app/` 이다: `icon`(모서리까지 `#16181d`), `android-icon-foreground`(`app_mark.svg`, 가운데 62/108, 투명), `android-icon-monochrome`(`app_mark_white.svg`, 같은 자리, 투명), `splash-icon`(`app_mark.svg`, 꽉 차게, 투명). 앞 그림의 별과 GG 가 지름 66/108 의 원 안에 드는지 그림으로 본다.
- [ ] **Step 7: 모두 돌린다.** `pnpm typecheck` · `lint` · `knip` · `test:run`, `EXPO_PUBLIC_API_BASE_URL=https://core-api.test pnpm bundle` 은 통과하고, 주소 없이 돌린 `pnpm bundle` 은 종료 코드 1 과 `EXPO_PUBLIC_API_BASE_URL 이 없어요` 를 낸다.
- [ ] **Step 8: 층 규칙을 확인한다.** `src/platform/` 의 임시 파일이 `~/screens/home/HomeScreen` 과 `../screens/home/HomeScreen` 을 부르면 lint 가 둘 다 잡는다. 임시 파일을 지운다.
- [ ] **Step 9: 커밋** `feat(mobile): 웹의 공유 코드를 읽는 Expo 프로젝트를 만든다`

---

### Task 3: 기기의 앱 상태와 연결 상태를 조회에 잇는다

**Files:**
- Create: `imstargg-mobile/src/platform/queryManagers.ts`, `imstargg-mobile/src/platform/useIsOnline.ts`
- Modify: `imstargg-mobile/package.json` · `pnpm-lock.yaml`(`pnpm exec expo install expo-network` → `~58.0.6`), `imstargg-mobile/src/app/_layout.tsx`, `imstargg-mobile/src/screens/home/HomeScreen.tsx`
- Test: `imstargg-mobile/src/platform/{queryManagers.test.ts,queryClient.test.tsx}`, `HomeScreen.test.tsx`

**Interfaces:**
- Consumes: `createQueryClient`, `mockApi`, `renderScreen`.
- Produces:
  - `setUpQueryManagers(): void`: `_layout.tsx` 의 모듈 자리에서 한 번 부른다. `AppState` → `focusManager`, `expo-network` → `onlineManager`.
  - `useIsOnline(): boolean`. 화면은 '값이 없고 연결이 없음' 을 연결 없음으로 그린다. `fetchStatus === "paused"` 만 보지 않는다(켤 때 연결 상태를 알기 전에 첫 조회가 나가 실패할 수 있다).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `expo-network` 의 두 함수와 `AppState.addEventListener` 만 막는다.

```ts
// queryManagers.test.ts
test("뒤로 가면 포커스가 없고 앞으로 나오면 있다", …)              // background → false, active → true
test("켤 때 연결이 없으면 연결 없음으로 둔다", …)                  // 처음 상태 isConnected false → isOnline() false
test("처음 상태보다 먼저 온 변화를 늦게 온 답이 덮지 않는다", …)     // 변화 true, 늦은 답 false → true
test("처음 상태를 읽지 못하면 연결된 것으로 둔다", …)              // 거절 → true

// queryClient.test.tsx
test("앞으로 다시 나오면 새것이 아닌 조회만 다시 받는다", …)        // 새것이면 fetch 1번 그대로, staleTime 0 이면 한 번 더
test("상한 시간이 지나면 네트워크 오류로 끝난다", …)               // env.REQUEST_TIMEOUT_MS 를 30 으로
test("본문을 받는 중에 상한 시간이 지나도 네트워크 오류다", …)

// HomeScreen.test.tsx
test("연결이 없으면 묻지 않고 연결 없음을 보이다가 연결되면 이어서 받는다", …)
// onlineManager.setOnline(false) → '인터넷에 연결되지 않았어요', fetch 0번 → setOnline(true) → 첫 줄이 보인다
```

- [ ] **Step 2: 실패를 본다.** `pnpm test:run`.
- [ ] **Step 3: 구현한다.** `isConnected !== false` 를 연결됨으로 본다. 구독과 해지는 두 관리자의 `setEventListener` 가 맡는다.
- [ ] **Step 4: `pnpm typecheck` · `lint` · `knip` · `test:run`** 이 통과한다. Jest 가 저절로 끝나는지도 본다(남은 조회 타이머가 있으면 끝나지 않는다).
- [ ] **Step 5: 커밋** `feat(mobile): 앱 상태와 연결 상태를 조회에 잇는다`

---

### Task 4: 브라우저 미리보기와 Playwright

**Files:**
- Create: `imstargg-mobile/scripts/{with-mock-api,serve-spa}.mjs`, `imstargg-mobile/playwright.config.ts`, `imstargg-mobile/tests/e2e/home.spec.ts`
- Modify: `imstargg-mobile/package.json`(scripts)

**Interfaces:**
- Produces:
  - `node scripts/with-mock-api.mjs --port <n> <명령…>`: 웹의 `scripts/e2e-mock-api.mjs` 를 그 포트에 띄우고 `EXPO_PUBLIC_API_BASE_URL` 을 준 채 명령을 돌린다. 이미 떠 있으면 멈춘다. 끝나면 자기가 띄운 것만 끈다. 웹의 같은 이름 파일은 포트와 변수가 고정이라 쓰지 않고, 고치지도 않는다.
  - `node scripts/serve-spa.mjs <폴더> --port <n>`: `127.0.0.1` 에만 연다. 파일이 있으면 그 파일, 확장자가 없는 주소는 `index.html`, 확장자가 있는데 없으면 404, 폴더 밖은 404.

| script | 명령 | 포트 |
|---|---|---|
| `preview` | `node scripts/with-mock-api.mjs --port 4020 expo start --web --localhost --port 8090` | API 4020, 화면 8090 |
| `build:fixture` | `node scripts/with-mock-api.mjs --port 4021 expo export --platform web --output-dir dist-web` | API 4021 |
| `start:fixture` | `node scripts/with-mock-api.mjs --port 4021 node scripts/serve-spa.mjs dist-web --port 3200` | API 4021, 화면 3200 |
| `test:e2e` | `playwright test` | 위와 같다 |

- [ ] **Step 1: E2E 를 먼저 쓴다.** 설정은 `testDir ./tests/e2e`, `baseURL http://127.0.0.1:3200`, 화면 412 × 915, `isMobile` · `hasTouch`, `webServer` 는 `pnpm build:fixture && pnpm start:fixture`(`reuseExistingServer: false`, 120초).

```ts
test("홈이 픽스처의 로테이션을 그리고 콘솔 오류가 없다", …)
// heading '지금 진행 중', 첫 줄 글자, console error · pageerror 0건
test("화면 주소는 바로 열리고, 없는 파일은 404 다", …)
// GET /players/2LYV0CGPJ → 200 text/html, GET /nope.js → 404
```

- [ ] **Step 2: 실패를 본 뒤 스크립트를 만들고 `pnpm test:e2e` 를 통과시킨다.** 크로미움이 없다고 하면 `pnpm exec playwright install chromium`(웹과 판이 같아 보통 이미 있다).
- [ ] **Step 3: `pnpm preview` 를 띄워 눈으로 본다.** 폭 412 로 찍어 로테이션이 보이는지, 웹의 `src/domains/event/queries.ts` 를 저장하면 화면이 저절로 다시 그려지는지 보고 되돌린다. 끌 때는 pnpm 이 아니라 `node scripts/with-mock-api.mjs --port 4020` 의 PID 에 TERM 을 보낸다(pnpm 에 보내면 API 와 Expo 가 남는다).
- [ ] **Step 4: `pnpm lint` · `knip` · `typecheck` · `test:run`** 이 통과한다(Jest 가 `tests/e2e` 를 줍지 않는다).
- [ ] **Step 5: 커밋** `feat(mobile): 픽스처 API 로 보는 브라우저 미리보기를 만든다`

---

### Task 5: PR 마다 모바일 앱을 검사한다

**Files:**
- Modify: `.github/workflows/pr-test.yml`

- [ ] **Step 1: `changes` 에 `mobile` 을 더한다.** 경로: `imstargg-mobile/**`, `imstargg-frontend/src/lib/**`, `imstargg-frontend/src/domains/**`, `imstargg-frontend/src/features/**`, `imstargg-frontend/tests/fixtures/api/**`, `.github/workflows/pr-test.yml`. `design-system/**` 과 `imstargg-frontend/public/assets/**` 는 3단계에서 값과 그림을 들여올 때 비교 단계와 함께 더한다.
- [ ] **Step 2: job `mobile-test` 를 더한다.** `needs` · `if` · `runs-on` 은 웹과 같은 꼴이고 `working-directory` 는 `imstargg-mobile` 이다. 단계: checkout(`actions/checkout@v7`) → `Setup pnpm`(`pnpm/action-setup@v6`, `package_json_file: imstargg-mobile/package.json`, `version` 은 주지 않는다. 둘 다 주면 멈춘다) → `Setup Node.js 24`(`actions/setup-node@v7`, `cache: pnpm`, `cache-dependency-path: imstargg-mobile/pnpm-lock.yaml`) → `Install dependencies`(`pnpm install --frozen-lockfile`) → `Typecheck` → `Lint` → `Knip` → `Test`(`pnpm test:run`) → `Bundle`(`pnpm bundle`, `EXPO_PUBLIC_API_BASE_URL: https://core-api.test`, `EXPO_NO_TELEMETRY: '1'`). 웹 번들까지 만드는 까닭은 미리보기가 조용히 깨지는 것을 막기 위해서다.
- [ ] **Step 3: 웹의 `node_modules` 없이 되는지 본다.** 저장소를 새 폴더에 `git worktree` 나 `git archive` 로 풀고 `imstargg-mobile` 만 설치해 다섯 검사를 돌린다. 모두 통과해야 한다.
- [ ] **Step 4: YAML 을 읽어 본다.** `python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/pr-test.yml'))"`(없으면 `uv run --with pyyaml`).
- [ ] **Step 5: 커밋** `ci(mobile): PR 마다 모바일 앱의 타입 · 린트 · 테스트 · 번들을 검사한다`
- [ ] **Step 6 (PR 을 연 뒤):** `mobile-test` 의 로그에서 pnpm 이 11.2.2 로 깔리고 통과했는지 본다. 이 작업은 Actions 에서 아직 돌려 보지 않았다.

---

### Task 6: 릴리즈 도구와 지침

**Files:**
- Modify: `.claude/skills/release-management/scripts/_config.py`, `scripts/detect_changed_apps.py`, `scripts/current_versions.py`(주석의 예), `SKILL.md`, `references/{workflow,version-rules}.md`
- Create: `.claude/skills/release-management/scripts/test_detect_changed_apps.py`
- Modify: `docs/release/README.md`, `docs/release/_template.md`, `AGENTS.md`, `imstargg-frontend/AGENTS.md`
- Create: `imstargg-mobile/AGENTS.md`(다른 하위 폴더처럼 `CLAUDE.md` 는 두지 않는다)

**Interfaces:**
- Produces: `direct_apps(path: str) -> list[str] | None`, `WEB_TEST_SUFFIXES: tuple[str, ...] = (".test.ts", ".test.tsx")`, `APPS["mobile"]`. 2단계가 `DIRECT_PATH_MAP` 에 새 공유 파일을 더한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `(cd .claude/skills/release-management/scripts && python3 -B -m unittest)` 로 돌린다. CI 에는 넣지 않는다(다른 스킬과 같다).

```python
test_shared_web_code_changes_both          # src/lib/time.ts, src/domains/battle/summary.ts, src/features/search/runSearch.ts, public/assets/icon_trophy.webp → ["frontend", "mobile"]
test_shared_web_test_changes_only_frontend # src/lib/time.test.ts → ["frontend"]
test_mobile_changes_only_mobile            # imstargg-mobile/src/app/index.tsx → ["mobile"]
test_specific_prefix_comes_first           # 앞의 넓은 경로가 뒤의 좁은 경로를 가리지 않는다
test_mapped_apps_are_managed               # 매핑의 앱이 모두 APPS 에 있다
test_shared_feature_files_exist            # 이름을 적은 src/features 파일이 실제로 있다
```

- [ ] **Step 2: 구현한다.** `imstargg-frontend/` 앞에 `["frontend", "mobile"]` 로 `src/lib/`, `src/domains/`, `src/features/renewal/listOpen.ts`, `src/features/search/{groupText,runSearch}.ts`, `public/assets/` 를 적고, 뒤에 `("imstargg-mobile/", ["mobile"])` 를 적는다. 웹의 테스트 파일이면 `mobile` 을 뺀다.
- [ ] **Step 3: 규칙을 문서에 적는다.** `SKILL.md`(앱 목록, prepare · hotfix), `workflow.md`(prepare 의 1 · 2 · 7단계, hotfix 의 3단계, status 의 예상, 엣지 케이스 표), `version-rules.md`, `docs/release/README.md`(앱별 위치 표: `mobile | imstargg-mobile/package.json version(정수 버전은 app.json 의 android.versionCode)`), `_template.md`(표의 줄과 절). 규칙은 하나다:

> mobile 은 Play 에 올리는 릴리즈에서만 SNAPSHOT 을 뗀다. 올리지 않는 릴리즈에서는 `main` 에도 SNAPSHOT 으로 남고, 노트의 버전 표에 `출시 전` 으로 적는다. 끝낼 대상이 mobile 뿐이면 릴리즈 노트를 만들지 않는다. hotfix 에서는 mobile 의 bump · finalize 를 건너뛰고, `main` 의 mobile SNAPSHOT 은 경고하지 않는다. `versionCode` 는 AAB 를 올릴 때마다 하나씩 올려 커밋한다.

- [ ] **Step 4: 지침을 고친다.** 루트 `AGENTS.md`: 폴더 구조에 `imstargg-mobile/`(`Expo(React Native) + TypeScript — core-api 클라이언트(모바일 앱). 웹의 src/lib · src/domains 를 함께 쓴다`), API 변경 동기화에 `core-api 변경 → imstargg-frontend, imstargg-mobile`, CI 설명에 mobile, 하위 `AGENTS.md` 목록, 그리고 브랜치 표의 `main` 줄과 '커밋 · 버전' 문단에 mobile 의 예외(Play 에 올리는 릴리즈에서만 SNAPSHOT 을 떼므로 `main` 에도 SNAPSHOT 으로 남을 수 있다). `imstargg-frontend/AGENTS.md`: `src/lib` · `src/domains` 는 모바일 앱도 읽는다는 한 줄. **설치된 앱을 위한 API 변경 규칙(설계 7절)은 아직 넣지 않는다.** mobile 1.0.0 의 SNAPSHOT 을 떼는 PR 에서 넣는다.
- [ ] **Step 5: `imstargg-mobile/AGENTS.md` 를 쓴다.** 명령 표, 층 표, 공유 코드를 읽는 방법(별칭은 `tsconfig.json` 한 곳, 갈아 끼우는 파일 둘, 웹의 `src/features` 는 파일마다 `paths` 에 한 줄), 테스트(네트워크 경계만 막는다), 릴리즈 빌드 명령(아래 Task 7), 미리보기로 믿을 수 없는 것(누르는 범위 · 뒤로 가기 · 당겨서 새로 조회 · 키보드 · 상태 줄 · 글꼴 굵기 · `Alert`), 금지(루트의 `package.json`, 서명 키, 손으로 적은 색).
- [ ] **Step 6: 테스트와 스크립트를 돌린다.** 위 unittest, `current_versions.py` 에 `mobile` 이 `1.0.0-SNAPSHOT` 으로 나온다.
- [ ] **Step 7: 커밋** `chore(release): 모바일 앱을 버전 관리와 지침에 더한다`

---

### Task 7: 안드로이드 릴리즈 빌드와 마무리

**Files:**
- Modify: `docs/superpowers/specs/2026-12-27-mobile-app-design.md`(2.2 와 9절 1 의 결과)

- [ ] **Step 1: 릴리즈 빌드를 만든다.** 처음이면 6분쯤 걸리므로 백그라운드로 돌린다.

```bash
export JAVA_HOME=$HOME/.sdkman/candidates/java/17.0.15-tem ANDROID_HOME=$HOME/Library/Android/sdk
export EXPO_PUBLIC_API_BASE_URL=https://api.imstargg.com EXPO_NO_TELEMETRY=1
pnpm prebuild:android && (cd android && ./gradlew :app:bundleRelease)
```

`app/build/outputs/bundle/release/app-release.aab` 가 생긴다. 서명 키는 아직 디버그 키다(업로드 키는 8단계).
- [ ] **Step 2: 만든 것을 읽어 본다.** `android/app/build.gradle` 에 `versionName "1.0.0"` · `versionCode 1` · `applicationId 'com.imstargg.app'`. 생성된 매니페스트의 권한 목록을 PR 본문에 적는다(`SYSTEM_ALERT_WINDOW` 와 저장소 권한은 8단계에서 뺄지 정한다).
- [ ] **Step 3: `git status` 에 `android/` · `dist/` 가 없는지 본다.**
- [ ] **Step 4: 모든 검사를 한 번 더 돌린다.** 모바일 다섯 가지와 `test:e2e`(E2E 뒤에 lint 도 한 번 더), 웹 넷과 `build:fixture`, 릴리즈 스크립트의 unittest.
- [ ] **Step 5: 설계 문서에 결과를 적는다.** 접근안 2.2 는 첫 안으로 확정, 기기에서 켜 보는 일은 4단계 끝. 8절의 '버전' 에 mobile 의 SNAPSHOT 규칙을, '아이콘' 에 판을 뺀 그림(`app_mark`)의 자리를 적는다.
- [ ] **Step 6: frontend 버전을 올린다.** `bump_version.py frontend patch` → `1.16.1-SNAPSHOT`(그 사이 `develop` 이 이미 SNAPSHOT 이면 그대로 둔다). Task 1 이 웹 코드를 바꿨다. mobile 은 `1.0.0-SNAPSHOT` 그대로다. 커밋 `chore(frontend): 1.16.1-SNAPSHOT 으로 올린다`.
- [ ] **Step 7: 커밋** `docs(mobile): 바탕 단계의 결과를 설계에 적는다`

PR 은 Task 0 ~ 7 을 하나로 낸다(`feature/284-mobile-foundation` → `develop`). 본문에 `Refs #284`, 돌린 검사, 기기에서 확인하지 않은 것을 적는다.
