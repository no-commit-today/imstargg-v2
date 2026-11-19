# 프로필 필드 저장 설계 (명성 · 경쟁전 · 브롤러 연승 · 스킨 · 클럽 가족 친화)

- 작성일: 2026-11-19
- 대상: `client/brawlstars-client`, `infrastructure/db-core`, `core/core-worker`, `docs/superglossary`
- 상태: 설계 확정 (사용자 승인 2026-11-19)
- 구현 계획: [2026-11-19-profile-fields.md](../plans/2026-11-19-profile-fields.md)
- 기준: 브랜치 `e17de638`, 공식 API 실응답 프로필 171개·클럽 1개(2026-11-18~19)
- 관련: [경쟁전 이름 정리 설계](2026-11-19-ranked-naming-design.md)에 이어지는 두 번째 작업이다. 같은 브랜치, 같은 PR 이다.

## 1. 배경과 목표

공식 API 응답에는 있는데 우리가 저장하지 않는 값이 있다. 프로필의 명성·경쟁전 필드 12개는 응답 DTO 에도 없고, 브롤러별 연승과 장착 스킨은 DTO 에서 읽기만 하고 버린다. 클럽의 `isFamilyFriendly` 도 DTO 에 없다.

**목표**

- 공식 API 가 주는 값을 받은 그대로 DB 에 저장한다. 값과 이름이 함께 오는 것은 둘 다 저장한다.

**하지 않는 것**

- 우리 API 응답, `core-api` 의 도메인 모델, 화면 표시. 에셋 작업(새 등급 이미지, 명성 한국어 이름) 뒤에 같은 브랜치에서 따로 한다.
- 명성 등급의 enum, 랭크 0(기록 없음)의 도메인 표현. 읽는 쪽을 만들 때 정한다.
- 스펙에만 있는 `bestBossFightSpeedrunTimes`. 프로필 표본 171개에 한 번도 없었다.
- 기어 레벨. 쓰지 않기로 했고, 표본 18,313개가 모두 3 이다.
- 전투 `stats`·`bannedBrawler`. 다음 작업이다.
- 스펙과 DTO 를 자동으로 대조하는 장치. 이 작업 뒤에 따로 설계한다(2.2-k).

**이렇게 되면 실패다**

- 새 필드가 빠진 응답에서 플레이어·클럽 갱신이 실패한다. 경쟁전 기록이 없는 계정은 랭크 이름 세 개가 응답에 없다.
- 마이그레이션을 적용한 뒤 옛 앱(`core-api`, `core-worker`, `core-batch`)이 깨진다.
- 기존 API 응답이나 화면이 달라진다.
- 값을 바꿔서 저장한다. 랭크 0 을 브론즈 I 로, 모르는 랭크 값을 프로로 저장하면 안 된다.

## 2. 결정

### 2.1 사용자가 정한 것

| # | 결정 | 시점 |
|---|---|---|
| 1 | 이번 작업은 저장까지다. 우리 API 응답과 화면은 나중에 한다. | 2026-11-19 |
| 2 | 브롤러별 현재 연승, 최고 연승, 장착 스킨(id·이름)도 함께 저장한다. | 2026-11-19 |
| 3 | 이름과 값을 모두 저장한다. nullable 보다 기본값(0, 빈 문자열)을 쓴다. 기어 레벨은 쓰지 않는다. | 2026-11-18 |
| 4 | 랭크의 값과 이름은 임베디드 타입으로 묶는다. 타입 이름은 `PlayerEntityRankedRank` 다(이름 정리 설계 2.2-m). | 2026-11-19 |

### 2.2 작성자가 정하고 사용자가 승인한 것 (2026-11-19)

| # | 결정 | 이유 |
|---|---|---|
| a | `PlayerEntityRankedRank(value, name)` 을 현재·시즌 최고·역대 최고에 세 번 쓴다. Elo 세 개는 평면 컬럼으로 둔다. | 3장. |
| b | 스킨은 임베디드 `PlayerBrawlerEntitySkin(brawlStarsId, name)` 으로 둔다. | 값과 이름을 묶는 모양을 `PlayerEntityClub`, `PlayerEntityRankedRank` 와 같게 한다. 스킨을 담는 테이블이 따로 없어 이름도 여기에 둔다. |
| c | 명성은 평면 컬럼 둘(`fame`, `fame_tier_name`)이다. | 명성은 점수와 등급 이름이 오고, 등급의 숫자 값은 오지 않는다. 값·이름 쌍이 아니다. |
| d | 기본값은 숫자 0, 문자열 `''`, boolean `false` 다. 응답에 필드가 없으면 기본값으로 저장한다. | 2.1-3. |
| e | 응답 DTO 의 새 필드는 모두 빠져도 되는 필드로 선언한다(`Int = 0`, `String? = null`, `Boolean = false`). | 랭크 이름 세 개는 실제로 빠진 응답이 있다. 나머지도 표본에 있었을 뿐 보장이 없다. non-null 필드에 null 이 와서 갱신이 실패한 적이 있다(`bce62133`). |
| f | 엔티티 생성자의 새 인자는 DB 기본값과 같은 기본값을 가진다. | 기본값만 든 줄은 "새 worker 가 아직 갱신하지 않은 줄"로 실제로 있는 상태다. 테스트 수십 곳의 생성 코드를 고치지 않아도 된다. |
| g | 랭크 값과 이름은 받은 그대로 저장한다. `RankedRank` enum 을 거치지 않는다. | enum 은 0 을 브론즈 I 로, 22 초과를 프로로 바꾼다. 원본을 남기는 것이 이 작업의 목적이다. |
| h | 기존 줄을 한꺼번에 채우지 않는다. 다음 갱신 때 채워진다. | 값의 출처가 공식 API 뿐이다. 갱신하지 않는 줄은 기본값으로 남는다. |
| i | 마이그레이션은 파일 하나(`V261119d`)다. `add column if not exists` 로 쓰고, 앱 배포 전에 적용한다. | 더하기만 하고 기본값이 있어 옛 앱이 영향받지 않는다(6장). |
| j | 용어 사전에 명성(fame), 엘로(elo), 역대(all time), 가족 친화(family friendly)를 더한다. 티어 항목의 설명에 명성 등급을 더한다. | 새 컬럼 이름에 쓰는 단어다. 스킨, 연승, 최고는 이미 있다. |
| k | 스펙과 DTO 의 대조는 이 작업에 넣지 않고, 뒤이어 따로 설계한다. | 놓친 것은 "응답에 있고 DTO 에 없는 필드"였다. 스펙은 실제 응답과 모양이 달라 잡음이 많다. 실제 응답과 비교하는 방식과 알림 수단을 따로 정해야 한다. |

## 3. 접근안

| 안 | 내용 | 좋은 점 | 나쁜 점 |
|---|---|---|---|
| **1. 평면 컬럼 + 값·이름 임베디드** (선택) | `player` 에 컬럼을 더한다. 랭크의 값과 이름만 임베디드로 묶어 세 번 쓴다. | 사용자의 구상과 같다. 읽을 때 조인이 없다. 컬럼마다 기본값을 둘 수 있다. | `player` 컬럼이 12개 늘어난다. |
| 2. (랭크, 이름, Elo) 묶음 임베디드 | 공식 응답의 세 묶음(현재, 시즌 최고, 역대 최고)을 그대로 임베디드 하나로 만든다. | 응답의 묶음과 모양이 같다. | "값과 이름"을 묶는 다른 임베디드(클럽, 스킨)와 규칙이 달라진다. 이미 정한 타입 이름(2.1-4)과도 어긋난다. |
| 3. 별도 테이블이나 JSON 컬럼 | 경쟁전 값을 `player` 밖에 둔다. | `player` 가 넓어지지 않는다. | 플레이어마다 값이 하나뿐인데 쓰기와 읽기가 한 번씩 늘어난다. JSON 은 컬럼별 기본값을 쓸 수 없다. |

1안으로 한다. 사용자가 랭크의 임베디드 구상을 먼저 냈고(2.1-4), 다른 안이 주는 이득이 없다.

## 4. 저장 모양

타입과 길이는 기존 컬럼의 관례를 따른다. 모든 새 컬럼은 `not null` 이고 기본값이 있다.

### 4.1 `player`

| 공식 필드 | 컬럼 | 타입, 기본값 | 엔티티 속성 |
|---|---|---|---|
| `fame` | `fame` | `int`, 0 | `fame` |
| `fameTierName` | `fame_tier_name` | `varchar(45)`, `''` | `fameTierName` |
| `rankedSeasonId` | `ranked_season_id` | `int`, 0 | `rankedSeasonId` |
| `rankedRank` | `ranked_rank` | `int`, 0 | `rankedRank.value` |
| `rankedRankName` | `ranked_rank_name` | `varchar(45)`, `''` | `rankedRank.name` |
| `rankedElo` | `ranked_elo` | `int`, 0 | `rankedElo` |
| `highestSeasonRankedRank` | `highest_season_ranked_rank` | `int`, 0 | `highestSeasonRankedRank.value` |
| `highestSeasonRankedRankName` | `highest_season_ranked_rank_name` | `varchar(45)`, `''` | `highestSeasonRankedRank.name` |
| `highestSeasonRankedElo` | `highest_season_ranked_elo` | `int`, 0 | `highestSeasonRankedElo` |
| `highestAllTimeRankedRank` | `highest_all_time_ranked_rank` | `int`, 0 | `highestAllTimeRankedRank.value` |
| `highestAllTimeRankedRankName` | `highest_all_time_ranked_rank_name` | `varchar(45)`, `''` | `highestAllTimeRankedRank.name` |
| `highestAllTimeRankedElo` | `highest_all_time_ranked_elo` | `int`, 0 | `highestAllTimeRankedElo` |

관측한 값의 범위는 이렇다.

- 랭크 이름은 가장 긴 것이 13자(`LEGENDARY III`), 명성 등급 이름은 18자(`STARR FORCE FAME I`)다.
- 랭크 값은 0~22 다. 0 은 경쟁전 기록이 없는 계정이고, 그때 시즌 id 도 0 이며 이름은 응답에 없다.
- 시즌이 바뀐 뒤 새 시즌 값이 아직 매겨지지 않은 계정도 현재 랭크와 시즌 최고가 0 으로 온다. 이때 역대 최고는 그대로 온다(2026-11-19 18:42 관측, [경쟁전 이름 정리 설계](2026-11-19-ranked-naming-design.md) 6.3). 그래서 0 은 "기록 없음"만이 아니라 "이번 시즌 값 없음"도 뜻한다.
- 명성이 0 인 계정에도 등급 이름(`GLOBAL FAME I`)은 온다. 그래서 `fame_tier_name` 이 `''` 인 줄은 새 worker 가 아직 갱신하지 않은 줄이다.
- 스펙은 이름 필드를 객체(`JsonLocalizedName`)로 적었지만 실제 응답은 문자열이다. 문자열로 받는다.

### 4.2 `player_brawler`

| 공식 필드 | 컬럼 | 타입, 기본값 | 엔티티 속성 |
|---|---|---|---|
| `currentWinStreak` | `current_win_streak` | `int`, 0 | `currentWinStreak` |
| `maxWinStreak` | `max_win_streak` | `int`, 0 | `maxWinStreak` |
| `skin.id` | `skin_brawlstars_id` | `bigint`, 0 | `skin.brawlStarsId` |
| `skin.name` | `skin_name` | `varchar(105)`, `''` | `skin.name` |

표본의 브롤러 14,434개에는 모두 스킨 객체가 있었고 이름이 가장 긴 것은 29자다. 스킨 id 는 `29000000` 번대다.

### 4.3 `club`

| 공식 필드 | 컬럼 | 타입, 기본값 | 엔티티 속성 |
|---|---|---|---|
| `isFamilyFriendly` | `family_friendly` | `boolean`, `false` | `familyFriendly` |

`is` 를 뗀 것은 `qualified_from_championship_challenge` 와 같은 관례다. 클럽 표본은 하나뿐이다(`true`).

## 5. 흐름

1. `brawlstars-client` 의 응답 DTO(`PlayerResponse`, `ClubResponse`)에 새 필드를 더한다(2.2-e). `BrawlerStatResponse` 는 연승과 스킨을 이미 읽는다.
2. `core-worker` 의 `Player.create`·`update`, `Club.create`·`update` 가 응답 값을 엔티티에 넘긴다. 문자열이 `null` 이면 `''` 로 바꾼다. 그 밖의 가공은 하지 않는다(2.2-g).
3. `db-core` 의 엔티티 셋(`PlayerEntity`, `PlayerBrawlerEntity`, `ClubEntity`)과 임베디드 둘(`PlayerEntityRankedRank`, `PlayerBrawlerEntitySkin`)이 값을 가진다.
4. `core-api` 와 `core-batch` 는 같은 엔티티를 읽지만 새 속성을 쓰지 않는다. 코드를 고치지 않는다.

## 6. 마이그레이션과 배포

- `V261119d` 는 세 테이블에 컬럼을 더한다. 줄 수가 적어 잠금 부담이 없다(운영 통계 기준 `player` 는 수십 줄, `player_brawler` 는 수천 줄 규모다).
- 앱 배포 전에 적용한다. 운영은 `ddl-auto: none` 이라, 컬럼이 없으면 새 앱의 조회와 저장이 실패한다.
- 옛 앱은 영향받지 않는다. 옛 앱의 `insert` 는 새 컬럼을 적지 않아 기본값이 들어가고, `select` 는 자기 컬럼만 읽는다.
- 되돌릴 때는 앱만 되돌린다. 컬럼은 남겨도 된다.
- `schema.sql` 도 최종 모양으로 고친다.

### 릴리스 노트에 옮길 내용

- Breaking Changes: 없다.
- 마이그레이션: `V261119d` 를 백엔드 배포 전에 적용한다. [순위 이름 설계](2026-11-19-ranked-naming-design.md) 8장의 1단계(병합 전, `V261119a` 와 함께)에서 적용하며, 파일 이름 순서와 달리 `V261119c` 보다 먼저 간다. 여러 번 실행해도 같다.
- 배포 뒤 확인: 플레이어 하나를 갱신하고 `player.fame_tier_name` 이 채워졌는지 본다.
- 롤백: 앱만 되돌린다. 컬럼은 남긴다.

## 7. 검증

- **빠진 필드:** 경쟁전 기록이 없는 계정의 실제 응답(랭크 이름 없음)과, 새 필드가 모두 빠진 응답을 클라이언트가 읽는다.
- **값 그대로:** worker 가 플레이어를 만들 때와 갱신할 때 12개 값, 브롤러의 연승·스킨, 클럽의 가족 친화 값이 응답과 같게 저장된다. 랭크 값 23 과 처음 보는 이름도 그대로 저장된다.
- **기록 없는 계정:** 랭크 0, 이름 `''`, 시즌 id 0 으로 저장된다.
- **값이 바뀌는 갱신:** 이미 저장된 플레이어를 다른 값의 응답으로 갱신하면 새 값으로 바뀐다. 기록이 있던 계정이 기록 없는 응답을 받으면 0 과 `''` 로 돌아간다.
- **마이그레이션:** 로컬 PostgreSQL 에서 두 번 실행해 오류가 없고, 새 컬럼을 적지 않은 `insert` 에 기본값이 들어가는지 본다.
- **기존 동작:** 백엔드 전체 테스트와 ktlint 가 통과한다. 프론트는 바뀌지 않는다.

## 8. 계획 단계에 맡기는 것

- 바꿀 파일의 전체 목록과 커밋을 나누는 방법.
- 테스트 픽스처(`PlayerEntityFixture` 등)에 새 값을 넣을지와 그 범위.
- 마이그레이션 파일의 제목.
- 임베디드 타입의 기본 인스턴스를 어디에 둘지.
