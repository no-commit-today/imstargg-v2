# 이벤트 상세 상태 칩 · 티어 셀렉트 그림 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 이벤트 상세 머리의 맵 카드 옆에 '현재 진행 중' · '경쟁전 맵' 칩을 두고, 티어 구간 셀렉트의 목록 줄과 트리거에 트로피 · 랭크 그림을 넣는다.

**Architecture:**
- 디자인 시스템 원본(`design-system/`)에 두 가지 그림 자리를 먼저 더한다.
  - 셀렉트: `isg-select__img`, `isg-menu__img`
  - 작은 표시: `isg-tag__img`
- 원본을 `pnpm ds:sync`로 프런트 사본에 들인 뒤, 프런트 `Select`가 `iconUrl`을 받게 한다.
- 이벤트 상세 로더는 이미 부르는 로테이션 옆에 경쟁전 맵 목록을 함께 받는다. 머리는 이 값과 카드의 남은 시간으로 칩을 그린다.

**Tech Stack:** Next 15.5 App Router, React 19, TanStack Query 5, Tailwind 4, Vitest + MSW 2 + Testing Library, 디자인 시스템 도구(python3 · node).

**Spec:** `docs/superpowers/specs/2026-12-09-event-status-chips-tier-icons-design.md`(커밋 40c8269b)

## Global Constraints

### 칩

- 칩 글자는 정확히 '현재 진행 중', '경쟁전 맵'이고 이 순서다. 설명 문장은 두지 않는다.
- 칩 그림:
  - '현재 진행 중': `/assets/icon_trophy.webp`
  - '경쟁전 맵': `/assets/icon_ranked_front.png`
  - 둘 다 `alt=""`이다.
- '현재 진행 중'은 카드의 남은 시간 칩과 같은 신호로 켠다. `toEventCard(...).remaining !== null`이고, `useNow(renderedAt)`로 구한 값이다. `endTime !== null`로 켜지 않는다.
- 통계를 모으지 않는 모드(`stats.type === "unsupported"`)에는 칩이 없다. 둘 다 아니면 칩 묶음 자체를 두지 않는다.

### 티어 그림

- `/assets/icon_trophy.webp`: `TROPHY_1000_PLUS` · `TROPHY_1500_PLUS` · `TROPHY_2000_PLUS` · `TROPHY_2500_PLUS` · `TROPHY_3000_PLUS`
- `/assets/ranked/mythic_1.png`: `RANKED_MYTHIC_PLUS`
- `/assets/ranked/legendary_1.png`: `RANKED_LEGENDARY_PLUS`
- `/assets/ranked/masters_1.png`: `RANKED_MASTERS_PLUS`
- '브롤러 1,000+' 셀렉트(브롤러 트로피 구간)는 바꾸지 않는다.

### 그림 칸

- `isg-select__img` · `isg-menu__img`: 20×20 정사각, `flex: none`, `object-fit: contain`. 24로 키우는 것은 Task 1의 렌더 확인에서만 정한다.
- `isg-tag__img`: 16×16 정사각, `object-fit: contain`. 그림이 있는 `isg-tag`의 칸 사이는 `--space-4`다. 높이 20 · 채움 · 글자는 그대로다.
- 셀렉트 그림에는 `isg-icon` 클래스를 쓰지 않는다. `.isg-menu__opt .isg-icon { visibility: hidden }`이 고르지 않은 줄의 그림을 숨긴다.

### 머리 배치

- 카드는 머리 격자의 첫 칸이다. 칩 묶음은 둘째 칸부터 줄 끝까지(`grid-column: 2 / -1`)다.
- 칩은 세로로 쌓고, 위끝을 카드 위끝에 맞추며, 칩 사이는 8px이다.

### 원본과 작업 규칙

- 서버(`imstargg-backend/`)는 고치지 않는다.
- 디자인 시스템이 유일한 원본이다.
  - `imstargg-frontend/src/ds/styles/bundle.css`는 손으로 고치지 않고 `pnpm ds:sync`로만 만든다.
  - `project/components/bundle.css`는 `tools/build_css.py`로만 만든다.
- 도구와 실행:
  - pnpm은 `/opt/homebrew/bin/pnpm`으로 부른다.
  - 포트 3000은 쓰지 않는다(렌더 확인은 3100).
  - 한 워크트리에서 빌드 · 시험을 동시에 둘 돌리지 않는다.
- 구현자는 커밋 · amend · stash · push를 하지 않는다. 커밋은 조정자가 한다.
  - 커밋 시각은 09~18시(KST) 밖이고, 미래 시각은 쓰지 않는다.
  - 커밋 끝 줄은 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`다.
- `.impeccable/`는 커밋하지 않는다. 커밋 내용에 사람 이름 · 이메일 · 홈 경로를 넣지 않는다.

## Review Focus

1. **경쟁전 목록 API가 실패하거나 느릴 때:** 쪽은 그대로 그리고 경쟁전 칩만 빠져야 한다(Task 4 로더 시험).
2. **ISR 쪽이 그려진 뒤 로테이션이 끝났을 때:** 카드의 남은 시간 칩과 '현재 진행 중'이 함께 사라져야 한다. 첫 그림은 서버와 같아야 한다(Task 4 화면 시험).
3. **티어 · 칩 그림 주소가 깨졌을 때:** 깨진 그림 표시 없이 글자만 남아야 한다(Task 2 셀렉트 시험, Task 4는 같은 `GameImage`를 쓴다).
4. **360 폭에서 칩 둘과 그림 붙은 트리거가 함께 설 때:** 쪽 가로 넘침이 없어야 한다. 넘치면 FilterBar 줄만 민다(Task 1 `check.js`, Task 5 렌더).
5. **로테이션 중인 미지원 모드(5대5 클린 아웃 등):** 칩이 없어야 한다('쌓이는 중'으로 읽히면 안 된다)(Task 4 화면 시험).

---

### Task 1: 디자인 시스템 원본 — 그림 자리 셋과 문서 · 견본

**Files:**
- Modify: `design-system/css/Select.css`(`.isg-select__img`, `.isg-menu__img`)
- Modify: `design-system/css/00-base.css`(`.isg-tag` 블록 옆에 `.isg-tag__img`와 그림이 있을 때의 칸 사이)
- Modify: `design-system/project/components/Select/README.md`
  - '넣는 것'에 선택 그림 자리를 적는다.
  - '상태'에 "그림은 고른 줄 · 아닌 줄 모두 보인다"를 적는다.
- Modify: `design-system/project/README.md:82`. 작은 표시 규칙에 "맨 앞에 16px 게임 그림(`isg-tag__img`)을 둘 수 있다"를 더한다.
- Modify: `design-system/project/components/EventCard/README.md`. '규칙'에 이벤트 상세 머리의 상태 칩 단락을 더한다(글자 · 그림 · 켜는 조건 · 배치, Global Constraints 값 그대로). 결정 기록 31장의 '오른쪽은 여백' 문장이 README에 있으면 고친다.
- Modify: `design-system/previews/Select.html`. 티어 구간 트리거 · 열린 목록 견본의 여덟 줄에 그림을 넣는다(`@game/icon_trophy`, `@game/ranked_mythic_1` …).
- Modify: `design-system/previews/EventCard.html`. '상세 머리' 견본을 더한다: 카드 + 칩 둘, 카드 + 칩 하나.
- Modify: `design-system/tools/assets.json`(조정자 단계의 결과)
- Generated: `design-system/project/components/bundle.css`, `design-system/project/components/{Select,EventCard}/preview.html`

**Interfaces:**
- Produces: CSS 클래스 `isg-select__img`(트리거 안, 값 span 앞), `isg-menu__img`(옵션 li 안, check 뒤 · 글자 앞), `isg-tag__img`(`isg-tag` 안 맨 앞). Task 2 · 4가 이 이름을 그대로 쓴다.

- [ ] **Step 1 (조정자): 견본 그림 넷을 아티팩트 자산으로 올린다**

  - 아티팩트 slug는 `1fe25350-ac8f-4fe6-9487-ef0b6f83ed8c`, 묶음은 `Game`이다.
  - 올릴 그림과 자산 이름:
    - `imstargg-frontend/public/assets/ranked/mythic_1.png` → `ranked_mythic_1.png`
    - `…/ranked/legendary_1.png` → `ranked_legendary_1.png`
    - `…/ranked/masters_1.png` → `ranked_masters_1.png`
    - `…/icon_ranked_front.png` → `icon_ranked_front.png`
  - 받은 blob · size · type을 `design-system/tools/assets.json`의 `Game`에 기존 항목과 같은 모양으로 더한다.

- [ ] **Step 2: CSS · README · 견본 원본을 위 Files대로 고친다**

  - 값은 Global Constraints의 '그림 칸' 그대로다. 견본의 그림 자리표시는 `@game/<자산 이름에서 확장자 뺀 것>`이다.

- [ ] **Step 3: 생성물을 만든다**

  Run(리포 뿌리):
  ```bash
  python3 -I design-system/tools/build_css.py
  uv run -q python3 -I design-system/tools/build_previews.py
  git status --short design-system
  ```
  Expected:
  - 고친 원본과 `bundle.css`, `Select/preview.html`, `EventCard/preview.html`만 바뀐다.
  - 다른 `preview.html`이 바뀌었으면 `git checkout`으로 되돌린다.
  - 견본에 `@game/` 글자가 남지 않는다(`grep -c "@game/" design-system/project/components/*/preview.html`가 모두 0).

- [ ] **Step 4: 검사와 그림 확인**

  Run: `node design-system/tools/check.js Select EventCard --shots`

  Expected:
  - 지적 0건(넘침 · 대비 · 포커스 · 터치 · 1024 경계).
  - 360 그림에서 랭크 그림의 'I'가 20px 칸에서 읽히는지 본다. 읽히지 않으면 두 클래스를 24로 바꾸고 Step 3 · 4를 다시 돈다. 고른 값을 보고에 적는다.
  - 머리 견본에서 칩 둘이 카드 오른쪽에 세로로 서고, 360에서 한 줄 글자인지 본다.

- [ ] **Step 5 (조정자): 커밋**

  ```bash
  git add design-system
  git commit -m "feat(design-system): 셀렉트 · 작은 표시에 게임 그림 자리를 더하고 이벤트 상세 머리 칩을 적는다"
  ```

---

### Task 2: 프런트 Select — `iconUrl`

**Files:**
- Modify: `imstargg-frontend/src/ds/components/Select.tsx`
- Modify: `imstargg-frontend/src/ds/components/Select.test.tsx`
- Generated: `imstargg-frontend/src/ds/styles/bundle.css`(`pnpm ds:sync`)

**Interfaces:**
- Consumes: Task 1의 `isg-select__img`, `isg-menu__img`.
- Produces: `export type SelectOption<V extends string = string> = { value: V; label: string; iconUrl?: string }`. 그림이 없으면 지금과 같은 마크업이다.

- [ ] **Step 1: 실패하는 시험을 쓴다(`Select.test.tsx`, 새 `describe("Select — 그림")`)**

  ```tsx
  const TIER = [
    { value: "TROPHY_1000_PLUS", label: "트로피 1,000+", iconUrl: "/assets/icon_trophy.webp" },
    { value: "RANKED_MYTHIC_PLUS", label: "신화+", iconUrl: "/assets/ranked/mythic_1.png" },
    { value: "PLAIN", label: "그림 없음" },
  ];

  it("iconUrl 이 있으면 트리거 값 앞에 img.isg-select__img(alt 빈), 이름은 이름 + 값 글자 그대로", () => {
    // value TROPHY_1000_PLUS 로 렌더
    expect(trigger).toHaveAccessibleName("티어 구간 트로피 1,000+");
    const img = trigger.querySelector("img.isg-select__img")!;
    expect(img).toHaveAttribute("src", "/assets/icon_trophy.webp");
    expect(img).toHaveAttribute("alt", "");
    expect(img.nextElementSibling).toHaveClass("isg-select__value");
  });

  it("열면 그림 있는 줄마다 check 뒤 · 글자 앞에 img.isg-menu__img, isg-icon 클래스가 아니다", async () => {
    // 열고 options = getAllByRole("option")
    expect(options[1].children[1]).toHaveAttribute("src", "/assets/ranked/mythic_1.png");
    expect(options[1].querySelector("img")).toHaveClass("isg-menu__img");
    expect(options[1].querySelector("img")).not.toHaveClass("isg-icon");
    expect(options[1]).toHaveAttribute("aria-selected", "false");
  });

  it("iconUrl 이 없는 줄 · 값에는 img 가 없다", async () => {
    // value PLAIN 으로 렌더
    expect(trigger.querySelector("img")).toBeNull();
    // 열고
    expect(options[2].querySelector("img")).toBeNull();
  });

  it("그림이 깨지면 img 를 빼고 글자는 남는다", async () => {
    fireEvent.error(trigger.querySelector("img.isg-select__img")!);
    expect(trigger.querySelector("img")).toBeNull();
    expect(trigger).toHaveAccessibleName("티어 구간 트로피 1,000+");
  });
  ```

- [ ] **Step 2: 실패를 본다**

  Run: `cd imstargg-frontend && /opt/homebrew/bin/pnpm vitest run src/ds/components/Select.test.tsx`

  Expected: 새 시험 넷이 FAIL이다(img 없음). 기존 시험은 PASS다.

- [ ] **Step 3: `Select.tsx`에 그림을 넣는다**

  - `SelectOption`에 `iconUrl?: string`을 더한다.
  - 트리거 값 span 앞과 옵션 li의 check 뒤에 `GameImage`(`./GameImage`)를 `className` · `alt=""`로 둔다. 둘 다 `iconUrl`이 있을 때만 둔다.
  - `GameImage`는 주소가 없거나 깨지면 아무것도 그리지 않으므로 '깨짐' 시험을 따로 처리하지 않는다.

- [ ] **Step 4: 사본을 들이고 통과를 본다**

  Run:
  ```bash
  cd imstargg-frontend
  /opt/homebrew/bin/pnpm ds:sync
  node scripts/sync-ds.mjs --check
  /opt/homebrew/bin/pnpm vitest run src/ds/components/Select.test.tsx
  ```
  Expected: `--check` 종료 코드 0, Select 시험 모두 PASS.

- [ ] **Step 5 (조정자): 커밋**

  ```bash
  git add imstargg-frontend/src/ds
  git commit -m "feat(frontend): 셀렉트 옵션이 게임 그림을 받는다"
  ```

---

### Task 3: 티어 구간 그림 대응

**Files:**
- Modify: `imstargg-frontend/src/domains/statistics/ranges.ts`(`TIER_RANGE_LABELS` 바로 뒤)
- Modify: `imstargg-frontend/src/domains/statistics/ranges.test.ts`
- Modify: `imstargg-frontend/src/features/stats-filter/StatsFilterBar.tsx:16`(`TIER_OPTIONS`)
- Modify: `imstargg-frontend/src/features/stats-filter/StatsFilterBar.test.tsx`
- Modify: `imstargg-frontend/app/brawlers/[id]/_components/BrawlerScreen.tsx:51`(`TIER_OPTIONS`)
- Modify: `imstargg-frontend/app/brawlers/[id]/_components/BrawlerScreen.test.tsx`

**Interfaces:**
- Consumes: Task 2의 `SelectOption.iconUrl`.
- Produces: `export const TIER_RANGE_ICONS: Record<StatsTierRange, string>`(값은 Global Constraints '티어 그림'). 두 `TIER_OPTIONS`가 `{ value: v, label: TIER_RANGE_LABELS[v], iconUrl: TIER_RANGE_ICONS[v] }`로 만든다.

- [ ] **Step 1: 실패하는 시험을 쓴다**

  `ranges.test.ts`:
  ```ts
  it("티어 구간 여덟 모두 그림이 있고, 트로피는 트로피 · 경쟁전은 각 등급 I 단계 그림", () => {
    expect(STATS_TIER_RANGES.map((r) => TIER_RANGE_ICONS[r])).toEqual([
      "/assets/icon_trophy.webp", "/assets/icon_trophy.webp", "/assets/icon_trophy.webp",
      "/assets/icon_trophy.webp", "/assets/icon_trophy.webp",
      "/assets/ranked/mythic_1.png", "/assets/ranked/legendary_1.png", "/assets/ranked/masters_1.png",
    ]);
  });
  ```

  `StatsFilterBar.test.tsx`:
  ```tsx
  it("티어 구간 셀렉트: 트리거와 목록 줄에 구간 그림", async () => {
    // 기본 렌더(트로피 1,000+)
    expect(tierTrigger.querySelector("img.isg-select__img")).toHaveAttribute("src", "/assets/icon_trophy.webp");
    // 열고
    expect(within(getByRole("option", { name: "마스터+" })).getByRole("presentation", { hidden: true }))
      .toHaveAttribute("src", "/assets/ranked/masters_1.png");
  });
  ```
  - `alt=""` img의 역할은 `presentation`이다. 같은 단언을 querySelector로 써도 된다.
  - 트로피 구간 셀렉트(`trophy`)의 트리거에는 img가 없다는 단언을 하나 더한다.

  `BrawlerScreen.test.tsx`: 첫 렌더에서 티어 구간 트리거에 `img.isg-select__img[src="/assets/icon_trophy.webp"]`가 있고, '브롤러 1,000+' 트리거에는 img가 없다.

- [ ] **Step 2: 실패를 본다**

  Run: `cd imstargg-frontend && /opt/homebrew/bin/pnpm vitest run src/domains/statistics/ranges.test.ts src/features/stats-filter 'app/brawlers/[id]'`

  Expected: 새 단언들이 FAIL이다(`TIER_RANGE_ICONS` 없음 · img 없음).

- [ ] **Step 3: `TIER_RANGE_ICONS`를 더하고 두 `TIER_OPTIONS`에 `iconUrl`을 넣는다**

- [ ] **Step 4: 통과를 본다**

  Step 2의 명령을 다시 돌린다. Expected: 모두 PASS.

- [ ] **Step 5 (조정자): 커밋**

  ```bash
  git add imstargg-frontend/src/domains/statistics imstargg-frontend/src/features/stats-filter 'imstargg-frontend/app/brawlers/[id]'
  git commit -m "feat(frontend): 티어 구간 셀렉트에 트로피 · 랭크 그림을 넣는다"
  ```

---

### Task 4: 이벤트 상세 상태 칩

**Files:**
- Modify: `imstargg-frontend/app/events/[id]/_lib/loadEventPage.ts`
- Modify: `imstargg-frontend/app/events/[id]/_lib/loadEventPage.test.ts`
- Modify: `imstargg-frontend/app/events/[id]/_components/EventHero.tsx`
- Modify: `imstargg-frontend/app/events/[id]/_components/EventScreen.tsx`
- Modify: `imstargg-frontend/app/events/[id]/_components/EventScreen.test.tsx`
- Modify: `imstargg-frontend/app/events/[id]/page.test.tsx`(경쟁전 목록 응답만 더함)

**Interfaces:**
- Consumes: Task 1의 `isg-tag__img`. 기존 `eventApi.rankedOrEmpty`, `toEventCard`, `remainingLabel`, `GameImage`.
- Produces:
  - `EventPageData.ranked: boolean`: 이 이벤트가 `/v1/events/ranked`(현재 시즌) 목록에 있는지. 실패하면 false.
  - `EventHero({ card, live, ranked }: { card: EventCardView; live: boolean; ranked: boolean })`

- [ ] **Step 1: 로더 시험을 쓴다(`loadEventPage.test.ts`)**

  - `useApi`에 `http.get("*/v1/events/ranked", …)`를 더한다. `rankedStatus`가 있으면 그 상태로 답하고, 없으면 `{ content: [EVENTS["15001330"], EVENTS["15000053"]] }`로 답한다.
  - 이 핸들러는 반드시 `*/v1/events/:id`보다 **앞에** 둔다. 뒤에 두면 `:id`가 `ranked`를 먼저 잡는다.
  ```ts
  it("경쟁전 맵 목록(현재 시즌)에 있으면 ranked 참, 없으면 거짓", async () => {
    useApi();
    expect((await loadEventPage("15001330"))?.ranked).toBe(true);
    expect((await loadEventPage("15000959"))?.ranked).toBe(false);
  });
  it("경쟁전 맵 목록이 실패해도 쪽 데이터는 돌려주고 ranked 는 거짓", async () => {
    useApi({ rankedStatus: 500 });
    const data = await loadEventPage("15001330");
    expect(data?.event.mapName).toBe("인기 급증");
    expect(data?.ranked).toBe(false);
  });
  ```
  - 기존 "숫자가 아닌 id" · "404" 시험은 경쟁전 목록도 부르지 않아야 한다. ranked 호출을 세는 배열을 `useApi`가 돌려주게 하고 `[]`를 단언한다.
  - `page.test.tsx`의 `server.use`에도 `http.get("*/v1/events/ranked", () => HttpResponse.json({ content: [] }))`를 `:id` 앞에 더한다.

- [ ] **Step 2: 화면 시험을 쓴다(`EventScreen.test.tsx`, 새 `describe("EventScreen — 상태 칩")`)**

  - `resultData` · `rankData`의 기본값에 `ranked: false`를 더한다.
  - `chips(container)`는 머리 칩 묶음의 li 글자 배열이다. 칩 묶음이 없으면 `[]`다.
  ```tsx
  it("로테이션 · 경쟁전 맵이면 칩 둘: '현재 진행 중'(트로피) → '경쟁전 맵'(경쟁전 상징)", () => {
    const { container } = renderWithRouter(<EventScreen {...resultData({ ranked: true })} />, { pathname: "/events/15001330" });
    expect(chips(container)).toEqual(["현재 진행 중", "경쟁전 맵"]);
    expect(srcs(container)).toEqual(["/assets/icon_trophy.webp", "/assets/icon_ranked_front.png"]);
  });
  it("로테이션만이면 '현재 진행 중' 하나", () => { /* ranked: false → ["현재 진행 중"] */ });
  it("경쟁전 맵만이면 '경쟁전 맵' 하나", () => { /* endTime: null, ranked: true → ["경쟁전 맵"] */ });
  it("둘 다 아니면 칩 묶음이 없다", () => { /* endTime: null, ranked: false → [] 이고 ul 도 없음 */ });
  it("그린 뒤 로테이션이 끝났으면 남은 시간 칩과 '현재 진행 중'이 함께 없다", () => {
    const renderedAt = Date.now() - 2 * HOUR;
    // endTime = renderedAt + 1 * HOUR (이미 지남), ranked: true
    expect(container.querySelector(".isg-event__left")).toBeNull();
    expect(chips(container)).toEqual(["경쟁전 맵"]);
  });
  it("통계를 모으지 않는 모드는 로테이션 · 경쟁전이어도 칩이 없다", () => {
    // { event: WIPEOUT_EVENT, endTime: 8시간 뒤, ranked: true, stats: { type: "unsupported" } }
    expect(chips(container)).toEqual([]);
  });
  ```

- [ ] **Step 3: 실패를 본다**

  Run: `cd imstargg-frontend && /opt/homebrew/bin/pnpm vitest run 'app/events/[id]'`

  Expected: 새 시험이 FAIL이다(ranked 없음 · 칩 없음). 기존 시험은 PASS다.

- [ ] **Step 4: 로더 · 머리 · 화면을 고친다**

  - **`loadEventPage`:** 로테이션 · 통계와 같은 `Promise.all`에서 `eventApi.rankedOrEmpty({ next: { revalidate: CACHE_SECONDS.HOUR } })`를 부른다. `ranked: content.some((e) => e.id === event.id)`이다. 숫자 아닌 id · 404에서는 부르지 않는다(지금 순서 그대로).
  - **`EventScreen`:** `const tracked = stats.type !== "unsupported"`. `<EventHero card={card} live={tracked && card.remaining !== null} ranked={tracked && ranked} />`.
  - **`EventHero`:**
    - `live || ranked`일 때만 머리 `section` 안 카드 다음에 `ul`(목록 표시 없음, 세로, 간격 8px, `col-[2/-1]`, 위 맞춤)을 둔다.
    - 각 li에는 `<span className="isg-tag"><GameImage className="isg-tag__img" src=… alt="" />글자</span>`를 넣는다.
    - 순서는 '현재 진행 중' → '경쟁전 맵'이다.
  - 파일 머리 주석의 "오른쪽은 여백이다"는 새 규칙으로 고친다(결정 기록 68장).

- [ ] **Step 5: 통과와 전체 검사를 본다**

  Run:
  ```bash
  cd imstargg-frontend
  /opt/homebrew/bin/pnpm vitest run 'app/events'
  /opt/homebrew/bin/pnpm typecheck
  /opt/homebrew/bin/pnpm lint
  ```
  Expected: 시험 모두 PASS, typecheck · lint 오류 0.

- [ ] **Step 6 (조정자): 커밋**

  ```bash
  git add 'imstargg-frontend/app/events/[id]'
  git commit -m "feat(frontend): 이벤트 상세 머리에 현재 진행 중 · 경쟁전 맵 칩을 둔다"
  ```

---

### Task 5 (조정자): 버전 · 결정 기록 · 렌더 확인 · 게시

**Files:**
- Modify: `imstargg-frontend/package.json`(`version`)
- Modify: `design-mockups/project/docs/DECISIONS.md`(68장 더함)

- [ ] **Step 1: 버전을 올린다**

  Run: `python3 .claude/skills/release-management/scripts/bump_version.py frontend minor`

  Expected: `1.7.1-SNAPSHOT → 1.8.0-SNAPSHOT`

- [ ] **Step 2: 결정 기록 68장을 쓴다**

  `## 68. 이벤트 상세 머리 — 맵 옆 상태 칩 (2026-12-09, 사람 선택 A안)`

  - 31장의 '오른쪽은 여백'을 고친다. 카드는 그대로고, 칩이 같은 줄 남은 칸에 선다.
  - 목적은 통계가 지금 쌓이는지 보이는 것이다.
  - 칩 글자 · 그림 · 켜는 조건(남은 시간 칩과 같은 신호, 미지원 모드 없음) · 배치를 적는다.
  - 티어 셀렉트 그림 대응을 적는다.
  - 설계 문서 경로를 적는다.
  - 판 번호는 Step 6 게시 뒤에 채운다.

- [ ] **Step 3: 전체 검사**

  Run:
  ```bash
  cd imstargg-frontend
  /opt/homebrew/bin/pnpm vitest run > /dev/null 2>&1; echo $?
  /opt/homebrew/bin/pnpm typecheck
  /opt/homebrew/bin/pnpm lint
  node scripts/sync-ds.mjs --check
  ```
  Expected: 0, 오류 0, 오류 0, 0. 실패하면 출력 꼬리를 읽고 고친다.

- [ ] **Step 4: 렌더 확인(픽스처 API)**

  Run: `cd imstargg-frontend && /opt/homebrew/bin/pnpm exec node scripts/with-mock-api.mjs next dev -p 3100`(백그라운드)

  Playwright로 1440 · 360, 밝은 · 어두운 테마에서 찍는다:
  - `/events/15000007`: 둘 다 → 칩 둘
  - `/events/15000005`: 경쟁전만 → '경쟁전 맵'
  - `/events/15000959`: 로테이션만, 순위형 → '현재 진행 중'
  - `/events/15000920`: 미지원 → 칩 없음
  - `/brawlers`: 티어 셀렉트를 연 상태

  Expected:
  - 칩이 카드 오른쪽 위에 세로로 선다.
  - 360에서 쪽 가로 넘침이 없다(`document.documentElement.scrollWidth === clientWidth`).
  - 셀렉트 줄의 그림 · 글자가 맞춰 선다.
  - 20px 칩이 카드 옆에서 너무 작아 보이면 그림을 사람에게 보이고 묻는다(설계: 먼저 정하지 않음).
  - 확인 뒤 서버를 끈다.

- [ ] **Step 5: 커밋**

  ```bash
  git add imstargg-frontend/package.json design-mockups/project/docs/DECISIONS.md
  git commit -m "chore(frontend): 1.8.0-SNAPSHOT 으로 올리고 결정 기록 68장을 적는다"
  ```

- [ ] **Step 6: 디자인 시스템 아티팩트에 게시한다**

  1. `list_files`로 live 판을 다시 읽는다. 기억의 색인은 `1796815484-8588`이다.
  2. 바뀐 파일을 `publish_files` mode patch로 올린다: README 셋, `bundle.css`, `preview.html` 둘.
  3. 색인 `project/design-system.json`의 `lastChange`를 `edit_version`으로 한 줄 고쳐 마지막에 올린다.
  4. 게시 뒤 `list_files` 해시를 사본과 대조한다.

- [ ] **Step 7: 시안 · 와이어프레임 캔버스의 DECISIONS 메모에 68장을 적는다**

  - 보드는 다시 그리지 않는다(사람 승인 기본안).
  - 시안 캔버스는 slug `22551da7-6a39-442b-9c35-43675ae3ea2f`다.
  - 와이어프레임 캔버스는 `list_artifacts` 검색으로 찾는다.
  - 둘 다 게시 직전에 `list_files`로 live 판을 읽고, 게시 뒤 해시를 대조한다.
  - 리포 DECISIONS 68장에 판 번호를 채워 커밋한다.

- [ ] **Step 8: 기억을 고친다**

  - `reference_design_system_build.md`: 새 색인 판과 이번 변경
  - `MEMORY.md`의 해당 줄
