# 패치 통계 재집계 잡 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 한 패치의 통계를 원본에서 처음부터 다시 집계해 화면 공백 없이 지금 값과 통째로 바꾸는 수동 실행 잡 `patchStatsRebuildJob` 을 만든다.

**Architecture:** 새 값을 같은 통계 테이블에 임시 패치 번호(`-패치 id`)로 쌓고, 진행 상황도 `stats_checkpoint` 에 임시 패치 번호의 줄로 둔다. 다 쌓으면 한 트랜잭션에서 진짜 체크포인트를 재집계가 읽은 자리로 되돌리고, 진짜 줄을 지우고, 임시 줄의 패치 번호를 진짜로 고친다. 평소 잡(`PatchStatsTask`)은 임시 줄을 지워진 패치로 보지 않게 고친다. 스키마 변경은 없다.

**Tech Stack:** Kotlin + Spring Boot 4 + Spring Batch(core-batch), JdbcTemplate, JUnit 5 + AssertJ + MockK, H2(테스트), PostgreSQL 18(측정과 실 DB 확인).

**Spec:** [docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md](../specs/2026-11-28-patch-stats-rebuild-design.md). 결정 1 ~ 9, 3장 설계, 4장 테스트가 근거다. 이 계획이 스펙과 어긋나면 스펙이 이긴다.

## Global Constraints

- `./gradlew` 는 `imstargg-backend/` 에서, `git` 은 저장소 루트에서 실행한다. Gradle 은 `env -u SPRING_PROFILES_ACTIVE ./gradlew …` 로 돌린다(셸에 운영 프로필 변수가 있으면 무관한 테스트가 실패한다). 같은 워크트리에서 Gradle 을 동시에 둘 돌리지 않는다.
- 백엔드를 고친 Task 는 커밋 전에 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck` 를 돌린다.
- 스키마를 바꾸지 않는다. 테이블·컬럼·인덱스를 더하지 않는다.
- 임시 패치 번호는 `-패치 id` 다. 0 이하의 패치 id 는 진짜 패치에 없다.
- 지키는 규칙(스펙 1장): 한 패치의 통계 = "전투 날짜가 적용한 범위 안이고 id 가 체크포인트 이하"인 원본 전투의 집계. 통계 줄을 바꾸는 트랜잭션은 모두 체크포인트 줄을 함께 바꾸고, 체크포인트 문장이 먼저다.
- SQL 은 H2 와 PostgreSQL 에서 같은 문장으로 돌아야 한다. `on conflict`·`merge` 를 쓰지 않는다.
- 바꾸기 시간의 기준(스펙 3.3): 문장 하나 60초, 바꾸기 전체 10분.
- 새 이름은 용어 사전의 단어로 짓는다. 이 계획이 쓰는 새 단어는 재집계 `rebuild`, 임시 `staging`, 교체 `swap`(Task 2 가 등록한다)과 시도 `attempt`(Task 4 가 등록한다)다. 상한은 `cap`, 쉬는 시간은 `interval` 을 쓴다(`max`·`retry`·`delay` 는 사전에 없다). 전투 결과가 아닌 것에 `result` 를 쓰지 않는다.
- 프로젝트 규칙: 파일당 클래스 하나, 운영 코드에서 인자가 셋 이상이면 named arguments, 주석·KDoc·테스트 이름은 한국어, 비자명한 결정은 KDoc 에 남긴다. 테스트 대상 변수는 `sut`. 테스트 서브클래스에 `@Tag("context")` 를 달지 않는다(베이스 클래스에 있다). CI 는 H2 이고 Redis 가 없다. 예외는 잡지 않고 그대로 던진다(기존 패치 통계 잡과 같다).
- Kotlin 을 고치기 전에 `superdomain:conventions` 스킬을 읽는다.
- 커밋은 Conventional Commits 이고 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` 를 붙인다. `git add` 는 경로를 적어서 한다. 푸시하지 않는다. 커밋 시각(평일 09 ~ 18시 KST 밖)은 컨트롤러가 푸시 전에 한꺼번에 옮기므로 구현자는 평소대로 커밋한다.
- 운영 DB 와 `.secrets/` 에 접근하지 않는다.

## 실행 전 확인 (컨트롤러)

- `develop`(`a30e4461` 이후)에서 `feature/patch-stats-rebuild` 브랜치를 만든다. 스펙과 이 계획을 먼저 커밋한다: `docs: 패치 통계 재집계 잡 설계와 구현 계획을 추가한다`.

## Review Focus

1. **패치일이 아닌 날짜를 인자로 줌**(패치 범위 안의 다른 날짜): 가까운 패치를 고르지 않고 실패한다. → Task 4 "패치일이 아닌 날짜면 실패한다".
2. **유형 인자의 오타·소문자**: 다섯 유형을 다 돌리지 않고 실패한다. → Task 5 "모르는 유형이면 실패한다".
3. **평소 잡이 줄만 만들고 아직 읽지 않은 패치**(체크포인트 0): 오류 없이 끝나고 통계 줄이 없으며 체크포인트가 0 이다. → Task 4 "체크포인트가 0 이면".
4. **닫힌 패치**(적용한 범위에 끝이 있다): 끝 날짜 뒤의 전투가 섞이지 않는다. → Task 4 "닫힌 패치는".
5. **임시 체크포인트가 있을 때의 패치 목록 API**: 음수 번호의 줄 때문에 패치가 목록에서 빠지거나 오류가 나지 않는다. → Task 2 `StatisticsPatchesTest`.

## File Structure

`…patch/` 는 `imstargg-backend/core/core-batch/src/{main,test}/kotlin/com/imstargg/core/batch/job/statistics/patch/` 다.

| 파일 | 책임 |
|---|---|
| main `…patch/StagingPatchId.kt` (새로) | 임시 패치 번호를 만들고 가려내는 규칙 |
| main `…patch/PatchStatsTask.kt` | 임시 체크포인트를 범위 맞추기와 지워진 패치 판정에서 가려낸다 |
| main `…patch/PatchStatsWriter.kt` | 임시 체크포인트 지우기 `deleteStagingCheckpoint`, 임시 줄 비우기 `deleteStaging`, 교체 `swapStaging` |
| main `…patch/PatchStatsRebuildTask.kt` (새로) | (유형, 패치) 하나의 재집계 순서(스펙 3.2) |
| main `…patch/PatchStatsRebuildJobParameter.kt` (새로) | 잡 인자 `patchDate`, `statsType` |
| main `…patch/PatchStatsRebuildJobConfig.kt` (새로) | 잡·스텝, 유형을 골라 `PatchStatsRebuildTask` 를 부른다 |
| test `…patch/StagingPatchIdTest.kt`, `PatchStatsRebuildTaskTest.kt`, `PatchStatsRebuildJobConfigTest.kt` (새로) | 위의 테스트 |
| test `…patch/PatchStatsTaskTest.kt`, `PatchStatsWriterTest.kt` | 고친 곳의 테스트 |
| test `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/domain/statistics/StatisticsPatchesTest.kt` | 음수 번호의 체크포인트를 무시하는 것을 고정 |
| `docs/superglossary/glossary.md`, `docs/superdomain/DOMAIN.md`, 스펙 둘 | 용어, 도메인 한 줄, 측정값과 앞선 설계의 가리킴 |

---

### Task 1: 교체 시간 측정 (관문)

코드를 쓰기 전에 스펙 결정 5 가 서는지 본다. 산출물은 스펙에 적는 측정값이다.

**Files:**
- Modify: `docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md` (6장 표 아래에 "측정" 문단)

- [ ] **Step 1: 로컬 PostgreSQL 을 띄우고 스키마를 넣는다**

```bash
docker run -d --name imstargg-rebuild-measure -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=imstargg -p 55433:5432 postgres:18.3
psql -h localhost -p 55433 -U postgres -d imstargg -f imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql
```

- [ ] **Step 2: `brawler_trio_battle_result_stats` 에 운영 규모의 줄을 넣는다**

진짜 줄(패치 2, 합 약 216만)과 임시 줄(패치 -2, 합 약 290만)을 `generate_series` 로 만든다. 구간별 줄 수는 아래와 같다. 검사 제약(브롤러·짝1·짝2 가 서로 다르다)과 유니크 `(brawlstars_patch_id, tier_range, brawler, pair1, pair2)` 를 지키게, 브롤러 109개에서 `pair1 < pair2` 이고 셋이 서로 다른 조합을 앞에서부터 잘라 쓴다.

| tier_range | 패치 2 | 패치 -2 |
|---|---|---|
| TROPHY_1000_PLUS | 589,000 | 589,000 |
| TROPHY_1500_PLUS | – | 540,000 |
| TROPHY_2000_PLUS | 482,000 | 482,000 |
| TROPHY_2500_PLUS | – | 200,000 |
| TROPHY_3000_PLUS | 28,000 | 28,000 |
| RANKED_MYTHIC_PLUS | 542,000 | 542,000 |
| RANKED_LEGENDARY_PLUS | 415,000 | 415,000 |
| RANKED_MASTERS_PLUS | 100,000 | 100,000 |

넣은 뒤 `vacuum analyze brawler_trio_battle_result_stats` 를 돌린다.

- [ ] **Step 3: 교체 문장을 한 트랜잭션으로 돌리고 문장마다 시간을 잰다**

`\timing on` 으로, `begin` 과 `commit` 사이에 이 순서로 보낸다. 구간 목록은 지금 코드의 여섯 개다(새 구간 둘의 줄은 조건 없는 문장이 옮긴다. Task 3 이 보낼 문장과 같다).

```sql
-- 1) 구간마다
delete from brawler_trio_battle_result_stats where brawlstars_patch_id = 2 and tier_range = '<구간>';
-- 2) 조건 없이
delete from brawler_trio_battle_result_stats where brawlstars_patch_id = 2;
-- 3) 구간마다
update brawler_trio_battle_result_stats set brawlstars_patch_id = 2 where brawlstars_patch_id = -2 and tier_range = '<구간>';
-- 4) 조건 없이
update brawler_trio_battle_result_stats set brawlstars_patch_id = 2 where brawlstars_patch_id = -2;
```

끝난 뒤 `select brawlstars_patch_id, count(*) … group by 1` 로 패치 2 가 약 290만 줄, 패치 -2 가 0줄인지 본다.

- [ ] **Step 4: 기준과 견준다**

- 가장 느린 문장 ≤ 60초, 전체 ≤ 10분이면 통과다. Task 3 은 위 문장 모양 그대로 간다.
- 문장 하나가 60초를 넘으면 그 문장을 `tier_range` × 브롤러 id 범위(예: 넷으로)로 더 나눠 Step 2 부터 다시 잰다. 통과하면 Task 3 의 문장 모양을 그 나눔으로 바꾸고 이 계획의 Task 3 Step 3 에 적는다.
- 그래도 전체가 10분을 넘으면 **멈추고 컨트롤러에게 알린다**(스펙 결정 5 의 조건).

- [ ] **Step 5: 스펙에 측정값을 적고 컨테이너를 지운다**

스펙 6장 표 아래에 문단을 더한다: 날짜, 환경(로컬 Docker PostgreSQL 18.3), 줄 수, 가장 느린 문장과 전체 시간, 고른 문장 나눔. `docker rm -f imstargg-rebuild-measure`.

- [ ] **Step 6: Commit**

```bash
git add docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md
git commit -m "docs: 재집계 교체의 소요 시간 측정값을 설계에 적는다"
```

---

### Task 2: 임시 패치 번호와 평소 잡의 구분

**Files:**
- Create: `…patch/StagingPatchId.kt` (main), `…patch/StagingPatchIdTest.kt` (test)
- Modify: `…patch/PatchStatsTask.kt` (`deleteDeletedPatches`, `alignRanges`), `…patch/PatchStatsTaskTest.kt`
- Modify: `imstargg-backend/core/core-api/src/test/kotlin/com/imstargg/core/domain/statistics/StatisticsPatchesTest.kt`
- Modify: `docs/superglossary/glossary.md`

**Interfaces:**
- Produces:

```kotlin
/** 재집계가 새 값을 쌓아 두는 임시 패치 번호. 진짜 패치 id 의 음수다. */
object StagingPatchId {
    fun of(brawlStarsPatchId: Long): Long          // 양수만 받는다. 아니면 IllegalArgumentException
    fun isStaging(brawlStarsPatchId: Long): Boolean // 음수면 true
    fun toBrawlStarsPatchId(patchId: Long): Long   // 임시 번호면 진짜 id, 진짜 id 면 그대로
}
```

- [ ] **Step 1: 용어 사전에 세 단어를 등록한다**

`superglossary:glossary` 스킬로 등록한다. 재집계 `rebuild`(한 패치의 통계를 원본에서 처음부터 다시 집계해 통째로 바꿈), 임시 `staging`(재집계한 값을 바꾸기 전에 두는 자리), 교체 `swap`(임시 값을 진짜 값으로 한 번에 바꿈). 스킬이 다른 표기를 정하면 그 표기를 이 계획의 이름 전체에 적용하고 컨트롤러에게 알린다.

- [ ] **Step 2: `StagingPatchIdTest` 를 쓴다(실패 확인)**

```kotlin
assertThat(StagingPatchId.of(2L)).isEqualTo(-2L)
assertThatThrownBy { StagingPatchId.of(0L) }.isInstanceOf(IllegalArgumentException::class.java)
assertThatThrownBy { StagingPatchId.of(-2L) }.isInstanceOf(IllegalArgumentException::class.java)
assertThat(StagingPatchId.isStaging(-2L)).isTrue()
assertThat(StagingPatchId.isStaging(2L)).isFalse()
assertThat(StagingPatchId.toBrawlStarsPatchId(-2L)).isEqualTo(2L)
assertThat(StagingPatchId.toBrawlStarsPatchId(2L)).isEqualTo(2L)
```

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*StagingPatchIdTest"` → 컴파일 실패.

- [ ] **Step 3: `StagingPatchId` 를 구현하고 통과를 본다**

- [ ] **Step 4: `PatchStatsTaskTest` 에 세 테스트를 더한다(실패 확인)**

임시 줄은 `writer.createCheckpoint(statsType, StagingPatchId.of(patchId), range)` 와 `writer.add(table, StagingPatchId.of(patchId), …)` 로 만든다.

- `임시 체크포인트와 임시 줄이 있어도 평소 실행은 건드리지 않는다`: 패치 11-11 을 평소 실행으로 채운 뒤 임시 체크포인트와 임시 줄 하나를 만들고 전투를 더해 다시 돌린다. 임시 체크포인트의 `snapshot()` 과 `support.statsOf(…, StagingPatchId.of(patch))` 가 실행 전과 같고, `assertResultStats(patch, range1111)` 가 통과한다.
- `임시 체크포인트가 있어도 범위 맞추기가 진짜 줄만 맞춘다`: 위 상태에서 패치 11-14 를 더 등록하고 돌린다. 예외가 없고, 패치 11-11 의 적용한 범위가 `2026-11-12 ~ 2026-11-13` 이며, 임시 체크포인트의 적용한 범위는 그대로다.
- `패치가 지워지면 그 패치의 임시 줄과 임시 체크포인트도 지운다`: 패치를 `patchJpaRepository.deleteById` 로 지우고 돌린다. 그 유형의 체크포인트가 하나도 없고 `statsOf(…, patch)` 와 `statsOf(…, StagingPatchId.of(patch))` 가 모두 비어 있다.

- [ ] **Step 5: `PatchStatsTask` 를 고친다**

- `alignRanges`: `StagingPatchId.isStaging(checkpoint.brawlStarsPatchId)` 인 줄을 건너뛴다.
- `deleteDeletedPatches`: 판정을 `StagingPatchId.toBrawlStarsPatchId(it.brawlStarsPatchId) !in dateRanges` 로 바꾼다. 지울 때는 줄의 `brawlStarsPatchId` 를 그대로 넘긴다(임시 줄은 임시 번호로 지운다).
- 클래스 KDoc 의 "평소 읽기 앞에서 하는 일" 1 에 임시 체크포인트를 다루는 규칙을 한 줄 더한다.

- [ ] **Step 6: `StatisticsPatchesTest` 에 테스트를 더한다**

`음수 번호의 체크포인트는 무시한다`: 패치 1개(id 2)와 다섯 유형의 체크포인트에, id -2 의 체크포인트(최근 전투 일시 null)를 다섯 개 더해 `create` 한다. 결과가 id 2 의 패치 하나이고 `lastBattleAt` 이 진짜 줄들의 최솟값이다. 운영 코드는 고치지 않는다(이미 통과해야 한다. 실패하면 멈추고 알린다).

- [ ] **Step 7: 테스트와 린트**

Run: `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*PatchStatsTaskTest" --tests "*StagingPatchIdTest" :core:core-api:test --tests "*StatisticsPatchesTest"` → PASS. `./gradlew ktlintFormat ktlintCheck`.

- [ ] **Step 8: Commit** — `feat(core-batch): 평소 패치 통계 잡이 재집계의 임시 줄을 가려낸다`

---

### Task 3: 임시 자리 비우기와 교체 쓰기

**Files:**
- Modify: `…patch/PatchStatsWriter.kt`, `…patch/PatchStatsWriterTest.kt`

**Interfaces:**
- Consumes: `StagingPatchId`(Task 2), 기존 `StatsCheckpointUpdate`, `PatchStatsTable`.
- Produces:

```kotlin
/** 임시 체크포인트 줄을 id 로 지운다. 임시 패치 번호(음수)의 줄만 지운다. 수정 번호를 보지 않는다. */
fun deleteStagingCheckpoint(stagingCheckpointId: Long)

/**
 * 임시 통계 줄을 모두 지운다. 한 트랜잭션이고 첫 문장은 임시 체크포인트의 조건부 갱신이다(수정 번호가 1 오른다).
 * 체크포인트가 고쳐지지 않으면(줄이 없거나 수정 번호가 다르면) 실패하고 통계 줄을 건드리지 않는다.
 */
fun deleteStaging(table: PatchStatsTable, stagingPatchId: Long, checkpoint: StatsCheckpointUpdate)

/**
 * 임시 줄을 진짜 줄과 바꾼다. 한 트랜잭션이다.
 * 진짜 체크포인트의 수정 번호가 checkpoint.version 과 다르면 아무것도 바꾸지 않고 false 를 준다.
 * 임시 체크포인트가 (id, 수정 번호)로 지워지지 않으면 실패한다.
 */
fun swapStaging(
    table: PatchStatsTable,
    brawlStarsPatchId: Long,
    checkpoint: StatsCheckpointUpdate,   // 진짜 체크포인트를 고칠 값
    stagingCheckpointId: Long,
    stagingVersion: Long,
): Boolean
```

- [ ] **Step 1: `PatchStatsWriterTest` 에 테스트를 더한다(실패 확인)**

기존 테스트의 준비 방식(체크포인트를 만들고 `add` 로 줄을 넣는다)을 그대로 쓴다.

- `deleteStagingCheckpoint 는 임시 체크포인트 줄만 지운다`: 진짜(패치 p)와 임시(-p)의 체크포인트를 둔다. 진짜 체크포인트의 id 로 부르면 아무것도 지워지지 않는다. 임시 체크포인트의 id 로 부르면 임시 줄만 없어진다.
- `deleteStaging 은 임시 체크포인트를 올리고 임시 줄만 지운다`: 진짜와 임시 양쪽에 줄과 체크포인트를 두고, 임시 줄 하나는 `tier_range` 를 `'UNKNOWN_RANGE'` 로 넣는다(SQL 로 직접). 호출 뒤 임시 통계 줄이 0 이고, 임시 체크포인트는 남아 수정 번호가 1 올랐고, 진짜 쪽의 줄과 체크포인트는 그대로다.
- `deleteStaging 은 임시 체크포인트의 수정 번호가 다르면 실패하고 임시 줄을 지우지 않는다`: `version` 을 1 작게 넘긴다. `IllegalStateException`, 임시 줄과 임시 체크포인트가 호출 전과 같다.
- `deleteStaging 은 임시 체크포인트 줄이 없으면 실패하고 임시 줄을 지우지 않는다`: 임시 체크포인트를 `deleteStagingCheckpoint` 로 지운 뒤 옛 id 로 부른다. `IllegalStateException`, 임시 줄이 그대로다.
- `deleteStaging 은 임시 번호가 아닌 패치 번호를 받지 않는다`: 진짜 패치 id 와 진짜 체크포인트로 부른다. `IllegalArgumentException`, 진짜 줄과 진짜 체크포인트가 그대로다.
- `swapStaging 은 진짜 줄을 임시 줄로 바꾸고 체크포인트를 되돌린다`: 진짜에 키 A·B, 임시에 키 B'(값 다름)·C 를 둔다. 호출 결과 `true`, 진짜 패치의 줄이 정확히 임시에 있던 B'·C, 임시 패치의 줄 0, 임시 체크포인트 없음, 진짜 체크포인트의 `lastReadBattleId`·`lastBattleAt` 이 넘긴 값이고 수정 번호가 1 올랐다.
- `swapStaging 은 구간 목록에 없는 구간의 줄도 옮기고, 옮긴 줄을 지우지 않는다`: 임시 줄의 `tier_range` 를 `'UNKNOWN_RANGE'` 로 넣는다(SQL 로 직접). 바꾼 뒤 그 줄이 진짜 패치에 있다. 진짜에만 있던 `'OLD_RANGE'` 줄은 없다.
- `swapStaging 은 진짜 체크포인트의 수정 번호가 다르면 아무것도 바꾸지 않고 false 를 준다`: `version` 을 1 작게 넘긴다. 진짜·임시의 줄과 두 체크포인트가 모두 호출 전과 같다.
- `swapStaging 은 임시 체크포인트의 수정 번호가 다르면 실패하고 아무것도 바꾸지 않는다`: `IllegalStateException`, 진짜 체크포인트의 수정 번호도 그대로다(되돌려졌다).

- [ ] **Step 2: Run** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*PatchStatsWriterTest"` → 컴파일 실패.

- [ ] **Step 3: 세 메서드를 구현한다**

`swapStaging` 의 문장 순서는 스펙 3.3 그대로다. 임시 패치 번호는 `StagingPatchId.of(brawlStarsPatchId)` 다.

1. `UPDATE_CHECKPOINT_SQL`(진짜). 고쳐진 줄이 1 이 아니면 트랜잭션을 되돌림으로 표시하고 `false`.
2. `DELETE_CHECKPOINT_WITH_VERSION_SQL`(임시, `stagingCheckpointId`·`stagingVersion`). 1 이 아니면 `check` 로 실패.
3. `delete from {t} where brawlstars_patch_id = ? and tier_range = ?` 를 `StatsTierRange.entries` 마다(진짜 id), 이어서 `delete from {t} where brawlstars_patch_id = ?`.
4. `update {t} set brawlstars_patch_id = ? where brawlstars_patch_id = ? and tier_range = ?` 를 구간마다(진짜 id, 임시 id), 이어서 구간 조건 없이.

Task 1 이 문장을 더 나누라고 했으면 3·4 의 구간별 문장을 그 나눔으로 보낸다. 클래스 KDoc 의 "쓰기 순서"에 교체를 4번으로 적는다.

`deleteStaging` 은 한 트랜잭션이다(스펙 3.2 의 2). 첫 줄에서 `require(StagingPatchId.isStaging(stagingPatchId))`. 문장은 `UPDATE_CHECKPOINT_SQL`(임시 체크포인트, 고쳐진 줄이 1 이 아니면 `check` 로 실패) → 구간별 지우기 → 조건 없는 지우기 순이다. 체크포인트 없이 통계 줄만 지우는 길을 두지 않는다. `deleteStagingCheckpoint` 는 `delete from stats_checkpoint where stats_checkpoint_id = ? and brawlstars_patch_id < 0` 한 문장이고 지워진 줄 수를 확인하지 않는다(이미 없으면 할 일이 없다).

- [ ] **Step 4: Run** — 같은 명령 → PASS. `./gradlew ktlintFormat ktlintCheck`.

- [ ] **Step 5: Commit** — `feat(core-batch): 패치 통계의 임시 줄을 비우고 진짜 줄과 교체하는 쓰기를 더한다`

---

### Task 4: 재집계 순서 `PatchStatsRebuildTask`

**Files:**
- Create: `…patch/PatchStatsRebuildTask.kt` (main), `…patch/PatchStatsRebuildTaskTest.kt` (test)

**Interfaces:**
- Consumes: `StagingPatchId`, `PatchStatsWriter.createCheckpoint`·`add`·`deleteStagingCheckpoint`·`deleteStaging`·`swapStaging`, `PatchDateRange.resolveAll`, `StatsCheckpointJpaRepository.findAllByStatsType`, `BrawlStarsPatchJpaRepository`, `PatchStatsAggregation`(`statsType`, `table`, `reader`, `createAggregator`), `StatsBattleReader.findEarliestBattleDate`·`read`.
- Produces:

```kotlin
class PatchStatsRebuildTask(
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
    private val writer: PatchStatsWriter,
    private val checkpointBattleCount: Long,
    private val swapAttemptCountCap: Int,
    private val swapAttemptInterval: Duration,
) {
    /** 다시 쌓아 바꿨으면 true, 진짜 체크포인트가 없어 건너뛰었으면 false. 그 밖의 경우는 예외다. */
    fun <TBattle : StatsBattle> execute(aggregation: PatchStatsAggregation<TBattle>, patchDate: LocalDate): Boolean
}
```

`PatchStatsConstants` 에 `SWAP_ATTEMPT_COUNT_CAP = 5`, `SWAP_ATTEMPT_INTERVAL = Duration.ofSeconds(5)` 를 더한다.

- [ ] **Step 1: `PatchStatsRebuildTaskTest` 를 쓴다(실패 확인)**

`CoreBatchContextTest` 를 상속하고, `PatchStatsTaskTest` 와 같은 준비(`PatchStatsTestSupport`, 쪽 크기 2 의 읽기, `checkpointBattleCount = 4`, `savePatches`·`saveResult`·`assertStats` 모양의 도우미, `@AfterEach cleanUp.all()`)를 둔다. 평소 잡은 `PatchStatsTask` 를 테스트에서 직접 만들어 돌린다. `sut` 는 `swapAttemptInterval = Duration.ZERO` 로 만든다.

실행 도중에 끼어드는 장면은 읽기를 감싸 n 번째 쪽을 넘기기 전에 동작을 돌리는 테스트용 읽기(`PatchStatsTaskTest.FailingOnPageBattleReader` 와 같은 방식)로 만들고, 그 읽기로 `PatchStatsAggregations` 를 따로 만든다.

"처음부터 집계한 값"은 `support.expectedOf(집계기, 범위 안이고 id ≤ 체크포인트인 저장한 전투)` 다.

| 테스트 | 준비와 기대 |
|---|---|
| `같은 규칙으로 재집계하면 통계와 체크포인트 자리가 그대로다` | 평소 실행 뒤 재집계. `true`, 통계가 실행 전과 같고 `lastReadBattleId`·적용한 범위·`lastBattleAt` 이 같다(수정 번호는 1 오른다). 임시 줄과 임시 체크포인트가 없다 |
| `다른 규칙의 집계기로 재집계하면 새 규칙의 값만 남는다` | 평소 실행은 표준 집계기, 재집계는 `TROPHY_1000_PLUS` 키만 남기는 테스트용 집계기의 `PatchStatsAggregation`. 통계가 새 집계기로 처음부터 집계한 값과 같고 `TROPHY_2000_PLUS` 줄이 없다 |
| `옛 규칙에 없던 구간의 줄이 재집계로 생긴다` | 위의 반대 순서. `TROPHY_2000_PLUS` 줄이 있다 |
| `쌓는 도중에 평소 잡이 새 전투를 더해도 재집계가 읽은 자리까지의 값으로 바꾼다` | 2번째 쪽에서 전투를 더 저장하고 평소 잡을 돌린다. 바꾼 직후 `lastReadBattleId` 가 재집계 시작 때의 값(C)이고 통계가 C 까지의 값이다. 평소 잡을 한 번 더 돌리면 전체를 처음부터 집계한 값과 같다 |
| `교체 직전에 평소 잡이 체크포인트를 고치면 다시 시도해 바꾼다` | `spyk(writer)` 로 `swapStaging` 의 첫 호출에서 평소 잡을 한 번 돌린 뒤 `callOriginal()`. `true`, `swapStaging` 이 두 번 불리고 통계가 C 까지의 값이다 |
| `교체가 정한 횟수만큼 실패하면 실패한다` | `swapStaging` 이 늘 `false` 를 주게 한다. `IllegalStateException`, 호출 5번, 진짜 줄 그대로 |
| `쌓는 도중에 적용한 범위가 바뀌면 실패하고 진짜 줄이 그대로다` | 2번째 쪽에서 패치 11-14 를 등록하고 평소 잡을 돌린다(범위 맞추기). `IllegalStateException`, 진짜 통계와 진짜 체크포인트가 평소 잡이 남긴 그대로다 |
| `쌓는 도중에 범위 첫 날의 원본이 지워지면 실패하고 진짜 줄이 그대로다` | 2번째 쪽에서 범위 첫 날의 원본 전투를 SQL 로 지운다. `IllegalStateException` |
| `앞선 시도의 임시 줄은 지워지고 결과에 섞이지 않는다` | 임시 체크포인트와 엉뚱한 임시 줄을 먼저 만든다. 통계가 처음부터 집계한 값과 같다 |
| `같은 대상의 재집계가 겹치면 앞의 실행이 실패한다` | 2번째 쪽에서 같은 대상의 재집계를 하나 더 끝까지 돌린다. 바깥 실행이 `IllegalStateException`, 통계는 안쪽 실행의 결과(처음부터 집계한 값)다 |
| `자리를 잡는 사이에 다른 재집계가 임시 체크포인트를 만들었으면 실패하고 그 재집계의 임시 줄을 지우지 않는다` | `spyk(writer)` 로, 임시 패치 번호의 `createCheckpoint` 첫 호출에서 진짜 writer 로 임시 체크포인트를 만들고 한 묶음을 `add` 한 뒤 `callOriginal()`. `DataIntegrityViolationException`(유일 키), 끼어든 쪽의 임시 줄과 임시 체크포인트가 그대로, 진짜 줄 그대로 |
| `임시 줄을 비우기 직전에 다른 재집계가 임시 체크포인트를 갈아 치웠으면 실패하고 그 재집계의 임시 줄을 지우지 않는다` | `spyk(writer)` 로, `deleteStaging` 첫 호출에서 진짜 writer 로 이 실행의 임시 체크포인트를 `deleteStagingCheckpoint` 로 지우고 새로 만들어 한 묶음을 `add` 한 뒤 `callOriginal()`. `IllegalStateException`, 끼어든 쪽의 임시 줄과 임시 체크포인트가 그대로 |
| `진짜 체크포인트가 없는 유형은 건너뛴다` | 평소 잡을 돌리지 않은 유형. `false`, 줄과 체크포인트가 없다 |
| `건너뛸 때도 앞선 시도의 임시 줄은 지운다` | 위에 임시 줄을 둔다. `false`, 임시 줄과 임시 체크포인트가 없다 |
| `없는 패치일이면 실패한다` | `IllegalArgumentException`, 메시지에 날짜가 있다 |
| `패치일이 아닌 날짜면 실패한다` | 패치 11-11 만 있을 때 `2026-11-13`. `IllegalArgumentException` |
| `범위의 첫 날이 원본에 없으면 거절한다` | 평소 실행 뒤 범위 첫 날 이전·당일의 원본을 지운다. `IllegalStateException`, 진짜 줄 그대로. 임시 통계 줄은 없고 빈 임시 체크포인트 줄이 남는다(스펙 3.2 의 3) |
| `체크포인트가 0 이면 통계 줄 없이 끝난다` | `writer.createCheckpoint` 로 진짜 줄만 만든다. `true`, 통계 줄 0, `lastReadBattleId` 0, 임시 체크포인트 없음 |
| `전투가 없는 패치는 통계 줄 없이 체크포인트 자리를 지킨다` | 패치 11-03·11-11, 전투는 11-03 범위에만 있고 11-11 범위의 첫 날 이전 원본이 있다. 평소 실행 뒤 패치 11-11 을 재집계. `true`, 통계 줄 0, `lastReadBattleId` 가 실행 전과 같다 |
| `닫힌 패치는 끝 날짜 뒤의 전투를 넣지 않는다` | 패치 11-03·11-11, 양쪽 날짜의 전투. 패치 11-03 을 재집계하면 통계가 `range1103` 안의 전투만 처음부터 집계한 값과 같다 |
| `순위형 유형도 재집계한다` | `aggregations.brawlerBattleRank` 와 `saveRank`. 통계가 처음부터 집계한 값과 같다 |

- [ ] **Step 2: Run** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*PatchStatsRebuildTaskTest"` → 컴파일 실패.

- [ ] **Step 3: `PatchStatsRebuildTask.execute` 를 구현한다**

순서는 스펙 3.2 의 1 ~ 8 그대로다. 정해 둘 것만 적는다.

- 패치는 `patchJpaRepository` 에서 `patchDate` 가 같은 것을 찾는다. 없으면 `IllegalArgumentException`.
- 자리 잡기(스펙 3.2 의 2)는 세 번의 쓰기다. ① `findAllByStatsType` 에서 임시 패치 번호의 줄을 찾아, 있으면 `writer.deleteStagingCheckpoint(그 id)`. ② `writer.createCheckpoint(statsType, 임시 번호, 패치의 지금 범위)`. 범위는 `PatchDateRange.resolveAll(패치 id → 패치일)` 에서 그 패치의 값이다. 유일 키 예외는 잡지 않는다. ③ 만든 줄을 다시 읽어 id 를 얻고 `writer.deleteStaging(table, 임시 번호, StatsCheckpointUpdate(임시 id, 수정 번호 0, lastReadBattleId 0, 그 범위의 시작·끝, lastBattleAt null))`. 이 뒤로 임시 체크포인트의 수정 번호는 1 이다. 임시 통계 줄을 체크포인트 없이 지우는 호출은 없다.
- 진짜 체크포인트가 없어 건너뛸 때는 `writer.deleteStagingCheckpoint(제 임시 id)` 뒤에 `false` 를 준다.
- 진짜 체크포인트는 `findAllByStatsType(aggregation.statsType)` 에서 패치 id 가 같은 줄이다. 실행 중 두 군데서만 읽는다: 시작할 때 한 번, 교체 시도마다 한 번.
- 체크포인트 줄을 읽는 곳(진짜·임시 모두)은 private 함수 하나로 모으고, 읽기 직전에 `entityManager.clear()` 로 영속성 컨텍스트를 비운다. 잡의 스텝 안에서는 영속성 컨텍스트가 스텝 내내 살아 있어, 비우지 않으면 다른 프로세스(평소 잡)가 고친 줄을 다시 읽어도 처음 읽은 인스턴스가 옛 값 그대로 온다(2026-11-29 프로브로 확인). 그러면 교체의 다시 시도가 매번 옛 수정 번호로 실패한다. 이 문제는 스텝 밖에서 도는 이 Task 의 테스트로는 보이지 않아 Task 5 의 잡 테스트가 고정한다.
- 쌓기는 `reader.read(dateRange = R, afterBattleId = 0, battleIdCap = C)` 이고 C 가 0 이면 읽지 않는다. 저장은 `writer.add(table, 임시 번호, StatsCheckpointUpdate(임시 체크포인트 id, 수정 번호, lastReadBattleId, R 의 시작·끝, lastBattleAt), counts)` 다. 마지막 저장의 `lastReadBattleId` 는 C 다. 수정 번호는 자리 잡기 뒤의 1 에서 시작해 저장할 때마다 1 올려 들고 있는다(평소 읽기와 같다). C 가 0 이면 교체에 넘기는 임시 수정 번호가 1 이다.
- 원본 확인(시작할 때와 다 읽은 뒤)은 `findEarliestBattleDate()` 가 null 이거나 R 의 첫 날보다 늦으면 `IllegalStateException` 이다.
- 교체 시도: 진짜 체크포인트를 다시 읽어 적용한 범위가 R 과 다르거나 줄이 없으면 `IllegalStateException`. `writer.swapStaging(checkpoint = StatsCheckpointUpdate(진짜 id, 방금 읽은 수정 번호, C, R 의 시작·끝, 임시의 lastBattleAt), …)` 이 `false` 면 `swapAttemptInterval` 만큼 쉬고 다시 한다. `swapAttemptCountCap` 번 모두 `false` 면 `IllegalStateException`.
- 로그는 기존 잡의 문장 모양을 따른다: 시작(유형, 패치 id, 패치일, C, R), 저장마다(줄 수, 걸린 시간), 끝(읽은 전투 수, 저장 횟수, 줄 수, 쌓기 시간, 교체 시간, 교체 시도 횟수).
- 클래스 KDoc 에 지키는 규칙, 순서, 평소 잡과 겹칠 때의 결과(스펙 3.4), "다시 실행하면 처음부터"(결정 7)의 이유를 적는다.

- [ ] **Step 4: Run** — 같은 명령 → PASS. `./gradlew ktlintFormat ktlintCheck`.

- [ ] **Step 5: Commit** — `feat(core-batch): 한 패치의 통계를 처음부터 다시 쌓아 교체하는 재집계를 더한다`

---

### Task 5: 잡과 인자

**Files:**
- Create: `…patch/PatchStatsRebuildJobParameter.kt`, `…patch/PatchStatsRebuildJobConfig.kt` (main), `…patch/PatchStatsRebuildJobConfigTest.kt` (test)

**Interfaces:**
- Consumes: `PatchStatsRebuildTask.execute`(Task 4), 기존 `PatchStatsAggregations` 빈, `PatchStatsConstants`.
- Produces: 잡 빈 `patchStatsRebuildJob`, 스텝 빈 `patchStatsRebuildStep`. 인자 `patchDate`(필수, `yyyy-MM-dd`), `statsType`(선택, `StatsType` 의 이름).

```kotlin
/** `support/parameter/DateJobParameter` 와 같은 방식(@JobScope 빈, @Value("#{jobParameters[…]}"))으로 받는다. */
open class PatchStatsRebuildJobParameter {
    open var patchDate: LocalDate? = null
    open var statsType: String? = null
    /** statsType 이 없으면 StatsType.entries(선언 순서), 있으면 그 하나. 모르는 이름이면 IllegalArgumentException. */
    fun statsTypes(): List<StatsType>
    companion object { const val PATCH_DATE_KEY = "patchDate"; const val STATS_TYPE_KEY = "statsType" }
}
```

- [ ] **Step 1: `PatchStatsRebuildJobConfigTest` 를 쓴다(실패 확인)**

`CoreBatchContextTest` 를 상속한다. 잡은 `BattleEventSyncJobTest` 처럼 `jobOperator.start(job, jobParameters)` 로 돌리고 `execution.status` 를 본다. 인자는 `JobParametersBuilder().addString("patchDate", "2026-11-11")` 에, 한 JVM 에서 같은 인자의 실행이 거부되지 않게 `addLong("run.id", System.nanoTime())` 을 더한다(잡 저장소가 메모리 기반이고 이 잡에는 incrementer 가 없다. 검증기가 받는 키라야 한다).

- `재집계 잡이 이름표의 이름으로 있다`: 빈 이름과 `job.name` 이 `"patchStatsRebuildJob"`.
- `patchDate 가 없으면 시작할 수 없고 incrementer 가 없다`: `job.jobParametersValidator.validate(JobParameters())` 가 `InvalidJobParametersException` 이고 `job.jobParametersIncrementer` 가 null 이다.
- `유형을 주지 않으면 다섯 유형을 모두 재집계한다`: 다섯 유형을 평소 잡으로 채운 뒤 실행. 다섯 유형의 통계가 각각 처음부터 집계한 값과 같고 임시 체크포인트가 없다.
- `유형을 주면 그 유형만 재집계한다`: `statsType=BRAWLER_PAIR_BATTLE_RESULT`. 다른 유형의 체크포인트 수정 번호가 그대로다.
- `모르는 유형이면 실패한다`: `statsType=brawler_pair`. 실패하고 어느 체크포인트도 변하지 않는다.
- `진짜 체크포인트가 없는 유형은 건너뛰고 나머지를 한다`: 1인 승률만 채운 상태에서 유형 없이 실행. 성공하고 1인 승률만 수정 번호가 오른다.
- `교체 직전에 다른 프로세스가 진짜 체크포인트를 고쳐도 다시 읽어 교체한다`: `PatchStatsWriter` 를 spy 빈으로 두고, `swapStaging` 첫 호출에서 진짜 체크포인트의 수정 번호를 SQL 로 1 올린 뒤(다른 파드의 평소 잡이 쓴 것을 흉내 낸다. 평소 태스크를 직접 돌리면 같은 스레드의 영속성 컨텍스트를 함께 써서 다른 프로세스가 되지 못한다) `callOriginal()`. `execution.status` 가 `COMPLETED` 이고 `swapStaging` 이 두 번 불리며 통계가 처음부터 집계한 값과 같다. 스텝 안에서만 드러나는 문제라 잡 경로로 고정한다.
- `한 유형이 실패하면 잡이 실패하고 앞선 유형은 바뀐 채 남는다`: `PatchStatsRebuildTask` 를 springmockk 의 `@SpykBean` 으로 두고 상대 통계(세 번째 유형)의 `execute` 에서 예외를 던진다. `execution.status` 가 `FAILED` 이고, 앞의 두 유형은 수정 번호가 올라 있으며 뒤의 두 유형은 그대로다.

- [ ] **Step 2: Run** — `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test --tests "*PatchStatsRebuildJobConfigTest"` → 컴파일 실패.

- [ ] **Step 3: 인자 클래스와 잡 구성을 구현한다**

- 검증기는 필수 키 `patchDate`, 선택 키 `statsType`·`run.id` 의 `DefaultJobParametersValidator` 에, 그 밖의 키가 있으면 `InvalidJobParametersException` 을 던지는 확인을 더한 것이다. 키를 잘못 쓰면(`statType=…`) `statsType` 이 빠진 것과 같아 다섯 유형을 돈다. Spring Batch 6 의 `DefaultJobParametersValidator` 는 목록 밖의 키를 경고 로그로만 남겨 그것만으로는 거절되지 않는다.
- `RunIdIncrementer` 를 달지 않는다. 필수 인자가 있는 잡에 incrementer 를 달면 Spring Batch 6 의 `JobOperator.start` 가 넘긴 인자를 버린다(`JobParametersIncrementerGuardTest` 가 지킨다). 운영은 실행마다 새 프로세스라 같은 인자로 다시 돌릴 수 있다.
- 스텝은 `jobParameter.statsTypes()` 를 차례로 돌며, 유형마다 `when (statsType)` 으로 `PatchStatsAggregations` 의 해당 묶음을 골라 `task.execute(aggregation, patchDate)` 를 부른다. `when` 은 `StatsType` 을 빠짐없이 다뤄 유형이 늘면 컴파일에서 걸리게 한다. 유형마다 결과(바꿈·건너뜀)를 로그로 남긴다.
- `PatchStatsRebuildTask` 빈은 주입받은 `EntityManager` 와 `PatchStatsConstants.CHECKPOINT_BATTLE_COUNT`, `SWAP_ATTEMPT_COUNT_CAP`, `SWAP_ATTEMPT_INTERVAL` 로 만든다.
- 스텝에 트랜잭션 매니저를 넘기지 않는다(쓰기가 저장마다 자기 트랜잭션을 연다). 그래도 스텝 안에서는 영속성 컨텍스트가 스텝 내내 살아 있으므로, KDoc 에 "트랜잭션 매니저가 없어 읽기가 늘 새 값"이라는 뜻의 문장을 두지 않는다. 새 값은 태스크가 읽기 앞에서 영속성 컨텍스트를 비워 얻는다(Task 4).
- 잡 구성의 KDoc 에 실행 예(`--job.name=patchStatsRebuildJob patchDate=2026-11-11 statsType=BRAWLER_TRIO_BATTLE_RESULT`), CronJob 으로 넣지 않는 이유, 스펙 5장의 순서를 적는다.

- [ ] **Step 4: Run** — 같은 명령 → PASS. 이어서 `env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:test` 전체 → PASS. `./gradlew ktlintFormat ktlintCheck`.

- [ ] **Step 5: Commit** — `feat(core-batch): 패치 통계 재집계 잡을 더한다`

---

### Task 6: 실 DB 확인과 문서

**Files:**
- Modify: `docs/superpowers/specs/2026-11-13-patch-based-statistics-design.md` (8장), `docs/superdomain/DOMAIN.md`, `docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md` (실 DB 확인 결과 한 문단)

- [ ] **Step 1: 로컬 PostgreSQL 에서 잡을 끝까지 돌린다**

Task 1 과 같은 방법으로 DB 를 띄우고 `schema.sql`·`partition-manage.sql` 을 넣는다. `brawlstars_patch` 에 패치 하나(오늘에서 5일 전), 결과형 전투 열 개쯤(전투 날짜는 패치일 다음 날부터 오늘 사이, `created_at` 은 10분 넘게 과거, 양 팀의 브롤러가 겹치지 않게, 팀원 줄 포함)과 순위형 전투 몇 개를 SQL 로 넣는다.

```bash
cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:bootJar
# 평소 잡 다섯 개를 차례로 한 번씩, 이어서 재집계 잡
env -u SPRING_PROFILES_ACTIVE java -jar core/core-batch/build/libs/core-batch-*.jar --job.name=<잡> [patchDate=<패치일>] \
  --storage.datasource.core.jdbc-url=jdbc:postgresql://localhost:55433/imstargg --storage.datasource.core.username=postgres \
  --storage.datasource.core.password=x --app.client.brawlstars.api-keys=dummy
```

기대: 재집계 잡이 성공으로 끝난다. 다섯 통계 테이블의 줄(id·시각 컬럼을 뺀 md5)이 재집계 전과 같다. `stats_checkpoint` 에 음수 번호의 줄이 없고 다섯 줄의 `last_read_battle_id` 가 재집계 전과 같다. 통계 테이블에 음수 패치 번호의 줄이 없다. 어긋나면 고치지 말고 컨트롤러에게 알린다. 끝나면 컨테이너를 지운다.

- [ ] **Step 2: 문서를 고친다**

- 앞선 설계 8장의 "다시 채우기"와 "집계 규칙을 바꿀 때" 줄 끝에, 화면 공백 없이 바꾸려면 재집계 잡을 쓴다는 문장과 이 스펙의 링크를 더한다.
- `DOMAIN.md` 통계 도메인의 규칙에 한 줄: 집계 규칙을 바꾸면 원본이 남은 패치를 재집계해 통째로 바꾼다. 클래스 이름과 구현 세부는 적지 않는다.
- 이 스펙의 6장 아래에 실 DB 확인 결과(날짜, 한 일, 결과)를 한 문단 적는다.

- [ ] **Step 3: 전체 검사**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew ktlintCheck test` → PASS.

- [ ] **Step 4: Commit** — `docs: 패치 통계 재집계 잡을 앞선 설계와 도메인 문서에 반영한다`
