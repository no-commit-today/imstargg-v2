# 플레이어 경쟁전·명성 표시 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프로필 맨 위 카드에 경쟁전 역대 최고·이번 시즌·명성을 보이고, 브롤러 카드의 프레스티지 배지가 실제 프레스티지 레벨을 보이게 한다.

**Architecture:** `core-enum` 의 `FameTier` 가 명성 원문 이름을 등급·레벨로 푼다. `core-api` 의 `PlayerRepository` 가 엔티티의 명성·경쟁전 값을 도메인 `Player` 로 옮기며 랭크 0 을 `null` 로, 등급을 플레이어 아이콘 주소로 바꾸고, `PlayerResponse` 가 평면 필드로 싣는다. 프론트는 새 필드를 선택 필드로 받아 도메인 `ranked`·`fame` 묶음으로 바꾸고, 둘이 있을 때만 `PlayerHero` 에 칸 셋을 더한다.

**Tech Stack:** Kotlin + Spring Boot 4 + JPA, 테스트 JUnit5 + AssertJ + H2. 프론트 Next.js 15 + React 19 + TypeScript, 테스트 Vitest + Testing Library.

**Spec:** [docs/superpowers/specs/2026-11-22-player-ranked-fame-display-design.md](../specs/2026-11-22-player-ranked-fame-display-design.md). 4.2(등급 표), 4.4(값의 상태), 5장(화면), 6장(응답 필드)의 값을 그대로 쓴다.

## Global Constraints

- **기존 응답은 바꾸지 않는다:** `PlayerResponse` 의 기존 필드 이름·모양·값은 그대로다. 필드 추가만 한다(스펙 1장).
- **랭크 0 만 `null` 이다 (스펙 2.2-b):** 랭크 값 0 → `null`, 그 밖은 `RankedRank.of(value)`(음수는 브론즈 I, 23 이상은 프로). 브론즈 I·엘로 0 은 `null` 이 아니다.
- **명성 해석 기준은 API 문자열이다 (스펙 4.1):** `{등급} FAME {I|II|III}`. `STARR FORCE` 는 두 단어다. 게임 데이터 키 철자(`MARTIAL`, `SATURNAL`, `METEOR`, `STARRFORCE`)는 쓰지 않는다. 대소문자·공백이 다르면 모르는 이름으로 본다.
- **프론트의 새 응답 필드는 모두 `?` 다 (스펙 2.2-f).** 없으면 새 칸을 그리지 않는다.
- **명성 원문 이름이 `""` 이면 새 세 칸을 모두 그리지 않는다 (스펙 2.2-g).**
- **화면 문구(그대로):** `경쟁전 역대 최고`, `경쟁전 시즌 {id}`, `경쟁전 이번 시즌`(id 0), `명성`, `기록 없음`, `아직 명성 없음`, `시즌 최고 {랭크 이름} {엘로}`. 숫자는 `formatNumber`(천 단위 쉼표).
- **보조 텍스트 색:** `#5C6271`, `#8A90A0`(`DESIGN.md`). 명성 그림은 20~24px.
- **이름:** `docs/superglossary/glossary.md` 를 따른다. 명성 fame, 티어 tier(명성 등급), 레벨 level(단계 값), 랭크 rank, 엘로 elo, 역대 all time, 최고 highest, 현재 current, 이미지 image, URL url, 게임 API 가 준 이름 brawlStarsName. 새 이름에 `stat`(통계 금지 표기)·`record`·`history` 를 쓰지 않는다.
- **백엔드:** 파일당 클래스 하나. 인자 셋 이상 호출은 named arguments. 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다(`CoreApiContextTest` 가 이미 가진다). CI 에는 Redis 가 없고 테스트 DB 는 H2 다. 검사는 `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`, 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 같은 워크트리에서 Gradle 을 둘 이상 동시에 돌리지 않는다.
- **프론트:** `imstargg-frontend` 에서 `pnpm typecheck`, `pnpm lint`, `pnpm test:run`. `pnpm` 이 "env: node: No such file" 로 죽으면 `/opt/homebrew/bin/pnpm` 을 쓴다. 워크트리에 `node_modules` 가 없으면 먼저 `pnpm install --frozen-lockfile`.
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 직전 `TZ=Asia/Seoul date` 가 평일 09:00~18:00 이면 커밋하지 말고 보고한다. push·PR 은 하지 않는다.

## Review Focus

1. 백엔드가 프론트가 모르는 `fameTier` 값(예: 새 enum `COSMIC`)을 보내면 화면이 깨지지 않고 원문 이름(`fameTierName`)을 보여야 한다. → Task 3(`fameTierLabel` 이 `null`), Task 4
2. 현재 랭크는 `null` 인데 시즌 최고가 있으면 본문은 "기록 없음"이고 아래 줄에 시즌 최고가 보여야 한다. → Task 4
3. 시즌 최고가 현재와 랭크는 같고 엘로만 다르면 시즌 최고 줄이 보여야 한다. → Task 4
4. 아는 등급인데 그림 주소가 `null`(관리자 화면에서 지움)이면 그림 없이 한국어 등급 이름과 점수를 보여야 한다. → Task 2(백엔드 `null`), Task 4
5. 새 필드가 없는 옛 응답이면 지금과 똑같이 네 칸(트로피·최고 트로피·3v3 승·쇼다운 승)만 보여야 한다. → Task 3, Task 4

## 파일 구성

| 위치 | 새 파일 | 고치는 파일 |
|---|---|---|
| `core/core-enum` | `FameTier.kt`, `ParsedFameTier.kt`, `FameTierTest.kt` | |
| `infrastructure/db-core` (testFixtures) | | `PlayerEntityFixture.kt` |
| `core/core-api` | `PlayerRankedFameTest.kt`(context), `PlayerRankedFameResponseTest.kt`(unit) | `domain/.../player/Player.kt`, `application/brawlstars/PlayerRepository.kt`, `api/controller/v1/response/PlayerResponse.kt`, `IconAndBadgeImageUrlResponseTest.kt` |
| `imstargg-frontend/src` | `domain/player/fameTierLabels.ts`, `app/players/[tag]/_components/PlayerRankedRankElo.tsx`, `.../PlayerFameTier.tsx` | `api/types.ts`, `domain/player/types.ts`, `domain/player/mappers.ts`, `domain/battle/rankedRankLabels.ts`, `app/players/[tag]/_components/PlayerHero.tsx`, `.../PlayerBrawlerCard.tsx`, `components/primitives/PrestigeBadge.tsx` |
| `imstargg-frontend/tests` | `unit/domain/player/fameTierLabels.test.ts` | `unit/domain/player/mappers.test.ts`, `unit/domain/battle/rankedRankLabels.test.ts`, `components/PlayerHero.test.tsx`, `unit/components/primitives/PrestigeBadge.test.tsx` |

---

### Task 1: `FameTier` 가 명성 원문 이름을 등급·레벨로 푼다

**Files:**
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/FameTier.kt`
- Create: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/ParsedFameTier.kt`
- Test: `imstargg-backend/core/core-enum/src/test/kotlin/com/imstargg/core/enums/FameTierTest.kt`

**Interfaces:**
- Produces:

```kotlin
enum class FameTier(val brawlStarsName: String, val iconBrawlStarsId: Long) {
    GLOBAL("GLOBAL", 28000398L), LUNAR("LUNAR", 28000399L), MARTIAN("MARTIAN", 28000400L),
    SATURNIAN("SATURNIAN", 28000401L), SOLAR("SOLAR", 28000402L), METEORIC("METEORIC", 28000403L),
    ALIEN("ALIEN", 28000533L), STARR_FORCE("STARR FORCE", 28001076L);
    companion object { fun parse(fameTierName: String): ParsedFameTier? }
}
data class ParsedFameTier(val tier: FameTier, val level: Int)  // level 1~3
```

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`FameTierTest`, `RankedRankTest` 와 같은 모양)
  - `8개 등급의 I~III 을 해석한다`: `FameTier.entries` × `listOf("I" to 1, "II" to 2, "III" to 3)` 마다 `FameTier.parse("${tier.brawlStarsName} FAME $roman")` 가 `ParsedFameTier(tier, level)` 다. 따로 `parse("STARR FORCE FAME I") == ParsedFameTier(FameTier.STARR_FORCE, 1)`, `parse("SOLAR FAME II") == ParsedFameTier(FameTier.SOLAR, 2)`.
  - `빈 문자열과 모르는 등급과 모양이 다른 이름은 null 이다`: `""`, `"COSMIC FAME I"`, `"SOLAR FAME IV"`, `"SOLAR II"`, `"SOLAR FAME"`, `"solar fame ii"`, `" SOLAR FAME II"`, `"STARRFORCE FAME I"`, `"MARTIAL FAME I"` 모두 `null`.
  - `등급마다 명성 플레이어 아이콘 id 를 가진다`: `FameTier.entries.associate { it to it.iconBrawlStarsId }` 가 스펙 4.2 의 8개 id 와 같다.
- [ ] **Step 2: 실패를 확인한다** — `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test --tests "com.imstargg.core.enums.FameTierTest"` → 컴파일 실패(`FameTier` 없음).
- [ ] **Step 3: 구현한다** — `parse` 는 `Regex("^(.+) FAME (I|II|III)$")` 로 나누고 `entries.find { it.brawlStarsName == 등급 }` 로 찾는다. 하나라도 맞지 않으면 `null`. KDoc 에 "해석 기준은 공식 API 문자열이고 게임 데이터 키 철자와 다르다"를 한 줄 남긴다.
- [ ] **Step 4: 통과를 확인한다** — 같은 명령 → PASS. `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck` 통과.
- [ ] **Step 5: 커밋한다** — `feat(core-enum): 명성 원문 이름을 등급과 레벨로 푸는 FameTier 를 더한다`

### Task 2: `core-api` 플레이어 응답에 명성·경쟁전 필드를 싣는다

**Files:**
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/domain/brawlstars/player/Player.kt`
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/PlayerRepository.kt` (`toPlayer`)
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/PlayerResponse.kt`
- Modify: `imstargg-backend/infrastructure/db-core/src/testFixtures/kotlin/com/imstargg/infrastructure/db/core/test/fixture/PlayerEntityFixture.kt`
- Modify: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/api/controller/v1/response/IconAndBadgeImageUrlResponseTest.kt` (`player()` 도우미에 새 인자)
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/application/brawlstars/PlayerRankedFameTest.kt` (context)
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/api/controller/v1/response/PlayerRankedFameResponseTest.kt` (unit)

**Interfaces:**
- Consumes: Task 1 의 `FameTier.parse`, `ParsedFameTier`, `FameTier.iconBrawlStarsId`.
- Produces: `Player`·`PlayerResponse` 에 `totalPrestigeLevel` 다음, `club` 앞에 같은 이름·순서로 더한다. 도메인 `Player` 는 기존처럼 평면으로 둔다(응답·엔티티와 이름이 그대로 맞는다).

```kotlin
val fame: Int,
val fameTierName: String,
val fameTier: FameTier?,
val fameTierLevel: Int?,
val fameTierImageUrl: String?,
val rankedSeasonId: Int,
val rankedRank: RankedRank?,
val rankedElo: Int,
val highestSeasonRankedRank: RankedRank?,
val highestSeasonRankedElo: Int,
val highestAllTimeRankedRank: RankedRank?,
val highestAllTimeRankedElo: Int,
```

- 도메인 `Player` 를 만드는 곳은 `PlayerRepository.toPlayer` 와 `IconAndBadgeImageUrlResponseTest.player()` 둘뿐이다(2026-11-23 확인). `BattleRepository` 는 인자 타입으로만 쓴다.

- `PlayerEntityFixture` 에 `withFame(Int)`, `withFameTierName(String)`, `withRankedSeasonId(Int)`, `withRankedRank(PlayerEntityRankedRank)`, `withRankedElo(Int)`, `withHighestSeasonRankedRank(PlayerEntityRankedRank)`, `withHighestSeasonRankedElo(Int)`, `withHighestAllTimeRankedRank(PlayerEntityRankedRank)`, `withHighestAllTimeRankedElo(Int)`. 기본값은 엔티티 생성자 기본값과 같다(0, `""`, `PlayerEntityRankedRank()`).

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `PlayerRankedFameTest(playerRepository, playerJpaRepository, imageJpaRepository, cacheManager, cleanUp) : CoreApiContextTest()`. `setUp`·`tearDown`·`register`·`iconUrl`·`clearCache` 는 `IconAndBadgeImageUrlTest` 와 같게 쓴다.
    - `명성과 경쟁전 값을 옮기고 등급의 아이콘 주소를 싣는다`: `register(PLAYER_ICON, 28000402L)`, 플레이어 `#AAA1` 을 fame 66242, `"SOLAR FAME II"`, 시즌 51, 현재 `(20, "MASTERS II")`·9250, 시즌 최고 `(21, "MASTERS III")`·9512, 역대 `(22, "PRO")`·11979 로 저장. `find` 결과가 `fame=66242`, `fameTierName="SOLAR FAME II"`, `fameTier=SOLAR`, `fameTierLevel=2`, `fameTierImageUrl=iconUrl(28000402L)`, `rankedSeasonId=51`, `MASTERS_2`/9250, `MASTERS_3`/9512, `PRO`/11979.
    - `랭크 값 0 은 null 이고 브론즈 I 은 그대로다`: 현재 `(0, "")`·0, 시즌 최고 `(1, "BRONZE I")`·0, 역대 `(23, "NEW RANK")`·12000 → `rankedRank=null`, `highestSeasonRankedRank=BRONZE_1`, `highestAllTimeRankedRank=PRO`.
    - `그림이 등록되지 않은 등급은 주소가 null 이다`: 등록 없이 `"SOLAR FAME II"` → `fameTier=SOLAR`, `fameTierLevel=2`, `fameTierImageUrl=null`.
    - `빈 이름과 모르는 이름은 등급이 null 이고 원문은 그대로다`: `""` → 셋 다 `null`, `fameTierName=""`. `"COSMIC FAME I"`(fame 400000) → 셋 다 `null`, `fameTierName="COSMIC FAME I"`, `fame=400000`.
    - `검색 결과도 같은 값을 싣는다`: 위 첫 플레이어를 `searchByName("alpha", OffsetLimit(0, 10))` 로 찾아 `fameTier=SOLAR`, `rankedRank=MASTERS_2`.
  - `PlayerRankedFameResponseTest`: `PlayerResponse.of(player)` 가 12개 값을 그대로 옮기고, `null` 인 `fameTier`·`fameTierLevel`·`fameTierImageUrl`·랭크 셋도 `null` 로 옮긴다. `player(...)` 도우미는 이 파일 안에 둔다.
- [ ] **Step 2: 실패를 확인한다** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*PlayerRankedFame*"` → 컴파일 실패.
- [ ] **Step 3: 구현한다**
  - `PlayerRepository.toPlayer` 에서 `FameTier.parse(entity.fameTierName)` 을 한 번 부르고, 주소는 `iconImageUrls[BrawlStarsId(parsed.tier.iconBrawlStarsId)]`.
  - 랭크는 `PlayerRepository` 의 private `toRankedRank(rank: PlayerEntityRankedRank): RankedRank?` — `rank.value == 0` 이면 `null`, 아니면 `RankedRank.of(rank.value)`. KDoc 에 "0 은 받지 못한 값이다. 브론즈 I·엘로 0 은 실제 기록이다(스펙 2.2-b)"를 남긴다.
  - `PlayerResponse.of` 가 12개를 옮긴다. `IconAndBadgeImageUrlResponseTest.player()` 에 새 인자를 채운다(0, `""`, `null`).
- [ ] **Step 4: 통과를 확인한다** — 같은 명령 → PASS. 이어서 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test` 전체 PASS, `ktlintFormat` → `ktlintCheck` 통과.
- [ ] **Step 5: 커밋한다** — `feat(core-api): 플레이어 응답에 명성과 경쟁전 값을 싣는다`

### Task 3: 프론트가 새 필드를 받아 `ranked`·`fame` 으로 바꾸고 한국어 이름 표를 둔다

**Files:**
- Modify: `imstargg-frontend/src/api/types.ts`
- Modify: `imstargg-frontend/src/domain/player/types.ts`
- Modify: `imstargg-frontend/src/domain/player/mappers.ts` (`toPlayer`)
- Modify: `imstargg-frontend/src/domain/battle/rankedRankLabels.ts`
- Create: `imstargg-frontend/src/domain/player/fameTierLabels.ts`
- Modify: `imstargg-frontend/tests/components/PlayerHero.test.tsx` (픽스처 `player` 에 `ranked: null, fame: null` 만 더해 타입 검사를 통과시킨다)
- Test: `imstargg-frontend/tests/unit/domain/player/mappers.test.ts`, `tests/unit/domain/battle/rankedRankLabels.test.ts`, `tests/unit/domain/player/fameTierLabels.test.ts`

**Interfaces:**
- Produces:

```ts
// api/types.ts
export type FameTier = "GLOBAL" | "LUNAR" | "MARTIAN" | "SATURNIAN" | "SOLAR" | "METEORIC" | "ALIEN" | "STARR_FORCE";
// PlayerResponse 에 totalPrestigeLevel 다음으로 추가 (모두 선택)
fame?: number; fameTierName?: string; fameTier?: FameTier | null; fameTierLevel?: number | null;
fameTierImageUrl?: string | null; rankedSeasonId?: number; rankedRank?: RankedRank | null; rankedElo?: number;
highestSeasonRankedRank?: RankedRank | null; highestSeasonRankedElo?: number;
highestAllTimeRankedRank?: RankedRank | null; highestAllTimeRankedElo?: number;

// domain/player/types.ts
export interface RankedRankElo { rank: RankedRank | null; elo: number }
export interface PlayerRanked { seasonId: number; current: RankedRankElo; highestSeason: RankedRankElo; highestAllTime: RankedRankElo }
export interface PlayerFame { fame: number; tierName: string; tier: FameTier | null; tierLevel: number | null; tierImageUrl: string | null }
// Player 에 추가
ranked: PlayerRanked | null;
fame: PlayerFame | null;

// domain/battle/rankedRankLabels.ts
export function rankedRankLabel(rank: RankedRank): string;
// domain/player/fameTierLabels.ts
export function fameTierLabel(tier: FameTier, level: number): string | null;
```

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `mappers.test.ts` 의 `toPlayer`:
    - `새 필드가 없으면 ranked 와 fame 이 null 이다`: 기존 `dto` → `ranked` `null`, `fame` `null`.
    - `명성 원문 이름이 빈 문자열이면 ranked 와 fame 이 null 이다`: 새 필드를 모두 채우고 `fameTierName: ""` → 둘 다 `null`.
    - `새 필드를 ranked 와 fame 으로 옮긴다`: fame 66242, `"SOLAR FAME II"`, `"SOLAR"`, 2, `"https://cdn.test/player/icon/28000402.png"`, 시즌 51, `MASTERS_2`/9250, `MASTERS_3`/9512, `PRO`/11979 → `toEqual({ seasonId: 51, current: { rank: "MASTERS_2", elo: 9250 }, highestSeason: {...}, highestAllTime: {...} })` 와 `toEqual({ fame: 66242, tierName: "SOLAR FAME II", tier: "SOLAR", tierLevel: 2, tierImageUrl: "https://cdn.test/player/icon/28000402.png" })`.
    - `null 랭크와 모르는 등급은 null 로 옮긴다`: `rankedRank: null`, `fameTier: null`, `fameTierLevel: null`, `fameTierImageUrl: null`, `fameTierName: "COSMIC FAME I"` → `ranked.current.rank` `null`, `fame.tier` `null`, `fame.tierName` `"COSMIC FAME I"`.
  - `rankedRankLabels.test.ts` 의 `rankedRankLabel`: `it.each` 로 22개 전부. 브론즈/실버/골드/다이아몬드/신화/전설/마스터 + ` I`·` II`·` III`, `PRO` 는 `"프로"`. `SILVER_3` 은 `"실버 III"`.
  - `fameTierLabels.test.ts`: `it.each` 로 8개 등급 × 레벨 1 (`글로벌 명성 I`, `달 명성 I`, `화성 명성 I`, `토성 명성 I`, `태양 명성 I`, `유성 명성 I`, `외계 명성 I`, `스타 포스 명성 I`), `fameTierLabel("SOLAR", 2) === "태양 명성 II"`, `fameTierLabel("STARR_FORCE", 3) === "스타 포스 명성 III"`, 모르는 등급 `fameTierLabel("COSMIC" as FameTier, 1)` 과 레벨 0·4 는 `null`.
- [ ] **Step 2: 실패를 확인한다** — `cd imstargg-frontend && pnpm test:run tests/unit/domain` → 실패(함수 없음·필드 없음).
- [ ] **Step 3: 구현한다**
  - `toPlayer`: `dto.fameTierName` 이 `undefined` 이거나 `""` 이면 `fame` 과 `ranked` 둘 다 `null`. `dto.rankedSeasonId` 가 `undefined` 이면 `ranked` 만 `null`. 그 밖은 `?? null`(nullable)·`?? 0`(숫자)으로 옮긴다.
  - `rankedRankLabel`: 기존 `rankedRankBase`·`rankedRankSegmentNumber` 를 써서 `"{기본 이름} {I|II|III}"`. 기본 이름 표 `BRONZE 브론즈, SILVER 실버, GOLD 골드, DIAMOND 다이아몬드, MYTHIC 신화, LEGENDARY 전설, MASTERS 마스터, PRO 프로`.
  - `fameTierLabel`: 표 `GLOBAL 글로벌 명성, LUNAR 달 명성, MARTIAN 화성 명성, SATURNIAN 토성 명성, SOLAR 태양 명성, METEORIC 유성 명성, ALIEN 외계 명성, STARR_FORCE 스타 포스 명성` 과 레벨 `1 I, 2 II, 3 III`. 둘 중 하나라도 없으면 `null`.
- [ ] **Step 4: 통과를 확인한다** — `pnpm test:run`, `pnpm typecheck`, `pnpm lint` 모두 통과.
- [ ] **Step 5: 커밋한다** — `feat(frontend): 플레이어의 경쟁전·명성 값과 한국어 이름 표를 더한다`

### Task 4: 프로필 맨 위 카드에 경쟁전·명성 칸을 그린다

**Files:**
- Create: `imstargg-frontend/app/players/[tag]/_components/PlayerRankedRankElo.tsx`
- Create: `imstargg-frontend/app/players/[tag]/_components/PlayerFameTier.tsx`
- Modify: `imstargg-frontend/app/players/[tag]/_components/PlayerHero.tsx`
- Test: `imstargg-frontend/tests/components/PlayerHero.test.tsx`

**Interfaces:**
- Consumes: Task 3 의 `PlayerRanked`, `RankedRankElo`, `PlayerFame`, `rankedRankLabel`, `fameTierLabel`. 기존 `RankedRankIcon`, `formatNumber`.
- Produces:

```tsx
export function PlayerRankedRankElo(props: { value: RankedRankElo; highestSeason?: RankedRankElo }): JSX.Element;
export function PlayerFameTier(props: { fame: PlayerFame }): JSX.Element;
```

- [ ] **Step 1: 실패하는 테스트를 쓴다** (`PlayerHero.test.tsx`, 기존 `player` 는 `ranked: null, fame: null`. 아래 `ranked`·`fame` 픽스처를 파일 안에 둔다: 시즌 51, 현재 `MASTERS_2`/9250, 시즌 최고 `MASTERS_3`/9512, 역대 `PRO`/11979, 명성 `SOLAR`/2/66242/그림 주소 있음)
  - `새 값이 없으면 네 칸만 그린다`: `container.querySelectorAll("dt")` 의 글자가 정확히 `["트로피", "최고 트로피", "3v3 승", "쇼다운 승"]`.
  - `칸 순서는 역대 최고, 시즌, 트로피, 최고 트로피, 명성, 3v3 승, 쇼다운 승이다`: 글자가 `["경쟁전 역대 최고", "경쟁전 시즌 51", "트로피", "최고 트로피", "명성", "3v3 승", "쇼다운 승"]`.
  - `시즌 id 가 0 이면 경쟁전 이번 시즌이다`.
  - `랭크와 엘로를 보인다`: `"프로"`, `"11,979"`, `"마스터 II"`, `"9,250"`.
  - `시즌 최고가 현재와 다르면 아래 줄에 보이고 같으면 숨긴다`: 다르면 `"시즌 최고 마스터 III 9,512"`, 현재와 같은 값이면 `queryByText(/시즌 최고/)` 없음.
  - `엘로만 달라도 시즌 최고 줄을 보인다`: 시즌 최고 `MASTERS_2`/9300 → `"시즌 최고 마스터 II 9,300"`.
  - `랭크가 null 이면 기록 없음이다`: 역대·현재·시즌 최고 모두 `null` → `"기록 없음"` 두 개, 시즌 최고 줄 없음.
  - `현재가 null 이고 시즌 최고가 있으면 기록 없음과 시즌 최고 줄을 함께 보인다`.
  - `명성을 그림과 한국어 등급 이름과 점수로 보인다`: `"태양 명성 II"`, `"66,242"`, `container.querySelector('img[src="https://cdn.test/player/icon/28000402.png"]')` 있음.
  - `명성 점수가 0 이면 아직 명성 없음이다`: `GLOBAL`/1/0 → `"아직 명성 없음"`, `"글로벌 명성 I"` 없음, 그 그림 없음.
  - `그림 주소가 없으면 이름과 점수만 보인다`.
  - `등급을 모르면 원문 이름을 보인다`: `tier: null, tierLevel: null, tierImageUrl: null, tierName: "COSMIC FAME I", fame: 400000` → `"COSMIC FAME I"`, `"400,000"`. 프론트가 모르는 값 `tier: "COSMIC" as FameTier, tierLevel: 1` 도 같은 결과.
- [ ] **Step 2: 실패를 확인한다** — `pnpm test:run tests/components/PlayerHero.test.tsx` → 실패.
- [ ] **Step 3: 구현한다**
  - `PlayerHero`: `player.ranked` 가 있으면 `StatCell` 두 개(제목은 Global Constraints 문구, 시즌 칸에만 `highestSeason` 을 넘긴다)를 트로피 앞에, `player.fame` 이 있으면 `StatCell` 하나를 최고 트로피 뒤에 둔다. 격자 `grid-cols-2 sm:grid-cols-4` 는 그대로.
  - `PlayerRankedRankElo`: 랭크가 있으면 `RankedRankIcon`(20) + `rankedRankLabel` 한 줄, 그 아래 엘로(`STAT_NUM_CLASS` 와 같은 숫자 모양). 없으면 `기록 없음`(`#8A90A0`). 시즌 최고 줄은 `highestSeason.rank !== null` 이고 현재와 랭크나 엘로가 다를 때만, 작은 글씨(`text-xs`, `#5C6271`)로 한 요소 안에 `시즌 최고 {이름} {엘로}`.
  - `PlayerFameTier`: `fame === 0` 이면 `아직 명성 없음`(`#8A90A0`). 아니면 그림(`next/image`, `unoptimized`, `alt=""`, 22px, 주소가 있을 때만) + `fameTierLabel(tier, tierLevel) ?? tierName` 한 줄, 그 아래 점수.
- [ ] **Step 4: 통과를 확인한다** — `pnpm test:run`, `pnpm typecheck`, `pnpm lint` 모두 통과.
- [ ] **Step 5: 커밋한다** — `feat(frontend): 프로필 맨 위 카드에 경쟁전과 명성 칸을 더한다`

### Task 5: 브롤러 카드의 프레스티지 배지가 프레스티지 레벨을 보인다

**Files:**
- Modify: `imstargg-frontend/src/components/primitives/PrestigeBadge.tsx`
- Modify: `imstargg-frontend/app/players/[tag]/_components/PlayerBrawlerCard.tsx:37`
- Test: `imstargg-frontend/tests/unit/components/primitives/PrestigeBadge.test.tsx`

**Interfaces:**
- Produces: `PrestigeBadge({ prestigeLevel, trophies, size = 18 }: { prestigeLevel: number; trophies: number; size?: number })`. 호출부는 `<PrestigeBadge prestigeLevel={pb.prestigeLevel} trophies={pb.trophies} size={18} />`.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (기존 `it.each` 를 바꾼다)
  - 레벨 0: 트로피 0·249 → wood, 250 → bronze, 500 → silver, 750 → gold, 숫자 없음.
  - 레벨 0·트로피 1200(맞지 않는 값) → gold, 숫자 없음.
  - 레벨 1 → `prestige_1` + `"1"`, 레벨 2 → `prestige_2` + `"2"`, 레벨 3 → `prestige_3` + `"3"`.
  - 레벨 4 → `prestige_3` + `"4"`, 레벨 12 → `prestige_3` + `"12"`. 이때 트로피는 레벨과 어긋난 값(예: 0)을 줘서 그림이 레벨로 정해지는지 본다.
- [ ] **Step 2: 실패를 확인한다** — `pnpm test:run tests/unit/components/primitives/PrestigeBadge.test.tsx` → 실패.
- [ ] **Step 3: 구현한다** — 레벨 1 이상은 `prestige_{min(레벨, 3)}` 그림에 레벨 숫자. 레벨 0 은 지금의 트로피 단계(750/500/250/0). 숫자가 두 자리 이상이면 글자 크기를 `size * 0.42` 로, 한 자리는 지금처럼 `size * 0.55`.
- [ ] **Step 4: 통과를 확인한다** — `pnpm test:run`, `pnpm typecheck`, `pnpm lint` 모두 통과.
- [ ] **Step 5: 커밋한다** — `fix(frontend): 브롤러 카드의 프레스티지 배지가 프레스티지 레벨을 보인다`

### Task 6: 마무리 (컨트롤러가 한다)

- [ ] 백엔드 전체 `env -u SPRING_PROFILES_ACTIVE ./gradlew check`, 프론트 `pnpm typecheck && pnpm lint && pnpm test:run` 통과.
- [ ] `superglossary:check` 로 바뀐 코드를 사전과 대조한다(계획의 이름은 2026-11-23 에 대조해 이상 없음).
- [ ] 로컬에서 프로필을 띄워 넓은 화면·좁은 화면에서 칸이 겹치지 않는지 본다(스펙 8장). 명성·경쟁전 값이 있는 플레이어, 명성 원문 이름이 빈 플레이어, 명성 아이콘 그림 주소가 있는 응답을 준비한다.
- [ ] release-management 스킬로 버전을 올린다. `core-enum`·`db-core` 를 건드려 감지 규칙상 `core-api`·`core-batch`·`core-worker` 가 함께 올라간다(스펙 7장의 "core-api minor" 보다 넓다). `core-api`·프론트는 minor, `core-batch`·`core-worker` 는 실행 동작이 바뀌지 않아 patch 로 정했다("의심스러우면 작은 쪽"). 배포와 확인도 백엔드 이미지 셋이다.
