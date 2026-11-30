# 등급 하한 200 과 트로피 1500+·2500+ 구간 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 통계 티어 구간에 트로피 1500+·2500+ 를 더하고, 등급을 매기는 전투 수 하한을 300 에서 200 으로 내린다.

**Architecture:** 구간은 `StatsTierRange` 에 값 둘을 더하면 집계·쓰기·재집계·조회가 그대로 따라온다(모두 `resolveAll` 과 `entries` 로 돈다). 등급 하한은 core-api 의 상수 하나이고 응답 캐시 키를 올린다. 화면 변경은 재집계 뒤에 나가야 해서 다른 브랜치에 둔다.

**Tech Stack:** Kotlin · Spring Boot 4 · Spring Batch 6 (imstargg-backend), Next.js · TypeScript · Vitest (imstargg-frontend)

**Spec:** `docs/superpowers/specs/2026-11-29-stats-grade-floor-trophy-ranges-design.md`

## Global Constraints

- 구간 값의 이름과 순서: `TROPHY_1000_PLUS, TROPHY_1500_PLUS, TROPHY_2000_PLUS, TROPHY_2500_PLUS, TROPHY_3000_PLUS, RANKED_MYTHIC_PLUS, RANKED_LEGENDARY_PLUS, RANKED_MASTERS_PLUS`.
- 등급 하한은 200 이다. `SHRINKAGE_BATTLE_COUNT`(300)와 `ComboStatsPolicy` 는 바꾸지 않는다.
- `BrawlerTrophyRange`(보유율 통계)와 그 화면(`TrophyRangeSelector`)은 손대지 않는다.
- 수집 하한 `MIN_TROPHY`(1000), 경쟁전 구간, 점수 산식, 등급 경계(60/55/45/40)는 그대로다.
- 스키마 변경과 마이그레이션은 없다.
- 화면의 라벨은 "트로피 1,500+", "트로피 2,500+" 다. 설명 문장을 더하지 않는다. 기본 구간은 `TROPHY_1000_PLUS` 그대로다.
- Task 1·2 는 브랜치 `feature/stats-trophy-ranges`, Task 3 은 `origin/develop` 에서 새로 딴 `feature/stats-trophy-ranges-frontend` 에 커밋한다. Task 3 의 브랜치에 백엔드 변경을 넣지 않는다.
- 백엔드 검사는 `imstargg-backend/` 에서 `env -u SPRING_PROFILES_ACTIVE ./gradlew …` 로 돌린다. 한 워크트리에서 Gradle 을 둘 이상 동시에 돌리지 않는다. 커밋 앞에 `ktlintFormat` 다음 `ktlintCheck` 를 돌린다.
- 테스트의 기대값은 새 규칙에서 따라 나오는 값으로만 고친다. 단정을 지우거나 느슨하게 하지 않는다.
- 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다.
- 커밋 메시지는 한국어이고 다음 줄로 끝난다: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- 푸시와 PR 은 하지 않는다. 운영 DB 와 운영 잡에 손대지 않는다.

## Review Focus

- **경계의 전투**: 트로피가 정확히 1500·2500 인 슬롯은 그 구간에 든다. 1499·2499 는 들지 않는다 → Task 1 의 `StatsTierRangeTest`.
- **경쟁전 값의 누출**: 경쟁전 전투의 단계 값은 어느 트로피 구간에도 들지 않는다 → Task 1 의 `StatsTierRangeTest`.
- **하한 경계와 중앙값**: 199 판은 등급이 없고 200 판은 있다. 인기 가산의 중앙값은 200 판 이상인 브롤러로만 낸다 → Task 2 의 `BrawlerTierScoreTest`.
- **옛 캐시**: 배포 직후 옛 등급이 캐시에서 나오지 않는다 → Task 2 의 `StatisticsCacheKeyTest`.
- **줄이 없는 (패치, 구간)**: 응답이 비어도 준비 안내가 아니라 빈 목록 문구가 보인다 → Task 3 의 패널 테스트.

---

### Task 1: 트로피 1500+·2500+ 구간 (core-enum, 집계 테스트, 문서)

**Files:**
- Modify: `imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums/StatsTierRange.kt`
- Test: `imstargg-backend/core/core-enum/src/test/kotlin/com/imstargg/core/enums/StatsTierRangeTest.kt`
- Modify (기대값): 새 구간 때문에 실패하는 백엔드 테스트(주로 `core/core-batch/src/test/.../domain/statistics/patch/*AggregatorTest.kt`)
- Modify: `imstargg-backend/docs/stats-battle-data-strategy.md:188`, `docs/superpowers/specs/2026-11-13-patch-based-statistics-design.md`(끝에 15장), `docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md`(8장)

**Interfaces:**
- Produces: `StatsTierRange.TROPHY_1500_PLUS`, `StatsTierRange.TROPHY_2500_PLUS`. `resolveAll(battleType, tierValue)` 의 시그니처는 그대로다.

- [ ] **Step 1: `StatsTierRangeTest` 의 일반 전투 테스트를 새 규칙으로 쓴다**

`containsExactly` 로 순서까지 본다.

| 트로피 | 결과 |
|---|---|
| 999 | 빈 리스트 |
| 1000, 1499 | `TROPHY_1000_PLUS` |
| 1500, 1999 | `TROPHY_1000_PLUS`, `TROPHY_1500_PLUS` |
| 2000, 2499 | 위 + `TROPHY_2000_PLUS` |
| 2500, 2999 | 위 + `TROPHY_2500_PLUS` |
| 3000 | 트로피 구간 다섯 |

기존 `트로피 1500이면 TROPHY_1000_PLUS만 반환한다` 는 새 기대값으로 바꾼다. 경쟁전 테스트에 한 가지를 더한다: `BattleType.SOLO_RANKED` 와 `RankedRank.PRO.value` 의 결과에 `TROPHY_` 로 시작하는 값이 없다. `entries` 의 순서가 Global Constraints 의 순서와 같다는 테스트도 더한다.

- [ ] **Step 2: Run** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-enum:test --tests "*StatsTierRangeTest"` → 컴파일 실패(`TROPHY_1500_PLUS` 없음).

- [ ] **Step 3: `StatsTierRange` 에 두 값을 Global Constraints 의 순서로 넣고 `resolveAll` 의 트로피 분기에 1500·2500 을 더한다**

- [ ] **Step 4: Run** — 같은 명령 → PASS. 이어서 `env -u SPRING_PROFILES_ACTIVE ./gradlew test` 로 백엔드 전체를 돌려 실패하는 테스트를 모은다.

- [ ] **Step 5: 실패한 테스트의 기대값을 고친다**

트로피가 1500 이상인 슬롯의 기대 구간에 새 구간이 더해지는 것만 고친다. 고친 테스트마다 무엇을 왜 고쳤는지 보고서에 적는다. 새 구간 때문이 아닌 실패는 고치지 말고 보고한다. 집계기 테스트 하나에는, 트로피 2500 인 슬롯이 트로피 구간 넷에 한 줄씩 세어지는 것을 보는 테스트가 있어야 한다(이미 있는 테스트의 기대값이 그것을 보이면 더하지 않는다).

- [ ] **Step 6: 문서를 고친다**

- `imstargg-backend/docs/stats-battle-data-strategy.md:188`: "브롤러 111 × 티어 구간 8", 카운터·2인 97,680(111 × 110 × 8), 3인 약 532만(111 × 5,995 × 8).
- `docs/superpowers/specs/2026-11-13-patch-based-statistics-design.md` 의 끝(14장 뒤)에 `## 15. 2026-11-29 정정` 절을 더한다. 내용은 한 항목이다: 티어 구간이 6개에서 8개가 되어(트로피 1500+·2500+) 키 공간의 상한이 상대·2인 97,680, 3인 약 532만으로 바뀐다. 이 계획의 스펙 링크를 단다. 14장의 항목들과 같은 모양으로 쓰고, 본문과 14장의 옛 숫자는 고치지 않는다.
- `docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md` 8장의 첫 줄("티어 구간 추가 … 이 잡 다음의 작업이다") 끝에 스펙 링크를 단다.

- [ ] **Step 7: Run** — `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintFormat` 다음 `env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck test` → BUILD SUCCESSFUL.

- [ ] **Step 8: Commit** — `feat(core-enum): 통계 티어 구간에 트로피 1500+·2500+ 를 더한다`

---

### Task 2: 등급 하한 200 (core-api)

**Files:**
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/domain/statistics/BrawlerTierScore.kt`
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/statistics/BattleResultStatisticsRepositoryWithCache.kt:23`
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/domain/statistics/BrawlerTierScoreTest.kt`, `…/application/statistics/StatisticsCacheKeyTest.kt`
- Modify: `docs/superpowers/specs/2026-11-10-brawler-tier-score-design.md`(3.2)

**Interfaces:**
- Consumes: 없음(Task 1 과 독립이다).
- Produces: 응답의 모양은 그대로다. 등급이 붙는 조건만 바뀐다.

- [ ] **Step 1: `BrawlerTierScoreTest` 를 새 하한으로 쓴다**

하한을 다루는 테스트(이름에 300 이 있는 다섯 개와 그 안의 값)를 200 기준으로 바꾼다.

- `gradeOf(value = 70, battleCount = 199)` 는 null, `battleCount = 200` 은 `TierGrade.S`.
- `create` 에서 전투 수 199 인 브롤러는 점수는 있고 등급이 없다.
- 중앙값은 전투 수 200 이상인 브롤러만으로 낸다. 전투 수가 250 인 브롤러는 중앙값에 들어간다(옛 규칙에서는 빠졌다). 이것을 가산 값으로 보이는 테스트를 하나 둔다: 전투 수 250·1000·4000 인 세 브롤러의 중앙값은 1000 이라 전투 수 1000 인 브롤러의 가산이 0 이다(옛 규칙이면 중앙값이 2500 이다). 세 브롤러의 승률을 같게 두면 점수가 `50 + 가산` 이라 점수 50 으로 확인된다.
- 전투 수 200 이상인 브롤러가 없으면 가산은 모두 0 이다.

수축 판 수 300 에 기대는 테스트(점수 계산)는 건드리지 않는다.

- [ ] **Step 2: Run** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*BrawlerTierScoreTest"` → 새 기대값에서 FAIL.

- [ ] **Step 3: `GRADE_MIN_BATTLE_COUNT` 를 `200L` 로 바꾸고 주석을 고친다**

- "표본 하한 300 은 수축 승률이 … 중간이 되는 판수(`SHRINKAGE_BATTLE_COUNT`)다" 문장을 지우고, 하한 200 의 근거를 적는다: 2026-11-28 측정에서 200 ~ 299 판 대의 등급이 300 ~ 499 판 대와 비슷하게 안정적이었다. 하한과 수축 판 수는 이제 다른 값이다.
- "결정 이력"에 한 줄을 더한다: 2026-11-29 하한을 300 에서 200 으로 내렸다. 근거는 스펙(`docs/superpowers/specs/2026-11-29-stats-grade-floor-trophy-ranges-design.md`) 1장.
- 주석의 다른 곳에 남은 "300" 이 하한을 뜻하면 고친다. 수축 판 수를 뜻하면 둔다.

- [ ] **Step 4: 캐시 키를 올린다** — `'v5:brawlerResultStats:'` → `'v6:brawlerResultStats:'`. `StatisticsCacheKeyTest` 의 기대 문자열도 같이 고친다. 다른 키는 건드리지 않는다.

- [ ] **Step 5: 티어 점수 설계 3.2 를 고친다**

`docs/superpowers/specs/2026-11-10-brawler-tier-score-design.md` 3.2 의 표와 글머리표에서 하한을 200 으로 고치고("n < 200", "전투수 열이 200 미만"), "표본 하한은 수축 강도와 같은 300 이다 …" 줄을 "표본 하한은 200 이다(2026-11-29 개정, 스펙 링크). 수축 강도 300 과는 다른 값이다. n 이 200 이면 수축 승률에서 자기 승률의 몫이 40% 다." 로 바꾼다. 부록 C2 의 분석 숫자는 그때의 기록이라 고치지 않는다.

- [ ] **Step 6: Run** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test` → PASS. 하한 때문에 실패하는 다른 테스트가 있으면 Task 1 의 Step 5 와 같은 규칙으로 고치고 보고한다. 이어서 `ktlintFormat`, `ktlintCheck test`(백엔드 전체) → BUILD SUCCESSFUL.

- [ ] **Step 7: Commit** — `feat(core-api): 등급을 매기는 전투 수 하한을 200 으로 내린다`

---

### Task 3: 화면의 구간 선택 (imstargg-frontend, 다른 브랜치)

**Files:**
- Modify: `imstargg-frontend/src/domain/statistics/enums.ts`, `imstargg-frontend/src/api/types.ts:249`
- Test: `imstargg-frontend/tests/unit/domain/statistics/enums.test.ts`, `imstargg-frontend/tests/unit/components/statistics/StatsFilterSelector.test.tsx`, `imstargg-frontend/tests/components/BrawlerStatsPanel.test.tsx`, `imstargg-frontend/tests/components/EventStatsPanel.test.tsx`

**Interfaces:**
- Consumes: 백엔드의 구간 이름 `TROPHY_1500_PLUS`, `TROPHY_2500_PLUS`(문자열로만 맞춘다. 백엔드 코드가 이 브랜치에 있을 필요는 없다).

- [ ] **Step 1: 브랜치를 만든다** — `git switch -c feature/stats-trophy-ranges-frontend origin/develop --no-track`. 작업 트리가 깨끗한지 먼저 본다.

- [ ] **Step 2: 테스트를 쓴다(실패 확인)**

- `enums.test.ts`: `STATS_TIER_RANGES` 가 Global Constraints 의 순서와 같다. `parseTierRange("TROPHY_1500_PLUS")`, `parseTierRange("trophy_2500_plus")` 가 각각 그 값이다. `TIER_RANGE_LABELS` 의 두 라벨이 "트로피 1,500+", "트로피 2,500+" 다.
- `StatsFilterSelector.test.tsx`: 선택기를 열면 옵션이 여덟 개이고 순서가 라벨로 "트로피 1,000+, 트로피 1,500+, 트로피 2,000+, 트로피 2,500+, 트로피 3,000+, 신화+, 전설+, 마스터+" 다. "트로피 2,500+" 를 고르면 `onSelect` 가 `tier: "TROPHY_2500_PLUS"` 로 불린다.
- 패널 테스트 둘: 구간을 `TROPHY_2500_PLUS` 로 바꿨을 때 줄이 없는 응답(조합·상대는 `{ content: [] }`, 이벤트 통계는 그 파일의 빈 응답 모양)이 오면 준비 안내("통계를 준비하고 있습니다")가 아니라 빈 목록 문구가 보이고, 요청 주소에 `TROPHY_2500_PLUS` 가 실린다. 같은 것을 이미 보는 테스트가 있으면 구간만 새 값으로 하나 더한다.

Run: `pnpm test:run tests/unit/domain/statistics/enums.test.ts tests/unit/components/statistics/StatsFilterSelector.test.tsx` → FAIL. (`pnpm` 이 `env: node: No such file` 로 죽으면 `/opt/homebrew/bin/pnpm` 을 쓴다.)

- [ ] **Step 3: `enums.ts` 와 `types.ts` 를 고친다**

`STATS_TIER_RANGES`, `TIER_RANGE_LABELS`, `TIER_RANGE_ICONS`(두 값 모두 `/assets/icon_trophy.webp`)에 두 값을 더하고, `src/api/types.ts` 의 구간 유니온 타입에도 더한다. `BRAWLER_TROPHY_RANGES`·`TROPHY_RANGE_LABELS`·`DEFAULT_TIER_RANGE`·`LEGACY_TIER_RANGES` 는 그대로 둔다.

- [ ] **Step 4: Run** — `pnpm typecheck`, `pnpm lint`, `pnpm test:run` → 모두 통과. e2e(`test:e2e`)는 운영을 대상으로 돌아 실행하지 않는다.

- [ ] **Step 5: Commit** — `feat(frontend): 통계 구간 선택에 트로피 1,500+·2,500+ 를 더한다`
