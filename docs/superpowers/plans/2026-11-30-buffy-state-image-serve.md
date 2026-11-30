# 버피 상태 이미지 저장·API·화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 아이템 id 를 키로 하는 버피 상태 이미지 유형 셋을 더하고, 가젯·스타파워·하이퍼차지 응답에 그 주소 칸을 실어, 플레이어 화면이 그 플레이어가 가진 버피 유형의 아이템을 버피 상태 이미지로 그린다.

**Architecture:** `db-core` 의 `BrawlStarsImageType` 에 유형 셋과 저장 경로를 더한다. 관리자는 기존 이미지 올리기 그대로 받는다. `core-api` 는 아이템 기준정보(서버 메모리 캐시)를 만들 때 새 유형의 행을 읽어 도메인과 응답에 `buffyStateImageUrl` 로 싣고, 값이 없으면 칸을 내리지 않는다. 프런트는 플레이어 응답을 화면 모델로 바꿀 때 버피 보유와 주소를 보고 `imageUrl` 을 갈아 끼운다. 아이템 칸 부품과 브롤러 화면은 그대로다.

**Tech Stack:** Kotlin, Spring Boot 4, JPA, Jackson 3(주석은 `com.fasterxml.jackson.annotation`), Caffeine, H2(테스트), JUnit 5, AssertJ, MockMvc, springmockk / Next.js 15, React 19, TypeScript, Vitest.

**Spec:** [docs/superpowers/specs/2026-11-30-item-icon-frame-design.md](../specs/2026-11-30-item-icon-frame-design.md). 2.2 h·i·j·k, 6장(저장과 API), 7장(화면), 10장의 백엔드·화면 검증을 구현한다. 이미지를 만드는 일은 [합성 계획](2026-11-30-buffy-state-image-compose.md)이 한다. 두 계획은 서로 기다리지 않는다. 이 계획만 먼저 배포해도 이미지가 없어 화면은 지금과 같다.

## Global Constraints

- **운영에 쓰지 않는다.** 운영 DB 쓰기와 운영 관리자로 올리기는 이 계획에 없다. DDL 은 없다(`brawlstars_image.type` 은 `varchar(45)` 이고 제약이 없다).
- **브롤러 화면을 바꾸지 않는다 (스펙 2.1 의 1).** 브롤러 응답에도 새 칸이 오지만 브롤러 화면의 매퍼와 부품은 그 칸을 읽지 않는다.
- **기존 칸의 값이 바뀌지 않는다 (스펙 6.3).** `imageUrl`, `buffies` 와 그 밖의 칸은 그대로다. `imageUrl` 이 null 이면 지금처럼 `null` 로 내려간다. 새 칸만 값이 없을 때 빠진다.
- **이름 (스펙 6.1·6.3 의 안을 확정한다).** 용어 사전의 버피 buffy + 상태 state + 이미지 image 를 잇는다. 응답 칸 이름은 스펙의 안(`buffyImageUrl`) 대신 `buffyStateImageUrl` 로 한다. 버피 카드 그림의 주소(`buffies.gadget.imageUrl`, 키가 브롤러 id)와 섞이지 않게 하려는 것이다.

| 무엇 | 이름 |
|---|---|
| 이미지 유형 | `GADGET_BUFFY_STATE`, `STAR_POWER_BUFFY_STATE`, `HYPER_CHARGE_BUFFY_STATE` |
| 저장 경로 | `gadget/buffy/{id}.{ext}`, `starpower/buffy/{id}.{ext}`, `hypercharge/buffy/{id}.{ext}` |
| 도메인·응답·프런트 칸 | `buffyStateImageUrl` |

- `hypercharge`, `starpower` 는 사전의 금지 표기다. 경로의 폴더 이름에만 기존 폴더를 따라 쓴다. 코드의 이름에는 쓰지 않는다.
- **도메인 정의는 고치지 않는다 (스펙 9장).** `docs/superdomain/DOMAIN.md` 는 이미지 유형을 적지 않는다(2026-11-30 확인).
- **백엔드 규칙:** 파일당 클래스 하나, 인자가 셋 이상이면 이름 붙인 인자, 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다. 테스트 DB 는 H2 이고 CI 에 Redis 가 없다.
- **백엔드 검사:** `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew …`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다(`kspKotlin` 의 `NoSuchFileException` 은 동시 실행 때문이다. 하나만 다시 돌린다).
- **프런트 검사:** `imstargg-frontend` 에서 `pnpm install --frozen-lockfile`(워크트리에 `node_modules` 가 없다) 뒤 `pnpm typecheck`, `pnpm lint`, `pnpm test:run`, `pnpm build`. `pnpm` 이 "env: node" 로 죽으면 `/opt/homebrew/bin/pnpm` 을 쓴다. 고치기 전에 `imstargg-frontend/AGENTS.md` 를 읽는다.
- **버전을 올리지 않는다.** 버전과 릴리스 노트는 `/release` 가 한다(core-api, frontend 가 바뀐다. core-admin 은 버전 관리 밖이다).
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 빈 줄을 두고 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 를 붙인다. 평일 09~18시(KST)에 커밋하게 되면 그날 08시 이전의 지난 시각(예: 07:50)으로 적는다(미래 시각 금지, 08~09시 경계도 피한다). push 와 PR 은 하지 않는다.

## Review Focus

1. 버피 유형 셋 가운데 일부만 가진 플레이어. 가진 유형의 아이템만 바뀌고 나머지는 지금 그림이다. → Task 3
2. 버피가 등록된 브롤러인데 버피 상태 이미지가 일부 아이템에만 올라간 상태(올리는 중이거나 보류된 아이템). 이미지가 없는 아이템은 지금 그림이다. → Task 3
3. 새 칸이 없는 옛 백엔드의 응답. 플레이어 화면이 지금과 같다. → Task 3
4. 같은 숫자 id 가 다른 유형의 행으로 등록된 경우. `GADGET_BUFFY_STATE` 로 올린 id 가 스타파워나 기본 가젯 이미지에 붙지 않는다. → Task 2
5. 미보유 아이템인데 그 유형의 버피는 가진 경우. 버피 상태 이미지로 그리고 미보유 처리(흐림, 회색)는 그대로다(스펙 2.2 b). → Task 3

## 파일 구성

| 곳 | 새 파일 | 고치는 파일 |
|---|---|---|
| `infrastructure/db-core` | — | `brawlstars/BrawlStarsImageType.kt`, `brawlstars/BrawlStarsImageEntity.kt`, 테스트 `BrawlStarsImageEntityTest.kt` |
| `core/core-admin` | — | 테스트 `application/ImageServiceTest.kt` |
| `core/core-api` | 테스트 `api/controller/v1/BrawlerControllerTest.kt` | `domain/brawlstars/brawler/Gadget.kt`, `StarPower.kt`, `HyperCharge.kt`, `application/brawlstars/BrawlerRepository.kt`, `api/controller/v1/response/GadgetResponse.kt`, `StarPowerResponse.kt`, `HyperChargeResponse.kt`, 테스트 `application/brawlstars/BrawlerServiceTest.kt` |
| `imstargg-frontend` | `tests/domain/player/mappers.test.ts` | `src/api/types.ts`, `src/domain/player/mappers.ts` |
| 문서 | — | 설계 문서 머리(계획 링크), 6.1·6.3(확정 이름) |

---

### Task 1: 이미지 유형과 저장 경로 (`db-core`, `core-admin`)

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageType.kt`
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageEntity.kt` (`storedName` 의 `when`)
- Test: `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageEntityTest.kt`
- Test: `imstargg-backend/core/core-admin/src/test/kotlin/com/imstargg/core/admin/application/ImageServiceTest.kt`

**Interfaces:**
- Produces: `BrawlStarsImageType.GADGET_BUFFY_STATE`, `STAR_POWER_BUFFY_STATE`, `HYPER_CHARGE_BUFFY_STATE`. `BrawlStarsImageEntity.storedName(type, brawlStarsId, ext)` 가 각각 `gadget/buffy/$id.$ext`, `starpower/buffy/$id.$ext`, `hypercharge/buffy/$id.$ext` 를 낸다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`BrawlStarsImageEntityTest` 에 하나를 더한다.

```kotlin
@Test
fun `버피 상태 이미지의 키는 아이템 경로 아래 buffy 에 아이템 id 와 확장자로 만든다`() {
    assertThat(BrawlStarsImageEntity.storedName(type = BrawlStarsImageType.GADGET_BUFFY_STATE, brawlStarsId = 23000513L, ext = "webp"))
        .isEqualTo("gadget/buffy/23000513.webp")
    assertThat(BrawlStarsImageEntity.storedName(type = BrawlStarsImageType.STAR_POWER_BUFFY_STATE, brawlStarsId = 23000511L, ext = "webp"))
        .isEqualTo("starpower/buffy/23000511.webp")
    assertThat(BrawlStarsImageEntity.storedName(type = BrawlStarsImageType.HYPER_CHARGE_BUFFY_STATE, brawlStarsId = 23000919L, ext = "webp"))
        .isEqualTo("hypercharge/buffy/23000919.webp")
}
```

`ImageServiceTest` 의 올리기 묶음(`올리면 유형의 키로 저장하고 행을 만든다` 옆)에 하나를 더한다. 관리자가 새 유형을 막지 않는지 본다.

```kotlin
@Test
fun `버피 상태 이미지는 아이템 id 의 buffy 키로 저장하고 행을 만든다`() {
    sut.updateImage(BrawlStarsImageType.GADGET_BUFFY_STATE, 23000513L, image("webp"))

    verify(exactly = 1) { imageStorageService.upload("gadget/buffy/23000513.webp", any(), "image/webp") }
    val row = imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.GADGET_BUFFY_STATE, 23000513L)
    assertThat(row?.storedName).isEqualTo("gadget/buffy/23000513.webp")
}
```

`image("webp")` 의 내용 유형이 `image/webp` 가 아니면 그 파일의 도우미가 주는 값으로 맞춘다.

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*BrawlStarsImageEntityTest'`
Expected: 컴파일 실패(`GADGET_BUFFY_STATE` 가 없다).

- [ ] **Step 3: 유형 셋과 경로를 더한다**

`BrawlStarsImageType` 의 `BUFFY_HYPER_CHARGE` 다음에 셋을 더한다. `storedName` 의 `when` 에 경로 셋을 더한다. 컴파일이 다른 모듈의 빠진 `when` 갈래를 알려 주면 그 갈래도 더한다(지금은 `storedName` 하나다).

- [ ] **Step 4: 통과를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*BrawlStarsImageEntityTest'` 뒤 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test --tests '*ImageServiceTest'`
Expected: 둘 다 PASS.

- [ ] **Step 5: 검사하고 커밋한다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck`
Expected: BUILD SUCCESSFUL.

```bash
git add imstargg-backend/infrastructure/db-core imstargg-backend/core/core-admin/src/test
git commit -m "feat: 버피 상태 이미지 유형 셋과 저장 경로를 더한다"
```

### Task 2: 아이템 응답의 버피 상태 이미지 주소 (`core-api`)

**Files:**
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/domain/brawlstars/brawler/Gadget.kt`, `StarPower.kt`, `HyperCharge.kt`
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/application/brawlstars/BrawlerRepository.kt` (`ITEM_IMAGE_TYPES`, `toGadget`, `toStarPower`, `toHyperCharge`)
- Modify: `imstargg-backend/core/core-api/src/main/kotlin/com/imstargg/core/api/controller/v1/response/GadgetResponse.kt`, `StarPowerResponse.kt`, `HyperChargeResponse.kt`
- Test: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/application/brawlstars/BrawlerServiceTest.kt`
- Create: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/api/controller/v1/BrawlerControllerTest.kt`
- Modify: `docs/superpowers/specs/2026-11-30-item-icon-frame-design.md` (머리의 "계획" 줄, 6.1·6.3 의 이름)

**Interfaces:**
- Consumes: Task 1 의 유형 셋.
- Produces:
  - 도메인 `Gadget`, `StarPower`, `HyperCharge` 에 `val buffyStateImageUrl: String? = null` (기본값이 있어 기존 생성 자리를 고치지 않는다).
  - 응답 `GadgetResponse`, `StarPowerResponse`, `HyperChargeResponse` 에 `@get:JsonInclude(JsonInclude.Include.NON_NULL) val buffyStateImageUrl: String?`(`import com.fasterxml.jackson.annotation.JsonInclude`). `of(...)` 가 도메인 값을 옮긴다.
  - JSON: `"items": {"gadgets": [{"id": …, "name": …, "imageUrl": …, "buffyStateImageUrl": "https://…/gadget/buffy/23000513.webp"}]}`. 값이 없으면 `buffyStateImageUrl` 키가 없다. 플레이어 응답의 `gadgets[].item` 도 같다.

- [ ] **Step 1: 저장소 매핑의 실패하는 테스트를 쓴다**

`BrawlerServiceTest` 에 `StarPowerJpaRepository`, `HyperChargeJpaRepository`, `BrawlStarsImageJpaRepository`, `CloudFrontProperties` 를 주입 받아 하나를 더한다. 이미지 행은 `BrawlStarsImageEntity(type = …, brawlStarsId = …, storedName = BrawlStarsImageEntity.storedName(type = …, brawlStarsId = …, ext = "webp"))` 로 만든다.

```kotlin
@Test
fun `getBrawlerWithItems 는 아이템마다 그 유형의 버피 상태 이미지 주소를 싣고 없으면 null 이다`() {
    // given: 가젯 23_000_513(기본·버피 상태 둘 다), 가젯 23_000_514(기본만), 스타파워 23_000_511(버피 상태만),
    //        하이퍼차지 23_000_919(버피 상태만). 23_000_511 에는 GADGET_BUFFY_STATE 행도 하나 만든다.
    // when
    val items = sut.getBrawlerWithItems(BrawlStarsId(16_000_061L)).items
    // then
    val base = cloudFrontProperties.baseUrl
    assertThat(items.gadgets.first { it.id.value == 23_000_513L }.buffyStateImageUrl).isEqualTo("$base/gadget/buffy/23000513.webp")
    assertThat(items.gadgets.first { it.id.value == 23_000_513L }.imageUrl).isEqualTo("$base/gadget/23000513.webp")
    assertThat(items.gadgets.first { it.id.value == 23_000_514L }.buffyStateImageUrl).isNull()
    assertThat(items.starPowers.single().buffyStateImageUrl).isEqualTo("$base/starpower/buffy/23000511.webp")
    assertThat(items.hyperCharge?.buffyStateImageUrl).isEqualTo("$base/hypercharge/buffy/23000919.webp")
}
```

23_000_511 의 `GADGET_BUFFY_STATE` 행은 스타파워의 주소가 `starpower/buffy/…` 이므로 섞이면 단언이 깨진다(Review Focus 4).

- [ ] **Step 2: 응답의 실패하는 테스트를 쓴다**

`BrawlerControllerTest` 를 `BrawlerInfoControllerTest` 의 모양(`@AutoConfigureMockMvc`, `CoreApiContextTest`, `@MockkBean(relaxed = true)`)으로 만든다. `BrawlerService.getBrawlerWithItems(BrawlStarsId(16000061L))` 가 가젯 둘(하나는 `buffyStateImageUrl = "https://cdn.test/gadget/buffy/23000513.webp"`, `imageUrl = "https://cdn.test/gadget/23000513.webp"`, 다른 하나는 `imageUrl = null`, `buffyStateImageUrl = null`)을 가진 `BrawlerWithItems` 를 주게 한다.

```kotlin
@Test
fun `아이템 응답은 버피 상태 이미지 주소를 싣고 없으면 칸을 내리지 않는다`() {
    mockMvc.get("/v1/brawlers/{id}", 16000061L).andExpect {
        status { isOk() }
        jsonPath("$.items.gadgets[0].buffyStateImageUrl") { value("https://cdn.test/gadget/buffy/23000513.webp") }
        jsonPath("$.items.gadgets[0].imageUrl") { value("https://cdn.test/gadget/23000513.webp") }
        jsonPath("$.items.gadgets[1].buffyStateImageUrl") { doesNotExist() }
        jsonPath("$.items.gadgets[1].imageUrl") { value(null as Any?) }
    }
}
```

마지막 줄은 기존 칸 `imageUrl` 이 null 이어도 키가 남는다는 것을 고정한다.

- [ ] **Step 3: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test --tests '*BrawlerServiceTest' --tests '*BrawlerControllerTest'`
Expected: 컴파일 실패(`buffyStateImageUrl` 이 없다).

- [ ] **Step 4: 도메인·저장소·응답에 칸을 더한다**

도메인 셋에 Interfaces 의 칸을 더한다. `BrawlerRepository.ITEM_IMAGE_TYPES` 에 유형 셋을 더하고, `toGadget` 은 `images[BrawlStarsImageType.GADGET_BUFFY_STATE to entity.brawlStarsId]?.toImageUrl()`, `toStarPower` 는 `STAR_POWER_BUFFY_STATE`, `toHyperCharge` 는 `HYPER_CHARGE_BUFFY_STATE` 로 채운다. 응답 셋에 주석 붙은 칸을 더하고 `of` 에서 옮긴다.

- [ ] **Step 5: 통과를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-api:test`
Expected: PASS(기존 테스트 포함).

- [ ] **Step 6: 설계 문서의 이름을 확정한다**

설계 문서 6.1 의 표에서 "유형 이름의 안"·"경로의 안" 열 제목을 "유형 이름"·"경로"로 고치고 값은 그대로 둔다(유형 이름에서 `GADGET_BUFFY_STATE` 등은 이미 같다). 6.3 의 "이름의 안: `buffyImageUrl`…" 문장을 "이름: `buffyStateImageUrl`. 버피 카드 그림의 주소(`buffies.*.imageUrl`)와 섞이지 않게 상태(state)를 넣었다"로 고친다. 머리의 "관련" 줄 다음에 "- 계획: [저장·API·화면](../plans/2026-11-30-buffy-state-image-serve.md), [합성](../plans/2026-11-30-buffy-state-image-compose.md)" 을 더한다.

- [ ] **Step 7: 검사하고 커밋한다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck`
Expected: BUILD SUCCESSFUL.

```bash
git add imstargg-backend/core/core-api docs/superpowers/specs/2026-11-30-item-icon-frame-design.md
git commit -m "feat: 아이템 응답에 버피 상태 이미지 주소를 싣는다"
```

### Task 3: 플레이어 화면이 버피 상태 이미지를 그린다 (`imstargg-frontend`)

**Files:**
- Modify: `imstargg-frontend/src/api/types.ts` (`GadgetResponse`, `StarPowerResponse`, `HyperChargeResponse`)
- Modify: `imstargg-frontend/src/domain/player/mappers.ts` (`toOwnedItem`, `toPlayerBrawler`)
- Create: `imstargg-frontend/tests/domain/player/mappers.test.ts`

**Interfaces:**
- Consumes: Task 2 의 JSON 칸 `buffyStateImageUrl`(없을 수 있다).
- Produces:
  - `GadgetResponse`, `StarPowerResponse`, `HyperChargeResponse` 에 `buffyStateImageUrl?: string | null`. `GearResponse` 는 그대로다.
  - `toOwnedItem(dto: PlayerBrawlerItemResponse<GadgetResponse | StarPowerResponse | HyperChargeResponse>, buffyOwned: boolean): PlayerBrawlerOwnedItem`. `buffyOwned` 가 참이고 `dto.item.buffyStateImageUrl` 이 비어 있지 않으면 `item.imageUrl` 을 그 값으로, 아니면 지금처럼 `dto.item.imageUrl` 로 둔다. `owned` 는 그대로 옮긴다. 기어는 `toOwnedGearItem` 그대로다.
  - `toPlayerBrawler` 는 가젯에 `dto.buffies?.gadget.owned ?? false`, 스타파워에 `dto.buffies?.starPower.owned ?? false`, 하이퍼차지에 `dto.buffies?.hyperCharge.owned ?? false` 를 넘긴다.
  - `PlayerBrawlerOwnership.tsx`, `ItemSlot.tsx`, `src/domain/brawler/mappers.ts` 는 고치지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

`tests/domain/player/mappers.test.ts` 에 `toPlayerBrawler` 를 부르는 시험을 쓴다. 응답 조각은 시험 안의 도우미 `brawler({ buffies, gadgets, starPowers, hyperCharge })` 로 만든다. 주소는 `const BASE = "https://cdn.test"` 로 시작한다.

```ts
it("가진 버피 유형의 아이템은 버피 상태 이미지로 바꾼다", () => {
  // gadget 버피 보유, 가젯 둘 다 buffyStateImageUrl 있음
  expect(pb.gadgets.map((g) => g.item.imageUrl)).toEqual([`${BASE}/gadget/buffy/1.webp`, `${BASE}/gadget/buffy/2.webp`]);
});
it("갖지 않은 버피 유형은 주소가 있어도 지금 그림이다", () => {
  // starPower 버피 미보유, buffyStateImageUrl 있음
  expect(pb.starPowers[0].item.imageUrl).toBe(`${BASE}/starpower/3.webp`);
});
it("버피를 가졌어도 버피 상태 이미지가 없는 아이템은 지금 그림이다", () => {
  // gadget 버피 보유, 첫 가젯만 buffyStateImageUrl 있음, 둘째는 칸 없음
  expect(pb.gadgets[1].item.imageUrl).toBe(`${BASE}/gadget/2.webp`);
});
it("하이퍼차지도 같은 규칙이다", () => {
  expect(pb.hyperCharge?.item.imageUrl).toBe(`${BASE}/hypercharge/buffy/5.webp`);
});
it("미보유 아이템도 바꾸고 보유 여부는 그대로다", () => {
  // gadget 버피 보유, 가젯 owned: false
  expect(pb.gadgets[0]).toMatchObject({ owned: false, item: { imageUrl: `${BASE}/gadget/buffy/1.webp` } });
});
it("버피가 없는 브롤러와 칸이 없는 옛 응답은 지금 그림이다", () => {
  // buffies: null, 그리고 buffyStateImageUrl 키가 없는 응답
  expect(pb.gadgets[0].item.imageUrl).toBe(`${BASE}/gadget/1.webp`);
});
it("브롤러 화면의 아이템 매퍼는 버피 상태 이미지를 쓰지 않는다", () => {
  expect(toBrawlerItem({ id: 1, name: { ko: "가" }, imageUrl: `${BASE}/gadget/1.webp`, buffyStateImageUrl: `${BASE}/gadget/buffy/1.webp` }).imageUrl)
    .toBe(`${BASE}/gadget/1.webp`);
});
```

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-frontend && pnpm test:run tests/domain/player/mappers.test.ts`
Expected: FAIL(바꾼 그림이 나오지 않는다. 타입 오류가 먼저 날 수 있다).

- [ ] **Step 3: 타입과 매퍼를 고친다**

Interfaces 대로 `types.ts` 의 응답 셋에 칸을 더하고 `toOwnedItem`, `toPlayerBrawler` 를 고친다.

- [ ] **Step 4: 통과와 검사를 확인한다**

Run: `cd imstargg-frontend && pnpm typecheck && pnpm lint && pnpm test:run && pnpm build`
Expected: 모두 통과. 기존 `tests/components/PlayerBrawlerOwnership.test.tsx` 도 통과한다.

- [ ] **Step 5: 커밋한다**

```bash
git add imstargg-frontend/src/api/types.ts imstargg-frontend/src/domain/player/mappers.ts imstargg-frontend/tests/domain/player/mappers.test.ts
git commit -m "feat: 플레이어 화면이 가진 버피 유형의 아이템을 버피 상태 이미지로 그린다"
```

## 끝난 뒤

- 이 계획만으로 화면은 바뀌지 않는다. 이미지가 없기 때문이다. 이미지를 만들고 올리는 일과 운영 반영은 [합성 계획](2026-11-30-buffy-state-image-compose.md)의 마지막 태스크가 한다.
- 로컬에서 끝에서 끝까지 보려면, 로컬 관리자로 아무 webp 하나를 `GADGET_BUFFY_STATE` 로 올리고 core-api 를 띄워 `/v1/brawlers/{id}` 에 칸이 나오는지 본다(5분 캐시. 바로 보려면 core-api 를 다시 띄운다).
