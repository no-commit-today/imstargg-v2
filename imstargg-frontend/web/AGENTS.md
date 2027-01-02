# imstargg-frontend

브롤스타즈 통계 프런트엔드. Next.js App Router(15.5) · React 19 · TanStack Query 5 · Tailwind 4. 설계는 저장소 `docs/superpowers/specs/` 에 있다.

## 명령

모두 이 폴더에서 pnpm 으로 부른다.

```bash
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint(층 경계 포함)
pnpm test:run         # Vitest(단위 · 컴포넌트 · 구조 검사)
pnpm knip             # 안 쓰는 파일 · export · 의존성 0 건
pnpm ds:sync          # 저장소 design-system/ 을 src/ds/styles 로 들여온다(--check 는 비교만)
pnpm build:fixture    # 픽스처 API(127.0.0.1:4010)를 띄우고 next build
pnpm test:e2e         # 픽스처로 빌드해 127.0.0.1:3100 에 띄우고 Playwright
```

- 작업 중 빌드는 `build:fixture` 로만 한다. 운영 API 로 몰아 부르지 않는다.
- 포트는 픽스처 API 4010 · E2E 서버 3100. 3000 은 쓰지 않는다.
- `middleware.ts` 는 `PROXY_API_TARGET` 이 있을 때 `/proxy-api` 요청의 `Origin` 헤더를 지운다(운영 스모크 `test:e2e:prod` 가 기댄다).

## 층

| 자리 | 무엇 | import 해도 되는 것 |
|---|---|---|
| `src/lib` | 순수 TS 기반(React · DOM · Next 없음) | `src/lib`. 예외: `src/lib/http` 의 Next 오류 다시 던지기 한 곳만 `next/navigation` |
| `src/web` | 도메인 없는 웹 기반(프로바이더 · SEO · OG · 광고 · 분석 · 주소 상태 · 최근 검색) | React · Next · react-query, `lib` · `web` |
| `src/ds` | 디자인 시스템: 동기화한 CSS + props 만으로 그리는 부품 | React · radix-ui · lucide-react · clsx · `next/link`, `lib` · `ds` |
| `src/domains/<d>` | 도메인 데이터: dto · api · model · 순수 계산 · queries | `lib` · `src/domains` 의 쿼리 키 · `domains/enums` · 허용된 다른 도메인. react-query 는 `queries.ts` 만, `.tsx` 없음 |
| `src/features/<f>` | 도메인을 알고 둘 이상의 주소(또는 셸)가 쓰는 UI | React · Next · react-query, `lib` · `web` · `ds` · `domains` · 같은 기능. 모바일 앱이 함께 읽는 규칙 파일(`SHARED_FEATURE_FILES`)은 `lib` · `domains` 와 서로만 |
| `src/shell` | 헤더 · 푸터 | React · Next, `lib` · `web` · `ds` · `features`, `domains` 의 타입만 |
| `app/<경로>` | 주소(Next 규약 파일) + 그 주소만 쓰는 `_components` · `_lib` | `src` 전체, 같은 최상위 경로의 `_components` · `_lib` |

- `src/lib` 와 `src/domains` 는 모바일 앱(`imstargg-mobile`)도 그대로 읽는다. 브라우저 · Next 에 기대는 코드를 들이지 않는다. 모바일 앱이 갈아 끼우는 파일은 `src/lib/env.ts` 와 `src/lib/http/rethrow.ts` 둘이고, 둘은 `@/` 별칭으로 부른다.
- 도메인 사이는 player → brawler, battle → brawler · event, statistics → brawler 만. `domains/enums` 는 누구나 읽고 다른 도메인을 부르지 않는다.
- `"use client"` 파일은 `domains/*/api` 의 값을 부르지 않는다(타입만). 클라이언트 데이터는 `queries.ts` 를 거친다.
- 쿼리 키는 `src/domains` 의 한 곳에서만 만든다(인라인 배열 금지, ESLint 가 막는다).
- `useSearchParams` 는 헤더 검색 칸 한 곳(`src/features/search`)만. 같은 HTML 을 모두에게 내보내는 주소(목록 · 랭킹 · 상세)는 서버에서 `searchParams` 를 읽지 않고, 주소 상태는 `src/web` 의 shallow 훅으로 바꾼다.
- 홈 · 목록 · 랭킹 · 사이트맵은 요청 때 그리고 CDN 에만 60초 둔다(`next.config.ts` 의 `CDN_ONLY_SOURCES`). `revalidate`(ISR)나 fetch 캐시를 쓰지 않는다: Amplify 는 인스턴스마다 Next 캐시가 따로라 빌드 때 값이 다시 나간다.
- 검사: ESLint `no-restricted-imports`(별칭 · 패키지) + `tests/` 의 구조 테스트(실제 경로로 풀어 층 · 도메인 방향 · 순환 · 층이 아닌 `src` 폴더까지).

## 배치 규칙

위에서부터 물어 처음 "예"인 곳에 둔다.

1. Next 규약 파일인가 → `app/<경로>/`
2. React 가 아닌 코드인가 → 한 도메인의 것이면 `src/domains/<d>/`(여러 도메인이 함께 읽는 값은 `src/domains/enums/`), 도메인 · React · Next · DOM 을 모르면 `src/lib/`, 도메인은 모르지만 React · Next · 브라우저에 기대면 `src/web/`. 두 도메인을 잇는 계산은 허용 방향 안이면 의존하는 쪽 도메인, 밖이면 쓰는 곳. 허용 방향 밖의 두 도메인을 잇는 계산을 모바일 앱도 쓰면 `src/features/<f>` 의 규칙 파일
3. 도메인 · 쿼리 · 라우터를 모르고 props · 슬롯만으로 그리는, 여러 곳이 쓰는 디자인 시스템 부품인가 → `src/ds/components/`
4. 셸인가 → `src/shell/`
5. 도메인을 알고 둘 이상의 주소(또는 셸)가 쓰는가 → `src/features/<f>/`
6. 나머지 → `app/<경로>/_components/` · `_lib/`. 두 번째 사용처가 생기면 5로 옮긴다

## 테스트 · 픽스처

- 단위 · 컴포넌트 테스트는 대상 옆 `*.test.ts(x)`. `tests/` 에는 setup · fixtures · integration · e2e · 구조 검사 · 디자인 시스템 동기화 검사만 둔다.
- 네트워크 경계만 MSW 로 막고 우리 코드는 모킹하지 않는다. 사용자 관점(role · 글자) 쿼리를 쓴다.
- 픽스처 API(`scripts/`)는 `tests/fixtures/api` 의 JSON 을 백엔드 모양 그대로 낸다. 갱신 상태 전이도 이 서버의 시나리오로 정한다.
- 픽스처는 합성하거나 지운다. 운영 응답의 플레이어 닉네임 · 태그 · 클럽 이름을 커밋하지 않는다.

## 금지

- 디자인 시스템 CSS(`isg-`)를 Tailwind 로 다시 쓰거나 고치지 않는다. 바꿀 것은 `design-system/` 에서 고치고 `ds:sync` 로 들여온다. Tailwind 는 화면 배치에만 쓴다.
- 시안 보드의 `data-shape` 를 옮기지 않는다. 744 모양 전환은 CSS 로 한다.
- 토스트를 쓰지 않는다. 결과는 그 자리(인라인 · 대화상자 안)에 보인다.
