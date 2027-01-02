# 모바일 앱 디자인 값과 기본 부품(3단계) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 4단계부터 화면이 조립해 쓸 디자인 값 · 글꼴 · 그림 · 부품 · 화면 틀을 `imstargg-mobile` 에 만들고, 부품마다 같은 폭의 앱 시안과 견준다. 화면은 만들지 않는다.

**Architecture:** 색 · 글자 · 간격은 디자인 시스템에서 스크립트로 만든 `src/ds/tokens.ts` 하나만 쓴다. props 만으로 그리는 부품은 `src/ds`, 경로와 안전 영역을 아는 화면 틀은 `src/features/screen` 에 둔다. 떠 있는 창은 앱 뿌리에 그리는 바탕 하나 위에 모두 올린다. 부품은 앱 번들에 들어가지 않는 `gallery/` 에 상태마다 늘어놓고, 시안 보드와 자리 · 크기 · 색을 재어 견준다.

**Tech Stack:** Expo SDK 58.1.5 · React Native 0.88.2 · Reanimated 4.7.1 · Jest 30 + RNTL 14 · Playwright 1.59.1. 새 의존성은 셋: `expo-font ~58.0.12` · `react-native-svg 15.16.0` · `expo-image ~58.0.19`.

**Spec:** `docs/superpowers/specs/2026-12-27-mobile-app-design.md` 3 · 4 · 6 · 8절(이 계획은 9절의 3). 이슈 [#284](https://github.com/no-commit-today/imstargg-v2/issues/284). 모양의 기준은 앱 시안(`design-mockups/project/App*.dc.html`)과 결정 기록 89 ~ 96장이다.

**시험본:** 2026-12-28 에 사본에서 나눠 만들어 보고 한 앱에 합쳐, 타입 · 린트 · Jest · 웹과 안드로이드 번들 · 안드로이드 릴리즈 빌드를 통과시켰다. 코드는 이 워크트리의 `.superpowers/mobile-app/stage3-trial/` 에 있다(git 이 무시한다). 먼저 `challenge-fit/`(합친 것)을 보고, 없는 것은 갈래의 폴더에서 찾는다. 까닭과 잰 값은 `.superpowers/mobile-app/scout/stage3-*.md`, 부품마다의 치수와 상태는 `stage3-inventory.md` 3.1 · 3.2 · 3.4 의 표다. **시험본의 이름과 이 계획이 다르면 이 계획을 따른다**(시험본의 `TopBar` · `ScreenFrame` · `DsRoot` · `ds/components/` 는 쓰지 않는다).

## 정한 것

| 무엇 | 고른 것 | 까닭 · 비용 |
|---|---|---|
| 부품 | UI 라이브러리 없이 직접 만든다 | 시안의 부품이 정해져 있고 웹에서도 그렇게 했다. 비용은 접근성과 자리 계산을 우리가 지키는 것 |
| 떠 있는 창 | 앱 뿌리의 `OverlayRoot` 에 그린다 | RN `Modal` 은 안드로이드에서 창을 새로 만들고 크기를 다시 잡아 셀렉트가 바로 뜨지 않고, 닫지 않고 이동하면 다음 화면 위에 남고, 미리보기는 다른 구현을 그린다. 비용은 뒤로 가기와 읽기 초점을 우리가 처리하는 것. TalkBack 에서 막히면 이 바탕 안만 `Modal` 로 바꾼다 |
| 글자 배율 | RN 의 자동 확대를 끄고 앱이 1.3배까지 곱한다 | 안드로이드 14 의 확대는 곧은 비례가 아니라 표의 폭이 어긋난다. 비용은 1.3배보다 크게 쓰는 사람도 1.3배까지만 커지는 것 |
| 본문 글꼴 | 웹의 글꼴 파일에서 굵기 다섯의 TTF 를 만들어 빌드에 넣는다 | 글자 범위가 웹과 같다. 받는 크기가 게임 글꼴까지 여섯을 더해 1.34MB 늘어난다 |
| 그림 | `expo-image`. CDN 그림은 주마다 한 번 새로 받는다 | RN `Image` 는 초상 한 장을 평균 2.8MB 로 푼다. 운영은 같은 주소의 그림을 바꾸므로 기한이 없으면 옛 그림이 남는다 |
| 긴 목록 | Reanimated 의 `FlatList` | 가장 긴 목록이 200줄이라 다른 목록 라이브러리의 이득이 작다. 바꿔야 하면 `ScreenList` 한 파일이다 |
| 앱 크기 | arm64 휴대폰이 받는 크기 11.5MB → 15.0MB | 빌드해서 쟀다. 권한 · 최소 SDK 24 · 대상 36 은 그대로다 |

## Global Constraints

- 경로는 따로 적지 않으면 `imstargg-mobile/` 기준이다. 층은 `app → screens → features → ds`, 그 아래 `queries` · `platform` · 공유 코드다. `ds` 는 `@/lib` 와 자기 층만 부른다. **`expo-router` 와 쿼리를 부르지 않는다**: 이동은 `onPress` 로 받는다. `@/domains` 는 타입으로도 부르지 못하므로 희귀도 · 티어 · 모드의 타입은 토큰에서 낸다(Task 1).
- **근거의 자리.** 조사는 이 워크트리의 `.superpowers/mobile-app/scout/`, 시험본은 `.superpowers/mobile-app/stage3-trial/` 에 있다(git 이 무시한다). 이름이 다르면 이 계획을 따른다. 태스크마다 먼저 읽을 것:

  | Task | 읽을 것 |
  |---|---|
  | 1 | `stage3-values.md` 1 · 3 · 4 · 10절 |
  | 2 · 3 | `stage3-text.md`, 시험본 `text/` |
  | 4 | `stage3-art.md` 1 · 2 · 7절, 시험본 `challenge-fit/scripts/sync-art.mjs` |
  | 5 | `stage3-harness.md`(`boards.mjs` 의 전문이 여기 있다), 시험본 `challenge-fit/{gallery,tests/parts,tests/support}` |
  | 6 · 7 · 8 | `stage3-inventory.md` 3.1(치수 · 상태 · 역할)과 4절(놓인 면), `GameText` 는 `stage3-text.md` 5절, 움직임은 `stage3-challenge-critic.md` 3.7 |
  | 9 · 10 | `stage3-overlay.md`, `stage3-challenge-fit.md` 의 놓인 면 절 |
  | 11 | `stage3-inventory.md` 3.4, `stage3-scroll.md` 6절 |
  | 12 · 13 | `stage3-inventory.md` 3.2, `stage3-scroll.md` 1 ~ 4절, `stage3-challenge-critic.md` 3.1 · 3.2 |
- 색과 글자는 `src/ds/tokens.ts` 의 이름으로만 쓴다. `#hex` · `rgb()` · 색 이름 · 숫자 글자 크기를 적지 않는다. 간격과 크기는 토큰이 있으면 토큰을, 없으면 시안의 숫자를 쓴다.
- 글자는 `~/ds/Text` 와 `~/ds/GameText`, 입력은 `~/ds/SearchField` 로만 그린다. 글자가 1.3배여도 폭 360 에서 가로로 넘치지 않는다.
- 누르는 범위는 안드로이드 48 · iOS 44 이상이다. 보이는 크기는 시안 그대로 두고 `hitSlop` 으로 넓힌다. 자르는 부모(`overflow: hidden` · `scroll`) 안에서는 `hitSlop` 이 듣지 않으니 부모의 높이를 넓힌다.
- 접근성은 `role` 과 `aria-*` 로만 적는다(`accessibilityState` 를 섞지 않는다). RN 이 모르는 역할(`option` · `listbox` · `dialog` · `table` · `row` · `cell` · `listitem` · `group` · `tooltip` · `status` · `navigation`)은 쓰지 않는다. 그림뿐인 버튼에는 `aria-label` 을 붙인다.
- 하단 탭, 아래에서 올라오는 창, 다크 테마를 만들지 않는다. 화면에 설명 문장을 더하지 않는다. 화면이 아직 쓰지 않는 props 와 부품을 미리 만들지 않는다.
- 부품마다 시험(Jest)과 갤러리 견본을 함께 넣는다. 견본의 글과 값은 시안과 같게 둔다. `pnpm test:parts` 가 통과해야 부품이 끝난 것이다(Task 5 부터). 부품을 만드는 태스크는 모두 `gallery/specimens/` 와 `tests/parts/boards.ts` 도 고친다.
- knip 은 시험과 견본이 부르는 것을 쓰는 것으로 본다. 뒤 태스크에서 쓸 파일과 export 는 만든 태스크의 시험이나 견본에서 부른다. `knip.json` 에 예외를 넣지 않는다.
- Jest 의 기기는 iOS 다. 기기마다 다른 값은 `Platform.OS === "ios"` 로 가르고(`Platform.select` 와 `.ios.tsx` 는 시험에서 바꿀 수 없다), 안드로이드의 시험은 `jest.replaceProperty(Platform, "OS", "android")` 로 한다. 읽을 때 정해지는 상수는 `jest.resetModules()` 뒤 `Platform` 부터 바꾸고 다시 `require` 해서 본다.
- Reanimated 로 움직인 값은 `toHaveStyle` 로 보면 늘 처음 값이다. 가짜 시계를 보낸 뒤 `props.jestAnimatedStyle.value` 로 읽고, 움직이는 경우와 '움직임 줄이기' 를 한 파일에서 함께 본다.
- 의존성은 처음 쓰는 태스크에서 더한다. `npx expo install --check` 가 0건이다. 안드로이드에서만 되는 것은 쓰지 않는다.
- 새 이름은 `docs/superglossary/glossary.md` 를 따른다. 화면 맨 위 줄은 `Header`(헤더), '프레임 frame' 은 다른 뜻이라 화면 틀은 `ScreenShell` 이다. 이 앱을 가리키는 이름에 `app` 만 쓰지 않는다.
- 태스크마다 `pnpm typecheck && pnpm lint && pnpm knip && pnpm test:run` 과 `EXPO_PUBLIC_API_BASE_URL=https://core-api.test pnpm bundle` 이 통과한다. 웹 파일을 고치면 웹의 검사 넷도 돌린다.
- `android/` 를 커밋하지 않는다. `.env*` 는 읽지 않는다. 운영 API 를 부르지 않는다. 저장소는 공개다: 픽스처와 견본에 운영의 닉네임 · 태그를 넣지 않는다.
- 커밋은 검토를 통과한 뒤 조정자가 한다. 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. push 와 PR 은 하지 않는다(사용자, 2026-12-28: 출시할 화면을 모두 만든 뒤에 PR 하나).

## Review Focus

1. 폭 360 · 글자 1.3배: 숫자가 잘리지 않고, 두 글자 이름이 온전하고, 가로로 넘치지 않는다. → Task 3 · 11 · 14.
2. 키보드가 떠 있는 동안의 첫 누름: 결과 줄과 셀렉트가 한 번에 눌린다. → Task 9 · 10 · 12.
3. 화면 읽기 도구: 메뉴가 본문보다 먼저, 표의 줄은 한 문장으로, 창을 닫으면 연 버튼으로 돌아간다. → Task 9 · 11 · 12.
4. 안드로이드 뒤로 가기: 창 위의 창 → 창 → 앞 화면 → 홈 → 나가기. → Task 9 · 12.
5. 웹이나 디자인 시스템의 그림 · 글꼴 · 값이 바뀌었는데 앱이 옛것으로 남는다: CI 가 실패한다. → Task 1 · 2 · 4.

---

### Task 1: 디자인 값

**Files:** Create `scripts/sync-ds.mjs`, `src/ds/tokens.ts`(생성물), `src/ds/tokens.test.ts`. Modify `package.json`, `eslint.config.mjs`, `knip.json`, `.github/workflows/pr-test.yml`.

**Interfaces (Produces):** `tokens.ts` 의 `export const … as const`. 키는 디자인 시스템의 이름 그대로다(`colors["ink-2"]`).
- `colors`: `bundle.css` 에서 섞은 `victory-row` · `defeat-row` · `defeat-arc` · `map-chip` 도 넣는다(4 · 6단계가 쓴다). `surfaceColors`(`canvas | card | float | profile | header` 마다 `control-bg` 와 그 면에서 달라지는 색. `profile` 은 어두운 테마의 값), `tierColors`(`S · A · B · C → { bg, ink }`, `D → { line, ink }`), `rarityColors` → `{ bg, ink }`, `modeColors` → `{ bg, ink, card, pressed }`(모르는 모드는 `other`)
- `textStyles` → `{ fontSize, lineHeight, fontWeight, letterSpacing }`: `title-2` `title-section` `title-4` `body-compact` `body-compact-strong` `data` `data-strong` `caption` `label` `badge` `metric-md` `metric-xs` `tab` `tab-strong` `field` `mark` `data-mark` `prose` `rank-delta` `home-win-rate` `win-rate-diff` `tier` `badge-small` `badge-large` `game-name` `game-mode`. `tab` 부터는 토큰에 없어 `bundle.css` 의 부품 규칙에서 읽고 이름을 붙인 것이다
- `space`, `radius`, `sizes`(`tokens.json` 의 크기와 `bundle.css` 의 `topbar-h` · `card-head-h`), `shadows.float`(`boxShadow` 배열), `motion`(ms 와 `ease` 네 수)
- 부품이 내보내는 타입: `Rarity = keyof typeof rarityColors`(`BrawlerAvatar.tsx`), `Tier = keyof typeof tierColors`(`TierBadge.tsx`), `ModeKey = Exclude<keyof typeof modeColors, "other">`(`ModeTile.tsx`)

- [ ] **Step 1:** `pnpm ds:sync` 가 `design-system/project/tokens.json` 과 `components/bundle.css` 를 읽어 `tokens.ts` 를 쓰고, `--check` 는 다르면 종료 코드 1 로 끝난다. px 는 숫자, 자간은 크기 × em(소수 둘째 자리), `color-mix` 와 별칭은 만들 때 계산해 `#rrggbb(aa)` 로 낸다. 앱에 필요 없는 값은 스크립트의 `SKIP` 에 까닭과 함께 적는다(`touch-min` 은 안드로이드 48 과 달라 뺀다). `SKIP` 에 없는 새 값은 저절로 들어온다.
- [ ] **Step 2: 돌려 본다.** 원본의 색 하나, 선택자 하나, 생성물 한 글자를 각각 바꾸면 `--check` 가 실패하거나 까닭을 적고 멈춘다. 되돌린다. `tokens.test.ts`: "희귀도 · 티어 · 모드의 키가 웹의 `BRAWLER_RARITY_KEYS` · `STATS_TIERS` · `EVENT_MODE_KEYS` 와 같다"(시험은 `@/domains` 를 부를 수 있다).
- [ ] **Step 3: 린트.** `src/**` 의 시험이 아닌 파일에서 색 문자열(hex · `rgb(` · `hsl(` · `*Color` · `fill` · `stroke` 의 색 이름)과 `fontFamily` · `fontSize` · `fontWeight` · `lineHeight` · `letterSpacing` 의 값을 막는다. `src/ds/tokens.ts` 는 뺀다. 태그(`"#2PQ9L8YV"`) · `"transparent"` · `stroke: 3.2` · `padding: 14` 는 걸리지 않는다. 임시 파일로 걸리는 것과 지나는 것을 보고 지운다. 지금의 임시 홈 화면이 걸리면 토큰으로 고친다.
- [ ] **Step 4: CI.** `mobile` 필터에 `design-system/**`, `mobile-test` 의 설치 바로 뒤에 `pnpm ds:sync --check`.
- [ ] **Step 5:** 검사 → 커밋 `feat(mobile): 디자인 시스템에서 색 · 글자 · 간격을 만든다`

---

### Task 2: 글꼴

**Files:** Create `scripts/make_fonts.py`, `scripts/check-fonts.mjs`, `src/ds/fonts/{ImstarggSans-400,-500,-600,-700,-800}.ttf` · `KoBrawlGothic40.otf` · `gameAdvance.json` · `sources.json`(모두 생성물) · `OFL.txt`, `src/ds/fonts/loadFonts.ts`, `loadFonts.web.ts`. Modify `src/app/_layout.tsx`, `app.json`, `package.json`(`expo-font`), `knip.json`, `pr-test.yml`.

**Interfaces (Produces):** `loadFonts(): void`(휴대폰에서는 빈 함수, 미리보기에서는 같은 파일을 같은 이름으로 올린다). 글꼴 묶음 이름은 `ImstarggSans`(굵기 400 · 500 · 600 · 700 · 800)와 `KoBrawlGothic40`. `gameAdvance.json` 은 게임 글꼴의 글자마다 폭이다. `_layout.tsx` 가 `setUpQueryManagers()` 바로 뒤에서 `loadFonts()` 를 부른다(Task 3 뒤에도 남긴다). `knip.json` 의 `entry` 에는 `src/**/*.web.ts` 만 더한다. 글꼴 이름은 파일 위의 상수로 두고 쓴다(Task 1 의 린트에 걸리지 않게).

- [ ] **Step 1:** `uv run --with fonttools==4.60.1 --with brotli==1.1.0 python scripts/make_fonts.py` 가 웹의 `app/fonts/*.woff2` 에서 위 파일을 만든다. Pretendard 는 OFL 의 예약 이름 때문에 이름을 `ImstarggSans` 로 바꾸고 저작권 · 라이선스 글은 남긴다. `OFL.txt` 는 `https://raw.githubusercontent.com/orioncactus/pretendard/v1.3.9/LICENSE` 의 글 그대로다. `sources.json` 에 입력 두 파일의 sha256 을 적는다.
- [ ] **Step 2:** `node scripts/check-fonts.mjs` 가 지금 웹의 글꼴 해시를 `sources.json` 과 견줘 다르면 종료 코드 1 로 끝난다(파이썬 없이 돈다). 웹의 글꼴 사본을 바꿔 실패를 본다.
- [ ] **Step 3:** `app.json` 의 `expo-font` 플러그인에 안드로이드는 `"./src/ds/fonts/KoBrawlGothic40.otf"`(경로만)와 `ImstarggSans` 묶음(굵기 다섯), iOS 는 `["./src/ds/fonts"]` 를 적는다. `pnpm prebuild:android` 뒤 `android/app/src/main/res/font` 에 TTF 다섯과 `xml_imstargg_sans.xml`, `android/app/src/main/assets/fonts` 에 `KoBrawlGothic40.otf` 가 있다(react-native-svg 가 그 자리를 먼저 읽으므로 묶음으로 적지 않는다). 글꼴 경로를 틀리게 적으면 prebuild 가 실패한다(번들은 통과한다).
- [ ] **Step 4: CI.** `mobile` 필터에 `imstargg-frontend/app/fonts/**`, `mobile-test` 에 `node scripts/check-fonts.mjs` 와 번들 뒤의 `pnpm prebuild:android`(안드로이드 SDK 없이 된다).
- [ ] **Step 5:** 검사 → 커밋 `feat(mobile): 웹과 같은 글자 범위의 글꼴을 넣는다`

---

### Task 3: 글자와 앱의 뿌리

**Files:** Create `src/ds/{Surface,fontScale,Text}.tsx`(+test), `src/ds/deviceFontScale.ts`, `deviceFontScale.web.ts`, `src/features/root/RootProviders.tsx`(+test). Modify `src/app/_layout.tsx`, `tests/setup/render.tsx`, `src/screens/home/HomeScreen.tsx`(+test), `eslint/boundaries.mjs`, `app.config.js`, `knip.json`.

**Interfaces (Produces):**

```ts
// Surface.tsx — 놓인 면마다 달라지는 색을 아래로 전한다
export type ColorName = keyof typeof colors;
export type SurfaceName = "canvas" | "card" | "float" | "profile" | "header";
export function Surface(props: { name: SurfaceName; children: ReactNode }): ReactNode;
export const useColors: () => Readonly<Record<ColorName | "control-bg", string>>;
// fontScale.tsx
export const MAX_FONT_SCALE = 1.3;
export function FontScaleProvider(props: { children: ReactNode }): ReactNode;
export function useFontScale(): number; // 1 ~ 1.3
// Text.tsx
export type TextType = keyof typeof textStyles;
export function textStyle(type: TextType, scale: number): TextStyle;
export function Text(props: { type: TextType; color?: ColorName; ink?: string; align?: "center" | "right";
  lines?: number; fixed?: boolean; ref?: Ref<HostInstance>; style?: StyleProp<ViewStyle> } & …RN Text 의 나머지): ReactNode;
// RootProviders.tsx — SafeAreaProvider > QueryClientProvider > FontScaleProvider > 화면
export function RootProviders(props: { client: QueryClient; location: string; initialMetrics?: Metrics; children: ReactNode }): ReactNode;
```

- `Text`: `color` 는 이름을 `useColors()` 로 푼다. `ink` 는 티어 · 희귀도 · 모드의 글자색처럼 값을 받는다. `fixed` 는 배율을 곱하지 않는다(배지와 얼굴의 첫 글자). 모든 글자에 `allowFontScaling={false}` · `tabular-nums` · `writingDirection: "ltr"`.
- `location` 은 Task 9 의 `OverlayRoot` 가 쓴다. 지금은 `_layout.tsx` 가 `usePathname()` 을, 시험이 `"/"` 를 넘기기만 한다.
- 미리보기의 배율은 주소의 `?font-scale=1.3` 하나로만 흉내 낸다. `-webkit-text-size-adjust` 를 앱 쪽에 넣지 않는다(둘이 겹치면 1.69배가 된다).

- [ ] **Step 1: 테스트**
  - `Surface`: "`card` 안의 `control-bg` 는 `fill`, 밖은 `surface`", "`profile` 안의 `ink` 는 어두운 테마의 값", "밝은 면으로 다시 감싸면 밝은 값"
  - `fontScale`: "기기 배율 1.15 는 그대로, 2 는 1.3 에서 멈춘다", "Provider 가 없으면 1"
  - `Text`: "크기 · 줄 높이 · 자간에 배율을 곱한다", "`fixed` 는 곱하지 않는다", "`lines` 는 줄 수와 말줄임을 준다"
  - `RootProviders`: "감싼 화면에 배율이 닿는다"(창 안의 배율은 Task 9 의 시험이 본다)
- [ ] **Step 2:** 구현한다. `_layout.tsx` · `renderScreen` 이 `RootProviders` 를 함께 쓴다. `renderScreen` 의 기본 화면은 412 × 915, 위 40 · 아래 24. 상태 줄 글자는 늘 밝다(`light-content`), `Stack` 의 바탕은 `canvas`.
- [ ] **Step 3: 린트.** `ds` 밖에서 `react-native` 의 `Text` · `TextInput` 을 부르면 오류("글자는 ~/ds/Text 로 그립니다"). 임시 홈 화면을 고친다.
- [ ] **Step 4:** `app.config.js` 에서 `withAndroidManifest` 로 `android:supportsRtl` 을 `false` 로 바꾼다. 아랍어 · 히브리어 기기에서 화면이 좌우로 뒤집히는 것을 막는다. prebuild 결과의 매니페스트에서 확인한다.
- [ ] **Step 5:** 검사 → 커밋 `feat(mobile): 글자와 놓인 면의 색을 한곳에서 정한다`

---

### Task 4: 그림

**Files:** Create `scripts/sync-art.mjs`, `assets/game/**` · `assets/ultra_wave.webp` · `src/ds/gameArt.ts` · `src/ds/icons.ts`(생성물), `src/ds/{Icon,GameImage,BrawlerAvatar,UltraWave}.tsx`, `src/ds/gameArt.test.ts`, `src/ds/{Icon,GameImage,BrawlerAvatar}.test.tsx`, `assets/ultra_wave.sha256`. Modify `package.json`(`expo-image` · `react-native-svg`), `design-system/tools/ultra_wave.py`, `pr-test.yml`.

**Interfaces (Produces):**

```ts
export type IconName = keyof typeof ICONS;
export function Icon(props: { name: IconName; color: string; size?: 12 | 14 | 16 | 20; filled?: boolean }): ReactNode; // 늘 꾸밈(읽지 않는다)
export type GameArtPath = keyof typeof GAME_ART; // "/assets/…"
export function GameImage(props: { src: string | null | undefined; alt?: string; style?: StyleProp<ImageStyle>; onLoad?: () => void; onError?: () => void }): ReactNode;
export function BrawlerAvatar(props: { name: string; imageUrl: string | null | undefined; size?: 24 | 32 | 64 | "fill"; decorative?: boolean }
  & ({ type?: "portrait"; rarity: Rarity | null } | { type: "pin" | "player" | "club"; rarity?: never })): ReactNode;
```

- `pnpm art:sync` 는 적어 둔 목록만 웹의 `public/assets` 와 `design-mockups/project/img`(웹에 없는 상태 그림 둘)에서 들여오고 경로 → `require` 표를 만든다. `design-system/icons` 의 고른 이름으로 `icons.ts` 를 만든다. `--check` 는 다르거나 남는 파일이 있으면 종료 코드 1. **안드로이드 자원 이름이 겹치면서 내용이 다르면 멈춘다**(폴더의 `/` 가 `_` 로 바뀐다. `ranked_mythic_1.png` 와 `ranked/mythic_1.png` 가 지금 겹치고 내용이 같다). 랭크 그림은 Brawlify 의 MIT 라 `ranked/LICENSE` 도 함께 들여와 견준다(`GAME_ART` 에는 넣지 않는다). `icons.ts` 의 머리에 `lucide (ISC)` 를 적는다. 울트라 물결은 `ultra_wave.py` 가 `design-system/css/BrawlerAvatar.css` 의 `--ultra-wave` 값의 sha256 을 `assets/ultra_wave.sha256` 에 적고, `--check` 가 지금 값과 견준다(파이썬 없이 CI 에서 돈다).
- `GameImage`: 부품은 모두 `src` 하나로 받는다. `/assets/` 로 시작하면 `GAME_ART`, 아니면 주소다. `contentFit="contain"` · `cachePolicy="memory-disk"` · `recyclingKey` 를 안에서 정하고, 주소 그림의 `cacheKey` 에 주 번호를 붙인다.
- `BrawlerAvatar`: 초상의 폭은 높이 × 1000/617 을 반올림한 39 · 52 · 104. 테두리 1px 은 칸이 아니라 그림 아래에 깐 한 겹에 준다(칸에 주면 그림이 30 × 30 이 된다). 받지 못하면 첫 글자, 클럽은 정한 클럽 그림.

- [ ] **Step 1: 테스트**
  - `gameArt`: "역할 · 랭크 · 트로피 배지 · 티어 구간의 공유 함수가 돌려주는 경로가 모두 표에 있다"(함수를 모든 값으로 부른다)
  - `Icon`: "이름마다 path 를 그리고 읽히지 않는다"
  - `GameImage`: "`src` 가 null 이면 그리지 않는다", "주소가 바뀌면 `recyclingKey` 가 바뀐다", "같은 주의 `cacheKey` 는 같고 다음 주는 다르다"
  - `BrawlerAvatar`: "그림이 없거나 실패하면 첫 글자", "다시 받으면 첫 글자가 사라진다", "주소가 바뀌면 실패를 잊는다", "`decorative` 면 읽지 않고, 아니면 이름으로 읽는다", "울트라는 물결을 깐다"
- [ ] **Step 2:** 구현한다. `ultra_wave.py` 는 `if __name__ == "__main__":` 안에서만 돌고, 앱의 물결 그림도 만들고 `--check` 로 견준다. 물결은 '움직임 줄이기' 면 멈춘다. 웹의 그림 하나, 아이콘 하나, 물결의 원본을 각각 바꿔 `pnpm art:sync --check` 가 실패하는 것을 보고 되돌린다.
- [ ] **Step 3: CI.** `mobile` 필터에 `imstargg-frontend/public/assets/**` · `design-mockups/project/img/**`, `mobile-test` 에 `pnpm art:sync --check`.
- [ ] **Step 4:** 검사 → 커밋 `feat(mobile): 게임 그림과 아이콘을 그리는 부품을 만든다`

---

### Task 5: 갤러리와 시안 견주기

**Files:** Create `design-mockups/tools/boards.mjs`(+`boards.test.mjs`), `gallery/app/{_layout,index,[part]}.tsx`, `gallery/app/screen/[name].tsx`, `gallery/Gallery.tsx`, `gallery/specimens/{index,screens}.tsx`(+`specimens.test.tsx`), `tests/parts/{boards,measure,compare}.ts` · `parts.spec.ts`, `tests/support/layout.ts`, `playwright.parts.config.ts`, `scripts/check-bundle.mjs`. Modify `app.config.js`, `package.json`(명령, `jest.testPathIgnorePatterns` 에 `<rootDir>/tests/parts/`), `knip.json`, `eslint.config.mjs` 와 `.gitignore`(`dist-gallery`), `AGENTS.md`.

**Interfaces (Produces):**

```ts
// design-mockups/tools/boards.mjs (Node 내장만)
export function renderBoard(name: string, props?: object): string;
export function serveBoards(port: number): Promise<http.Server>; // /AppMeta.dc.html?open=role
// gallery/specimens/index.tsx
export const SPECIMENS: Record<string, Record<string, ReactNode>>; // 부품 → 상태 → 견본. 화면의 testID 는 "<부품>/<상태>"
// gallery/specimens/screens.tsx — 여백 없이 화면 전체에 하나만 놓는 견본. 주소 /screen/<이름>, testID 는 "screen/<이름>"
export const SCREENS: Record<string, ReactNode>;
// tests/parts/boards.ts — 값에는 까닭을 적는다
export type Skip = Partial<Record<"box" | "color" | "weight" | "fills" | "marks", string>>;
export type Place = { board: string; at: string; press?: string; find?: string; skip?: Skip } | { none: string };
export const PLACES: Record<string, Place>;
// tests/support/layout.ts — 4단계부터 화면 E2E 도 쓴다
export function overflowing(): string[];
export function touchTargets(): { name: string; width: number; height: number }[];
```

- `GALLERY=1` 이면 `app.config.js` 가 `expo-router` 의 `root` 를 `./gallery/app` 으로 바꾼다. 갤러리의 뿌리도 `loadFonts()` 와 `RootProviders` 를 쓴다.
- `pnpm gallery`(8091), `pnpm test:parts`(갤러리 3201 · 보드 3202, 로컬에서만). 견본마다 자리 · 크기는 0.5px, 색 · 글자 크기 · 굵기 · 글은 같아야 한다. 둥근 끝은 높이의 반으로 잘라 견준다. 부품마다 나란히 찍은 그림을 `test-results/parts/<부품>.png` 에 남긴다.
- 폭 360 · 412 와 배율 1 · 1.3 에서 `overflowing()` 이 0건, `touchTargets()` 가 모두 48 이상이다. `overflowing()` 은 `aria-hidden` 안도 본다(표의 칸이 그렇다). 화면 밖으로 치운 것만 뺀다. 받아들인 말줄임은 부품이 아니라 글로 적는다(예: 브롤러 목록의 `엘 프리모`). 두 글자 이름은 적지 않는다. `touchTargets()` 는 부품마다 `/<부품>` 을 열고 화면 높이를 내용보다 크게 늘려 잰다. 누르는 것이 없는 부품은 표로 적고, 표에 없는 부품에서 하나도 못 찾으면 실패한다.
- 떠 있는 창의 견본은 닫힌 채 여는 버튼만 놓는다(연 채로 두면 갤러리 전체를 덮는다). `press` 가 있으면 견본 안에서 그 이름을 누른 뒤 화면 전체에서 `testID` 가 `find` 인 것을 잰다. 견주기 · 넘침 · 누르는 범위 · 찍기가 모두 연 채로 돈다.
- 상태 줄 40 · 아래 24 는 CDP `Emulation.setSafeAreaInsetsOverride` 로 준다. 화면마다 CDP 세션을 하나만 열어 함께 쓴다(하나 더 열면 0 으로 돌아간다).
- CDN 그림은 `page.route` 로 저장소의 그림을 내준다.

- [ ] **Step 1:** 도구를 만들고 첫 견본으로 `Text`(글자 묶음마다) · `Icon` · `BrawlerAvatar` 를 넣어 `pnpm test:parts` 가 통과한다.
- [ ] **Step 2: 검사가 정말 잡는지 본다.** 견본의 글자를 1px 키우기, 색 이름 바꾸기, 칸을 좁혀 넘치게 하기가 각각 실패한다. 누르는 범위는 임시 `Pressable`(48 × 48 은 통과, 40 × 40 은 실패)로 본다. 되돌린다.
- [ ] **Step 3: 번들에 갤러리가 없다.** `scripts/check-bundle.mjs <폴더>` 는 `.js` · `.hbc` · `.bundle` 에서 갤러리 뿌리의 `testID`(`parts-gallery`)를 찾으면 종료 코드 1. `pnpm bundle` 끝에 붙이고, `AGENTS.md` 의 안드로이드 빌드 절에 `node scripts/check-bundle.mjs android/app/build/generated/assets` 와 '환경 변수를 바꾸면 프리빌드부터 다시 한다' 를 적는다. `GALLERY=1` 로 만든 번들에서 실패를 본다.
- [ ] **Step 4:** 검사 → 커밋 `test(mobile): 부품을 늘어놓고 앱 시안과 견준다`

---

### Task 6: 작은 표시

**Files:** Create `src/ds/{TierBadge,Delta,Chip,ModeTile,GameText}.tsx`(+test), `src/ds/gameTextWidth.ts`(+test).

**Interfaces (Produces):**

```ts
export function TierBadge(props: { tier: Tier | null | undefined; size?: 20 | 24 } | { rank: 1 | 2 | 3 }): ReactNode; // rank 는 26
export function Delta(props: { value: number | null }): ReactNode; // 트로피 변동: +8 · −6 · 0
export function Chip(props: { children: string; image?: string | null }): ReactNode;
export function ModeTile(props: { mode: ModeKey | null; iconUrl?: string | null; name?: string }): ReactNode;
export function GameText(props: { size: "name" | "band"; children: string }): ReactNode; // 외곽선 글자. 브롤러 머리의 이름과 모드 띠만 쓴다
export function gameTextWidth(value: string): number; // 글자 크기 1 일 때
export function fitGameText(value: string, max: number): string;
```

- [ ] **Step 1: 테스트** "없는 티어는 그리지 않는다", "티어 S 로 읽힌다", "빼기 글자는 U+2212", "0 은 `0`, null 은 그리지 않는다", "모르는 모드는 `other` 의 색", "`GameText` 는 한 번만 읽힌다", "넘치는 이름은 말줄임하고 들어가는 이름은 그대로다"
- [ ] **Step 2:** 만들고 견본을 시안과 견준다(TierBadge 는 AppMeta · AppRanking, Delta 는 AppPlayer, GameText 는 AppBrawler · AppMaps). `GameText` 는 SVG 로 그려 짜임이 다르므로 `skip` 다섯을 모두 적고 글 · 자리 · 크기만 견준다. 외곽선은 나란히 찍은 그림으로 본다.
- [ ] **Step 3:** 검사 → 커밋 `feat(mobile): 티어 · 변동 · 모드를 보이는 부품을 만든다`

---

### Task 7: 누르는 것

**Files:** Create `src/ds/{touch.ts,motion.tsx,Button.tsx,choices.tsx,Tabs.tsx}`(+test). Modify `package.json`(`jest.resolver` 를 `react-native-reanimated/jest/resolver` 로).

**Interfaces (Produces):**

```ts
export const TOUCH_MIN: number; // 안드로이드 48, iOS 44
export function touchSlop(size: { width?: number; height: number }): Insets | undefined;
// motion.tsx — Reanimated. '움직임 줄이기' 면 누름 · 회전 · 이동을 끈다(켜진 채 바뀌어도 따른다)
export function PressScale(…): ReactNode;                       // 누르는 동안 0.97, 100ms
export function Turn(props: { on: boolean; children: ReactNode }): ReactNode;  // 반 바퀴, 150ms
export function Spin(props: { children: ReactNode }): ReactNode;               // 1초에 한 바퀴
export function Reveal(props: { children: ReactNode }): ReactNode;             // 위에서 4 내려온다, 180ms
export function useDelayed(on: boolean, ms: number): boolean;                  // 덩어리 300, 대기 표시 150
export function Button(props: { variant: "primary" | "secondary" | "text"; children: string; onPress: () => void; icon?: IconName; busy?: boolean; disabled?: boolean; role?: "button" | "link" }): ReactNode;
export function IconButton(props: { icon: IconName; label: string; onPress: () => void; iconSize?: 16 | 20 }): ReactNode;
export type ChoiceOption<V extends string> = { value: V; label: string };
export function SegmentedControl<V extends string>(props: { label: string; value: V; options: readonly ChoiceOption<V>[]; onValueChange: (value: V) => void; fill?: boolean }): ReactNode;
export function FilterChips<V extends string>(props: { label: string; value: V | ""; options: readonly ChoiceOption<V>[]; onValueChange: (value: V) => void }): ReactNode;
export function Tabs<K extends string>(props: { label: string; items: readonly { key: K; label: string; count?: string }[]; current: K; onPress: (key: K) => void; layout?: "even" | "start" }): ReactNode;
```

- [ ] **Step 1: 테스트** "`busy` 면 눌러도 부르지 않고 진행 중으로 읽힌다", "고른 칸을 다시 누르면 부르지 않는다", "탭의 덧붙임이 이름에 읽힌다", "움직임 줄이기면 줄어들지 않는다", "대기 표시는 150ms 전에 보이지 않는다", "`touchSlop({ height: 44 })` 은 안드로이드에서 위아래 2", "`Reveal` 은 내용을 그리고, 움직임 줄이기면 바로 제자리다"
- [ ] **Step 2:** 만들고 견본을 시안과 견준다. 굵어져도 탭의 폭이 그대로다. 놓인 면(`canvas` · `card` · `float`)마다 보조 버튼의 견본을 둔다.
- [ ] **Step 3:** 검사 → 커밋 `feat(mobile): 버튼과 고르는 부품을 만든다`

---

### Task 8: 입력과 담는 것

**Files:** Create `src/ds/{SearchField,Card,Skeleton,StateView}.tsx`(+test).

**Interfaces (Produces):**

```ts
export function SearchField(props: { label: string; placeholder: string; value: string; onValueChange: (value: string) => void; onSubmit?: (value: string) => void; clearable?: boolean; plain?: boolean; ref?: Ref<HostInstance> }): ReactNode;
export function Card(props: { title?: string; titleAfter?: ReactNode; action?: ReactNode; flush?: boolean; children: ReactNode }): ReactNode;
export function FoldCard(props: { title: string; children: ReactNode }): ReactNode;
export function Skeleton(props: { shape?: "line" | "portrait" | "avatar"; width?: DimensionValue; height?: number; corner?: keyof typeof radius }): ReactNode;
export function StateView(props: { type: "error" | "empty" | "no-result" | "insufficient" | "preparing" | "unsupported" | "offline"; message: string; action?: ReactNode }): ReactNode;
export function PageState(props: { type: "error" | "offline" | "update" | "not-found" | "no-record" | "load-failed" | "missing"; title: string; tag?: string; status?: string; actions?: ReactNode; children?: ReactNode }): ReactNode;
```

- `SearchField`: 배율은 앱의 것(`allowFontScaling={false}` + `textStyle("field", scale)`), `padding: 0`, `autoCorrect={false}` · `autoCapitalize="none"` · `autoComplete="off"` · `enterKeyHint="search"`, 안내 글과 커서의 색을 준다. `plain` 은 홈의 흰 상자 안처럼 자기 바탕이 없는 모양이다.
- 상태의 그림은 `satisfies Record<…, GameArtPath>` 로 적어 빠지면 타입이 막는다. `Card` 는 자기 내용을 `Surface name="card"` 로 감싸고, `title` 이 없으면 머리를 그리지 않고 몸통의 위 여백이 16 이 된다. `Skeleton` 의 모서리는 `line` 4, 나머지 6 이 기본이고 셀렉트 · 버튼 자리는 12, 도넛은 `pill` 이다.

- [ ] **Step 1: 테스트** "지우면 빈 값이 되고 초점이 남는다", "엔터로 보낸다", "글자 배율이 1.3 에서 멈춘다", "제목이 없으면 머리가 없다", "접으면 몸통이 없고 펼침 상태가 읽힌다", "덩어리는 300ms 전에 자리만 있고 높이에 배율을 곱한다", "상태 문구가 `aria-live` 다"
- [ ] **Step 2:** 만들고 견본을 시안과 견준다(AppSearch · AppBrawler · AppLoadingPlayer · AppError · AppOffline · AppPlayerNotFound · 카드 안의 `StateView` 는 AppOfflineHome).
- [ ] **Step 3:** 검사 → 커밋 `feat(mobile): 카드 · 검색 칸 · 상태 부품을 만든다`

---

### Task 9: 떠 있는 창의 바탕과 대화상자

**Files:** Create `src/ds/overlay/{place.ts,OverlayRoot.tsx,Overlay.tsx,AnchoredOverlay.tsx}`(+test), `src/ds/Dialog.tsx`(+test), `tests/setup/layout.js`. Modify `src/features/root/RootProviders.tsx`(가장 안쪽에 `OverlayRoot`), `tests/setup/render.tsx`, `package.json`(`setupFilesAfterEnv` · `clearMocks`).

**Interfaces (Produces):**

```ts
export type Box = { x: number; y: number; width: number; height: number };
export type Anchor = { box: Box; area: { width: number; height: number } };
export function placeVertically(anchor: Anchor, insets: { top: number; bottom: number }, height: number): { style: { top: number } | { bottom: number }; room: number };
export function placeHorizontally(anchor: Anchor, width: number): { atEnd: boolean; offset: number };
export function OverlayRoot(props: { location: string; children: ReactNode }): ReactNode;
export function useOverlayRoot(): { put(entry: …): void; remove(id: …): void; measure(target: HostInstance): Anchor };
// 그리는 동안 열려 있다: {open ? <Dialog … /> : null}
export function Overlay(props: { onClose: () => void; opener: RefObject<HostInstance | null>; start?: RefObject<HostInstance | null>; scrim?: boolean; children: ReactNode }): ReactNode;
export function AnchoredOverlay(props: { anchor: Anchor; width: number; height: number; onClose: () => void; opener: …; start?: …; children: (room: number) => ReactNode }): ReactNode;
export function Dialog(props: { title: string; onClose: () => void; opener: RefObject<HostInstance | null>; table?: boolean; children: ReactNode }): ReactNode;
```

- 아래 4 에 두고, 다 들지 않으며 위가 더 넓으면 위에 둔다. 화면 끝에서 16 을 띄운다. 폭이 끝을 넘으면 오른쪽에 맞춘다.
- 창의 내용은 `Surface name="float"` 로 감싼다. 창 안에서 쓰는 색은 창 안쪽의 부품이 `useColors()` 로 다시 받는다(부른 자리의 어두운 머리 색이 새지 않게).
- 열려 있는 동안 뒤 화면과 아래 창에 `aria-hidden`. 열면 `start`(없으면 제목)로, 닫으면 `opener` 로 읽기 초점을 보낸다. 앱을 감싼 뷰에 `collapsable={false}`.
- 창이 열리면 `Keyboard.dismiss()` 를 부른다. 안드로이드의 창은 키보드가 떠도 줄지 않아 목록이 키보드 뒤에 깔린다.
- 대화상자는 폭 448(`table` 이면 640)까지, 좌우 16, 위아래는 둘 다 `max(insets.top, insets.bottom) + 16`(화면 한가운데에 선다). 본문만 밀리고 `keyboardShouldPersistTaps="handled"`. `table` 이면 본문을 밀지 않고 좌우 여백 없이(아래 8) 그대로 둔다: 안의 `TableHead` 는 남고 그 아래의 목록이 스스로 민다. 창은 내용이 짧으면 줄고 길면 화면 안에서 멈춘다.
- `Dialog` 의 상자에 `testID="dialog"`, 머리에 `"dialog-head"`, `AnchoredOverlay` 의 상자에 `"float"`.

- [ ] **Step 1: 테스트** "아래가 모자라면 위로", "어느 쪽에도 다 들지 않으면 넓은 쪽의 `room`", "오른쪽 끝에서는 오른쪽에 맞춘다" / "막 · 닫기 · 뒤로 가기 셋으로 닫힌다", "뒤로 가기는 위의 창부터 닫고, 창이 없으면 받지 않는다", "이동하면 열린 창이 모두 닫힌다", "열린 동안 뒤의 버튼은 읽히지 않는다", "어두운 머리에서 연 창의 글자는 밝은 면의 색이다", "배율 1.3 이 창 안에도 닿는다", "열면 제목으로, 닫으면 연 버튼으로 읽기 초점을 보낸다", "창 위에 창을 열면 위의 것만 읽히고, 닫으면 아래 창이 다시 읽힌다", "본문의 스크롤은 `keyboardShouldPersistTaps` 가 `handled` 이고, 창을 열면 `Keyboard.dismiss` 를 부른다", "`AnchoredOverlay` 는 내용을 뿌리에 그리고 `room` 을 넘긴다"
- [ ] **Step 2:** 만들고 AppMatchups 와 AppTagGuide 의 창 머리(`.isg-dialog__head`)와 견준다. 창의 폭(412 에서 380) · 모서리 16 · 화면 끝과의 사이 16 은 `parts.spec.ts` 의 시험 하나로 잰다. 표가 든 창 전체는 Task 11 에서 견준다.
- [ ] **Step 3:** 검사 → 커밋 `feat(mobile): 떠 있는 창의 바탕과 대화상자를 만든다`

---

### Task 10: 셀렉트 · 거르기 줄 · 지표 설명

**Files:** Create `src/ds/{selectList.ts,Select.tsx,FilterBar.tsx,MetricDescription.tsx}`(+test).

**Interfaces (Produces):**

```ts
export function listHeight(count: number, row: number, room?: number): number;
export function firstRow(selected: number, count: number, row: number, height: number): number;
export type SelectOption<V extends string> = { value: V; label: string; image?: string | null };
export function Select<V extends string>(props: { label: string; value: V; options: readonly SelectOption<V>[]; onValueChange: (value: V) => void; size?: "bar" | "field" }): ReactNode;
export function FilterBar(props: { children: ReactNode }): ReactNode;
export function MetricDescription(props: { metric: string; text: string }): ReactNode;
```

- 목록의 줄은 안드로이드 48 · iOS 44. 여덟 줄까지는 다 보이고, 넘거나 자리가 모자라면 끝 줄이 반만 보이게 줄인다(안드로이드 366 · iOS 336). 고른 줄이 보이게 연다. 목록은 `radiogroup`, 줄은 `radio` + `aria-checked`. 목록의 `FlatList` 에도 `keyboardShouldPersistTaps="handled"`. 누르는 높이 44 에 `hitSlop` 2 를 준다.
- `FilterBar` 는 옆으로 밀린다. 넘침을 자르므로 줄의 높이를 48 로 잡고 `keyboardShouldPersistTaps="handled"`. 역할은 주지 않는다. 끝의 흐림은 만들지 않는다(처음 넘치는 5단계에서 본다).

- [ ] **Step 1: 테스트** "여덟 줄은 다 보이고 아홉 줄은 일곱 줄 반", "고른 줄이 처음부터 보이면 맨 위에서, 아니면 가운데쯤", "고르면 부르고 닫힌다, 같은 값은 부르지 않고 닫힌다", "이름은 「티어 구간, 트로피 1,000+」 로 읽힌다", "지표 설명은 정렬을 부르지 않는다", "열면 고른 줄로, 닫으면 셀렉트로 읽기 초점을 보낸다", "`FilterBar` 와 목록의 `keyboardShouldPersistTaps` 가 `handled` 다"
- [ ] **Step 2:** 만들고 AppSelectTier · AppSelectLong · AppMeta 와 견준다.
- [ ] **Step 3:** 검사 → 커밋 `feat(mobile): 셀렉트와 지표 설명을 만든다`

---

### Task 11: 표

**Files:** Create `src/ds/table/{columns.ts,TableHead.tsx,TableRow.tsx,cells.tsx,DetailList.tsx,useExpandedRows.ts}`(+test).

**Interfaces (Produces):**

```ts
export type ColumnWidth = "fill" | number | { base: number; text: number; gap: number };
export type TableColumn<K extends string = string> = { key: K; title: string; width: ColumnWidth; align?: "start" | "center" | "end"; sortable?: boolean; description?: string };
type TextColumnWidth = Exclude<ColumnWidth, "fill">;
export const RATE_WIDTH: TextColumnWidth;      // { base: 56, text: 42, gap: 10 }
export const LAST_RATE_WIDTH: TextColumnWidth; // { base: 64, text: 42, gap: 18 }
export const TROPHY_WIDTH: TextColumnWidth;    // { base: 92, text: 71, gap: 16 }. 클럽의 일곱 자리 트로피. 플레이어의 여섯 자리는 92 그대로
export function columnWidth(width: TextColumnWidth, scale: number): number; // max(base, ceil(text × scale + gap))
export function rowHeight(scale: number): number; // max(48, ceil(38 × scale) + 2)
export function TableHead<K extends string>(props: { columns: readonly TableColumn<K>[]; sort?: TableSort<K>; onSort?: (next: TableSort<K>) => void; busy?: boolean; stuck?: boolean }): ReactNode;
export function TableRow<K extends string>(props: { columns: readonly TableColumn<K>[]; cells: Record<Exclude<K, "toggle">, ReactNode>; label?: string; onPress?: () => void; dim?: boolean; last?: boolean; expand?: { open: boolean; label: string; onToggle: () => void; detail: ReactNode } }): ReactNode;
export function NameCell(props: { leading?: ReactNode; name: ReactNode; sub?: ReactNode }): ReactNode;
export function NumberCell(props: { children: string; strong?: boolean }): ReactNode;
export function NoValue(): ReactNode;
export function DetailList(props: { items: readonly { term: string; description?: string; full?: boolean; value: ReactNode }[] }): ReactNode;
export function useExpandedRows(): { isExpanded: (key: string) => boolean; toggle: (key: string) => void; expanded: ReadonlySet<string> };
```

- 표를 통째로 그리는 부품은 만들지 않는다. 머리와 줄이 같은 열 배열을 읽는다. 정렬의 다음 방향은 `@/lib/sort` 의 `nextSortOrder`.
- 줄의 높이는 반드시 `rowHeight(scale)` 이다(목록이 자리를 미리 잡는다). 오른쪽 맞춤 숫자 칸은 앞 칸의 빈 여백으로 12 번질 수 있다. 이름 칸의 오른쪽 여백은 4 다(360 · 1.3배에서 두 글자 이름이 온전하다).
- 줄을 덮는 누르는 면이 한 문장으로 읽히고, 칸은 `aria-hidden` · 누름 없음, 펼침 단추는 그 위의 형제다. 펼친 상태는 화면이 `useExpandedRows` 로 가진다.
- `onPress` 가 없으면 줄을 덮는 면을 만들지 않고, 칸을 그대로 읽고 누를 수 있게 둔다(3인 조합은 초상마다 눌린다). 불러오는 줄은 칸의 `Skeleton` 이 스스로 숨는다.
- 머리줄의 정렬 단추와 물음표는 `hitSlop` 을 위로만 4 준다(아래는 첫 줄이 덮는다). 물음표가 있는 칸은 `zIndex: 1` 로 옆 열 위에 둔다.
- `busy` 는 머리 아래 2px 띠다(4단계의 시즌 셀렉트가 쓴다). 줄을 흐리는 것은 `TableRow` 의 `dim` 하나이고, 바쁠 때와 이번 시즌 전투가 없는 줄이 함께 쓴다. `dim` 은 컨텍스트로 내려가 이름 · 숫자 · 빈 값 · 펼친 값의 글자를 `ink-3` 으로 바꾼다(티어 배지와 얼굴은 그대로). 띠와 바쁠 때의 흐림은 `useDelayed(busy, 150)` 뒤에 보인다. 순위 칸(`RankCell`)은 순위 변동과 함께 5단계에서 만든다.

- [ ] **Step 1: 테스트** "56 열은 배율 1.3 에서 65", "트로피 열은 1배에서 92, 1.3배에서 109", "줄 높이는 1배에서 48, 1.3배에서 52", "줄은 한 문장으로 읽히고 칸의 글자는 따로 읽히지 않는다", "펼침 단추와 줄이 따로 눌린다", "정렬 머리는 지금 방향을 읽고 누르면 다음 방향을 부른다", "물음표를 눌러도 정렬되지 않는다", "펼친 줄은 떼었다 붙여도 펼쳐져 있다", "`onPress` 가 없는 줄에서는 칸 안의 버튼이 눌리고 읽힌다", "`dim` 이면 이름과 숫자가 `ink-3` 이다", "바쁨 띠는 150ms 전에 보이지 않는다"
- [ ] **Step 2:** 만들고 견준다: 브롤러 목록 · 보유 브롤러 · 랭킹 · 클럽 멤버 · 상대 표의 머리와 줄. 바탕을 칠하는 요소가 시안과 다르므로 `skip.fills` 에 까닭을 적는다. 랭킹의 줄은 순위 변동이 없는 1위(`TierBadge rank`)와 5위로 견준다. 브롤러 목록의 견본에는 두 글자(`콜트`)와 네 글자(`엘 프리모`) 이름을 함께 둔다. 폭 360 · 1.3배에서 `콜트` 가 줄지 않고 `100.0%` · `1,024,330`(클럽 랭킹 줄. 시안에 없어 `none`)이 잘리지 않는다. 머리 바로 아래에 줄을 붙인 견본에서 `touchTargets()` 가 48 이상이다. AppMatchups 의 창 전체(`.isg-dialog`)를 `Dialog table` + 이 표로 견준다.
- [ ] **Step 3:** `AGENTS.md` 의 테스트 절에 '표의 줄은 읽는 이름으로 찾는다. 칸은 `includeHiddenElements` 를 준다'.
- [ ] **Step 4:** 검사 → 커밋 `feat(mobile): 표의 머리와 줄을 만든다`

---

### Task 12: 화면 틀

**Files:** Create `src/features/screen/{headerState.ts,useScreenScroll.ts,useOpenMenu.ts,Gutter.tsx,Header.tsx,ScreenShell.tsx,ScreenList.tsx,ScreenScroll.tsx}`(+test), `tests/navigation.test.tsx`. Modify `src/app/_layout.tsx`(`unstable_settings = { anchor: "index" }`).

**Interfaces (Produces):**

```ts
export const HEADER_HEIGHT = sizes["topbar-h"]; // 48
export interface HeaderState { hidden: boolean; goingDown: boolean; y: number; turn: number }
export const INITIAL_HEADER: HeaderState;
export function nextHeaderState(state: HeaderState, event: ScrollMetrics): HeaderState; // "worklet". 웹 useHideOnScroll 의 규칙
export type Menu = "brawlers" | "events" | "rankings";
export interface HeaderProps { menu: Menu | null; parent?: boolean; variant?: "home" | "search"; onPressCurrent: () => void }
export function useOpenMenu(): (href: Href) => void; // 쌓인 화면을 비우고 그 목록으로
export function Gutter(props: { children: ReactNode; style?: StyleProp<ViewStyle> }): ReactNode; // 최대 폭 600, 좌우 16, 가운데
interface ScreenProps { menu: Menu | null; parent?: boolean; variant?: "home" | "search"; head?: ReactNode; renderSticky?: (stuck: boolean) => ReactNode; onRefresh?: () => Promise<unknown> }
export function ScreenList<Item>(props: ScreenProps & { data: readonly Item[]; keyExtractor: (item: Item) => string; renderItem: ListRenderItem<Item>; extraData?: unknown; rowHeight?: number; foot?: ReactNode }): ReactNode;
export function ScreenScroll(props: ScreenProps & { footer?: ReactNode; children?: ReactNode }): ReactNode;
```

- 헤더는 화면마다 자기 것을 가진다. 방향을 바꾼 자리에서 48 을 넘게 내리면 숨고, 8 이상 올리거나 맨 위 48 안이면 나온다. 상태 줄의 어두운 띠는 늘 남고, 표 머리줄(`renderSticky`)은 그 아래에 붙는다.
- 상태 줄의 띠와 헤더를 한 묶음으로 화면 맨 위에 **먼저** 두고 본문은 `marginTop: insets.top` 에서 시작한다. 그래야 화면 읽기 도구가 메뉴를 먼저 읽는다. 붙은 머리줄의 사본은 읽지 않는다.
- `parent` 는 켜진 메뉴의 목록이 아니라 그 아래의 상세라는 뜻이다. 켜진 메뉴를 누르면 목록에서는 `onPressCurrent`(맨 위로), `parent` 면 그 목록으로 간다.
- 홈(`variant="home"`)은 로고와 검색이, 검색 화면(`"search"`)은 검색이 없다. iOS 에서만, 홈과 목록이 아니면 맨 앞에 뒤로 버튼이 있다(누르면 `router.back()`. props 로만 정하고 `router.canGoBack()` 을 부르지 않는다). 폭이 332 보다 좁으면 그 화면에서 로고를 뺀다(결정 기록 90장).
- 여백: `ScreenList` 는 줄과 `renderSticky` 를 `Gutter` 로 감싸고 `head` 와 `foot` 은 감싸지 않는다. `ScreenScroll` 은 아무것도 감싸지 않는다(끝까지 닿는 띠가 있다). 나머지는 부르는 쪽이 감싼다. 헤더와 상태 줄의 바탕은 화면 끝까지 칠하고 안의 것은 같은 최대 폭 600 으로 가운데에 둔다.
- `rowHeight` 는 줄 높이가 모두 같은 목록(랭킹 · 클럽 멤버)에만 준다. 펼치는 표와 전투 목록에는 주지 않는다.
- 두 틀 모두 `keyboardShouldPersistTaps="handled"` · `keyboardDismissMode="on-drag"`. 당겨서 다시 받는 동그라미는 헤더 아래에서 나온다. `footer` 는 화면 끝까지 닿고, 없으면 아래 32 + 제스처 막대 자리를 비운다.
- 메뉴 없는 틀, 스크롤을 밖에서 미는 길은 만들지 않는다(7단계 · 5단계).

- [ ] **Step 1: 테스트** `headerState`: "47 을 내리면 남고 49 를 내리면 숨는다", "숨은 뒤 8 을 올리면 나온다", "맨 위 48 안에서는 늘 보인다", "맨 아래에서 튕겨도 나오지 않는다" / `ScreenList`: "머리줄이 붙는 자리를 지나면 사본이 보이고 읽히지 않는다", "켜진 메뉴를 다시 누르면 맨 위로", "`ScreenList` 와 `ScreenScroll` 은 `keyboardShouldPersistTaps` 가 `handled`, `keyboardDismissMode` 가 `on-drag` 다" / `Header`: "홈에는 로고와 검색이 없다", "안드로이드에는 뒤로 버튼이 없다", "iOS 의 안쪽 화면은 뒤로 버튼이 있고 폭 320 에서는 로고가 없다", "메뉴가 본문보다 먼저 읽힌다"
- [ ] **Step 2: 이동 시험** `tests/navigation.test.tsx` 는 `renderRouter` 에 진짜 `_layout` 과 시험용 화면을 객체로 넘긴다(3단계에는 목록의 경로가 없다): "상세를 셋 쌓고 메뉴를 누르면 그 목록이고, 뒤로 가면 홈이다", "홈에서 뒤로 가면 앱이 받지 않는다", "창이 열려 있으면 뒤로 가기는 창만 닫는다"
- [ ] **Step 3:** `SCREENS` 에 놓고 AppRanking · AppScrolled · AppHome 의 헤더와 견준다. `head` 는 화면 폭을 다 쓰고 줄은 좌우 16 을 비운다. 헤더의 로고와 검색은 좌우 4 를 더해 48 을 채운다.
- [ ] **Step 4:** 검사 → 커밋 `feat(mobile): 헤더와 화면의 틀을 만든다`

---

### Task 13: 하단과 바깥 링크, 임시 홈을 틀에 넣기

**Files:** Create `src/features/screen/Footer.tsx`(+test), `src/platform/openLink.ts`(+test). Modify `src/screens/home/HomeScreen.tsx`(+test), `tests/e2e/home.spec.ts`.

**Interfaces (Produces):** `Footer()`, `openLink(url: string): void`(실패는 조용히), `WEB_ORIGIN = "https://imstargg.com"`.

- 링크는 소개 · 이용약관 · 개인정보처리방침과 비공식 고지의 정책 링크다. 소개는 앱 안(7단계 전에는 없는 경로라 넣지 않는다), 나머지는 바깥을 연다. '의견 보내기' 는 7단계에서 창과 함께 더한다. 링크 사이는 운영 웹의 좌우 여백 12 를 따른다. 누르는 동안 글자를 `ink` 로 바꾼다. 말은 '비공식 팬 앱' 이다.

- [ ] **Step 1: 테스트** "약관은 바깥을 연다", "열지 못해도 던지지 않는다", "하단이 화면 끝까지 닿는다"(E2E: 내용이 짧은 화면에서 하단의 아래 끝이 화면 높이와 같다)
- 견본 `footer/all` 은 `none`(링크 사이는 운영 웹을 따르고 소개 · 의견 보내기는 7단계에 더한다)이고, 고지 글 묶음만 AppFooter 의 `.l-stack-4.caption` 과 견준다.
- [ ] **Step 2:** 임시 홈을 `ScreenScroll variant="home"` 과 `Footer` 로 그린다. 로테이션 목록은 그대로 임시다.
- [ ] **Step 3:** 검사와 `pnpm test:e2e` → 커밋 `feat(mobile): 하단을 만들고 임시 홈을 화면 틀에 넣는다`

---

### Task 14: 한 화면으로 모아 확인한다

**Files:** Modify `gallery/specimens/screens.tsx`, `tests/parts/{boards.ts,parts.spec.ts}`, `design-system/css/*.css` · `design-system/previews` · `design-system/project/README.md`(앱에서 다른 규칙), 생성물 `design-system/project/components/**` · `imstargg-frontend/src/ds/styles/bundle.css`, 사본 `design-mockups/project/ds/imstargg/components/bundle.css`, `design-mockups/project/app.css`, `design-mockups/project/docs/DECISIONS.md`, `imstargg-mobile/AGENTS.md`, `AGENTS.md`, `docs/superglossary/glossary.md`, `docs/superpowers/specs/2026-12-27-mobile-app-design.md`. Create `docs/superdomain/adr/2026-12-28-mobile-own-parts-root-overlay.md`.

- [ ] **Step 1: 랭킹 모양의 견본.** 헤더 · 탭 · 셀렉트 · 붙는 머리줄 · 200줄을 한 화면으로 조립한다. 제목 줄과 순위 변동의 부품은 아직 없으니 제목은 `Text` 로 적고, AppRanking 과는 탭 줄 · 셀렉트 · 표 머리 · 1위 줄 · 5위 줄의 자리를 하나씩 견준다. 나머지 줄은 지어낸 값이다. 폭 360 · 412 × 배율 1 · 1.3 에서 넘침 0, 누르는 범위 48 이상. 맨 위에서 49 를 내려 헤더가 숨고 머리줄이 띠 아래에 붙는 것, 셀렉트를 열고 닫는 것을 돌려 본다. 폭 800 에서 헤더의 안쪽 · 표 · 셀렉트 줄이 600 안이고 가운데다.
- [ ] **Step 2: 디자인 시스템에 앱의 규칙.** `app.css` 에 있는 부품 규칙(위에 붙는 자리 · 숫자 열 · 전투 행 · 열린 목록 · 불러오는 중)을 해당 부품의 CSS 로 옮겨 `data-platform` 으로 가르고, README 에 '앱' 절과 미리보기 견본을 더한다. 차례: `uv run -q python3 -I design-system/tools/fetch_samples.py`(CDN 의 견본 그림. 커밋하지 않는다) → CSS · 미리보기 · README → `node design-system/tools/check.js` → `design-system/project/components/bundle.css` 를 시안의 사본 자리에 복사(옆의 `tokens.css` 는 글꼴 경로가 달라 덮지 않는다) → `app.css` 에서 옮긴 줄을 지운다 → 웹과 앱의 `pnpm ds:sync` → 앱 보드를 앞뒤로 찍어 픽셀까지 같은지 본다. **아티팩트에 올리는 일은 조정자가 사용자에게 묻고 한다.**
- [ ] **Step 3: 결정 기록과 지침.** ADR(부품을 직접 만든다, 떠 있는 창을 뿌리에 그린다. 사용자가 확인한 것만), 시안 결정 기록에 '정렬할 때 줄이 미끄러지는 웹의 움직임은 앱에 넣지 않는다', `imstargg-mobile/AGENTS.md` 에 명령(`ds:sync` · `art:sync` · 글꼴 · `gallery` · `test:parts` · `?font-scale=1.3`)과 규칙을 적고 '부르는 곳이 없는' 라이브러리에서 reanimated · worklets 를 뺀다. 루트 `AGENTS.md` 의 CI 문장에서 mobile 을 '디자인 값 · 글꼴 · 그림 비교, 타입, 린트, knip, 테스트, 번들, 프리빌드' 로 고친다. 용어 사전에 '부품 part'(화면을 이루는 부품. 문서의 자리와 구분)를 glossary 스킬로 등록한다. 설계 9절에 3단계의 결과를 적는다.
- [ ] **Step 4: 전체 검사와 릴리즈 빌드 한 번.** 앱의 검사 전부, `pnpm test:parts` · `test:e2e`, 웹의 검사 넷과 `test:e2e`. `AGENTS.md` 의 안드로이드 빌드 → `check-bundle`. arm64 가 받는 크기가 15.0MB 안팎이고 권한과 최소 SDK 가 그대로다.
- [ ] **Step 5: 커밋** `docs(mobile): 앱 부품의 규칙을 디자인 시스템과 지침에 적는다`

---

## 뒤 단계로 넘기는 것

| 단계 | 무엇 |
|---|---|
| 4 를 시작하기 전 | 앱에만 있으면 좋을 기능 정하기(사용자). 시안에 없는 모습 그리기: 브롤러 정보 창(가운데 대화상자), 갱신의 진행 · 완료 · 지연 · 실패, 폭 360 · 1.3배에서 겹치는 플레이어 · 클럽의 머리. 홈의 '지금 진행 중' 이 저절로 흐를지(흐르게 하면 `RootProviders` 의 가장 바깥에 `GestureHandlerRootView`) |
| 4 | 렌더 오류와 없는 경로의 화면(`sitemap: false`), 탭은 `router.replace` 로 옮기기, 갱신 완료 · 복사를 소리로 알리기, `icon_info_attack` · `icon_info_super`, 전투 행의 아이콘 둘(`node design-system/tools/lucide.mjs swords flame`), 태그 복사와 최근 검색의 저장소(네이티브 의존성), `allowBackup` 과 개인정보처리방침, `anchor` 때문에 홈이 아래에 깔릴 때 홈의 조회를 보일 때만 켤지 |
| 4 의 끝(휴대폰) | 글꼴의 굵기, 외국 이름, 티어 배지의 기울기(안드로이드 9 이하), 떠 있는 창의 자리와 TalkBack 초점, 화면을 옮겼을 때 무엇이 읽히는지(제목이 보이지 않는 홈 · 검색 · 브롤러 목록), 뒤로 가기의 차례, 세게 밀 때의 머리줄과 빈 자리, 밀 때 줄의 번쩍임, 키보드가 뜬 채의 누름, 글자를 가장 크게 했을 때, 한국어가 낱말 가운데서 꺾이는 것 |
| 5 | 순위 칸과 순위 변동, 거르기 줄 끝의 흐림, 목차가 화면을 미는 길 |
| 6 | 제목 줄 `PageHead`(이벤트 목록 · 랭킹), 모드 띠 · 이벤트 카드 · 맵 머리 |
| 7 | 하단의 '소개' 와 '의견 보내기' 링크, 메뉴 없는 틀(업데이트 안내), 입력이 있는 대화상자의 키보드, 오픈소스 고지(랭크 그림 · lucide · expo-image 가 데려오는 것), 갤러리만 쓰는 부품 지우기(`knip --production`) |
| 8 | 쓰지 않는 권한 넷 빼기, KoBrawl Gothic 의 재배포 조건 다시 보기 |
| iOS 를 준비할 때 | iOS 보드와 견주기(뒤로 버튼, 상태 줄 62, 셀렉트의 줄 44) |

**화면마다의 부품을 만드는 단계**

| 단계 | 층 | 부품 |
|---|---|---|
| 4 | features | 갱신 버튼과 없음 화면, 태그 찾는 법, 태그 복사, 최근 검색, 프로필 머리와 기록, 브롤러 정보 창 |
| 4 | screens | 홈: 머리 · 지금 진행 중 · 티어 상위 / 검색: 결과와 최근 검색의 줄 / 플레이어: 전투 행 · 팀 카드 · 최근 전투 요약 · 역할 거르기 · 빌드 칸 / 클럽: 트로피 분포 · 소개 |
| 5 | features · screens | 통계 거르기 줄(티어 구간 · 역할 · 패치) / 목록: 펼친 행의 핀 셋 / 상세: 머리 · 지표 카드 · 빌드 줄 · 목차 · 3인 조합 |
| 6 | ds · screens | 제목 줄 / 이벤트 카드 · 모드 띠 / 맵 머리 |
| 7 | features · screens | 의견 보내기 창, 소개, 업데이트 안내 |
