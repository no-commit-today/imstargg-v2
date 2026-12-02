# ImStarGG 디자인 시스템 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 승인된 설계대로 Design System 아티팩트 https://claude.ai/artifact/4wMga6Go8Je8TauVVWrJmy 를 채운다. 토큰(두 테마), 브랜드 북, 글꼴, 로고, 컴포넌트 25개, 표지가 들어간다.

**Architecture:**
- 모든 파일은 워크트리의 `design-system/` 아래에서 만든다. 커밋하지 않는다. 스크래치는 예고 없이 지워지므로 쓰지 않는다.
- 게시할 파일은 `design-system/project/` 아래, 아티팩트의 `project/` 경로와 똑같이 둔다.
- 컴포넌트 CSS 는 `design-system/css/<Comp>.css` 로 나눠 쓴다. `tools/build_css.py` 가 이를 이어 붙여 `project/components/bundle.css` 를 만든다.
- 검사기 `tools/check.js` 는 헤드리스 Chrome 에서 미리보기를 두 테마 · 네 폭으로 렌더한다. 넘침, 대비, 포커스, 터치 크기, 1024 경계를 잰다.
- 마지막에 한 번만 게시한다. 색인(`design-system.json`)도 그 호출에 함께 보낸다.

**Tech Stack:** HTML · CSS(클래스 방식, React 묶음 없음), Python 3(uv, 의존성 없음), Node 24(의존성 없음), Google Chrome 헤드리스, lucide-react 1.11.0 아이콘(메인 체크아웃 `imstargg-frontend/node_modules` 에서 SVG 로 뽑음).

**Spec:** `docs/superpowers/specs/2026-12-02-design-system-design.md` (승인 2026-12-02). 실행하는 쪽은 이 계획과 설계를 함께 읽는다.

**참고 자료**
- 형식 규칙: 아티팩트의 `artifact-type/reference/format.md` · `craft.md` · `cover.md`. 읽을 때는 Artifact `read` 에 `url` + `path` 를 준다.
- 와이어프레임: 캔버스 https://claude.ai/artifact/W3raa2XcFSk67p2Zb18cxs (V50) 의 `project/Components.dc.html` 과 각 화면 보드.
- develop 화면 말: `git show origin/develop:imstargg-frontend/...`

## Global Constraints

- 아티팩트 형식
  - `tokens.json` 은 목록 모양이다. 이름 규칙은 `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`, type 을 뺀 모든 계열에서 한 번씩만 쓴다.
  - 색 값은 hex 나 `rgb()/rgba()` 또는 `"{다른-색-토큰}"` 별칭만 쓴다. `var()`, `color-mix()`, 이름 색, 그라데이션은 안 된다.
  - 테마는 `light` 가 먼저, 그다음 `dark` 다. motion 계열은 없다.
- 절대 쓰지 않는 파일: `tokens.css`, `manifest.json`, `api/`, `index.html`, `SKILL.md`, `artifact-type/`.
- 미리보기
  - 1행은 `<!-- @dsCard group="<그룹>" height=N -->` 이다. 그 뒤에 `<!doctype html>` 완전한 문서가 온다. `<html>` 에 `data-theme` 를 두지 않는다(프레임이 정한다).
  - `<iframe> <frame> <object> <embed> <portal> <noscript>` 는 쓰지 않는다.
  - 그림은 `/_blob/<id>`, `../../<path>`, `data:` 만 쓴다.
- 그룹 이름은 `기초`, `데이터 표시`, `화면 부품` 세 개다. `Cover` 폴더에는 `preview.html` 만 둔다(README 가 있으면 표지가 아니게 된다).
- 클래스 접두사는 `isg-` 다. 미리보기 전용 배치 클래스는 `pv-` 로 쓰고, 해당 미리보기의 `<style>` 에만 둔다. 미리보기 스타일의 색·간격은 토큰 변수만 쓴다.
- 상태는 ARIA 속성으로 나타낸다: `aria-pressed`, `aria-checked`, `aria-selected`, `aria-current`, `aria-expanded`, `aria-sort`, `aria-busy`, `disabled`.
- 대비
  - 글자는 4.5:1, 24px 이상이거나 굵은 19px 이상이면 3:1.
  - 의미 있는 테두리·포커스 표시·아이콘은 3:1.
  - 두 테마 모두, 미리보기 안에서도 지킨다.
- 와이어프레임 규칙
  - 화면에 설명 문구를 두지 않는다. 터치 대상은 44px 이상이다.
  - 모바일 버튼은 글자 폭으로 둔다(전폭 금지). 모바일에서 가로 스크롤이 없어야 한다.
  - 숫자는 `tabular-nums`, 비율 값은 숫자만 쓴다(막대 금지).
  - P1 띠는 화면당 1–2곳이다.
- 노란색 `#FFC60A` 은 로고 · P1 띠 · S 티어에만 쓴다. 글자 색이나 선택 표시로 쓰지 않는다. 선택 상태와 주 버튼은 잉크색 채움이다.
- 레이아웃 경계는 뷰포트 1024px 다. 미만은 모바일 모양, 이상은 데스크탑 모양이다.
  - 모바일은 768 이상에서 내용 폭을 720 으로 묶는다. 데스크탑은 최대 1280 이다.
  - 좌우 여백은 데스크탑 24, 모바일 16 이다.
- 글은 develop · 와이어프레임 문구를 그대로 쓴다. 판수는 "전투", 버튼은 동사로 쓴다. 느낌표·이모지는 쓰지 않는다.
- 노하우(티어 산정·집계 기준·데이터 처리)는 README·예시 어디에도 싣지 않는다.
- 공개물에 사람 이름·이메일을 넣지 않는다. 색인의 `lastChange.by` 는 `"Claude"` 로 둔다.
- 반목표: 파랑-보라 그라데이션, 이모지 장식, 왼쪽 색 띠 카드, 색만으로 뜻 전하기, 숫자보다 장식이 먼저 보이는 화면.

## Review Focus

1. **긴 이름과 큰 숫자 (360 폭)**: 플레이어 이름 15자, 클럽 이름 15자, `1,284,302전투` 같은 7자리 숫자가 표 · 검색 드롭다운 · 이벤트 카드에서 말줄임으로 끝나야 한다. 가로 넘침이 생기면 안 된다. 해당 미리보기에 이 표본을 넣고(작업 6·7·8) 검사기의 넘침 검사로 막는다.
2. **게임 그림이 없을 때**: 브롤러 얼굴은 첫 글자, 플레이어 아이콘은 이름 첫 글자, 클럽 배지는 고정 그림 자리로 대신한다. 깨진 그림 표시가 보이면 안 된다. `BrawlerAvatar` 미리보기에 그림 없는 칸을 넣는다(작업 6).
3. **움직임 줄이기 설정**: 울트라 칸은 멈추고 대각선 무지개 한 순간을 보여야 한다. 검사기는 `--force-prefers-reduced-motion` 으로 한 번 더 돌려 `animation-play-state` 가 `paused` 인지 본다(작업 3 검사기, 작업 6 단언).
4. **키보드 포커스 (잉크 띠 위 포함)**: 모든 조작 요소에 2px 실선 포커스 표시가 있어야 한다. 바로 뒤 바탕과 3:1 이상이어야 하며, 헤더 띠 위에서는 `focus-ring-inverse` 를 쓴다. 검사기가 요소마다 `focus()` 한 뒤 잰다(작업 3, 작업 9 단언).
5. **같은 화면의 많은 울트라 칸**: 64px 얼굴 하나에 칸이 30개다. 이 칸들의 움직임 때문에 레이아웃이 다시 계산되면 안 된다. 울트라 칸은 `background-color` 키프레임만 쓰고 크기·위치를 바꾸지 않는다. `will-change` 도 쓰지 않는다. `BrawlerAvatar` README 에 적는다. 키프레임에 `background-color` 밖의 속성이 없는지는 작업 6 의 grep 검사로 막는다.

---

## 파일 구조

```
design-system/                     워크트리 안, 커밋하지 않음
  inventory.json                   컴포넌트 25개의 이름·그룹·순서 (유일한 목록)
  css/00-base.css                  html 바탕, 글꼴, tabular-nums, 포커스, isg-float, isg-icon
  css/<Comp>.css                   컴포넌트별 규칙 (25개)
  icons/<lucide-name>.svg          미리보기에 그대로 넣을 아이콘
  tools/tokens.py                  tokens.json 문법 검사 → out/tokens.css 컴파일 → 대비 계산 → project/contrast.md
  tools/pairs.json                 대비를 잴 짝 (전경, 배경, 기준)
  tools/build_css.py               css/ → project/components/bundle.css
  tools/lucide.mjs                 lucide-react 아이콘 → icons/*.svg
  tools/check.js                   미리보기 검사기
  tools/assets.json                로고 업로드 기록 (blob id·size·type)
  out/                             생성물 (tokens.css, 검사용 프레임, 스크린샷) — 게시 안 함
  project/                         게시 대상 = 아티팩트의 project/
    design-system.json             색인, 마지막에
    tokens.json
    README.md                      브랜드 북
    contrast.md                    "# 대비" 절 (tokens.py 가 만듦)
    fonts/PretendardVariable-subset.woff2
    assets/Logos/README.md         (로고 그림은 업로드, 파일로 보내지 않음)
    assets/Logos/<4 files>         업로드 원본 (로컬에만)
    components/bundle.css          build_css.py 생성물
    components/<Comp>/preview.html, README.md   × 25
    components/Cover/preview.html
```

`inventory.json` 모양: `{"groups":["기초","데이터 표시","화면 부품"],"components":[{"name":"Button","group":"기초"}, …]}`. 순서는 설계 5장 그대로다.

- 기초: Button, SegmentedControl, Select, SearchField, FilterChip, BottomSheet, Tabs, RoleFilter
- 데이터 표시: DataTable, TierBadge, ResultBadge, ResultStrip, KeyMetric, Card, BrawlerAvatar, RarityLabel, ItemSlots, Delta
- 화면 부품: RefreshButton, SearchDropdown, BrawlerInfoPopover, EventCard, StateView, AppHeader, BottomTabBar

## 토큰 이름 (모든 작업이 이 이름을 쓴다)

이 표의 값은 설계 6장의 초안이다. 대비 검사에서 떨어지면 역할을 지키면서 값을 다듬는다. "→" 는 별칭이다.

| 이름 | light | dark | 쓰는 곳 |
|---|---|---|---|
| `canvas` | #F2F3F5 | #0E1014 | 페이지 바탕 |
| `surface` | #FFFFFF | #16191F | 카드·표 본문·컨트롤 |
| `surface-sunken` | #F6F7F9 | #1C2027 | 표 머리, 입력 칸 |
| `surface-hover` | #EEF0F3 | #232830 | 호버·눌림, 스켈레톤 |
| `line` | #E3E6EA | #2B3039 | 구분선, 카드 테두리 |
| `line-control` | #8C929E | #6E7582 | 컨트롤 테두리 (3:1) |
| `ink` | #16181D | #ECEEF2 | 본문 글자, 선택 채움, 주 버튼 채움 |
| `ink-2` | #4B515D | #B4BAC5 | 보조 글자 |
| `ink-3` | #656B78 | #8F96A3 | 흐린 글자, 흐린 행 |
| `on-ink` | #FFFFFF | #16181D | `ink` 채움 위 글자 |
| `focus-ring` | → `ink` | → `ink` | 포커스 표시 |
| `focus-ring-inverse` | → `header-ink` | → `header-ink` | 헤더 띠 위 포커스 |
| `header-bg` | #16181D | #16191F | 헤더 띠 (두 테마 모두 어둡게) |
| `header-ink` | #FFFFFF | #ECEEF2 | 헤더 글자 |
| `header-ink-2` | #B4BAC5 | #B4BAC5 | 헤더 보조 글자, 자리표시 글 |
| `header-field` | #2B3039 | #232830 | 헤더 검색 칸 바탕 |
| `header-line` | #6E7582 | #6E7582 | 헤더 검색 칸 테두리 (3:1) |
| `brand` | #FFC60A | #FFC60A | 로고·표지만 |
| `p1-bg` | #FFF3C4 | #2B2410 | P1 띠 |
| `p1-ink` | → `ink` | #FFC60A | P1 큰 숫자 |
| `win-bg` / `win-ink` | #2563D9 / #FFFFFF | #5B8FF0 / #0E1014 | 승 |
| `loss-bg` / `loss-ink` | #FDE8E8 / #B42318 | #3B1D20 / #FF9F97 | 패 (`loss-ink` 는 결과 띠 패 칸 테두리도) |
| `draw-line` | → `line-control` | → `line-control` | 무 점선 |
| `up` / `down` | #2563D9 / #B42318 | #5B8FF0 / #FF9F97 | 트로피·순위 오르내림 글자 |
| `tier-s-bg` / `tier-s-ink` | #16181D / #FFC60A | #FFC60A / #16181D | S |
| `tier-a-bg` / `tier-a-ink` | #454B57 / #FFFFFF | #C9CED6 / #16181D | A |
| `tier-b-bg` / `tier-b-ink` | #9AA0AB / #16181D | #6E7582 / #FFFFFF | B |
| `tier-c-bg` / `tier-c-ink` | #E3E6EA / #16181D | #2B3039 / #ECEEF2 | C |
| `tier-d-line` / `tier-d-ink` | → `line-control` / → `ink-2` | 같음 | D (점선) |
| `rarity-starting` … `rarity-legendary` | #94D6F4 #2EDD1C #1494FC #B414EC #F44444 #FFF11E | 같음 (값 하나) | 기본·희귀·초희귀·영웅·신화·전설 |
| `on-rarity-<6>` | #16181D, `epic` 만 #FFFFFF | 같음 | 희귀도 색 위 글자 |
| `rarity-ultra-00` … `rarity-ultra-11` | #26003A #540087 #890093 #BC1786 #EE5354 #FE8432 #FEAA19 #EADA20 #BFFB36 #6DFF72 #92FECF #CFFFEA | 같음 | 울트라 키프레임 |
| `on-rarity-ultra` | #FFFFFF | 같음 | 울트라 첫 글자 (`rarity-ultra-00` 원판 위) |
| `scrim` | rgba(14,16,20,0.48) | rgba(0,0,0,0.6) | 바텀 시트 뒤 |

나머지 계열
- spacing: `space-2` · `space-4` · `space-6` · `space-8` · `space-12` · `space-16` · `space-20` · `space-24` · `space-32` · `space-40` · `space-48` · `space-64`
- radius: `radius-4` · `radius-6` · `radius-8` · `radius-12` · `radius-pill`(999px)
- shadow: `shadow-float`(드롭다운·정보 창), `shadow-sheet`(바텀 시트, 위쪽 그림자). 둘 다 테마별 값.
- size 계열: `control-h` 44px · `control-h-dense` 36px · `row-h-desktop` 56px · `row-h-mobile` 60px · `touch-min` 44px · `avatar-24` · `avatar-36` · `avatar-64`(와이어프레임 크기) · `content-max` 1280px · `content-max-mobile` 720px · `gutter-desktop` 24px · `gutter-mobile` 16px · `breakpoint-desktop` 1024px · `breakpoint-center` 768px
- type
  - families: `sans` = `"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`
  - fonts: 한 개, `{"family":"Pretendard Variable","file":"fonts/PretendardVariable-subset.woff2","weight":"45 930","style":"normal"}`
  - 그룹 `제목`: `title-1` 28/36·700, `title-2` 22/30·700, `title-3` 18/26·700, `title-4` 16/24·600
  - 그룹 `본문`: `body` 15/22·400, `body-strong` 15/22·600, `small` 13/18·400, `caption` 12/16·400, `label` 12/16·600
  - 그룹 `숫자`: `metric-lg` 32/36·700, `metric-md` 24/28·700, `metric-sm` 16/20·700

희귀도 속성 값은 develop `BrawlerRarity` 와 이렇게 맞춘다: STARTING_BRAWLER=`starting`, RARE=`rare`, SUPER_RARE=`super-rare`, EPIC=`epic`, MYTHIC=`mythic`, LEGENDARY=`legendary`, ULTRA_LEGENDARY=`ultra`.

---

### Task 1: 작업 공간 · 목록 · 토큰 · 대비 검사

**Files:**
- Create: `design-system/inventory.json`, `design-system/tools/pairs.json`, `design-system/tools/tokens.py`, `design-system/project/tokens.json`
- Generated: `design-system/out/tokens.css`, `design-system/project/contrast.md`

**Interfaces:**
- Produces:
  - 위 표의 토큰 이름 전부.
  - `uv run -q python3 -I design-system/tools/tokens.py check` 는 실패 하나라도 있으면 종료 코드 1 이다.
  - `out/tokens.css` 는 format.md 의 "tokens.css as compiled" 배치를 따른다.
    - `:root, [data-theme="light"] {색·그림자}`, `[data-theme="dark"] {…}`
    - `:root {간격·모서리·size·--font-sans}`
    - 스타일마다 `.title-1` 같은 클래스
    - `@font-face` 하나: src 는 `../project/fonts/…`, `font-weight: 45 930`

- [ ] **Step 1: 짝 목록과 검사기를 먼저 쓴다**

`pairs.json` 은 `[{"fg":"ink","bg":["canvas","surface","surface-sunken","surface-hover"],"min":4.5}, …]` 모양이다. 들어갈 짝은 아래와 같다.
- `ink` · `ink-2` · `ink-3` × 바탕 네 개 (4.5)
- `on-ink`/`ink`, `header-ink`/`header-bg`, `header-ink-2`/`header-bg`, `header-ink-2`/`header-field` (4.5)
- `ink-2`/`p1-bg` (4.5), `p1-ink`/`p1-bg` (3, 24px 이상 숫자)
- `win-ink`/`win-bg`, `loss-ink`/`loss-bg` (4.5)
- `up` · `down` × `surface`·`surface-sunken`·`canvas` (4.5)
- `tier-<s|a|b|c>-ink`/`tier-<…>-bg`, `tier-d-ink`/`surface` (4.5)
- `on-rarity-<6>`/`rarity-<6>`, `on-rarity-ultra`/`rarity-ultra-00` (4.5)
- 3:1 짝
  - `line-control` × `surface`·`canvas`·`surface-sunken`
  - `header-line`/`header-bg`
  - `focus-ring` × 바탕 네 개 + `p1-bg`
  - `focus-ring-inverse`/`header-bg`
  - `ink`(선택 채움)/`surface`
  - `win-bg`/`surface`, `loss-ink`/`surface`, `draw-line`/`surface`

`tokens.py check` 가 하는 일
- format.md 문법 검사: 이름 정규식, 계열을 건너 중복 없음, 색 값 형식, 별칭이 있는 토큰을 가리키는지, 모든 토큰에 `usage` 가 있는지.
- 별칭을 풀어 테마별 실제 값을 구하고 WCAG 2 상대 휘도로 대비를 잰다. rgba 는 짝의 바탕 위에 섞어서 잰다.
- `out/tokens.css` 와 `project/contrast.md` 를 쓴다.
  - `contrast.md` 는 `# 대비` 제목, 테마별 표(전경 · 바탕 · 비율 · 기준 · 통과), 포커스 표시 규칙 한 줄이다.
- 끝에 `tokens ok: <색 수> colors · light <통과>/<전체> · dark <통과>/<전체>` 를 찍는다.

- [ ] **Step 2: 실패를 확인한다**

Run: `uv run -q python3 -I design-system/tools/tokens.py check`
Expected: 종료 코드 1, `tokens.json` 이 없다는 메시지.

- [ ] **Step 3: `inventory.json` 과 `tokens.json` 을 쓴다**

`tokens.json` 은 `{"name":"ImStarGG","version":1,"color":{themes,tokens},"type":{…},"spacing":{tokens},"radius":{tokens},"shadow":{tokens},"size":{tokens}}` 이다.

usage 쓰는 법
- 글자 색은 읽히는 바탕을 적는다(예: "본문 글자. `canvas`·`surface`·`surface-sunken`·`surface-hover` 위").
- 희귀도·울트라 색에는 쓰는 곳(`BrawlerAvatar` 배경, `RarityLabel` 색 칸, 울트라 키프레임 순서)을 적는다.
- 노하우는 적지 않는다.

- [ ] **Step 4: 통과를 확인한다**

Run: `uv run -q python3 -I design-system/tools/tokens.py check`
Expected: 종료 코드 0, `tokens ok: … light N/N · dark N/N`. 떨어진 짝은 역할을 지키며 값을 고쳐 다시 돌린다. 고친 값은 끝 보고에 적는다.

### Task 2: 글꼴 · 로고 업로드 · 브랜드 북

**Files:**
- Create
  - `design-system/project/fonts/PretendardVariable-subset.woff2`: `git show origin/develop:imstargg-frontend/app/fonts/PretendardVariable-subset.woff2` 로 꺼낸다. 448KB 바이트가 같아야 한다.
  - `design-system/project/assets/Logos/{imstargg-logo.png,logo.webp,logo-full.webp,imstargg-favicon.svg}`: develop 에서 그대로 꺼낸다. 경로는 `git ls-tree -r --name-only origin/develop imstargg-frontend | grep -E 'imstargg-logo.png|/logo.webp|logo-full.webp|imstargg-favicon.svg'` 로 찾는다.
  - `design-system/tools/assets.json`, `design-system/project/assets/Logos/README.md`, `design-system/project/README.md`

**Interfaces:**
- Consumes: Task 1 토큰 이름.
- Produces:
  - `tools/assets.json` = `{"<file>":{"name","blob","size","type"}}`. `blob` 은 업로드 결과 `/_blob/<id>` 의 `<id>` 다.
  - 이후 미리보기는 로고를 `/_blob/<logo.webp id>` 로 부른다.
  - 검사기는 `/_blob/` 주소를 로컬 `project/assets/Logos/<file>` 로 바꿔 렌더한다.

- [ ] **Step 1: 파일을 꺼내고 바이트를 대조한다**

Run: `cmp` 로 꺼낸 글꼴을 `git show` 출력과 비교한다. 로고 4개도 같은 방법이다.
Expected: 차이 없음.

- [ ] **Step 2: 로고 4개를 업로드한다**

Artifact `publish` 를 `url`=시스템, `file_path`=각 파일, `asset:true` 로 부른다. png·webp·svg 는 `file_paths` 한 번에 보낼 수 있다. 결과의 id·크기·형식을 `assets.json` 에 적는다.
Expected: 4개 모두 `/_blob/<id>` 를 받는다.

- [ ] **Step 3: `assets/Logos/README.md` 를 쓴다**

파일마다 한 줄씩 쓴다. 내용은 어느 바탕용인지(흰 글자 로고는 어두운 바탕 전용, `header-bg` 위)와 최소 높이다. 밝은 바탕용 검은 글자 로고가 없다는 사실도 적는다.

- [ ] **Step 4: `README.md`(브랜드 북)를 쓴다**

제목·출처·빌드 메모 없이 명령형으로 쓰고, 토큰 이름을 직접 부른다.

| 절 | 담을 것 |
|---|---|
| 내용 원칙 | 설계 6.4 말투 규칙, 실제 문구 예("전적 갱신", "다시 시도", "이 시즌 통계 데이터가 없습니다.", "최근 업데이트: 3분 전"), 설명 문장 금지 |
| 시각 기초: 색 | 중립 우선, 노랑 세 곳, 선택=잉크 채움, 승패 표기, 희귀도·울트라 규칙, 티어 명도 순서 |
| 시각 기초: 글자 | Pretendard 하나, `tabular-nums`, 스타일 표 |
| 시각 기초: 간격·모서리 | 4px 단위, 모서리 규칙 |
| 시각 기초: 그림자 | 떠 있는 것만, 카드는 테두리 |
| 시각 기초: 레이아웃 | 1024 두 모양, 720·1280, 24/16, 바뀌는 컴포넌트 목록 |
| 시각 기초: 상태 | 호버 `surface-hover`, 비활성, 포커스 2px 실선 2px 띄움, `focus-ring-inverse` |
| 시각 기초: 움직임 | 울트라만 움직이고 그 밖은 150ms 이하 색 전환, 움직임 줄이기 |
| 정보 위계 | P1 띠 화면당 1–2곳 · P2 카드 · P3 접기·탭 |
| 아이콘·그림 | lucide-react 1.11, 선 2px, 20px. 이모지 금지. 게임 그림은 서비스가 저장한 주소를 쓰고 시스템에는 자리만 있다(`avatar-*` 크기, 희귀도 배경). 플레이어 아이콘·클럽 배지는 `BrawlerAvatar` 자리 규칙을 따른다 |
| 로고 | `header-bg` 띠 위에만. 밝은 테마도 헤더는 잉크 띠 |
| 쓰는 법 | `data-theme` 두 값, `bundle.css` 클래스 접두사 `isg-`, 상태는 ARIA, `data-shape` 강제 모양 |

`Consuming` 절은 쓰지 않는다(페이지가 붙인다).

Run: `grep -nP '[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]|!' design-system/project/README.md`
Expected: 출력 없음. 코드 펜스 안의 `!` 는 예외다.

### Task 3: 바탕 CSS · 아이콘 · 검사기 · Button

**Files:**
- Create: `design-system/css/00-base.css`, `design-system/css/Button.css`, `design-system/tools/build_css.py`, `design-system/tools/lucide.mjs`, `design-system/tools/check.js`, `design-system/icons/*.svg`, `design-system/project/components/Button/{preview.html,README.md}`
- Generated: `design-system/project/components/bundle.css`

**Interfaces:**
- Consumes: `out/tokens.css`, `inventory.json`, `assets.json`.
- Produces
  - `00-base.css` 의 공용 클래스(뒤 작업이 그대로 쓴다):
    - `html` 에 `font-family: var(--font-sans); font-variant-numeric: tabular-nums; color: var(--ink); background: var(--canvas)`, `body{margin:0}`.
    - `:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px }`.
    - `.isg-icon`: 20px, `stroke: currentColor`.
    - `.isg-float`: `surface` + `line` 테두리 + `radius-12` + `shadow-float`.
    - `.isg-num`: 오른쪽 정렬.
    - `.isg-sr`: 화면에서 숨김.
  - Button 클래스:
    - `.isg-btn` 에 `--primary`(ink 채움 + `on-ink`), `--secondary`(surface + `line-control` 테두리), `--text`, `--icon`(44×44, 글자 없이 `aria-label`)
    - `--dense`(36px, 1024 이상에서만 쓴다)
    - 상태: `:hover`, `:active`, `[disabled]`, `[aria-busy="true"]`(아이콘 회전, 움직임 줄이기면 멈춤)
  - `data-shape` 규칙(뒤 작업의 모양 전환 컴포넌트가 따른다):
    - 데스크탑 규칙은 `@media (min-width:1024px){.isg-x:not([data-shape="mobile"]) …}` 와 `.isg-x[data-shape="desktop"] …` 두 번 쓴다.
    - 값 1024 는 `breakpoint-desktop` 토큰 값이다. 미디어 쿼리에는 변수를 쓸 수 없으므로 숫자를 쓰고 주석에 토큰 이름을 적는다.
  - `node design-system/tools/check.js [Comp…] [--shots]` 의 출력 형식:
    - 컴포넌트마다 `OK <Comp>` 또는 `FAIL <Comp>: <이유>` 한 줄, 실패가 있으면 종료 코드 1.
    - `--shots` 를 주면 `out/shots/<Comp>.<theme>.<width>.png` 를 만든다.
  - 미리보기 단언 속성(검사기가 읽는다)
    - `data-only="mobile|desktop"`: 그 모양에서만 보여야 한다.
    - `data-cols="<모바일 열>,<데스크탑 열>"`: 그리드 열 수.
    - `data-touch-exempt`: 터치 크기 검사에서 뺀다. 문장 안 링크, 표 행 안 링크에만 쓴다.

- [ ] **Step 1: 아이콘을 뽑는다**

`tools/lucide.mjs <name…>` 는 메인 체크아웃의 `imstargg-frontend/node_modules/lucide-react/dist/esm/icons/<name>.mjs` 에서 `__iconNode` 를 읽는다. 결과는 `icons/<name>.svg` 이고 `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap/linejoin="round"` 이다.

뽑을 목록: `search` `x` `chevron-down` `chevron-up` `chevron-left` `chevron-right` `copy` `star` `refresh-cw` `arrow-down-up` `house` `chart-column` `calendar-days` `trophy` `user` `circle-alert` `inbox` `loader-circle` `sliders-horizontal`

Run: `node design-system/tools/lucide.mjs search x …`
Expected: `icons/` 에 파일 19개. 없는 이름이 있으면 그 이름으로 실패한다.

- [ ] **Step 2: 검사기를 쓴다**

`check.js` 는 시작할 때 `tokens.py check` 와 `build_css.py` 를 실행하고, 실패하면 멈춘다.

정적 검사
- 폴더에 `preview.html` 과 `README.md` 가 있다(Cover 는 preview 만).
- 1행 표시가 맞고, 그룹이 inventory 와 같다.
- 금지 태그가 없다. `<html` 에 `data-theme` 가 없다. 이모지가 없다.
- `css/<Comp>.css` 가 있다.
- README 1행이 `# <Comp>` 이고 첫 문장이 있다.

렌더 검사
- 미리보기 `<head>` 맨 앞에 오류 수집 스크립트, `out/tokens.css`, `bundle.css` 를 넣고 `/_blob/<id>` 를 로컬 경로로 바꾼다.
- 그것을 host 페이지의 `srcdoc` iframe 8개(light/dark × 360/768/1024/1440)에 띄운다.
- Chrome 플래그: `--headless=new --allow-file-access-from-files --virtual-time-budget=4000 --dump-dom`. 결과 JSON 은 host 페이지의 `<pre id="result">` 에서 읽는다.

프레임마다 재는 것
1. 넘침: `scrollWidth > clientWidth`, 또는 오른쪽 끝이 폭을 넘는 요소. `overflow-x` 가 auto·hidden·scroll 인 조상 안은 뺀다.
2. 빈 화면: 크기 있는 보이는 요소가 하나도 없다.
3. 스크립트 오류.
4. 대비
   - 자기 글자 노드가 있는 보이는 요소의 글자색을 잰다.
   - 바탕은 가장 가까운 불투명 배경색이다. 반투명은 섞고, 조상 `opacity` 를 곱한다.
   - 기준은 글자 크기·굵기로 4.5 또는 3 이다. 입력 칸 `::placeholder` 도 잰다.
   - `aria-hidden`·`aria-busy="true"` 안은 뺀다.
   - 배경 그림·움직이는 조상 위 글자는 "unchecked" 로 따로 적는다.
5. 포커스: 조작 요소마다 `focus()` 한 뒤 잰다.
   - outline 이 실선 2px 이상이고, 색이 바로 뒤 바탕과 3:1 이상이어야 한다.
   - `:focus-visible` 이 안 붙으면 실패가 아니라 경고로 적는다.
6. 터치: 폭이 1024 미만이면 조작 요소의 높이 44 이상, 아이콘 버튼은 너비도 44 이상. `data-touch-exempt` 는 뺀다.
7. 모양: `data-shape` 를 지운 사본으로 한 번 더 렌더해서 `data-only`·`data-cols` 를 단언한다.
8. 움직임 줄이기: `--force-prefers-reduced-motion` 으로 따로 돌린다. `.isg-ultra > i` 가 `paused` 인지(평소에는 `running` 인지) 본다.

- [ ] **Step 3: 실패를 확인한다**

Run: `node design-system/tools/check.js Button`
Expected: `FAIL Button: preview.html 없음`, 종료 코드 1.

- [ ] **Step 4: `00-base.css`, `Button.css`, Button 미리보기·README 를 쓴다**

미리보기 내용
- 주 버튼 하나: "전적 갱신" + `refresh-cw`
- 보조: "더 보기"
- 글자 버튼: "초기화"
- 아이콘 버튼: `copy` "태그 복사", `star` "즐겨찾기", `arrow-down-up` "정렬 방향"
- 비활성, 진행 중(`aria-busy`)
- 데스크탑 조밀(`--dense`)은 `data-only="desktop"` 줄에

README 에 적을 것
- 주 버튼은 화면당 하나.
- 모바일은 글자 폭이고 `width:100%` 를 금지한다.
- 아이콘 버튼은 `aria-label` 필수.
- 노란 버튼은 없다.

- [ ] **Step 5: 통과를 확인한다**

Run: `node design-system/tools/check.js Button --shots`
Expected: `OK Button`. `out/shots/Button.dark.360.png` 와 `Button.light.1440.png` 를 열어 눈으로 본다.

### Task 4: 기초 — 선택·입력·탭

**Files:**
- Create: `design-system/css/{SegmentedControl,Select,SearchField,Tabs}.css`, `design-system/project/components/{SegmentedControl,Select,SearchField,Tabs}/{preview.html,README.md}`

**Interfaces:**
- Consumes: `.isg-btn`, `.isg-icon`, `.isg-float`.
- Produces
  - SegmentedControl: `.isg-seg[role=radiogroup] > button.isg-seg__opt[role=radio][aria-checked]`. 선택은 `ink` 채움 + `on-ink`. 높이는 `control-h`.
  - Select
    - 트리거 `button.isg-select[aria-haspopup=listbox][aria-expanded]` 안에 값 글자와 `chevron-down` 이 들어간다.
    - 목록은 `ul.isg-menu.isg-float[role=listbox] > li.isg-menu__opt[role=option][aria-selected]`.
    - 선택 표시는 굵기와 체크 자리다. 노랑은 쓰지 않는다.
  - SearchField
    - `label.isg-search` 안에 `.isg-icon`(search), `input.isg-search__input[type=search]`, `button.isg-search__clear.isg-btn--icon` 이 들어간다.
    - 헤더 띠용은 `.isg-search--onheader` 로 `header-field`·`header-line`·`header-ink`·`header-ink-2`·`focus-ring-inverse` 를 쓴다.
  - Tabs: `nav.isg-tabs > a.isg-tabs__tab[aria-current=page]`. 현재 탭은 잉크 3px 밑줄 + `body-strong`, 나머지는 `ink-2`. 주소가 있는 링크다.

- [ ] **Step 1: 실패를 확인한다**

Run: `node design-system/tools/check.js SegmentedControl Select SearchField Tabs`
Expected: 넷 모두 `FAIL … preview.html 없음`.

- [ ] **Step 2: CSS·미리보기·README 를 쓴다**

| 컴포넌트 | 미리보기 |
|---|---|
| SegmentedControl | 트로피전·경쟁전 |
| Select | 닫힘("트로피 1,000+"), 열림. 목록은 와이어프레임 티어 구간 8개(트로피 1,000+ … 마스터+)와 패치 2개 |
| SearchField | 빈 칸 "통합 검색", 입력됨 "콜트" + 지우기, 헤더 띠 위 판(`header-bg` 상자 안) |
| Tabs | 배틀 · 브롤러, 랭킹 탭 |

README 에 적을 것
- 무엇을 넣는지(옵션 목록, 현재 값, 링크 주소).
- 언제 쓰는지: 세그먼트는 2–3개 상호 배타. 셀렉트는 데스크탑 필터 바이고, 모바일은 `FilterChip`+`BottomSheet` 다.
- 하지 말 것.

- [ ] **Step 3: 통과를 확인한다**

Run: `node design-system/tools/check.js SegmentedControl Select SearchField Tabs --shots`
Expected: 넷 모두 `OK`. 헤더 띠 위 검색 칸의 포커스는 `focus-ring-inverse` 로 통과한다.

### Task 5: 기초 — 필터 칩 · 바텀 시트 · 역할 칸

**Files:**
- Create: `design-system/css/{FilterChip,BottomSheet,RoleFilter}.css`, `design-system/project/components/{FilterChip,BottomSheet,RoleFilter}/{preview.html,README.md}`

**Interfaces:**
- Consumes: `.isg-btn--primary|--text|--icon`, `.isg-seg`.
- Produces
  - FilterChip
    - `button.isg-chip[aria-pressed]`: 선택이면 `ink` 채움, 높이 44.
    - 요약 칩 `button.isg-chip.isg-chip--summary`: 값 글자 + `chevron-down`, 예 "트로피 1,000+", "역할 2개".
  - BottomSheet
    - 구조: `div.isg-scrim` + `section.isg-sheet[role=dialog][aria-modal=true]`
    - 하위: `.isg-sheet__head`(제목 "필터" + 닫기 아이콘 버튼), `.isg-sheet__body`, `.isg-sheet__group`(그룹 이름 `label` 스타일 + 칩 묶음), `.isg-sheet__foot`(초기화 글자 버튼 + 적용하기 주 버튼, 오른쪽 정렬, 글자 폭)
    - 위쪽 모서리 `radius-12`, `shadow-sheet`. 1024 이상에서는 쓰지 않는다.
  - RoleFilter
    - `div.isg-roles` 의 칸은 `button.isg-roles__cell[aria-pressed]` 이다.
    - 칸 안: `.isg-roles__icon`(24px 게임 그림 자리), 이름, `.isg-roles__wr`(승률 숫자 `metric-sm`), `.isg-roles__n`(전투 수 `caption`, `ink-3`).
    - 열 수: 모바일 4열 2줄, 데스크탑 8열 1줄. `data-shape` 규칙을 따른다.

- [ ] **Step 1: 실패를 확인한다**

Run: `node design-system/tools/check.js FilterChip BottomSheet RoleFilter`
Expected: 셋 모두 `FAIL`.

- [ ] **Step 2: CSS·미리보기·README 를 쓴다**

| 컴포넌트 | 미리보기 |
|---|---|
| FilterChip | 배틀 유형 칩(전체·트로피전·경쟁전, 하나 선택), 요약 칩 3개와 초기화(와이어프레임 "값을 바꾼 뒤" 상태) |
| BottomSheet | 미리보기 상자 안에 `position:absolute` 로 펼친 시트. 내용은 와이어프레임 7번 보드와 같다: 티어 구간 8개, 패치 2개, 역할 전체+7개, [초기화][적용하기] |
| RoleFilter | 전체 + 역할 7개(탱커·대미지 딜러·어쌔신·저격수·투척수·컨트롤러·서포터), 하나 선택, 승률·전투 수 숫자. 강제 모바일 판은 390 상자, 강제 데스크탑 판은 `overflow-x:auto` 상자 안 |

`data-cols="4,8"` 을 강제하지 않은 칸 묶음에 단다(검사기가 `data-shape` 를 지운 사본으로 잰다).

- [ ] **Step 3: 통과를 확인한다**

Run: `node design-system/tools/check.js FilterChip BottomSheet RoleFilter --shots`
Expected: 셋 모두 `OK`. RoleFilter 는 360·768 에서 4열, 1024·1440 에서 8열이다.

### Task 6: 데이터 표시 — 작은 표시들

**Files:**
- Create: `design-system/css/{TierBadge,ResultBadge,ResultStrip,Delta,KeyMetric,Card,BrawlerAvatar,RarityLabel,ItemSlots}.css` 와 각 `project/components/<Comp>/{preview.html,README.md}`

**Interfaces:**
- Consumes: 토큰, `.isg-btn--text`.
- Produces
  - TierBadge: `span.isg-tier.isg-tier--s|a|b|c|d` 는 24×24, `label` 글자, `radius-6`. `--sm` 은 18×18 이고 검색 결과 안에서 쓴다. D 는 점선 `tier-d-line`.
  - ResultBadge
    - `span.isg-result.isg-result--win|loss|draw` 의 글자는 "승리"·"패배"·"무승부"다. draw 는 점선 `draw-line` + `ink-2`.
    - 순위형은 `.isg-result--rank` 에 "#2" 를 쓴다. 결과 수식어(`--win` 등)를 함께 붙일 수 있다.
  - ResultStrip
    - `div.isg-strip[role=img][aria-label="최근 25전투 15승 10패"]` 안에 `i.isg-strip__cell--win|loss|draw` 가 25개 들어간다.
    - 승 = `win-bg` 채움, 패 = `loss-bg` 채움 + 1px `loss-ink` 테두리, 무 = `draw-line` 점선. 명도 차로 갈린다.
    - 360 폭 안에 한 줄로 들어간다.
  - Delta
    - `span.isg-delta.isg-delta--up|down|flat`. 글자는 부호를 함께 쓴다("+84", "−12"; 빼기는 U+2212).
    - 순위형 `.isg-delta--rank` 는 "▲ 2"·"▼ 1"·"–" 다(와이어프레임 순위 변동을 여기에 담는다, 내 판단).
  - KeyMetric
    - `div.isg-kpi` 는 `p1-bg` 띠, `radius-12` 다.
    - 하위: `.isg-kpi__label`(`body-strong`, `ink-2`), `.isg-kpi__value`(모바일 `metric-md`, 데스크탑 `metric-lg`, `p1-ink`, `data-shape` 규칙), `.isg-kpi__sub`(`small`, `ink-2`).
    - 두 개를 나란히 둘 때는 `div.isg-kpi-group` 으로 묶는다.
  - Card
    - `section.isg-card` 는 `surface`, 1px `line`, `radius-12`, 그림자 없음.
    - 하위: `header.isg-card__head`(`title-4` + 오른쪽 글자 링크 자리), `.isg-card__body`.
    - P3 접기는 `details.isg-card.isg-card--fold > summary.isg-card__head` 다(`chevron-down` 이 돈다).
  - BrawlerAvatar
    - `span.isg-avatar.isg-avatar--24|36|64[data-rarity]` 안에 `img` 또는 `span.isg-avatar__initial` 이 들어간다.
    - 모서리: 24 는 `radius-4`, 36 은 `radius-6`, 64 는 `radius-8`.
    - 배경은 `rarity-<값>`, 첫 글자는 `on-rarity-<값>` 이다.
    - `data-rarity="ultra"` 이면 첫 자식이 `span.isg-ultra[aria-hidden=true]` 이고 그 안에 칸 `i` 를 `style="--c:<열>;--r:<행>"` 으로 반복한다. 64 는 6×5, 24·36 은 4×3. 첫 글자는 `rarity-ultra-00` 원판 위 `on-rarity-ultra` 다.
    - 중립판 `.isg-avatar--neutral` 은 `surface-sunken` 바탕 + `ink-2` 첫 글자다. 플레이어 아이콘·클럽 배지 자리에 쓴다.
    - 묶음 `.isg-avatar-group` 은 24px 세 개를 나란히 둔다.
  - RarityLabel: `span.isg-rarity[data-rarity]` 는 `.isg-rarity__swatch`(12×12, `radius-4`; 울트라는 2×2 칸 `.isg-ultra`) + 이름 글자(`ink`) 다. 이름 글자를 희귀도 색 위에 얹지 않는다.
  - ItemSlots
    - `div.isg-items` 안에 `span.isg-item[data-kind=gadget|starpower|hypercharge|gear|buffy][data-owned=true|false]` 가 들어간다.
    - 칸은 32×32, `radius-4` 다. 미보유는 `line-control` 점선과 그림 `opacity:.35` 다.
    - 종류 사이는 `.isg-items__sep` 로 띄운다.
  - 울트라 CSS(이 작업의 `BrawlerAvatar.css` 에만 둔다):
    - 컨테이너는 `.isg-ultra{display:grid;grid-template-columns:repeat(var(--cols),1fr);grid-template-rows:repeat(var(--rows),1fr)}` 이다. 4×3 은 `--cols:4;--rows:3`.
    - 칸은 `.isg-ultra>i{animation:isg-ultra 2s linear infinite;animation-delay:calc(-0.7s - (var(--r) - var(--c)) * 0.1s);background-color:var(--rarity-ultra-00)}` 이다.
    - `@keyframes isg-ultra` 의 단계는 설계 정리 때 쓴 원형과 같다:

      | % | 색 | % | 색 | % | 색 |
      |---|---|---|---|---|---|
      | 0 | 00 | 25 | 08 | 50 | 06 |
      | 5 | 01 | 27.5 | 09 | 52.5 | 05 |
      | 10 | 02 | 31 | 10 | 55 | 04 |
      | 12.5 | 03 | 35 | 11 | 57.5 | 03 |
      | 15 | 04 | 39 | 10 | 60 | 02 |
      | 17.5 | 05 | 42.5 | 09 | 63 | 01 |
      | 20 | 06 | 45 | 08 | 67.5 | 00 |
      | 22.5 | 07 | 47.5 | 07 | 100 | 00 |

      색은 `background-color: var(--rarity-ultra-NN)` 으로 쓴다.
    - `@media (prefers-reduced-motion: reduce){.isg-ultra>i{animation-play-state:paused}}`.

- [ ] **Step 1: 실패를 확인한다**

Run: `node design-system/tools/check.js TierBadge ResultBadge ResultStrip Delta KeyMetric Card BrawlerAvatar RarityLabel ItemSlots`
Expected: 아홉 모두 `FAIL`.

- [ ] **Step 2: CSS·미리보기·README 를 쓴다**

| 컴포넌트 | 미리보기 |
|---|---|
| TierBadge | S–D 와 브롤러 이름(콜트·파이퍼·맨디·모티스·비비), 작은 판 줄 |
| ResultBadge | 승리·패배·무승부·#2 |
| ResultStrip | 25칸 + "최근 25전투 · 15승 10패 · 60%" |
| Delta | 트로피 +84 / −12 / 0, 순위 ▲ 2 / ▼ 1 / – |
| KeyMetric | 콜트 승률 55.8% · 120,640전투, 두 개 묶음. 강제 모바일·데스크탑 판 |
| Card | 기본 카드(픽률 · 스타플레이어), 접기 카드("콜트 랭킹 TOP 5" 펼치기) |
| BrawlerAvatar | 희귀도 7종 × 64, 크기 24·36·64, 그림 없는 첫 글자, 울트라 64·36, 중립판(플레이어 "H", 클럽 고정 그림 자리), 묶음 3개 |
| RarityLabel | 7종 |
| ItemSlots | 가젯 2 · 스타파워 2 · 하이퍼차지 1 · 기어 2 · 버피 3, 보유와 미보유 섞어서 |

게임 그림 자리는 `data:` SVG 단색 실루엣이다. 실제 게임 그림이나 그것을 닮게 그린 그림은 쓰지 않는다.

BrawlerAvatar README 에 적을 것
- 칸 수 규칙, 칸을 소비 쪽이 반복해 넣는다는 점.
- `background-color` 만 움직이고 `will-change` 를 쓰지 않는다는 점.
- 희귀도 enum 대응표.

- [ ] **Step 3: 통과를 확인한다**

Run: `node design-system/tools/check.js TierBadge ResultBadge ResultStrip Delta KeyMetric Card BrawlerAvatar RarityLabel ItemSlots --shots`
Expected
- 아홉 모두 `OK`.
- 움직임 줄이기 패스에서 `BrawlerAvatar`·`RarityLabel` 의 울트라 칸이 `paused` 다.
- 스크린샷의 울트라 칸이 왼쪽 아래 → 오른쪽 위 대각선으로 색이 펼쳐져 보인다.

Run: `awk '/@keyframes isg-ultra/,/^}/' design-system/css/BrawlerAvatar.css | grep -v -E 'background-color|@keyframes|^}|^\s*$|[0-9.]+% *\{|^\s*\}' ; grep -n 'will-change' design-system/css/*.css`
Expected: 출력 없음. 키프레임에 `background-color` 밖의 속성이 없고, `will-change` 도 없다.

### Task 7: DataTable

**Files:**
- Create: `design-system/css/DataTable.css`, `design-system/project/components/DataTable/{preview.html,README.md}`

**Interfaces:**
- Consumes: `.isg-avatar--36`, `.isg-tier`, `.isg-delta`, `.isg-num`.
- Produces
  - `table.isg-table` 의 머리 `th` 는 `label` 스타일, `surface-sunken`. 정렬 머리 `th[aria-sort] > button.isg-table__sort` 는 `chevron-down`/`chevron-up` 아이콘이다.
  - 행 링크
    - 행 `tr.isg-table__row` 는 `position:relative` 다.
    - 이름 칸 `a.isg-table__link[data-touch-exempt]` 의 `::after` 가 행 전체를 덮는다.
  - 행 높이는 `row-h-mobile`, 데스크탑에서는 `row-h-desktop` 이다.
  - 흐린 행 `tr[data-dim]` 은 `ink-3` 글자다. 대비를 지키기 위해 투명도는 쓰지 않는다.
  - 바쁨 `table[aria-busy=true]` 은 `opacity:.5` 다(대비 검사 제외).
  - 넓은 열 `.isg-col-wide` 는 모바일에서 숨는다.
  - 펼침
    - 모바일 행 `tr.isg-table__row[aria-expanded]` 다음에 `tr.isg-table__detail` 이 온다.
    - 접히면 `hidden`, 펼치면 숨은 열 값을 2열 정의 목록으로 보인다.
    - 데스크탑에서는 펼침 행을 쓰지 않는다(`data-shape` 규칙).
  - 숫자 칸은 `td.isg-num` 이다. 승률은 `metric-sm` 이고 색이 없다.

- [ ] **Step 1: 실패를 확인한다**

Run: `node design-system/tools/check.js DataTable`
Expected: `FAIL`.

- [ ] **Step 2: CSS·미리보기·README 를 쓴다**

미리보기
- 브롤러 티어 표 6행: 순위, 얼굴+이름, 티어, 승률, 픽률(넓은 열), 전투 수(넓은 열).
- 그중 한 행은 흐린 행, 한 행은 이름이 긴 행("엘 프리모"), 한 행의 전투 수는 7자리.
- 열 하나는 정렬 머리.
- 강제 모바일 판(펼친 행 하나 포함)과 강제 데스크탑 판(`overflow-x:auto` 상자).
- 강제하지 않은 표의 넓은 열 머리에 `data-only="desktop"`.

캡션·범례 문장은 넣지 않는다. 표 캡션 예외는 화면 단계의 일이다.

README 에 적을 것
- 행 전체가 링크이고, 안에 다른 링크를 두지 않는다.
- 숫자 오른쪽 정렬.
- 모바일 펼침.
- 흐린 행 규칙.

- [ ] **Step 3: 통과를 확인한다**

Run: `node design-system/tools/check.js DataTable --shots`
Expected: `OK`. 360 에서 넘침이 없고 긴 이름은 말줄임이다.

### Task 8: 화면 부품 — 갱신 · 상태 · 이벤트 카드

**Files:**
- Create: `design-system/css/{RefreshButton,StateView,EventCard}.css` 와 각 `project/components/<Comp>/{preview.html,README.md}`

**Interfaces:**
- Consumes: `.isg-btn--primary|--secondary`, `.isg-icon`, `.isg-table`.
- Produces
  - RefreshButton
    - `div.isg-refresh[data-state=ready|running|delayed|failed|none]` 안에 `.isg-btn--primary` 와 `p.isg-refresh__meta`(`small`, `ink-2`)가 들어간다. 지연·실패 문구 앞에는 `circle-alert` 아이콘을 둔다.
    - 상태별 문구(와이어프레임 그대로):

      | 상태 | 버튼 | 문구 |
      |---|---|---|
      | 가능 | "전적 갱신" | "최근 업데이트: 3분 전" |
      | 진행 중 | "갱신 중…"(`aria-busy`, `disabled`) | "최근 업데이트: 진행 중…" |
      | 지연 | "전적 갱신" | "갱신이 지연되고 있어요 — 다시 시도해 주세요" |
      | 실패 | "다시 시도" | "갱신 실패 — 잠시 후 다시 시도해 주세요" · "최근 업데이트: 3분 전" |
      | 기록 없음 | "전적 갱신" | "최근 업데이트 없음" |

  - StateView
    - `div.isg-state[data-kind=error|empty|no-result|insufficient|preparing|unsupported]` 안에 `.isg-icon` 자리, `p.isg-state__msg`(`body`, `ink-2`), 버튼(있을 때)이 들어간다.
    - 스켈레톤은 `span.isg-skeleton`(`surface-hover`, 움직임 없음) 이다.
    - 문구(와이어프레임 그대로): "전투 기록을 불러오지 못했어요"+[다시 시도], "최근 전투 기록이 없어요", "이 유형의 전투가 없어요"+[전체 보기], "해당 조건에 통계 데이터가 없습니다."+[조건 바꾸기], "데이터가 부족합니다.", "통계를 준비하고 있습니다", "이 모드는 통계를 제공하지 않습니다", "플레이어 기록이 아직 없어요"+[불러오기].
  - EventCard
    - `a.isg-event` 는 4:5 비율이다. 하위: `.isg-event__map`(맵 그림 자리), `.isg-event__left`(남은 시간 칩, `surface` 바탕 + `ink` 글자, 그림 위 왼쪽 위), `.isg-event__tag`(칩), `.isg-event__mode`(모드 아이콘 자리 20px + 모드 이름 `small` `ink-2`), `.isg-event__name`(맵 이름 `body-strong`, 두 줄 말줄임).

- [ ] **Step 1: 실패를 확인한다**

Run: `node design-system/tools/check.js RefreshButton StateView EventCard`
Expected: 셋 모두 `FAIL`.

- [ ] **Step 2: CSS·미리보기·README 를 쓴다**

| 컴포넌트 | 미리보기 |
|---|---|
| RefreshButton | 5상태를 세로로 |
| StateView | 위 문구 각각 + 스켈레톤 표 세 줄 + 바쁜 표(`aria-busy`) 한 개 |
| EventCard | 카드 3개(그중 맵 이름이 긴 것 하나, "9시간 남음"). 360 에서 2열, 1024 이상 4열 격자는 미리보기 배치 |

README 에 적을 것
- 갱신은 플레이어 화면에만 둔다. 문구를 바꾸지 않는다.
- 상태 화면은 표 자리를 그대로 차지한다(화면 전체를 갈아엎지 않는다).
- 이벤트 카드 전체가 링크다.

- [ ] **Step 3: 통과를 확인한다**

Run: `node design-system/tools/check.js RefreshButton StateView EventCard --shots`
Expected: 셋 모두 `OK`.

### Task 9: 화면 부품 — 검색 드롭다운 · 정보 창 · 헤더 · 하단 탭

**Files:**
- Create: `design-system/css/{SearchDropdown,BrawlerInfoPopover,AppHeader,BottomTabBar}.css` 와 각 `project/components/<Comp>/{preview.html,README.md}`

**Interfaces:**
- Consumes: `.isg-float`, `.isg-search--onheader`, `.isg-avatar`, `.isg-tier--sm`, `.isg-btn--icon|--text`, `assets.json` 의 `logo.webp` id.
- Produces
  - SearchDropdown
    - `div.isg-searchdrop.isg-float[role=listbox]` 안에 `section.isg-searchdrop__group` 이 들어간다. 머리는 `label` 스타일로 "플레이어 2명" 같은 개수를 쓴다.
    - 행 `a.isg-searchdrop__row[role=option]` 는 얼굴/아이콘, `mark` 로 굵게 한 일치 부분, 태그(`small` `ink-3`), 트로피(`isg-num`)를 담는다.
    - 빈 묶음 문구 "'콜트'가 들어간 이벤트가 없어요", 태그 힌트 줄 "#2PQ9L8YV 불러오기", 최근 검색 머리의 [지우기] 글자 버튼.
    - `mark` 는 배경 없이 굵게만 한다.
  - BrawlerInfoPopover
    - `div.isg-popover.isg-float[role=dialog]` 는 너비 360, 모바일에서는 `100% - 32px` 이다.
    - 하위: 머리(얼굴 36 + 이름 `title-4` + "Lv.11" `caption`), 설명(`body`, 강조 토막은 `strong`), 수치 행 `dl.isg-popover__stats`(체력 5,600 · 이동 속도 ?), 섹션 `.isg-popover__part`(아이콘 자리 + 이름 + "재사용 대기 7초" + 설명 + 수치).
    - 모르는 값 "?" 는 `ink-3` 다.
  - AppHeader
    - `header.isg-header` 는 `header-bg` 띠다.
    - 데스크탑 판: 로고 `img`(`/_blob/<logo.webp id>`, 높이 24), `nav` 링크(메타·이벤트·랭킹, `aria-current` 는 `header-ink` 밑줄, 나머지 `header-ink-2`), `.isg-search--onheader`, "내 전적" 링크(중립 아바타 24).
    - 모바일 판: 로고 + 검색 아이콘 버튼이다. 하위 화면용 `.isg-header--sub` 는 뒤로 아이콘 버튼 + 제목("콜트")이다.
    - 모든 포커스는 `focus-ring-inverse` 다. `data-shape` 규칙을 따른다.
  - BottomTabBar
    - `nav.isg-tabbar` 는 아래에 고정되고 `surface` + 위 `line` 이다.
    - 항목 5개: 홈 `house` · 메타 `chart-column` · 이벤트 `calendar-days` · 랭킹 `trophy` · 내 전적 `user`. 아이콘 + `caption` 글자, 높이 56 이상이다.
    - 현재 항목은 `aria-current=page` 이고 `ink` 글자 + 굵게, 나머지는 `ink-2` 다.
    - 1024 이상에서 숨는다. 미리보기에서는 `position:static` 판이다.

- [ ] **Step 1: 실패를 확인한다**

Run: `node design-system/tools/check.js SearchDropdown BrawlerInfoPopover AppHeader BottomTabBar`
Expected: 넷 모두 `FAIL`.

- [ ] **Step 2: CSS·미리보기·README 를 쓴다**

| 컴포넌트 | 미리보기 |
|---|---|
| SearchDropdown | 입력 전(즐겨찾기 2 · 최근 검색 2), 입력 후(플레이어 2 · 클럽 1 · 브롤러 1 · 이벤트 0). 플레이어 하나는 이름 15자 |
| BrawlerInfoPopover | 와이어프레임 9번 보드의 줄 순서. 문서 없음 판은 넣지 않는다 |
| AppHeader | 강제 데스크탑(`overflow-x:auto` 상자), 강제 모바일 첫 화면, 하위 화면 |
| BottomTabBar | 홈 선택. 강제하지 않은 탭 바에 `data-only="mobile"` |

브롤러 설명 자리에는 와이어프레임처럼 "게임 설명 문장 자리"를 쓴다. 실제 게임 문장은 옮기지 않는다.

- [ ] **Step 3: 통과를 확인한다**

Run: `node design-system/tools/check.js SearchDropdown BrawlerInfoPopover AppHeader BottomTabBar --shots`
Expected
- 넷 모두 `OK`.
- 헤더 띠 위 모든 조작 요소의 포커스가 3:1 이상이다.
- 탭 바는 1024·1440 에서 숨는다.

### Task 10: 표지 · 색인 · 게시 · 확인

**Files:**
- Create: `design-system/project/components/Cover/preview.html`, `design-system/project/design-system.json`

**Interfaces:**
- Consumes: 모든 앞 작업, `assets.json`.
- Produces: 게시된 아티팩트.

- [ ] **Step 1: 전체 검사**

Run: `node design-system/tools/check.js --shots`
Expected: 25개 모두 `OK`. "unchecked" 목록은 울트라 칸 위 장식뿐이어야 한다.

- [ ] **Step 2: 표지를 쓴다**

cover.md 를 따른다: `<!-- @dsCard height=288 -->`, 960 폭 한 배치, SVG 하나 + 이름·한 줄.
- 덩어리(같은 무게가 아니다): `brand`(가장 큼), `header-bg`(잉크), `p1-bg`(옅은 색), `win-bg`(작게).
- 무늬: `space-8` 간격 정사각 칸 격자. 울트라 픽셀 칸과 표 행을 떠올리는 "정밀·조밀한 UI" 행이다.
- 이름 "ImStarGG" 를 `title-1` 굵기로 크게 쓰고, README 첫 줄의 한 문장을 태그라인으로 둔다.
- SVG 위 주석에 유도 네 줄을 남긴다.

Run: `node design-system/tools/check.js Cover --shots`
Expected: `OK`. 어두운 테마 스크린샷에서 덩어리가 바탕에 묻히지 않는다.

- [ ] **Step 3: 색인을 쓴다**

`date -u +%Y-%m-%dT%H:%M:%SZ` 를 `<now>` 로 쓴다.

```json
{"v":3,"layout":"files","createdOnFiles":{"v":1,"at":"<now>"},"title":"ImStarGG","namespace":"ImStarGG","libraries":[],"sections":{},"groups":["Logos"],"assetGroups":{"Logos":{"name":"Logos","tile":"l","order":["logo.webp","logo-full.webp","imstargg-logo.png","imstargg-favicon.svg"],"files":{<assets.json 4개>}}},"blobs":{},"docs":{"sections":[]},"lastChange":{"by":"Claude","at":"<now>","via":"Claude Code","note":"첫 판"}}
```

- [ ] **Step 4: 한 번에 게시한다**

Artifact `publish` 의 인자:
- `url` = 시스템
- `root` = `<worktree>/design-system`
- `file_path` = `<worktree>/design-system/project/design-system.json`
- `files` = 나머지 `project/…` 경로 전부: tokens.json, README.md, contrast.md, fonts, assets/Logos/README.md, components/bundle.css, 25×2, Cover. 로고 그림은 넣지 않는다.

Expected: 게시 성공, 새 버전 번호.

- [ ] **Step 5: 되읽어 대조한다**

Artifact `read` 를 `paths` 로 부른다: `project/tokens.json`, `project/components/bundle.css`, `project/components/Button/preview.html`, `project/design-system.json`. 받은 파일을 로컬과 `cmp` 한다.
Expected: 차이 없음.

- [ ] **Step 6: 페이지에서 눈으로 본다**

내장 브라우저로 아티팩트를 연다. 확인할 것:
- 개요(표지 + 브랜드 북).
- Colors·Typography·Spacing 보기에 토큰이 다 나오는지.
- 컴포넌트 25개 카드가 오류 없이 렌더되는지.
- 어두운 테마.
- Logos 자산 4개.

Expected: 빈 계열, 정적으로 떨어진 카드, 깨진 그림이 없다. 문제가 있으면 바뀐 파일만 다시 게시한다. 색인은 고칠 키가 있을 때만, 직전에 다시 읽고 보낸다.

- [ ] **Step 7: 마무리 리뷰**

새 리뷰어 하나에게 설계 · 이 계획 · 게시본을 주고, 설계 8장 완료 기준과 Global Constraints 위반을 찾게 한다. 확인된 것만 고친다.
