# 움직임 · 대기 피드백 다듬기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 누른 뒤 무반응과, 다시 받는 동안 조건 · 숫자가 어긋나는 순간을 메운다. DS 규칙 넷(A~D)과 프런트 상태 수정을 한 브랜치로 낸다.

**Architecture:**
- 대기 · 펼침의 시각 어휘는 `design-system/` 의 CSS · README 에서 먼저 정하고, `pnpm ds:sync` 로 프런트에 들인다.
- 프런트는 DS 부품의 props(`busy` · 링크 대기 잎 · `now`)를 늘린 뒤, 화면이 그 props 를 확정 데이터 기준으로 넘기게 고친다.

**Tech Stack:** Next 15.5 App Router · React 19 · TanStack Query 5 · Radix · Tailwind 4 · Vitest + MSW · Playwright, DS 도구(`design-system/tools/*.py`, `check.js`).

**Spec:** `docs/superpowers/specs/2026-12-09-motion-feedback-design.md`

## Global Constraints

- **실행 · 도구**
  - 모든 명령은 워크트리 루트 기준이다. 프런트는 `cd imstargg-frontend && /opt/homebrew/bin/pnpm <스크립트>` 로 돌린다.
  - 포트 3000 을 쓰지 않는다. E2E 는 `build:fixture` · `start:fixture`(3100) + 목 API(4010)다.
  - 같은 워크트리에서 Gradle 이나 Next 빌드를 동시에 돌리지 않는다.
- **DS**
  - `isg-` CSS 는 `design-system/css/*.css` 에서만 고친다. `imstargg-frontend/src/ds/styles/bundle.css` 를 손으로 고치지 않는다(`ds:sync` 로 들인다).
  - CSS 를 고친 뒤 `python3 design-system/tools/build_css.py` 로 빌드하고, 미리보기를 고쳤으면 `python3 design-system/tools/build_previews.py` 로 빌드한다.
  - 마지막에 `node design-system/tools/check.js` 가 모두 통과해야 한다.
  - `design-system/out/gen/*.py` 생성기는 돌리지 않는다(손으로 고친 미리보기를 덮어쓴다).
  - DS 문서 · 글에 낱말 '표본'을 쓰지 않는다(검사기가 막는다).
- **움직임 값**
  - 시간 토큰은 `design-system/css/00-base.css` 의 `html` 블록에 둔다: `--delay-busy: 0.15s`, `--dur-state: 0.15s`. 기존 `--dur-press 0.1s` · `--dur-reveal 0.18s` · `--dur-move 0.24s` · `--ease-move cubic-bezier(0.2, 0.8, 0.2, 1)` 는 그대로다.
  - 펼침 키프레임은 `@keyframes isg-reveal { from { opacity: 0; transform: translateY(var(--reveal-y, -4px)); } }` 로 변수화한다. 공용 클래스 `.isg-reveal { animation: isg-reveal var(--dur-reveal) var(--ease-move); }` 를 둔다.
  - `prefers-reduced-motion: reduce` 에서는 회전 · 이동 · 펼침을 끈다(`animation: none` · `transition: none`). 대기 · 완료의 정적 표시(바탕 · 글자색 · 띠 · 멈춘 아이콘)와 `--delay-busy` 지연은 남긴다.
- **금지**
  - 저절로 움직이는 새 것(진행 막대 · 반짝임)을 넣지 않는다. 새 회전은 기존 `isg-spin`(진행 아이콘)만 쓴다.
  - 숫자 굴림 · 튕김 · 크기 키우기 · 흐림을 쓰지 않는다. 새 의존성을 넣지 않는다.
  - 대화상자 · 셀렉트 · 검색 드롭다운 · 데스크탑 정보 창에는 열림 움직임을 넣지 않는다.
- **첫 HTML:** 서버 렌더와 수화 첫 렌더에는 대기 · 완료 표시가 없다. ISR 쪽의 마크업과 `prefetch={false}` 는 그대로다. `loading.tsx` 를 만들지 않는다.
- **문구:** 해요체, 마침표 없음. 정한 문구는 "갱신했어요"(완료), "전투 {n}개를 더 불러왔어요"(더 보기 성공 알림, 화면 밖 글자)다. 화면에 부연 문장을 더하지 않는다.
- **층 규칙:** `imstargg-frontend/AGENTS.md` 를 따른다. `src/ds` 는 React · radix-ui · lucide-react · clsx · `next/link` · `lib` · `ds` 만 쓴다. 쿼리 키는 `src/domains` 한 곳에서만 만든다.
- **테스트:** 바꾸는 동작마다 먼저 실패하는 테스트를 쓴다(CSS 만 바꾸는 것은 DS 검사기와 미리보기가 시험이다). 구현자는 커밋 · amend · stash · push 를 하지 않는다. 커밋은 조정자가 한다.

## Review Focus

1. 150ms 안에 끝나는 응답 · 이동에서는 대기 표시(바탕 · 띠 · 글자색 · 아이콘)가 한 프레임도 보이지 않아야 한다.
2. 연달아 하는 동작에서 낡은 표시가 남지 않아야 한다.
   - 필터를 연달아 바꿈
   - 갱신을 다시 누름
   - 복사를 다시 누름
   - 이동 중 다른 링크를 누름
   - 뒤로가기
3. 움직임 줄이기 설정에서 회전 · 펼침 · 이동은 멈추고, 대기 · 완료의 정적 표시와 낭독은 그대로여야 한다.
4. 서버 HTML · 수화 첫 렌더에 대기 · 완료 · 자리 표시 상태가 섞이지 않아야 한다(ISR 쪽 첫 HTML 그대로).
5. 진행 중 버튼이 사라지거나 바뀔 때 포커스가 문서 처음으로 빠지지 않아야 한다. 완료 · 더 보기 알림은 한 번만 읽혀야 한다.

---

### Task 1: DS 규칙 · CSS · 미리보기 (+ 프런트 동기화)

**Files:**
- Modify
  - CSS: `design-system/css/{00-base,DataTable,Card,Select,BottomTabBar,Tabs,AppHeader,EventCard,RoleFilter,SearchDropdown,SearchField,BrawlerInfoPopover,StateView,RefreshButton}.css`
  - README: `design-system/project/README.md`(상태 · 움직임 절, 117줄 스크롤 여백), `design-system/project/components/{RefreshButton,StateView,Button,DataTable,RoleFilter,SearchDropdown,SearchField,BrawlerInfoPopover,Card,BottomTabBar,Tabs,AppHeader,EventCard}/README.md`
  - 미리보기: `design-system/previews/*.html`
- Generated
  - `design-system/project/components/bundle.css`, `design-system/project/components/*/preview.html`(빌드 결과)
  - `imstargg-frontend/src/ds/styles/bundle.css`(`ds:sync`)

**Interfaces (Produces — 뒤 태스크가 이 이름을 쓴다):**
- 토큰 · 키프레임
  - `--delay-busy` · `--dur-state`
  - `.isg-reveal`(펼침 공용 클래스) · `--reveal-y`
- 링크 대기 표지: 링크 안에 그려지는 `<span class="isg-pending" aria-hidden="true"></span>` 이다. 이것을 품은 다음 요소가 `:has(.isg-pending)` 로 대기 모양이 된다.
  - `.isg-table__row`
  - `.isg-tab`
  - `.isg-tabbar__item`
  - `.isg-header__nav-link`(실제 클래스는 AppHeader.css 를 따른다)
  - `.isg-event`
- 아이콘 대기: 대기 중 진행 아이콘에 `isg-icon isg-icon--pending` 를 단다. `--delay-busy` 동안은 보이지 않다가 나타나 돈다. 움직임 줄이기에서는 멈춘 채 보인다.
- 다른 대기 모양
  - `.isg-roles[aria-busy="true"]` · `.isg-searchdrop[aria-busy="true"]` · `.isg-search[aria-busy="true"]`
- 자리 표시 · 갱신 상태
  - `.isg-skeleton--now`(300ms 지연 없는 자리 표시)
  - `.isg-refresh[data-state="done"]`

- [ ] **Step 1: README 규칙부터 고친다.**
  - `project/README.md` "상태" 절: 다시 받는 중의 띠 · 글자는 `--delay-busy` 뒤에 보이고 해제는 즉시다. 쪽 이동 대기의 어휘를 적는다.
  - "움직임" 절의 펼침 범위:
    - 표 펼친 행
    - 전투 행 팀 상세
    - 접는 카드 본문
    - 1024 미만 하단 정보 창(아래에서)
  - 대화상자 · 셀렉트 · 검색 · 데스크탑 정보 창은 즉시 열린다는 것을 적는다.
  - 움직임 줄이기 문장: 회전 · 이동 · 펼침 정지, 대기 지연과 정적 표시는 유지.
  - 117줄 스크롤 여백 규칙은 그대로 두고 CSS 로 구현한다.
- [ ] **Step 2: 컴포넌트 README 를 고친다.**
  - RefreshButton: 상태 표에 '완료 | 전적 갱신(클럽 갱신) | 갱신했어요' 를 더한다. 루트는 `data-state="done"` 이다.
  - Button: 아이콘 없는 진행 중이면 앞에 `loader-circle` 이 생겨 돈다.
  - StateView: 이미 값이 있던 머리 지표를 다시 받을 때만 `isg-skeleton--now` 를 쓴다(DS 결정 D).
  - DataTable: 다시 받는 중 지연, 행 대기 모양, 펼침 꺾쇠 · 정렬 화살표 0.15초 회전.
  - 나머지(RoleFilter · SearchDropdown · SearchField · BrawlerInfoPopover · Card · BottomTabBar · Tabs · AppHeader · EventCard): 각자의 대기 · 펼침 · 누름 규칙을 한두 줄씩 적는다.
- [ ] **Step 3: CSS 를 고친다.**
  - `00-base.css`
    - 토큰 둘, 변수화한 `isg-reveal`, `.isg-reveal`, `.isg-icon--pending`(지연 뒤 보임 + `isg-spin`)을 넣는다.
    - `html` 의 `scroll-padding-top` 은 위에 붙는 것의 높이다. 실제 sticky 요소를 찾아 그 높이를 쓴다.
    - `scroll-padding-bottom` 은 1024 미만에서 `calc(57px + env(safe-area-inset-bottom))` 이다.
    - 움직임 줄이기 블록에 Card · Select · DataTable 꺾쇠와 정렬 화살표의 `transition: none` 을 넣는다.
  - `DataTable.css`
    - 기본 `th` 에 `box-shadow: inset 0 -2px 0 transparent`, `td` · 순위에 `transition: color 0s` 를 둔다.
    - `[aria-busy="true"]` 에서는 띠와 글자를 `transition: … var(--dur-state) ease-out var(--delay-busy)` 로 바꾼다.
    - 움직임 줄이기에서는 지속 시간만 0s 다.
    - `.isg-table__toggle .isg-icon` · `.isg-table__sort-on` 에 `transition: transform var(--dur-state)` 를 준다.
    - `.isg-table__row:has(.isg-pending)` 는 눌린 바탕 + 글자 `ink-3` + `cursor: progress` 다. 들어갈 때만 `--delay-busy` 지연이다.
  - `RoleFilter.css`: 다시 받는 중에는 고르지 않은 칸의 승률 · 수를 `ink-3` 로 둔다(같은 지연). 고른 칸 대비는 유지한다.
  - `Tabs.css` · `AppHeader.css`
    - 대기 링크는 활성 색 + 아래 정적 2px 띠(`currentColor`)다. 굵은 폭 예약은 흔들지 않는다.
    - AppHeader 메뉴 링크에는 `color` 전환 `var(--dur-state)` 를 준다.
  - `BottomTabBar.css`: `:active` 바탕 `surface-hover`, 색 전환 `var(--dur-state)`, 대기 탭 모양.
  - `EventCard.css`: 대기 카드는 눌린 바탕을 유지하고, 남은 시간 칩 반대쪽 모서리에 같은 배지 위로 16px 진행 아이콘을 둔다.
  - `SearchDropdown.css`: `aria-busy` 일 때 묶음마다 56px 덩어리 한 줄 자리.
  - `SearchField.css`: `aria-busy` 일 때 앞 아이콘 자리에 진행 아이콘.
  - `BrawlerInfoPopover.css`: `@media (max-width: 1023.98px)` 에서 `.isg-popover` 에 `--reveal-y: 4px` 와 `.isg-reveal` 와 같은 애니메이션을 준다. 데스크탑에는 주지 않는다.
  - `Card.css`: `.isg-card--fold[open] > .isg-card__body` 에 펼침을 준다(실제 본문 클래스는 Card.css 를 따른다).
  - `StateView.css`: `.isg-skeleton--now { animation: none; }`
  - `RefreshButton.css`: `data-state="done"` 문구 모양이 필요하면 넣는다.
- [ ] **Step 4: 미리보기에 새 상태 견본을 더한다.** 검사기가 보지 못하는 조합이 없게 한다.
  - DataTable: 대기 행 · 다시 받는 중 표
  - Button: 글자만 있는 진행 중
  - Tabs · BottomTabBar · AppHeader · EventCard: 대기
  - RoleFilter · SearchDropdown · SearchField: 다시 받는 중
  - RefreshButton: 완료
  - StateView: `--now`
  - 아이콘은 `<svg data-icon="loader-circle">` 로 쓴다.
- [ ] **Step 5: 빌드와 검사**
  - 실행: `python3 design-system/tools/build_css.py && python3 design-system/tools/build_previews.py && node design-system/tools/check.js`
  - Expected: 모든 대상 통과(실패 0)
- [ ] **Step 6: 프런트에 동기화**
  - 실행: `cd imstargg-frontend && /opt/homebrew/bin/pnpm ds:sync && /opt/homebrew/bin/pnpm ds:sync --check && /opt/homebrew/bin/pnpm test:run`
  - Expected: `--check` 차이 0, 테스트 통과(이 태스크는 TSX 를 바꾸지 않는다)
- [ ] **Step 7:** 보고서에 바꾼 규칙 문장, 새 클래스 목록, 검사기 출력의 끝 줄을 적는다(커밋은 조정자).

### Task 2: DS 부품과 셸의 대기 · 펼침 props

**Files:**
- Create: `imstargg-frontend/src/ds/components/LinkPending.tsx`(+ test)
- Modify
  - DS 부품: `src/ds/components/{Button,DataTable,Tabs,EventCard,SearchField,SearchDropdown,RoleFilter,StateView,index}.tsx`
  - 셸 · 공통: `src/shell/{BottomTabBar,AppHeader}.tsx`, `src/web/useRowMove.ts`
  - 각 테스트 파일

**Interfaces:**
- Consumes: Task 1 의 클래스(`isg-pending` · `isg-icon--pending` · `isg-skeleton--now` · `aria-busy` 모양).
- Produces
  - `LinkPending()`
    - `"use client"`. `next/link` 의 `useLinkStatus()` 를 읽는다.
    - `pending` 이면 `<span className="isg-pending" aria-hidden="true" />`, 아니면 `null` 을 그린다.
    - `Link` 의 자손으로만 쓴다.
  - `LinkPendingIcon({ icon }: { icon: LucideIcon })`: 평소에는 `icon` 을 그리고, 대기 중에는 같은 자리에 `LoaderCircle`(`isg-icon isg-icon--pending`)을 그린다.
  - `Button`: `busy && !icon` 이면 `LoaderCircle` 을 아이콘으로 그린다. 그 밖의 동작은 그대로다.
  - `DataTable` 의 행 링크: 빈 `Link` 안에 `<LinkPending />` 을 둔다. 링크 이름 · 누를 영역은 그대로다.
  - `Tab` · `EventCard`: 링크 안에 `<LinkPending />`.
  - `BottomTabBar` · `AppHeader`: 메뉴 링크 안에 대기 표지를 둔다. 하단 탭 아이콘은 `LinkPendingIcon` 이다.
  - `SearchField`: `busy?: boolean`. `label.isg-search` 에 `aria-busy`, 앞 아이콘은 진행 아이콘이다.
  - `SearchDropdown`: `busy?: boolean`. `.isg-searchdrop` 에 `aria-busy`, 묶음마다 덩어리 한 줄이다(그리는 자리는 기존 패널 구조를 따른다).
  - `RoleFilter`: `busy?: boolean`. `.isg-roles` 에 `aria-busy`.
  - `Skeleton`(StateView): `now?: boolean` → `isg-skeleton--now`.
  - `useRowMove`
    - 움직임 줄이기(`matchMedia("(prefers-reduced-motion: reduce)")`)면 측정 · 클래스 · rAF 없이 바로 끝난다.
    - 본 행 바로 뒤의 보이는 `.isg-table__detail` 행은 같은 `--move-y` 로 함께 움직인다.
    - `capture` 를 밖에서 부를 수 있는 지금 모양을 유지한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `LinkPending.test.tsx`: `next/link` 의 `useLinkStatus` 를 `vi.mock` 으로 `{ pending: true/false }` 로 바꿔, 표지 · 아이콘 교체를 본다.
  - `Button.test.tsx`: 아이콘 없는 `busy` 에 `svg` 하나가 생기고, `busy` 가 아니면 없다.
  - `DataTable` · `Tabs` · `EventCard` · `BottomTabBar` · `AppHeader`: 대기면 `.isg-pending` 이 링크 안에 있다.
  - `SearchField` · `SearchDropdown` · `RoleFilter`: `busy` 면 `aria-busy="true"`.
  - `StateView`: `now` 면 `isg-skeleton--now`.
  - `useRowMove`: 줄이기에서 `isg-move` 클래스가 붙지 않는다. 펼친 상세 행도 `--move-y` 를 받는다.
- [ ] **Step 2: 실패를 본다.** 실행: `cd imstargg-frontend && /opt/homebrew/bin/pnpm test:run src/ds src/shell src/web`. Expected: 새 테스트 실패.
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 검사한다.**
  - 실행: `/opt/homebrew/bin/pnpm typecheck && /opt/homebrew/bin/pnpm lint && /opt/homebrew/bin/pnpm knip && /opt/homebrew/bin/pnpm test:run`
  - Expected: 모두 통과. `knip` 0. `LinkPendingIcon` 을 아직 아무도 안 쓰면 BottomTabBar 에서 쓰게 해 0 을 맞춘다.

### Task 3: 검색 · 뒤로가기 이동 대기, 진행 중 버튼 연결, 태그 복사

**Files:**
- Modify
  - 검색 · 셸 · 복사: `src/features/search/HeaderSearchField.tsx`, `src/shell/BackButton.tsx`, `src/features/tag-copy/TagCopyButton.tsx`
  - 오류 [다시 시도] · 더 보기 버튼이 있는 모든 화면 파일(`rg -n "다시 시도|더 보기" app src --glob '!*.test.*'` 로 찾는다). 적어도 다음을 포함한다.
    - `app/brawlers/_components/BrawlersScreen.tsx`
    - `app/brawlers/[id]/_components/{BrawlerScreen,BuildCard,RankingCard,MatchupCard}.tsx`
    - `app/events/_components/EventsScreen.tsx`
    - `app/events/[id]/_components/{ResultStats,RankStats}.tsx`
    - `app/players/[tag]/_components/{PlayerBrawlersScreen,BattleList}.tsx`
    - `app/rankings/_components/RankingResult.tsx`
    - `app/search/_components/{PagedGroups,SearchGroups,SearchScreen}.tsx`
  - 각 테스트

**Interfaces:**
- Consumes: Task 2 의 `SearchField busy` · `Button` 자동 진행 아이콘.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `HeaderSearchField` 의 제출 · 드롭다운 선택: `router.push` 를 `startTransition` 안에서 부르고, 대기 동안 `SearchField` 가 `aria-busy`.
    - 드롭다운 행을 누르면 드롭다운은 지금처럼 닫히고, 대기는 검색 칸이 이어받는다.
    - 홈 [검색] 버튼은 `busy={isPending}`.
  - `BackButton`: 이동을 `startTransition` 으로 하고, 대기 중 아이콘이 진행 아이콘이다.
  - 오류 [다시 시도]: 누르면 `busy` 가 되고 중복 누름이 막힌다(쿼리의 `isFetching` 을 쓴다). 더 보기 실패 뒤 다시 시도도 같다.
  - `TagCopyButton`
    - 2초 안에 다시 복사에 성공하면 그때부터 2초를 다시 센다(시도 번호로).
    - 늦게 끝난 앞 시도가 최신 표시를 덮지 않는다.
    - 실패하면 아이콘이 `CircleAlert` 로 2초간 바뀐다. 색은 DS 의 하락 색이고, 기존 `aria-live` 문구는 유지한다.
- [ ] **Step 2: 실패를 본다.**
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 검사한다.** 실행: `typecheck && lint && knip && test:run`. Expected: 모두 통과.

### Task 4: 다시 받는 동안 확정 조건으로 그리기 (브롤러 목록 · 랭킹 · 이벤트 순위 · 역할 칸 · 보유 브롤러 정렬 · 머리 지표)

**Files:**
- Modify
  - 브롤러 목록: `app/brawlers/_components/{BrawlersScreen,BrawlersTable}.tsx`
  - 랭킹: `app/rankings/_components/{RankingResult,RankingTable,PlayerRankingScreen,ClubRankingScreen,BrawlerRankingScreen}.tsx`
  - 이벤트 순위: `app/events/[id]/_components/RankStats.tsx`
  - 플레이어 브롤러 탭: `app/players/[tag]/_components/{PlayerBrawlersScreen,OwnedBrawlersTable}.tsx`
  - 브롤러 상세 머리: `app/brawlers/[id]/_components/{BrawlerScreen,BrawlerHero}.tsx`
  - 각 테스트(+ `_lib` 순수 함수가 생기면 그 테스트)

**Interfaces:**
- Consumes: Task 2 의 `RoleFilter busy` · `Skeleton now` · `useRowMove`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - 브롤러 목록
    - 다시 받는 동안 메타 줄(전투 수 · 마지막 전투 시각)은 보이는 데이터의 조건(앞 패치)을 가리킨다.
    - 펼친 행의 상대 통계 조건도 보이는 데이터의 조건이다.
    - 앞 결과가 0행이어도 받는 동안에는 '초기화' 빈 화면이 아니라 불러오는 중이다. 새 결과가 0행으로 확정되면 그때 빈 화면이다.
  - 랭킹 셋: 40행까지 펼친 뒤 국가 · 브롤러를 바꾸면, 받는 동안 40행 · 앞 표 이름이 유지된다. 새 결과가 오면 20행 · 새 이름으로 한 번에 바뀐다.
  - 이벤트 순위(`RankStats`): 표 · 메타가 같은 확정 조건이다.
  - 플레이어 브롤러 탭
    - 시즌 · 유형을 바꾸는 동안 `RoleFilter` 가 `busy`.
    - `FilterSort` 로 정렬을 바꿀 때도 `capture()` 를 먼저 부른다.
  - 브롤러 상세 머리
    - 처음 진입 로딩은 지금처럼 300ms 지연 자리 표시다.
    - 값을 본 뒤 캐시 없는 조건으로 바꾸면 `Skeleton now` 로 즉시 자리 표시를 보인다. 티어 칸 · 지표 · 보조 줄 · 메타 줄의 높이는 받는 동안에도 같다.
    - 앞 조건 숫자는 남기지 않는다(현재 정책 유지).
- [ ] **Step 2: 실패를 본다.**
- [ ] **Step 3: 구현한다.** 원칙: "요청 중 조건"과 "보이는 데이터의 조건"을 나눠 들고, 화면 글자는 뒤의 것으로 그린다. TanStack 의 `isPlaceholderData` 동안 앞 조건을 기억해 둔다.
- [ ] **Step 4: 검사한다.** 실행: `typecheck && lint && knip && test:run`. Expected: 모두 통과.

### Task 5: 플레이어 — 갱신 완료 · 전투 복구 · 팀 상세 펼침 · 더 보기 알림

**Files:**
- Modify
  - 갱신: `src/domains/renewal/queries.ts`, `src/features/renewal/RefreshButton.tsx`
  - 플레이어 전투: `app/players/[tag]/_components/{BattleList,BattlesTab,BattleRow,PlayerHeader,RecentPlayerUpdate}.tsx`(필요한 것만)
  - 각 테스트

**Interfaces:**
- Consumes: Task 1 의 `.isg-reveal` · `.isg-refresh[data-state="done"]`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `useRenewal` 완료 판정
    - 진행 → `completed` 일 때만 무효화 + `onCompleted` 를 부른다. 진행 → `failed` · `none` 에서는 부르지 않는다.
    - POST 응답이 바로 `COMPLETED` 인 경우에도 한 번 부른다.
  - `RefreshButton`
    - 이 화면에서 사용자가 누른 갱신이 완료되면 `data-state="done"` 과 문구 "갱신했어요"가 된다.
    - 늘 마운트된 `role="status"` 화면 밖 글자가 "갱신했어요"를 한 번 낸다.
    - 다시 누르거나 태그가 바뀌면 지운다.
    - 처음부터 완료 상태로 들어온 화면은 지금처럼 '최근 업데이트'다.
  - `BattleList`: 새 데이터를 받으면 "n분 전"의 기준 시각(`now`)을 다시 잡는다.
  - `BattlesTab` · 머리
    - 서버 첫 쪽이 실패(null)했다가 클라이언트 다시 시도로 성공하면, 요약 · 모드별 승률 · 머리 최근 지표('–' → 값)가 그 데이터로 그려진다.
    - 성공 전에는 지금처럼 숨김 · '–' 다.
  - `BattleRow`: 팀 상세 패널 안쪽에 `isg-reveal` 이 있다(열 때만 보이므로 열림마다 재생된다).
  - 더 보기: 사용자가 누른 더 보기가 성공하면 화면 밖 글자로 "전투 {n}개를 더 불러왔어요"를 한 번 낸다(n = 실제로 붙은 수).
- [ ] **Step 2: 실패를 본다.**
- [ ] **Step 3: 구현한다.** 갱신 요청을 가리는 키는 응답의 요청 · 완료 시각으로 정하고 근거를 주석에 적는다.
- [ ] **Step 4: 검사한다.** 실행: `typecheck && lint && knip && test:run`. Expected: 모두 통과.

### Task 6: E2E 와 전체 검증

**Files:**
- Modify: `imstargg-frontend/e2e/*.spec.ts`(기존 파일에 더함)

- [ ] **Step 1: E2E 를 더한다.**
  - 랭킹 40행 → 국가 변경 중 40행 유지 → 새 결과 20행
  - 브롤러 목록 필터 변경 중 메타 줄이 앞 조건
  - 플레이어 갱신 완료 뒤 "갱신했어요"
  - 움직임 줄이기 에뮬레이션(`page.emulateMedia({ reducedMotion: "reduce" })`)에서 하단 정보 창이 바로 제자리
- [ ] **Step 2: 전체를 돌린다.**
  - 실행: `cd imstargg-frontend && /opt/homebrew/bin/pnpm typecheck && /opt/homebrew/bin/pnpm lint && /opt/homebrew/bin/pnpm knip && /opt/homebrew/bin/pnpm test:run && /opt/homebrew/bin/pnpm build:fixture && /opt/homebrew/bin/pnpm test:e2e --retries=0`
  - Expected: 모두 통과
- [ ] **Step 3:** `node design-system/tools/check.js` 와 `pnpm ds:sync --check` 를 마지막으로 한 번 더 돌린다. Expected: 통과 · 차이 0.

### Task 7: 미룬 후속 넷 (최종 리뷰에서 미룬 것, 사람 지시 "미룬 후속 넷도 이어서")

**Files:**
- Modify
  - 공통: `imstargg-frontend/src/web/queryFailed.ts`(+ test)
  - 이것을 쓰는 화면: `app/players/[tag]/_components/PlayerBrawlersScreen.tsx`, `app/rankings/_components/{PlayerRankingScreen,ClubRankingScreen,BrawlerRankingScreen,RankingResult,RankingTable}.tsx`, `app/brawlers/_components/BrawlersScreen.tsx`, `app/brawlers/[id]/_components/{BrawlerScreen,RankingCard,MatchupSection,MatchupCard,BuildCard}.tsx`, `app/events/_components/EventsScreen.tsx`, `app/events/[id]/_components/{RankStats,ResultStats}.tsx`
  - DS: `design-system/css/RoleFilter.css`(+ README 한 줄, 빌드 · check.js · `ds:sync`)
  - 각 테스트

**Interfaces:**
- Produces: `src/web/queryFailed.ts` 의 훅 `useRetry(query)`
  - 돌려주는 것: `{ failed, retrying, retry, data, focusRef }`. 이름은 구현자가 다듬어도 되지만 한 곳에서 정한다.
  - `retrying`: 사용자가 [다시 시도]를 눌러 시작한 받기가 끝날 때까지만 참이다.
  - `failed`: (실패했고 진짜 값이 없음) 또는 `retrying`. 캐시의 `errorUpdateCount` 를 읽지 않는다.
  - `data`: 다시 시도하는 동안 앞 조건의 값을 숨긴 값이다.
  - `focusRef`: 사용자가 누른 다시 시도가 성공했고 포커스가 `<body>` 로 빠져 있으면, 붙인 요소(카드 · 절 제목, `tabIndex={-1}`)로 포커스를 옮긴다.

- [ ] **Step 1: 실패하는 시험을 쓴다.**
  - 실패했던 조건으로 돌아오기: A → B 실패 → C → B(캐시에 오류만 남은 키)로 돌아오면, 저절로 다시 받는 동안 오류 카드가 아니다. 받는 중(앞 표 바쁨 또는 덩어리)이고, 그 받기가 다시 실패하면 그때 오류 카드다. 대표 화면 둘(브롤러 목록 · 랭킹)과 훅 단위 시험이다.
  - 다시 시도 동안: 지금처럼 오류 카드와 진행 중 [다시 시도]가 그 자리에 남는다(기존 시험이 계속 통과).
  - 성공 뒤 포커스: [다시 시도]를 눌러 성공하면 포커스가 그 카드 · 절의 제목으로 간다. 받는 동안 다른 곳으로 옮긴 포커스는 빼앗지 않는다.
  - 역할 칸: 다시 받는 중에 역할을 바꿔도, 풀린 칸의 승률 · 전투 수는 한 프레임도 바탕과 같은 색이 되지 않는다.
    - 들어가는 흐림만 `--delay-busy` 지연이고, 칸이 풀리는 순간의 색은 바로 정해진다.
    - CSS 만으로 한다. 예: 흐림을 전환 대신 지연 애니메이션(`to { color: var(--ink-3) }`, fill both)으로 두어, 지연 동안에는 바탕에 맞는 기본 색이 바로 보이게 한다.
    - 확인은 미리보기 프로브(실제 시각)로 프레임을 재서 보고서에 적는다.
  - 랭킹 표 다시 세우기 포커스: 받는 동안 포커스가 앞 표 안(행 링크 · [더 보기])에 있었으면, 새 결과로 표를 다시 세울 때 새 표의 제목(또는 첫 행 링크)으로 옮긴다. 표 밖에 있던 포커스는 건드리지 않는다.
- [ ] **Step 2: 실패를 본다.**
- [ ] **Step 3: 구현한다.** 화면마다 `isFailed` · `currentData` 를 `useRetry` 로 바꾼다. 쓰는 곳이 없어지면 옛 함수를 지운다(knip 0).
- [ ] **Step 4: 검사한다.** 실행: `typecheck && lint && knip && test:run`, DS 를 바꿨으면 `check.js` · `ds:sync --check`, 마지막에 `build:fixture && test:e2e --retries=0`. Expected: 모두 통과.
