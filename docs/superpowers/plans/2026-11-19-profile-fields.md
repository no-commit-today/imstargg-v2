# 프로필 필드 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 공식 API 의 프로필 명성·경쟁전 12개 값, 브롤러 연승·스킨, 클럽 가족 친화 값을 받은 그대로 DB 에 저장한다.

**Architecture:** 응답 DTO → worker 도메인(`Player`, `Club`) → 엔티티 순으로 값을 넘긴다. 랭크와 스킨의 값·이름은 임베디드로 묶는다. 읽는 쪽(`core-api`, 화면)은 바꾸지 않는다.

**Tech Stack:** Kotlin + Spring Boot 4 + JPA(Hibernate) + PostgreSQL, 테스트는 JUnit5 + AssertJ + H2.

**Spec:** [docs/superpowers/specs/2026-11-19-profile-fields-design.md](../specs/2026-11-19-profile-fields-design.md). 4장(저장 모양)의 컬럼 이름·타입·기본값을 그대로 쓴다.

## Global Constraints

- **값은 받은 그대로 저장한다 (스펙 2.2-g):** 랭크 값과 이름은 `RankedRank` enum 을 거치지 않는다. 문자열 `null` 만 `''` 로 바꾼다.
- **기본값 (스펙 2.2-d):** 숫자 0, 문자열 `''`, boolean `false`. 새 컬럼은 모두 `not null` 에 기본값이 있다.
- **응답 DTO 의 새 필드는 빠져도 된다 (스펙 2.2-e):** `Int = 0`, `String? = null`, `Boolean = false`.
- **엔티티 생성자의 새 인자는 기본값이 있다 (스펙 2.2-f).** `update(...)` 의 새 인자는 기본값 없이 필수로 둔다. 갱신 때 빠뜨리면 컴파일이 막는다.
- **읽는 쪽은 바꾸지 않는다:** `core-api`, `core-batch`, `core-admin`, 프론트의 코드와 응답이 그대로다.
- **마이그레이션:** `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261119d__add_profile_fields.sql` 하나. `add column if not exists`. `schema.sql` 도 최종 모양으로 고친다.
- **이름:** `docs/superglossary/glossary.md` 의 표준 영문을 쓴다(명성 fame, 엘로 elo, 역대 all time, 가족 친화 family friendly, 연승 win streak, 스킨 skin, 최고 highest, 시즌 season, 랭크 rank).
- **백엔드 검사:** `imstargg-backend` 에서 `./gradlew ktlintFormat` 뒤 `./gradlew ktlintCheck`. 테스트는 `env -u SPRING_PROFILES_ACTIVE ./gradlew ...`. 테스트 서브클래스에 `@Tag("context")` 를 붙이지 않는다. CI 에는 Redis 가 없고 테스트 DB 는 H2 다.
- **커밋:** Conventional Commits, 한국어 서술형. 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 를 붙인다. 커밋 시각은 손대지 않는다. push 와 PR 은 하지 않는다.

## Review Focus

1. 경쟁전 기록이 없는 계정은 응답에 랭크 이름 세 개가 없다. 그 응답으로 만들기·갱신이 성공하고 0 과 `''` 가 저장돼야 한다. → Task 1, Task 2
2. 기록이 있던 플레이어가 기록 없는 응답을 받으면 저장 값이 0 과 `''` 로 돌아가야 한다. 옛 값이 남으면 안 된다. → Task 2
3. 처음 보는 랭크 값(23)과 이름(`NEW RANK`)은 그대로 저장돼야 한다. 프로나 브론즈 I 로 바뀌면 안 된다. → Task 2
4. 마이그레이션을 두 번 실행해도 오류가 없고, 새 컬럼을 적지 않은 옛 앱의 `insert` 에 기본값이 들어가야 한다. → Task 2
5. `isFamilyFriendly` 가 없는 클럽 응답으로도 클럽 갱신이 성공하고 `false` 가 저장돼야 한다. → Task 1, Task 3

## 파일 구성

| 모듈 | 새 파일 | 고치는 파일 |
|---|---|---|
| `client/brawlstars-client` | 테스트 리소스 `player-no-ranked.json`, `club.json` | `PlayerResponse.kt`, `ClubResponse.kt`, `BrawlStarsClientTest.kt`, `player.json` |
| `infrastructure/db-core` | `PlayerEntityRankedRank.kt`, `PlayerBrawlerEntitySkin.kt`, `V261119d__add_profile_fields.sql` | `PlayerEntity.kt`, `PlayerBrawlerEntity.kt`, `ClubEntity.kt`, `schema.sql`, 필요하면 테스트 픽스처 |
| `core/core-worker` | `PlayerTest.kt`, `ClubTest.kt`(domain 단위 테스트), 갱신 경로 통합 테스트 | `domain/Player.kt`, `domain/Club.kt` |

---

### Task 1: 응답 DTO 에 새 필드를 더한다

**Files:**
- Modify: `imstargg-backend/client/brawlstars-client/src/main/kotlin/com/imstargg/client/brawlstars/response/PlayerResponse.kt`
- Modify: `.../response/ClubResponse.kt`
- Modify: `imstargg-backend/client/brawlstars-client/src/test/resources/brawlstars/player.json` (새 필드 12개를 넣는다)
- Create: `.../test/resources/brawlstars/player-no-ranked.json`, `.../club.json`
- Test: `imstargg-backend/client/brawlstars-client/src/test/kotlin/com/imstargg/client/brawlstars/BrawlStarsClientTest.kt`

**Interfaces:**
- Produces (`PlayerResponse` 에 더하는 필드, 이 이름과 기본값 그대로):

```kotlin
val fame: Int = 0,
val fameTierName: String? = null,
val rankedSeasonId: Int = 0,
val rankedRank: Int = 0,
val rankedRankName: String? = null,
val rankedElo: Int = 0,
val highestSeasonRankedRank: Int = 0,
val highestSeasonRankedRankName: String? = null,
val highestSeasonRankedElo: Int = 0,
val highestAllTimeRankedRank: Int = 0,
val highestAllTimeRankedRankName: String? = null,
val highestAllTimeRankedElo: Int = 0,
```

- Produces (`ClubResponse`): `val isFamilyFriendly: Boolean = false`. 이름은 `PlayerResponse.isQualifiedFromChampionshipChallenge` 와 같은 방식으로 JSON `isFamilyFriendly` 를 읽는다.
- `BrawlerStatResponse` 의 `currentWinStreak`, `maxWinStreak`, `skin` 은 이미 있다. 바꾸지 않는다.

- [ ] **Step 1: 테스트를 쓴다 (실패하는 테스트)**

픽스처는 실제 응답 모양을 따른다.

- `player.json`: 새 필드 12개를 넣는다. 값은 `fame=147233`, `fameTierName="METEORIC FAME III"`, `rankedSeasonId=50`, `rankedRank=11`, `rankedRankName="DIAMOND II"`, `rankedElo=3754`, `highestSeasonRankedRank=11`, `highestSeasonRankedRankName="DIAMOND II"`, `highestSeasonRankedElo=3754`, `highestAllTimeRankedRank=13`, `highestAllTimeRankedRankName="MYTHIC I"`, `highestAllTimeRankedElo=4713`.
- `player-no-ranked.json`: `player.json` 을 바탕으로 경쟁전 기록 없는 계정의 모양을 만든다. `fame=0`, `fameTierName="GLOBAL FAME I"`, 숫자 경쟁전 필드 9개는 모두 0, `*RankName` 세 개는 키 자체가 없다.
- `club.json`: 기존 클럽 픽스처를 바탕으로 `"isFamilyFriendly": true` 를 넣는다.

| 테스트 | 단언 |
|---|---|
| `플레이어 응답의 명성·경쟁전 값을 읽는다` (`player.json`) | 위 12개 값이 그대로다 |
| `경쟁전 기록 없는 플레이어 응답은 랭크 이름 없이 읽는다` (`player-no-ranked.json`) | `rankedRankName`·`highestSeasonRankedRankName`·`highestAllTimeRankedRankName` 이 `null`, 숫자 9개가 0, `fameTierName == "GLOBAL FAME I"` |
| `새 필드가 없는 플레이어 응답은 기본값으로 읽는다` (`player-name-color-null.json` 처럼 새 필드가 없는 기존 픽스처) | 숫자 0, 문자열 `null` |
| `클럽 응답의 isFamilyFriendly 를 읽는다` (`club.json`) | `true` |
| `isFamilyFriendly 가 없는 클럽 응답은 false 로 읽는다` (`club-name-color-null.json`) | `false` |

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :client:brawlstars-client:test --tests "com.imstargg.client.brawlstars.BrawlStarsClientTest"`
Expected: 컴파일 실패 (새 필드 없음)

- [ ] **Step 3: DTO 에 필드를 더한다**

Interfaces 대로 쓴다.

- [ ] **Step 4: 통과를 확인한다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :client:brawlstars-client:test :core:core-worker:compileTestKotlin`
Expected: BUILD SUCCESSFUL. worker 테스트의 `PlayerResponse(...)` 생성 코드가 고치지 않아도 컴파일된다.

- [ ] **Step 5: Commit**

```bash
git add imstargg-backend/client/brawlstars-client
git commit -m "feat(backend): 플레이어 명성·경쟁전 값과 클럽 가족 친화 값을 응답에서 읽는다"
```

---

### Task 2: 플레이어·브롤러의 새 값을 저장한다

**선행:** Task 1.

**Files:**
- Create: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/player/PlayerEntityRankedRank.kt`
- Create: `.../brawlstars/player/PlayerBrawlerEntitySkin.kt`
- Create: `imstargg-backend/infrastructure/db-core/src/main/resources/db/migration/V261119d__add_profile_fields.sql` (세 테이블 모두)
- Modify: `.../brawlstars/player/PlayerEntity.kt`, `PlayerBrawlerEntity.kt`, `.../resources/schema.sql` (`player`, `player_brawler`, `club`)
- Modify: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/Player.kt`
- Create: `imstargg-backend/core/core-worker/src/test/kotlin/com/imstargg/core/worker/domain/PlayerTest.kt`
- Create or Modify: 갱신 경로 통합 테스트. `core-worker` 의 `PlayerUpdater*Test` 가 쓰는 통합 테스트 베이스 클래스와 방식을 따른다.

**Interfaces:**
- Consumes: Task 1 의 `PlayerResponse` 새 필드, 기존 `BrawlerStatResponse.currentWinStreak`·`maxWinStreak`·`skin(id, name)`.
- Produces:

```kotlin
@Embeddable
data class PlayerEntityRankedRank(
    @Column(nullable = false) val value: Int = 0,
    @Column(nullable = false, length = 45) val name: String = "",
)

@Embeddable
data class PlayerBrawlerEntitySkin(
    @Column(name = "skin_brawlstars_id", nullable = false) val brawlStarsId: Long = 0,
    @Column(name = "skin_name", length = 105, nullable = false) val name: String = "",
)
```

- `PlayerEntity` 의 새 속성(이름 그대로, `protected set`): `fame: Int`, `fameTierName: String`, `rankedSeasonId: Int`, `rankedRank: PlayerEntityRankedRank`, `rankedElo: Int`, `highestSeasonRankedRank: PlayerEntityRankedRank`, `highestSeasonRankedElo: Int`, `highestAllTimeRankedRank: PlayerEntityRankedRank`, `highestAllTimeRankedElo: Int`.
  - 임베디드 셋은 `@AttributeOverrides` 로 스펙 4.1 의 컬럼에 잇는다. `rankedRank` 는 `ranked_rank`·`ranked_rank_name`, `highestSeasonRankedRank` 는 `highest_season_ranked_rank`·`highest_season_ranked_rank_name`, `highestAllTimeRankedRank` 는 `highest_all_time_ranked_rank`·`highest_all_time_ranked_rank_name`.
  - `@AttributeOverride` 의 `@Column` 은 임베디드 쪽 `@Column` 을 통째로 대신한다. 덮어쓰는 쪽에도 `nullable = false` 와 이름의 `length = 45` 를 적는다.
  - 생성자 인자는 기본값(0, `""`, `PlayerEntityRankedRank()`)을 가진다. `update(...)` 에는 같은 이름의 인자를 기본값 없이 더한다.
- `PlayerBrawlerEntity` 의 새 속성: `currentWinStreak: Int`, `maxWinStreak: Int`, `skin: PlayerBrawlerEntitySkin`(`@Embedded`). 생성자 기본값은 0, 0, `PlayerBrawlerEntitySkin()`. `update(...)` 에 기본값 없이 더한다.

- [ ] **Step 1: 테스트를 쓴다 (실패하는 테스트)**

`PlayerTest` (단위 테스트, DB 없음):

| 테스트 | 단언 |
|---|---|
| `만들 때 명성·경쟁전 값을 그대로 담는다` | 응답의 12개 값이 엔티티와 같다. 랭크 값 23·이름 `NEW RANK` 도 그대로다 |
| `경쟁전 기록 없는 응답으로 만들면 0 과 빈 문자열을 담는다` | 이름 셋이 `""`, 숫자 9개가 0 |
| `명성 등급 이름이 없으면 빈 문자열을 담는다` | `fameTierName == ""` |
| `만들 때 브롤러의 연승과 스킨을 담는다` | `currentWinStreak`, `maxWinStreak`, `skin.brawlStarsId`, `skin.name` 이 응답과 같다 |

갱신 경로 통합 테스트 (DB 에 저장한 뒤 다시 읽어 단언한다):

| 테스트 | 단언 |
|---|---|
| `갱신하면 명성·경쟁전 값이 새 응답 값으로 바뀐다` | 처음 응답과 다른 값으로 갱신한 뒤 12개가 새 값이다 |
| `기록 있던 플레이어가 기록 없는 응답을 받으면 0 과 빈 문자열로 돌아간다` | 이름 셋 `""`, 숫자 9개 0 |
| `갱신하면 기존 브롤러의 연승과 스킨이 바뀐다` | 이미 저장된 브롤러의 네 값이 새 값이다 |

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests "com.imstargg.core.worker.domain.PlayerTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 임베디드와 엔티티를 만든다**

Interfaces 대로 쓴다. `PlayerEntityClub` 의 모양을 따른다.

- [ ] **Step 4: `Player.create`·`update` 가 새 값을 넘긴다**

문자열은 `?: ""` 만 한다. 랭크는 `PlayerEntityRankedRank(response.rankedRank, response.rankedRankName ?: "")` 처럼 받은 값을 그대로 넣는다. 브롤러는 새 브롤러를 만들 때와 기존 브롤러를 갱신할 때 둘 다 연승과 스킨을 넘긴다.

- [ ] **Step 5: 마이그레이션과 `schema.sql` 을 쓴다**

`V261119d__add_profile_fields.sql` 은 스펙 4.1~4.3 의 컬럼 17개를 더한다. 첫 줄은 `-- 적용 시점: 백엔드 배포 전. 여러 번 실행해도 같다.` 다. 형식:

```sql
alter table player
    add column if not exists fame int not null default 0,
    add column if not exists fame_tier_name varchar(45) not null default '',
    -- … 스펙 4.1 의 나머지 10개
    ;
alter table player_brawler
    add column if not exists current_win_streak int not null default 0,
    -- … 스펙 4.2 의 나머지 3개
    ;
alter table club
    add column if not exists family_friendly boolean not null default false;
```

`schema.sql` 의 세 `create table` 에도 같은 컬럼을 같은 타입·기본값으로 넣는다. `player` 는 `total_prestige_level` 뒤, `player_brawler` 는 `prestige_level` 뒤, `club` 은 `trophies` 뒤에 둔다.

- [ ] **Step 6: 로컬 PostgreSQL 에서 마이그레이션을 확인한다**

로컬 컨테이너 `ranked-naming-pg`(포트 55433, 사용자 `postgres`, DB `imstargg`)를 쓴다. `psql` 이 없으면 `docker exec -i ranked-naming-pg psql -U postgres -d imstargg` 로 실행한다. `player`·`player_brawler`·`club` 테이블이 없으면, 이 태스크 전 `schema.sql` 의 세 테이블 DDL(`git show HEAD:imstargg-backend/infrastructure/db-core/src/main/resources/schema.sql`)로 먼저 만든다.

1. `V261119d` 를 두 번 실행한다. Expected: 두 번 모두 오류 없음.
2. 새 컬럼을 적지 않고 세 테이블에 한 줄씩 `insert` 한다(옛 앱의 `insert` 와 같다).
3. Run: `select fame, fame_tier_name, ranked_rank, ranked_rank_name, highest_all_time_ranked_elo from player;` 와 `player_brawler`·`club` 의 새 컬럼 조회.
   Expected: `0`, `''`, `false` 가 들어 있다.
4. 넣은 줄을 지운다.

- [ ] **Step 7: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test :core:core-worker:test :core:core-api:test :core:core-batch:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 8: Commit**

```bash
git add imstargg-backend/infrastructure/db-core imstargg-backend/core/core-worker
git commit -m "feat(backend): 플레이어 명성·경쟁전 값과 브롤러 연승·스킨을 저장한다"
```

---

### Task 3: 클럽의 가족 친화 값을 저장한다

**선행:** Task 2 (마이그레이션과 `schema.sql` 의 `club.family_friendly` 가 이미 있다).

**Files:**
- Modify: `imstargg-backend/infrastructure/db-core/src/main/kotlin/com/imstargg/infrastructure/db/core/brawlstars/player/ClubEntity.kt`
- Modify: `imstargg-backend/core/core-worker/src/main/kotlin/com/imstargg/core/worker/domain/Club.kt`
- Create: `imstargg-backend/core/core-worker/src/test/kotlin/com/imstargg/core/worker/domain/ClubTest.kt`

**Interfaces:**
- Consumes: Task 1 의 `ClubResponse.isFamilyFriendly`.
- Produces: `ClubEntity.familyFriendly: Boolean` (`@Column(name = "family_friendly", nullable = false)`, `protected set`). 생성자 기본값 `false`. `update(...)` 에 `familyFriendly: Boolean` 을 기본값 없이 더한다.

- [ ] **Step 1: `ClubTest` 를 쓴다 (실패하는 테스트)**

| 테스트 | 단언 |
|---|---|
| `만들 때 가족 친화 값을 담는다` | `isFamilyFriendly = true` 인 응답 → `familyFriendly == true` |
| `갱신하면 가족 친화 값이 바뀐다` | `true` 로 만든 클럽을 `false` 응답으로 갱신 → `false` |

- [ ] **Step 2: 실패를 확인한다**

Run: `cd imstargg-backend && env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-worker:test --tests "com.imstargg.core.worker.domain.ClubTest"`
Expected: 컴파일 실패

- [ ] **Step 3: 엔티티와 `Club.create`·`update` 를 고친다**

Interfaces 대로 쓴다.

- [ ] **Step 4: 검사를 돌린다**

Run: `cd imstargg-backend && ./gradlew ktlintFormat && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew :infrastructure:db-core:test :core:core-worker:test :core:core-api:test`
Expected: BUILD SUCCESSFUL

- [ ] **Step 5: Commit**

```bash
git add imstargg-backend/infrastructure/db-core imstargg-backend/core/core-worker
git commit -m "feat(backend): 클럽의 가족 친화 값을 저장한다"
```

---

### Task 4: 전체 검증

**선행:** Task 1~3.

- [ ] **Step 1: 백엔드 전체 검사**

Run: `cd imstargg-backend && ./gradlew ktlintCheck && env -u SPRING_PROFILES_ACTIVE ./gradlew test --rerun`
Expected: BUILD SUCCESSFUL

- [ ] **Step 2: 읽는 쪽이 바뀌지 않았는지 본다**

Run: `git diff --stat <이 계획의 시작 커밋>..HEAD -- imstargg-backend/core/core-api/src/main imstargg-backend/core/core-batch/src/main imstargg-backend/core/core-admin/src/main imstargg-frontend imstargg-admin-frontend`
Expected: 변경 없음

- [ ] **Step 3: 스키마와 엔티티가 맞는지 본다**

`schema.sql` 의 새 컬럼 17개와 `V261119d` 의 컬럼, 엔티티의 `@Column`·`@AttributeOverride` 이름이 서로 같은지 대조한다. 결과를 보고에 표로 적는다.

- [ ] **Step 4: 용어 검사**

`superglossary:check` 로 이 계획의 커밋 범위를 본다(컨트롤러가 직접 한다).
