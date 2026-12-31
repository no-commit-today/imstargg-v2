# imstargg-mobile

브롤스타즈 통계 모바일 앱. Expo SDK 58(React Native) · Expo Router · TanStack Query 5. 안드로이드를 먼저 내고 같은 코드로 iOS 를 나중에 낸다. 설계는 저장소 `docs/superpowers/specs/2026-12-27-mobile-app-design.md`, 결정은 `docs/superdomain/adr/2026-12-28-mobile-app-expo-reads-web-source.md` 에 있다.

## 명령

모두 이 폴더에서 pnpm 으로 부른다.

```bash
pnpm preview          # 웹의 픽스처 API(4020)를 띄우고 브라우저 미리보기를 http://localhost:8090 에 연다
pnpm iphone           # 아이폰의 Expo Go 로 여는 QR 코드를 띄운다. 운영 API 를 부른다
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint(층 경계 포함)
pnpm knip             # 안 쓰는 파일 · export · 의존성 0 건
pnpm test:run         # Jest(jest-expo + React Native Testing Library)
pnpm test:e2e         # 미리보기의 정적 출력을 만들어 Playwright 로 본다(로컬에서만)
pnpm gallery          # 부품을 상태마다 늘어놓은 갤러리를 http://localhost:8091 에 연다
pnpm test:parts       # 갤러리의 견본을 앱 시안과 재어 견준다(로컬에서만)
pnpm bundle           # 안드로이드와 웹 번들. EXPO_PUBLIC_API_BASE_URL 이 있어야 한다
pnpm icons            # 앱 아이콘과 시작 화면 그림을 SVG 에서 다시 뽑는다
pnpm store:images     # 스토어에 올릴 아이콘과 가로 그림, 휴대폰 화면을 store/ 에 뽑는다. 픽스처로 찍고 게임 그림만 CDN 에서 받는다
pnpm ds:sync          # 디자인 시스템의 값으로 src/ds/tokens.ts 를 만든다(--check 는 비교만)
pnpm art:sync         # 웹의 게임 그림과 선 아이콘을 들여온다(--check 는 비교만)
pnpm licenses:sync    # 앱에 든 라이브러리의 라이선스 목록을 만든다. pnpm bundle 뒤에 부른다(--check 는 비교만)
node scripts/check-fonts.mjs   # 앱의 글꼴이 지금 웹의 글꼴에서 만든 그대로인지, 게임 글꼴이 원본과 같은지 본다
```

- API 주소는 `EXPO_PUBLIC_API_BASE_URL` 로 준다. `http://` 나 `https://` 로 시작하지 않거나(빈 값 포함) 끝에 `/` 나 경로가 붙으면 번들을 만들 때 멈춘다. 운영은 `https://api.imstargg.com`, 검사는 `https://core-api.test` 다.
- 앱의 글꼴은 웹의 글꼴에서 만든다: `uv run --with fonttools==4.60.1 --with brotli==1.1.0 python scripts/make_fonts.py`.
- 게임 글꼴(브롤 고딕체)은 웹에 있는 원본을 그대로 넣는다. 글자를 줄이거나 이름표를 바꾸지 않는다. 배포처는 Supercell 의 [팬 키트](https://fankit.supercell.com/d/dBLRCDUGZHpd)이고, [사용 가이드](https://supr.cl/3QVGXqp)는 게임 가이드 앱에 쓰는 것을 허용하고 글꼴을 고치거나 배포하는 것을 금한다.
- 포트: 미리보기 8090(API 4020), 아이폰 8092, E2E 3200(API 4021), 갤러리 8091, `test:parts` 3201 · 3202. 웹의 3100 · 4010 과 겹치지 않는다.
- 미리보기를 스크립트에서 끌 때는 pnpm 이 아니라 `node scripts/with-mock-api.mjs` 의 PID 에 TERM 을 보낸다.
- 라이브러리는 `pnpm exec expo install <이름>` 으로 더한다. SDK 58 에 맞는 판을 고른다. 부르는 곳이 없는 worklets · system-ui 를 지우지 않는다(맞지 않는 판이 깔리거나 밝은 테마 고정이 풀린다).
- 라이브러리를 더하거나 올리면 `pnpm bundle` 뒤에 `pnpm licenses:sync` 를 돌린다. 네이티브 코드나 소스에 품은 남의 코드가 딸려 오면 CI 가 보지 못하니 그 저작권 줄과 글을 원문에서 `scripts/licenses.extra.json` 에 옮긴다.

## 화면 확인

에뮬레이터를 쓰지 않는다. 만드는 동안은 브라우저 미리보기로 보고, 아래는 **실제 휴대폰에서만** 믿는다: 뒤로 가기, 누르는 범위(`hitSlop`), 아래로 당기기, 키보드, 상태 줄, 스크롤, 글꼴의 굵기, `Alert`. 휴대폰에서 볼 목록은 `docs/phone-check.md` 다. 만들다 더 찾으면 거기에 줄을 더한다.

안드로이드 휴대폰이 없으면 `pnpm iphone` 으로 아이폰에서 먼저 본다. 준비와 볼 수 없는 것은 `docs/phone-check.md` 의 '아이폰으로 볼 때' 에 있다. Expo Go 에는 앱의 글꼴이 들어 있지 않아 `expo-go/RootProviders.tsx` 가 글꼴을 올린 뒤에 그린다. `EXPO_GO=1` 일 때만 앱의 뿌리와 바뀌고 출시하는 번들에는 들어가지 않는다. Expo Go 에 없는 네이티브 라이브러리를 더하면 이 길은 막힌다.

화면의 기준은 앱 시안이다. 안드로이드는 `design-mockups/project/App<화면>.dc.html`, iOS 는 `App<화면>Ios.dc.html` 이고 따로 관리한다. 코드는 함께 쓰고, 달라지는 자리는 `Platform.OS` 로 가른다.

- 갤러리의 주소: `/` 는 모든 부품, `/<부품>` 은 하나, `/screen/<이름>` 은 화면 틀이다. `test:parts` 는 견본과 시안을 나란히 찍어 `test-results/parts/<부품>.png` 에 남긴다. 다음 Playwright 시험이 지운다.
- 글자를 키운 기기는 미리보기와 갤러리를 여는 주소에 `?font-scale=1.3` 을 붙여 본다. 폭 360 에서 함께 본다.

## 층

| 자리(`src/`) | 무엇 | 부를 수 있는 것 |
|---|---|---|
| `app/` | 경로(Expo Router). 화면을 내보내기만 한다 | 아래 모두, `@/lib` · `@/domains` |
| `screens/<화면>/` | 화면마다의 부품과 표시 계산 | features · ds · queries · platform · `@/lib` · `@/domains` · `@/features` |
| `features/` | 둘 이상의 화면이 쓰는 UI. 화면 틀은 `features/screen/` 이다 | ds · queries · platform · `@/lib` · `@/domains` · `@/features` |
| `ds/` | 디자인 값과 props 만으로 그리는 부품 | ds · `@/lib` |
| `queries/` | 모바일 앱만 쓰는 쿼리. React 와 기기를 모른다 | `@/lib` · `@/domains` |
| `platform/` | 환경 값, 조회 설정, 앱 상태 · 연결 상태, 바깥 링크, 기기에 남기는 값 · 복사 | `@/lib` |

- 화면끼리 · 기능끼리 부르지 않는다. 자기 폴더는 `./`, 나머지는 `~/`. `../` 는 테스트에서만 쓴다.
- 검사: `eslint/boundaries.mjs`.

## 부품

UI 라이브러리 없이 직접 만든다. 까닭은 [결정 기록](../docs/superdomain/adr/2026-12-28-mobile-own-parts-root-overlay.md)에 있다.

- 색과 글자는 `src/ds/tokens.ts` 의 이름으로만 쓴다. 없으면 `scripts/sync-ds.mjs` 에 원본의 자리를 더한다. 간격과 크기는 토큰이 있으면 토큰을, 없으면 시안의 숫자를 쓴다. 토큰 · `.webp` · 글꼴은 스크립트로만 만든다.
- 글자는 `~/ds/Text` 와 `~/ds/GameText`, 입력은 `~/ds/SearchField` 와 `~/ds/TextArea` 로만 그린다. 기기의 자동 확대는 끄고 앱이 1 ~ 1.3 배를 곱한다. 글자를 담는 폭과 높이도 `useFontScale()` 로 셈한다.
- 누르는 범위는 안드로이드 48 · iOS 44 이상이다. 보이는 크기는 두고 `hitSlop` 으로 넓힌다(`~/ds/touch`).
- `hitSlop` 이 듣지 않는 자리: 자르는 부모(`overflow: hidden` · 스크롤) 안에서는 부모를, 안드로이드의 입력 칸은 칸을 키운다. 헤더 밑에 붙는 줄은 위가 덮이므로 아래로 다 넓힌다. 표의 머리칸은 첫 줄이 아래도 덮으므로 `headSlop` 으로 위아래를 모두 넓힌다.
- 안드로이드는 자리만 잡는 `View` 를 만들지 않는다. 역할 · 이름 · `aria-hidden` 을 주거나 자리를 재는 `View`, 이름과 값을 위아래로 두고 옆으로 늘어놓는 칸에는 `collapsable={false}` 를 붙인다. 미리보기에서는 드러나지 않는다.
- `useSharedValue` 를 JS 에서 `set` 하고 곧바로 `get` 하지 않는다. 기기에서는 UI 가 받은 뒤에야 바뀌어 옛 값이 읽힌다. 바로 읽을 값은 `ref` 로도 든다. 미리보기에서는 드러나지 않는다.
- 접근성은 `role` 과 `aria-*` 로 적는다. RN 이 모르는 역할(`dialog` · `table` · `row` · `listbox` · `option` 등)은 조용히 사라지므로 쓰지 않는다. 스크롤되는 것(`FlatList` · `ScrollView`)에는 `role` 을 주지 않는다.
- 떠 있는 창은 앱 뿌리의 `OverlayRoot` 하나에 그린다(`~/ds/overlay`). `Modal` 을 쓰지 않는다. 주소가 바뀌면 닫힌다.
- 화면은 `~/features/screen` 의 `ScreenScroll`, `ScreenList`(긴 목록), `ScreenSections`(목차로 절을 옮겨 다니는 긴 화면)로 짓는다. 헤더 아래에 붙는 것은 `ScreenList` 의 `renderSticky` 와 `ScreenSections` 의 목차다. 내용 안과 붙은 사본으로 두 번 그려진다.
- `ScreenList` 의 `rowHeight` 는 줄 높이가 모두 같은 클럽 멤버와 랭킹, 순위형 이벤트에만 준다. 펼치는 줄이 있는 목록에는 주지 않는다.
- 내린 채 셀렉트를 바꿔 내용이 짧아지는 목록에는 `ScreenList` 의 `reachable` 을 준다. 없으면 스크롤이 위로 당겨져 누른 셀렉트가 달아난다.
- 부품을 더하거나 고치면 갤러리의 견본(`gallery/specimens/`)과 견줄 자리(`tests/parts/boards.ts`)를 함께 고친다. `pnpm test:parts` 가 통과해야 끝난 것이다.
- 앱이 쓰지 않는 부품과 props 를 갤러리에만 남기지 않는다. `pnpm knip` 은 갤러리가 부르는 것도 쓰는 것으로 보아 알려 주지 않는다.

## 조회와 이동

- 가려진 화면의 조회 · 타이머 · 폴링은 뿌리의 `activityEnabled={1}` 이 멈춘다. 화면에서 따로 멈추지 않는다. 그래서 효과는 화면으로 돌아올 때마다 다시 돈다. 한 번만 할 일은 `useRef` 로 기억한다.
- 프로필 · 클럽 · 브롤러 상세 · 브롤러 정보 문서 · 이벤트의 404 는 오류가 아니라 `null` 이라는 값이다. 한 키를 두 모양으로 쓰지 않는다. 공유 `playerQueries.detail` · `clubQueries.detail` · `brawlerQueries.detail` · `brawlerQueries.info` · `eventQueries.detail` 대신 `~/queries` 의 `playerProfile` · `clubProfile` · `brawlerDetail` · `brawlerInfo` · `eventDetail` 을 부른다.
- 이동은 `router.navigate(routes.…)` 다. 한 박자에 두 번 눌러도 한 장이다. 검색 화면에서 검색을 보낼 때만 `push`, 로고와 [홈으로]는 `dismissTo` 다.
- 앞 조건의 값을 새 값이 올 때까지 보이면서 그 조건을 화면에 적거나 주소 · 다른 조회에 싣는 곳은 값과 조건을 한 상태에 묶는다. `keepPreviousData` 로 값만 남기고 조건을 따로 읽으면, 답이 온 순간 조건을 또 바꿀 때 앞 값이 새 조건의 것으로 보인다. `useBrawlerStats` 가 본보기다.
- 당기기는 `client.invalidateQueries()` 다. 보이는 것은 바로, 안 보이는 탭과 앞 화면은 볼 때 다시 받는다.
- 웹의 `public/mobile/minimum-version.json` 보다 낮은 버전이면 뿌리가 화면들 대신 업데이트 안내를 그린다. 브라우저 미리보기는 묻지 않으므로 `tests/update.test.tsx` 와 갤러리의 `/screen/update` 로 본다.

## 웹과 함께 쓰는 코드

- `@/lib/*` 와 `@/domains/*` 는 `../imstargg-frontend/src` 의 파일이다. 고치면 웹도 바뀐다. 웹의 검사도 함께 돌린다.
- 별칭은 `tsconfig.json` 의 `paths` 한 곳에만 적는다. Metro 와 Jest 가 그것을 읽는다. `react` 의 두 줄은 순서와 `/index` 를 바꾸지 않는다(앞은 타입 검사, 뒤는 Metro · Jest 가 쓴다).
- 갈아 끼우는 파일은 둘이다: `@/lib/env` → `src/platform/env.ts`, `@/lib/http/rethrow` → `src/platform/rethrow.ts`.
- 웹의 `src/features` 에서는 웹의 `eslint/boundaries.mjs` 의 `SHARED_FEATURE_FILES` 에 적힌 파일만 쓴다. React 나 브라우저에 기대는 파일은 쓸 수 없다.
- 새 파일은 그 목록과 릴리즈 도구의 `.claude/skills/release-management/scripts/_config.py`(`DIRECT_PATH_MAP`)에 먼저 적고, `tsconfig.json` 의 `paths` 에 한 줄을 더한다. 목록 밖의 파일을 부르면 앱의 린트가, 두 목록이 다르면 웹의 구조 테스트가 실패한다.

## 테스트

- 단위 · 화면 테스트는 대상 옆 `*.test.ts(x)`. `src/app` 의 테스트만 `tests/` 에 둔다. Expo Router 가 `src/app` 의 파일을 모두 경로로 읽어 번들에 넣기 때문이고, 린트가 막는다.
- `tests/` 에는 준비 파일, `src/app` 의 테스트, E2E, 부품 견주기를 둔다.
- 네트워크 경계(`fetch`)만 `tests/setup/api.ts` 의 `mockApi` 로 막는다. 화면은 `tests/setup/render.tsx` 의 `renderScreen` 으로 그린다(`await` 한다).
- 픽스처는 웹의 것을 `@fixtures/*` 로 읽는다.
- 이동까지 보는 시험은 `tests/setup/router.tsx` 의 `openAt` 을 쓴다. 안의 `renderRouter` 가 가짜 시계를 켜므로 `setTimeout` 으로 기다리면 시간 초과다. 켜진 시계는 같은 파일의 다음 시험에도 남아 `renderScreen` 의 시험과 섞지 않는다.
- E2E 는 `tests/support/e2e.ts` 의 `test` · `expect` 로 쓴다. 바깥 요청을 막고 그림을 저장소의 것으로 답한다. 갱신을 요청하는 시험은 픽스처 API 의 상태를 바꾸므로 종류마다 한 파일(플레이어 `journey.spec.ts`, 클럽 `club.spec.ts`)에만 둔다.
- 최근 검색과 보내지 않은 의견은 모듈의 메모리에 있어 같은 파일의 다음 시험에 남는다. 쓰는 화면의 시험은 `clearRecents()` · `clearUnsent()` 로 시작한다.
- 표의 줄은 읽는 이름으로 찾는다. 칸은 `includeHiddenElements` 를 준다.
- Jest 의 기기는 iOS 다. 기기마다 다른 값은 `Platform.OS` 로 가르고, 안드로이드는 `jest.replaceProperty(Platform, "OS", "android")` 로 본다. `Platform.select` 와 `.ios.tsx` 는 늘 iOS 의 것이 읽힌다.
- 파일을 읽을 때 정해지는 값(`TOUCH_MIN`)은 `jest.isolateModules` 안에서 `Platform` 부터 바꾸고 다시 `require` 한다. `jest.resetModules()` 는 뒤의 시험에 React 를 두 벌 남긴다.
- Reanimated 로 움직인 값은 `toHaveStyle` 로 보면 늘 처음 값이다. 가짜 시계를 보낸 뒤 `props.jestAnimatedStyle.value` 로 읽는다.
- Jest 는 그림을 받지 않는다. 종류에 `ExpoImage` 가 든 요소로 찾고, 받은 것과 실패는 `fireEvent(…, "load" | "error")` 로 알린다. `test:parts` 는 CDN 의 그림을 `design-mockups/project/img` 의 파일로 낸다.

## 안드로이드 빌드

`android/` 는 커밋하지 않는다. AAB 를 만들 때마다 다시 만든다.

```bash
export JAVA_HOME=$HOME/.sdkman/candidates/java/17.0.15-tem ANDROID_HOME=$HOME/Library/Android/sdk
EXPO_PUBLIC_API_BASE_URL=https://api.imstargg.com pnpm prebuild:android
(cd android && EXPO_PUBLIC_API_BASE_URL=https://api.imstargg.com ./gradlew :app:bundleRelease)
node scripts/check-release.mjs   # 권한 · 버전 · API 주소 · 갤러리 · 소스맵과, AAB 가 이 번들로 모든 휴대폰에 맞게 만든 것인지 본다
```

환경 변수를 바꾸면 프리빌드부터 다시 한다. Gradle 은 바뀐 것을 모르고 앞의 번들을 그대로 쓴다.

받는 크기는 arm64 에서 15.9MB 다(2026-12-30). AAB 의 크기(72.1MB)가 아니라 bundletool 의 `get-size total --dimensions=ABI,SDK` 에서 `32-,arm64-v8a` 줄로 견준다. 1MB 넘게 늘면 무엇이 늘었는지 찾는다.

쓰지 않는 권한은 `app.json` 의 `blockedPermissions` 로 뺀다. `expo-network` 를 올리면 새 코드가 `ACCESS_WIFI_STATE` 를 쓰는지 다시 본다.

### 서명하고 남기기

올릴 때마다 한다. 스토어의 글과 올리는 차례는 [docs/store.md](docs/store.md) 에 있다. 업로드 키와 비밀번호는 사용자만 가진다. 서명은 시험 키로만 해 보았고 Play 에 올려 본 적은 아직 없다.

```bash
# AAB 와 JS 소스맵을 저장소 밖에 남긴다. 소스맵은 AAB 에 없고 다음 프리빌드가 지운다. 없으면 JS 오류의 자리를 풀 수 없다
KEEP=~/imstargg-release/1.0.0-1 && mkdir -p $KEEP   # 버전-versionCode
cp android/app/build/outputs/bundle/release/app-release.aab $KEEP/
gzip -c android/app/build/generated/sourcemaps/react/release/index.android.bundle.map > $KEEP/index.android.bundle.map.gz

# 사용자가 자기 터미널에서 한다. 디버그 열쇠의 서명을 벗기고 업로드 키로 서명한다. 비밀번호를 묻는다
zip -d $KEEP/app-release.aab 'META-INF/*'
$JAVA_HOME/bin/jarsigner -keystore ~/keys/imstargg-upload.jks $KEEP/app-release.aab upload
```

### 휴대폰에 깔기

휴대폰의 개발자 옵션에서 USB 디버깅을 켜고 선을 꽂아 '허용' 을 누른다. 지금은 릴리즈도 디버그 열쇠로 서명해 바로 깔린다. 아래 명령으로 휴대폰에 깔아 본 적은 아직 없다.

```bash
export PATH=$ANDROID_HOME/platform-tools:$PATH
adb devices   # 한 대가 device 로 보여야 한다. unauthorized 면 휴대폰에서 허용한다

# 릴리즈 APK + 운영 API: 속도와 움직임은 이것으로만 본다. 프리빌드는 위와 같다
(cd android && EXPO_PUBLIC_API_BASE_URL=https://api.imstargg.com ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a)
node scripts/check-bundle.mjs android/app/build/generated/assets
adb install -r android/app/build/outputs/apk/release/app-release.apk

# 디버그 빌드 + 픽스처 API: 갱신 · 없음 · 실패를 마음대로 볼 때. 릴리즈는 http 를 막아 쓸 수 없다
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:4020 pnpm prebuild:android
adb reverse tcp:4020 tcp:4020 && adb reverse tcp:8081 tcp:8081   # 선을 뽑으면 다시 한다
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:4020 node scripts/with-mock-api.mjs --port 4020 pnpm exec expo run:android --device

adb logcat -s ReactNativeJS AndroidRuntime   # 꺼지거나 멈춘 까닭
```

## 금지

- 저장소 루트에 `package.json` · `pnpm-workspace.yaml` · lockfile 을 만들지 않는다. 웹의 빌드가 루트를 작업 폴더로 잡는다.
- 저장소는 공개다. 서명 키와 `.env*` 를 커밋하지 않는다.
- 안드로이드에서만 되는 라이브러리를 쓰지 않는다.
