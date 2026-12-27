# 프런트 개편 구현 설계 (2026-12-08)

와이어프레임 → 디자인 시스템 → 화면 시안 → 데이터 공백 점검까지 끝난 개편을 `imstargg-frontend` 에 구현한다. 이 문서는 프로젝트 구조, 경계, 데이터 계층, 디자인 시스템 들여오기, 화면별 수용 기준, 진행 순서를 정한다.

## 0. 이 문서가 나온 과정

- 사람의 지시(2026-12-08): 구조를 "아예 새롭게 구성해도 된다는 생각으로" 좋게 만들고, 결정은 codex · agy(Gemini 4 Neon · Carbon)와 논의해 정해 구현까지 가며, 끝나면 develop 으로 PR 을 만든다. 공개는 **한 번에 바꾼다**(개편 브랜치에서 모든 화면을 만든 뒤).
- 논의: 1차 독립 제안 넷(codex `gpt-6.2-astra` ultra, Neon xhigh, Carbon high, Claude) → 2차 결정(셋이 32개 항목에 결정표) → 3차 이 문서 검토(셋, 치명 · 중요 지적 30여 개를 원본으로 확인해 반영) + 빌더 점검. 자료는 워크트리의 `.impeccable/critique/2026-12-08__frontend-structure/`(git 밖), 판정은 `…-out/decisions-r2.md`.
- 갈림 판정 순서(답을 보기 전에 정함): **확인한 사실 > 되돌리기 쉽고 지금 사용자에게 덜 바뀌는 쪽 > 다수**. 만장일치가 아닌 결정은 13절에 틀리면 드는 비용과 함께 적었다.
- 입력: 디자인 시스템 `design-system/`(설계 `docs/superpowers/specs/2026-12-02-design-system-design.md`), 시안 `design-mockups/project/`(결정 기록 `docs/DECISIONS.md`), 데이터 공백 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md`.

## 1. 목적과 범위

- 목적: 승인된 시안을 서비스로 옮기고, 한 사람 + AI 에이전트가 오래 유지할 수 있는 구조로 바꾼다. 핵심 지표를 먼저 보이는 화면, 모바일 · 데스크탑 한 마크업.
- 범위(이번 PR): `imstargg-frontend` 의 전 화면 · 구조 · 주소 개편. **백엔드 변경 없음.**
- 하지 않는 것: Next 16 으로 올리기(AWS Amplify 공식 지원 범위가 12~15), 패키지 분리(pnpm workspace), 서버 쪽 조합 계층(front), 통합 검색 · 통합 갱신 백엔드, 다크 테마 노출, 인증 · 즐겨찾기 · 내 전적.
- 실패로 보는 것: 디자인 시스템 CSS 를 Tailwind 로 다시 써서 원본과 갈라짐 / 상세 화면 ISR 이 깨져 첫 HTML 에 표가 없음 / 백엔드에 없는 값을 0 · '–' · 다른 조건의 값으로 채움 / 기존 사용자 링크(`/players/{tag}` 등)가 깨짐 / 지금 되던 일(태그로 불러오기, 아이템 이름 보기)이 막힘.
- 공개 조건(사람 결정): 브롤러 핀 그림 주소 하나 — develop 에 있다(#158). 나머지 백엔드 값은 없으면 그 줄 · 열 · 칩을 그리지 않는다(데이터 공백 문서 4절 5, 1절 '없을 때 시안').

## 2. 고려한 구조

1. **계층 유지**(`src/api · domain · hooks · components`): 가장 적게 움직이지만 필드 하나가 네 폴더에 흩어지고, 여러 화면이 쓰는 UI 가 `app/_components` · `src/components/shared` 등 다섯 갈래로 흩어진 지금의 문제가 남는다.
2. **백엔드 패키지 복제**(`src/brawlstars/…` 안에 UI 까지): 이름 · 방향은 맞지만 헤더 검색 드롭다운(brawlstars 검색 + statistics 지표, 여러 화면)의 자리가 정해지지 않는다.
3. **도메인 데이터 층 + 공유 기능 층 + 디자인 시스템 층 (고름)**: 데이터는 하위 도메인별로 세로로 모으고, UI 는 디자인 시스템 · 공유 기능 · 셸 · 화면으로 가른다. 의존 방향만 백엔드 관계 표를 따른다. 넷(1차) · 셋(2차)이 모두 이 쪽이었다.
- 버린 것: Feature-Sliced Design 전체(층 여섯의 판정이 갈린다, `app/` 이름 충돌), 라우트별 수직 분할(공유 폴더가 다시 생긴다).

## 3. 구조

```text
imstargg-frontend/
├── app/                         주소(Next 규약 파일) + 한 주소에서만 쓰는 화면 조립
│   ├── layout.tsx · globals.css · fonts.ts · fonts/
│   ├── page.tsx                 홈
│   ├── brawlers/                목록 · [id]/(loading · not-found 포함)
│   ├── events/                  목록 · [id]/(loading · not-found 포함)
│   ├── rankings/                플레이어(page) · clubs/ · brawlers/
│   ├── search/                  통합 검색
│   ├── players/[tag]/           layout(공통 머리) · 배틀(page) · brawlers/ · opengraph-image · twitter-image · _lib/(공통 로더)
│   ├── clubs/[tag]/
│   ├── about/ · terms/ · privacy/
│   └── error.tsx · global-error.tsx · not-found.tsx · sitemap.ts · robots.ts
├── src/
│   ├── lib/                     순수 TS 기반(React · DOM 없음): http/ · env · cache · routes · tag · format · i18n
│   ├── web/                     도메인 무관 웹 기반: providers/ · seo · og/ · ads/ · analytics/ · shallowSearch · recentSearchStorage
│   ├── ds/                      디자인 시스템: styles/(동기화 산출물) · components/
│   ├── domains/                 도메인 데이터: queryKeys.ts · enums/ + brawler · event · season · player · club · battle · ranking · statistics · renewal · feedback
│   ├── features/                도메인을 알고 둘 이상의 주소(또는 셸)가 쓰는 UI: search · stats-filter · renewal · brawler-info · tag-guide · feedback
│   └── shell/                   사이트 헤더(데스크탑 · 모바일 root/sub/search) · 하단 탭 · 푸터
├── scripts/                     sync-ds.mjs · e2e-mock-api.mjs
└── tests/                       setup/ · fixtures/ · integration/ · e2e/ · architecture.test.ts · ds-sync.test.ts
```

- 도메인 폴더 안: `dto.ts`(응답 타입) · `api.ts`(엔드포인트 함수) · `model.ts`(화면 모델 · 매퍼) · 순수 계산 파일 · `queries.ts`(TanStack Query 훅). React 컴포넌트를 두지 않는다(`.tsx` 금지).
- `src/domains/enums/`: 여러 도메인이 함께 읽는 값(경쟁전 랭크 `RankedRank` 와 그 라벨 · 그림 대응 등). 백엔드 `core-enum`("의존으로 세지 않는 코드")과 같은 자리이고, 어느 도메인이 import 해도 도메인 사이 의존으로 세지 않는다. 다른 도메인을 import 하지 않는다.
- 화면 폴더 안: `_components/`(조립 컴포넌트) · `_lib/`(그 화면의 조인 · 뷰모델 · 로더 순수 함수).
- 단위 · 컴포넌트 테스트는 대상 파일 옆 `*.test.ts(x)`.

### 배치 규칙 (위에서부터 물어 처음 "예"인 곳)

1. Next 규약 파일인가 → `app/<경로>/`
2. React 가 아닌 코드인가
   - 한 도메인의 API · DTO · 모델 · 매퍼 · 순수 계산 · 쿼리 → `src/domains/<도메인>/`. 여러 도메인이 함께 읽는 값 → `src/domains/enums/`. 두 도메인을 잇는 순수 계산은 허용 방향(4절) 안이면 의존하는 쪽 도메인, 밖이면 쓰는 곳(`src/features/<기능>/` 또는 `app/<경로>/_lib/`)
   - 도메인 · React · Next · DOM 을 모르는 기반 → `src/lib/`
   - 도메인은 모르지만 Next · React · 브라우저에 기대는 기반 → `src/web/`
3. 도메인 · 쿼리 · 라우터를 모르고 props · 슬롯만으로 그리는, 여러 곳이 쓰는 디자인 시스템 부품인가 → `src/ds/components/`(목록은 6절)
4. 셸(헤더 · 하단 탭 · 푸터)인가 → `src/shell/`
5. 도메인을 알고 둘 이상의 주소(또는 셸)가 쓰는가 → `src/features/<기능>/`
6. 나머지(한 주소만 쓰는 조립) → `app/<경로>/_components/` · `_lib/`. 두 번째 사용처가 생기면 5로 옮긴다.

예: 티어 구간 · 패치 필터 → 파서는 `domains/statistics`, 필터 바는 `features/stats-filter`. 헤더 검색 → 드롭다운 모양은 `ds/components/SearchDropdown`, 검색 넷 · 통계 잇기 · 최근 검색은 `features/search`. 통합 검색 결과 → `app/search/` + `features/search` 의 조합 함수. 플레이어 브롤러 한 줄 → `app/players/[tag]/_lib`(보유 × 시즌 통계 조인). 브롤러 상세 머리 → `app/brawlers/[id]/_components`. 최근 25전투 요약 → 계산 `domains/battle/summary.ts`, 카드 `app/players/[tag]/_components`. 아이템 보유율 → 매칭 `domains/statistics/itemOwnership.ts`, 빌드 섹션 `app/brawlers/[id]/_components`. 갱신 버튼 → 폴링 훅 `domains/renewal`, 버튼 · 없음 화면 `features/renewal`. 브롤러 정보 창 데이터 연결(브롤러 상세 · 플레이어 브롤러 탭) → `features/brawler-info`.

## 4. 의존 규칙

| 층 | import 해도 되는 것 | 안 되는 것 |
|---|---|---|
| `src/lib` | 외부 순수 패키지, `src/lib` | React · `next/*` · DOM, 다른 층. 예외 하나: `src/lib/http/` 는 `next/navigation` 의 `unstable_rethrow` 만(서버 렌더 중 Next 내부 오류를 다시 던지는 도우미를 여기서만 내보낸다) |
| `src/web` | React · `next/*` · react-query · `@next/third-parties`, `src/lib`, `src/web` | `ds` · `domains` · `features` · `shell` · `app` |
| `src/ds` | React · `radix-ui` · `lucide-react` · `clsx` · `next/link`, `src/lib`, `src/ds` | react-query · `next/navigation` · `next/image`(게임 그림은 네이티브 `<img>` + `onError`, 디자인 시스템 문서대로) · `web` · `domains` · `features` · `shell` · `app` |
| `src/domains/<d>` | `src/lib`, `src/domains/queryKeys.ts`, `src/domains/enums`, 허용된 다른 도메인. `queries.ts` 만 `@tanstack/react-query` | React(쿼리 훅 외) · `next/*` · `web` · `ds` · `features` · `shell` · `app` |
| `src/features/<f>` | React · `next/*` · react-query, `lib` · `web` · `ds` · `domains`, 같은 기능 | 다른 기능 · `shell` · `app` |
| `src/shell` | React · `next/*`, `lib` · `web` · `ds` · `features`, `domains` 의 타입 | `domains/*/api` · `app` |
| `app/<경로>` | `src/*` 전체, 같은 경로(하위 탭 포함)의 `_components` · `_lib` | 다른 최상위 경로의 `_components` · `_lib` |

- 도메인 사이: **player → brawler, battle → brawler · event, statistics → brawler** 만(+ 누구나 `enums`). 나머지 도메인은 다른 도메인을 import 하지 않는다.
- `"use client"` 파일은 `domains/*/api` 의 값을 import 하지 않는다(타입만). 클라이언트 데이터는 `queries.ts` 를 거친다.
- `useSearchParams` 는 `features/search` 의 헤더 검색 칸 잎 하나에서만, `<Suspense>` 경계 안에서 쓴다. 다른 곳(특히 ISR 경로 · 루트 레이아웃 · 셸)은 쓰지 않는다. ISR 경로(`/brawlers` · `/brawlers/[id]` · `/events` · `/events/[id]` · `/rankings*`)는 서버에서 `searchParams` 를 읽지 않는다. 주소 상태는 `src/web/shallowSearch` 의 훅으로만.
- 검사: ① ESLint 10 코어 `no-restricted-imports`(층별 `files` 블록, 같은 규칙이 뒤 블록에 덮이지 않게 패턴을 합치는 도우미로 만든다) + 기존 쿼리 키 `no-restricted-syntax`. ② `tests/architecture.test.ts` — TypeScript Compiler API 로 모든 import 를 실제 경로로 풀어 위 표 · 도메인 방향 · 순환 0 · `"use client"` → `*/api` · `searchParams`/`useSearchParams` 규칙을 검사한다(상대 경로 우회도 잡는다).
- **적용 시점**: 검사는 새 층(`src/lib` · `web` · `ds` · `domains` · `features` · `shell`)과 이미 바꾼 주소에만 먼저 건다. 옛 화면이 남은 동안 옛 경로는 검사 밖이고, 마지막 단계(11절 18)에서 전체로 넓힌다. `@app/*` 별칭은 마지막 사용처를 옮긴 뒤 없앤다.

## 5. 데이터 계층

### 화면별 렌더링

| 주소 | 렌더링 | 첫 데이터(서버) | 클라이언트 |
|---|---|---|---|
| `/` | 정적 | 없음 | 검색 |
| `/brawlers` | ISR 60초 | 브롤러 목록 · 1인 통계(트로피 1,000+ · 최신 패치) | 티어 · 패치 전환은 쿼리 + shallow, 역할 · 이름 거르기 · 정렬은 메모리. 모바일 펼친 행의 상대하기 어려운 3명은 그 행을 처음 펼칠 때 `enemy/result` 한 번(같은 티어 · 패치 키). 데스크탑 묶음 열은 그리지 않는다(일괄 API 없음) |
| `/brawlers/[id]` | ISR 60초, **첫 요청 때 생성** | 브롤러 · 정보 · 1인 통계(머리) · 상성 · 2인 · 3인 · 아이템 보유율 · 랭킹 TOP 5(글로벌) · 이벤트 셀렉트 목록(로테이션 + 경쟁전 맵) | 이벤트 · 티어 · 패치 · 트로피 구간 전환, 랭킹 TOP 5 국가(로컬 상태, 주소에 남기지 않음) |
| `/events` | ISR 60초 | 로테이션 · 경쟁전 맵 | 가장 이른 종료 시각 뒤 다시 받기, 데스크탑 맵 이름 검색(`event/search`) |
| `/events/[id]` | ISR 60초, **첫 요청 때 생성** | 이벤트 · 로테이션(지금 열린 맵이면 남은 시간) · `resultType` 에 따라 결과형(이벤트 · 전체 1인 통계 둘, '전체 대비 %p') 또는 순위형 통계. `resultType == null`(통계를 모으지 않는 모드)이면 통계 호출 없이 미지원 상태 | 티어 · 패치 전환 |
| `/rankings` · `/rankings/clubs` · `/rankings/brawlers` | ISR 60초 | 글로벌 랭킹(브롤러별은 브롤러 목록의 첫 브롤러) | 국가 · 브롤러 바꾸기는 쿼리 + shallow(`country`, `brawler`=id) |
| `/players/[tag]` · `/players/[tag]/brawlers` | 요청 때 렌더 | **두 탭 공통**(`layout` 의 공통 로더): 프로필 · 갱신 상태 · 전투 첫 쪽(머리의 최근 25전투 지표) · 보유 브롤러(탭 개수) · 브롤러 목록 길이 — 독립 호출 병렬. 브롤러 탭은 이어서 시즌 목록 → 시즌 통계(2단계) | 더 보기 · 갱신 · 유형/시즌 바꾸기(shallow) |
| `/clubs/[tag]` | 요청 때 렌더 | 클럽 · 갱신 상태 | 갱신 |
| `/search?q=` | 요청 때 렌더(`no-store`) | 검색 넷의 첫 결과(+ 1인 통계) | 묶음별 더 보기 |
| `/about` · `/terms` · `/privacy` | 정적 | — | — |

- **2026-12-23 바뀜(이슈 #238)**: 목록 · 랭킹 다섯 주소와 사이트맵은 ISR 대신 요청 때 그리고 CDN 에 60초 둔다. Amplify 의 새 인스턴스가 빌드 때 HTML 부터 다시 내보내기 때문이다. 아래의 '빌드 때 그려지는 것' 과 빌드 실패 규칙은 이 주소들에 더는 들지 않는다.
- **2026-12-27 바뀜(이슈 #277)**: `/brawlers/[id]` 의 이벤트 셀렉트를 빼고 '잘 맞는 이벤트' 를 더했다([설계](2026-12-27-brawler-best-events-design.md)). 서버는 로테이션 · 경쟁전 맵 · 이벤트별 1인 통계를 이 칸에 쓰고, 브라우저가 바꾸는 것은 티어 · 패치 · 트로피 구간이다. 1024 미만의 지표 띠는 셀렉트 대신 전투 수 · 최근 업데이트 줄 아래에 선다.
- 상세 두 주소는 `generateStaticParams` 가 빈 목록을 돌려주고 `dynamicParams` 로 첫 요청 때 만든 뒤 60초 ISR 로 캐시한다(3차 셋 모두). 빌드가 운영 API 를 몰아 부르지 않는다. 사이트맵은 모든 주소를 그대로 싣는다.
- 빌드 때 그려지는 것은 목록 · 랭킹 다섯 쪽과 사이트맵뿐이다(이들은 운영 API 를 부른다). 목표는 "운영 API 는 부르되 일시 오류 하나에 빌드가 깨지지 않는 것": 서버에서 부르는 GET 은 5xx · 네트워크 오류에 짧은 간격으로 두 번까지 다시 시도한다(`src/lib/http`). 그래도 실패하면 빌드를 실패시킨다 — 오류 화면을 60초 동안 내보내는 것보다 앞 배포를 그대로 두는 편이 낫다(빌더 점검).
- 기준정보(브롤러 · 이벤트 · 경쟁전 맵)는 서버 컴포넌트가 그린다. 클라이언트에서 다시 받지 않는 데이터를 `useQuery` 로 감싸지 않는다.
- 서버가 받은 값은 **같은 쿼리 키 · 같은 모양**일 때만 `initialData` 로 넘긴다. 조건이 바뀌는 동안은 `keepPreviousData` + 표 `aria-busy="true"`. 다른 조건의 초기값으로 되돌아가는 `data ?? initial` 은 쓰지 않는다.
- 갱신으로 바뀌는 서버 조회(플레이어 · 클럽 프로필, 전투 첫 쪽, 보유 브롤러, 갱신 상태)는 `no-store` 로 읽는다. 갱신 완료 뒤 `router.refresh()` 가 60초 옛 값을 받지 않게 한다.
- 쿼리 키는 `src/domains/queryKeys.ts` 한 파일. `player.byTag(tag)` · `club.byTag(tag)` 를 따로 두고 그 아래에 상세 · 전투 · 보유 · 시즌 통계 · 갱신을 둔다. 갱신 완료 때 그 종류 · 그 태그만 무효화한다.
- 캐시 시간은 `src/lib/cache.ts`(서버 60초 · 1시간 · 하루, 클라이언트 staleTime) 한 곳.

### 주소 쿼리 키

| 주소 | 키 | 비고 |
|---|---|---|
| `/brawlers` | `tier` · `patch` · `role` · `q` | 기본값은 주소에서 뺀다 |
| `/brawlers/[id]` | `event` · `tier` · `patch` · `trophy` | 해시(쪽 안 목차)를 지킨다 |
| `/events/[id]` | `tier` · `patch` | |
| `/rankings*` | `country` · (`/rankings/brawlers`) `brawler` | |
| `/players/[tag]/brawlers` | `type`(trophy · ranked) · `season` | |
| `/search` | `q` | 서버가 읽는 유일한 쿼리 |

모두 `src/web/shallowSearch` 의 `useShallowSearchParams` 하나로 읽고 쓴다(`replaceState`, `popstate` 동기화, 기본값 생략, 해시 보존).

### 갱신 상태 모델

- 서버: `GET /v1/{players|clubs}/{tag}/renewal` → 404(이력 없음) 또는 200(`REQUESTED · PENDING · EXECUTING · COMPLETED · NOT_FOUND · FAILED`, `progressing`, `canRenew`). 진행 중이어도 요청 10초가 지나면 `canRenew = true`.
- 프런트 모델:

  | 상태 | 조건 | 갱신 버튼(RefreshButton) | 없음 화면(PlayerNotFound*) |
  |---|---|---|---|
  | `none` | 404 | 기본 [갱신] | ready — [불러오기] |
  | `running` | `progressing && !canRenew` | 진행 중(잠금) | running |
  | `delayed` | `progressing && canRenew` | 지연 — '갱신이 지연되고 있어요' + [다시 시도] | running 문구 + [다시 시도] |
  | `completed` | `COMPLETED` | 기본(최근 갱신 시각) | 상세로 바뀐다 |
  | `notFound` | 200 · `NOT_FOUND` | 실패 문구 + [다시 시도] | 이 화면에서 불러온 결과면 missing — 게임에 없는 태그, 태그를 채운 검색 칸 · [다시 검색] → `/search?q={태그}`. 전에 끝난 기록이면 ready(2026-12-24, #259) |
  | `failed` | `FAILED` | 실패 문구 + [다시 시도] | failed — 불러오지 못했어요 |

  지금의 `emptyRenewal` 처럼 404 를 `NOT_FOUND` 로 합성하지 않는다.
- **2026-12-24 바뀜(이슈 #252)**: 갱신 버튼의 `notFound` 는 기본 대신 실패 문구 + [다시 시도]다. 삭제 상태인 플레이어 · 클럽의 갱신도 받게 되어, 프로필이 있는 화면에서 갱신이 `NOT_FOUND` 로 끝날 수 있다. 기본으로 돌아가면 까닭을 알 수 없다.
- 폴링: 진행 중 500ms, 백그라운드 중지. 완료되면 그 태그의 쿼리를 무효화하고 `router.refresh()`(없음 화면 → 상세).

### 통합 검색 (백엔드 없이)

- 검색 넷(`/v1/player/search` · `/v1/club/search` · `/v1/brawler/search` · `/v1/event/search`)을 `Promise.allSettled` 로. 한 묶음이 실패해도 나머지를 보인다. 실패한 묶음에는 '불러오기'를 내지 않는다.
- 태그 검색: 검색어가 `#` 로 시작하면 태그 검색이다(서버 `BrawlStarsTag.isValid` 가 `#[A-Z0-9]+` 일 때 태그로 찾는 것과 맞춘다). 이때 브롤러 · 이벤트 묶음은 숨기고 플레이어 · 클럽만 부른다. 결과가 없는 쪽은, 태그가 게임 태그 문자 집합(`isValidTag`)에 맞으면 `'불러오기 ›'` 줄(그 종류의 상세로, 거기서 없음 화면)을 둔다.
- `#` 없는 검색어: 넷이 모두 **성공하고 0건**이며 검색어가 게임 태그 문자로만 된 3자 이상이면, `#` 를 붙여 플레이어 · 클럽을 다시 찾고 없는 쪽에 `'불러오기 ›'` 를 보인다(태그를 `#` 없이 붙여 넣은 사용자. 지금은 '원하는 결과가 없나요?' 카드가 이 일을 한다).
- 드롭다운: 묶음 순서 플레이어 · 클럽 · 브롤러 · 이벤트, 묶음마다 5건. 입력 전에는 최근 검색. 데스크탑(헤더 · 홈)은 떠 있는 창, 1024 미만 `/search` 는 문서 흐름(`isg-searchdrop--page`). `/search` 결과: 플레이어 · 클럽 첫 쪽 20건 + 더 보기, 브롤러 · 이벤트 전체. 미리보기 키와 결과 키를 나눈다.
- 브롤러 행의 티어 · 승률: 1인 통계(트로피 1,000+ · 최신 패치 · 전체 이벤트)를 한 번 받아 브롤러 id 로 잇는다. 실패하거나 `tier == null` 이면 그 칸만 비운다. 브롤러 검색 응답은 `BrawlerResponse` 목록이다.
- 이름이 꼭 맞는 플레이어를 맨 앞에(프런트 정렬).
- 0건: StateView "'…' 검색 결과가 없어요" + 태그 찾는 법. 통합 갱신은 없다(사용자가 종류를 고른다).
- 1024 미만 홈 검색 칸을 누르면 `/search` 의 검색 화면으로 간다(입력 칸의 포커스 · 제출 처리기에서 `matchMedia` 로 판정 — 렌더 분기가 아니다). 데스크탑 홈은 그 자리 드롭다운.

### 최근 검색

- 저장: localStorage `imstargg.search.recents.v3`, 최대 10개. 항목 `{ kind: player|club|brawler|event, key, name, imageUrl, sub, addedAt }`. 랭크처럼 자주 바뀌는 값은 저장하지 않는다. 처음 읽을 때 v2(플레이어 · 클럽)를 v3 로 옮긴다. 옛 즐겨찾기 키는 건드리지 않는다.
- 저장한 값으로 먼저 그리고, 페이지마다 목록을 처음 열 때 최신 값을 받아 바뀐 것만 덮어쓴다(브롤러는 목록 한 번, 플레이어 · 클럽 · 이벤트는 항목마다). 실패하면 그대로, 404 면 지운다. 그 항목의 화면을 열 때도 그 값으로 덮어쓴다.

### 최근 25전투 승패 (요약 · 머리 지표가 같은 함수를 쓴다)

- 결과형: `VICTORY` 승, `DEFEAT` 패, `DRAW` 는 승패에서 뺀다.
- 순위형(`result` 없음, `rank` 있음): 순위 ≤ ⌊(팀 수 − 1) / 2⌋ 이면 승, 아니면 패(솔로 10팀 → 4위까지, 듀오 5팀 → 2위까지 — 트로피를 얻는 순위와 같다).
- 승률 = 승 / (승 + 패). 머리 줄은 '최근 N전투 · W승 L패'(N 은 센 전투 수). 승 + 패가 0 이면 승률 '–'.
- 조회한 플레이어 줄은 `teams` 안에서 태그로 찾는다(대소문자 · `#` 정규화).

### 그 밖의 계산(프런트)

데이터 공백 문서 2절을 따른다: 결과형 `tier == null` 행 빼기(200 은 서버에만), 전체 대비 %p, 남은 시간(큰 단위 하나), 클럽 평균 · 빈자리 · 분포, 보유 × 시즌 통계 조인, 아이템 보유율 매칭(아이템 id · 버피 유형), 플레이어 브롤러 '최신순' = 브롤러 id 내림차순(지금과 같다). 전투 유형 · 모드 인자는 백엔드에 없어 **유형 칩 · 모드 셀렉트를 그리지 않는다**.

## 6. 디자인 시스템 들여오기

- **CSS 는 그대로**: `bundle.css`(`isg-` 클래스)가 컴포넌트 모양의 정본이다. Tailwind 4 는 화면 배치(시안의 `l-` 자리)와 토큰 유틸리티에만. 옛 `app/styles/*` · 옛 전역 규칙은 지운다.
- **동기화**: `scripts/sync-ds.mjs`(`pnpm ds:sync`)가 리포 뿌리 `design-system/` 에서
  - `tools/tokens.py check` 를 돌려 나온 `out/tokens.css` 를 `src/ds/styles/tokens.css` 로 옮긴다(토큰 값의 생성기는 이것 하나다). 옮길 때 `--font-sans` · `--font-game` 의 첫 글꼴 이름을 `next/font/local` 변수(`var(--font-pretendard)` · `var(--font-kobrawl)`)로 바꾸는 것 한 가지만 고친다(`next/font` 는 글꼴 이름을 바꾸어 싣기 때문). `out/tokens.css` 에 `@font-face` 는 없다(확인).
  - `project/components/bundle.css` 를 `src/ds/styles/bundle.css` 로(`@font-face` · `url()` 없음, 확인).
  - `tokens.css` 의 변수 이름에서 Tailwind `@theme inline` 별칭을 `src/ds/styles/theme.css` 로 만든다(값 없이 이름만): 색 `--color-<이름>: var(--<이름>)`, 모서리 `--radius-<n>`, 글꼴 `--font-sans` · `--font-game`. 간격은 `--spacing: 1px` 로 두어 Tailwind 숫자 유틸리티가 디자인 시스템 px 토큰과 같게 한다(`gap-12` = 12px = `--space-12`). 너비 기준은 Tailwind 기본 `lg`(1024px)가 디자인 시스템 경계와 같다.
  - 글꼴 서브셋 둘을 `app/fonts/` 로(디자인 시스템 판, Pretendard 는 `−` · `▲` · `▼` 가 더해진 판), 화면이 쓰는 Game 그림(상태 핀 · 정보 아이콘 등, 목록은 계획에서)을 `public/assets/` 로.
  - 산출물은 커밋한다(Amplify 는 `appRoot` 안만 본다). 머리에 원본 sha256 을 적고, `tests/ds-sync.test.ts` 가 원본이 있을 때 다시 만들어 대조한다.
- **레이어**(2026-12-08 시험 빌드로 확인 — `@container` · `@supports round()` · `:has()` · `@keyframes` · `paint-order` · `.isg-btn` 44개가 모두 남고 유틸리티가 `ds` 뒤):

  ```css
  @layer theme, base, ds, utilities;
  @import "tailwindcss";
  @import "../src/ds/styles/tokens.css" layer(base);
  @import "../src/ds/styles/theme.css";
  @import "../src/ds/styles/bundle.css" layer(ds);
  ```
- **글꼴**: `next/font/local` 로 Pretendard Variable(`--font-pretendard`) · KoBrawl Gothic(`--font-kobrawl`, 굵기는 토큰대로 500). 옛 Google Fonts 셋은 지운다. OG 렌더러의 글꼴(OTF · TTF)은 `src/web/og/` 로 옮기며 경로를 함께 고친다.
- **테마**: next-themes `ThemeProvider attribute="data-theme" forcedTheme="light" defaultTheme="light" enableSystem={false}`, `<html suppressHydrationWarning>`. 전환 스위치 없음. 다크 토큰은 생성 · 검증만 한다.
- **React 부품**(29개 문서의 자리):

  | 자리 | 부품 |
  |---|---|
  | `src/ds/components/` | Button · Card · DataTable(감싸개 · 정렬 머리 · 펼침 칸 · 행 링크) · Delta · Dialog · EventCard · FilterBar · FilterChip · ItemSlots · KeyMetric · ModeLabel · RarityLabel · ResultBadge · RoleFilter · SearchField · SegmentedControl · Select · StateView · Tabs · TierBadge · BrawlerAvatar · SearchDropdown · BrawlerInfoPopover |
  | `src/shell/` | AppHeader · BottomTabBar |
  | `app/brawlers/[id]/_components/` | BrawlerHero |
  | `app/players/[tag]/_components/` | RecentSummary |
  | `src/features/renewal/` | RefreshButton |
  | `src/features/tag-guide/` | TagGuide |

  - Radix 위에 얹는 다섯:
    - **Select**: Radix `Select` 를 쓰지 않는다(옵션으로 포커스를 옮겨 디자인 시스템 명세와 다르다). Radix `Popover`(포털 · 배치 · 바깥 닫기) 위에 직접 만든 `listbox` — 트리거에 포커스를 두고 `aria-activedescendant` + `data-active`. 포털로 띄우므로 메뉴의 최소 폭은 트리거 폭(Radix 변수)과 디자인 시스템의 `max(200px, 100%)` 를 함께 맞추고, 끝 정렬을 지킨다(FilterBar 의 가로 스크롤 상자에 잘리지 않게).
    - **SearchDropdown**: 링크 목록(listbox 아님), 입력에 포커스를 둔 채 화살표 · Enter · Esc, `aria-live` 안내. 떠 있는 모양은 `Popover`, 1024 미만 `/search` 는 포털 없이 문서 흐름.
    - **BrawlerInfoPopover**: `Popover`, 비모달, 1024 미만 하단 고정 배치. 브롤러 상세의 빌드 줄과 플레이어 브롤러 탭의 빌드 칸(`ItemSlots` 의 `isg-items-btn`)에서 연다. 데이터는 `features/brawler-info` 가 처음 열 때 받는다.
    - **하나만 고르는 묶음**(SegmentedControl · FilterChip · RoleFilter): `RadioGroup`.
    - **Dialog**: 가운데 모달 하나(브롤러 상세 '전체 보기', 태그 찾는 법, 피드백).
  - 부품은 문서(`design-system/project/components/<이름>/README.md`)의 마크업 · 클래스 · ARIA 를 그대로 낸다. **보드의 `data-shape` 처럼 모양을 고정하는 속성은 서비스에 옮기지 않는다** — 실제 화면 폭이 모양을 정한다.
  - 1024 모양 전환은 CSS 다. JS 로 화면 폭을 읽어 다른 마크업을 그리지 않는다. 예외 하나: 디자인 시스템이 두 폭에서 **다른 DOM 자리**에 두는 블록(브롤러 상세 머리의 지표 띠 `isg-keys` — 1024 이상은 머리 안 2칸, 미만은 지표 카드의 전투 수 줄 아래 3칸, 설계 문서 320행)은 두 자리에 모두 그리고 CSS 로 하나를 숨긴다(`display:none` 은 접근성 트리에서도 빠진다).
  - 상태 · 이벤트가 있는 잎에만 `"use client"`. 순수 마크업 부품은 서버 컴포넌트로 쓸 수 있게 둔다.
  - 통계 표를 범용 표 하나로 합치지 않는다. 화면마다 행을 짜고 DataTable 부품만 쓴다.

## 7. 화면과 보드, 수용 기준

| 화면 | 보드(`design-mockups/project/`) |
|---|---|
| 홈 | HomeMobile, HeaderDesktop(home), Main 의 홈 배치 |
| 공통 셸 | HeaderDesktop · TopBarMobile(root · sub · search) · TabBarMobile · FooterDesktop · FooterMobile |
| 브롤러 목록 | MetaDesktop · MetaMobile(다크 판은 참고) |
| 브롤러 상세 | BrawlerDesktop · BrawlerMobile · BrawlerMatchupsDialog |
| 이벤트 목록 · 상세 | MapsDesktop · MapsMobile · MapDesktop · MapMobile |
| 플레이어 배틀 · 브롤러 | PlayerDesktop · PlayerMobile · PlayerBrawlersDesktop · PlayerBrawlersMobile |
| 플레이어 · 클럽 없음 | PlayerNotFoundDesktop · PlayerNotFoundMobile(kind · state 조절) |
| 클럽 | ClubDesktop · ClubMobile |
| 랭킹 | RankingDesktop · RankingMobile |
| 통합 검색 | SearchDesktop · SearchMobile |
| 태그 찾는 법 | TagGuide |
| 404 · 오류 | NotFoundDesktop · NotFoundMobile · ErrorDesktop · ErrorMobile(브롤러 · 이벤트 상세의 404 는 대상별 StateView 문구) |
| 소개 · 약관 · 개인정보 | AboutDesktop · AboutMobile · TermsDesktop · TermsMobile |

- **헤더의 자리**: 루트 레이아웃은 하단 탭 · 푸터 · 피드백 대화상자만 둔다. 사이트 헤더(`src/shell` 의 `SiteHeader`)는 **각 페이지가** 보드가 쓰는 모양으로 그린다 — 홈은 데스크탑 home 모양 · 모바일 상단 바 없음, 목록 화면은 root, 상세 · 클럽 · 문서 화면은 sub(서버가 제목을 넘겨 첫 HTML 에 들어간다), `/search` 는 search. 모양은 보드의 `TopBarMobile` · `HeaderDesktop` 조절 값을 따른다.
- **수용 기준(화면마다)**:
  - 보드의 마크업이 기준이다. 섹션 차례 · `isg-` 클래스 · 문구(해요체) · ARIA 를 보드와 맞추고, 보드의 `l-` 배치는 Tailwind 로 옮긴다. 보드의 견본 값 대신 픽스처 API 의 값.
  - 360 · 390 · 768 · 1024 · 1440 에서 가로 넘침 0, 1024 미만 누름 칸 44px 이상, 포커스가 보인다. 1023 → 1024 로 넓혔을 때 모양이 바뀐다.
  - 빠진 백엔드 값(처치 · 사망 · 피해량, 밴, 이벤트별 짝, 상대하기 어려운 3명 묶음 열, 잘 맞는 이벤트(2026-12-27 에 채움), 랭킹 갱신 시각, 순위형 전체 전투 수, 전투 유형 · 모드)은 그 줄 · 열 · 칩을 그리지 않는다. 플레이어 머리의 클럽 배지는 고정 그림.
  - 광고는 데이터가 있는 화면의 콘텐츠 아래 · 사이에만. 홈 · 검색 · 404 · 오류 · 없음 · 소개 · 약관 · 개인정보 · 통계 준비 중에는 없다. 랭킹 세 주소는 랭킹 자리 하나를 같이 쓴다.
  - 상태 문구는 디자인 시스템 StateView 표(해요체, 마침표 없음). 토스트를 쓰지 않는다: 태그 복사는 아이콘이 바뀌고 `aria-live` 로 알린다, '더 보기' 실패는 목록 끝의 인라인 문구 + [다시 시도].
- **피드백 대화상자**(보드 없음): `features/feedback` 의 프로바이더를 루트 레이아웃에 두고 푸터 · 소개에서 연다. Dialog + 만족도 다섯 글자 칩(FilterChip, 지금 폼의 문구에서 이모지를 뺀 것) + 본문(1~2,000자, 앞뒤 공백 제거) + 인라인 성공 · 실패 문구.

## 8. 주소 · SEO

- 새 주소: `/rankings` · `/rankings/clubs` · `/rankings/brawlers`, `/search?q=`, `/players/[tag]/brawlers`(배틀 탭과 같은 layout · 같은 없음 처리 · 같은 동적 OG).
- 옛 주소: `/players` → `/rankings`, `/clubs` → `/rankings/clubs`, `/players/search` · `/clubs/search` → `/search`(쿼리 보존). **307 임시 리다이렉트**(`next.config.ts` `redirects`, `permanent: false`). 정확히 그 주소만(`/players/[tag]` · `/clubs/[tag]` 는 그대로).
- 사이트맵: 옛 랭킹 주소 대신 `/rankings*`, `/search` 는 noindex. 홈 JSON-LD `SearchAction` 은 `/search?q={search_term_string}`. 랭킹의 canonical 은 국가 없는 주소(지금도 국가와 상관없이 하나다).
- 플레이어 · 클럽 동적 OG 는 유지(도메인 호출은 `app/` 쪽 로더로).

## 9. 테스트

- 원칙 유지: 네트워크 경계만 MSW, 우리 코드는 모킹하지 않는다, 사용자 관점 쿼리.
- 자리: 단위 · 컴포넌트는 코드 옆, `tests/` 에는 setup · fixtures · integration · e2e · architecture · ds-sync. Vitest 가 `src/** · app/** · tests/**` 를 찾는다.
- 옛 테스트: 매퍼 · 계산 · 도구 테스트는 코드와 함께 옮긴다(기대값이 바뀐 것만 고친다). 옛 화면 컴포넌트 테스트와 옛 주소 E2E 는 옛 화면과 함께 지우고 새로 쓴다.
- **픽스처 API**: `scripts/e2e-mock-api.mjs` 가 고정 응답을 준다. `NEXT_PUBLIC_API_BASE_URL` 을 그 주소로 두고 `next build` · `next start` 를 한다(빌드의 서버 요청과 브라우저 요청이 같은 픽스처를 읽는다). 브라우저 요청을 위해 CORS(`OPTIONS` 포함)를 허용한다. 갱신 상태 전이(`none → running → delayed → completed · notFound · failed`)는 픽스처 서버의 시나리오로 정한다. 지금의 `/proxy-api` rewrite 와 `middleware.ts`(Origin 제거)는 운영 API 를 부르는 선택 실행 E2E 에만 남긴다.
- **픽스처는 합성하거나 지운다.** 운영 응답의 플레이어 닉네임 · 태그를 커밋하지 않는다. 통계 응답은 `design-mockups/notes/api-2026-12-06/` 를 출발점으로 쓸 수 있다.
- 작업 중의 빌드 확인은 픽스처 API 로 한다. 운영 API 로 몰아 부르지 않는다(기준선에서 일시 500 하나가 빌드를 깼다).
- E2E: 360 · 768 · 1024 · 1440 가로 넘침, 첫 HTML 의 지표 · 표 행(상세는 첫 요청 생성), 리다이렉트, 없음 화면의 네 경우(플레이어만 · 클럽만 · 둘 다 · 둘 다 없음), 갱신 전이.
- 검증 지표: `"use client"` 비율 대신 첫 HTML 의 지표 · 표 행, 상세 필터 전환 때 RSC 요청 0, 첫 JS 크기.

## 10. 의존성

- 제거: zustand · sonner · class-variance-authority · tailwind-merge · react-hook-form · @hookform/resolvers · zod · pretendard(devDep) · shadcn 생성물(`components.json`, `src/components/ui`) · 옛 Google Fonts 셋.
- 유지: React 19 · Next 15.5.29 · Tailwind 4 · TanStack Query 5 · radix-ui · lucide-react · clsx · next-themes(연결) · @next/third-parties · Vitest · MSW · Playwright.
- 추가: knip(스크립트 포함).
- 환경 변수 검증은 `src/lib/env.ts` 의 작은 함수로, 피드백 폼 검증은 손으로.

## 11. 진행 순서

각 단계가 끝날 때 typecheck · lint · test · build(픽스처 API)가 통과한다. 더하기 → 옮기기 → 지우기 순서. 옛 화면은 바뀔 때까지 빌드되면 되고, 중간 단계의 옛 화면 **모양**은 보장하지 않는다(옛 전역 CSS 변수 `--space-*` 가 새 토큰과 이름이 겹친다. 공개 전에 모두 바뀐다).

1. 픽스처 API · 빌드를 픽스처로 돌리는 스크립트 · Vitest 탐색 범위 · knip.
2. `src/lib` · `src/web` 세우기(HTTP 클라이언트 · env · cache · routes · tag · format · seo · og(글꼴 경로 포함) · 광고 · 분석 · 프로바이더 · shallowSearch).
3. `src/domains` 로 옮기기(10개 + `enums/` + `queryKeys.ts`, `pinImageUrl` · `mapImageUrl` · `BuffyType` 반영, 아이템 보유율 → statistics, 갱신 상태 모델, 매퍼 테스트 옮김). 옛 화면은 새 경로를 import 해 계속 빌드된다.
4. 경계 검사(ESLint 블록 + `tests/architecture.test.ts`)를 새 층에 건다.
5. 디자인 시스템 동기화 · 레이어 · 글꼴 · 테마.
6. `src/ds/components` 범용 부품.
7. Radix 다섯.
8. `src/features`(stats-filter · renewal · brawler-info · tag-guide · feedback · search).
9. `src/shell` + 루트 레이아웃 + 홈 · 소개 · 약관 · 개인정보 · 404 · 오류.
10. `/brawlers`.
11. `/brawlers/[id]`.
12. `/events` · `/events/[id]`.
13. `/players/[tag]` · `/players/[tag]/brawlers` · 없음 화면.
14. `/clubs/[tag]`.
15. `/rankings*`.
16. `/search`.
17. 주소 넘기기 · 사이트맵 · JSON-LD · 광고 자리.
18. 옛 코드 · 옛 테스트 · 패키지 지우기, 경계 검사를 전체로, `@app/*` 제거, knip 0, `frontend/AGENTS.md` 다시 쓰기(핵심만).
19. E2E · 전체 검증 · 화면 대조.

## 12. 위험과 막는 법

1. 첫 방문을 '게임에 없는 태그'로 오판 · 멈춘 갱신에 갇힘 → 5절 갱신 상태 모델(`none` · `delayed` 분리), 없음 화면 네 경우 MSW 테스트.
2. ISR 붕괴 · 해시 유실 → 4절 규칙 + 구조 테스트 + 첫 HTML 의 표 행 확인.
3. CSS 레이어 순서 · 변환 손상 → 6절 레이어 고정(시험 빌드 통과), 화면 작업 전에 빌드 CSS 확인.
4. 다른 조건 값의 잔존 · 키 섞임 → 같은 키에만 `initialData`, 전환 중 `aria-busy`, 플레이어 · 클럽 키 분리.
5. 최근 검색 재검증 폭주 · v2 호환 → 열 때 한 번, v2 → v3 이주 테스트.
6. 빌드가 운영 API 에 기대 흔들림 → 상세는 첫 요청 생성, 서버 GET 두 번 재시도, 작업 중 빌드는 픽스처 API. 상세의 첫 HTML 검증은 빌드 산출물이 아니라 첫 요청 뒤의 HTML 로 한다.
7. 갱신 직후 옛 값 → 갱신으로 바뀌는 서버 조회는 `no-store`.

## 13. 사람 대신 정한 것

틀리면 드는 비용과 함께. **PR 설명 맨 위**에 사용자에게 보이는 것(★)을 둔다.

| 결정 | 표 | 틀리면 |
|---|---|---|
| ★ 주소: `/rankings*` · `/search?q=` · `/players/[tag]/brawlers` | 3/3(사람 미확정) | 주소 되돌리기 + 리다이렉트 |
| ★ 옛 주소 리다이렉트는 307(임시) | C(N·K 308), 되돌리기 규칙 | 확정 뒤 308 로 한 줄 변경 |
| ★ 테마는 라이트 고정(다크는 준비만) | K(C·N 은 OS 추종), 덜 바뀌는 쪽 | 설정 한 줄 |
| ★ 1024 미만 홈 검색 칸 → 검색 화면 | 3/3(시안은 사람에게 물으려던 항목) | 홈 검색 동작 |
| ★ 토스트 없앰, 피드백 대화상자를 DS Dialog + 글자 칩 + 인라인 결과로 | 3/3 | 피드백 UI |
| ★ 통합 검색 백엔드 없이 프런트 조합, 통합 갱신 없음, `#` 없는 태그도 0건이면 불러오기로 이음 | N·K / 3/3 / K(3차 C·N·K 지지) | 뒤에 서버로 옮김 |
| ★ 랭킹은 ISR + 국가 · 브롤러 shallow(국가별 첫 HTML 제목은 없어진다) | N·K(C 는 서버 렌더). 처음엔 '덜 바뀌는 쪽'으로 서버 렌더를 골랐다가 3차에서 canonical 이 국가와 상관없이 하나라 실익이 없음을 확인하고 되돌림 | 렌더 방식 |
| ★ 플레이어 브롤러 탭 빌드 칸에서 정보 창을 연다 | C·K. 처음엔 열지 않기로 했다가 3차에서 '지금은 마우스로 아이템 이름이 보이는데 새 표의 행 링크가 그것을 막는다'를 확인하고 되돌림 | 작은 기능 하나 |
| 상세는 첫 요청 때 생성(빌드 때 미리 그리지 않음) | 3/3(3차) | 상세 첫 방문 한 번이 느리다 |
| `/brawlers` ISR 전환 | 3/3 | — |
| 경쟁전 랭크 등 공용 값은 `src/domains/enums`(백엔드 core-enum 과 같은 자리) | 조정자(K 는 season 도메인 + 방향 둘 추가) | 폴더 이동 |
| RHF · zod 제거 | N·K | 폼 · env 검증 손코드 |
| 셸 `src/shell`, 테스트 코드 옆 | N·K | 폴더 이동 |
| 한 곳 전용 DS 조립품은 소유 자리 | C·N | 옮김 |

## 14. 구현자에게 남기는 것

- 컴포넌트의 세부 props 이름, 화면 조립 파일의 쪼개기, 픽스처의 구체 값, 테스트 이름, Game 그림 복사 목록.
- 부품의 모양 · 클래스 · ARIA 는 디자인 시스템 README 가 기준이고, 화면 배치 · 섹션 차례 · 문구는 보드가 기준이다. 둘이 어긋나 보이면 `design-mockups/project/docs/DECISIONS.md` 와 디자인 시스템 설계 문서에서 나중 결정을 찾는다.
- 모드 색 · 이름 대응은 디자인 시스템 ModeLabel 의 `data-mode` 를 따른다(옛 `modeStyles.ts` 는 지운다).
