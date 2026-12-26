# 전적의 처치 · 사망 · 피해량과 밴 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 플레이어 전적의 접힌 전투 행에 처치 · 사망 · 피해량을, 펼친 팀 카드에 그 값과 피해량 막대 · 밴을 보인다.

**Architecture:** `core-api` 의 팀원 응답에 nullable `stats` 와 `bannedBrawler` 를 더한다(이미 읽는 행에서 옮기기만 한다). 프런트는 모델 변환에서 '없음'을 `null` 하나로 모으고, 화면에 쓸 글자와 비율은 `battleRows.ts` 가 만들며, 컴포넌트는 그리기만 한다. 열을 둘지는 접힌 행은 목록 단위, 펼친 표는 전투 단위로 정한다.

**Tech Stack:** Kotlin · Spring Boot · JPA, JUnit + AssertJ. Next.js · React · TypeScript · Tailwind 4, Vitest + Testing Library, Playwright(픽스처 API).

**Spec:** `docs/superpowers/specs/2026-12-26-battle-player-stats-design.md`

## Global Constraints

- 값의 유무는 묶음의 유무(`null`)로만 가른다. 숫자의 참 · 거짓, 전투 유형, 날짜로 가르지 않는다. 진짜 0 은 `0` 으로 보인다.
- 응답 이름: `stats { kills, deaths, damageDealt }`, `bannedBrawler`. 화면 글자: `K/D`, `피해량`(744 이상) · `피해`(744 미만), 접힌 행 머리 `K/D · 피해`, `밴`.
- 낭독 글: `처치 6, 사망 2, 피해량 58,340`. 값 없음: `처치 · 사망 · 피해량 기록 없음`.
- 범위 밖: 회복량 · 받은 피해량 · 모드별 기록, 접힌 행의 밴, 듀얼 접힌 행의 내 나머지 브롤러.
- 백엔드: 인자 셋 이상은 이름을 붙인다. 파일 하나에 클래스 하나. 명령은 `imstargg-backend/` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. 끝에 `ktlintFormat` 뒤 `ktlintCheck`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 프런트: 명령은 `imstargg-frontend/` 에서 `pnpm …`. 처음에 `pnpm install --frozen-lockfile`(이 워크트리에 `node_modules` 가 없다). `src/ds/styles` 를 고치지 않는다. Tailwind 클래스는 완성된 글자 그대로 적는다(이어 붙이면 만들어지지 않는다).
- 픽스처에 운영의 닉네임 · 태그를 넣지 않는다. `tags.json` 의 pool 태그만 쓴다.
- 커밋은 태스크가 끝났다는 보고 뒤에 조정자가 한다. 커밋 시각과 push 는 사용자에게 먼저 묻는다. 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. 종료 키워드를 쓰지 않는다.

## Review Focus

1. 응답의 팀에 내 태그가 없는 전투: 접힌 행은 값 없음이고, 다른 팀원의 수치를 내 것으로 보이지 않는다. → Task 2.
2. 결과도 순위도 없는 모드(`UNKNOWN`)에 값이 있는 전투: 승패 전투처럼 수치를 보인다. → Task 2.
3. 전투를 펼친 채 '더 보기'를 눌러 열이 새로 생겨도 펼친 전투가 닫히지 않는다. → Task 3.
4. 한 팀에만 밴이 있는 전투: 그 팀 카드에만 밴 줄이 있다. → Task 4.
5. 이름이 긴 선수가 다섯 열 표에 있어도 이름은 말줄임되고 숫자는 카드 안에 남는다. → Task 5.

---

### Task 1: `core-api` 응답에 `stats` 와 `bannedBrawler`

패키지 뿌리는 `imstargg-backend/core/core-api/src/{main,test}/kotlin/com/imstargg/api/brawlstars/`.

**Files:**
- Create: `domain/battle/BattlePlayerStats.kt`, `controller/response/BattlePlayerStatsResponse.kt`
- Modify: `domain/battle/BattlePlayer.kt`, `controller/response/BattlePlayerResponse.kt`, `implement/BattleRepository.kt`(`toBattlePlayer`)
- Modify: `imstargg-backend/infrastructure/db-core/src/testFixtures/kotlin/com/imstargg/infrastructure/db/core/test/fixture/BattleTeamPlayerEntityFixture.kt`
- Test: `application/BattleServiceTest.kt`, Create `controller/response/BattlePlayerResponseTest.kt`

**Interfaces:**
- Produces: `BattlePlayerStats(kills: Int, deaths: Int, damageDealt: Int)`, `BattlePlayer.stats: BattlePlayerStats?`, `BattlePlayer.bannedBrawler: Brawler?`. 두 필드에 기본값을 두지 않는다.
- Produces(JSON): 팀원마다 `"stats": {"kills","deaths","damageDealt"} | null`, `"bannedBrawler": BrawlerResponse | null`.
- Produces(픽스처): `withStats(value: BattleTeamPlayerStatsEmbeddable?)`, `withBannedBrawler(value: BattleTeamPlayerBannedBrawlerEmbeddable?)`. 기본은 둘 다 `null`.

- [ ] **Step 1: 픽스처에 두 `with…` 를 더한다**

- [ ] **Step 2: 실패하는 시험을 쓴다**

`BattleServiceTest`: 생성자에 `BattleTeamPlayerJpaRepository`, `BrawlerJpaRepository` 를 더하고, `setUp` 에서 `CacheNames.BRAWLER` 캐시도 비운다. 등록된 브롤러는 `BrawlerEntity(brawlStarsId = 16_000_011L, rarity = BrawlerRarity.STARTING_BRAWLER, role = BrawlerRole.DAMAGE_DEALER)` 하나만 저장한다.

```kotlin
@Test
fun `팀원의 전투 수치를 저장된 그대로 주고, 진짜 0 과 값 없음을 가른다`() {
    // given: 한 전투에 팀원 셋. 수치는 (3, 2, 25438), (0, 0, 0), 없음
    // then
    val players = sut.getBattles(tag, OffsetLimit(offset = 0, limit = 20)).content.single().teams.single()
    assertThat(players.map { it.stats }).containsExactly(
        BattlePlayerStats(kills = 3, deaths = 2, damageDealt = 25_438),
        BattlePlayerStats(kills = 0, deaths = 0, damageDealt = 0),
        null,
    )
}

@Test
fun `팀원이 밴한 브롤러를 주고, 밴이 없거나 등록되지 않은 브롤러면 null 이다`() {
    // given: 한 전투에 팀원 셋. 밴은 등록된 16_000_011, 등록되지 않은 16_999_999, 없음
    // then
    assertThat(players.map { it.bannedBrawler?.id }).containsExactly(BrawlStarsId(16_000_011L), null, null)
}
```

`BattlePlayerResponseTest`(스프링 없는 단위 시험): `BattlePlayerResponse.of` 가 `stats` 의 세 값과 `bannedBrawler.id` 를 옮기고, 둘 다 `null` 이면 `null` 이다.

- [ ] **Step 3: 실패를 확인한다**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*BattleServiceTest" --tests "*BattlePlayerResponseTest"`
Expected: 컴파일 실패(`BattlePlayerStats` 없음)

- [ ] **Step 4: 구현한다**

`toBattlePlayer` 에서 `player.stats?.let { … }` 로 세 값만 옮기고, 밴은 `player.bannedBrawler?.let { brawlers.find(BrawlStarsId(it.brawlStarsId)) }`. 응답은 `BattlePlayerStatsResponse.of(stats)` 와 기존 `BrawlerResponse.of`.

- [ ] **Step 5: 통과와 구조 · 형식을 확인한다**

Run: 위 시험, 이어서 `… ./gradlew ktlintFormat`, `… ./gradlew ktlintCheck :core:core-api:test :infrastructure:db-core:test :architecture-test:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 6: 커밋** — `feat(core-api): 전적 응답에 팀원의 전투 수치와 밴한 브롤러를 더한다`

---

### Task 2: 프런트의 모델 · 숫자 줄임 · 행의 값

**Files:**
- Modify: `src/lib/format.ts`, `src/lib/format.test.ts`
- Modify: `src/domains/battle/dto.ts`, `src/domains/battle/model.ts`, `src/domains/battle/model.test.ts`
- Modify: `app/players/[tag]/_lib/battleRows.ts`, `app/players/[tag]/_lib/battleRows.test.ts`
- Modify(모델을 손으로 만드는 시험 도우미에 두 필드 `null` 을 더한다): `src/domains/battle/summary.test.ts`, `app/players/[tag]/_lib/recentBattles.test.ts`, 그 밖에 `pnpm typecheck` 가 짚는 곳

**Interfaces:**
- Consumes: Task 1 의 JSON 모양.
- Produces:
  - `formatCompactNumber(n: number): string`(`@/lib/format`)
  - DTO: `BattlePlayerStatsResponse`, `BattlePlayerResponse.stats?: BattlePlayerStatsResponse | null`, `.bannedBrawler?: BrawlerResponse | null`(옛 응답에는 없다)
  - 모델: `BattlePlayerStats { kills: number; deaths: number; damageDealt: number }`, `BattlePlayer.stats: BattlePlayerStats | null`, `.bannedBrawler: Brawler | null`
  - `battleRows.ts`:
    ```ts
    export interface StatsView {
      kills: number;
      deaths: number;
      damage: string;        // "58,340"
      damageCompact: string; // "58.3K"
      spoken: string;        // "처치 6, 사망 2, 피해량 58,340"
    }
    // BattleRowView.stats: StatsView | null                                 — 내 수치
    // PanelPlayer.stats: (StatsView & { damageRatio: number | null }) | null — 0~1, 두 팀의 최댓값이 0 이면 null
    // PanelTeam.bans: PinView[]                                             — 팀원 차례
    // BattlePanel 의 versus: hasStats: boolean                              — 두 팀 가운데 하나라도 값이 있으면 true
    ```

- [ ] **Step 1: 실패하는 시험을 쓴다**

`format.test.ts`:
```ts
it.each([
  [0, "0"], [870, "870"], [999, "999"],
  [1000, "1.0K"], [58340, "58.3K"], [99949, "99.9K"],
  [99950, "100K"], [328713, "329K"], [999499, "999K"],
  [999500, "1.0M"], [1662074, "1.7M"],
])("formatCompactNumber(%i) = %s", (n, text) => expect(formatCompactNumber(n)).toBe(text));
```

`model.test.ts`: `stats` · `bannedBrawler` 가 객체면 그대로 옮긴다. `null` 과 아예 없음은 둘 다 `null` 이다. `{ kills: 0, deaths: 0, damageDealt: 0 }` 은 `null` 이 아니다.

`battleRows.test.ts`(도우미 `p()` 의 선택 인자에 `stats` · `ban` 을 더한다):
```ts
it("내 수치: 태그로 찾은 팀원의 값과 낭독 글", …
  // ME_P 6/2/58340 → { kills: 6, deaths: 2, damage: "58,340", damageCompact: "58.3K", spoken: "처치 6, 사망 2, 피해량 58,340" }
it("진짜 0 은 값이다", …            // stats 0/0/0 → row.stats 가 null 이 아니고 damage "0"
it("등록되지 않은 브롤러여도 내 수치가 있다", … // brawler.brawler = null → row.me null, row.stats 있음
it("내 태그가 팀에 없으면 다른 팀원에게 값이 있어도 null", …
it("결과도 순위도 없는 모드에도 값이 있으면 보인다", … // mode "UNKNOWN", result null → row.stats · panel.hasStats
it("막대 비율은 두 팀을 합친 최댓값이 기준", …   // 우리 팀 50000 · 25000, 상대 100000 → 0.5 · 0.25 · 1
it("두 팀의 피해량이 모두 0 이면 damageRatio 가 null", …
it("아무에게도 값이 없으면 hasStats false, 일부에게만 있으면 true 이고 빈 팀원의 stats 는 null", …
it("밴은 팀마다 팀원 차례로, 겹쳐도 묶지 않는다. 밴이 없으면 빈 목록", …
```

- [ ] **Step 2: 실패를 확인한다** — Run: `pnpm vitest run src/lib src/domains/battle "app/players/[tag]/_lib"`. Expected: FAIL

- [ ] **Step 3: 구현한다**

`formatCompactNumber` 의 경계는 1,000 · 99,950 · 999,500 이다. K 와 M 의 소수 한 자리는 `toFixed(1)`, 정수 K 는 `Math.round`. `battleRows.ts` 머리 주석에서 "응답에 없어 두지 않는다" 문장을 지운다.

- [ ] **Step 4: 통과를 확인한다** — Run: 위 명령, `pnpm typecheck`, `pnpm lint`. Expected: PASS. `pnpm knip` 이 `formatCompactNumber` 를 안 쓰는 export 로 짚지 않는다(`battleRows.ts` 가 쓴다).

- [ ] **Step 5: 커밋** — `feat(frontend): 전적 모델에 전투 수치와 밴을 받는다`

---

### Task 3: 접힌 행

**Files:**
- Modify: `app/players/[tag]/_components/BattleRow.tsx`, `BattleList.tsx`, `BattlesTab.tsx`, `BattlesTab.test.tsx`

**Interfaces:**
- Consumes: `BattleRowView.stats`.
- Produces: `desktopCols(showStats: boolean): string`(지금의 `DESKTOP_COLS` 를 대신한다. 행과 머리가 함께 쓴다), `BattleRow` 의 prop `showStats: boolean`.

- [ ] **Step 1: 실패하는 시험을 쓴다**(`BattlesTab.test.tsx`, `player()` 도우미에 `stats` 를 받게 한다)

```ts
it("목록에 값이 하나라도 있으면 'K/D · 피해' 열을 두고, 빈 행과 쇼다운은 '–' 다", …
  // 머리 'K/D · 피해' 있음. 값 있는 행: "6 / 2", "58,340", "6/2", "58.3K" 와 낭독 글 하나
  // 값 없는 승패 행과 쇼다운 행: "처치 · 사망 · 피해량 기록 없음" 이 행마다 하나
it("목록에 값이 하나도 없으면 머리와 칸이 없다(null 이든 필드가 없든)", …
it("진짜 0 은 '0 / 0' 과 '0' 으로 보인다", …
it("더 보기로 첫 값이 붙으면 열이 생기고, 펼쳐 둔 전투는 펼친 채다", …
  // 첫 쪽은 값 없음 → 첫 전투를 펼침 → 더 보기(값 있음) → 머리가 생김, 그 단추의 aria-expanded 는 "true"
```

지금 있는 `그리지 않는 것: … 처치 · 사망 · 피해량 · 밴` 시험은 이름을 `값이 없는 응답: 유형 칩 · 모드 셀렉트 · 전투 수치 · 밴을 그리지 않는다` 로 바꾸고, 글자 검사에 `K/D` 를 더해 남긴다.

- [ ] **Step 2: 실패를 확인한다** — Run: `pnpm vitest run "app/players/[tag]/_components"`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- `BattleList`: `showStats = rows.some((r) => r.view.stats !== null)`. 머리의 '내 브롤러' 와 '우리 팀 vs 상대' 사이에 오른쪽 맞춤 `K/D · 피해`.
- 격자(값 있음): `md:grid-cols-[72px_minmax(108px,1fr)_124px_52px_minmax(150px,1.3fr)_40px_44px] lg:grid-cols-[72px_minmax(150px,1fr)_128px_76px_minmax(176px,1.3fr)_52px_44px]`. 값 없음은 지금 글자 그대로.
- 칸의 자리: DOM 은 내 브롤러와 팀 사이. 744 미만에서는 `max-md:order-1` 로 트로피 변동 뒤에 온다.
- 744 이상: 두 줄, 오른쪽 맞춤. 위 `data-strong` `6 / 2`, 아래 `data` + `text-ink-2` 피해량.
- 744 미만: `Swords`(14px) + `6/2`, `Flame`(14px) + 줄인 피해량. 아이콘과 숫자 사이 2px. 값이 없는 행은 이 칸을 그리지 않는다(`max-md:hidden`).
- 보이는 글자는 모두 `aria-hidden`, 낭독 글은 `isg-sr` 하나.
- 744 미만 둘째 줄의 간격 `gap-6` → `gap-4`, 파워와 별 사이도 744 미만만 4(`gap-4 md:gap-6`).
- `BattlesTab`: `flex-[999_1_802px]` → `flex-[999_1_818px]`, 주석의 802 도 함께.
- `BattleRow` 주석에서 "응답에 값이 없어 그리지 않는다" 를 지금 동작으로 고친다.

- [ ] **Step 4: 통과를 확인한다** — Run: 위 명령, `pnpm typecheck && pnpm lint && pnpm knip`. Expected: PASS

- [ ] **Step 5: 커밋** — `feat(frontend): 접힌 전투 행에 K/D 와 피해량을 보인다`

---

### Task 4: 펼친 팀 카드

**Files:**
- Modify: `app/players/[tag]/_components/BattlePanel.tsx`, `BattlesTab.test.tsx`

**Interfaces:**
- Consumes: `PanelPlayer.stats`(`damageRatio` 포함), `PanelTeam.bans`, `BattlePanel.hasStats`.

- [ ] **Step 1: 실패하는 시험을 쓴다**

```ts
it("값이 있는 전투를 펼치면 K/D · 피해량 열과 막대가 있다", …
  // 머리 K/D · 피해량 · 피해. 가장 큰 피해량의 막대 style.width "100%", 절반이면 "50%". 막대는 aria-hidden 안
it("값이 없는 전투(듀얼처럼 같은 태그가 셋인 팀)에는 두 열과 막대가 없다", …
it("일부 팀원에게만 값이 있으면 열을 두고 빈 팀원만 기록 없음", …
it("두 팀의 피해량이 모두 0 이면 '0' 만 있고 막대가 없다", …
it("밴 줄: 팀마다 팀원 차례로 핀, 겹쳐도 그대로. 친선전에도 있다", …
it("한 팀에만 밴이 있으면 그 팀 카드에만 밴 줄이 있다", …
```
막대는 `data-damage-bar` 속성으로 찾는다.

- [ ] **Step 2: 실패를 확인한다** — Run: `pnpm vitest run "app/players/[tag]/_components"`. Expected: FAIL

- [ ] **Step 3: 구현한다**

- 열(값 있음): `grid-cols-[minmax(0,1fr)_38px_40px_40px] gap-x-4 md:grid-cols-[minmax(0,1fr)_40px_52px_60px_52px] md:gap-x-8`. 값 없음은 지금 그대로.
- 카드를 나란히 두는 최소 폭: 값 있음 `minmax(400px,1fr)`, 값 없음 `minmax(300px,1fr)`.
- 칸 순서: 플레이어, 파워(744 이상만), K/D `3/4`, 피해량(744 이상 원래 값, 미만 줄인 값), 트로피 또는 랭크.
- 막대: 피해량 숫자 아래, 간격 3px, 높이 4px, 폭은 칸과 같다. 바탕 `bg-fill`(내 줄은 `bg-fill-hover`), 채움 `bg-ink-3`, `rounded-pill`. `damageRatio` 가 `null` 이면 그리지 않는다. 0 이면 바탕만.
- 낭독: K/D 칸에 `isg-sr` 로 낭독 글 하나, 보이는 K/D · 피해량 · 막대는 `aria-hidden`.
- 밴 줄: 팀 이름 줄과 열 머리 사이, `bans` 가 있을 때만. `label` + `text-ink-3` 의 `밴` 과 `BrawlerAvatar type="pin" size={24}`(`title` 은 이름), 간격 4, 최소 높이 28, 좌우 여백은 팀 이름 줄과 같다.
- 머리 주석에서 "응답에 없어 두지 않는다" 를 지운다.

- [ ] **Step 4: 통과를 확인한다** — Run: `pnpm test:run && pnpm typecheck && pnpm lint && pnpm knip`. Expected: PASS

- [ ] **Step 5: 커밋** — `feat(frontend): 펼친 팀 카드에 K/D · 피해량 막대 · 밴을 보인다`

---

### Task 5: 픽스처와 E2E, 눈으로 보기

**Files:**
- Modify: `tests/fixtures/api/player-battles.json`, `tests/e2e/player.spec.ts`

- [ ] **Step 1: 픽스처에 값을 넣는다**(번호는 `content` 의 순서, 0부터. 이름은 행 단추에 보이는 이벤트 모드 이름이고 `mode` 값과 다르다)

| 전투 | 넣는 것 |
|---|---|
| 0 (브롤볼, 경쟁전) | 여섯 명 모두 수치. 나는 5/2 · 965,354. 밴: 우리 팀 모티스 · 엠즈 · 크로우, 상대 팀 콜트 · 팸 · 모티스. 상대 팀 한 명의 이름을 열다섯 자로 |
| 1 (젬그랩, 내가 스타플레이어) | 여섯 명 모두 수치. 나는 42/15 · 99,949 |
| 2 (핫존) | 두 팀을 pool 태그로 다섯 명씩 늘리고 모두 수치. 한 명은 0/0 · 0 |
| 3 (녹아웃) | 모두 `"stats": null`, `"bannedBrawler": null` |
| 나머지 | 두 필드를 넣지 않는다(옛 응답 모양) |

밴의 브롤러 객체는 `brawlers.json` 의 것과 같은 모양이다. 결과 · 순위 · 스타플레이어 · 트로피 변동은 바꾸지 않는다.

- [ ] **Step 2: E2E 를 고친다**

- 첫 HTML: `expect(html).not.toMatch(/처치|피해량|>밴</)` 를 지우고, 머리 `K/D · 피해` 와 첫 행의 `5 / 2` · `965,354` · `처치 5, 사망 2, 피해량 965,354` 가 있음을 본다.
- `WIDTHS` 에 1190 을 더한다(사이드가 옆에 붙기 시작하는 폭).
- `expandTwo` 를 `expandBattles` 로 바꾸고 `/^핫존 .*팀 상세$/`(5대5)와 `/^녹아웃 .*팀 상세$/`(값 없음)의 첫 단추도 누른다.
- 문서 넘침만으로는 카드 안의 넘침을 못 본다. 접힌 행과 펼친 선수 줄에서, 보이는 칸(폭과 높이가 1 보다 큰 것, `.isg-avatar-group` 안은 뺀다)의 오른쪽 끝이 그 줄의 오른쪽 끝을 넘는 줄이 0 임을 `WIDTHS` 모두에서 본다.
- 744 에서 펼친 첫 전투의 선수 이름 링크가 모두 폭 80 이상이거나 글자가 잘리지 않는다.
- 파일 머리 주석의 폭 목록을 고친다.

- [ ] **Step 3: 돌린다** — Run: `pnpm test:e2e tests/e2e/player.spec.ts`. Expected: PASS. 3100 이나 4010 을 다른 세션이 쓰고 있으면 끄지 말고 다른 포트의 임시 설정으로 돌린다.

- [ ] **Step 4: 눈으로 본다**

픽스처 빌드를 띄워 1440 · 1190 · 1024 · 744 · 390 · 360 의 접힌 행과 펼친 전투 0 · 2 · 3 을 밝은 테마와 어두운 테마로 찍는다. 볼 것: 내 줄에서 막대 바탕이 줄의 면과 구별된다, 744 에서 카드가 위아래로 쌓이고 이름이 보인다, 360 의 둘째 줄이 한 줄이다. 그림을 사용자에게 보인다.

- [ ] **Step 5: 전체 검사** — Run: `pnpm test:run && pnpm typecheck && pnpm lint && pnpm knip && pnpm test:e2e`. Expected: PASS

- [ ] **Step 6: 커밋** — `test(frontend): 전적 픽스처에 전투 수치 · 밴 · 5대5 를 넣고 폭마다 넘침을 본다`

---

### Task 6: 문서와 버전

**Files:**
- Modify: `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md`(1절의 '처치 · 사망 · 피해량' 행과 '전투의 밴' 행)
- Modify: `design-mockups/project/docs/DECISIONS.md`(끝에 87장)
- Modify: 버전 파일(release-management 스킬이 고친다)

- [ ] **Step 1: 데이터 공백 문서** — 두 행에 채워진 날짜와 이 설계 문서의 링크를 적고, 빈 값 규칙(열을 뺀다)과 밴의 응답 모양(팀원의 `bannedBrawler`)이 바뀌었음을 적는다.
- [ ] **Step 2: 결정 기록 87장** — 제목 `전적의 K/D · 피해량 막대 · 밴 (2026-12-26, 사람 승인)`. 적을 것: 열 이름 'K/D' 와 게임 한국어 표기를 따르지 않은 까닭, 막대의 기준과 색, 빈 목록과 빈 전투에서 열을 뺌, 744~1023 의 열 폭과 모드 · 팀 칸의 비율, 팀 카드 최소 폭 400, 피해량 줄임, 밴이 있는 친선 · 토너먼트에도 보임. 보드는 고치지 않았고 캔버스 반영이 남았다고 적는다.
- [ ] **Step 3: 버전** — release-management 스킬의 bump 로 `core-api` 와 `frontend` 를 minor 로 올린다(새 기능). `core-api` 는 이미 `1.9.6-SNAPSHOT` 이다.
- [ ] **Step 4: 커밋** — `docs: 전적의 전투 수치와 밴 결정을 기록한다`
- [ ] **Step 5: PR** — 사용자에게 push 를 확인받은 뒤 `develop` 으로 연다. 본문에 `Refs #265`, 검증 결과, 남은 일(운영 반영, 캔버스 반영)을 적는다. `Closes` 는 쓰지 않는다.
