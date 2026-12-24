# 프런트 개편 디자인(화면 시안) Implementation Plan

> 참고본 폴더 `design-mockups/ref/` 는 2026-12-24 에 지웠다. 커밋 `e64beec7` 에 그대로 있다.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 와이어프레임 V65 의 화면을 디자인 시스템 V14 로 칠한 데스크탑·모바일 시안을 새 Design 캔버스에 그리고 사람 승인을 받는다.

**Architecture:** 디자인 시스템에 브롤러 핀 모양을 먼저 더해 다시 게시한다. 새 Design 캔버스에 디자인 시스템을 설치하고, 공통 조각 보드(헤더·하단·상단 바·하단 탭)를 `<dc-import>` 로 불러오는 화면 보드를 단계별로 그린다. 단계마다 원본 검사 도구와 렌더 확인을 거쳐 사람 승인을 받는다.

**Tech Stack:** Design 타입 아티팩트(`.dc.html`, `canvas.json`), claude-artifacts 도구(`create_from_type`·`publish_files`·`copy_file`·`upload_asset`·`edit_version`), 디자인 시스템 원본 도구(`uv run python3`, `node`), Node 내장 테스트(`node --test`), 내장 브라우저 창(렌더 확인).

**Spec:** `docs/superpowers/specs/2026-12-03-frontend-design-mockups-design.md`

## Global Constraints

- 보드의 색·글자·간격·모서리·그림자·크기는 `var(--토큰)`, 글자 스타일 클래스(`title-1`…`metric-sm`), `isg-` 클래스에서만 온다. 토큰이 없는 레이아웃 기하(그리드 열 비율, 최소 열 폭)만 숫자로 둔다.
- 화면에 설명·범례·조작 안내 문장을 두지 않는다. 열 제목·지표 이름·값·필터 값·상태 문구만 둔다.
- 1024 아래(모바일 보드)에서 누를 수 있는 것은 44px(`touch-min`) 이상이다.
- 모바일 버튼은 글자 폭이고, 가로 스크롤이 없다.
- 노랑은 로고·P1 띠(`isg-kpi`)·S 티어(`isg-tier--s`)에만 쓴다. 보드 원본은 `--brand`·`--p1-*`·`--tier-s-*` 를 직접 쓰지 않는다.
- 노하우(티어 산정·집계 기준·데이터 처리)를 싣지 않는다. '30회 이상' 캡션, '표본 부족' 범례를 두지 않는다.
- CDN 그림은 이름표 자리표시이고, 프런트 에셋(`imstargg-frontend/public/assets`, develop `a8874728`)은 실제 그림이다(spec 4장). 2026-12-05 부터 브롤러 초상·핀은 CDN 에서 받은 실제 그림이다(디자인 결정 기록 8장, 사람 결정). 나머지 CDN 그림은 2단계 공통 절을 본다.
- 핀은 행에 덧붙는 브롤러 묶음에만, 행·화면의 주인 브롤러는 초상이다(spec 5장). 초상은 자르지 않는다(디자인 결정 기록 9장).
- 문구와 예시 숫자는 와이어프레임 보드와 와이어프레임 `docs/SPEC.md` 6장 그대로다.
- 이모지 금지, 아이콘은 lucide 선 아이콘(인라인 SVG, `stroke="currentColor"`).
- 커밋 시각은 평일 09~18시(KST) 밖이다. 아침으로 옮길 때는 08시 이전이고, 미래 시각은 쓰지 않는다. push·PR 은 하지 않는다.
- 아티팩트 게시는 한 번에 하나씩이고, 매번 직전 결과의 판(`base_version`)을 쓴다.

## Review Focus

- 다크 보드: 밝은 보드를 불러와 `theme="dark"` 만 넘겼을 때, 헤더 띠 밖의 모든 면(바탕·카드·표·셀렉트 목록)이 다크 값으로 바뀌어야 한다. 흰 면이 남으면 실패다. Task 8 의 렌더 확인이 두 테마를 대조한다.
- 360 폭 모바일: 셀렉트 세 개, 긴 브롤러 이름('엘 프리모'), 핀 + 이름 펼친 행이 가로 스크롤 없이 접히거나 말줄임으로 끝나야 한다. Task 8 이 360 폭을 잰다.
- 공통 조각 값: 헤더의 현재 메뉴와 하단 탭의 현재 칸이 화면마다 맞게 켜져야 한다(브롤러 목록은 '브롤러'). Task 5 의 조각 시험 보드와 Task 8 렌더 확인이 본다.
- 자리표시와 실제 그림의 구분: 24·36px 초상(희귀도 + 첫 글자)과 핀(바탕 없는 점선 + 첫 글자)이 한 행에서 한눈에 다르게 보여야 한다. Task 6·7 의 원본 검사가 클래스를, Task 8 이 모양을 본다.
- 2단계 360 폭: 3인 조합 짝 초상 둘(106px) 옆 이름, 모바일 전투 행 둘째 줄, 이벤트 카드 3열의 맵 이름 두 줄이 가로 스크롤 없이 말줄임이나 줄바꿈으로 끝나야 한다. Task 10·12·13 의 렌더 확인이 잰다.
- 2단계 행 링크 위 요소: 핀·펼침 단추·`title` 아이콘(역할, 데이터 부족, 전체 대비)이 행 링크(z-index 1) 위에 있어야 눌리고 툴팁이 뜬다. 툴팁은 스크린샷에 잡히지 않을 수 있으므로, 마크업에서 그 요소가 `a`·`button`·`.l-role`·`.l-hint` 인지 본다. 표가 있는 모든 태스크의 원본 확인이 본다.
- 2단계 그림 없는 칸: 번호를 못 찾은 맵·브롤러·아이템 칸은 디자인 시스템의 '그림 없음' 모양이어야 한다. 깨진 그림 아이콘이 보이면 실패다.
- 2단계 노랑: 플레이어 배틀의 P1 띠(KeyMetric)와 브롤러 상세의 지표 띠 밖에서 노랑이 쓰이면 실패다. KeyMetric 은 화면당 1~2곳이다.
- 3단계 이름: 랭킹·클럽·검색 보드에 실제 플레이어·클럽 이름이 나오면 실패다. 와이어프레임 예시 이름이어야 하고, 브롤러·맵·모드 이름은 서비스 표기여야 한다. Task 16~18 의 원본 확인이 본다.
- 3단계 소개의 노하우: 검사기 금지어 통과는 바닥일 뿐이다. 소개 본문에 develop #147 의 네 절을 넘는 집계·데이터 처리·출처 설명이 있으면 실패다. Task 22 가 본다.
- 3단계 상태 화면의 버튼: 404·없음·오류 화면의 버튼은 모바일에서 글자 폭이고 44px 이상이어야 한다. 태그 찾는 법을 여는 버튼은 플레이어·클럽에 맞는 종류로 열려야 한다. Task 19~21 이 본다.
- 3단계 검색 결과 360: 플레이어·클럽·브롤러·맵 묶음이 가로 넘침 없이 말줄임으로 끝나야 한다. 브롤러 결과의 주인은 초상이다. Task 18 이 잰다.
- 3단계 공통 조각 값: 검색 화면 때문에 헤더·상단 바에 값을 더하면, 그 조각을 쓰는 1·2단계 보드가 그대로여야 한다. Task 18 과 24 의 렌더가 본다.
- 캔버스 편집 뒤 재게시: 사람이 캔버스에서 보드를 손으로 고친 뒤에는 게시가 거절된다. 이때 그 파일을 다시 읽고 고친 뒤 다시 보낸다(Design 타입 Revising 4). 작업 사본을 덮어쓰지 않는다.

---

## 파일 구조

| 경로 | 책임 |
|---|---|
| `…/worktrees/wireframe-design-system-56d370/design-system/css/BrawlerAvatar.css` | 핀 모양 CSS(원본) |
| `…/design-system/previews/BrawlerAvatar.html` | 핀 견본(원본) |
| `…/design-system/project/components/BrawlerAvatar/README.md` | 핀 규칙 |
| `…/design-system/project/README.md` | 브랜드 북의 얼굴 규칙 한 줄 |
| `design-mockups/tools/check-boards.mjs` | 보드 원본 검사기(커밋하지 않음) |
| `design-mockups/tools/check-boards.test.mjs` | 검사기 시험(fixtures 포함, 커밋하지 않음) |
| `design-mockups/project/canvas.json` | 캔버스 index |
| `design-mockups/project/ds/imstargg/tokens.css` | 직접 만든 CSS 변수·글자 스타일·글꼴 |
| `design-mockups/project/layout.css` | 보드 공용 레이아웃 클래스(토큰만) |
| `design-mockups/project/docs/DECISIONS.md` | 디자인 단계 결정 기록 |
| `design-mockups/project/{HeaderDesktop,FooterDesktop,TopBarMobile,TabBarMobile,FooterMobile}.dc.html` | 공통 조각 |
| `design-mockups/project/{Main,HomeMobile,MetaDesktop,MetaMobile,MetaDesktopDark,MetaMobileDark}.dc.html` | 1단계 화면 |

- `design-mockups/` 는 이 워크트리(`cranky-fermat-f398d3`) 안의 작업 사본이고 커밋하지 않는다. `.gitignore` 에 넣지 않고 `git status` 에 남겨 둔다.
- 원본의 집은 디자인 캔버스 아티팩트다.
- 와이어프레임 파일(읽기 전용 사본)은 스크래치의 `artifact-files/eb3f100c-…/project/` 에 있다. 지워졌으면 `read_file` 로 다시 받는다.

## 1단계에 홈 보드를 더하는 까닭 (사람 확인 필요)

Design 타입은 첫 보드 이름이 `Main.dc.html`(입구)이어야 한다. 보드 파일 이름을 와이어프레임과 같게 하므로(spec 11장 10번) `Main` 은 홈 데스크탑이다. 그래서 홈 두 장(`Main`·`HomeMobile`)을 2단계에서 1단계로 당긴다. 홈은 로고와 검색창뿐이라 보드 수만 늘고, 2단계는 5화면이 된다.

---

### Task 1: 디자인 시스템 — 브롤러 핀 모양

**Files:**
- Modify: `design-system/css/BrawlerAvatar.css`(원본 워크트리 `/Users/choyoungrae/Projects/imstargg-v2/.claude/worktrees/wireframe-design-system-56d370`)
- Modify: `design-system/previews/BrawlerAvatar.html`
- Modify: `design-system/project/components/BrawlerAvatar/README.md`
- Modify: `design-system/project/README.md`('시각 기초' 의 브롤러 얼굴 줄)
- Generated: `design-system/project/components/bundle.css`, `design-system/project/components/BrawlerAvatar/preview.html`(도구가 만든다)

**Interfaces:**
- Produces: 클래스 `isg-avatar--pin`. `isg-avatar` 와 크기 수식어(`--24` 또는 기본 36)와 함께 쓴다.
  - 그림이 있을 때: `<span class="isg-avatar isg-avatar--24 isg-avatar--pin"><img class="isg-avatar__img" alt="불"></span>`
  - 그림이 없을 때: `<span class="isg-avatar isg-avatar--24 isg-avatar--pin" role="img" aria-label="불"><span class="isg-avatar__initial" aria-hidden="true">불</span></span>`
  - 묶음은 기존 `isg-avatar-group` 이다.

- [ ] **Step 1: 견본에 핀 절을 더한다**

  `previews/BrawlerAvatar.html` 에 `<section>` 하나를 더한다. 이름표는 `<p class="pv-label">핀 · 24 · 36</p>` 이다.

  넣을 칸:
  - 24·36 크기의 핀(그림 있음): `img` 는 기존 견본의 사람 모양 data SVG 를 쓴다. `data-rarity` 는 달지 않는다.
  - 24·36 크기의 핀(그림 없음): 첫 글자 '불'.
  - 핀 셋 묶음: `isg-avatar-group` 에 24 핀 셋.

- [ ] **Step 2: 검사가 실패하는지 본다**

  Run: `cd /Users/choyoungrae/Projects/imstargg-v2/.claude/worktrees/wireframe-design-system-56d370 && node design-system/tools/check.js BrawlerAvatar`

  Expected: 아직 `.isg-avatar--pin` 규칙이 없어 핀이 `surface-sunken` 바탕 칸으로 그려진다. `--shots` 로 찍어 이를 확인한다(`node design-system/tools/check.js BrawlerAvatar --shots`, 결과 그림은 `design-system/out/`).

- [ ] **Step 3: `css/BrawlerAvatar.css` 에 `.isg-avatar--pin` 을 더한다**

  값:
  - `background: transparent; border-radius: 0; box-shadow: none;`
  - 안의 `.isg-avatar__img` 는 `object-fit: contain`
  - 그림이 없을 때 첫 글자 `color: var(--ink-2)`, 칸에 `box-shadow: inset 0 0 0 1px var(--line); border-radius: 50%`
    - 이 둘은 `.isg-avatar--pin:not(:has(> .isg-avatar__img))` 처럼 그림이 없을 때만 건다.
    - `:has` 를 피하려면 그림 없는 칸에 `data-empty` 속성을 달고 그 속성으로 건다. 어느 쪽인지는 구현자가 고르고 README 에 적는다.
  - `data-rarity` 와 함께 쓰여도 바탕이 투명하도록, 핀 규칙을 희귀도 규칙보다 뒤에 둔다.

- [ ] **Step 4: README 를 고친다**

  `project/components/BrawlerAvatar/README.md` 에 '핀' 절을 더한다(명사형 짧은 문장, 기존 문체).
  - 쓰는 곳: 행에 덧붙는 브롤러 묶음(상대하기 어려운·함께하면 좋은·전투 행의 팀원·상대·밴).
  - 쓰지 않는 곳: 행·화면의 주인 브롤러는 초상이다.
  - 마크업: Interfaces 의 두 모양.
  - 바탕과 모서리가 없고, 그림은 비율 그대로 들어간다.
  - 그림이 없으면 `line` 원 테두리 안에 첫 글자(`ink-2`)다.
  - 크기는 `avatar-24`·`avatar-36` 이다.

  `project/README.md` 의 "브롤러 얼굴은 `avatar-24`·`avatar-36`·`avatar-64` 크기에 희귀도 배경을 깐다." 다음 줄에 "행에 덧붙는 브롤러 묶음은 바탕 없는 핀이다(BrawlerAvatar)." 를 더한다.

- [ ] **Step 5: 검사를 모두 돌린다**

  Run: `node design-system/tools/check.js`

  Expected: 모든 줄이 `OK` 이다(앞 판 27/27 과 같은 수). 두 테마 × 360·768·1024·1440 에서 대비·오버플로가 통과한다.

  Run: `node design-system/tools/check.js BrawlerAvatar --shots`

  Expected: 그림에서 핀 칸에 바탕이 없고, 그림 없는 핀은 원 테두리와 첫 글자로 보인다.

- [ ] **Step 6: 원본 브랜치에 커밋한다**

  ```bash
  cd /Users/choyoungrae/Projects/imstargg-v2/.claude/worktrees/wireframe-design-system-56d370
  git add design-system/css/BrawlerAvatar.css design-system/previews/BrawlerAvatar.html design-system/project/components/BrawlerAvatar design-system/project/components/bundle.css design-system/project/README.md
  GIT_AUTHOR_DATE="<09시 이전 또는 18시 이후, 미래가 아닌 시각>" GIT_COMMITTER_DATE="<같은 시각>" git commit -m "feat(design-system): 행에 덧붙는 브롤러 묶음용 핀 모양을 더한다" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  ```

  - `git status` 에서 `design-system/out/` 같은 생성물이 따라오지 않았는지 본다.
  - 이 브랜치가 원래 추적하던 파일만 넣는다.

### Task 2: 디자인 시스템 다시 게시 + 와이어프레임 결정 기록 27장

**Files:**
- Publish: 디자인 시스템 아티팩트 `4wMga6Go8Je8TauVVWrJmy`(slug `1fe25350-ac8f-4fe6-9487-ef0b6f83ed8c`)의 `project/components/bundle.css`, `project/components/BrawlerAvatar/README.md`, `project/components/BrawlerAvatar/preview.html`, `project/README.md`. 그다음 `project/design-system.json`.
- Modify: 와이어프레임 아티팩트 `W3raa2XcFSk67p2Zb18cxs`(slug `eb3f100c-79f6-4a0a-a876-6cb6c40da86c`)의 `project/docs/DECISIONS.md`

**Interfaces:**
- Consumes: Task 1 의 원본 파일
- Produces: 디자인 시스템 새 판 id(`V15`), Task 4 가 `designSystems` 기록과 `copy_file` 에 쓴다.

- [ ] **Step 1: 게시 직전 상태를 읽는다**

  `list_files` 로 디자인 시스템의 현재 판과 sha256 을 받는다.
  - 판이 `1796253238-d600` 이 아니면 누군가 고친 것이다. 바뀐 파일을 `read_file` 로 받아 원본과 대조하고, 다르면 사람에게 묻는다.

- [ ] **Step 2: 바뀐 파일 넷을 보낸다**

  `publish_files` 로 보낸다.
  - `slug`: `1fe25350-ac8f-4fe6-9487-ef0b6f83ed8c`
  - `base_version`: Step 1 의 판
  - `mode`: `patch`
  - `files`: 각 `as` 에 `project/…` 경로, `path` 에 원본 워크트리의 절대 경로를 준다.

  Expected: 새 판 id 를 받는다.

- [ ] **Step 3: index 를 마지막에 보낸다**

  `read_file` 로 `project/design-system.json` 을 다시 읽고, `lastChange` 만 바꾼다.
  - `{"by":"Claude","at":"<지금 ISO-8601>","via":"Claude Code","note":"사람 결정: 행에 덧붙는 브롤러 묶음용 핀 모양(BrawlerAvatar)"}`

  원본 `design-system/project/design-system.json` 에도 같게 써서 보낸다(Step 2 의 판).
  - 원본의 이 파일 변경은 Task 1 커밋에 넣지 않았으므로 여기서 별도 커밋한다. 시각 규칙은 같다.

- [ ] **Step 4: 와이어프레임 결정 기록에 27장을 더한다**

  `edit_version` 으로 고친다.
  - `slug`: `eb3f100c-…`
  - `path`: `project/docs/DECISIONS.md`
  - `base_version`: `list_files` 의 현재 판
  - 고치는 자리: 파일 끝(26장 '버린 안' 줄 뒤)

  ```markdown
  ## 27. 디자인 단계 결정: 브롤러 핀 (2026-12-03)
  - 사람 결정: 행이나 화면의 주인 브롤러는 초상(희귀도 바탕), 행에 덧붙는 브롤러 묶음은 핀(바탕 없음)이다. 핀 자리: 브롤러 표의 상대하기 어려운 3명, 이벤트 상세의 함께하면 좋은 3명, 플레이어 배틀 행의 팀원·상대·밴(모바일 펼친 행은 핀 + 이름). 초상 자리: 표 행 브롤러, 상세 머리, 2인·3인 조합 짝, 랭킹·검색·플레이어 브롤러 탭.
  - 까닭: 초상은 가로로 긴 그림이라 24px 정사각에서 작아지고, 핀은 정사각에 얼굴이 차서 알아보기 쉽다. 희귀도 칸이 빠져 브롤러 표 한 화면의 색 칸이 42개쯤 준다.
  - 디자인 시스템 V15: BrawlerAvatar 에 핀 모양(`isg-avatar--pin`, 크기 24·36, 그림이 없으면 원 테두리 안 첫 글자)을 더했다.
  - 데이터: 핀은 develop 이 저장한다(#150, 유형 BRAWLER_PIN). 공개 API 응답에는 아직 핀 주소가 없다(새 API, C).
  ```

### Task 3: 보드 원본 검사기

**Files:**
- Create: `design-mockups/tools/check-boards.mjs`
- Create: `design-mockups/tools/check-boards.test.mjs`
- Create: `design-mockups/tools/fixtures/` (시험용 `.dc.html`·`.css`)

**Interfaces:**
- Produces: CLI `node design-mockups/tools/check-boards.mjs <project 폴더> [파일 …]`
  - 파일마다 `OK <파일>` 또는 `FAIL <파일>: <규칙 id> <줄>:<세부>` 를 출력한다. 실패가 하나라도 있으면 종료 코드 1이다.
  - 함수 `checkSource(fileName: string, text: string): Array<{rule: string, line: number, detail: string}>` 를 내보낸다.

검사 규칙. 대상은 `project/` 의 `*.dc.html`(단 `ds/` 아래 제외)과 `layout.css` 이다.

| id | 실패 조건 |
|---|---|
| `color` | `#[0-9a-fA-F]{3,8}\b`, `rgb(`, `rgba(`, `hsl(` 가 `style` 속성·`<style>`·css 에 있다(인라인 SVG 의 `stroke="currentColor"`·`fill="none"` 은 통과) |
| `type` | `font-size`·`font-weight`·`line-height` 선언이 있거나, `font-family` 값이 `var(--font-sans)` 가 아니다(글자 스타일 클래스만 쓴다) |
| `space` | `margin`·`padding`·`gap`·`row-gap`·`column-gap`·`inset`·`top`·`right`·`bottom`·`left` 의 값에 `var(--…)` 아닌 0 이 아닌 길이가 있다 |
| `shape` | `border-radius`·`box-shadow` 값이 `var(--…)`·`0`·`none` 이 아니다 |
| `yellow` | `--brand`·`--p1-`·`--tier-s-` 를 쓴다 |
| `copy` | 화면 글자에 `30회`·`표본`·`산정`·`집계 기준`·`봇 전투`·`보정` 이 있거나, 이모지(`[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]`)가 있다(`<script>` 안의 메모 주석은 제외) |
| `tag` | `<iframe`·`<object`·`<embed`, `innerHTML`, `appendChild` 가 있다 |
| `media` | `@media` 가 있다 |
| `url` | `http://`·`https://` 가 있다(`http://www.w3.org/2000/svg` 제외) |
| `frame` | `.dc.html` 에 `<script src="./support.js"></script>` 줄, `data-dc-script`, `class Component extends DCLogic` 중 하나가 없다. 또는 `<head>` 에 `ds/imstargg/tokens.css` → `ds/imstargg/components/bundle.css` → `layout.css` 링크가 이 순서로 없다 |
| `shapeattr` | 이름이 `Mobile` 을 품은 파일에서 `isg-header`·`isg-tabbar`·`isg-table`·`isg-roles`·`isg-kpi` 루트에 `data-shape="mobile"` 이 없다. `Desktop`·`Main` 파일은 `data-shape="desktop"`. 조각 보드도 같다 |

- [ ] **Step 1: 실패하는 시험을 쓴다**

  `check-boards.test.mjs` 에 `node:test` 로 쓴다.
  - `test('통과하는 보드')`: `fixtures/good-Mobile.dc.html` 은 `checkSource` 결과가 `[]` 다. 이 보드는 규칙을 다 지키는 작은 보드로, `isg-table data-shape="mobile"` 과 `var(--space-16)` 을 쓴다.
  - 규칙마다 하나씩 `test('<id>')`: 위반 한 줄을 넣은 문자열을 `checkSource('XMobile.dc.html', text)` 에 넣으면 결과의 `rule` 에 그 id 가 있다.
    - `color`: `style="color:#fff"`
    - `type`: `style="font-size:14px"`
    - `space`: `style="gap:12px"`
    - `shape`: `style="border-radius:6px"`
    - `yellow`: `var(--p1-bg)`
    - `copy`: `<p>전투 30회 이상</p>`
    - `tag`: `<iframe>`
    - `media`: `@media (min-width:1px){}`
    - `url`: `https://x.y`
    - `frame`: `support.js` 줄이 없음
    - `shapeattr`: `<table class="isg-table">`
  - `test('허용')`
    - `style="gap:var(--space-8)"`, `style="margin:0"`, `<svg … stroke="currentColor">` 는 통과한다.
    - `<script>` 안의 `// 전투 30회` 주석은 `copy` 로 잡지 않는다.

- [ ] **Step 2: 시험이 실패하는지 본다**

  Run: `node --test design-mockups/tools/check-boards.test.mjs`

  Expected: FAIL. `check-boards.mjs` 가 없어서다.

- [ ] **Step 3: `checkSource` 와 CLI 를 구현한다**

  - 정규식으로 줄 번호를 단다.
  - `style="…"` 값, `<style>…</style>`, `.css` 전체를 선언 단위로 나눠 `type`·`space`·`shape` 를 본다.

- [ ] **Step 4: 시험이 통과하는지 본다**

  Run: `node --test design-mockups/tools/check-boards.test.mjs`

  Expected: 모든 시험 PASS.

### Task 4: 캔버스 만들기와 디자인 시스템 설치

**Files:**
- Create (artifact): Design 타입 새 아티팩트 `imstargg 디자인`
- Create: `design-mockups/project/canvas.json`, `design-mockups/project/ds/imstargg/tokens.css`, `design-mockups/project/layout.css`, `design-mockups/project/docs/DECISIONS.md`
- Copy (server): `project/ds/imstargg/tokens.json`, `project/ds/imstargg/components/bundle.css`, `project/ds/imstargg/fonts/PretendardVariable-subset.woff2`(디자인 시스템에서)
- Upload: `imstargg-frontend/public/assets/logo.webp`(develop `a8874728` 판, `git show origin/develop:imstargg-frontend/public/assets/logo.webp` 로 꺼낸 파일)

**Interfaces:**
- Consumes: Task 2 의 디자인 시스템 판
- Produces:
  - 캔버스 `slug`·`url`·판
  - 로고 주소 `/_blob/<id>`(Task 5 헤더)
  - `layout.css` 클래스: `l-page`(바탕 `var(--canvas)`, 글자 `var(--ink)`, 글꼴 `var(--font-sans)`, 세로 flex, `min-height: 100%`), `l-main-desktop`(가운데 `max-width: var(--content-max)`, 좌우 `var(--gutter-desktop)`), `l-main-mobile`(좌우 `var(--gutter-mobile)`), `l-stack-<n>`(세로 flex, `gap: var(--space-<n>)`, n ∈ 4·8·12·16·24·32), `l-row-<n>`(가로 flex, `flex-wrap: wrap`, `align-items: center`, `gap: var(--space-<n>)`), `l-spacer`(`flex: 1`)
  - 이 이름은 Task 5–7 이 그대로 쓴다.

- [ ] **Step 1: Design 타입을 찾고 캔버스를 만든다**

  - `guide` 에 `intent: "design"` 을 준다.
  - `list_types` 의 Design(canvas) 타입 slug 로 `create_from_type` 을 부르고, `title` 은 `imstargg 디자인` 이다.

  Expected: 캔버스의 slug·url·판을 받는다.

- [ ] **Step 2: `tokens.css` 를 만든다**

  ```bash
  cd /Users/choyoungrae/Projects/imstargg-v2/.claude/worktrees/wireframe-design-system-56d370 && uv run -q python3 -I design-system/tools/tokens.py check
  ```

  - 만들어진 `design-system/out/tokens.css` 를 `design-mockups/project/ds/imstargg/tokens.css` 로 복사한다.
  - 마지막 `@font-face` 의 `url("../project/fonts/PretendardVariable-subset.woff2")` 를 `url("fonts/PretendardVariable-subset.woff2")` 로 바꾼다.
  - 1행 주석을 `/* ImStarGG — generated from tokens.json (V15), 디자인 캔버스용 */` 으로 둔다.

- [ ] **Step 3: `layout.css` 와 `docs/DECISIONS.md` 를 쓴다**

  - `layout.css` 는 Interfaces 의 클래스만 둔다.
  - `DECISIONS.md` 의 1장은 "설계 확정(2026-12-03)"이다. spec 경로와 11장 결정 표를 요약하고, 홈을 1단계로 당긴 까닭을 적는다.

- [ ] **Step 4: 로고를 올린다**

  `upload_asset` 으로 `logo.webp` 를 올린다.

  Expected: `/_blob/<id>` 를 받는다.

- [ ] **Step 5: 디자인 시스템 파일을 복사한다**

  `copy_file` 로 세 파일을 한 번에 복사한다.
  - `from_slug`: `1fe25350-…`
  - `from_path`·`as`:

    | from_path | as |
    |---|---|
    | `project/tokens.json` | `project/ds/imstargg/tokens.json` |
    | `project/components/bundle.css` | `project/ds/imstargg/components/bundle.css` |
    | `project/fonts/PretendardVariable-subset.woff2` | `project/ds/imstargg/fonts/PretendardVariable-subset.woff2` |

  글꼴이 거절되면 둘 중 하나로 처리한다.
  - `read_file` 로 받은 바이트를 `upload_asset` 하고, `tokens.css` 의 `url(...)` 을 `/_blob/<id>` 로 바꾼다.
  - 그것도 거절되면 사람에게 알리고 시스템 글꼴로 둔다.

- [ ] **Step 6: index·`tokens.css`·`layout.css`·결정 기록을 보낸다**

  `publish_files`(patch)로 넷을 보낸다. 이 단계의 `canvas.json` 은 아래처럼 둔다.
  - `boards`·`order`: 비운다(보드는 Task 5부터 더한다).
  - `notes`: 줄 제목 셋 — '공통 조각', '홈 — 로고와 검색창만', '브롤러 — 티어 리스트'(`kind: title1`).
  - `designSystems`: `[{"title":"ImStarGG","namespace":"imstargg","artifact":"https://claude.ai/artifact/4wMga6Go8Je8TauVVWrJmy","version":"<Task 2 판>","copiedAt":"<지금>"}]`
  - `launch`: `{"view":"canvas"}`
  - `createdOnFiles`: `{"v":1,"at":"<지금>"}`

### Task 5: 공통 조각 보드 다섯 + 조각 시험

**Files:**
- Create: `design-mockups/project/HeaderDesktop.dc.html`, `FooterDesktop.dc.html`, `TopBarMobile.dc.html`, `TabBarMobile.dc.html`, `FooterMobile.dc.html`

**Interfaces:**
- Consumes: 로고 `/_blob/<id>`, `layout.css`
- Produces: `<dc-import>` props. 화면 보드는 이 이름 그대로 쓴다.
  - `HeaderDesktop`: `current` = `brawlers|events|ranking|me|none`(기본 `none`), `hero-search` = `{{true}}|{{false}}`(홈은 true. 헤더에서 검색 칸을 뺀다)
  - `TopBarMobile`: `mode` = `root|sub`(기본 `root`), `title`(문자열, `sub` 일 때)
  - `TabBarMobile`: `current` = `home|brawlers|events|ranking|me|none`
  - `FooterDesktop`·`FooterMobile`: props 없음
  - 높이(`hint-size`): HeaderDesktop `100%,64px`, TopBarMobile `100%,56px`, TabBarMobile `100%,64px`, 두 Footer 는 실제 높이를 보드 `$preview` 와 같게 둔다.

마크업은 디자인 시스템 컴포넌트 README 그대로다.
- **헤더**: AppHeader 의 데스크탑 막대.
  - 메뉴는 브롤러 · 이벤트 · 랭킹. 링크는 `MetaDesktop.dc.html`·`MapsDesktop.dc.html`·`RankingDesktop.dc.html` 이다.
  - 통합 검색 placeholder 는 `플레이어 · 클럽 #태그 · 이름, 브롤러, 맵`(와이어프레임 SPEC 2장)이다. 디자인 시스템 SearchField README 의 "통합 검색"과 다르다. 와이어프레임 문구를 쓰고 결정 기록에 적는다.
  - [내 전적]은 `PlayerDesktop.dc.html` 로 간다.
- **하단 탭**: BottomTabBar 다섯 칸. 링크는 `HomeMobile`·`MetaMobile`·`MapsMobile`·`RankingMobile`·`PlayerMobile` 이다.
- **하단 조각 둘**: 와이어프레임 `AboutDesktop`·`AboutMobile` 의 하단과 같은 내용이다(소개·이용약관·개인정보처리방침·의견 보내기 링크, 팬 콘텐츠 고지).
  - 모바일 링크 높이는 44px 이상이다.
  - 문구는 와이어프레임 그대로 옮긴다.

- [ ] **Step 1: 다섯 파일을 쓴다**

  - 각 파일에는 `$preview`(데스크탑 1440 폭, 모바일 390 폭)와, 보드가 혼자 그려지도록 Task 3 `frame` 규칙의 head 링크를 둔다.
  - 루트에 `data-theme` 을 달지 않는다(부르는 쪽 변수를 이어받는다).
  - helmet 은 `body{margin:0}` 만 둔다.

- [ ] **Step 2: 원본 검사**

  Run: `node design-mockups/tools/check-boards.mjs design-mockups/project HeaderDesktop.dc.html FooterDesktop.dc.html TopBarMobile.dc.html TabBarMobile.dc.html FooterMobile.dc.html`

  Expected: 다섯 줄 모두 `OK`.

- [ ] **Step 3: 게시한다**

  `publish_files`(patch)로 다섯 파일과 `canvas.json` 을 보낸다.
  - `canvas.json` 은 보내기 직전에 다시 읽고 `boards`·`order` 만 바꾼다.
  - 위치는 '공통 조각' 줄이다. 가로로 80px 사이를 두고, 데스크탑 조각은 w 1440, 모바일 조각은 w 390 이다.

### Task 6: 홈 데스크탑과 브롤러 목록 데스크탑

**Files:**
- Create: `design-mockups/project/Main.dc.html`, `design-mockups/project/MetaDesktop.dc.html`
- Read: 와이어프레임 `Main.dc.html`, `MetaDesktop.dc.html`, 캔버스 메모 `noteMain`·`noteMetaDesktop`

**Interfaces:**
- Consumes: Task 5 props, `layout.css` 클래스
- Produces: 두 보드 모두 `data-props` 에 `{"theme":{"editor":"enum","options":["light","dark"],"default":"light"},"$preview":{"width":1440,"height":H}}` 를 두고, 루트를 `<div class="l-page" data-theme="{{theme}}">` 로 연다. `renderVals()` 는 `theme: this.props.theme ?? 'light'` 를 돌려준다. Task 8 의 다크 보드가 이 prop 을 쓴다.

화면 조립(와이어프레임 순서 그대로):

- **`Main`**: 헤더(`current="none"`, `hero-search="{{true}}"`) → 가운데 로고 + 큰 SearchField(헤더 띠 위가 아니므로 기본 SearchField) → 하단.
  - 숨긴 h1 `브롤스타즈 전적 · 브롤러 통계`(`isg-sr`)를 둔다.
  - 로고는 흰 글자라 `header-bg` 띠 위에만 놓는다. 히어로 로고 자리에 `header-bg` 둥근 판(`radius-12`, 안쪽 `space-16`)을 깔고 그 위에 로고를 얹는다.
  - 이 판은 디자인 시스템 README 의 "밝은 바탕용 로고가 없다" 규칙을 지키는 방법이다. 결정 기록에 적는다.
- **`MetaDesktop`**: 헤더(`current="brawlers"`) → 제목 줄 → 필터 줄 → 표 → 하단.
  - 제목 줄: `h1.title-1` '브롤러' + `small ink-2` 한 줄 `1,284,302전투 · 최근 업데이트: 2시간 전`.
  - 필터 줄(`l-row-12`):
    - Select 둘: `트로피 1,000+`(sr 이름 `티어 구간`), `11월 11일 패치`(sr `패치`)
    - FilterChip 역할 줄: 전체 · 탱커 · 대미지 딜러 · 어쌔신 · 저격수 · 투척수 · 컨트롤러 · 서포터, 하나만 고름, '전체' 켜짐
    - `l-spacer`
    - 이름 검색 SearchField(placeholder `브롤러 이름`, aria-label `브롤러 이름 검색`)
  - 표: DataTable `data-shape="desktop"`.
    - 열: 순위(`isg-col-rank`) · 브롤러 · 티어(`isg-col-tier`) · 승률(`isg-col-num`, 정렬 머리 아님) · 픽률(`isg-col-num`) · 전투(`isg-col-count`) · 상대하기 어려운(`isg-col-wide`).
    - 기본 정렬은 순위다. 정렬 머리는 승률·픽률·전투에 두고, `aria-sort` 는 없다.
    - 브롤러 칸: `isg-table__who` 에 초상 36(희귀도 + 첫 글자, `aria-label="콜트 초상"`), 이름, 작은 줄 역할.
    - 행 링크: `BrawlerDesktop.dc.html`.
    - 상대 칸: `isg-avatar-group` 에 핀 24 셋(`isg-avatar--pin`, 자리표시 = 점선 원 + 첫 글자, `title`·`aria-label`=`불 핀`). 이름은 쓰지 않는다.
    - 행 데이터: 와이어프레임 `MetaDesktop` 의 14행(순위·이름·역할·티어·승률·픽률·전투·상대 셋) 그대로. 변동(move)과 delta 는 쓰지 않는다.
    - 희귀도: 게임 데이터(`/Users/choyoungrae/Projects/imstargg-v2/.assets/brawler-info-data/70.648-437af4b/csv_logic/` 의 브롤러 카드 희귀도)나 운영 관리 화면에서 확인해 적는다. 못 찾은 브롤러는 결정 기록에 적고 `rare` 로 둔다.
  - 자리표시 핀은 그림이 없는 핀 모양(Task 1)을 그대로 쓴다. 점선이 필요하면 보드의 `layout.css` 에 `.ph-pin`(`outline: 1px dashed var(--line-control)`) 하나를 더한다.
  - P1 띠는 이 화면에 없다(와이어프레임과 같다).

- [ ] **Step 1: 두 파일을 쓴다**

- [ ] **Step 2: 원본 검사**

  Run: `node design-mockups/tools/check-boards.mjs design-mockups/project Main.dc.html MetaDesktop.dc.html`

  Expected: `OK` 두 줄.

- [ ] **Step 3: 게시한다**

  두 파일과 `canvas.json` 을 보낸다(보내기 직전에 다시 읽음).
  - `Main` 은 `order` 맨 앞이다.
  - 둘 다 `expand: "fill"` 이다.
  - 보드 메모(줄 오른쪽, w 460)에는 와이어프레임과 달라진 점과 디자인 판단만 적는다. Main: 로고 판. MetaDesktop: 상대 핀·자리표시.

### Task 7: 홈 모바일과 브롤러 목록 모바일

**Files:**
- Create: `design-mockups/project/HomeMobile.dc.html`, `design-mockups/project/MetaMobile.dc.html`
- Read: 와이어프레임 `HomeMobile`·`MetaMobile`, 메모 `noteHomeMobile`·`noteMetaMobile`

**Interfaces:**
- Consumes: Task 5 props, `layout.css`, Task 6 의 theme prop 모양(같게 둔다)
- Produces: Task 6 과 같은 `theme` prop, `$preview` 폭 390

화면 조립:

- **`HomeMobile`**: 상단 바 없음(와이어프레임처럼 로고와 검색창만) → 로고 판 + SearchField(16px 입력) → 하단 탭(`current="home"`).
  - 보드 높이는 844 다.
- **`MetaMobile`**: 상단 바(`mode="root"`) → 제목 `h1.title-2` '브롤러' + `small` 한 줄 → 셀렉트 줄 → 표 → 하단 → 하단 탭(`current="brawlers"`).
  - 셀렉트 줄: Select 셋(`트로피 1,000+`, `11월 11일 패치`, `전체 역할`)이다. 글자 폭이고, 넘치면 다음 줄로 간다. 세 번째에 `data-align="end"` 를 단다.
  - 표: DataTable `data-shape="mobile"`.
    - 열: 순위 · 브롤러(작은 줄 `대미지 딜러` + `isg-table__sub-mobile` 로 ` · 픽 9.4%`) · 티어 · 승률.
    - 행마다 `isg-table__expand` 가 있다.
  - 첫 행(콜트)은 펼친 상태로 그린다(`aria-expanded="true"`, 펼침 행 `hidden` 없음). 펼침 행 안의 차례:
    1. 숨은 열 값 `isg-table__dl`: 픽률 9.4% · 전투 120,640
    2. 상대 핀 셋 + 이름(`불, 대릴, 엘 프리모`, 핀 24 묶음 옆에 쉼표로 잇는다)
    3. 글자 링크 `콜트 상세 보기`(`chevron-right`, `BrawlerMobile.dc.html`)
  - 나머지 13행은 접힌 상태다.

- [ ] **Step 1: 두 파일을 쓴다**

- [ ] **Step 2: 원본 검사**

  Run: `node design-mockups/tools/check-boards.mjs design-mockups/project HomeMobile.dc.html MetaMobile.dc.html`

  Expected: `OK` 두 줄.

- [ ] **Step 3: 게시한다**

  두 파일과 `canvas.json` 을 보낸다. 모바일 보드는 데스크탑 오른쪽(x = 1520)이고 `expand: "fill"` 이다.

### Task 8: 다크 보드 둘, 시범 확인, 사람 검토

**Files:**
- Create: `design-mockups/project/MetaDesktopDark.dc.html`, `design-mockups/project/MetaMobileDark.dc.html`
- Modify: `design-mockups/project/docs/DECISIONS.md`(시범에서 정한 것)

**Interfaces:**
- Consumes: Task 6·7 의 `theme` prop

- [ ] **Step 1: 다크 보드 둘을 쓴다**

  - 본문은 `<dc-import name="MetaDesktop" theme="dark" hint-size="100%,<MetaDesktop 높이>px"></dc-import>` 하나다. 모바일도 같은 꼴이다.
  - head 링크는 같다.
  - 보드 `title` 은 '브롤러 — 데스크탑 · 다크' 꼴이다.

- [ ] **Step 2: 원본 검사를 모두 돌린다**

  Run: `node design-mockups/tools/check-boards.mjs design-mockups/project`

  Expected: 모든 줄 `OK`.

- [ ] **Step 3: 게시한다**

  두 파일과 `canvas.json`(다크 보드는 같은 줄의 모바일 오른쪽)을 보낸다.

- [ ] **Step 4: 렌더 확인**

  - 내장 브라우저 창에서 캔버스 `url` 을 열고, 각 보드를 `#artboard-<이름>` 전체 창 보기로 연다.
    - 사람이 claude.ai 에 로그인되어 있지 않으면 로그인을 부탁한다.
  - `resize_window` 로 1440·1024(데스크탑 보드, 다크 포함)와 390·360(모바일 보드, 다크 포함)에서 `screenshot` 한다.
  - 확인 항목(spec 2장, Review Focus):
    - 가로 스크롤이 없다.
    - 모바일 누름 대상이 44px 이상이다(헤더 아이콘·셀렉트·펼침 행·하단 탭·하단 링크).
    - 노랑이 로고와 S 티어에만 있다.
    - 다크에서 흰 면이 남지 않는다.
    - 헤더 '브롤러'와 하단 탭 '브롤러'가 켜져 있다.
    - 초상과 핀 자리표시가 구분된다.
    - 1024 폭에서 데스크탑 표의 상대 열이 보이고 넘치지 않는다.
    - 글꼴이 Pretendard 다(숫자 자리가 맞는다).
  - iframe 안을 `javascript_tool` 로 잴 수 있으면 `scrollWidth > clientWidth` 와 44px 미만 요소를 숫자로 확인한다. 막히면 스크린샷 판단만 한다.
  - Expected: 모든 항목 통과. 실패는 고쳐 다시 게시하고 이 Step 을 되풀이한다.
    - 조각 불러오기가 깨지면(값이 안 넘어감, 테마가 안 바뀜) 고치지 말고 사람에게 B(보드마다 완결)로 바꿀지 묻는다(spec 8장).

- [ ] **Step 5: 결정 기록과 사람 검토**

  - 시범에서 정한 것을 `DECISIONS.md` 에 적고 게시한다: 자리표시 모양, 핀 24 크기가 충분한지, 로고 판, placeholder 문구.
  - 사람에게 캔버스 링크와 확인 결과를 넘기고 승인을 받는다.
  - 승인 전에는 Task 9 를 시작하지 않는다.

### 2단계 공통 (Task 9~15, 2026-12-06 다시 씀)

1단계 승인(결정 기록 11장) 뒤 바뀐 규칙을 담아 다시 썼다. 각 태스크는 이 절을 함께 읽는다.

**입력**

- 디자인 시스템: 태스크를 시작할 때 게시본의 판을 `canvas.json` 의 `designSystems.version` 과 대조한다. 새 판이면 1단계와 같은 순서로 먼저 설치한다: `bundle.css`·`tokens.json` 복사 → `tokens.css` 다시 만들기 → 판 번호 기록 → 차이와 보드 영향 확인. 2026-12-06 기준 판은 `1796459542-db68` 이다.
- 와이어프레임: 읽기 전용 사본 `design-mockups/ref/wireframe/`(판 `1796454443-55e9`).
- 화면 요약: `design-mockups/notes/stage2-{brawler-detail,events,player}.md`. 각 요약에는 구역 차례, 문구, 디자인 시스템 대응, 어긋남, 필요한 그림이 들어 있다. 와이어프레임 보드 원문은 요약이 모자랄 때만 연다.
- 디자인 시스템 설명: `design-mockups/ref/ds/`. 설치한 판이 바뀌면 다시 받는다.

**1단계에서 바뀐 규칙** (설계 문서보다 결정 기록이 앞선다)

- 그림
  - 사람 결정(결정 기록 8장)은 브롤러 초상·핀까지다. 맵·모드·아이템·플레이어 아이콘·클럽 배지 같은 나머지 CDN 그림도 실제 그림으로 쓸지는 Task 10 의 첫 다운로드 전에 사람에게 한 번 묻는다(종류와 대략 장수를 함께). 답이 '자리표시'면 설계 4장의 이름표 자리표시를 쓴다.
  - 받는 CDN 그림은 `cdn.imstargg.com` 에서 받아 `design-mockups/project/img/<종류>/` 에 둔다. `upload_asset` 으로 캔버스 자산에 올리고, 보드에는 `/_blob/…` 주소를 쓴다. 번호 → 주소는 `design-mockups/tools/asset_map.json` 에 종류별로 더한다.
  - 프런트 에셋은 `git show origin/develop:imstargg-frontend/public/assets/<파일>` 로 꺼낸다. 이 워크트리는 develop 보다 뒤처져 있다.
  - 번호를 못 찾은 그림은 디자인 시스템의 '그림 없음' 모양으로 둔다(초상·핀은 첫 글자, 맵 틀은 `isg-event__icon`). 깨진 그림 아이콘이 보이면 실패다. 못 찾은 것은 결정 기록에 적는다.
- 이름·역할·모드 표기는 서비스 값이다: 쉘리·엠즈, 브록은 저격수, 젬그랩·브롤볼·핫존·솔로/듀오/트리오 쇼다운. 와이어프레임 예시와 다르면 서비스 값을 쓰고, 다른 점을 보드 메모에 적는다.
- 초상은 자르지 않는다(9장). 칸 폭은 그림 비율이다(39·52·58·104).
- 표의 역할은 아이콘이다(12장, 시험). 사람이 다르게 정하면 그 답을 따른다.
- 헤더·하단 탭은 네 칸이다. 내 전적·즐겨찾기(별 버튼)는 두지 않는다(5장).
- 필터는 셀렉트다. 값만 보이고, 이름은 `isg-sr` 로 둔다(3장). 이름 거르기 칸은 `isg-filters` 묶음에 둔다(10장).
- 표는 디자인 시스템 DataTable 규칙을 따른다.
  - 행 전체가 링크다. 1024 미만에서 숨는 열이 있으면 끝에 펼침 단추를 둔다.
  - 숫자는 열이다. 1024 미만에서는 순위 열을 숨긴다.
  - 펼친 행에는 숨은 값만 두고, 상세 링크는 두지 않는다.
  - 머리 띠·행 사이 선·테두리는 없다. 통계 목록에는 `isg-table--spread` 를 단다.
  - 와이어프레임의 '행 = 펼침 버튼', '[○○ 상세 보기 ›]'는 1단계처럼 이 규칙으로 바꾼다.
- 상태 문구는 디자인 시스템 StateView 표의 서비스 문구다. 빈 통계 버튼은 '초기화'다.
- 조절(`data-props`)에는 테마와, 와이어프레임이 그린 상태만 둔다(설계 3장). 이 절이 따로 정한 비교·질문용 상태는 예외다.
- 디자인 시스템에 없는 부품은 토큰과 기존 컴포넌트로 조립한다(설계 7장): 경로, 상세 머리, 남은 시간 칩, 전투 행, 팀 카드, 유형 칩, 빌드 보유율 행, 페이지 안 목차. 디자인 시스템을 고칠 일이 생기면 디자인 시스템 세션(`local_48c0e1da-…`)에 요청한다. 디자인 시스템 워크트리는 고치지 않는다.

**태스크마다의 차례** (Task 6·7 의 차례에 그림·렌더를 더한 것)

1. 입력 확인: 디자인 시스템 판, 요약의 해당 장.
2. 그림 준비: 받기 → 검사(SVG 는 `script`·`style`·`foreignObject`·외부 `href` 가 없어야 한다) → 올리기 → `asset_map.json`.
3. 보드 쓰기: 반복 데이터가 많은 보드는 `tools/<화면>_boards.py` 생성기로 만든다(`meta_boards.py` 꼴, `python3 -I`).
4. 원본 검사
   - Run: `node design-mockups/tools/check-boards.mjs design-mockups/project` 그리고 `node --test design-mockups/tools/check-boards.test.mjs`
   - Expected: 모든 줄 `OK`, 테스트 모두 통과.
5. 게시
   - 바꿀 파일과 `canvas.json` 을 live 판에서 다시 읽고, 내 사본과 대조한다.
     - 페이지가 따옴표 표기만 바꿔 저장한 것은 같은 것으로 본다.
     - 사람 손 편집이 보이면 살리고 알린다.
   - 보드 파일과 `canvas.json`(`boards`·`order` 둘 다, 줄 제목 메모, 보드 메모)을 한 번에 보낸다.
   - 새 줄은 맨 아래 줄 밑 120px 에 두고, 제목 메모는 줄 위 223px 이상에 둔다.
6. 렌더 확인: 데스크탑 1440·1024, 모바일 390·360 에서 스크린샷을 찍는다.
   - 확인 항목: 가로 스크롤, 44px, 노랑 자리, 깨진 그림, 말줄임, 행 링크 위 요소(핀·펼침·`title` 아이콘)가 눌리고 뜨는지.
   - 상태는 캔버스 조절로 보고, 본 뒤 기본값으로 되돌린다.
7. 기록: 결정 기록 장(사람 결정·디자인 시스템 세션이 전한 것·이 세션의 판단을 가른다), 진행 기록(`.superpowers/sdd/…/progress.md`), 공유 메모.

**실행 순서**: 9 → 10 → 11 → 12 → 13 → 14 → 15 (번호가 곧 실행 순서다).
- 사람 답이 필요한 비교 보드(9)를 먼저 올리고, 답을 기다리는 동안 10~12 를 그린다(디자인 시스템 세션 제안).
- 13 은 9 의 답을 받은 뒤에 한다. 답이 늦으면 머리를 지금 BrawlerHero 대로 그리고 비교 보드를 남긴다.

### Task 9: 브롤러 상세 머리 — 비교 보드와 질문

**Files:**
- Create: `design-mockups/project/BrawlerHeroOptions.dc.html`
- Read: `notes/stage2-brawler-detail.md` 3장, `ref/ds/components/BrawlerHero/README.md`, bundle.css 의 `.isg-hero`

**Interfaces:**
- Produces: 사람이 고른 안(A 또는 B)과 자리 정리안에 대한 답. Task 13 과 디자인 시스템 요청이 이 답을 쓴다.

- [ ] **Step 1: 비교 보드를 쓴다** (데스크탑 1440 PAGE, 데스크탑·모바일 머리를 위아래로)
  - 안 A: 지금 BrawlerHero 그대로다(창이 그림보다 좁고, 사선 덮개가 창 오른쪽을 덮는다).
  - 안 B: 초상을 덮개 뒤로 보낸다. 창 폭은 그림 비율(높이 × 1000/617)이고, 그림은 잘리지 않는다. 사선 색 면은 초상 뒤 바탕이다. 보드의 `<helmet><style>` 에 토큰으로 조립한다.
  - 브롤러는 콜트와 브록 둘이다(콜트는 가려지는 곳이 0% 라 차이가 안 보인다. 요약 3-1).
  - 같은 보드 아래 절에 '자리 정리안'을 하나 그린다: 정보 버튼 하나(`BrawlerInfoPopover` 규칙), 이벤트 셀렉트(지표 띠 바로 위), 점수(티어 배지 옆 `caption`), 스타플레이어(데스크탑 픽률 보조 줄, 1024 미만은 빼고 메모), 데이터 부족 상태(지표 띠 자리를 StateView `insufficient` 로 대신), 목차(데스크탑 다섯 칸은 조립한 글자 탭, 모바일 네 칸).
  - 보드에 설명 문장을 넣지 않는다. 안 이름('A 지금', 'B 초상 뒤 덮개')만 머리 위 `label` 로 둔다.
- [ ] **Step 2: 원본 검사·게시·렌더 확인**(공통 차례 4~6)
- [ ] **Step 3: 사람에게 묻는다**
  - AskUserQuestion 둘: (1) 안 A / 안 B, (2) 자리 정리안 그대로 / 고칠 것 있음. 비교 보드 링크와 브록 모바일 크롭 사실(17.9% 가려짐)을 함께 준다.
  - (2) 의 질문 글에는 와이어프레임과 달라지는 곳을 적는다: 정보 버튼 넷 → 하나(작은 창 넷 → 합친 창 하나, 스타파워·하이퍼차지 없음), 1024 미만에서 스타플레이어가 빠짐, 목차 칸 수.
  - 답을 결정 기록에 적는다. 바뀐 것이 디자인 시스템 규칙이면 디자인 시스템 세션에 요청한다.

### Task 10: 이벤트 목록 (MapsDesktop · MapsMobile)

**Files:**
- Create: `design-mockups/project/MapsDesktop.dc.html`, `MapsMobile.dc.html`(필요하면 `tools/maps_boards.py`)
- Read: `notes/stage2-events.md` A장·3장(이벤트 카드)·5장

**Interfaces:**
- Produces: 이벤트 카드 마크업(EventCard)과 맵·모드 그림의 자산 주소(`asset_map.json` 의 `map`·`mode`). Task 11 이 쓴다.

- [ ] **Step 1: 그림 준비**
  - 먼저 사람에게 묻는다(2단계 공통 '그림'): 맵·모드·아이템·플레이어 아이콘·클럽 배지도 CDN 실제 그림으로 받을지. 종류별 대략 장수를 함께 보인다. 맵 이름을 실제 로테이션으로 바꾸는 것도 같은 답에 걸린다(자리표시면 와이어프레임 이름 그대로).
  - 지금 로테이션의 이벤트를 서비스(운영 API 또는 읽기 전용 DB)에서 얻는다. 와이어프레임의 묶음 둘('현재 진행 중'·'경쟁전 맵')과 카드 수에 맞춰 고른다.
  - 맵 그림 `event/map/<이벤트 번호>.webp` 와 모드 아이콘 `event/mode/icon/<모드 번호>.webp` 를 받아 올린다.
  - 와이어프레임의 맵 이름은 예시다. 서비스 값으로 바꾸고, 바꾼 것을 보드 메모에 적는다.
- [ ] **Step 2: 두 보드를 쓴다**
  - 헤더 `current="events"`, 하단 탭 `current="events"`.
  - 모바일 h1 은 1단계처럼 `isg-sr` 이다(첫 화면 상단 바가 로고다).
  - 카드는 DS EventCard 다: `surface` 면, `mode-*` 띠, 남은 시간 칩, 맵 이름 두 줄 자리, 4:5 맵 틀. 격자는 DS 규칙대로 데스크탑 자동 열, 모바일 3열이다.
  - 남은 시간 표기는 결정 13장의 '3시간 12분 남음' 꼴 하나다.
- [ ] **Step 3: 검사·게시·렌더·기록**(공통 차례 4~7)
  - 렌더에서는 360 의 3열 카드에서 맵 이름 두 줄과 칩 글자가 넘치지 않는지 본다.

### Task 11: 이벤트 상세 (MapDesktop · MapMobile)

**Files:**
- Create: `design-mockups/project/MapDesktop.dc.html`, `MapMobile.dc.html`(필요하면 `tools/map_boards.py`, `meta_boards.py` 의 `table()` 을 본뜬다)
- Read: `notes/stage2-events.md` B장·3장(상세)·4장

**Interfaces:**
- Consumes: Task 10 의 맵·모드 자산 주소
- Produces: 상세 머리 조립 모양(경로, 맵 틀, 모드 칸, 남은 시간 칩). Task 13 의 경로·칩이 이 모양을 쓴다.

- [ ] **Step 1: 두 보드를 쓴다**
  - 머리는 조립한다: 경로(데스크탑), 맵 틀(`isg-event__map`), 모드 칸(`isg-mode--tile`), 맵 이름(`title-1`/`title-2`), 줄 안 남은 시간 칩(`surface` 알약 `caption` 600), 결과형 표시.
  - 필터는 `isg-filterbar` 셀렉트 둘(티어 구간·패치)이다. 카드·선·보이는 이름은 두지 않는다.
  - 표는 DataTable spread 이고, 1단계 브롤러 목록 꼴을 따른다.
    - 열: 순위 · 브롤러 · 티어 · 승률 · 픽률 · 전체 대비 · 전투 · 함께하면 좋은 브롤러(핀).
    - 모바일은 순위를 숨기고, 전체 대비·전투·함께하면 좋은 브롤러는 펼친 행에 둔다.
  - **전체 대비**(와이어프레임과 다른 제안, 설계 2장: Task 15 에서 사람에게 묻는다)
    - DS 숫자 칸은 한 줄이라 와이어프레임의 두 줄('+2.3%p' / '전체 55.8%')을 그대로 둘 수 없다.
    - 데스크탑은 `isg-col-num` 한 줄 `+2.3%p` 다(`ink-2`, 색 없음, 부호 있음). '전체 55.8%'는 그 칸을 행 링크 위로 올린 `l-hint` 의 `title` 이다(마우스를 올려야 보인다).
    - 모바일은 숨는 열(`isg-col-wide`)이라 펼친 행 `dl` 에 '전체 대비 +2.3%p'와 '전체 승률 55.8%'를 값으로 둔다.
    - Task 15 의 질문에 와이어프레임의 두 줄 칸과 이 안을 나란히 보인다.
  - 짝 없는 행은 12장 시험 규칙이다(데스크탑 아이콘 + `title`, 모바일 문구).
- [ ] **Step 2: 검사·게시·렌더·기록**(공통 차례 4~7)

### Task 12: 플레이어 배틀 (PlayerDesktop · PlayerMobile)

**Files:**
- Create: `design-mockups/project/PlayerDesktop.dc.html`, `PlayerMobile.dc.html`(`tools/player_boards.py` 권장, 전투 행 10행)
- Read: `notes/stage2-player.md` 1장·4장·5장

- [ ] **Step 1: 그림 준비**
  - 플레이어 아이콘·클럽 배지(CDN), 모자란 초상·핀(요약 5장, 가스·로사·맥스·샌디는 번호를 찾는다), 모드 아이콘을 받는다.
  - 랭크 스티커·트로피·고정 클럽 그림은 프런트 에셋에서 꺼낸다.
- [ ] **Step 2: 두 보드를 쓴다**
  - 와이어프레임의 [내 전적]·별 버튼·하단 탭 다섯째 칸을 뺀다. 하단 탭 `current="none"`.
  - 갱신 버튼은 DS RefreshButton 의 기본 상태다('전적 갱신' + '최근 업데이트: 3분 전').
  - P1 띠는 DS KeyMetric(노랑)이다. 화면당 1~2곳 규칙을 지킨다.
  - 결과 띠는 DS ResultStrip 이다(요약 한 줄, 칸 글자 없음).
  - 전투 행은 조립한다(요약 1.4).
    - 결과 칸: DS ResultBadge 다. 와이어프레임의 48px 큰 블록은 쓰지 않는다(이 세션의 판단).
    - 모드: `isg-mode--tile`. 유형 칩은 조립(`fill` + `caption` 600).
    - 내 브롤러: 초상(행의 주인). 데스크탑 58×36, 모바일 39×24.
    - 팀원·상대·밴: 핀 24.
    - 트로피: Delta. 값이 없으면 `–` + `isg-sr` '기록 없음'.
    - 펼침: `isg-table__toggle` 모양.
    - 모바일 처치·피해 아이콘은 그림 출처가 없다. lucide 선 아이콘(`swords`·`flame`)으로 대신하고 메모에 적는다.
  - 펼친 상태는 와이어프레임 그대로 2·3·4행이다. 팀 카드(결과형)와 순위 카드(쇼다운)는 조립한다. 내 카드는 테두리 대신 면 차이로 가른다.
  - 머리줄·행 사이 선은 DS 표 규칙대로 뺀다.
- [ ] **Step 3: 검사·게시·렌더·기록**(공통 차례 4~7)
  - 렌더에서는 360 의 모바일 전투 행 둘째 줄(초상 39 + P11 + 트로피 + 처치·피해)이 넘치지 않는지 본다.

### Task 13: 브롤러 상세 (BrawlerDesktop · BrawlerMobile)

**Files:**
- Create: `design-mockups/project/BrawlerDesktop.dc.html`, `BrawlerMobile.dc.html`(`tools/brawler_boards.py` 권장)
- Read: `notes/stage2-brawler-detail.md` 1·2·4·5장, Task 9 의 답

**Interfaces:**
- Consumes: 9 의 답(머리 안, 자리 정리), Task 11 의 경로·칩 조립 모양

- [ ] **Step 1: 그림 준비**: 상대·조합 초상(불·대릴·엘 프리모·로사·에드거 등, 요약 6장), 콜트 아이템 13, 모드 아이콘 3, 랭킹 플레이어 아이콘 4, 빈 아이템 칸·정보 아이콘(프런트 에셋).
- [ ] **Step 2: 두 보드를 쓴다**
  - 머리는 지금 BrawlerHero 다. 9 에서 고른 안을 디자인 시스템이 반영했으면 그 판을 설치해 쓴다. 반영 전이면 지금 컴포넌트대로 그리고, 차이는 비교 보드에만 둔다(디자인 시스템 세션 요청).
  - 지표 띠는 DS `isg-keys` 다. 이벤트 셀렉트·점수·스타플레이어·데이터 부족 자리는 9 의 답대로 둔다.
  - 이기는 법(상대·2인·3인)은 DataTable 이다.
    - 조합의 짝은 초상이다(설계 5장).
    - 표는 카드 body 밖, 화면 여백까지 닿는 면으로 둔다(요약 4장 경우 1). 전투는 끝 열 `isg-col-num` 이다(요약의 (b)).
    - 열 제목은 '승률'이다. '콜트 승률'처럼 브롤러 이름을 넣지 않는다(긴 이름에서 넘친다).
  - [전체 보기] 넷은 Dialog 다. 대화상자 보드는 '이기는 법 — 전체 보기' 하나만 그린다.
  - 모바일 3인 조합: 세그먼트로 '3인 조합'을 고른 상태를 조절 `combo: two|three` 로 둔다. 와이어프레임에 없는 상태이지만 디자인 시스템 세션이 360 측정을 요청해서 그린다(결정 11장 3번).
  - 모바일 전폭 버튼(와이어프레임 셋)은 DS Button 규칙대로 글자 폭으로 둔다.
- [ ] **Step 3: 360 조합 측정**
  - 렌더로 3인 짝 이름 자리와 승률 칸을 잰다(조절 `three`).
  - 이름이 한 줄이라도 말줄임되거나 승률이 넘치면, 핀으로 바꾸지 말고 잰 값과 스크린샷을 들고 사람에게 묻는다(1단계 목록에서도 이름 셋 말줄임을 물었다).
- [ ] **Step 4: 검사·게시·렌더·기록**(공통 차례 4~7)

### Task 14: 플레이어 브롤러 (PlayerBrawlersDesktop · PlayerBrawlersMobile)

**Files:**
- Create: `design-mockups/project/PlayerBrawlersDesktop.dc.html`, `PlayerBrawlersMobile.dc.html`
- Read: `notes/stage2-player.md` 2·3·4장

- [ ] **Step 1: 두 보드를 쓴다**
  - 와이어프레임대로 그린다(결정 11장 2번).
    - 모바일 행은 펼친 행에 빌드·최고 트로피·승-패-무를 둔다. 상세 보기 링크는 1단계 규칙대로 빼고 행을 링크로 둔다.
    - 정렬 셀렉트 일곱 가지와 방향 버튼은 두 폭 모두에 둔다.
  - '브롤러 이름' 칸은 `isg-filters` 묶음이다.
  - 흐린 행은 DS `data-dim` 이다(투명도 대신 `ink-3`).
  - 시즌 세그먼트·유형 셀렉트는 와이어프레임 자리다.
  - 역할 칸 순서는 DS 순서다(탱커 → 대미지 딜러 → …). 와이어프레임 보드만 다르므로 메모에 적는다.
- [ ] **Step 2: 검사·게시·렌더**(공통 차례 4~6)
- [ ] **Step 3: 사람에게 묻는다**(AskUserQuestion 둘, 각 질문에 해당 보드 링크)
  - A: 모바일 펼친 행에 개인 기록을 둘지, DS 처럼 펼침 없는 표로 둘지.
  - B: 정렬 셀렉트 + 방향 버튼을 둘지, DS 처럼 표 머리 정렬만 둘지. 희귀도·최신순은 맞는 열이 없다.
  - 답을 결정 기록에 적는다. 디자인 시스템 규칙(DataTable·FilterBar)을 바꾸는 답이면 디자인 시스템 세션에 요청한다.

### Task 15: 2단계 렌더 확인과 사람 검토

- [ ] **Step 1: 전체 원본 검사**: 공통 차례 4 의 두 명령. Expected: 모두 통과.
- [ ] **Step 2: 렌더 확인**
  - 보드 열 장과 비교 보드를 1440·1024 / 390·360 에서 본다.
  - Review Focus 2단계 항목을 하나씩 대조한다.
- [ ] **Step 3: 결정 기록 정리**
  - 층마다 다른 문구 가운데 그린 화면에서 맞춘 것과 남긴 것을 한 장에 적는다(결정 11장 4번).
  - 이 세션의 판단(전체 대비 자리, 결과 배지, 처치·피해 아이콘 등)을 목록으로 적는다.
- [ ] **Step 4: 사람에게 캔버스 링크와 확인 결과를 넘기고 승인을 받는다.** 승인 전에는 Task 16 을 시작하지 않는다.

### 3단계 공통 (Task 16~24, 2026-12-06 다시 씀)

2단계 승인(결정 기록 38장) 뒤 다시 썼다. 사람 지시는 "이제 남은 작업은 끝까지 진행해줘. 한번에 검토할게." 다. 그래서 태스크마다 사람에게 묻지 않고, Task 24 에서 한 번에 검토받는다. 각 태스크는 이 절과 2단계 공통을 함께 읽는다.

**입력**

- 디자인 시스템: 태스크를 시작할 때 판을 대조한다(2단계 공통과 같다). 2026-12-06 기준 판은 `1796531976-132a` 다.
  - 요청 8·9 를 반영한 새 판이 오면, 그 태스크의 첫 단계로 설치한다.
  - 반영된 시안 임시 규칙을 지운다.
  - 영향받는 2단계 보드를 다시 렌더한다.
- 와이어프레임: 읽기 전용 사본 `design-mockups/ref/wireframe-3/`(판 `1796534090-8852`). 2단계 사본(`ref/wireframe/`)은 그대로 둔다.
- 화면 요약: `design-mockups/notes/stage3-{ranking-club,search,states-pages}.md`. 구역 차례, 문구, 디자인 시스템 대응, 어긋남, 필요한 그림이 들어 있다.

**2단계에서 이어지는 규칙**: 2단계 공통의 규칙과 결정 기록 12~38장이다. 특히 다음을 지킨다.

- 그림은 실제 그림이다(10장 사람 답). 실제 플레이어·클럽 이름은 쓰지 않고 와이어프레임 예시 이름을 쓴다. 브롤러·맵·모드는 서비스 표기다.
- 상태 문구는 디자인 시스템 StateView 표의 서비스 문구다.
- 게임 결 글자는 브롤러 이름·모드 띠에만 쓴다.
- 소개에서는 노하우 금지가 '와이어프레임 문구 그대로'보다 앞선다. develop #147 의 네 절(ImStarGG란? · 제공 기능 · 면책 안내 · 문의)을 따른다.

**사람 질문 대신 판단**

- 태스크 안에서 갈리는 곳은 와이어프레임과 디자인 시스템 쪽을 기본으로 고른다.
  - 진행 기록에 `Ruling:` 으로 적는다.
  - 태스크마다 결정 기록 한 장에 모은다.
  - Task 24 의 검토 묶음 장에서 다시 모은다.
- 멈추는 것은 넷이다.
  - 되돌릴 수 없는 일
  - 보안에 닿는 일
  - `cdn.imstargg.com`·`api.imstargg.com` 밖에서 내려받는 일
  - 디자인 시스템 워크트리를 고치는 일(디자인 시스템 세션에 요청한다)

**생성기 묶음**

| 생성기 | 태스크 | 보드 |
|---|---|---|
| `tools/ranking_boards.py` | 16 | RankingDesktop · RankingMobile |
| `tools/club_boards.py` | 17 | ClubDesktop · ClubMobile |
| `tools/search_boards.py` | 18 | SearchDesktop · SearchMobile |
| `tools/state_boards.py` | 19 · 20 · 21 | NotFound · PlayerNotFound · Error, 데스크탑 · 모바일 |
| `tools/page_boards.py` | 22 · 23 | About · Terms, 데스크탑 · 모바일 |

**태스크마다의 차례**: 2단계 공통의 1~7 그대로이고, 다음을 더한다.

- 게시할 때마다 `read_comments` 로 캔버스 스레드를 본다. 2단계에서 알림을 놓친 적이 있다.
- 진행 기록 줄은 게시와 같은 호출에 붙인다.
- 공통 조각에 값을 더하면, 그 조각을 불러오는 모든 보드를 다시 렌더한다.
- 스크린샷은 0.3~0.5 배율로 찍는다.

**실행 순서**: 16 → 17 → 18 → 19 → 20 → 21 → 22 → 23 → 24.

### Task 16: 랭킹 (RankingDesktop · RankingMobile)

**Files:**
- Create: `design-mockups/tools/ranking_boards.py` → `project/RankingDesktop.dc.html`, `RankingMobile.dc.html`
- Read: `notes/stage3-ranking-club.md` 1·2·4·5장, `tools/brawler_boards.py` 의 `ranking_card()`

**Interfaces:**
- Consumes: `tools/stage3_common.py`(head · tail · page_desktop · page_mobile · select · icon)
- Produces: 플레이어 아이콘 자산(`asset_map.json` 의 `player`). Task 17 · 18 이 쓴다.

- [ ] **Step 1: 그림 준비**: 플레이어 아이콘. 서비스 랭킹 응답(`notes/api-2026-12-06/stage3/players-KR.json`)의 `iconId` 가운데 아직 없는 번호를 골라 `cdn.imstargg.com/player/icon/<번호>.png` 에서 받는다. 이름 · 태그는 쓰지 않는다.
- [ ] **Step 2: 두 보드를 쓴다**
  - 헤더 `current="ranking"`, 하단 탭 `current="ranking"`, 모바일 상단 바 로고형 + `FooterMobile`.
  - 플레이어 탭만 그린다(클럽 · 브롤러별 탭은 링크만). 탭은 DS Tabs 다.
  - 국가는 FilterBar 안 Select 하나다(값 '한국', 이름 `isg-sr`).
  - 표는 `ranking_card()` 꼴의 네 열(순위 · 변동 · 플레이어 · 트로피)이다. 모든 폭에서 네 열이고 펼침은 없다(DataTable README '숨는 열이 없는 표'). 변동 null 은 '신규'(`ink-2`)다.
  - 20행은 와이어프레임 예시 이름이다. 끝에 보조 버튼 '더 보기'(글자 폭).
  - 데스크탑은 960 묶음이고, 모바일 h1 은 `isg-sr` 다.
- [ ] **Step 3: 검사·게시·렌더·기록**(공통 차례 4~7)
  - 원본 확인: 보드에 랭킹 응답의 실제 이름이 없다(`grep`).

### Task 17: 클럽 (ClubDesktop · ClubMobile)

**Files:**
- Create: `design-mockups/tools/club_boards.py` → `project/ClubDesktop.dc.html`, `ClubMobile.dc.html`
- Read: `notes/stage3-ranking-club.md` 3·4·5장, `tools/player_boards.py`(프로필 카드 · P1 · 갱신), `tools/brawler_boards.py` 의 `crumbs()`

**Interfaces:**
- Consumes: Task 16 의 플레이어 아이콘 자산
- Produces: 클럽 배지 자산(`asset_map.json` 의 `club`). Task 18 이 쓴다.

- [ ] **Step 1: 그림 준비**: 클럽 배지(`cdn.imstargg.com/club/badge/<번호>.png`). 번호는 클럽 랭킹 응답의 `badgeId` 에서 고른다.
- [ ] **Step 2: 두 보드를 쓴다**
  - 헤더 · 하단 탭은 '랭킹'이다. 모바일 상단 바는 하위형(`title="브롤 연구소"`)이고 `FooterMobile` 을 둔다.
  - 데스크탑 경로는 `crumbs()` 꼴이다. 머리는 플레이어 프로필 카드 꼴이다.
    - 배지는 64 칸에 `contain` 이다.
    - 유형 칩은 `.l-tag` 다.
    - 소개는 두 줄 말줄임 + 글자 버튼 '소개 더 보기'다.
    - 갱신 버튼 글자는 '갱신'이다.
  - P1 넷(총 트로피 · 멤버 · 평균 트로피 · 필요 트로피). 총 트로피에 트로피 그림을 둔다.
  - 멤버 표 열: 순위(1024 미만 숨김) · 멤버 · 역할(글자) · 트로피(정렬 머리, 내림차순). 펼침은 없고, 보조 버튼 '더 보기'를 둔다.
  - 트로피 분포는 카드 안 막대 줄로 조립한다(노랑 없음). 필요 트로피 선은 점선이다.
  - 모바일
    - 정렬 셀렉트는 빼고 표 머리로 정렬한다.
    - 세그먼트 '멤버' · '트로피 분포'를 둔다(조절 `view`: members · dist).
    - 클럽 소개는 접는 카드다.
- [ ] **Step 3: 검사·게시·렌더·기록**(공통 차례 4~7)

### Task 18: 통합 검색 (SearchDesktop · SearchMobile)

**Files:**
- Modify: `design-mockups/project/HeaderDesktop.dc.html`(prop `query`), `TopBarMobile.dc.html`(mode `search` + prop `query`)
- Create: `design-mockups/tools/search_boards.py` → `project/SearchDesktop.dc.html`, `SearchMobile.dc.html`
- Read: `notes/stage3-search.md` 전부

**Interfaces:**
- Consumes: Task 16 · 17 의 아이콘 · 배지 자산
- Produces: 조각 값 `HeaderDesktop query`, `TopBarMobile mode="search" query`. 기본값이면 지금 모양 그대로다.

- [ ] **Step 1: 조각을 고친다.** TopBarMobile 의 renderVals 를 root · sub · search 셋으로 나눈다. 안내 문구는 '#태그 또는 이름'이다. 그 뒤 조각을 쓰는 1 · 2단계 보드 몇 장을 렌더해 그대로인지 본다.
- [ ] **Step 2: 그림 준비**: 랭크 그림 셋(legendary_3 · mythic_1 · diamond_2, 프런트 에셋)을 올린다.
- [ ] **Step 3: 두 보드를 쓴다**
  - 조절 `state`: result(기본, '콜트') · none('콜트123456') · tag('#2PQ9L8YV').
  - 묶음 차례는 브롤러 → 플레이어 → 클럽이다. 이벤트 묶음은 그리지 않는다.
  - 브롤러 행: 콜트 초상 · 역할 아이콘 · S · 55.8%(브롤러 목록 값).
  - 플레이어 행
    - 열: 플레이어 · 클럽 · 랭크(데스크탑만) · 트로피.
    - 이름의 맞는 부분은 `<mark><b>` 다. 바탕은 지운다.
  - 클럽 행: 배지 · 이름 · 태그 · 멤버 · 트로피.
  - 결과 없음: StateView `no-result` 와 `'콜트123456' 검색 결과가 없습니다.`
  - tag 상태의 모르는 태그 행은 `user` 아이콘 칸 · 태그 · '불러오기' › 이고, PlayerNotFound 보드로 잇는다.
  - 태그 찾는 법 글자 버튼: 데스크탑은 h1 줄 끝, 모바일은 첫 묶음 위다.
  - 하단 탭은 `none` 이고 모바일 하단을 둔다.
- [ ] **Step 4: 검사·게시·렌더·기록**(공통 차례 4~7)

### Task 19 · 20 · 21: 404 · 플레이어·클럽 없음 · 오류 (생성기 하나)

**Files:**
- Create: `design-mockups/tools/state_boards.py` → `project/{NotFound,PlayerNotFound,Error}{Desktop,Mobile}.dc.html`
- Read: `notes/stage3-states-pages.md` 1~4 · 7장, `project/TagGuide.dc.html`

- [ ] **Step 1: 쪽 상태 틀을 조립한다**
  - 가운데 세로 묶음(그림 → 제목 h1 → 버튼 줄)이다.
  - 제목은 `title-1` · `title-2` 다.
  - 헤더 · 하단 탭은 `none`, 모바일 상단 바는 로고형이고, 여섯 모바일 보드 모두 `FooterMobile` 을 둔다.
- [ ] **Step 2: 404**
  - 큰 '404' 는 `metric-lg` `ink-3`(`aria-hidden`)다. 제목은 '페이지를 찾을 수 없어요', 주 버튼은 '홈으로'다.
  - 조절 `kind`: page · brawler('브롤러를 찾을 수 없어요' + [브롤러 목록]) · event('이벤트를 찾을 수 없어요' + [이벤트 목록]).
- [ ] **Step 3: 플레이어·클럽 없음**
  - 조절
    - `kind`: player · club
    - `state`: ready · running · failed · missing
    - `guide`: closed · open
  - 기본값은 데스크탑 ready, 모바일 missing 이다.
  - 문구는 notes 3.2 표다.
  - 그림은 `user` · `users` 아이콘이다.
  - 태그 찾는 법은 버튼 줄 아래 한 줄이다. open 이면 보드 안에 TagGuide 대화상자를 그린다(kind 를 따른다).
- [ ] **Step 4: 오류**
  - 그림은 `circle-alert`(`down`)다. 제목은 '문제가 발생했어요', 버튼은 주 '다시 시도' · 보조 '홈으로'다.
  - 둘째 문장은 DS StateView 규칙대로 뺀다.
- [ ] **Step 5: 검사·게시·렌더·기록**(공통 차례 4~7). 세 태스크를 한 번에 게시하고, 진행 기록은 태스크마다 한 줄씩 남긴다.

### Task 22 · 23: 소개 · 이용약관 (생성기 하나)

**Files:**
- Create: `design-mockups/tools/page_boards.py` → `project/{About,Terms}{Desktop,Mobile}.dc.html`
- Read: `notes/stage3-states-pages.md` 5 · 6장, `git show origin/develop:imstargg-frontend/app/{about,terms}/page.tsx`

- [ ] **Step 1: 소개**
  - 절은 develop 차례다: ImStarGG란? · 제공 기능 · 면책 안내 · 문의.
  - 본문은 develop 글 그대로다(제목 아래 부연은 뺀다).
  - 제공 기능: 화면 링크 다섯(와이어프레임 이름) + develop 설명 한 줄. 데스크탑은 카드 격자, 모바일은 카드 하나 안의 줄이다.
  - 문의의 '의견 보내기'는 보조 버튼이다(`aria-haspopup="dialog"`).
  - 노하우 확인: 네 절 밖의 집계 · 데이터 처리 · 출처 설명이 없다.
- [ ] **Step 2: 이용약관**
  - h1 + '최종 업데이트: 2026년 6월 17일' + 일곱 절(develop 글 그대로)이다.
  - 데스크탑은 왼쪽 목차를 조립한다(막대 없이 글자 굵기, 첫 절 `aria-current="location"`). 모바일에는 목차가 없다.
- [ ] **Step 3: 검사·게시·렌더·기록**(공통 차례 4~7)

### Task 24: 3단계 렌더 확인 · 최종 검토 · 마무리

- [ ] **Step 1: 전체 원본 검사**(공통 차례 4)와 `impeccable detect`(새 16보드)
- [ ] **Step 2: 렌더 확인**
  - 새 16보드를 1440 · 1024 / 390 · 360 에서 본다.
  - 다크 임시판으로 한 번 보고, 기본값으로 되돌린다.
  - Review Focus 3단계 항목을 하나씩 대조한다.
- [ ] **Step 3: 캔버스 메모 정리**: 모든 보드 메모를 결정 기록 35~마지막 장과 대조한다.
- [ ] **Step 4: 새 눈 검토**
  - 가장 능한 모델의 검토자 하나에게 맡긴다. 넘길 것:
    - 로컬 `design-mockups/project/`
    - 계획 · 설계
    - Review Focus
    - 진행 기록의 `Ruling:` 줄
  - Critical · Important 는 한 번에 고친다.
- [ ] **Step 5: 결정 기록 검토 묶음 장**
  - 3단계의 판단(`Ruling:`)을 모아 사람이 한 번에 볼 수 있게 적는다.
  - 메모 `project_frontend_redesign_design` 을 남긴다.
  - 공유 노트 폴더에 인수 노트를 쓴다.
- [ ] **Step 6: 사람에게 캔버스 판과 링크를 넘기고 3단계 승인을 받는다.**
