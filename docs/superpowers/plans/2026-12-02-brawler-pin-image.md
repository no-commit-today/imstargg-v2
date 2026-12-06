# 브롤러 기본 핀 이미지 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 브롤러마다 기본 핀 하나를 `brawlstars_image` 에 `BRAWLER_PIN` 유형으로 등록할 수 있게 하고, 핀이 없는 브롤러를 조회하며, asset-collect 스킬이 기본 핀을 찾아 받게 한다.

**Architecture:** 새 이미지 유형 하나와 스토리지 키 규칙을 더한다. 업로드·목록은 관리자의 범용 이미지 경로(`/images/{type}/{id}`)와 `asset-store` 도구를 그대로 쓴다. 미등록 조회 대상에 "등록된 브롤러 전부"를 더한다. asset-collect 는 종류 `brawlerPin` 과 Brawlify 폴더를 얻고, `lookup brawler` 가 게임 CSV 의 기본 핀 이름을 알려 준다.

**Tech Stack:** Kotlin · Spring Boot · JPA(core-admin, db-core), Python 3 표준 라이브러리(asset-collect), 마크다운 문서.

**Spec:** `docs/superpowers/specs/2026-12-02-brawler-pin-image-design.md`

## Global Constraints

- 유형 이름 `BRAWLER_PIN`, 스토리지 키 `brawler/pin/{브롤러 id}.{ext}` (스펙 4장 1번).
- 크기는 받은 그대로다. 줄이거나 형식을 바꾸지 않는다 (스펙 4장 3번).
- 출처는 팬 키트 1순위, Brawlify `brawlers/emoji/{브롤러 id}.png` 2순위 (스펙 4장 7번).
- 기본 핀 = 게임 CSV `csv_logic/emotes` 에서 `Character` 가 그 브롤러의 characters `Name` 이고 `EmoteType == "DEFAULT"` 이고 `Skin` 이 빈 행 (스펙 4장 8번).
- KAZE 는 `emoji_kaze_geisha` 를 쓴다. KAZE 는 Brawlify 로 받지 않는다 (스펙 4장 9번).
- 공개 API(core-api)·관리자 프론트·대시보드는 바꾸지 않는다 (스펙 2장).
- 운영 스토리지에 올리지 않는다. 이 계획은 코드와 문서까지다 (스펙 2장).
- 백엔드 검사: `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 테스트 클래스에 `@Tag("context")` 를 직접 달지 않는다. `CoreAdminContextTest` 가 이미 갖고 있다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 를 넣는다. 커밋 시각은 09~18시(KST) 밖이다.

## Review Focus

1. **KAZE 처럼 기본 핀이 둘인 브롤러**: `lookup brawler` 가 하나를 몰래 고르지 않고 둘 다 보여야 한다. → Task 3 `test_brawler_with_two_default_pins_lists_both`.
2. **스킨에 딸린 DEFAULT 핀**: `Skin` 이 있는 DEFAULT 행(스킨 핀)은 기본 핀이 아니다. → Task 3 `test_default_pins_skip_skin_and_emotion_rows`.
3. **게임 CSV 에 emotes 가 없거나 그 브롤러 행이 없음**(RUBY·REY·THUNDER FROGS 는 2026-10-03 CSV 에 없다): 빈 목록이 나와야 하고 실패하면 안 된다. → Task 3 `test_brawler_without_default_pin_rows_has_empty_list`.
4. **삭제 표시된 브롤러**: 과거 전투에서 화면에 나오므로 핀 대상에 넣는다(작성자 결정, 스펙 4장 4번 "등록된 브롤러 전부"). → Task 2 `브롤러 핀의 미등록은 삭제 표시된 브롤러를 포함한 전체 브롤러에서 등록된 것을 뺀 것이다`.
5. **같은 브롤러를 팬 키트 webp 에서 Brawlify png 로 바꿔 올림**: 확장자가 바뀌면 옛 파일을 지우는 기존 동작을 따른다. 기존 `ImageServiceTest.확장자가 바뀌면 옛 파일을 지운다` 가 유형과 무관하게 지킨다. 새 테스트는 두지 않는다.

---

### Task 1: `BRAWLER_PIN` 유형과 스토리지 키

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageType.kt`
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageEntity.kt` (`storedName` 의 `when`)
- Test: `imstargg-backend/infrastructure/db-core/src/test/kotlin/com/imstargg/infrastructure/db/core/brawlstars/BrawlStarsImageEntityTest.kt`
- Modify: `docs/superglossary/glossary.md`

**Interfaces:**
- Produces: `BrawlStarsImageType.BRAWLER_PIN` (enum 항목, `BRAWLER_PORTRAIT` 바로 다음 자리), `BrawlStarsImageEntity.storedName(BRAWLER_PIN, id, ext) == "brawler/pin/$id.$ext"`.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `BrawlStarsImageEntityTest` 에 더한다.

```kotlin
@Test
fun `브롤러 핀의 키는 brawler pin 아래에 브롤러 id 와 확장자로 만든다`() {
    assertThat(
        BrawlStarsImageEntity.storedName(
            type = BrawlStarsImageType.BRAWLER_PIN,
            brawlStarsId = 16000094L,
            ext = "webp",
        ),
    ).isEqualTo("brawler/pin/16000094.webp")
    assertThat(
        BrawlStarsImageEntity.storedName(
            type = BrawlStarsImageType.BRAWLER_PIN,
            brawlStarsId = 16000074L,
            ext = "png",
        ),
    ).isEqualTo("brawler/pin/16000074.png")
}
```

- [ ] **Step 2: 실패를 확인한다.** `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test --tests '*BrawlStarsImageEntityTest'` → 컴파일 실패(`Unresolved reference: BRAWLER_PIN`).

- [ ] **Step 3: 구현한다.** `BrawlStarsImageType` 에 `BRAWLER_PIN` 을 `BRAWLER_PORTRAIT` 다음에 더하고, `storedName` 의 `when` 에 `BRAWLER_PIN -> "brawler/pin/$brawlStarsId.$ext"` 를 더한다.

- [ ] **Step 4: 용어를 더한다.** `docs/superglossary/glossary.md` 의 표에서 `| 필요 없음 | redundant |…` 행과 `| 하이퍼차지 |…` 행 사이에 다음 행을 넣는다(가나다순).

```
| 핀 | pin |  |  | 브롤러 얼굴 그림(게임의 이모트). 기본 핀은 스킨·감정 없는 것이다 |
```

- [ ] **Step 5: 통과를 확인한다.** Step 2 의 명령 → PASS. `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck` → 통과.

- [ ] **Step 6: 커밋한다.**

```bash
git add imstargg-backend/infrastructure/db-core docs/superglossary/glossary.md
git commit -m "feat(db-core): 브롤러 핀 이미지 유형과 스토리지 키를 더한다"
```

---

### Task 2: 핀이 없는 브롤러 조회

**Files:**
- Modify: `imstargg-backend/core/core-admin/src/main/kotlin/com/imstargg/core/admin/application/ImageTargetReader.kt`
- Modify: `imstargg-backend/core/core-admin/src/test/kotlin/com/imstargg/core/admin/application/ImageTargetFixture.kt`
- Test: `imstargg-backend/core/core-admin/src/test/kotlin/com/imstargg/core/admin/application/ImageServiceTest.kt`
- Test: `imstargg-backend/core/core-admin/src/test/kotlin/com/imstargg/core/admin/controller/ImageControllerTest.kt`

**Interfaces:**
- Consumes: `BrawlStarsImageType.BRAWLER_PIN` (Task 1).
- Produces: `ImageTargetReader.TARGET_TYPES` 에 `BRAWLER_PIN` 포함. `findTargetIds(BRAWLER_PIN)` = `brawlerJpaRepository.findAll()` 의 `brawlStarsId` 집합(삭제 표시 포함). `ImageTargetFixture.brawler(brawlStarsId: Long, deleted: Boolean = false)`.

- [ ] **Step 1: 픽스처를 더한다.** `ImageTargetFixture` 에 `BrawlerJpaRepository` 를 주입받고 `fun brawler(brawlStarsId: Long, deleted: Boolean = false)` 를 만든다. `BrawlerEntity(brawlStarsId, BrawlerRarity.EPIC, BrawlerRole.ASSASSIN)` 를 저장하고, `deleted` 면 저장 전에 `delete(Clock.systemUTC())` 를 부른다.

- [ ] **Step 2: 실패하는 서비스 테스트를 쓴다.** `ImageServiceTest` 에 더한다.

```kotlin
@Test
fun `브롤러 핀의 미등록은 삭제 표시된 브롤러를 포함한 전체 브롤러에서 등록된 것을 뺀 것이다`() {
    targets.brawler(16000000L)
    targets.brawler(16000001L)
    targets.brawler(16000002L, deleted = true)
    register(BrawlStarsImageType.BRAWLER_PIN, 16000001L)
    register(BrawlStarsImageType.BRAWLER_PORTRAIT, 16000000L)

    val result = sut.findUnregistered(BrawlStarsImageType.BRAWLER_PIN)

    assertThat(result.targetCount).isEqualTo(3)
    assertThat(result.registeredCount).isEqualTo(1)
    assertThat(result.unregisteredBrawlStarsIds).containsExactly(16000000L, 16000002L)
}

@Test
fun `브롤러 핀을 올리면 brawler pin 키로 저장하고 행을 만든다`() {
    sut.updateImage(BrawlStarsImageType.BRAWLER_PIN, 16000094L, image("webp"))

    verify(exactly = 1) { imageStorageService.upload("brawler/pin/16000094.webp", any(), "image/webp") }
    assertThat(imageJpaRepository.findByTypeAndBrawlStarsId(BrawlStarsImageType.BRAWLER_PIN, 16000094L)?.storedName)
        .isEqualTo("brawler/pin/16000094.webp")
}
```

- [ ] **Step 3: 실패하는 컨트롤러 테스트를 쓴다.** `ImageControllerTest` 에 더한다. `targets.brawler(16000000L)`, `targets.brawler(16000001L)`, `BRAWLER_PIN` 행 하나(16000001, `brawler/pin/16000001.webp`) 뒤 `GET /images/unregistered?type=BRAWLER_PIN` → `200`, `$.type == "BRAWLER_PIN"`, `$.targetCount == 2`, `$.registeredCount == 1`, `$.unregisteredBrawlStarsIds[0] == 16000000`. 이름: `` `브롤러 핀의 미등록 조회는 브롤러 전체를 대상으로 한다` ``.

- [ ] **Step 4: 실패를 확인한다.** `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-admin:test --tests '*ImageServiceTest' --tests '*ImageControllerTest'` → 새 미등록 테스트 둘이 FAIL(서비스는 `IllegalArgumentException`, 컨트롤러는 400). 올리기 테스트는 Task 1 덕에 이미 PASS 일 수 있다. 그대로 둔다.

- [ ] **Step 5: 구현한다.** `ImageTargetReader` 에 `BrawlerJpaRepository` 를 주입받고, `findTargetIds` 의 `when` 에 `BrawlStarsImageType.BRAWLER_PIN -> brawlerJpaRepository.findAll().mapTo(mutableSetOf()) { it.brawlStarsId }` 를 더하고, `TARGET_TYPES` 에 `BRAWLER_PIN` 을 더한다.

- [ ] **Step 6: 통과를 확인한다.** Step 4 의 명령 → 전부 PASS. 기존 `미등록 조회를 받지 않는 유형은 400 이다`(GADGET)도 PASS. `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck` → 통과.

- [ ] **Step 7: 커밋한다.**

```bash
git add imstargg-backend/core/core-admin
git commit -m "feat(core-admin): 핀이 없는 브롤러를 미등록 조회로 찾는다"
```

---

### Task 3: asset-collect 의 브롤러 핀 종류와 문서

**Files:**
- Modify: `.claude/skills/asset-collect/scripts/asset.py` (`KINDS`, `BRAWLIFY_PATHS`, `lookup_brawler`)
- Test: `.claude/skills/asset-collect/scripts/test_asset.py`
- Modify: `.claude/skills/asset-collect/SKILL.md`
- Modify: `.claude/skills/asset-collect/references/sources.md`
- Modify: `imstargg-tools/AGENTS.md`

**Interfaces:**
- Consumes: 백엔드 enum `BRAWLER_PIN` (Task 1. 기존 `test_image_and_message_types_are_backend_enum_entries` 가 `BrawlStarsImageType.kt` 를 읽어 확인한다).
- Produces:
  - `KINDS["brawlerPin"] = Kind("brawler/pin/{id}", "BRAWLER_PIN", None)` — id 는 브롤러 id, 메시지 유형 없음.
  - `BRAWLIFY_PATHS["brawlerPin"] = "brawlers/emoji/{id}.png"`.
  - `lookup_brawler` 결과에 `"defaultPins": list[str]` — 기본 핀 행들의 `IconExportName`, `id` 순.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `test_asset.py` 에 더한다.
  - `StoredNameTest.test_follows_storage_key_rule` 의 `cases` 에 `("brawlerPin", 16000094, "webp"): "brawler/pin/16000094.webp"`.
  - `KindTest` 에 `test_brawler_pin_has_image_type_and_no_message_type`: `KINDS["brawlerPin"].image_type == "BRAWLER_PIN"`, `message_type is None`.
  - `BrawlifyUrlTest` 에 `test_brawler_pin_uses_emoji_folder`: `brawlify_url("brawlerPin", 16000074) == "https://cdn.brawlify.com/brawlers/emoji/16000074.png"`.
  - `LookupBrawlerTest.game_data` 의 `tables` 에 `"csv_logic/emotes"` 를 넣는다(넣지 않으면 기존 테스트가 네트워크로 간다). 행:

```python
"csv_logic/emotes": {
    "0": {"id": 52000300, "Name": "emoji_vince", "IconExportName": "emoji_vince", "Character": "Vince", "EmoteType": "DEFAULT"},
    "1": {"id": 52000301, "Name": "emoji_vince_happy", "IconExportName": "emoji_vince_happy", "Character": "Vince", "EmoteType": "HAPPY"},
    "2": {"id": 52000302, "Name": "emoji_vince_skin", "IconExportName": "emoji_vince_skin", "Character": "Vince", "EmoteType": "DEFAULT", "Skin": "VinceSkin"},
    "3": {"id": 52000400, "Name": "emoji_kaze_geisha", "IconExportName": "emoji_kaze_geisha", "Character": "Geisha", "EmoteType": "DEFAULT"},
    "4": {"id": 52000399, "Name": "emoji_kaze_assassin", "IconExportName": "emoji_kaze_assassin", "Character": "Geisha", "EmoteType": "DEFAULT"},
},
```

    그리고 characters 에 `"1": {"id": 16000001, "Name": "Geisha", "Type": "Hero", "TID": "TID_KAZE", "IconExportName": "hero_icon_kaze"}`, `"2": {"id": 16000002, "Name": "Newbie", "Type": "Hero", "TID": "TID_NEWBIE", "IconExportName": "hero_icon_newbie"}` 를 더한다.
  - `LookupBrawlerTest` 에 세 테스트:
    - `test_default_pins_skip_skin_and_emotion_rows`: `lookup_brawler(game, "16000000")["defaultPins"] == ["emoji_vince"]`.
    - `test_brawler_with_two_default_pins_lists_both`: `lookup_brawler(game, "16000001")["defaultPins"] == ["emoji_kaze_assassin", "emoji_kaze_geisha"]` (id 순).
    - `test_brawler_without_default_pin_rows_has_empty_list`: `lookup_brawler(game, "16000002")["defaultPins"] == []`.

- [ ] **Step 2: 실패를 확인한다.** 리포 루트에서 `python3 -m unittest discover -s .claude/skills/asset-collect/scripts -p 'test_asset.py'` → 새 테스트 FAIL(`KeyError: 'brawlerPin'`, `KeyError: 'defaultPins'`).

- [ ] **Step 3: 구현한다.** `KINDS` 와 `BRAWLIFY_PATHS` 에 위 항목을 넣는다. `lookup_brawler` 의 반환에 `"defaultPins"` 를 더한다: `game.table("csv_logic/emotes")` 의 행 가운데 `Character == row["Name"]`, `EmoteType == "DEFAULT"`, `Skin` 이 비었거나 없는 것을 `id` 순으로 정렬해 `IconExportName` 만 담는다.

- [ ] **Step 4: 통과를 확인한다.** Step 2 의 명령 → 전부 PASS(`test_image_and_message_types_are_backend_enum_entries` 포함).

- [ ] **Step 5: SKILL.md 를 고친다.**
  - "출처" 표에 행: `| 브롤러 기본 핀 | 해당 없음 | 팬 키트 | Brawlify |`.
  - "순서" 3번 "이미지 후보를 찾는다" 아래에 한 줄: 기본 핀은 `lookup brawler <id>` 의 `defaultPins` 로 이름을 정하고 `fankit --brawler <이름> --type Pins` 와 `fankit --q <defaultPins 의 낱말>` 로 찾는다. 세부는 `references/sources.md` 4.2.
  - "흔한 실수" 표에 행: `| 핀 제목에 브롤러 이름이 없다고 팬 키트에 없다고 한다 | defaultPins 의 내부 이름으로 다시 찾는다(HANK 는 lilt → hank_lilt_pin) |`.

- [ ] **Step 6: references/sources.md 를 고친다.**
  - 4.1 의 `--type` 자주 쓰는 값에 `Pins` 를 더한다.
  - 4.2 표에 행: `| 기본 핀 | {브롤러}_pin, emoji_{이름}, {브롤러}_default_pin, {브롤러}_base_pin, 이름만(doug) |`.
  - 4.2 에 "기본 핀 고르기" 단락: (1) `defaultPins` 가 기본 핀의 게임 이름이다. 팬 키트 제목은 그 이름이나 그 낱말을 담는다(`emoji_lilt` → `hank_lilt_pin`, `emoji_naji`). (2) 감정 접미사(`_happy`, `_sad`, `_gg`, `_angry`, `_thanks`, `_phew`, `_clap`, `_facepalm`, `_thumbsup`, `_special`), `emoji_box_*`, 스킨 이름이 붙은 것, `{브롤러}@4x`(네온 아이콘)는 기본 핀이 아니다. (3) `defaultPins` 가 둘이면 사용자에게 묻는다. KAZE 는 2026-12-02 에 `emoji_kaze_geisha` 로 정했다. (4) 같은 제목이 둘이면(JESSIE, BROCK) 둘 다 표에 올리고 고른 이유를 적는다. (5) 팬 키트에 없으면 `brawlify brawlerPin <id>` 로 받는다. 2026-12-02 기준 팬 키트에 없는 것은 DAMIAN·CHARLIE·SAM·STU 다. (6) `defaultPins` 가 비었으면(게임 CSV 에 아직 없는 브롤러) 팬 키트에서 `emoji_{이름}` 을 찾고 "확인 필요"에 적는다.
  - 5장 Brawlify 표에 행: `| 브롤러 기본 핀 | brawlers/emoji | 260~400 |`.
  - 7.2 의 파일 이름 표에 행: `| brawlerPin | brawler/pin/{브롤러 id} | BRAWLER_PIN | 없음 |`.

- [ ] **Step 7: imstargg-tools/AGENTS.md 를 고친다.** "에셋 저장"의 지킬 것에서 "받은 그대로 올린다" 유형에 `BRAWLER_PIN` 을 더한다(플레이어 아이콘·클럽 배지 줄). "올린 뒤에는" 줄의 미등록 조회 유형 예에 `BRAWLER_PIN` 을 더한다. 걸리는 시간 줄은 바꾸지 않는다(공개 API 가 아직 핀을 내려 주지 않는다).

- [ ] **Step 8: 커밋한다.**

```bash
git add .claude/skills/asset-collect imstargg-tools/AGENTS.md
git commit -m "feat(asset-collect): 브롤러 기본 핀을 찾아 받는다"
```

---

### Task 4: 전체 검사

- [ ] **Step 1: 백엔드 전체 테스트.** `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew test` → BUILD SUCCESSFUL.
- [ ] **Step 2: 린트.** `./gradlew ktlintCheck` → 통과.
- [ ] **Step 3: 파이썬 테스트.** 리포 루트에서 `python3 -m unittest discover -s .claude/skills/asset-collect/scripts -p 'test_asset.py'` 와 `python3 -m unittest discover -s imstargg-tools/tests` → OK.
- [ ] **Step 4: 실제 조회 한 번.** `python3 .claude/skills/asset-collect/scripts/asset.py lookup brawler 16000069` 의 `defaultPins` 가 `["emoji_lilt"]`, `brawlify brawlerPin 16000074` 의 `exists` 가 `true`.
