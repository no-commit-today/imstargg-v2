# imstargg-frontend/shared

웹(`../web`)과 모바일 앱(`../mobile`)이 함께 읽는 코드와 시험 데이터. 화면은 없다. 까닭은 [결정 기록](../../docs/superdomain/adr/2027-01-02-frontend-web-mobile-shared-folders.md)에 있다.

- 여기서 설치하지 않는다. `package.json` 은 부르는 패키지를 적어 둘 뿐이고, 실제로는 읽는 앱이 설치한 것을 쓴다. lockfile 을 만들지 않는다.
- 고치면 웹과 모바일 앱이 함께 바뀐다. 타입 · 린트 · knip · 테스트는 웹이 돌린다. 모바일 앱의 타입 검사와 테스트도 함께 돌린다.

```bash
(cd ../web && pnpm typecheck && pnpm lint && pnpm knip && pnpm test:run)
(cd ../mobile && pnpm typecheck && pnpm test:run)
```

## 층

| 자리 | 무엇 | import 해도 되는 것 |
|---|---|---|
| `src/lib` | 도메인을 모르는 순수 TS 기반(HTTP · 글자 · 시각 · 경로) | `lib` |
| `src/domains/<d>` | 도메인 데이터: dto · api · model · 순수 계산 · queries | `lib` · `domains` 의 쿼리 키 · `domains/enums` · 허용된 다른 도메인. react · react-query 는 `queries.ts` 만 |
| `src/features/<f>` | 허용 방향 밖의 두 도메인을 잇는 계산처럼, 두 앱의 같은 기능이 쓰는 규칙 | `lib` · `domains` · 같은 기능. 패키지 없음 |

- React DOM · Next · React Native · 브라우저 · 기기에 기대지 않는다. `.tsx` 를 두지 않는다.
- 도메인 사이는 player → brawler, battle → brawler · event, statistics → brawler 만. `domains/enums` 는 누구나 읽고 다른 도메인을 부르지 않는다.
- 쿼리 키는 `src/domains/queryKeys.ts` 에서만 만든다(인라인 배열 금지, ESLint 가 막는다).
- 데이터와 계산(`lib` · `domains`)은 한쪽 앱만 쓰더라도 여기에 둔다. 화면에 쓰는 글자나 순서처럼 한 앱의 화면에만 맞춘 것은 그 앱에 둔다.
- 검사: 웹의 `eslint/boundaries.mjs`(별칭 · 패키지 · 브라우저 전역)와 `tests/architecture.test.ts`(실제 경로로 풀어 층 · 도메인 방향 · 순환 · 웹의 파일을 부르는 것까지).

## 별칭

`@/…` 로 부른다. 모바일 앱에서는 늘 이 폴더다(모바일 앱 자신의 코드는 `~/`). 웹에서는 웹의 `src` 를 먼저 찾고 없으면 이 폴더를 찾으므로, 웹의 `src` 에 같은 경로의 파일을 두지 않는다.

앱마다 자기 것을 두는 파일은 둘이다. 여기서는 `@/` 로만 부른다.

| 부르는 이름 | 웹 | 모바일 앱 |
|---|---|---|
| `@/lib/env` | `web/src/lib/env.ts` | `mobile/src/platform/env.ts` |
| `@/lib/http/rethrow` | `web/src/lib/http/rethrow.ts` | `mobile/src/platform/rethrow.ts` |

새 패키지를 부르면 세 곳에 적는다: 이 폴더의 `package.json`, `web/tsconfig.json` 과 `mobile/tsconfig.json` 의 `paths`. 웹의 `paths` 는 타입 파일만 가리킨다. 코드는 `next.config.ts` 와 `vitest.config.ts` 가 웹에 설치한 것에서 찾는다.

## 테스트 · 픽스처

- 테스트는 대상 옆 `*.test.ts(x)` 이고 웹의 Vitest 가 돌린다. 웹의 화면이나 디자인 시스템을 부르지 않는다. 둘을 견주는 시험은 웹의 `tests/integration` 에 둔다.
- `tests/fixtures/api` 는 백엔드 응답을 본뜬 JSON 이다. 두 앱의 시험과 픽스처 API(`tests/mockApi.mjs`)가 함께 쓴다. 갱신 상태 전이도 이 서버의 시나리오로 정한다.
- 픽스처는 합성하거나 지운다. 운영 응답의 플레이어 닉네임 · 태그 · 클럽 이름을 커밋하지 않는다.
