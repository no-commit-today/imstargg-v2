# 해소 4번: 갱신 묶음 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 고정 목록의 §7-1·§7-2·§7-3·§7-5·§7-6·§7-7·§7-8 과 쓰기 한 줄을 코드를 고쳐 풀고 목록에서 지운다(도메인 사이 15 → 2, 소스 규칙 41 → 33, 쓰기 1 → 0). 갱신의 동작은 바꾸지 않는다(설계의 판정 1·2 는 예외).

**Architecture:** core-api 의 갱신은 renewal implement 의 `BrawlStarsRequester` 로 brawlstars 의 Service 셋(삭제 여부 둘, 점검)을 부른다. 워커는 공식 API 호출을 brawlstars implement 셋(`PlayerSyncer`·`ClubSyncer`·`BattleLogReader`)에 모으고, brawlstars application 에 동기화·점검·수집 제출 Service 를 연다. 워커 renewal 은 implement 의 `BrawlStarsRequester`·`StatisticsRequester` 로 그 Service 와 새 statistics 의 캐시 삭제 Service 를 부르고, 결과(`PlayerSyncResult`·`ClubSyncResult`)로 갱신 상태를 정한다.

**Tech Stack:** Kotlin 2.3.21, Spring Boot 4.1.2, JUnit 5 · mockk · springmockk · AssertJ, Gradle 9.9.1, `architecture-test`(Modulith · Konsist · ArchUnit).

**Spec:** `docs/superpowers/specs/2026-12-09-resolution-renewal-design.md`(이 항목의 설계와 판정), 상위 `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §3, §5.2, §7, §9.2.

## Global Constraints

- 동작은 그대로다. 지킬 것은 설계의 "지켜야 할 동작"이고, 바뀌는 것은 판정 1(삭제 표시와 NOT_FOUND 전이가 두 트랜잭션)·판정 2(캐시 삭제 실패에도 COMPLETED) 둘뿐이다.
- 로그 문구는 옮겨도 그대로 둔다. 수집 제출 실패는 지금처럼 `log.error` 다.
- 새 컴포넌트와 Service, 요청자(`…Requester`)에는 `@Transactional` 을 달지 않는다. 공식 API 호출은 트랜잭션 밖에 있고, `PlayerUpdater`·`ClubUpdater` 의 재시도는 시도마다 새 트랜잭션을 연다.
- 워커의 Service 는 다른 Service 를 주입받지 않는다(`SERVICE_TO_SERVICE`). 새로고침·전투 축적 Service 는 implement 만 받는다.
- 고정 목록은 양쪽으로 대조된다. 위반이 사라지는 커밋에서 그 줄을 지운다. 운영 코드에 새 위반을 만들지 않는다.
- 테스트 클래스에 `@Tag("context")` 를 달지 않는다. 인자가 셋 이상인 호출은 이름 붙인 인자. 로그는 kotlin-logging(`private val log = KotlinLogging.logger {}`).
- 백엔드 검사는 `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`, 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. Gradle 은 한 번에 하나만 돌린다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 시각은 평일 09:00~18:00 KST 밖(걸리면 같은 날 07시대의 지난 시각, 미래 금지). amend·push 하지 않는다.

## Review Focus

1. 캐시 삭제는 새 전투가 있을 때만, 전투가 커밋된 뒤에 한다. 완료 전이의 성공과 묶지 않는다 → Task 3 의 갱신 테스트(삭제 시점에 다른 스레드에서 전투가 보인다, 완료 전이가 낙관락으로 실패해도 삭제는 했다).
2. 수집 제출은 완료 전이가 성공했을 때만, 새 전투가 없어도 한다(지금처럼) → Task 3.
3. 캐시 삭제·수집 제출이 실패해도 COMPLETED → Task 3.
4. 플레이어 404 → NOT_FOUND + DELETED, battlelog 만 404 → 전투 0건 COMPLETED, battlelog 429 → FAILED 이고 프로필 그대로 → Task 2·3.
5. battlelog 404 는 `BattleLogReader` 가 그대로 올린다(전투 축적이 수집 제외 표시에 쓴다). 전투를 만들지 못한 응답(`BattleBuilder` 예외)은 축적에서 같은 `[배틀 통계 축적] 처리 실패` 로그가 된다 → Task 4.

---

### Task 1: core-api — 갱신이 brawlstars 의 Service 로 묻는다 (§7-1)

**Files:**
- Modify: `core/core-api/src/main/kotlin/com/imstargg/api/brawlstars/application/PlayerService.kt`, `ClubService.kt`(각 `isDeleted(tag)`)
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/brawlstars/application/BrawlStarsApiMaintenanceService.kt`
- Create: `core/core-api/src/main/kotlin/com/imstargg/api/renewal/implement/BrawlStarsRequester.kt`
- Modify: `core/core-api/src/main/kotlin/com/imstargg/api/renewal/application/RenewalService.kt`
- Test: `PlayerServiceTest`·`ClubServiceTest` 에 `IsDeleted`, 새 `BrawlStarsApiMaintenanceServiceTest`. `RenewalServiceTest` 는 그대로 통과해야 한다.
- Modify: `ProductionPinnedViolations.kt`(§7-1 세 줄)

- [ ] 실패하는 테스트(새 Service 메서드) → 컴파일 실패 확인, 고정 목록 세 줄을 먼저 지우고 `:architecture-test:test` 실패 확인
- [ ] 구현 → `:core:core-api:test`, `:architecture-test:test` 통과
- [ ] 커밋 `refactor(core-api): 갱신이 삭제 여부와 점검을 brawlstars 의 Service 로 묻는다`

### Task 2: core-worker — brawlstars 의 동기화 창구와 statistics 의 캐시 삭제를 더한다 (더하기만)

**Files (모두 새 파일, `core/core-worker/src/main/kotlin/com/imstargg/worker/` 아래):**
- `brawlstars/implement/player/PlayerSyncer.kt`(`sync(tag): List<Battle>`, `syncProfile(tag)`)
- `brawlstars/implement/club/ClubSyncer.kt`(`sync(tag)`)
- `brawlstars/implement/collection/BattleLogReader.kt`(`read(tag): List<Battle>`, 404 를 그대로 올린다)
- `brawlstars/domain/PlayerSyncResult.kt`, `ClubSyncResult.kt`(sealed interface)
- `brawlstars/application/player/PlayerSyncService.kt`, `application/club/ClubSyncService.kt`, `application/maintenance/BrawlStarsApiMaintenanceService.kt`, `application/collection/CollectionBattleService.kt`(`submit`)
- `statistics/implement/PlayerBrawlerStatsCache.kt`, `statistics/application/PlayerBrawlerStatsService.kt`(`evict(tag)`)
- Test: 위 implement·application 마다 테스트(공식 API 클라이언트와 Redis 캐시 저장소는 mockk, DB 는 실 DB)

`PlayerUpdater` 는 건드리지 않는다(캐시 삭제는 Task 3 에서 갱신으로 옮긴다).

- [ ] 실패하는 테스트 → 컴파일 실패 확인
- [ ] 구현 → `:core:core-worker:test --tests` 대상, `:architecture-test:test` 통과(새 패키지가 새 위반을 내지 않는다)
- [ ] 커밋 `refactor(core-worker): brawlstars 의 동기화 창구와 statistics 의 캐시 삭제를 연다`

### Task 3: core-worker — 갱신 실행이 요청자로 맡긴다 (§7-2, §7-3, §7-5, §7-6, §7-7)

**Files:**
- Create: `worker/renewal/implement/BrawlStarsRequester.kt`, `StatisticsRequester.kt`
- Modify: `worker/renewal/application/player/PlayerRenewalService.kt`, `club/ClubRenewalService.kt`, `worker/renewal/implement/RenewalProcessor.kt`(`notFound` 의 람다를 뺀다)
- Modify: `worker/brawlstars/implement/player/PlayerUpdater.kt`(캐시 삭제를 뺀다)
- Test: `PlayerRenewalServiceTest`(캐시 삭제 시점·실패, 수집 제출 실패·낙관락 충돌, 제출 호출 확인), `ClubRenewalServiceTest`(성공), `PlayerUpdaterCacheEvictionTest` 는 지운다(동작은 갱신 테스트로 옮긴다)
- Modify: `ProductionPinnedViolations.kt`(§7-2 여덟, §7-5, §7-7 / §7-3 셋, §7-6 / 쓰기 한 줄)

- [ ] 실패하는 테스트(캐시 삭제 실패에도 COMPLETED 는 지금 코드에서 FAILED) 확인, 고정 목록을 먼저 지우고 `:architecture-test:test` 실패 확인
- [ ] 구현 → `:core:core-worker:test`, `:architecture-test:test` 통과
- [ ] 커밋 `refactor(core-worker): 갱신 실행이 brawlstars·statistics 에 요청자로 맡긴다`

### Task 4: core-worker — 새로고침과 전투 축적이 implement 로 공식 API 를 부른다 (§7-8)

**Files:**
- Modify: `worker/brawlstars/application/player/PlayerRefreshService.kt`(`PlayerSyncer.syncProfile`), `application/collection/CollectionBattleAccumulationService.kt`(`BattleLogReader.read`)
- Test: `PlayerRefreshServiceTest`·`CollectionBattleAccumulationServiceTest` 는 그대로 통과해야 한다. 축적에 전투를 못 만드는 응답 하나가 같은 처리 실패 로그를 남기고 나머지를 계속 집계하는 테스트를 더한다.
- Modify: `ProductionPinnedViolations.kt`(§7-8 네 줄)

- [ ] 고정 목록 네 줄을 먼저 지우고 `:architecture-test:test` 실패 확인
- [ ] 구현 → `:core:core-worker:test`, `:architecture-test:test` 통과
- [ ] 커밋 `refactor(core-worker): 새로고침과 전투 축적이 brawlstars implement 로 공식 API 를 부른다`

### Task 5: 문서·버전·전체 확인

- `architecture-test/README.md` 의 표(15 → 2, 41 → 33, 1 → 0), 상위 스펙 §7 의 일곱 행과 §9.2 의 4번 줄에 `해소(2026-12-09, [해소 4번](2026-12-09-resolution-renewal-design.md))`
- `python3 .claude/skills/release-management/scripts/bump_version.py core-api patch`, `… core-worker patch`
- `./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test`(기준선 api 298, admin 98, worker 128, batch 508, architecture-test 49)
- [ ] 커밋 `docs(architecture): 해소 4번으로 고정 목록이 줄어든 것을 반영하고 버전을 올린다`
