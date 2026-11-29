# 브롤러 정보 저장·API·화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 수집 스킬이 만든 브롤러 정보 문서를 저장하고(테이블, 관리자 API, 올리는 도구), 공개 API 로 내려 주고, 브롤러 화면에서 얹거나 누르면 뜨는 창으로 보인다.

**Architecture:** 새 테이블 `brawler_info` 에 브롤러당 한 행으로 문서를 jsonb 로 통째 담는다. `core-admin` 은 겉만 확인해 받고, `core-api` 는 그대로 내려 준다. `imstargg-tools/bin/brawler-info-store` 가 수집 결과 폴더를 저장된 문서와 견줘 달라진 것만 올린다. 프런트는 서버 컴포넌트에서 문서를 받아 화면 모델로 바꾸고, 못 받으면 지금 화면과 똑같이 그린다.

**Tech Stack:** Kotlin, Spring Boot 4, JPA(Hibernate 7), Caffeine, H2(테스트), JUnit 5, AssertJ, MockMvc / Python 3 표준 라이브러리(unittest) / Next.js 15, React 19, TypeScript, radix-ui, Tailwind 4, Vitest, Testing Library, MSW.

**Spec:** [docs/superpowers/specs/2026-11-28-brawler-info-design.md](../specs/2026-11-28-brawler-info-design.md). 6장(저장과 API), 7장(화면과 도구), 10장(함께 고치는 문서), 12장(검증)을 구현한다. 문서의 모양은 [첫째 계획](2026-11-28-brawler-info-collect.md)이 만든 `.claude/skills/brawler-info/references/document.md` 가 기준이다. **첫째 계획이 끝난 뒤에 실행한다.** 예시 문서(`references/examples/16000061.json`, `16000044.json`)와 용어 사전의 낱말이 거기서 나온다.

## Global Constraints

- **운영에 쓰지 않는다.** 운영 DB 쓰기, 운영 관리자로 올리기는 이 계획에 없다. 확인은 `local` 프로필과 로컬 컨테이너에만 한다. 운영 DDL 은 사용자가 백엔드 배포 전에 손으로 적용한다.
- **백엔드는 문서의 겉만 확인한다 (스펙 2.2 k).** 겉은 `brawlStarsId`, `documentVersion`, `gameVersion`, `level` 넷이다. 속의 키를 읽거나 검사하지 않는다.
- **기존 응답을 바꾸지 않는다 (스펙 2.2 j, 6.3).** 브롤러·아이템·플레이어 응답과 그 타입(`BrawlerItem`, `GadgetResponse` 등)에 문서 자료를 얹지 않는다. 새 주소 하나만 더한다.
- **문서가 없거나 못 받으면 지금 화면과 같다 (스펙 1장).** 주소 없음(옛 백엔드의 404), 5xx, 네트워크 오류, 모르는 `documentVersion`, 깨진 모양이 모두 "정보 없음"이다. 빈 창이나 안내 문구를 그리지 않는다.
- **화면에 풀이 문장을 두지 않는다 (스펙 1장, 7.1).** `?`, `Lv.11` 의 뜻을 적지 않는다. 더해지는 것은 이름 아래의 작은 아이콘 한 줄과 창뿐이다.
- **관리자 화면은 고치지 않는다 (스펙 2.2 n).** 새 관리자 주소는 도구만 쓴다. 기존 관리자 응답이 바뀌지 않으므로 `imstargg-admin-frontend` 에 반영할 것이 없다.
- **이름:** `docs/superglossary/glossary.md` 의 표준 영문을 쓴다(정보 info, 문서 document, 빈칸 placeholder, 수치 figure, 문장 sentence, 토막 segment, 수정 update, 목록 list, 요약 summary). `stat`, `slot`, `hypercharge`, `starpower` 를 쓰지 않는다. 문서의 키는 `document.md` 그대로다.
- **백엔드 규칙:** 파일당 클래스 하나, 인자가 셋 이상이면 이름 붙인 인자, `/api` 접두사 없음, 서비스가 서비스에 의존하지 않는다, `core-api` 의 서비스는 `application` 의 리포지토리(캐시는 `*WithCache`)를 거친다. 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다. 테스트 DB 는 H2 이고 CI 에 Redis 가 없다. jsonb 는 Jackson 2 로 읽히므로 `com.fasterxml` 의 `jackson-module-kotlin` 의존을 지우지 않는다.
- **백엔드 검사:** `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- **프런트 검사:** `imstargg-frontend` 에서 `pnpm install --frozen-lockfile`(워크트리에 `node_modules` 가 없다) 뒤 `pnpm typecheck`, `pnpm lint`, `pnpm test:run`, `pnpm build`. `pnpm` 이 "env: node" 로 죽으면 `/opt/homebrew/bin/pnpm` 을 쓴다. UI 를 고치기 전에 `imstargg-frontend/DESIGN.md` 와 `AGENTS.md` 를 읽는다. 클라이언트 컴포넌트는 `src/api` 를 직접 부르지 않는다. 테스트는 네트워크 경계만 MSW 로 바꾼다.
- **도구 검사:** `python3 -m unittest discover -s imstargg-tools/tests`.
- **버전을 올리지 않는다.** 버전과 릴리스 노트는 `/release` 가 한다.
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 빈 줄을 두고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 붙인다. 평일 09~18시(KST)에 커밋하게 되면 커밋 시각을 그 창 밖의 지난 시각으로 적는다(미래 시각 금지). push 와 PR 은 하지 않는다.

## Review Focus

1. 모르는 `documentVersion`, 목록이어야 할 자리가 객체인 문서, 토막에 모르는 키가 있는 문서를 받아도 브롤러 화면이 깨지지 않고 정보 없는 화면으로 그려진다. → Task 5
2. 관리자 API 에 객체가 아닌 본문(배열, 문자열)이나 겉의 id 가 주소와 다른 문서를 보내면 400 이다(500 이 아니다). 한글, 소수, null, 깊은 중첩이 섞인 문서는 그대로 왕복한다. → Task 2
3. 문서를 올리기 전에 "없음"을 조회했어도, 올린 뒤의 조회는 문서를 준다. 없음이 캐시에 굳지 않는다. → Task 3
4. 올리는 도구는 관리자에 연결할 수 없거나, `manifest.json` 이 없거나, 문서 파일이 manifest 의 해시와 다르면 스택 트레이스 대신 이유를 내고 올리지 않는다. 한 브롤러가 실패해도 나머지는 끝까지 간다. → Task 4
5. 문서에는 있는데 화면의 아이템 목록에 없는 아이템, 아이템은 있는데 문서에 없는 경우 모두 그 카드는 지금 모습 그대로다(창도, 빈 창도 없다). → Task 8

## 파일 구성

| 곳 | 새 파일 | 고치는 파일 |
|---|---|---|
| `infrastructure/db-core` | `brawlstars/brawler/BrawlerInfoEntity.kt`, `brawlstars/brawler/repository/BrawlerInfoJpaRepository.kt`, `db/migration/V{yyMMdd}__create_brawler_info.sql`, testFixtures `BrawlerInfoEntityFixture.kt` | `schema.sql` |
| `core/core-admin` | `application/BrawlerInfoService.kt`, `controller/BrawlerInfoController.kt`, `response/BrawlerInfoSummaryResponse.kt`, 테스트 `controller/BrawlerInfoControllerTest.kt` | — |
| `core/core-api` | `domain/brawlstars/brawler/BrawlerInfo.kt`, `application/brawlstars/BrawlerInfoRepository.kt`, `BrawlerInfoRepositoryWithCache.kt`, `BrawlerInfoService.kt`, 테스트 둘 | `config/CacheNames.kt`, `config/CacheConfig.kt`, `api/controller/v1/BrawlerController.kt` |
| `imstargg-tools` | `bin/brawler-info-store`, `tests/test_brawler_info_store.py` | `AGENTS.md`, `README.md`, `.claude/skills/brawler-info/SKILL.md` |
| `.claude/skills/brawler-info`(Task 10) | — | `scripts/report.py`, `scripts/evidence.py`, `scripts/expression.py`, 그 시험, `SKILL.md`, `references/rules.md` |
| `imstargg-frontend` | `src/domain/brawler/info.ts`, `app/brawlers/[id]/_lib/loadBrawlerInfo.ts`, `src/components/ui/popover.tsx`, `src/components/primitives/InfoPopover.tsx`, `app/brawlers/[id]/_components/BrawlerInfoIcons.tsx`, `BrawlerInfoSentence.tsx`, `BrawlerItemInfo.tsx`, `public/assets/icon_info_health.png`, `icon_info_attack.png`, `icon_info_super.png`, `tests/fixtures/brawler-info/16000061.json`, `16000044.json`, 테스트 다섯 | `src/api/types.ts`, `src/api/endpoints/brawler.ts`, `src/domain/brawler/itemOwnership.ts`, `src/components/primitives/ItemSlot.tsx`, `app/brawlers/[id]/page.tsx`, `_components/BrawlerContent.tsx`, `BrawlerHero.tsx`, `BrawlerItems.tsx`, `BrawlerItemCard.tsx`, `tests/unit/app/brawlers/BrawlerDetailPage.test.tsx` |
| 문서 | `docs/superdomain/adr/{날짜}-brawler-info-stored-as-document.md` | `docs/superdomain/DOMAIN.md`, `.claude/skills/asset-collect/references/source-terms.md`, 설계 문서(계획 링크) |

---

### Task 1: 테이블과 엔티티 (`db-core`)

**Files:**
- Create: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/brawler/BrawlerInfoEntity.kt`, `…/brawler/repository/BrawlerInfoJpaRepository.kt`, `…/src/main/resources/db/migration/V{실행일 yyMMdd}__create_brawler_info.sql`, `…/src/testFixtures/kotlin/…/brawlstars/brawler/BrawlerInfoEntityFixture.kt`
- Modify: `…/src/main/resources/schema.sql`

**Interfaces:**
- Produces:
  - `BrawlerInfoEntity(brawlerBrawlStarsId: Long, document: Map<String, Any?>, documentVersion: Int, gameVersion: String) : BaseTimeEntity()`. `document`, `documentVersion`, `gameVersion` 은 `var` + `protected set` 이다. `fun update(document: Map<String, Any?>, documentVersion: Int, gameVersion: String)`.
  - `BrawlerInfoJpaRepository : JpaRepository<BrawlerInfoEntity, Long>` 에 `fun findByBrawlerBrawlStarsId(brawlerBrawlStarsId: Long): BrawlerInfoEntity?`.
  - `aBrawlerInfoEntity().withBrawlerBrawlStarsId(…).withDocument(…).build()`.

- [ ] **Step 1: 엔티티와 리포지토리를 쓴다.** 테이블 `brawler_info`, PK `brawler_info_id`(IDENTITY), `brawler_brawlstars_id`(`updatable = false`), `document`(`@JdbcTypeCode(SqlTypes.JSON)`, `nullable = false`), `document_version`, `game_version`(`length = 45`). `@Table` 에 `Index(name = "uk_brawler_info__brawler_brawlstars_id", columnList = "brawler_brawlstars_id", unique = true)` 를 적는다. 매핑은 `BattleEventRotationItemEntity.modifiers` 의 방식이되 `updatable` 을 막지 않는다.
- [ ] **Step 2: DDL 을 쓴다.** `schema.sql` 의 brawler 블록 뒤에 넣고, 같은 본문으로 마이그레이션 파일을 만든다.

```sql
create table if not exists brawler_info
(
    brawler_info_id       bigint generated always as identity primary key,
    brawler_brawlstars_id bigint      not null,
    document              jsonb       not null,
    document_version      int         not null,
    game_version          varchar(45) not null,
    created_at            timestamptz not null default now(),
    updated_at            timestamptz not null default now()
);
create unique index if not exists uk_brawler_info__brawler_brawlstars_id on brawler_info (brawler_brawlstars_id);
```

  마이그레이션의 머리말은 `V261113b__add_brawlstars_patch_table.sql` 의 꼴을 따른다: 배경(브롤러 정보 문서), 적용 시점(백엔드 배포 전), 영향(새 테이블뿐이라 옛 앱에 영향 없음), 롤백(`drop table if exists brawler_info`), 멱등.
- [ ] **Step 3: 확인한다.** `./gradlew ktlintFormat` 뒤 `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:compileKotlin :infrastructure:db-core:compileTestFixturesKotlin :infrastructure:db-core:ktlintCheck` 통과. `postgres:17-alpine` 컨테이너에 마이그레이션을 두 번 적용해 둘 다 오류 없이 끝나는지 본다. 컨테이너는 지운다.
- [ ] **Step 4: 커밋한다.** `feat(backend): 브롤러 정보 문서를 담는 테이블과 엔티티를 더한다`

### Task 2: 관리자 API (`core-admin`)

**Files:**
- Create: `imstargg-backend/core/core-admin/src/main/kotlin/com/imstargg/core/admin/application/BrawlerInfoService.kt`, `…/controller/BrawlerInfoController.kt`, `…/response/BrawlerInfoSummaryResponse.kt`, `…/src/test/kotlin/com/imstargg/core/admin/controller/BrawlerInfoControllerTest.kt`

**Interfaces:**
- Consumes: Task 1 의 엔티티와 리포지토리, `BrawlerJpaRepository.findByBrawlStarsId`.
- Produces:
  - `PUT /brawlers/{brawlStarsId}/info` — 본문이 문서다. 200(본문 없음). 등록되지 않은 브롤러면 404, 겉이 틀리면 400.
  - `GET /brawlers/{brawlStarsId}/info` — 저장된 문서 그대로. 없으면 404.
  - `GET /brawler-infos` — `[{"brawlStarsId": 16000061, "documentVersion": 1, "gameVersion": "70.648"}]`, id 오름차순.
  - `BrawlerInfoService.update(brawlStarsId: Long, document: Map<String, Any?>)`, `find(brawlStarsId: Long): Map<String, Any?>?`, `findAll(): List<BrawlerInfoSummaryResponse>`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `BrawlerInfoControllerTest : CoreAdminContextTest`, `@AutoConfigureMockMvc`, `cleanUp.all()`. 등록된 브롤러는 `BrawlerEntity` 픽스처로 넣는다. 문서는 테스트 안의 JSON 문자열이다.
  - `` `올린 문서가 그대로 내려온다` ``: 한글 글, 소수(`0.5`), `null` 값, 3단 중첩 배열이 든 문서를 PUT 하고 GET 한 본문이 `content { json(document, JsonCompareMode.STRICT) }` 다.
  - `` `다시 올리면 문서가 통째로 바뀌고 행은 하나다` ``: 키 하나를 뺀 문서를 다시 올리면 GET 에 그 키가 없고 `brawlerInfoJpaRepository.count() == 1L`.
  - `` `등록되지 않은 브롤러의 문서는 404 다` ``, `` `삭제 표시된 브롤러의 문서도 받는다` ``.
  - `` `겉의 id 가 주소와 다르면 400 이다` ``, `` `documentVersion 이 없거나 정수가 아니면 400 이다` ``, `` `gameVersion 이 없거나 빈 글이면 400 이다` ``, `` `level 이 없으면 400 이다` ``, `` `본문이 객체가 아니면 400 이다` ``(`[]`, `"x"`).
  - `` `문서가 없는 브롤러의 조회는 404 다` ``, `` `목록은 문서가 있는 브롤러의 id 와 판과 게임 버전을 id 순으로 준다` ``.
- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test --tests "*BrawlerInfoControllerTest"` → 404(주소 없음)로 FAIL.
- [ ] **Step 3: 구현한다.** 서비스는 `StatsEventModeService.updateType` 의 꼴이다: 브롤러가 없으면 `ResponseStatusException(HttpStatus.NOT_FOUND, …)`, 겉이 틀리면 `ResponseStatusException(HttpStatus.BAD_REQUEST, …)`, 행이 있으면 `update`, 없으면 저장. 컨트롤러는 `@RequestBody document: Map<String, Any?>` 로 받고, 조회는 `BrawlerController.getDetail` 처럼 `?: return ResponseEntity.notFound().build()` 다. 겉의 수는 JSON 에서 `Int` 나 `Long` 으로 오므로 `Number` 로 받아 정수인지 본다.
- [ ] **Step 4: 통과를 확인한다.** 같은 명령 PASS. `./gradlew ktlintFormat` 뒤 `ktlintCheck`.
- [ ] **Step 5: 커밋한다.** `feat(backend): 관리자가 브롤러 정보 문서를 올리고 읽는다`

### Task 3: 공개 API (`core-api`)

**Files:**
- Create: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/domain/brawlstars/brawler/BrawlerInfo.kt`, `…/application/brawlstars/BrawlerInfoRepository.kt`, `BrawlerInfoRepositoryWithCache.kt`, `BrawlerInfoService.kt`, `…/src/test/kotlin/com/imstargg/core/application/brawlstars/BrawlerInfoServiceTest.kt`, `…/api/controller/v1/BrawlerInfoControllerTest.kt`
- Modify: `…/config/CacheNames.kt`, `…/config/CacheConfig.kt`, `…/api/controller/v1/BrawlerController.kt`

**Interfaces:**
- Consumes: Task 1 의 리포지토리.
- Produces: `GET /v1/brawlers/{id}/info` — 본문이 문서 그대로다. 없으면 404(`CoreException(ErrorType.NOT_FOUND)`). `BrawlerInfo(brawlerId: BrawlStarsId, document: Map<String, Any?>)`, `BrawlerInfoService.get(brawlerId: BrawlStarsId): BrawlerInfo`, `BrawlerInfoRepositoryWithCache.find(brawlerId: BrawlStarsId): BrawlerInfo?`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `BrawlerInfoServiceTest : CoreApiContextTest`(실 DB, 시작할 때 `cacheManager.getCache(CacheNames.BRAWLER_INFO)?.clear()`): `` `저장된 문서를 그대로 준다` ``, `` `문서가 없으면 NOT_FOUND 다` ``(`catchThrowableOfType(CoreException::class.java) { … }` 의 `errorType`), `` `없음을 조회한 뒤에 저장하면 다음 조회는 문서를 준다` ``.
  - `BrawlerInfoControllerTest`(`BattleEventControllerTest` 의 꼴, 서비스는 `@MockkBean`): `` `문서를 본문으로 준다` ``(`jsonPath("$.brawlStarsId")`, `jsonPath("$.gadgets[0].description.values['VALUE1']")` 가 null), `` `문서가 없으면 404 다` ``.
- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*BrawlerInfo*"` → 컴파일 오류로 FAIL.
- [ ] **Step 3: 구현한다.**
  - `CacheNames.BRAWLER_INFO = "brawlerInfo"` 를 더하고 `CacheConfig` 의 `CaffeineCacheManager(…)` 이름 목록에도 넣는다. 빠뜨리면 캐시를 찾지 못해 실패한다.
  - `BrawlerInfoRepository` 는 `@Transactional(readOnly = true)` 로 엔티티를 `BrawlerInfo` 로 바꾼다. `BrawlerInfoRepositoryWithCache.find` 는 `@Cacheable(cacheNames = [CacheNames.BRAWLER_INFO], key = "#brawlerId", unless = "#result == null")` 다.
  - `BrawlerController` 에 `@GetMapping("/v1/brawlers/{id}/info") fun getInfo(@PathVariable id: Long): Map<String, Any?>` 를 더한다. 응답 DTO 를 두지 않는다(문서를 통째로 내린다).
- [ ] **Step 4: 통과를 확인한다.** 같은 명령 PASS, 그다음 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test :core:core-admin:test` 전체 PASS. `ktlintFormat` 뒤 `ktlintCheck`.
- [ ] **Step 5: 커밋한다.** `feat(backend): 브롤러 정보 문서를 공개 API 로 내려 준다`

### Task 4: 올리는 도구 (`imstargg-tools`)

**Files:**
- Create: `imstargg-tools/bin/brawler-info-store`(실행 권한, 확장자 없음, `#!/usr/bin/env python3`), `imstargg-tools/tests/test_brawler_info_store.py`
- Modify: `imstargg-tools/AGENTS.md`, `imstargg-tools/README.md`, `.claude/skills/brawler-info/SKILL.md`

**Interfaces:**
- Consumes: Task 2 의 세 주소. 수집 결과 폴더의 `manifest.json`(`{"gameVersion", "commit", "documents": [{"brawlStarsId", "file", "sha256"}]}`)과 `documents/{id}.json`.
- Produces: `brawler-info-store <folder> [--admin http://localhost:8080] [--dry-run]`. 종료 코드 0(성공), 1(실패한 브롤러가 있다), 2(실행할 수 없다). 표준 출력의 결과 JSON:

```json
{"admin": "…", "dryRun": true, "gameVersion": "70.648",
 "summary": {"new": 1, "changed": 1, "versionOnly": 0, "same": 109, "failed": 0},
 "new": [16000061],
 "changed": [{"brawlStarsId": 16000044, "changes": [
   {"type": "value", "path": "gadgets[23000347].cooldown", "before": 16, "after": 17},
   {"type": "filled", "path": "starPowers[23000346].description.values.VALUE1", "after": 40},
   {"type": "emptied", "path": "…", "before": 72},
   {"type": "sentence", "path": "gadgets[23000347].description", "language": "ko", "before": "…", "after": "…"},
   {"type": "added", "path": "gadgets[23000999]"}, {"type": "removed", "path": "…"}]}],
 "versionOnly": [], "same": [], "failed": [{"brawlStarsId": 1, "reason": "…"}]}
```

- 아이템은 목록의 순번이 아니라 `brawlStarsId` 로 짝짓는다. `sentence` 의 before·after 는 토막을 이어 붙인 글이고 빈칸은 `{빈칸 표기}` 로 적는다.
- `same` 은 문서가 JSON 으로 같은 것이고 올리지 않는다. `versionOnly` 는 `gameVersion` 만 다른 것이다. 달라진 것으로 세지 않되 올린다(스펙 7.2).
- 결과의 맨 위에 `renamedItems` 를 늘 싣는다(전체 검토에서 더함). 수집 결과 폴더의 `report.json` 이 적은 이름이 다른 아이템의 목록 그대로이고, 없으면 빈 목록이다. 비어 있지 않으면 표준 오류에 한 줄로 알린다. 올리기는 막지 않는다(스펙 7.2).
- `--dry-run` 은 PUT 을 보내지 않는다. 조회는 한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `test_asset_store.py` 처럼 `SourceFileLoader` 로 도구를 읽고 `http.server` 의 가짜 관리자를 스레드로 띄운다.
  - `"저장된 문서가 없는 브롤러는 new 로 올라간다"`, `"같은 문서는 건너뛰고 PUT 을 보내지 않는다"`, `"gameVersion 만 다르면 versionOnly 로 세고 올린다"`.
  - `"수가 바뀌면 전과 후가 나온다"`, `"null 이 수가 되면 filled, 수가 null 이 되면 emptied 다"`, `"문장의 글이 바뀌면 그 언어의 전·후 글이 나온다"`, `"아이템의 순서만 바뀌면 달라진 것이 없다"`, `"아이템이 더해지거나 없어지면 added·removed 다"`.
  - `"--dry-run 은 조회만 하고 PUT 을 보내지 않는다"`, `"한 브롤러의 PUT 이 500 이어도 나머지를 올리고 1 로 끝난다"`, `"관리자가 404 로 거절한 브롤러는 failed 에 이유가 남는다"`.
  - `"manifest.json 이 없으면 2 로 끝난다"`, `"문서 파일의 해시가 manifest 와 다르면 그 브롤러는 failed 다"`, `"관리자에 연결할 수 없으면 2 로 끝나고 주소를 적는다"`, `"문서의 겉에 brawlStarsId 가 없거나 manifest 와 다르면 failed 다"`.
- [ ] **Step 2: 실패를 확인한다.** `python3 -m unittest discover -s imstargg-tools/tests -p "test_brawler_info_store.py"` → 파일 없음으로 FAIL.
- [ ] **Step 3: 구현한다.** `bin/asset-store` 의 짜임을 따른다(단일 파일, 표준 라이브러리만, `ItemFailure`·`RunAborted`, 시작할 때 대상 주소를 표준 오류에 적는다, `--admin` 끝의 `/` 를 지운다). 코드는 함께 쓰지 않는다.
- [ ] **Step 4: 통과를 확인한다.** `python3 -m unittest discover -s imstargg-tools/tests` 전체 PASS.
- [ ] **Step 5: 안내를 고친다.** `AGENTS.md` 에 "브롤러 정보 올리기" 절을 "에셋 저장" 절과 같은 꼴로 더한다: 사용법, 결과 JSON 의 뜻, 지킬 것(어디에 올라가는지 먼저 확인한다, `--dry-run` 결과를 사용자에게 보이고 확인받은 뒤에 뺀다, 관리자를 띄우고 내리는 일은 사용자가 한다, 수집 보고서 `report.md` 의 맨 위 묶음(어긋난 화면, 견주지 않은 화면 기록, 모양이 틀린 문서, 풀린 뜻 줄·수동 값, 게임 데이터에 없는 것, 이름이 다른 아이템)을 먼저 본다). `README.md` 의 트리에 도구를 더한다. `.claude/skills/brawler-info/SKILL.md` 에 "만든 뒤" 절을 더해 이 도구와 `AGENTS.md` 의 그 절을 가리킨다(`.claude/skills/asset-collect/SKILL.md` 의 "받은 뒤"와 같은 꼴. 올리는 일은 수집 스킬이 하지 않는다는 문장은 그대로 둔다).
- [ ] **Step 6: 커밋한다.** `feat(tools): 브롤러 정보 문서를 저장된 것과 견줘 달라진 것만 올린다`

### Task 5: 문서를 받아 화면 모델로 바꾸기 (`imstargg-frontend`)

**Files:**
- Create: `src/domain/brawler/info.ts`, `app/brawlers/[id]/_lib/loadBrawlerInfo.ts`, `tests/fixtures/brawler-info/16000061.json`, `tests/fixtures/brawler-info/16000044.json`, `tests/unit/domain/brawler/info.test.ts`, `tests/unit/app/brawlers/loadBrawlerInfo.test.ts`
- Modify: `src/api/types.ts`, `src/api/endpoints/brawler.ts`, `app/brawlers/[id]/page.tsx`, `app/brawlers/[id]/_components/BrawlerContent.tsx`, `tests/unit/app/brawlers/BrawlerDetailPage.test.tsx`

**Interfaces:**
- Consumes: `GET /v1/brawlers/{id}/info`.
- Produces:
  - `brawlerApi.info(id: number | string, opts?: FetchOpts) => apiFetch<BrawlerInfoResponse>(…)`. `BrawlerInfoResponse` 는 `document.md` 의 모양을 그대로 적은 타입이고 모든 키가 선택이다.
  - `toBrawlerInfo(response: unknown): BrawlerInfo | null` — 던지지 않는다.
  - `loadBrawlerInfo(id: number): Promise<BrawlerInfo | null>` — 던지지 않는다(`unstable_rethrow` 만 지나간다).
  - 화면 모델(`src/domain/brawler/info.ts`):

```ts
export type InfoText = { text: string; emphasis: boolean; value: boolean };
export type InfoSentence = { texts: InfoText[]; hasValue: boolean };
export type InfoFigure = { name: string; value: string };          // 모르는 값은 "?"
export type InfoBuffy = { description: InfoSentence | null; difference: InfoSentence | null;
                          cooldown: string | null; duration: string | null };
export type InfoSkill = { name: string; description: InfoSentence | null; figures: InfoFigure[] };
export type InfoGadget = { description: InfoSentence | null; cooldown: string; buffy: InfoBuffy | null };
export type InfoStarPower = { description: InfoSentence | null; buffy: InfoBuffy | null };
export type InfoHyperCharge = { description: InfoSentence | null; duration: string;
                                speedPercent: string; damagePercent: string; shieldPercent: string;
                                buffy: InfoBuffy | null };
export type BrawlerInfo = {
  level: number; description: InfoSentence | null; health: string; movementSpeed: string;
  attack: InfoSkill | null; super: InfoSkill | null;
  gadgets: Record<number, InfoGadget>; starPowers: Record<number, InfoStarPower>;
  hyperCharge: (InfoHyperCharge & { id: number }) | null;
};
```

- 문장은 한국어 토막을 쓰고, 없으면 영어다(`pickName` 과 같은 순서). 빈칸 토막은 그 값의 글로 바뀌고 `value: true` 다. 값이 null 이거나 `values` 에 없으면 `"?"` 다. 수는 `String(n)` 그대로 적는다.
- `InfoBuffy` 의 `cooldown`·`duration` 은 문서에 그 키가 없으면 null, 있는데 값이 null 이면 `"?"` 다.

- [ ] **Step 1: 시험 자료를 둔다.** 첫째 계획의 예시 문서 둘을 `tests/fixtures/brawler-info/` 에 복사한다(고치지 않는다).
- [ ] **Step 2: 실패하는 테스트를 쓴다.**
  - `info.test.ts`(거스 예시 문서로): `"빈칸이 값의 글로 바뀐다"`(23000514 의 설명에 `{ text: "520", emphasis: true, value: true }` 가 있다), `"모르는 값은 물음표다"`(23000511 의 설명에 `"?"` 가 있고 `hasValue` 가 true), `"한국어 토막이 없으면 영어를 쓴다"`, `"수치 줄의 단계 낱말은 한국어 낱말이다"`(`{ name: "사정거리", value: "초장거리" }`), `"버피가 없는 문서의 아이템은 buffy 가 null 이다"`(러프스), `"아이템은 id 로 찾는다"`.
  - 깨진 문서: `"documentVersion 이 1 이 아니면 null 이다"`, `"객체가 아니면 null 이다"`(`null`, `[]`, `"x"`), `"gadgets 가 목록이 아니면 그 자리만 비고 나머지는 그대로다"`, `"토막에 모르는 키만 있으면 그 토막을 건너뛴다"`, `"문장의 segments 가 없으면 그 문장은 null 이다"`.
  - `loadBrawlerInfo.test.ts`(MSW): `"200 이면 화면 모델을 준다"`, `"404 면 null 이다"`, `"500 이면 null 이다"`, `"네트워크 오류면 null 이다"`, `"모르는 판의 문서면 null 이다"`.
  - `BrawlerDetailPage.test.tsx`: `useHandlers` 에 `*/v1/brawlers/:id/info` 를 404 로 더한다(MSW 가 모르는 요청을 오류로 다룬다). 테스트 `"정보 주소가 404 여도 페이지가 지금처럼 그려진다"` 를 더한다.
- [ ] **Step 3: 실패를 확인한다.** `pnpm test:run tests/unit/domain/brawler/info.test.ts tests/unit/app/brawlers` → 모듈 없음으로 FAIL.
- [ ] **Step 4: 구현한다.** `loadBrawlerInfo` 는 `app/_lib/loadStatsPatches.ts` 의 꼴이다: `brawlerApi.info(id, { next: { revalidate: CACHE_SECONDS.SHORT } })` 를 `try` 안에서 부르고, `catch` 에서 `unstable_rethrow(e)` 뒤 null 을 돌려준다. `toBrawlerInfo` 는 `catch` 밖에서 부른다. `page.tsx` 는 기존 `Promise.all` 에 `loadBrawlerInfo(detail.brawler.id)` 를 더해 `<BrawlerContent info={…}>` 로 넘긴다. `BrawlerContent` 는 `info: BrawlerInfo | null` 을 받아 들고만 있는다(다음 태스크가 쓴다). 클라이언트 훅은 두지 않는다. 페이지와 이 요청이 둘 다 60초 주기라, 문서를 올린 뒤와 실패한 뒤에 다음 생성에서 다시 받는다. 404 응답이 그보다 오래 캐시되지 않는지는 `node_modules/next/dist/docs` 의 fetch 캐시 문서에서 확인하고, 다르면 멈추고 보고한다.
- [ ] **Step 5: 통과를 확인한다.** `pnpm test:run` 전체 PASS, `pnpm typecheck`, `pnpm lint`.
- [ ] **Step 6: 커밋한다.** `feat(frontend): 브롤러 정보 문서를 받아 화면 모델로 바꾼다`

### Task 6: 얹거나 누르면 뜨는 창 부품 (`imstargg-frontend`)

**Files:**
- Create: `src/components/ui/popover.tsx`, `src/components/primitives/InfoPopover.tsx`, `tests/components/InfoPopover.test.tsx`

**Interfaces:**
- Produces: `InfoPopover({ label, trigger, children, triggerClassName }: { label: string; trigger: ReactNode; children: ReactNode; triggerClassName?: string })`. `trigger` 를 `<button type="button" aria-label={label}>` 로 감싸고 `children` 을 창에 그린다.

**동작 (스펙 7.1).**
- 마우스: 버튼에 얹으면 열리고, 버튼과 창 밖으로 나가면 닫힌다. 버튼에서 창으로 옮겨 가는 동안에는 닫히지 않는다. 마우스로 눌러도 닫히지 않는다.
- 터치: 누르면 열리고, 다시 누르거나 바깥을 누르면 닫힌다. 다른 창의 버튼을 누르면 앞의 창이 닫히고 새 창이 열린다.
- 키보드: 포커스가 오면 열리고, 포커스가 떠나거나 Escape 를 누르면 닫힌다. 창이 포커스를 가져가지 않는다.
- 창은 Portal 에 그려 아래 내용을 밀지 않는다. 화면 가장자리에서는 안쪽으로 밀려 들어온다(Radix 의 충돌 처리).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `@testing-library/user-event` 로 쓴다. jsdom 에 없는 `ResizeObserver`, `hasPointerCapture`·`setPointerCapture`·`releasePointerCapture`, `scrollIntoView` 는 이 테스트 파일에서 대역을 둔다(`BrawlerDetailPage.test.tsx` 의 방식).
  - `"얹으면 내용이 보이고 나가면 사라진다"`(`user.hover`, `user.unhover`), `"버튼에서 창으로 옮겨 가도 닫히지 않는다"`.
  - `"터치로 누르면 열리고 다시 누르면 닫힌다"`(`user.pointer([{ keys: "[TouchA]", target }])`), `"바깥을 누르면 닫힌다"`, `"다른 창을 열면 앞의 창이 닫힌다"`.
  - `"탭으로 포커스가 오면 열리고 Escape 로 닫힌다"`, `"열려도 포커스는 버튼에 남는다"`.
  - `"버튼의 이름은 label 이다"`(`getByRole("button", { name: "체력" })`).
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/components/InfoPopover.test.tsx` → 모듈 없음으로 FAIL.
- [ ] **Step 3: 구현한다.** `popover.tsx` 는 `tooltip.tsx` 와 같은 꼴로 `import { Popover as PopoverPrimitive } from "radix-ui"` 를 감싼다(`Popover`, `PopoverTrigger`, `PopoverContent`). 창의 색은 `--popover` 토큰이고 너비는 `max-w-xs` 다. `InfoPopover` 는 `open` 을 직접 들고, 포인터의 `pointerType` 으로 마우스와 터치를 가른다. 닫을 때 120ms 를 기다려 창으로 옮겨 갈 틈을 준다. `PopoverContent` 에 `onOpenAutoFocus={(e) => e.preventDefault()}` 를 준다.
- [ ] **Step 4: 통과를 확인한다.** 테스트 PASS, `pnpm typecheck`, `pnpm lint`.
- [ ] **Step 5: 커밋한다.** `feat(frontend): 얹거나 누르면 뜨는 정보 창 부품을 더한다`

### Task 7: 이름 아래의 아이콘 줄 (`imstargg-frontend`)

**Files:**
- Create: `public/assets/icon_info_health.png`, `icon_info_attack.png`, `icon_info_super.png`, `app/brawlers/[id]/_components/BrawlerInfoIcons.tsx`, `BrawlerInfoSentence.tsx`, `tests/components/BrawlerInfoIcons.test.tsx`
- Modify: `app/brawlers/[id]/_components/BrawlerHero.tsx`, `BrawlerContent.tsx`

**Interfaces:**
- Consumes: Task 5 의 `BrawlerInfo`, Task 6 의 `InfoPopover`.
- Produces: `BrawlerInfoIcons({ info }: { info: BrawlerInfo })`, `BrawlerInfoSentence({ sentence }: { sentence: InfoSentence })`, `InfoLevel({ level }: { level: number })`(`Lv.11` 표시). `BrawlerHero` 의 props 는 `{ brawler: Brawler; info: BrawlerInfo | null }` 다.

- [ ] **Step 1: 그림을 둔다.** 메인 체크아웃의 `.assets/2026-11-28-brawler-info-icons/` 에서 `shape_hero_stat_icon_hp__6184.png` → `icon_info_health.png`, `shape_hero_stat_icon_att__6213.png` → `icon_info_attack.png`, `shape_hero_stat_icon_super__6204.png` → `icon_info_super.png` 로 복사한다(고치지 않는다. 67×59, 83×67, 66×66 이고 흰 그림에 어두운 그림자다).
- [ ] **Step 2: 실패하는 테스트를 쓴다.** 거스 시험 자료로 쓴다.
  - `"버튼 넷이 설명, 체력, 일반 공격, 특수 공격 순으로 있다"`(이름은 `"브롤러 설명"`, `"체력"`, `"일반 공격"`, `"특수 공격"`).
  - `"체력 창에 체력과 이동 속도가 있다"`(`"6600"`, `"보통"`), `"일반 공격 창에 이름과 설명과 수치 줄이 있다"`(`"피해량"` 옆에 `"2160"`, `"사정거리"` 옆에 `"초장거리"`).
  - `"수가 있는 창에만 Lv.11 이 있다"`(체력 창에는 있고, 빈칸이 없는 브롤러 설명 창에는 없다), `"모르는 값은 물음표로 보인다"`.
  - `"설명 문장이 없으면 그 버튼이 없다"`, `"attack 이 null 이면 일반 공격 버튼이 없다"`.
  - `BrawlerHero`: `"정보가 null 이면 버튼이 하나도 없다"`(`queryByRole("button")` 이 null), `"정보가 있으면 알약 아래에 아이콘 줄이 있다"`.
  - 화면에 `"레벨"`, `"알 수 없"`, `"기준"` 같은 풀이 글이 없다(`queryByText(/알 수 없|기준|레벨 11/)` 이 null).
- [ ] **Step 3: 실패를 확인한다.** `pnpm test:run tests/components/BrawlerInfoIcons.test.tsx` → FAIL.
- [ ] **Step 4: 구현한다.**
  - 아이콘 줄은 알약 줄(`div.mt-3.flex…`) 바로 아래에 같은 정렬(`justify-center sm:justify-start`)로 둔다. 버튼은 지름 28px 의 어두운 원(`#14161B`)이고 그 안에 16px 의 그림이 든다. 히어로의 배경이 역할 색과 흰색으로 갈리므로 어두운 원 위에 흰 그림을 올린다. 체력·일반 공격·특수 공격은 `<Image unoptimized>` 로 `/assets/icon_info_*.png` 를, 브롤러 설명은 lucide 의 `BookOpen`(흰색)을 쓴다.
  - 창의 내용: 브롤러 설명 창은 설명 문장. 체력 창은 `체력` 과 `이동 속도` 두 줄. 일반 공격·특수 공격 창은 이름, 설명 문장, 수치 줄. 줄은 이름(왼쪽, 흐린 글)과 값(오른쪽, 굵은 글)이다.
  - `BrawlerInfoSentence` 는 `texts` 를 이어 그린다. `value` 나 `emphasis` 인 글은 굵다. 색은 본문 글의 색이다(브랜드 옐로우는 `DESIGN.md` 가 액션·활성 전용으로 정했고 흰 창 위에서 대비가 낮다). 글 속의 줄바꿈 문자는 줄을 바꿔 그린다(`whitespace-pre-line`).
  - `InfoLevel` 은 창의 오른쪽 위에 작은 글 `Lv.{level}` 이다.
- [ ] **Step 5: 통과를 확인한다.** `pnpm test:run` 전체 PASS(`tests/unit/assets/staticAssets.test.ts` 가 새 그림의 경로를 본다), `pnpm typecheck`, `pnpm lint`.
- [ ] **Step 6: 커밋한다.** `feat(frontend): 브롤러 이름 아래에 설명·체력·공격 정보를 여는 아이콘 줄을 둔다`

### Task 8: 아이템 카드와 버피 카드의 창 (`imstargg-frontend`)

**Files:**
- Create: `app/brawlers/[id]/_components/BrawlerItemInfo.tsx`, `tests/components/BrawlerItemInfo.test.tsx`
- Modify: `src/domain/brawler/itemOwnership.ts`, `src/components/primitives/ItemSlot.tsx`, `app/brawlers/[id]/_components/BrawlerItems.tsx`, `BrawlerItemCard.tsx`, `BrawlerContent.tsx`, `tests/unit/domain/brawler/itemOwnership.test.ts`

**Interfaces:**
- Consumes: `BrawlerInfo`, `InfoPopover`, `BrawlerInfoSentence`, `InfoLevel`.
- Produces:
  - `BrawlerDisplayItem` 에 `id?: number`(가젯·스타파워·하이퍼차지·기어의 아이템 id), `buffyType?: string`(버피 카드의 유형)를 더한다.
  - `itemInfo(info: BrawlerInfo | null, item: BrawlerDisplayItem, items: BrawlerItems): ItemInfo | null` — 창에 그릴 것이 없으면 null. `ItemInfo` 는 `{ type: "gadget"; name: string; gadget: InfoGadget }`, `{ type: "starPower"; name: string; starPower: InfoStarPower }`, `{ type: "hyperCharge"; name: string; hyperCharge: InfoHyperCharge }`, `{ type: "buffy"; entries: { name: string; difference: InfoSentence }[] }` 가운데 하나다. 버피는 `entries` 가 비면 null 이다.
  - `BrawlerItems` 와 `BrawlerItemCard` 의 props 에 `info: BrawlerInfo | null` 을 더한다. `ItemSlot` 에 `showTitle?: boolean`(기본 true)을 더한다.

**창의 내용 (스펙 7.1).**

| 카드 | 내용 |
|---|---|
| 가젯 | 이름, `재사용 대기 {n}초`, 설명 문장, 버피가 있으면 `버피` 줄에 달라진 점 문장(버피의 재사용 대기를 알고 그것이 기본의 글과 다르면 그 값도) |
| 스타파워 | 이름, 설명 문장, 버피가 있으면 달라진 점 문장 |
| 하이퍼차지 | 이름, 설명 문장, `지속 시간 {n}초`, `속도 +{n}%`, `피해량 +{n}%`, `보호막 +{n}%`, 버피가 있으면 달라진 점 문장(버피의 지속 시간이 기본과 다르면 그 값도) |
| 버피(유형 하나) | 그 유형에 속한 아이템마다 아이템 이름과 달라진 점 문장. `GADGET` 은 가젯들, `STAR_POWER` 는 스타파워들, `HYPER_CHARGE` 는 하이퍼차지 |
| 기어 | 창이 없다 |

버피 줄의 수치는 버피의 값을 알 때만 적는다. 기본을 모르고 버피를 알면 적는다(23000514: 기본 `?초`, 버피 줄에 `재사용 대기 26초`. 23000919: 버피 줄에 `지속 시간 7초`). 기본을 알고 버피를 모르면 적지 않는다(23000513: 기본 `16초`, 버피 줄에는 달라진 점 문장만). 버피 줄에 `?` 를 그리지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 거스·러프스 시험 자료와, 그 아이템 id 를 가진 `BrawlerItems` 상수로 쓴다.
  - `itemOwnership.test.ts`: `"아이템 카드에 아이템 id 가 실린다"`, `"버피 카드에 유형이 실린다"`.
  - `"문서에 있는 가젯의 카드는 버튼이고 얹으면 설명이 보인다"`(23000514: `"520"` 이 보인다), `"모르는 값은 물음표다"`(23000513 의 설명), `"재사용 대기를 모르면 물음표 초다"`.
  - `"버피가 있는 아이템의 창에 달라진 점이 있다"`, `"버피의 재사용 대기가 기본과 같으면 버피 줄에 값을 적지 않는다"`, `"기본을 모르고 버피를 알면 버피 줄에 값을 적는다"`(23000514: `"재사용 대기 26초"`), `"버피의 값을 모르면 버피 줄에 수치도 물음표도 없다"`(23000513), `"버피가 없는 브롤러의 창에는 버피 줄이 없다"`(러프스).
  - `"하이퍼차지 창에 지속 시간과 세 증가 수치가 있다"`(`"속도 +20%"`, `"피해량 +5%"`, `"보호막 +5%"`).
  - `"버피 카드를 열면 그 유형의 아이템 이름과 달라진 점이 모여 있다"`(가젯 버피: `"유령 팡팡"`, `"넉백 유령"`).
  - `"문서에 없는 아이템의 카드는 버튼이 아니고 지금 모습 그대로다"`, `"문서에만 있는 아이템은 어디에도 그려지지 않는다"`, `"기어 카드는 버튼이 아니다"`, `"정보가 null 이면 버튼이 하나도 없다"`.
  - `"창이 있는 카드의 그림에는 title 이 없다"`(네이티브 툴팁이 창과 겹치지 않게 한다), `"창이 없는 카드의 그림에는 title 이 그대로 있다"`.
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/components/BrawlerItemInfo.test.tsx tests/unit/domain/brawler` → FAIL.
- [ ] **Step 3: 구현한다.** `buildBrawlerItemGroups` 가 카드를 만들 때 `id` 와 `buffyType` 을 채운다. `BrawlerContent` → `BrawlerItems` → `ItemSection` → `BrawlerItemCard` 로 `info` 를 내린다. `BrawlerItemCard` 는 `itemInfo(…)` 가 null 이 아니면 카드 전체를 `InfoPopover` 의 `trigger` 로 넣고(`triggerClassName` 으로 카드의 자리와 왼쪽 정렬을 지킨다) `ItemSlot` 에 `showTitle={false}` 를 준다. null 이면 지금의 `div` 를 그대로 그린다. 보유율 막대와 수는 바꾸지 않는다.
- [ ] **Step 4: 통과를 확인한다.** `pnpm test:run` 전체 PASS, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
- [ ] **Step 5: 눈으로 본다.** 로컬에서 백엔드(`local` 프로필)와 프런트를 띄우고, Task 4 의 도구로 예시 문서 둘을 로컬 관리자에 올린 뒤 `/brawlers/16000061`, `/brawlers/16000044`, 문서가 없는 브롤러 하나를 연다. 좁은 화면(375px)에서 창이 화면 밖으로 나가지 않는지, 문서가 없는 브롤러가 지금과 같은지 본다. 띄울 수 없으면 건너뛰고 건너뛰었다고 보고한다. 아이콘 셋이 게임 정보 화면의 것과 같은지는 화면 파일이 리포에 없어 구현자가 대조할 수 없다. 사용자에게 확인을 구한다고 보고에 적는다(스펙 7.1).
- [ ] **Step 6: 커밋한다.** `feat(frontend): 가젯·스타파워·하이퍼차지·버피 카드에서 설명 창을 연다`

### Task 9: 함께 고치는 문서

**Files:**
- Create: `docs/superdomain/adr/{실행일 yyyy-MM-dd}-brawler-info-stored-as-document.md`
- Modify: `docs/superdomain/DOMAIN.md`, `.claude/skills/asset-collect/references/source-terms.md`, `docs/superpowers/specs/2026-11-28-brawler-info-design.md`

- [ ] **Step 1: 도메인 정의를 고친다.** `DOMAIN.md` 의 brawler 하위 도메인 줄을 "브롤러와 아이템(스타파워·가젯·기어·하이퍼차지·버피)의 기준정보, 브롤러 정보(설명·수치)"로 고친다. 클래스 이름과 구현 세부는 적지 않는다. "관리자가 등록한다"는 규칙은 그대로다.
- [ ] **Step 2: 결정 기록을 쓴다.** 기존 ADR 의 머리 형식을 따른다. 결정은 하나다: "브롤러 정보를 브롤러마다 문서 하나로 통째 저장한다". 이유, 버린 안(기존 등록부에 얹기, 문장에 수치를 넣어 언어별로 완성해 담기, 프런트에 파일로 두기), 비용(속의 모양을 백엔드가 보장하지 않는다, 문장 하나를 고쳐도 문서를 통째로 다시 올린다)은 스펙 3장에서 옮긴다. 코드 이름과 절차는 적지 않는다.
- [ ] **Step 3: 출처 문서를 고친다.** `source-terms.md` 에 장 "5. 게임의 설명 문장과 정보 화면의 아이콘"을 더한다. 스펙 10장의 다섯 항목을 적는다: 설명 문장을 그대로 싣는 판단과 싣는 양, 확인하지 못한 것(이용약관의 정보 취득 조항과의 관계)과 법률 판단이 아니라는 것, 위키와 다른 사이트의 문장을 가져오지 않는 것은 그대로라는 것, 아이콘 줄에 게임 파일의 그림 셋을 쓰는 판단, 수치·설명에 BrawlAPI 원본 데이터를 쓰지 않는 이유. 1장의 표에 게임 데이터 행의 쓰임을 "이름, 설명 문장, 수치"로 고친다. 읽은 날짜를 적는다.
- [ ] **Step 4: 설계 문서에 계획을 잇는다.** 머리의 "관련" 아래에 두 계획의 링크를 한 줄로 더한다.
- [ ] **Step 5: 커밋한다.** `docs: 브롤러 정보의 도메인 정의·결정 기록·출처 판단을 적는다`

### Task 10: 수집 스킬의 남은 다듬기 (`.claude/skills/brawler-info`)

첫째 계획의 마지막 재검토가 Minor 로 남긴 넷이다. 문서에 값이 들어가는 길은 아니다. 다른 태스크와 얽히지 않으므로 먼저 해도 된다.

**Files:**
- Modify: `.claude/skills/brawler-info/scripts/report.py`, `evidence.py`, `expression.py`, `test_report.py`, `test_evidence.py`(또는 `test_collect.py`), `test_expression.py`, `SKILL.md`, `references/rules.md`

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `test_report.py`: `"읽는 규칙이 없는 수치 자리의 근거를 적을 곳은 manual-values.json 이다"`(`basis` Note 의 `of` 가 `"figure"` 이고 `rule` 이 None 인 자리의 화면 기록. 지금은 `meanings.json·manual-values.json` 이 나온다. 뜻 줄은 빈칸만 채운다). `VALUE`·이름 꼴 빈칸은 그대로 `meanings.json·manual-values.json` 이다.
  - `test_expression.py`: `"변환의 by 가 0 이 아닌 수가 아니면 ValueError 다"`(`"20"`, `0`, `True`, `None`).
  - `test_collect.py`: `"근거 화면의 대상이 게임 데이터에 없어 문서에서 빠졌으면 이유에 그렇게 적는다"`(전체 수집, 등록됐지만 게임 데이터에 없는 아이템의 화면을 규칙이 근거로 든다. 2 로 끝나고 이유 줄이 "대상 id 를 잘못 적었거나, 등록됐지만 게임 데이터에 없어 문서에서 빠졌다"를 알려 준다).
- [ ] **Step 2: 실패를 확인한다.** `(cd .claude/skills/brawler-info/scripts && python3 -B -W error -m unittest test_report test_expression test_collect)` → FAIL.
- [ ] **Step 3: 구현한다.** `report.py` 의 "근거를 적을 곳"은 Note 의 `of` 로 수치 자리와 빈칸을 가른다. `expression.py` 는 낱말 규칙을 읽을 때 `by` 의 꼴을 본다(`bool` 은 수로 치지 않는다). `evidence.py` 의 이유 줄을 고친다.
- [ ] **Step 4: 안내를 고친다.** `references/rules.md` 의 화면 기록 키 표와 `SKILL.md` 의 "새 화면을 받았을 때" 1단계가 `buffy` 를 "버피가 적용된 계정의 화면이면 `true`"라고 적은 것을, 같은 절의 불변식대로 고친다: `buffy` 는 그 값의 자리가 버피 상태의 자리(`buffy.` 로 시작)인지이고, 버피가 적용된 계정에서 찍었어도 기본 자리(`health`, `cooldown`, `description.<빈칸>`)의 값은 `false` 다. 예외는 하이퍼차지의 세 퍼센트 자리다. `rules.md` 의 "대상이 만든 문서에 없다" 설명에 등록됐지만 게임 데이터에 없는 경우를 더한다. `report.py` 의 docstring 과 `SKILL.md` 의 "근거를 적을 곳" 설명을 Step 3 에 맞춘다.
- [ ] **Step 5: 통과를 확인한다.** `(cd .claude/skills/brawler-info/scripts && python3 -B -W error -m unittest)` 전체 PASS. 실데이터 전체 수집(`python3 -B collect.py --version 70.648 --commit 437af4bf141583719a77f4fc83d8763154191484 --out <스크래치>`)이 종료 0 이고 표준 출력이 `seen 6 · computed 836 · unknown 1513` 그대로이며, 예시 문서 둘이 바이트 그대로다.
- [ ] **Step 6: 커밋한다.** `fix(skills): 근거를 적을 곳과 변환 규칙의 꼴, 화면 기록 안내를 바로잡는다`
