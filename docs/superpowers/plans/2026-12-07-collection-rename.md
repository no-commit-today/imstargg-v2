# 수집 쪽 코드의 이름을 `Collection` 으로 바꾸기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** brawlstars 의 수집(수집 전투, 수집 대상 플레이어, 수집 유형)에 속한 코드가 statistics 의 이름(`Stats…`)으로 남아 있는 것을 `Collection…` 으로 바꾸고, db-core 의 수집 패키지를 `brawlstars.collection` 으로 옮긴다. 동작과 DB 는 바뀌지 않는다.

**Architecture:** 이름만 바꾸는 변경이다. 먼저 db-core 의 패키지를 옮기고(`package`·`import` 줄만), 이어서 묶음 셋을 하나씩 바꾼다. 수집 대상 플레이어와 수집 유형은 그 낱말이 든 식별자가 모두 수집의 것이라 낱말째 바꾼다. 수집 전투는 배치에 이름이 비슷한 통계의 전투 모델이 있어, 남기는 토큰을 정해 두고 나머지만 바꾼다. 코드 밖에서 기대는 이름(설정 키, 캐시 이름, 스레드 머리글, 관리자 API)은 그 이름이 속한 묶음의 태스크에서 함께 바꾼다.

**Tech Stack:** Kotlin 2.3.21 · Spring Boot 4.1.2 · JPA(Hibernate)·QueryDSL(KSP) · Spring Batch · Next.js(관리자 프런트엔드).

**Spec:** `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §9(바깥 이름 표), §9.1, §10, §14.1. 이 설계 문서는 develop 에 아직 없다. 설계 문서가 있는 브랜치 위에서 실행한다. 첫 준비 변경(`docs/superpowers/plans/2026-12-07-support-datetime-module.md`)이 끝난 뒤에 한다.

## Global Constraints

- 머리는 `Stats` → `Collection` 이다(2026-12-07 사용자 확정). 머리 뒤의 낱말(`EventMode`, `Sync`, `Aggregator`, `Accumulation` 등)은 그대로 둔다.
- 표기마다 같은 규칙이다. `StatsPlayer` → `CollectionPlayer`, `statsPlayer` → `collectionPlayer`, `STATS_EVENT_MODE` → `COLLECTION_EVENT_MODE`, `stats-battle` → `collection-battle`.
- DB 는 건드리지 않는다. 테이블·컬럼·인덱스 이름의 문자열(`"stats_rank_battle"`, `"uk_stats_player__…"`), 마이그레이션, `schema.sql`, `partition-manage.sql` 은 한 글자도 바꾸지 않는다.
- 잡 이름의 문자열 `"statsPlayerSyncJob"` 과 `imstargg-deploy` 의 값은 그대로 둔다(스펙 §9. 테이블 이름을 바꿀 때 함께 바꾼다).
- enum 의 상수 이름과 값, 자리(core-enum)는 그대로 둔다. 타입 이름만 바뀐다.
- 엔티티와 JSON 문서 클래스의 속성 이름은 바꾸지 않는다. 예외는 `statsBattleId` 하나다(Task 4). JSON 컬럼의 키와 Spring Data 의 메서드 이름이 속성 이름에 기댄다.
- core-api 의 경로와 요청·응답 필드는 바뀌지 않는다. 응답 클래스에서 바뀌는 것은 import 와 함수 인자의 이름·타입뿐이다. 바뀌는 API 는 관리자의 경로 하나와 응답 필드 하나다(Task 3).
- 값과 함께 저장되는 클래스 이름은 없다(2026-12-07 확인). 수집 유형의 캐시는 메모리 캐시이고, Redis 캐시와 SQS 메시지에는 세 묶음의 타입이 실리지 않는다. 캐시 키 버전은 올리지 않는다.
- 앱의 패키지는 옮기지 않는다(`worker.application.stats`, `batch.job.statistics.playersync`, api·admin 의 `…statistics`). 이동 단계의 일이다.
- 통계의 것은 바꾸지 않는다: `StatsType`·`statsType`(통계 유형), `StatsTierRange`, `StatsCheckpoint…`, `StatsBot…`, 전투 수치의 `Stats`(`…TeamPlayerEntityStats` 의 꼬리), 배치의 전투 모델과 조립기·Reader(Task 4 의 남기는 토큰).
- 주석·KDoc·로그의 한국어 문구('통계 전투' 등)는 이 변경에서 고치지 않는다. 주석이 식별자로 적은 옛 클래스 이름은 치환에 함께 바뀐다.
- 치환은 낱말 경계로 한다. macOS 의 `sed` 는 `\b` 를 모른다. `perl -pi -e 's/\bOLD\b/NEW/g'` 이나 IDE 의 이름 바꾸기를 쓴다. 파일 이름은 `git mv` 로 바꾼다.
- `docs/superdomain/DOMAIN.md` 와 `docs/superglossary/glossary.md` 는 구현자가 고치지 않는다(Task 5).
- 명령을 돌리는 자리는 태스크마다 머리에 적는다. Gradle 은 어느 태스크에서나 `imstargg-backend` 에서 돌린다.
- 백엔드 검사: `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다. 엔티티 이름을 바꾼 뒤의 첫 빌드는 `./gradlew :infrastructure:db-core:clean` 을 먼저 돌린다(옛 Q 클래스가 남지 않게).
- 커밋 메시지 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 넣는다. 커밋 시각은 평일 09~18시(KST) 밖이다. 이미 한 커밋을 amend 하지 않고, push 하지 않는다.

## Review Focus

1. **프로필마다 적힌 설정 키를 하나라도 놓침**: 코드의 키만 바뀌고 `application.yml` 의 `local` 프로필에 옛 키(`enabled: false`)가 남으면, 로컬에서 수집이 켜져 공식 API 를 실제로 부른다. 실패하지 않고 지나간다. → Task 3 Step 4, Task 4 Step 5 의 "옛 키 0줄".
2. **이름이 비슷한 통계의 식별자를 함께 바꿈**: `statsType`(통계 유형, 213곳)과 배치의 전투 모델(`StatsRankBattle` 등)이 수집의 이름과 한 글자 차이다. → Task 0 에서 수를 적어 두고 Task 6 에서 같은지 본다.
3. **DB 이름이나 매핑이 바뀜**: 테스트 DB 는 엔티티에서 스키마를 만들어서, 컬럼 이름이 바뀌어도 테스트는 통과한다. → Task 6 Step 2 의 "db-core 의 `stats_` 문자열 63개(42종)가 그대로".
4. **JSON 컬럼의 키가 바뀜**: 수집 전투의 팀 정보는 JSON 문서로 저장되고 키는 속성 이름이다. 속성 이름을 바꾸면 이미 저장된 전투를 읽지 못한다. → Task 4 Step 6 의 diff 확인.
5. **이름에 걸어 둔 알림이 조용히 멈춤**: 캐시 이름은 지표의 태그로, 스레드 머리글과 로거 이름은 로그로 나간다. 알림 규칙과 대시보드는 다른 저장소에 있다. → Task 0 의 사람 확인. 확인 전에는 Task 3·4 를 시작하지 않는다.

---

### Task 0: 시작 전 확인

**Files:** 없음.

- [ ] **Step 1: 사람에게 확인받는다.** 아래 이름을 쓰는 알림 규칙이나 대시보드가 있는지 실행을 맡긴 쪽에 묻는다. 답을 받기 전에는 Task 3 과 Task 4 를 시작하지 않는다(Task 1·2 는 해도 된다). 있다는 답이면 멈추고 알린다. 알림 규칙을 고치는 일과 배포 순서는 이 계획 밖이다.

| 이름 | 지금 | 바뀐 뒤 | 나가는 곳 |
|---|---|---|---|
| 캐시 이름 | `statsEventMode` | `collectionEventMode` | core-api 의 캐시 지표의 태그 |
| 스레드 머리글 | `stats-battle-` | `collection-battle-` | core-worker 의 로그 |
| 로거 이름 3개 | `…StatsBattleAccumulationService`, `…StatsEventModeSnapshot`, `…StatsEventModeReloadScheduler` | 머리가 `Collection` 으로 | core-worker 의 로그 |
| 저장소 밖에서 덮어쓰는 워커 설정 | `APP_SCHEDULE_STATS_BATTLE_…`, `APP_SCHEDULE_STATS_EVENT_MODE_RELOAD_…` 같은 환경 변수(시크릿, 배포 설정) | `…COLLECTION_BATTLE_…`, `…COLLECTION_EVENT_MODE_RELOAD_…` | 이 저장소의 배포 값에는 없다. 밖에 있으면 옛 키가 조용히 무시된다 |

- [ ] **Step 2: 남길 이름의 수를 적어 둔다.** `imstargg-backend` 에서 돌리고 출력을 저장소 밖에 보관한다. Task 6 에서 같은 명령의 출력과 견준다.

```bash
for t in StatsType statsType StatsBattle StatsRankBattle StatsResultBattle StatsBattleTeamPlayer \
         StatsBattleTeamPlayerBrawler StatsBattleTeamPlayerStats StatsBattleTeamPlayerModeStat \
         StatsBattleTeamPlayerBannedBrawler StatsBattleAssembler StatsBattleReader \
         StatsRankBattleReader StatsResultBattleReader; do
  printf '%s %s\n' "$t" "$(grep -rhoE "\b$t\b" --include='*.kt' --exclude-dir=build . | wc -l | tr -d ' ')"
done
grep -rhoE '"[a-z_]*stats_[a-z_]*"' infrastructure/db-core/src/main/kotlin | sort | uniq -c
```

2026-12-07 의 수는 `StatsType` 249, `statsType` 213, `StatsBattle` 36, `StatsRankBattle` 50, `StatsResultBattle` 101 이고, `stats_` 문자열은 63개(42종)다. `statsType` 은 Task 3 에서 관리자의 5곳(운영 2, 테스트 3)이 줄어 208 이 된다.

---

### Task 1: db-core 의 수집 패키지를 `brawlstars.collection` 으로 옮긴다

타입 이름은 바꾸지 않는다. 바뀌는 것은 파일의 자리와 `package`·`import` 줄이다. 명령은 `imstargg-backend` 에서 돌린다.

**Files** (`imstargg-backend/infrastructure/db-core/src` 아래):
- Move: `main/kotlin/com/imstargg/infrastructure/db/core/statistics/battle/` 전체(24개, `repository/` 8개 포함) → `main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection/`
- Move: `main/…/db/core/statistics/StatsEventModeEntity.kt` → `main/…/db/core/brawlstars/collection/`
- Move: `main/…/db/core/statistics/repository/StatsEventModeJpaRepository.kt` → `main/…/db/core/brawlstars/collection/repository/`
- Move: `test/kotlin/com/imstargg/infrastructure/db/core/statistics/battle/` 전체(4개) → `test/…/db/core/brawlstars/collection/`
- Modify: 옮긴 패키지를 import 하는 파일. 패키지 밖에서 수집 패키지를 import 하는 파일이 40개, 수집 유형의 엔티티·저장소를 import 하는 파일이 10개다

**Interfaces:**
- Produces: 패키지 `com.imstargg.infrastructure.db.core.brawlstars.collection` 과 `….brawlstars.collection.repository`. 타입 이름은 그대로다.

- [ ] **Step 1: 파일을 `git mv` 로 옮긴다.** 위 목록대로다. 옮긴 뒤 `statistics/battle` 폴더는 main 과 test 양쪽에 남지 않는다.

- [ ] **Step 2: `package` 줄과 `import` 줄을 바꾼다.** 백엔드의 `*.kt` 전체에서 문자열을 아래처럼 바꾼다(주석 속 전체 이름도 함께 바뀐다).

| 전 | 후 |
|---|---|
| `com.imstargg.infrastructure.db.core.statistics.battle` | `com.imstargg.infrastructure.db.core.brawlstars.collection` |
| `com.imstargg.infrastructure.db.core.statistics.StatsEventModeEntity` | `com.imstargg.infrastructure.db.core.brawlstars.collection.StatsEventModeEntity` |
| `com.imstargg.infrastructure.db.core.statistics.repository.StatsEventModeJpaRepository` | `com.imstargg.infrastructure.db.core.brawlstars.collection.repository.StatsEventModeJpaRepository` |
| `com.imstargg.infrastructure.db.core.statistics.QStatsEventModeEntity` | `com.imstargg.infrastructure.db.core.brawlstars.collection.QStatsEventModeEntity` |

옮긴 두 파일(`StatsEventModeEntity.kt`, `StatsEventModeJpaRepository.kt`)의 `package` 줄은 손으로 고친다. 같은 패키지라 import 없이 쓰던 곳은 컴파일 오류가 알려 주는 대로 import 를 더한다.

- [ ] **Step 3: 수를 확인한다.**

```bash
# 옛 패키지: 0
grep -rnE 'db\.core\.statistics\.battle|db\.core\.statistics\.(repository\.)?(Q)?StatsEventMode' --include='*.kt' --exclude-dir=build . | wc -l
# 옛 폴더 없음: 출력 없이 성공
test ! -e infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/statistics/battle
test ! -e infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/statistics/battle
# 새 패키지의 운영 파일: 26
find infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/collection -name '*.kt' | wc -l
```

- [ ] **Step 4: 빌드하고 테스트한다.** `./gradlew :infrastructure:db-core:clean` 뒤 `./gradlew ktlintFormat`, `./gradlew ktlintCheck`, `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL. `git diff -M --stat HEAD` 에서 옮긴 파일은 이름 변경으로 잡히고, 그 밖의 파일은 import 줄만 바뀌어 있어야 한다.

- [ ] **Step 5: 커밋한다.**

```bash
git add -A .
git commit -m "refactor(db-core): 수집 패키지를 brawlstars.collection 으로 옮긴다"
```

---

### Task 2: 수집 대상 플레이어의 이름을 바꾼다

`StatsPlayer`·`statsPlayer` 가 든 식별자는 모두 수집의 것이다. 낱말째 바꾼다. 명령은 `imstargg-backend` 에서 돌린다.

**Files** (`imstargg-backend` 아래, 파일 이름이 바뀌는 것):
- `infrastructure/db-core/src/main/…/brawlstars/collection/StatsPlayerEntity.kt` → `CollectionPlayerEntity.kt`
- `infrastructure/db-core/src/main/…/brawlstars/collection/repository/StatsPlayerJpaRepository.kt` → `CollectionPlayerJpaRepository.kt`
- `infrastructure/db-core/src/testFixtures/…/test/fixture/StatsPlayerEntityFixture.kt` → `CollectionPlayerEntityFixture.kt`
- `core/core-enum/src/main/…/enums/StatsPlayerStatus.kt` → `CollectionPlayerStatus.kt`
- `core/core-worker/src/main/…/worker/application/stats/StatsPlayerStatusUpdater.kt` → `CollectionPlayerStatusUpdater.kt`
- `core/core-batch/src/main/…/batch/job/statistics/playersync/StatsPlayerSyncJobConfig.kt` → `CollectionPlayerSyncJobConfig.kt`
- `core/core-batch/src/main/…/batch/job/statistics/playersync/StatsPlayerSyncJobItemWriter.kt` → `CollectionPlayerSyncJobItemWriter.kt`
- `core/core-batch/src/test/…/batch/job/statistics/playersync/StatsPlayerSyncJobItemWriterTest.kt` → `CollectionPlayerSyncJobItemWriterTest.kt`
- Modify: 위 이름을 쓰는 모든 `*.kt`

**Interfaces:**
- Produces: `CollectionPlayerEntity`, `CollectionPlayerJpaRepository`, `CollectionPlayerStatus`(상수 `ACTIVE`, `BATTLE_LOG_UNAVAILABLE` 그대로), `CollectionPlayerStatusUpdater`, `CollectionPlayerSyncJobConfig`, `CollectionPlayerSyncJobItemWriter`, 픽스처 함수 `aCollectionPlayerEntity`.
- 잡 구성의 상수: `JOB_NAME = "statsPlayerSyncJob"`(그대로), `DATE_PARAMETER_NAME = "collectionPlayerSyncJobDateJobParameter"`, `RANK_BATTLE_STEP_NAME = "collectionPlayerSyncFromRankBattleStep"`, `RESULT_BATTLE_STEP_NAME = "collectionPlayerSyncFromResultBattleStep"`. Reader 의 이름은 `"collectionPlayerSyncRankBattleReader"`, `"collectionPlayerSyncResultBattleReader"`.

- [ ] **Step 1: 파일 이름을 `git mv` 로 바꾼다.** 위 8개다.

- [ ] **Step 2: 백엔드의 `*.kt` 전체에서 `StatsPlayer` → `CollectionPlayer`, `statsPlayer` → `collectionPlayer` 로 바꾼다.** 문자열 안의 것도 함께 바뀐다(스텝·Reader·날짜 파라미터 빈의 이름).

- [ ] **Step 3: 잡 이름의 문자열을 되돌린다.** `CollectionPlayerSyncJobConfig` 의 `const val JOB_NAME` 값을 `"statsPlayerSyncJob"` 으로 둔다. 빈 메서드의 이름(`collectionPlayerSyncJob`)은 바뀐 채로 둔다. 잡과 빈의 이름은 `JOB_NAME` 이 정한다.

- [ ] **Step 4: 수를 확인한다.**

```bash
# 남는 것은 잡 이름 문자열 한 줄뿐: 1
grep -rnE '[sS]tatsPlayer' --include='*.kt' --exclude-dir=build . | wc -l
grep -rn 'const val JOB_NAME = "statsPlayerSyncJob"' --include='*.kt' --exclude-dir=build . | wc -l
# DB 이름은 그대로: 1 씩
grep -rn '"stats_player"' infrastructure/db-core/src/main/kotlin | wc -l
grep -rn '"stats_player_id"' infrastructure/db-core/src/main/kotlin | wc -l
```

- [ ] **Step 5: 빌드하고 테스트한다.** `./gradlew :infrastructure:db-core:clean` 뒤 `./gradlew ktlintFormat`, `./gradlew ktlintCheck`, `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.

- [ ] **Step 6: 커밋한다.**

```bash
git add -A .
git commit -m "refactor(backend): 수집 대상 플레이어의 이름을 Collection 으로 바꾼다"
```

---

### Task 3: 수집 유형의 이름과 그 바깥 이름을 바꾼다

`StatsEventMode`·`statsEventMode`·`STATS_EVENT_MODE` 가 든 식별자는 모두 수집의 것이다. 관리자 API 의 경로와 필드, 워커의 설정 키 하나, 캐시 이름이 이 묶음에 든다. Task 0 Step 1 의 답을 받은 뒤에 시작한다. `grep` 과 `git` 은 저장소 루트에서 돌린다.

**Files** (파일 이름이 바뀌는 것):
- `imstargg-backend/core/core-enum/src/main/…/enums/StatsEventModeType.kt`, `src/test/…/enums/StatsEventModeTypeTest.kt`
- `imstargg-backend/infrastructure/db-core/src/main/…/brawlstars/collection/StatsEventModeEntity.kt`, `…/collection/repository/StatsEventModeJpaRepository.kt`
- `imstargg-backend/core/core-api/src/main/…/application/statistics/StatsEventModeRepository.kt`, `StatsEventModeService.kt`, `…/domain/statistics/StatsEventModeTypes.kt`, `src/test/…/application/statistics/StatsEventModeRepositoryTest.kt`
- `imstargg-backend/core/core-admin/src/main/…/admin/application/statistics/StatsEventModeService.kt`, `…/controller/statistics/StatsEventModeController.kt`, `…/request/statistics/StatsEventModeTypeUpdateRequest.kt`, `src/test/…/admin/application/statistics/StatsEventModeServiceTest.kt`
- `imstargg-backend/core/core-worker/src/main/…/worker/application/stats/StatsEventModeSnapshot.kt`, `…/schedule/StatsEventModeReloadScheduler.kt`, `src/test/…/application/stats/StatsEventModeSnapshotTest.kt`, `src/test/…/schedule/StatsEventModeReloadSchedulerTest.kt`
- 모두 `StatsEventMode` 를 `CollectionEventMode` 로 바꾼 이름이 된다(16개)

**Files** (이름은 그대로이고 내용만):
- Modify: `imstargg-backend/core/core-admin/src/main/…/admin/response/BattleEventModeResponse.kt` (필드 `statsType`)
- Modify: `imstargg-backend/core/core-admin/src/main/…/admin/controller/BattleEventModeController.kt` (`copy(statsType = …)`)
- Modify: `imstargg-backend/core/core-admin/src/test/…/admin/controller/BattleEventModeControllerTest.kt` (경로 3곳, `jsonPath` 3곳)
- Modify: `imstargg-backend/core/core-api/src/main/…/config/CacheNames.kt`, `CacheConfig.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/resources/application.yml` (`stats-event-mode-reload:` 1곳)
- Modify: `imstargg-admin-frontend/lib/types.ts`, `lib/api.ts`, `app/event-modes/page.tsx`, `app/event-modes/[brawlStarsId]/edit/page.tsx`
- Modify: 위 이름을 쓰는 모든 `*.kt`

**Interfaces:**
- Produces: `CollectionEventModeType`(상수 넷과 `matches`, `RANK_LOBBY_START_DATE` 그대로), `CollectionEventModeEntity`, `CollectionEventModeJpaRepository`, api 의 `CollectionEventModeRepository`·`CollectionEventModeService`·`CollectionEventModeTypes`, admin 의 `CollectionEventModeService`·`CollectionEventModeController`·`CollectionEventModeTypeUpdateRequest`, worker 의 `CollectionEventModeSnapshot`·`CollectionEventModeReloadScheduler`.
- 바깥 이름: 캐시 `CacheNames.COLLECTION_EVENT_MODE = "collectionEventMode"`, 설정 키 `app.schedule.collection-event-mode-reload.*`, 관리자 API `PUT /event-modes/{brawlStarsId}/collection-type`, 응답 필드 `collectionType`.

- [ ] **Step 1: 실패하는 테스트로 관리자 API 의 새 이름을 고정한다.** `BattleEventModeControllerTest` 에서 `"/event-modes/20/stats-type"` 3곳을 `"/event-modes/20/collection-type"` 으로, `jsonPath("$[?(@.brawlStarsId==…)].statsType")` 3곳을 `.collectionType` 으로 바꾼다.

- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test --tests '*BattleEventModeControllerTest'` → 경로를 쓰는 테스트는 404, 필드를 보는 테스트는 값이 없어 FAIL.

- [ ] **Step 3: 파일 이름을 `git mv` 로 바꾸고, 백엔드의 `*.kt` 전체에서 낱말을 바꾼다.** `StatsEventMode` → `CollectionEventMode`, `statsEventMode` → `collectionEventMode`, `STATS_EVENT_MODE` → `COLLECTION_EVENT_MODE`. 캐시 이름의 문자열도 이 치환으로 `"collectionEventMode"` 가 된다.

- [ ] **Step 4: 설정 키를 바꾼다.** `CollectionEventModeReloadScheduler` 의 `app.schedule.stats-event-mode-reload` 3곳(`@ConditionalOnProperty` 의 `prefix`, `fixedDelayString`, `initialDelayString`)과 `core-worker` 의 `application.yml` 1곳을 `collection-event-mode-reload` 로 바꾼다. 확인: `grep -rn 'stats-event-mode' imstargg-backend --include='*.kt' --include='*.yml' --exclude-dir=build | wc -l` → 0.

- [ ] **Step 5: 관리자 API 의 경로와 필드를 바꾼다.** `CollectionEventModeController` 의 `@PutMapping` 경로를 `"/event-modes/{brawlStarsId}/collection-type"` 으로, `BattleEventModeResponse` 의 `statsType` 을 `collectionType` 으로, `BattleEventModeController` 의 `copy(statsType = …)` 를 `copy(collectionType = …)` 로 바꾼다. 백엔드에서 `statsType` 을 바꾸는 곳은 이 2곳과 Step 1 의 테스트뿐이다. 다른 `statsType` 은 통계 유형이라 건드리지 않는다.

- [ ] **Step 6: 관리자 프런트엔드 4개 파일을 맞춘다.** 아래처럼 바꾼다. 화면의 문구("수집 안 함" 등)는 그대로다.

| 전 | 후 |
|---|---|
| `StatsEventModeType` | `CollectionEventModeType` |
| `STATS_EVENT_MODE_TYPE_LABELS` | `COLLECTION_EVENT_MODE_TYPE_LABELS` |
| `updateEventModeStatsType` | `updateEventModeCollectionType` |
| `` `/event-modes/${brawlStarsId}/stats-type` `` | `` `/event-modes/${brawlStarsId}/collection-type` `` |
| `statsType`, `setStatsType`, `handleSaveStatsType` | `collectionType`, `setCollectionType`, `handleSaveCollectionType` |

- [ ] **Step 7: 통과를 확인한다.** Step 2 의 명령 → PASS. `./gradlew :infrastructure:db-core:clean` 뒤 `./gradlew ktlintFormat`, `./gradlew ktlintCheck`, `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL. `imstargg-admin-frontend` 에서 `pnpm lint` 와 `pnpm build` → 통과(`pnpm` 이 `env: node: No such file` 로 죽으면 `/opt/homebrew/bin/pnpm` 을 직접 부른다). `pnpm build` 가 이 변경과 무관한 환경 문제로 실패하면 `pnpm exec tsc --noEmit` 으로 타입만 확인하고, 그렇게 했다고 알린다.

- [ ] **Step 8: 수를 확인한다.**

```bash
# 백엔드에 남은 것: 0
grep -rnE '[sS]tatsEventMode|STATS_EVENT_MODE|stats-event-mode|stats-type' --include='*.kt' --include='*.yml' --exclude-dir=build imstargg-backend | wc -l
# 관리자 프런트엔드에 남은 것: 0
grep -rnE 'StatsEventMode|STATS_EVENT_MODE|stats-type|[sS]tatsType' imstargg-admin-frontend/app imstargg-admin-frontend/lib | wc -l
# DB 이름은 그대로: 1
grep -rn '"stats_event_mode"' imstargg-backend/infrastructure/db-core/src/main/kotlin | wc -l
```

- [ ] **Step 9: 커밋한다.** 저장소 루트에서 한다.

```bash
git add -A imstargg-backend imstargg-admin-frontend
git commit -m "refactor: 수집 유형의 이름과 관리자 API 의 경로·필드를 Collection 으로 바꾼다"
```

관리자 백엔드와 관리자 프런트엔드는 배포하지 않고 로컬에서 띄운다. 이 커밋부터는 둘을 같은 판으로 띄워야 한다.

---

### Task 4: 수집 전투의 이름과 그 바깥 이름을 바꾼다

`StatsBattle`·`StatsRankBattle`·`StatsResultBattle` 이 든 식별자 가운데 아래 **남기는 토큰**이 아닌 것은 모두 머리를 바꾼다. Task 0 Step 1 의 답을 받은 뒤에 시작한다. 명령은 `imstargg-backend` 에서 돌린다.

**남기는 토큰** (통계의 것. 배치의 `domain.statistics`·`job.statistics` 에 있다):

- 타입: `StatsBattle`, `StatsRankBattle`, `StatsResultBattle`, `StatsBattleTeamPlayer`, `StatsBattleTeamPlayerBrawler`, `StatsBattleTeamPlayerStats`, `StatsBattleTeamPlayerModeStat`, `StatsBattleTeamPlayerBannedBrawler`, `StatsBattleAssembler`, `StatsBattleAssemblerTest`, `StatsBattleReader`, `StatsBattleReaderTest`, `StatsRankBattleReader`, `StatsResultBattleReader`, `StatsRankBattleTest`
- 함수·변수: `statsRankBattle`, `statsResultBattle`, `statsResultBattleWithDuplicateBrawler`, `toStatsRankBattle`, `toStatsResultBattle`, `patchStatsRankBattleReader`, `patchStatsResultBattleReader`, `getStatsBattles`
- 파일: 배치의 `StatsBattle.kt`, `StatsBattleAssembler.kt`, `StatsBattleReader.kt`, `StatsRankBattleReader.kt`, `StatsResultBattleReader.kt`, 테스트의 `StatsBattleFixtures.kt`·`StatsRankBattleTest.kt`·`StatsBattleAssemblerTest.kt`·`StatsBattleReaderTest.kt`

**Files** (파일 이름이 바뀌는 것. 모두 `Stats` 를 `Collection` 으로 바꾼 이름이 된다):
- db-core `main/…/brawlstars/collection/`: `BaseStatsBattleEntity.kt`, `BaseStatsBattleTeamPlayerEntity.kt`, `StatsBattleEntityTeamPlayer.kt`, `StatsBattleEntityTeamPlayerBrawler.kt`, `StatsBattleTeamPlayerEntityBannedBrawler.kt`, `StatsBattleTeamPlayerEntityKey.kt`, `StatsBattleTeamPlayerEntityModeStat.kt`, `StatsBattleTeamPlayerEntityStats.kt`, `StatsBattleTeamPlayerRow.kt`, `StatsBattleTeamPlayerTable.kt`, `StatsRankBattleEntity.kt`, `StatsRankBattleTeamPlayerEntity.kt`, `StatsResultBattleEntity.kt`, `StatsResultBattleTeamPlayerEntity.kt`
- db-core `main/…/brawlstars/collection/repository/`: `StatsBattleTeamPlayerJdbcRepository.kt`, `StatsRankBattleJpaRepository.kt`, `StatsRankBattleJpaRepositoryCustom.kt`, `StatsRankBattleJpaRepositoryCustomImpl.kt`, `StatsResultBattleJpaRepository.kt`, `StatsResultBattleJpaRepositoryCustom.kt`, `StatsResultBattleJpaRepositoryCustomImpl.kt`
- db-core `test/…/brawlstars/collection/`: `StatsBattleEntityMappingTest.kt`, `repository/StatsBattleTeamPlayerJdbcRepositoryTest.kt`
- core-worker `main/…/worker/`: `application/stats/StatsBattleAccumulationService.kt`, `StatsBattleAggregateApplier.kt`, `StatsBattleAggregator.kt`, `StatsBattleRetryableAggregator.kt`, `config/StatsBattleScheduleProperties.kt`, `schedule/StatsBattleAccumulationScheduler.kt`
- core-worker `test/…/worker/application/stats/`: `StatsBattleAccumulationServiceTest.kt`, `StatsBattleAggregateApplierTest.kt`, `StatsBattleRetryableAggregatorTest.kt`

**Files** (이름은 그대로이고 내용만):
- Modify: `imstargg-backend/core/core-worker/src/main/resources/application.yml` (`stats-battle:` 3곳)
- Modify: `imstargg-backend/client/brawlstars-client/README.md` (설정 키를 예로 든 1곳)
- Modify: 위 이름을 쓰는 모든 `*.kt`. 배치의 수집 대상 플레이어 잡(빈 메서드 `statsRankBattleReader`, `statsResultBattleReader`, `statsRankBattlePlayerSyncJobItemWriter`, `statsResultBattlePlayerSyncJobItemWriter`)이 든다

**Interfaces:**
- Produces: 위 파일마다 같은 이름의 타입(`CollectionRankBattleEntity`, `CollectionResultBattleJpaRepository`, `CollectionBattleTeamPlayerRow`, `CollectionBattleAccumulationService` 등), Q 클래스 `QCollectionRankBattleEntity`·`QCollectionResultBattleEntity`, 저장소 메서드 `findAllBattleKeysByCollectionRankBattles`·`findAllBattleKeysByCollectionResultBattles`.
- 바깥 이름: 설정 키 `app.schedule.collection-battle.*`, 스레드 머리글 `"collection-battle-"`.

- [ ] **Step 1: 파일 이름을 `git mv` 로 바꾼다.** 위 32개다.

- [ ] **Step 2: 타입 이름을 바꾼다.** 백엔드의 `*.kt` 에서 `Stats(Rank|Result)?Battle` 이 든 대문자 시작 토큰 가운데 남기는 토큰이 아닌 것의 `Stats` 를 `Collection` 으로 바꾼다. 낱말 경계로 바꿔야 `StatsRankBattleEntity` 만 바뀌고 `StatsRankBattle` 은 남는다. 아래 명령이 뽑는 49개 가운데 남기는 타입 15개를 뺀 34개가 대상이다.

```bash
grep -rhoE '\b[A-Z][A-Za-z0-9]*Stats(Rank|Result)?Battle[A-Za-z0-9]*\b|\bStats(Rank|Result)?Battle[A-Za-z0-9]*\b' \
  --include='*.kt' --exclude-dir=build . | sort -u
```

- [ ] **Step 3: 함수·변수·속성 이름을 바꾼다.** 소문자로 시작하는 토큰도 같은 규칙이다. 대상은 아래 20개이고, 남기는 토큰 8개는 건드리지 않는다.

`findAllBattleKeysByStatsRankBattles`, `findAllBattleKeysByStatsResultBattles`, `statsBattleAccumulationService`, `statsBattleAggregateApplier`, `statsBattleAggregator`, `statsBattleRetryableAggregator`, `statsBattleTeamPlayerRepository`, `statsBattleId`, `statsRankBattleEntity`, `statsRankBattleJpaRepository`, `statsRankBattleRepository`, `statsRankBattles`, `statsRankBattleReader`, `statsRankBattlePlayerSyncJobItemWriter`, `statsResultBattleEntity`, `statsResultBattleJpaRepository`, `statsResultBattleRepository`, `statsResultBattles`, `statsResultBattleReader`, `statsResultBattlePlayerSyncJobItemWriter`

`statsBattleId` 는 속성 이름이다. 팀원 행 엔티티 둘과 그 키 클래스(`…TeamPlayerEntityKey`)에 있고, 세 곳의 이름이 같아야 한다. 셋을 함께 `collectionBattleId` 로 바꾼다. 컬럼 이름은 `@Column(name = …)` 에 적혀 있어 바뀌지 않는다.

- [ ] **Step 4: 설정 키와 스레드 머리글을 바꾼다.**

| 자리 | 전 | 후 |
|---|---|---|
| `CollectionBattleScheduleProperties` 의 `@ConfigurationProperties(prefix = …)` | `app.schedule.stats-battle` | `app.schedule.collection-battle` |
| `CollectionBattleAccumulationScheduler` 의 `@ConditionalOnProperty(prefix = …)` 와 `fixedRateString` | `app.schedule.stats-battle` | `app.schedule.collection-battle` |
| `core-worker` 의 `application.yml` 3곳(기본, `local`, `local-dev` 프로필) | `stats-battle:` | `collection-battle:` |
| `CollectionBattleAccumulationService` 의 가상 스레드 이름 | `"stats-battle-"` | `"collection-battle-"` |
| `client/brawlstars-client/README.md` | `app.schedule.stats-battle.concurrency` | `app.schedule.collection-battle.concurrency` |

- [ ] **Step 5: 수를 확인한다.**

```bash
# 옛 설정 키와 스레드 머리글: 0
grep -rn 'stats-battle' . --include='*.kt' --include='*.yml' --include='README.md' --exclude-dir=build --exclude-dir=docs | wc -l
# 새 설정 키: yml 3, 코드 3
grep -c 'collection-battle:' core/core-worker/src/main/resources/application.yml
grep -rn 'app.schedule.collection-battle' core/core-worker/src/main/kotlin | wc -l
# 남은 토큰이 남기는 토큰 23개와 같다
grep -rhoE '\b[A-Za-z0-9_]*[sS]tats(Rank|Result)?Battle[A-Za-z0-9_]*\b' --include='*.kt' --exclude-dir=build . | sort -u
```

마지막 명령의 출력은 이 태스크 머리의 남기는 토큰(타입 15개, 함수·변수 8개)과 같아야 한다.

- [ ] **Step 6: JSON 문서 클래스의 속성이 그대로인지 본다.** 수집 전투의 `teams` 컬럼에 JSON 으로 담기는 클래스는 `CollectionBattleEntityTeamPlayer` 와 `CollectionBattleEntityTeamPlayerBrawler` 둘이다. `git diff -M HEAD -- infrastructure/db-core/src/main` 에서 이 두 파일의 바뀐 줄은 클래스 이름과 `brawler` 속성의 타입 이름뿐이어야 한다. 속성 이름(`brawlStarsTag`, `name`, `brawler`, `brawlStarsId`, `power`, `trophies`)이 바뀐 줄이 있으면 되돌린다.

- [ ] **Step 7: 빌드하고 테스트한다.** `./gradlew :infrastructure:db-core:clean` 뒤 `./gradlew ktlintFormat`, `./gradlew ktlintCheck`, `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.

- [ ] **Step 8: 커밋한다.**

```bash
git add -A .
git commit -m "refactor(backend): 수집 전투의 이름과 워커의 설정 키를 Collection 으로 바꾼다"
```

---

### Task 5: 문서를 맞춘다

**Files:**
- Modify: `imstargg-backend/docs/stats-battle-data-strategy.md`, `imstargg-backend/docs/renewal-flow.md`, `imstargg-backend/docs/brawlstars-api-maintenance.md`

아래 명령은 저장소 루트에서 돌린다.

- [ ] **Step 1: 세 문서의 옛 이름을 바꾼다.** Task 1~4 에서 바꾼 클래스 이름, 패키지(`statistics.battle` → `brawlstars.collection`), 설정 키를 같은 규칙으로 고친다. 테이블 이름(`stats_rank_battle` 등)과 잡 이름 `statsPlayerSyncJob`, 문서의 파일 이름과 한국어 문구는 그대로 둔다.

- [ ] **Step 2: 수를 확인한다.**

```bash
# 문서에 남은 옛 코드 이름: 0
grep -nE 'Stats(Rank|Result)?Battle(Entity|JpaRepository|TeamPlayer(Row|Table|JdbcRepository|Entity)|Accumulation|Aggregat|Retryable|ScheduleProperties)|StatsPlayer(Entity|JpaRepository|Status|SyncJobConfig|SyncJobItemWriter)|StatsEventMode|statistics\.battle|stats-battle\.|stats-event-mode' \
  imstargg-backend/docs/*.md imstargg-backend/AGENTS.md imstargg-backend/client/brawlstars-client/README.md | wc -l
```

- [ ] **Step 3: 커밋한다.**

```bash
git add imstargg-backend/docs
git commit -m "docs(backend): 수집 쪽 문서의 클래스·패키지 이름을 바뀐 이름으로 고친다"
```

- [ ] **Step 4: 정의 문서의 수정을 넘긴다.** 구현자는 아래 둘을 고치지 않고, 실행을 맡긴 쪽에 알린다. 각 문서의 스킬 흐름으로 사용자 확인을 받아 고친다.
  - `docs/superdomain/DOMAIN.md`: brawlstars 의 `패키지:` 줄에 적힌 db-core 의 `statistics.battle` 과 "core-api·db-core `statistics` 의 수집 유형", '알려진 어긋남'의 "수집 전투·수집 대상 플레이어·수집 유형의 코드와 테이블이 statistics 의 이름으로 남아 있다" 줄. 코드 이름은 바뀌었고 테이블 이름이 남는다.
  - `docs/superglossary/glossary.md`: '수집' 행(머리 `Collection` 과 하위 도메인 이름), '조립' 행의 설명에 적힌 '통계 전투'.

---

### Task 6: 끝 검증

**Files:** 없음.

- [ ] **Step 1: 남긴 이름의 수가 그대로인지 본다.** `imstargg-backend` 에서 Task 0 Step 2 의 첫 명령을 다시 돌려 견준다. `statsType` 만 5 줄고(213 → 208) 나머지는 같아야 한다.

- [ ] **Step 2: DB 이름이 그대로인지 본다.** Task 0 Step 2 의 둘째 명령을 다시 돌려 견준다. 종류와 수가 모두 같아야 한다(63개, 42종).

- [ ] **Step 3: 바뀐 파일의 범위를 본다.** 저장소 루트에서 시작 커밋부터의 `git diff -M --stat` 에 아래가 없어야 한다: `db/migration/`, `schema.sql`, `partition-manage.sql`, `imstargg-deploy/`, `imstargg-frontend/`, `gradle.properties`.

- [ ] **Step 4: 공개 API 의 응답 필드가 그대로인지 본다.** 저장소 루트에서 시작 커밋부터의 `git diff -M -- imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller | grep -E '^[-+] +(val|var) '` 을 돌린다. 나오는 줄은 컨트롤러의 주입 필드(`private val …Service`)와 지역 변수뿐이어야 하고, `response` 폴더의 줄은 없어야 한다.

- [ ] **Step 5: 전체 검사를 돌린다.** `imstargg-backend` 에서 `./gradlew ktlintCheck`, `env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.

- [ ] **Step 6: develop 의 새 변경을 확인한다.** 저장소 루트에서 `git fetch origin develop` 뒤 `git diff --stat HEAD...origin/develop -- imstargg-backend | tail -1` 을 본다. 출력이 없으면 끝이다. 출력이 있으면 멈추고 알린다. develop 을 받은 뒤에는 Task 3 Step 8, Task 4 Step 5 의 수 확인과 Step 5 를 다시 한다.

---

## 이 계획에 없는 것

- 테이블 6개의 이름, 잡 이름 `statsPlayerSyncJob`, CronJob 항목 `stats-player-sync` (스펙 §9.2, §14.3. 때를 정하지 않았다).
- 앱의 패키지를 도메인 아래로 옮기는 일(이동 단계).
- 수집 대상 플레이어 잡이 통계의 조립기와 전투 모델을 쓰는 것을 푸는 일(스펙 §9.2 의 해소 항목).
- 주석·KDoc·로그의 한국어 문구에 남은 '통계 전투'.
