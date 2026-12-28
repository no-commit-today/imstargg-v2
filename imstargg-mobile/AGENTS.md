# imstargg-mobile

브롤스타즈 통계 모바일 앱. Expo SDK 58(React Native) · Expo Router · TanStack Query 5. 안드로이드를 먼저 내고 같은 코드로 iOS 를 나중에 낸다. 설계는 저장소 `docs/superpowers/specs/2026-12-27-mobile-app-design.md`, 결정은 `docs/superdomain/adr/2026-12-28-mobile-app-expo-reads-web-source.md` 에 있다.

## 명령

모두 이 폴더에서 pnpm 으로 부른다.

```bash
pnpm preview          # 웹의 픽스처 API(4020)를 띄우고 브라우저 미리보기를 http://localhost:8090 에 연다
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint(층 경계 포함)
pnpm knip             # 안 쓰는 파일 · export · 의존성 0 건
pnpm test:run         # Jest(jest-expo + React Native Testing Library)
pnpm test:e2e         # 미리보기의 정적 출력을 만들어 Playwright 로 본다(로컬에서만)
pnpm bundle           # 안드로이드와 웹 번들. EXPO_PUBLIC_API_BASE_URL 이 있어야 한다
pnpm icons            # 앱 아이콘과 시작 화면 그림을 SVG 에서 다시 뽑는다
```

- API 주소는 `EXPO_PUBLIC_API_BASE_URL` 로 준다. `http://` 나 `https://` 로 시작하지 않으면(빈 값 포함) 번들을 만들 때 멈춘다. 운영은 `https://api.imstargg.com`, 검사는 `https://core-api.test` 다.
- 포트: 미리보기 8090(API 4020), E2E 3200(API 4021). 웹의 3100 · 4010 과 겹치지 않는다.
- 미리보기를 스크립트에서 끌 때는 pnpm 이 아니라 `node scripts/with-mock-api.mjs` 의 PID 에 TERM 을 보낸다.
- 라이브러리는 `pnpm exec expo install <이름>` 으로 더한다. SDK 58 에 맞는 판을 고른다. 부르는 곳이 없는 reanimated · worklets · gesture-handler · system-ui 를 지우지 않는다(맞지 않는 판이 깔리거나 밝은 테마 고정이 풀린다).

## 화면 확인

에뮬레이터를 쓰지 않는다. 만드는 동안은 브라우저 미리보기로 보고, 아래는 **실제 휴대폰에서만** 믿는다: 뒤로 가기, 누르는 범위(`hitSlop`), 아래로 당기기, 키보드, 상태 줄, 스크롤, 글꼴의 굵기, `Alert`.

화면의 기준은 앱 시안이다. 안드로이드는 `design-mockups/project/App<화면>.dc.html`, iOS 는 `App<화면>Ios.dc.html` 이고 따로 관리한다. 코드는 함께 쓰고, 달라지는 부품만 `.ios.tsx` 로 나눈다.

## 층

| 자리(`src/`) | 무엇 | 부를 수 있는 것 |
|---|---|---|
| `app/` | 경로(Expo Router). 화면을 내보내기만 한다 | 아래 모두, `@/lib` · `@/domains` |
| `screens/<화면>/` | 화면마다의 부품과 표시 계산 | features · ds · queries · platform · `@/lib` · `@/domains` · `@/features` |
| `features/` | 둘 이상의 화면이 쓰는 UI | ds · queries · platform · `@/lib` · `@/domains` · `@/features` |
| `ds/` | 디자인 값과 props 만으로 그리는 부품 | ds · `@/lib` |
| `queries/` | 모바일 앱만 쓰는 쿼리. React 와 기기를 모른다 | `@/lib` · `@/domains` |
| `platform/` | 환경 값, 조회 설정, 앱 상태 · 연결 상태 | `@/lib` |

- 화면끼리 · 기능끼리 부르지 않는다. 자기 폴더는 `./`, 나머지는 `~/`. `../` 는 테스트에서만 쓴다.
- 검사: `eslint/boundaries.mjs`.

## 웹과 함께 쓰는 코드

- `@/lib/*` 와 `@/domains/*` 는 `../imstargg-frontend/src` 의 파일이다. 고치면 웹도 바뀐다. 웹의 검사도 함께 돌린다.
- 별칭은 `tsconfig.json` 의 `paths` 한 곳에만 적는다. Metro 와 Jest 가 그것을 읽는다. `react` 의 두 줄은 순서와 `/index` 를 바꾸지 않는다(앞은 타입 검사, 뒤는 Metro · Jest 가 쓴다).
- 갈아 끼우는 파일은 둘이다: `@/lib/env` → `src/platform/env.ts`, `@/lib/http/rethrow` → `src/platform/rethrow.ts`.
- 웹의 `src/features` 에서는 웹의 `eslint/boundaries.mjs` 의 `SHARED_FEATURE_FILES` 에 적힌 파일만 쓴다. React 나 브라우저에 기대는 파일은 쓸 수 없다.
- 새 파일은 그 목록과 릴리즈 도구의 `.claude/skills/release-management/scripts/_config.py`(`DIRECT_PATH_MAP`)에 먼저 적고, `tsconfig.json` 의 `paths` 에 한 줄을 더한다. 목록 밖의 파일을 부르면 앱의 린트가, 두 목록이 다르면 웹의 구조 테스트가 실패한다.

## 테스트

- 단위 · 화면 테스트는 대상 옆 `*.test.ts(x)`. `src/app` 의 테스트만 `tests/` 에 둔다. Expo Router 가 `src/app` 의 파일을 모두 경로로 읽어 번들에 넣기 때문이고, 린트가 막는다.
- `tests/` 에는 준비 파일, `src/app` 의 테스트, E2E 를 둔다.
- 네트워크 경계(`fetch`)만 `tests/setup/api.ts` 의 `mockApi` 로 막는다. 화면은 `tests/setup/render.tsx` 의 `renderScreen` 으로 그린다(`await` 한다).
- 픽스처는 웹의 것을 `@fixtures/*` 로 읽는다.
- 표의 줄은 읽는 이름으로 찾는다. 칸은 `includeHiddenElements` 를 준다.

## 안드로이드 빌드

`android/` 는 커밋하지 않는다. AAB 를 만들 때마다 다시 만든다.

```bash
export JAVA_HOME=$HOME/.sdkman/candidates/java/17.0.15-tem ANDROID_HOME=$HOME/Library/Android/sdk
EXPO_PUBLIC_API_BASE_URL=https://api.imstargg.com pnpm prebuild:android
(cd android && EXPO_PUBLIC_API_BASE_URL=https://api.imstargg.com ./gradlew :app:bundleRelease)
node scripts/check-bundle.mjs android/app/build/generated/assets   # 갤러리가 들어갔으면 실패한다
```

환경 변수를 바꾸면 프리빌드부터 다시 한다. Gradle 은 바뀐 것을 모르고 앞의 번들을 그대로 쓴다.

## 금지

- 저장소 루트에 `package.json` · `pnpm-workspace.yaml` · lockfile 을 만들지 않는다. 웹의 빌드가 루트를 작업 폴더로 잡는다.
- 저장소는 공개다. 서명 키와 `.env*` 를 커밋하지 않는다.
- 안드로이드에서만 되는 라이브러리를 쓰지 않는다.
