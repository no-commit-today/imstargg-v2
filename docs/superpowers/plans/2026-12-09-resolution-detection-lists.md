# 해소 5번: 배치 감지 묶음 Implementation Plan

**Goal:** 고정 목록 `PINNED_SOURCE_RULES` 의 §7-4 네 줄과 `PINNED_CROSS_DOMAIN` 의 §7-10 두 줄을 코드를 고쳐 풀고 지운다(41 → 37, 15 → 13). brawlstars 가 공식 API 의 브롤러·모드 목록을 받아 저장하고, operation 의 감지는 그것을 읽는다. 감지 규칙과 알림 제목은 그대로다.

**Spec:** `docs/superpowers/specs/2026-12-09-resolution-detection-lists-design.md`(이 항목의 설계와 판정), 상위 `docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §7, §9.2.

## Global Constraints

- 잡 이름(`brawlerSyncJob`, `battleEventModeSyncJob`)과 스텝 이름, 기존 CronJob 은 바꾸지 않는다.
- 고정 목록은 양쪽으로 대조된다. 위반을 푸는 태스크가 같은 커밋에서 그 줄을 지운다. 다른 줄은 건드리지 않는다.
- 새 위반을 만들지 않는다. operation 은 db-core 의 brawlstars 패키지를 읽기만 하고(데이터 읽기), 새 표는 brawlstars 의 태스크만 쓴다.
- 테스트 클래스에 `@Tag("context")` 를 달지 않는다. 인자가 셋 이상인 호출은 이름 붙인 인자를 쓴다. 로그는 kotlin-logging.
- 검사는 `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`, 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 시각은 평일 09:00~18:00 KST 밖, 미래 금지. amend·push 하지 않는다. DB 는 테스트의 H2 만 쓴다.

## 순서(더하기 → 바꾸기 → 지우기, 매 커밋 통과)

### Task 1: db-core — 표 셋, 엔티티, 저장소, 마이그레이션
- 엔티티 `BrawlStarsApiBrawlerEntity`·`BrawlStarsApiBrawlerItemEntity`·`BrawlStarsApiBrawlerItemType`(brawlstars.brawler), `BrawlStarsApiEventModeEntity`(brawlstars.event), 저장소 셋.
- `V261209__create_brawlstars_api_lists.sql`, `schema.sql` 스냅샷.
- 테스트: 저장소 왕복 셋(H2).

### Task 2: core-batch brawlstars — 수집 태스크 둘, 잡, CronJob
- `BrawlerListCollectTask`·`EventModeListCollectTask`(implement/task), `BrawlStarsApiListSyncJobConfig`(job), 배포 값 `brawlstars-api-list-sync`.
- 테스트: 비어 있지 않은 응답이 표를 통째로 바꾼다, 빈 응답은 그대로 둔다.

### Task 3: core-batch operation — 감지를 저장된 목록으로 바꾸고 고정 목록에서 지운다
- `BrawlerSyncTask`·`BattleEventModeSyncTask` 가 저장된 목록을 읽는다. 빈 목록이면 알림 없음. 잡 구성 둘은 `BrawlStarsApiTasklet` 대신 평범한 태스크릿.
- 테스트: 기존 다섯 경우 재현, 빈 목록, 모드 감지, 잡이 끝나는지.
- `ProductionPinnedViolations.kt` 의 §7-4(4)·§7-10(2) 지움, `architecture-test/README.md` 의 개수 갱신.

### Task 4: 문서 표시와 버전
- 상위 스펙 §7 의 두 행과 §9.2 5번에 해소 표시. core-batch 를 minor 로 올린다.
