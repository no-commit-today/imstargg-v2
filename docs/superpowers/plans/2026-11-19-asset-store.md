# 에셋 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프론트 정적 이미지 둘을 갱신하고, 플레이어 아이콘과 클럽 배지를 우리 스토리지에 등록해 API 와 화면에 싣는 길(유형, 업로드 API, 미등록 조회, 응답, 화면, 묶음 받기와 올리기 도구)을 만든다.

**Architecture:** `brawlstars_image` 에 유형 둘을 더한다. `core-admin` 은 유형과 id 를 받는 업로드 API 와 미등록 조회를 주고, `core-api` 는 유형별 "id → 주소" 표를 로컬 캐시에 두고 다섯 응답에 nullable 주소를 싣는다. 프론트는 주소가 있으면 이미지를, 없으면 지금의 대체 표시를 그린다. 수집 스킬이 묶음을 받고 `imstargg-tools/bin/asset-store` 가 로컬 관리자 API 로 올린다.

**Tech Stack:** Kotlin, Spring Boot 4, JPA(Hibernate 7), Caffeine, H2(테스트), JUnit 5, AssertJ, springmockk / Next.js 15, React 19, TypeScript, Vitest, Testing Library / Python 3 표준 라이브러리(unittest).

**Spec:** [docs/superpowers/specs/2026-11-19-asset-store-design.md](../specs/2026-11-19-asset-store-design.md). 2장의 결정과 6장의 이름·경로를 그대로 쓴다.

## Global Constraints

- **운영에 쓰지 않는다.** 운영 스토리지 업로드와 운영 DB 쓰기는 이 계획에 없다. 로컬 확인은 `local` 프로필과 로컬 컨테이너에만 한다. 운영 DB 는 조회도 더 하지 않는다.
- **내려받지 않는다.** 필요한 파일 셋은 이미 받았다(메인 체크아웃 `/Users/choyoungrae/Projects/imstargg-v2/.assets/2026-11-19-frontend-static/frontend/assets/`). 테스트는 네트워크를 대역으로 바꾼다. 플레이어 아이콘 묶음은 받지 않는다.
- **받은 파일은 고치지 않는다 (스펙 5장).** 복사만 한다.
- **스토리지 키 (스펙 2.2-c):** `player/icon/{id}.{ext}`, `club/badge/{id}.{ext}`. 유형 이름은 `PLAYER_ICON`, `CLUB_BADGE`.
- **응답 필드 (스펙 2.2-h):** `iconImageUrl`, `badgeImageUrl`. nullable 이고 `iconId`, `badgeId` 는 그대로 둔다. 프론트 매퍼는 필드가 없어도 null 로 받는다.
- **대체 표시 (스펙 2.2-i):** 주소가 null 이면 화면은 지금과 똑같이 보인다. `onError` 를 넣지 않는다.
- **행마다 조회하지 않는다 (스펙 2.2-g).** 한 조회에 주소 표를 한 번만 받는다.
- **기존 세 서비스의 `doUpdateImage` 와 기존 업로드 API 를 고치지 않는다 (스펙 2.2-e).**
- **마이그레이션과 `schema.sql` 변경이 없다 (스펙 6.1).**
- **기존 테스트의 기대값을 바꾸지 않는다.** 타입이 바뀌어 고치는 것과, 파일 이름이 바뀐 정적 이미지의 경로를 고치는 것은 된다.
- **새 테스트 픽스처에 실제 플레이어의 태그와 이름을 넣지 않는다.** `#AAA1`, `alpha1` 처럼 지어낸 값을 쓴다.
- **이름:** `docs/superglossary/glossary.md` 의 표준 영문을 쓴다(아이콘 icon, 배지 badge, 이미지 image, 대상 target, 등록 register·미등록 unregistered, 업로드 upload, 저장 store, 수집 collect, 수정 update).
- **백엔드 규칙:** 파일당 클래스 하나, 인자가 셋 이상이면 이름 붙인 인자, `kotlin-logging`. 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다. 테스트 DB 는 H2 이고 CI 에 Redis 가 없다.
- **백엔드 검사:** `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- **프론트 검사:** `imstargg-frontend` 에서 `pnpm typecheck`, `pnpm lint`, `pnpm test:run`, `pnpm build`. `pnpm` 이 "env: node" 로 죽으면 `/opt/homebrew/bin/pnpm` 을 쓴다.
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 빈 줄을 두고 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 붙인다. 커밋 시각은 손대지 않는다. push 와 PR 은 하지 않는다. 결과물 폴더(`.assets`)와 내려받은 파일을 리포의 `public/assets` 밖에 커밋하지 않는다.

## Review Focus

1. 옛 백엔드처럼 주소 필드가 아예 없는 응답을 받아도 프론트가 null 로 받고 대체 표시를 그려야 한다. → Task 7
2. 묶음에서 한 항목이 실패해도 나머지가 끝까지 가야 한다. 받기(`fetch --resume`)와 올리기(`asset-store`) 둘 다다. → Task 9, Task 10
3. 다른 유형에 같은 id 로 등록된 이미지가 아이콘·배지의 주소나 미등록 계산에 섞이면 안 된다. → Task 4, Task 5
4. 결과물 폴더에 `manifest.json` 이 없거나, 적힌 파일이 지워졌거나, 관리자에 연결할 수 없을 때 도구가 스택 트레이스 대신 이유를 내고 0 이 아닌 코드로 끝나야 한다. → Task 10
5. 확장자가 없는 파일 이름, 모르는 유형, 미등록 조회를 받지 않는 유형으로 관리자 API 를 부르면 400 이어야 한다(500 이 아니다). → Task 3, Task 4

## 파일 구성

| 곳 | 새 파일 | 고치는 파일 |
|---|---|---|
| `imstargg-frontend` (정적) | `public/assets/icon_trophy.webp`, `public/assets/icon_club_league_masters.webp`, `tests/unit/assets/staticAssets.test.ts` | `Trophy.tsx`, `BrawlerTrophy.tsx`, `SearchHistoryDropdown.tsx`, `ClubHeader.tsx`, `ClubRankingList.tsx`, `PlayerHero.tsx`, `domain/statistics/enums.ts`, `StatsFilterSelector.tsx`, `TrophyRangeSelector.tsx`, `app/styles/app.css`, 트로피 테스트 둘. 지우는 파일: `icon_trophy.png`, `icon_club_league_masters.png` |
| `infrastructure/db-core` | 테스트 `BrawlStarsImageEntityTest.kt`, `ImageTargetIdQueryTest.kt` | `BrawlStarsImageType.kt`, `BrawlStarsImageEntity.kt`, JPA 리포지토리 여섯 |
| `core/core-admin` | `application/ImageService.kt`, `application/ImageTargetReader.kt`, `controller/ImageController.kt`, `response/ImageResponse.kt`, `response/UnregisteredImagesResponse.kt`, 테스트 셋 | `DashboardService.kt`, `DashboardSummaryResponse.kt` |
| `core/core-api` | `application/brawlstars/BrawlStarsImageRepository.kt`, `BrawlStarsImageRepositoryWithCache.kt`, 테스트 둘 | `CacheNames.kt`, `CacheConfig.kt`, 도메인 모델 다섯, 리포지토리 셋, 응답 다섯 |
| `imstargg-frontend` (화면) | `src/components/primitives/ClubBadge.tsx`, 테스트 | `api/types.ts`, 도메인 타입·매퍼 셋, `PlayerAvatar.tsx`, 화면 여섯, 테스트 |
| `imstargg-admin-frontend` | — | `lib/types.ts`, `app/page.tsx` |
| `.claude/skills/asset-collect` | — | `scripts/asset.py`, `scripts/test_asset.py`, `SKILL.md`, `references/sources.md`, `references/source-terms.md` |
| `imstargg-tools` | `bin/asset-store`, `tests/test_asset_store.py` | `AGENTS.md`, `README.md` |
| 문서 | — | `docs/superglossary/glossary.md`, 설계 문서(상태·계획 링크) |

---

### Task 1: 정적 이미지 반영

**Files:**
- Create: `imstargg-frontend/public/assets/icon_trophy.webp`, `imstargg-frontend/public/assets/icon_club_league_masters.webp`, `imstargg-frontend/tests/unit/assets/staticAssets.test.ts`
- Delete: `imstargg-frontend/public/assets/icon_trophy.png`, `imstargg-frontend/public/assets/icon_club_league_masters.png`
- Modify: `src/components/primitives/Trophy.tsx`, `src/components/primitives/BrawlerTrophy.tsx`, `src/components/shared/SearchHistoryDropdown.tsx`, `app/clubs/[tag]/_components/ClubHeader.tsx`, `src/components/ranking/ClubRankingList.tsx`, `app/players/[tag]/_components/PlayerHero.tsx`, `src/domain/statistics/enums.ts`, `app/_components/statistics/StatsFilterSelector.tsx`, `app/_components/statistics/TrophyRangeSelector.tsx`, `app/styles/app.css`, `tests/unit/components/primitives/Trophy.test.tsx`, `tests/unit/components/primitives/BrawlerTrophy.test.tsx`

**Interfaces:**
- Produces: 정적 경로 `/assets/icon_trophy.webp`, `/assets/icon_club_league_masters.webp`. Task 7 의 배지 컴포넌트가 뒤의 것을 대체 그림으로 쓴다.

- [ ] **Step 1: 의존성을 설치한다.** `imstargg-frontend` 에서 `pnpm install --frozen-lockfile`. 워크트리에 `node_modules` 가 없다.
- [ ] **Step 2: 실패하는 테스트를 쓴다.** `tests/unit/assets/staticAssets.test.ts`:
  - `src` 와 `app` 아래의 `.ts`, `.tsx`, `.css` 를 읽어 정규식 `/assets/[A-Za-z0-9_.\- ]+\.(?:png|webp|svg)` 에 걸리는 경로를 모은다. 각 경로가 `public` 아래에 실제로 있어야 한다(`"코드가 가리키는 정적 이미지가 모두 public 에 있다"`).
  - `src/domain/brawler/roleMeta.ts` 의 `ROLE_META` 값마다 `public/assets/{icon}` 이 있어야 한다.
  - `icon_trophy.png`, `icon_club_league_masters.png` 를 가리키는 곳이 없어야 한다(`"옛 png 를 가리키는 곳이 없다"`).
  - 트로피 테스트 둘의 기대 경로를 `/assets/icon_trophy.webp` 로 고친다.
- [ ] **Step 3: 실패를 확인한다.** `pnpm test:run tests/unit/assets tests/unit/components/primitives` → 옛 png 참조와 경로 불일치로 FAIL.
- [ ] **Step 4: 파일을 바꾼다.** 메인 체크아웃의 받은 파일 둘(`icon_trophy.webp`, `icon_club_league_masters.webp`)을 `public/assets/` 로 복사하고 옛 png 둘을 `git rm` 한다. `icon_ranked_front.webp` 는 복사하지 않는다(스펙 2.2-a).
- [ ] **Step 5: 참조를 고친다.** 위 Modify 목록의 `icon_trophy.png` → `icon_trophy.webp`(여덟 곳), `icon_club_league_masters.png` → `icon_club_league_masters.webp`(세 곳). `enums.ts` 의 KDoc 에 적힌 파일 이름도 고친다.
- [ ] **Step 6: 트로피의 비율을 지킨다 (스펙 2.2-b).** `app/styles/app.css` 의 `.trophy img` 에 `object-fit: contain` 을 더한다. `SearchHistoryDropdown.tsx` 의 트로피 `Image`, `ClubHeader.tsx` 의 통계 아이콘 `Image`, `StatsFilterSelector.tsx` 와 `TrophyRangeSelector.tsx` 의 구간 아이콘 `Image` 에 `style={{ objectFit: "contain" }}`(이미 `className` 으로 주는 곳은 `object-contain`)을 준다. 이미 주고 있는 곳은 그대로 둔다.
- [ ] **Step 7: 통과를 확인한다.** `pnpm test:run` 전체 PASS, `pnpm typecheck`, `pnpm lint` 통과.
- [ ] **Step 8: 커밋한다.** `feat(frontend): 트로피 아이콘을 새 그림으로 바꾸고 클럽 그림을 webp 로 둔다`

### Task 2: 이미지 유형과 등록 대상 조회 (`db-core`), 용어 사전

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageType.kt`, `BrawlStarsImageEntity.kt`, `player/repository/PlayerJpaRepository.kt`, `player/repository/ClubMemberJpaRepository.kt`, `player/repository/ClubJpaRepository.kt`, `ranking/repository/PlayerRankingItemJpaRepository.kt`, `ranking/repository/BrawlerRankingItemJpaRepository.kt`, `ranking/repository/ClubRankingItemJpaRepository.kt`, `docs/superglossary/glossary.md`
- Test: `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageEntityTest.kt`, `.../brawlstars/repository/ImageTargetIdQueryTest.kt`

**Interfaces:**
- Produces:
  - `BrawlStarsImageType.PLAYER_ICON`, `BrawlStarsImageType.CLUB_BADGE`
  - `PlayerJpaRepository.findDistinctIconBrawlStarsIds(): List<Long>`
  - `ClubMemberJpaRepository.findDistinctIconBrawlStarsIds(): List<Long>`
  - `PlayerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds(): List<Long>`
  - `BrawlerRankingItemJpaRepository.findDistinctPlayerIconBrawlStarsIds(): List<Long>`
  - `ClubJpaRepository.findDistinctBadgeBrawlStarsIds(): List<Long>`
  - `ClubRankingItemJpaRepository.findDistinctBadgeBrawlStarsIds(): List<Long>`

- [ ] **Step 1: 용어 사전을 고친다.** `superglossary:glossary` 스킬로 업로드(upload, "파일을 저장소로 올림")를 더하고, 등록(register)의 설명에 활용형 unregistered(미등록)를 적는다.
- [ ] **Step 2: 실패하는 테스트를 쓴다.**
  - `BrawlStarsImageEntityTest`(단위): `storedName(PLAYER_ICON, 28000000, "png") == "player/icon/28000000.png"`, `storedName(CLUB_BADGE, 8000000, "png") == "club/badge/8000000.png"`, 기존 유형 하나(`GADGET` → `gadget/23000255.webp`)도 함께 고정한다.
  - `ImageTargetIdQueryTest : DbCoreContextTest`: 테이블마다 같은 id 를 가진 행 둘과 다른 id 를 가진 행 하나를 넣고, 여섯 조회가 각각 중복 없는 두 값을 돌려주는지 본다(`containsExactlyInAnyOrder`). 픽스처는 `aPlayerEntity().withIconBrawlStarsId(...)` 등 `testFixtures` 의 것을 쓴다.
- [ ] **Step 3: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests "*BrawlStarsImageEntityTest" --tests "*ImageTargetIdQueryTest"` → 컴파일 실패.
- [ ] **Step 4: 구현한다.** enum 값 둘, `storedName` 의 분기 둘, 리포지토리의 JPQL `@Query("select distinct …")` 여섯. 랭킹 항목은 임베디드 경로(`i.player.iconBrawlStarsId`)로 읽는다.
- [ ] **Step 5: 통과를 확인한다.** 같은 명령 PASS. `./gradlew ktlintFormat ktlintCheck`.
- [ ] **Step 6: 커밋한다.** `feat(backend): 이미지 유형에 플레이어 아이콘과 클럽 배지를 더하고 등록 대상 id 를 읽는다`

### Task 3: 업로드 API 와 등록 목록 (`core-admin`)

**Files:**
- Create: `imstargg-backend/core/core-admin/src/main/kotlin/com/imstargg/core/admin/application/ImageService.kt`, `controller/ImageController.kt`, `response/ImageResponse.kt`
- Test: `imstargg-backend/core/core-admin/src/test/kotlin/com/imstargg/core/admin/application/ImageServiceTest.kt`, `controller/ImageControllerTest.kt`

**Interfaces:**
- Consumes: Task 2 의 유형, 기존 `ImageStorageService`, `ImageUpdate`, `toImageUpdate()`, `CloudFrontProperties`, `BrawlStarsImageJpaRepository`.
- Produces:
  - `ImageService.updateImage(type: BrawlStarsImageType, brawlStarsId: Long, update: ImageUpdate)`
  - `ImageService.findAll(type: BrawlStarsImageType): List<ImageResponse>` (id 오름차순)
  - `data class ImageResponse(val brawlStarsId: Long, val imageUrl: String)`
  - `PUT /images/{type}/{brawlStarsId}` (multipart `file`) → 200, `GET /images?type={type}` → `List<ImageResponse>`

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 두 테스트 모두 `CoreAdminContextTest` 를 잇고, 스토리지는 `@MockkBean(relaxed = true) ImageStorageService` 로 바꾼다. 두 클래스가 한 컨텍스트를 쓰도록 애너테이션 구성을 같게 한다(`@AutoConfigureMockMvc` 포함).
  - `ImageServiceTest`
    - `올리면 유형의 키로 저장하고 행을 만든다`: `updateImage(PLAYER_ICON, 28000001, png)` 뒤 `upload("player/icon/28000001.png", any(), "image/png")` 가 한 번 불리고, 행의 `storedName` 이 같다.
    - `같은 id 를 다시 올리면 행이 하나로 남는다`.
    - `확장자가 바뀌면 옛 파일을 지운다`: png 뒤 webp → `delete("player/icon/28000001.png")` 한 번, 행의 키는 `.webp`.
    - `확장자가 같으면 지우지 않는다`.
    - `스토리지가 실패하면 행을 만들지 않는다`: `upload` 가 던지게 하고 예외와 행 0개를 본다.
    - `옛 파일 지우기가 실패해도 등록은 성공한다`.
    - `등록 목록은 그 유형만 id 순으로 준다`: `PLAYER_ICON` 둘과 `GADGET` 하나(같은 id)를 넣고 `findAll(PLAYER_ICON)` 이 둘만, 주소 `{baseUrl}/player/icon/{id}.png` 로 준다.
  - `ImageControllerTest`(MockMvc)
    - `PUT /images/PLAYER_ICON/28000001` 에 `MockMultipartFile("file", "28000001.png", "image/png", bytes)` → 200, 행이 생긴다.
    - `PUT /images/CLUB_BADGE/8000001` → 키가 `club/badge/8000001.png`.
    - 확장자가 없는 파일 이름 → 400. 모르는 유형(`/images/NOPE/1`) → 400.
    - `GET /images?type=PLAYER_ICON` → `$[0].brawlStarsId`, `$[0].imageUrl`.
- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test --tests "*ImageServiceTest" --tests "*ImageControllerTest"` → 컴파일 실패.
- [ ] **Step 3: `ImageService` 를 구현한다.** 클래스에 `@Transactional` 을 붙이지 않는다. `updateImage` 의 순서는 스펙 6.2 다: 키 계산 → 스토리지 업로드(트랜잭션 밖) → `TransactionTemplate` 안에서 기존 행 조회·삭제·flush·저장 → 옛 키가 다르면 `imageStorageService.deleteAfterCommit(옛 키)`(트랜잭션이 없으면 바로 지우고 실패는 경고로 남기는 기존 확장 함수다). KDoc 에 "외부 호출을 트랜잭션 밖에 두려고 `doUpdateImage` 와 순서가 다르다"는 이유를 적는다.
- [ ] **Step 4: `ImageController` 와 `ImageResponse` 를 구현한다.** `type` 은 `@PathVariable`·`@RequestParam` 의 enum 변환에 맡긴다.
- [ ] **Step 5: 통과를 확인한다.** 같은 명령 PASS. `./gradlew ktlintFormat ktlintCheck`.
- [ ] **Step 6: 커밋한다.** `feat(core-admin): 유형과 id 로 이미지를 올리는 API 를 더한다`

### Task 4: 미등록 조회와 대시보드 (`core-admin`)

**Files:**
- Create: `application/ImageTargetReader.kt`, `response/UnregisteredImagesResponse.kt`
- Modify: `application/ImageService.kt`, `controller/ImageController.kt`, `application/DashboardService.kt`, `response/DashboardSummaryResponse.kt`
- Test: `application/ImageServiceTest.kt`, `controller/ImageControllerTest.kt`(더하기), `application/DashboardServiceTest.kt`(새로)

**Interfaces:**
- Consumes: Task 2 의 조회 여섯, Task 3 의 `ImageService`.
- Produces:
  - `ImageTargetReader.TARGET_TYPES: Set<BrawlStarsImageType>` = `PLAYER_ICON`, `CLUB_BADGE`
  - `ImageTargetReader.findTargetIds(type: BrawlStarsImageType): Set<Long>` (`TARGET_TYPES` 밖이면 `IllegalArgumentException`)
  - `ImageService.findUnregistered(type: BrawlStarsImageType): UnregisteredImagesResponse`
  - `data class UnregisteredImagesResponse(val type: BrawlStarsImageType, val targetCount: Int, val registeredCount: Int, val unregisteredBrawlStarsIds: List<Long>)`. `registeredCount` 는 대상 가운데 등록된 수다.
  - `GET /images/unregistered?type={type}`
  - `DashboardSummaryResponse` 의 새 필드 `playerIconTotal`, `playerIconWithImage`, `clubBadgeTotal`, `clubBadgeWithImage`(모두 `Int`)

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `ImageServiceTest`
    - `플레이어 아이콘의 미등록은 네 테이블의 id 에서 등록된 것을 뺀 것이다`: 플레이어 1, 클럽 멤버 2, 플레이어 랭킹 3, 브롤러 랭킹 4(id 는 서로 다르게, 하나는 두 테이블에 겹치게)를 넣고 그중 하나를 `PLAYER_ICON` 으로 등록한다. `targetCount`, `registeredCount == 1`, `unregisteredBrawlStarsIds` 가 오름차순인지 본다.
    - `다른 유형으로 등록된 같은 id 는 등록으로 세지 않는다`: 같은 id 를 `GADGET` 으로만 등록 → 여전히 미등록.
    - `대상에 없는 id 의 등록은 세지 않는다`: 대상에 없는 id 를 `PLAYER_ICON` 으로 등록 → `registeredCount` 에 들어가지 않는다.
    - `클럽 배지의 미등록은 클럽과 클럽 랭킹의 id 에서 뺀 것이다`.
  - `ImageControllerTest`: `GET /images/unregistered?type=PLAYER_ICON` → 200 과 네 필드. `type=GADGET` → 400. `type=NOPE` → 400.
  - `DashboardServiceTest`: 아이콘 대상 셋 중 하나, 배지 대상 둘 중 둘을 등록 → `playerIconTotal == 3`, `playerIconWithImage == 1`, `clubBadgeTotal == 2`, `clubBadgeWithImage == 2`. 기존 필드 하나(`brawlerTotal`)가 그대로 나오는지도 본다.
- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test --tests "*ImageServiceTest" --tests "*ImageControllerTest" --tests "*DashboardServiceTest"`.
- [ ] **Step 3: `ImageTargetReader` 를 구현한다.** `@Component`, 읽기 전용 트랜잭션. 아이콘은 네 조회의 합, 배지는 두 조회의 합이다.
- [ ] **Step 4: `findUnregistered`, 컨트롤러, 대시보드를 구현한다.** 받지 않는 유형은 컨트롤러가 `ResponseStatusException(BAD_REQUEST)` 로 바꾼다. 대시보드는 이미 읽어 둔 `existingImages` 집합과 `ImageTargetReader` 로 센다.
- [ ] **Step 5: 통과를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test` 전체 PASS. `./gradlew ktlintFormat ktlintCheck`.
- [ ] **Step 6: 커밋한다.** `feat(core-admin): 미등록 아이콘·배지 조회와 대시보드 숫자를 더한다`

### Task 5: 주소 표와 캐시 (`core-api`)

**Files:**
- Create: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BrawlStarsImageRepository.kt`, `BrawlStarsImageRepositoryWithCache.kt`
- Modify: `core/config/CacheNames.kt`, `core/config/CacheConfig.kt`
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/application/brawlstars/BrawlStarsImageRepositoryTest.kt`

**Interfaces:**
- Produces:
  - `CacheNames.BRAWLSTARS_IMAGE = "brawlStarsImage"` (Caffeine 관리자에 등록)
  - `BrawlStarsImageRepository.findPlayerIconImageUrls(): Map<BrawlStarsId, String>`, `findClubBadgeImageUrls(): Map<BrawlStarsId, String>`
  - `BrawlStarsImageRepositoryWithCache` 의 같은 이름 두 메서드. 캐시 키는 `'playerIconImageUrls'`, `'clubBadgeImageUrls'` 다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `BrawlStarsImageRepositoryTest : CoreApiContextTest`. `@BeforeEach` 에서 `cleanUp.all()` 과 `cacheManager.getCache(CacheNames.BRAWLSTARS_IMAGE)?.clear()`.
  - `아이콘 표는 PLAYER_ICON 행만 주소로 바꾼다`: `PLAYER_ICON` 28000001(`player/icon/28000001.png`), `CLUB_BADGE` 8000001, `GADGET` 28000001 을 넣는다. 아이콘 표는 키 하나, 값은 `{baseUrl}/player/icon/28000001.png`. 배지 표는 8000001 하나.
  - `캐시 래퍼는 표를 다시 읽지 않는다`: 래퍼로 한 번 읽고, 행을 더한 뒤 다시 읽어도 같은 표다. 캐시를 비우면 새 행이 보인다.
- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*BrawlStarsImageRepositoryTest"`.
- [ ] **Step 3: 구현한다.** 리포지토리는 `findAllByTypeIn(listOf(type))` 으로 읽어 `associate` 한다. 래퍼는 `BrawlerRepositoryWithCache` 와 같은 모양이다. 캐시 이름을 `caffeineCacheManager` 의 목록에 더한다.
- [ ] **Step 4: 통과를 확인한다.** 같은 명령 PASS. `./gradlew ktlintFormat ktlintCheck`.
- [ ] **Step 5: 커밋한다.** `feat(core-api): 플레이어 아이콘과 클럽 배지의 주소 표를 읽어 캐시한다`

### Task 6: 응답에 주소 싣기 (`core-api`)

**Files:**
- Modify: `domain/brawlstars/player/Player.kt`, `ClubMember.kt`, `Club.kt`, `domain/brawlstars/ranking/RankingPlayer.kt`, `ClubRanking.kt`, `application/brawlstars/PlayerRepository.kt`, `RankingRepository.kt`, `ClubRepository.kt`, `api/controller/v1/response/PlayerResponse.kt`, `RankingPlayerResponse.kt`, `ClubMemberResponse.kt`, `ClubResponse.kt`, `ClubRankingResponse.kt`, 생성자를 직접 부르는 테스트
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/application/brawlstars/IconAndBadgeImageUrlTest.kt`, `.../api/controller/v1/response/IconAndBadgeImageUrlResponseTest.kt`

**Interfaces:**
- Consumes: Task 5 의 `BrawlStarsImageRepositoryWithCache`.
- Produces: `Player.iconImageUrl: String?`, `RankingPlayer.iconImageUrl: String?`, `ClubMember.iconImageUrl: String?`, `Club.badgeImageUrl: String?`, `ClubRanking.badgeImageUrl: String?`. 응답 다섯에 같은 이름의 `String?` 필드. JSON 에 `iconImageUrl`, `badgeImageUrl` 로 나간다. Task 7 이 이 이름을 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `IconAndBadgeImageUrlTest : CoreApiContextTest`. `@BeforeEach` 와 `@AfterEach` 에서 캐시를 비운다(다른 테스트 클래스에 표가 남지 않게).
    - `PlayerRepository.find`: 아이콘이 등록된 플레이어는 주소, 등록되지 않은 플레이어는 null.
    - `PlayerRepository.searchByName`: 두 명 중 한 명만 주소가 있다.
    - `ClubRepository.find`: 배지 주소와, 멤버 둘 중 한 명의 아이콘 주소.
    - `ClubRepository.searchByName`: 클럽마다 배지 주소가 맞게 붙는다.
    - `RankingRepository.findPlayerRankings`, `findBrawlerRankings`: 항목의 `player.iconImageUrl`.
    - `RankingRepository.findClubRankings`: `badgeImageUrl`.
    - `같은 id 가 다른 유형으로만 등록돼 있으면 null 이다`.
  - `IconAndBadgeImageUrlResponseTest`(단위): 다섯 `Response.of(...)` 가 주소를 옮기고 null 을 null 로 둔다.
- [ ] **Step 2: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests "*IconAndBadgeImageUrl*"` → 컴파일 실패.
- [ ] **Step 3: 도메인 모델과 응답에 필드를 더한다.** `iconId`·`badgeId` 바로 뒤에 둔다.
- [ ] **Step 4: 리포지토리 셋을 고친다.** 공개 메서드마다 표를 한 번 받아 변환 함수에 넘긴다(`toPlayer(entity, iconImageUrls)` 등). 변환 함수 안에서 리포지토리를 부르지 않는다.
- [ ] **Step 5: 통과를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test` 전체 PASS. `./gradlew ktlintFormat ktlintCheck`.
- [ ] **Step 6: 커밋한다.** `feat(core-api): 플레이어·랭킹·클럽 응답에 아이콘과 배지 주소를 싣는다`

### Task 7: 화면에 아이콘과 배지 (`imstargg-frontend`)

**Files:**
- Create: `imstargg-frontend/src/components/primitives/ClubBadge.tsx`, `tests/components/ClubBadge.test.tsx`
- Modify: `src/api/types.ts`, `src/domain/player/types.ts`·`mappers.ts`, `src/domain/ranking/types.ts`·`mappers.ts`, `src/domain/club/types.ts`·`mappers.ts`, `src/components/primitives/PlayerAvatar.tsx`, `app/players/[tag]/_components/PlayerHero.tsx`, `src/components/ranking/PlayerRankingList.tsx`, `BrawlerRankingList.tsx`, `ClubRankingList.tsx`, `app/clubs/[tag]/_components/ClubMembers.tsx`, `ClubHeader.tsx`, 그리고 도메인 타입을 직접 만드는 테스트들
- Test: `tests/components/PlayerAvatar.test.tsx`, `tests/unit/domain/player/mappers.test.ts`, `tests/unit/domain/ranking/mappers.test.ts`, `tests/unit/domain/club/mappers.test.ts`, `tests/components/PlayerHero.test.tsx`

**Interfaces:**
- Consumes: Task 6 의 JSON 필드, Task 1 의 `/assets/icon_club_league_masters.webp`.
- Produces:
  - `api/types.ts`: `PlayerResponse`·`RankingPlayerResponse`·`ClubMemberResponse` 에 `iconImageUrl?: string | null`, `ClubResponse`·`ClubRankingResponse` 에 `badgeImageUrl?: string | null`
  - 도메인: `Player`·`RankingPlayer`·`ClubMember` 에 `iconImageUrl: string | null`, `Club`·`ClubRanking` 에 `badgeImageUrl: string | null`
  - `PlayerAvatar` 의 새 prop `imageUrl?: string | null`
  - `ClubBadge({ imageUrl, size, className }: { imageUrl: string | null; size: number; className?: string })`

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - 매퍼 셋: 주소가 있으면 옮긴다. `null` 이면 `null`. **필드가 아예 없는 DTO 면 `null`**(`"옛 백엔드처럼 필드가 없으면 null 로 받는다"`).
  - `PlayerAvatar`: `imageUrl` 이 있으면 `img` 의 `src` 가 그 주소이고 `alt` 가 이름이며 첫 글자가 없다. 없거나 `null` 이면 기존 테스트대로 첫 글자가 보이고 `img` 가 없다.
  - `ClubBadge`: 주소가 있으면 그 주소, `null` 이면 `/assets/icon_club_league_masters.webp`.
  - `PlayerHero`: `iconImageUrl` 이 있으면 그 주소의 이미지가 있다.
- [ ] **Step 2: 실패를 확인한다.** `pnpm test:run tests/components tests/unit/domain` → FAIL, `pnpm typecheck` → 오류.
- [ ] **Step 3: 타입과 매퍼를 고친다.** 매퍼는 `dto.iconImageUrl ?? null`, `dto.badgeImageUrl ?? null`.
- [ ] **Step 4: `PlayerAvatar` 와 `ClubBadge` 를 만든다.** `next/image` 에 `unoptimized`, `width`·`height` 는 `size`. `PlayerAvatar` 의 이미지는 지금 상자와 같은 크기·모서리(`rounded-md`)에 `object-cover`. `ClubBadge` 는 세로로 긴 그림이라 `objectFit: "contain"`. 배지의 `alt` 는 지금처럼 빈 문자열이다.
- [ ] **Step 5: 화면 여섯을 고친다 (스펙 6.5 의 표).** `PlayerHero`·랭킹 목록 둘은 `PlayerAvatar` 에 `imageUrl` 을 넘긴다. `ClubMembers` 는 주소가 있으면 `PlayerAvatar`(28px), 없으면 지금의 색 원을 그대로 그린다. `ClubHeader` 와 `ClubRankingList` 는 고정 `Image` 를 `ClubBadge` 로 바꾼다(크기와 클래스는 그대로). `PlayerHero` 의 클럽 줄은 건드리지 않는다(스펙 2.2-j).
- [ ] **Step 6: 통과를 확인한다.** `pnpm typecheck`, `pnpm lint`, `pnpm test:run`, `pnpm build` 모두 통과.
- [ ] **Step 7: 커밋한다.** `feat(frontend): 플레이어 아이콘과 클럽 배지를 화면에 보여 준다`

### Task 8: 관리자 대시보드 (`imstargg-admin-frontend`)

**Files:**
- Modify: `imstargg-admin-frontend/lib/types.ts`, `imstargg-admin-frontend/app/page.tsx`

**Interfaces:**
- Consumes: Task 4 의 대시보드 필드 넷.

- [ ] **Step 1: 타입에 필드 넷을 더한다.**
- [ ] **Step 2: 카드 둘을 더한다.** "플레이어 아이콘"과 "클럽 배지", 줄은 `{ label: "이미지 등록", value: …WithImage, total: …Total }` 하나씩이다. 갈 화면이 없으므로 `StatCard` 의 `href` 를 선택 값으로 바꾸고, 없으면 제목을 링크 없이 그린다.
- [ ] **Step 3: 확인한다.** `pnpm install --frozen-lockfile` 뒤 `pnpm lint`, `pnpm build` 통과. 이 프로젝트에는 테스트가 없다.
- [ ] **Step 4: 커밋한다.** `feat(admin-frontend): 대시보드에 플레이어 아이콘과 클럽 배지의 등록 수를 보인다`

### Task 9: 수집 스킬의 묶음 받기

**Files:**
- Modify: `.claude/skills/asset-collect/scripts/asset.py`, `scripts/test_asset.py`, `SKILL.md`, `references/sources.md`, `references/source-terms.md`

**Interfaces:**
- Produces:
  - `KINDS["playerIcon"] = ("player/icon/{id}", "PLAYER_ICON", None)`, `KINDS["clubBadge"] = ("club/badge/{id}", "CLUB_BADGE", None)`, `BRAWLIFY_PATHS["clubBadge"] = "club-badges/regular/{id}.png"`
  - `asset.py plan <kind> --slug <slug> (--ids <id> … | --first <id> --last <id>) [--out <계획.json>]`. `kind` 는 `BRAWLIFY_PATHS` 의 종류다. 결과 JSON: `{"plan": 경로, "kind", "slug", "found": 개수, "bytes": 합계, "missing": [id…]}`. 계획 파일은 `{"slug", "items": [{"kind", "brawlStarsId", "image": {"source": "brawlify", "url"}}…], "notes": [...]}` 이고, 없는 id 가 있으면 `notes` 에 한 줄로 적는다. `eventMap` 항목에는 `"review": ["게임 화면과 대조하지 않음"]` 을 붙인다. `--out` 이 없으면 시스템 임시 폴더의 `asset-collect-plan-{slug}.json` 이다.
  - `asset.py fetch <계획> --resume`: 스펙 6.7 의 동작. `manifest.json` 에 `failed: [{"kind", "brawlStarsId", "url", "reason"}]` 을 쓰고(비어 있어도 쓴다), 실패가 있으면 `main` 이 2 를 돌려준다. Task 10 의 도구는 `items[].image.imageType`, `items[].image.storedName`, `items[].brawlStarsId` 를 읽는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `test_asset.py` 에 더한다. 네트워크는 `unittest.mock.patch.object(asset, "brawlify"|"http")` 로 바꾼다.
  - `StoredNameTest`: `("clubBadge", 8000000, "png") → "club/badge/8000000.png"`. `BrawlifyUrlTest`: 배지 주소가 `…/club-badges/regular/8000000.png`.
  - `KindTest`: `KINDS["playerIcon"][1] == "PLAYER_ICON"`, `KINDS["clubBadge"][1] == "CLUB_BADGE"`.
  - `PlanTest`
    - `범위에서 있는 id 만 계획에 넣고 없는 id 는 notes 에 적는다`: `--first 1 --last 4`, 3 만 404 → `found == 3`, `missing == [3]`, 계획의 `items` 셋, `notes` 한 줄, `bytes` 는 세 길이의 합.
    - `--ids 로 준 것만 넣는다`. `--ids 와 범위를 함께 주거나 둘 다 없으면 실패한다`. `Brawlify 에 폴더가 없는 종류는 받지 않는다`(`hyperCharge`).
  - `FetchResumeTest`
    - `이미 있는 파일은 다시 받지 않는다`: 폴더에 한 파일을 미리 두고 `--resume` → `http` 는 나머지에만 불리고, manifest 의 두 항목 모두 `image.storedName` 과 `sha256` 이 있다.
    - `같은 slug 의 옛 날짜 폴더를 잇는다`: `2026-01-01-icons` 를 만들어 두면 그 폴더에 쓴다. 없으면 오늘 날짜다.
    - `받지 못한 항목은 failed 에 적고 끝까지 간다`: 둘째 주소만 500 → manifest 의 `items` 는 나머지, `failed` 는 하나, `main` 의 반환값 2.
    - `--resume 없이는 지금처럼 멈춘다`: 같은 상황에서 `Failure` 이고 manifest 가 없다.
- [ ] **Step 2: 실패를 확인한다.** 리포 루트에서 `python3 -m unittest discover -s .claude/skills/asset-collect/scripts` → 새 테스트 FAIL.
- [ ] **Step 3: 종류와 `plan` 을 구현한다.** `plan` 은 id 마다 기존 `brawlify()` 를 불러 있는지와 바이트 수를 얻는다.
- [ ] **Step 4: `fetch --resume` 을 구현한다.** 폴더는 뿌리 폴더에서 이름이 `\d{4}-\d{2}-\d{2}-{slug}` 인 것 중 가장 뒤의 것이다. 있는 파일은 정해진 확장자가 있으면 그 이름으로, 없으면 `png`·`webp`·`jpg` 순으로 찾는다. `--resume` 이 없을 때의 경로는 한 줄도 바꾸지 않는다(기존 테스트 21개가 그대로 통과해야 한다).
- [ ] **Step 5: 문서를 고친다.**
  - `SKILL.md`: 출처 표에 플레이어 아이콘·클럽 배지(이름 없음, 이미지는 Brawlify) 줄, "묶음으로 받을 때" 절(계획 → `plan` 의 요약을 표 대신 보이고 확인 → `fetch --resume` → `failed` 가 남으면 다시 실행), 다음 단계가 `imstargg-tools/bin/asset-store` 라는 한 줄. description 의 "등록·업로드에는 쓰지 않는다"는 그대로 둔다.
  - `references/sources.md`: 1장 명령 표에 `plan` 과 `--resume`, 5장 표에 클럽 배지(294×330), 7.1 의 `kind` 목록에 `clubBadge`, 7.2 표의 `playerIcon` 유형을 `PLAYER_ICON` 으로 고치고 `clubBadge` 줄을 더한다. `eventMap` 은 "아직 없음" 그대로다.
  - `references/source-terms.md`: 1장 표의 Brawlify 줄을 "맵 이미지, 플레이어 아이콘, 클럽 배지, 그 밖에 팬 키트에 없는 공식 이미지"로 고치고, 표 아래에 한 문단을 더한다: 2026-11-19 에 플레이어 아이콘은 팬 키트에 있는 것까지 전부 Brawlify 에서 받기로 했다, 이유는 팬 키트에 id 가 없어 1,054개 중 572개만 이름으로 맞출 수 있기 때문이다, 근거는 3.1 의 Brawlify README 와 2장의 팬 콘텐츠 정책으로 같다. 3장(맵 이미지 판단)은 고치지 않는다.
- [ ] **Step 6: 통과를 확인한다.** `python3 -m unittest discover -s .claude/skills/asset-collect/scripts` 전체 PASS. `python3 .claude/skills/asset-collect/scripts/asset.py plan --help` 가 옵션을 보인다.
- [ ] **Step 7: 커밋한다.** `feat: 에셋 수집 스킬에 클럽 배지와 묶음 받기를 더한다`

### Task 10: 저장 도구 `asset-store`

**Files:**
- Create: `imstargg-tools/bin/asset-store`(실행 권한), `imstargg-tools/tests/test_asset_store.py`
- Modify: `imstargg-tools/AGENTS.md`, `imstargg-tools/README.md`

**Interfaces:**
- Consumes: Task 3·4 의 관리자 API, Task 9 의 manifest 모양.
- Produces: `imstargg-tools/bin/asset-store <결과물 폴더> --type <유형> [--type …] [--admin <주소>] [--dry-run] [--overwrite]`. 표준 출력에 JSON 하나: `{"admin", "dryRun", "types", "uploaded": [{"type", "brawlStarsId", "storedName", "bytes"}], "skippedRegistered": [{"type", "brawlStarsId"}], "skippedOtherTypes": {유형 또는 "(없음)": 개수}, "failed": [{"type", "brawlStarsId", "reason"}]}`. `--dry-run` 이면 `uploaded` 는 올릴 것이다. 종료 코드: 0 성공, 1 실패한 항목이 있음, 2 실행할 수 없음(인자 오류, manifest 없음, 관리자에 연결 못 함).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `test_asset_store.py` 는 스크립트를 `importlib.machinery.SourceFileLoader` 로 읽고, `http.server` 로 띄운 가짜 관리자(등록된 id 목록을 돌려주고 PUT 을 기록하며, 지정한 id 에는 500 을 준다)를 상대로 `main([...])` 을 부른다. 결과물 폴더는 임시 폴더에 manifest 와 작은 파일로 만든다.
  - `--type 이 없으면 2 로 끝난다`.
  - `적은 유형만 올리고 나머지는 유형별 개수로 보고한다`: `PLAYER_ICON` 둘, `BRAWLER_PORTRAIT` 하나, 유형 없는 항목 하나 → PUT 둘, `skippedOtherTypes == {"BRAWLER_PORTRAIT": 1, "(없음)": 1}`.
  - `이미 등록된 id 는 건너뛴다` / `--overwrite 면 다시 올린다`.
  - `PUT 은 multipart 의 file 에 저장 이름의 파일 이름과 확장자에 맞는 콘텐츠 유형을 싣는다`(`28000001.png`, `image/png`, 바이트가 같다). 경로는 `/images/PLAYER_ICON/28000001`.
  - `한 항목이 실패해도 끝까지 가고 1 로 끝난다`: 가운데 id 가 500 → 나머지는 올라가고 `failed` 하나.
  - `적힌 파일이 없으면 그 항목만 실패로 적는다`.
  - `--dry-run 은 PUT 을 보내지 않는다`(GET 은 보낸다).
  - `manifest 가 없으면 2 로 끝나고 이유를 표준 오류에 적는다`. `관리자에 연결할 수 없으면 2 로 끝난다`(닫힌 포트).
- [ ] **Step 2: 실패를 확인한다.** 리포 루트에서 `python3 -m unittest discover -s imstargg-tools/tests` → FAIL(파일 없음).
- [ ] **Step 3: 도구를 구현한다.** `#!/usr/bin/env python3`, 표준 라이브러리만. 파일은 `결과물 폴더/{image.storedName}` 에서 읽는다(manifest 의 절대 경로에 기대지 않는다). 시작할 때 대상 주소를 표준 오류에 한 줄 적는다. multipart 본문은 직접 만든다.
- [ ] **Step 4: 문서를 고친다.** `AGENTS.md` 에 "에셋 저장" 절: 사용법, `--type` 을 꼭 적는 이유, 운영 프로필로 띄운 관리자에 올리기 전에 `--dry-run` 결과를 사용자에게 보이고 확인받는다는 것, 크기를 정하지 않은 유형(초상화·가젯 등의 팬 키트 원본)은 올리지 않는다는 것, `--overwrite` 는 사용자가 덮어쓰라고 한 때만 쓴다는 것. `README.md` 의 폴더 그림과 첫 문단("현재 PostgreSQL CLI만")을 고친다.
- [ ] **Step 5: 통과를 확인한다.** `python3 -m unittest discover -s imstargg-tools/tests` PASS. `imstargg-tools/bin/asset-store --help`.
- [ ] **Step 6: 커밋한다.** `feat(tools): 수집 결과물을 관리자 API 로 올리는 asset-store 를 더한다`

### Task 11: 전체 검사, 로컬 확인, 문서 마무리

**Files:**
- Modify: `docs/superpowers/specs/2026-11-19-asset-store-design.md`(상태, 계획 링크, 확인 기록), 필요하면 버전 파일

- [ ] **Step 1: 백엔드 전체 검사.** `imstargg-backend` 에서 `./gradlew ktlintFormat` → `./gradlew ktlintCheck` → `env -u SPRING_PROFILES_ACTIVE ./gradlew test`. 모두 통과.
- [ ] **Step 2: 프론트 전체 검사.** `imstargg-frontend` 에서 `pnpm typecheck`, `pnpm lint`, `pnpm test:run`, `pnpm build`. `imstargg-admin-frontend` 에서 `pnpm lint`, `pnpm build`.
- [ ] **Step 3: Python 테스트.** `python3 -m unittest discover -s .claude/skills/asset-collect/scripts`, `python3 -m unittest discover -s imstargg-tools/tests`.
- [ ] **Step 4: 로컬에서 끝에서 끝까지 본다.** 로컬 컨테이너(PostgreSQL, AWS 에뮬레이터)가 다른 세션과 부딪히지 않을 때만 한다. 부딪히면 건너뛰고 그렇다고 적는다. `core-admin` 을 `local` 프로필로 띄우고, 임시 폴더에 작은 png 둘과 manifest 를 손으로 만들어 `asset-store <폴더> --type PLAYER_ICON --dry-run` → 실행 → 다시 실행(모두 건너뜀)을 본다. `GET /images?type=PLAYER_ICON`, `GET /images/unregistered?type=PLAYER_ICON`, `GET /dashboard/summary` 의 값을 본다. 본 뒤 띄운 것을 내린다. 운영 프로필은 쓰지 않는다.
- [ ] **Step 5: 설계 문서를 마무리한다.** 상태를 "설계 확정 (사용자 승인 2026-11-19)"으로, 구현 계획 링크를 더하고, 9장 아래에 "확인 기록" 절을 더해 실제로 돌린 검사와 결과, 하지 못한 것을 적는다.
- [ ] **Step 6: 버전을 본다.** `release-management` 스킬로 이 브랜치에서 올려야 할 SNAPSHOT 버전이 있는지 본다.
- [ ] **Step 7: 커밋한다.** `docs: 에셋 저장의 확인 기록을 적는다`
