# 경쟁전 이름 정리 설계 (ranked 용어 · 시즌 id)

- 작성일: 2026-11-19
- 대상: `core/core-enum`, `core/core-api`, `core/core-batch`, `core/core-worker`, `infrastructure/db-core`, `imstargg-frontend`, `docs`
- 상태: 설계 확정 (사용자 승인 2026-11-19). 같은 날 낮에 시즌 타입을 경쟁전 2.0 이전과 2.0 으로 나누도록 고쳤다(2.1-3·4, 2.3, 6장).
- 기준: `origin/develop` `53d2eefc`, 운영 DB 2026-11-19 오전, 공식 API 실응답 2026-11-18~19
- 구현 계획: [2026-11-19-ranked-naming.md](../plans/2026-11-19-ranked-naming.md)
- 관련: 이 문서는 한 브랜치에서 이어지는 작업 묶음의 첫 번째다. 뒤따르는 작업은 프로필 필드 추가(명성·경쟁전), 전투 stats·밴된 브롤러, 운영 폴더, 에셋 수집 스킬, 에셋 저장이다.

## 1. 배경과 목표

공식 API 의 플레이어 프로필에는 `rankedRank`, `rankedElo`, `rankedSeasonId` 가 있다. 우리 코드는 같은 개념을 `SoloRankTier`, `SoloRankSeason`(키 `"번호-월"`)으로 부른다. 다음 작업들이 프로필의 경쟁전 필드를 저장하므로, 그 전에 이름을 공식 용어에 맞춘다.

**목표**

- 경쟁전의 등급·시즌·맵 풀 이름을 공식 용어 `ranked` 로 옮긴다.
- 시즌 식별자를 `"번호-월"` 키에서 공식 시즌 ID(정수)로 바꾼다.
- 동작은 바꾸지 않는다. 예외는 둘이다. 화면의 시즌 표시가 바뀌고(2.2-a), 경쟁전 맵 풀 조회가 실패해도 이벤트 화면과 빌드가 죽지 않게 한다(2.2-l).

**하지 않는 것**

- 프로필의 명성·경쟁전 필드 추가, 등급 0(기록 없음)의 표현. 다음 작업에서 한다.
- 시즌의 날짜 계산 규칙 변경.
- 전투 유형 값(`BattleType`)과 전투 유형으로 가른 이름의 변경(4장).
- 트로피전 쪽 이름 변경, 화면의 한국어 문구 변경.

**이렇게 되면 실패다**

- 배포 중이나 배포 뒤에 통계·전적·이벤트 화면이 오류 페이지로 보인다. 빈 상태나 안내 문구는 괜찮다.
- 배포 뒤 경쟁전 구간 통계가 옛 값 줄과 새 값 줄로 갈라져 숫자가 줄어든다.
- 시즌 기간 안의 시각에 대해 시즌 id 가 공식 `rankedSeasonId` 와 어긋난다. 시즌 사이 공백 시각은 6.4 를 따른다.
- 새 프론트의 빌드가 옛 백엔드를 상대로 실패한다(8장).
- 옛 표기(`SoloRank`, `soloRank`, `solo_rank`, `SOLO_RANK`, `solo-rank`)가 5.6 의 허용 목록 밖에 남는다.

## 2. 결정

### 2.1 사용자가 정한 것 (2026-11-19)

| # | 결정 |
|---|---|
| 1 | 명칭은 "자리별 공식 용어"로 한다(3장의 1안). |
| 2 | 뒤따르는 작업까지 모두 현재 브랜치에서 진행하고 PR 은 하나다. |
| 3 | 시즌 타입은 경쟁전 2.0 이전 시즌과 경쟁전 2.0 시즌을 모두 다룬다. 2.0 시즌(id 31 부터)은 번호·월로 나눠 부를 수 있다. 사용자가 아는 바로는 2.0 이전에는 시즌을 1, 2, 3… 한 숫자로 불렀고, 공식 id 는 그 번호를 이어 쓰는 것으로 본다. |
| 4 | 다음 시즌을 51 로 가정하고 구현을 진행한다. 2026-11-19 18:00(KST) 뒤에 한 번 확인한다(6.3). |

### 2.2 작성자가 정하고 사용자가 승인한 것 (2026-11-19)

| # | 결정 | 이유 |
|---|---|---|
| s | 시즌 식별자를 번호·월 대신 공식 시즌 id 로 바꾼다. 날짜 계산은 그대로 둔다. 번호·월은 id 에서 계산하는 값으로 남긴다(2.1-3). | 사용자가 바꿔도 되는지 검토를 요청했다. 검토 결과 바꿀 수 있다고 봤다(6장). |
| a | 화면의 "시즌 5-4"는 "시즌 50"이 된다. API 응답도 id 만 준다. | 식별자를 id 로 통일한다(2.2-s). 2.0 시즌은 id 에서 번호·월을 계산할 수 있어(6.1) "5-4" 표시로 되돌리기 쉽다. |
| b | 등급 이름 `MASTER` 를 `MASTERS` 로 바꾼다. | 공식 표기가 `MASTERS III` 다. 구간 값도 함께 바뀌므로 같은 이전에 싣는다. |
| c | 옛 API 이름을 함께 살려 두는 호환 코드를 두지 않는다. 배포 사이 수 분의 창을 받아들인다(8장). | 프론트는 main 병합 즉시 자동 배포되고 백엔드는 그 뒤 수동 배포라, 창을 없애려면 릴리스를 둘로 나눠야 한다. PR 하나(2.1-2)와 맞지 않는다. |
| d | 맵 풀 테이블은 이름을 바꾸지 않고 새 테이블을 만들어 복사한다. 옛 테이블은 배포 확인 뒤 지운다. | DDL 을 먼저 적용해도 옛 앱이 계속 동작한다(기존 릴리스 관행). |
| e | 통계 구간 값은 패치 통계 배치를 멈춘 사이에 `update` 로 바꾼다. | 배치가 줄에 수를 더해 가므로, 값이 섞이면 같은 키가 두 줄로 갈라진다. |
| f | 옛 URL 값(`?tier=SOLO_RANK_*`)은 프론트가 새 값으로 받아 준다. | 공유된 링크가 기본 구간으로 조용히 바뀌지 않게 한다. |
| g | `RankedRank.of(0)` 은 지금처럼 브론즈 I 을 돌려준다. | 이 작업은 이름만 바꾼다. 기록 없음은 다음 작업에서 다룬다. |
| m | `RankedRank` 는 `core-enum` 의 등급 enum 이름이다. 다음 작업에서 값과 이름을 함께 저장할 `db-core` 의 임베디드 타입은 `PlayerEntityRankedRank` 로 부른다. | 사용자는 임베디드 타입을 `RankedRank` 로 떠올렸다. `db-core` 의 임베디드 타입은 `PlayerEntityClub` 처럼 `{엔티티}Entity{부분}` 으로 짓는 관례가 있어, enum 과 이름이 겹치지 않게 나눈다. |
| h | 프론트의 컴포넌트·훅·CSS 클래스 이름도 함께 바꾼다. | 옛 표기를 남기지 않는다(1장). |
| i | 이 작업의 계획은 브랜치의 커밋, 마이그레이션 파일, 릴리스 노트에 옮길 내용까지다. 8장의 배포 단계는 계획의 태스크가 아니다. | PR 이 하나라 뒤따르는 작업이 끝나야 병합된다. 8장은 그 릴리스 때 쓰는 절차다. |
| j | 패치 통계 CronJob 을 멈추지 않고, 잡이 돌지 않는 시간대에 구간 값을 바꾼다(8장). | 이 저장소의 values 에는 정지 설정이 없다. 클러스터에서 손으로 멈추면 ArgoCD 의 자동 복구가 되돌릴 수 있다(차트는 다른 저장소에 있어 확인하지 못했다). 잡 사이 간격이 2시간 넘게 있다. |
| k | 시즌 사이 공백 시각을 다음 시즌으로 보는 지금 동작을 그대로 둔다(6.4). | 날짜 계산은 바꾸지 않는다(2.2-s). |
| l | 경쟁전 맵 풀 조회가 실패하면 빈 목록으로 다룬다. 이벤트 상세의 `generateStaticParams` 와 이벤트 목록 화면이 대상이다. | 새 프론트는 옛 백엔드를 상대로 빌드되고 잠시 동작해야 한다(8장). 지금은 이 호출이 실패하면 빌드와 화면이 함께 죽는다. |

### 2.3 작성자가 정하고 사용자가 확정한 것 (2026-11-19 낮)

| # | 결정 | 이유 |
|---|---|---|
| n | 시즌 타입을 sealed 로 두고 하위 타입을 `RankedSeason.V1`(2.0 이전), `RankedSeason.V2`(2.0)로 나눈다(6.1). 기간·번호·월·`next()` 는 `V2` 만 가진다. | 2.0 이전 시즌의 기간 규칙을 모른다. 한 클래스에 두면 기간이 nullable 이 된다. 날짜가 필요한 쪽(통계, 맵 풀, 전투의 시즌 판정)은 `V2` 를 받아, 날짜 없는 시즌이 들어올 길을 형으로 막는다. 이름은 공지의 "경쟁전 2.0"에서 왔다(용어 사전 `2.0`=`v2`). |

## 3. 접근안

| 안 | 내용 | 장점 | 단점 |
|---|---|---|---|
| **1. 자리별 공식 용어 (선택)** | API 가 그 자리에서 쓰는 단어를 그대로 쓴다. 전투 유형으로 가른 것은 `ranked`(트로피전)·`soloRanked`(경쟁전), 그 밖의 경쟁전 개념은 `ranked`. | 공식 문서와 1:1 로 맞는다. 뜻이 뒤바뀌는 경로가 없다. 바꾸는 범위가 가장 작다. | `ranked` 한 단어가 문맥에 따라 두 뜻을 갖는다. |
| 2. `ranked` 는 경쟁전만 | 트로피전 쪽 이름을 `trophy` 로 옮긴다. | 한 단어가 한 뜻이다. | `/brawler/ranked` 의 뜻이 트로피전에서 경쟁전으로 뒤바뀐다. 배포 사이에 옛 프론트가 다른 통계를 조용히 받는다. 범위가 가장 크다. |
| 3. `soloRanked` 로 통일 | `SoloRankedRank`, `SoloRankedSeason`. | 충돌이 없다. | 공식 프로필 필드(`rankedRank`)와 어긋난다. 다음 작업의 필드 이름이 길어진다. |

사용자가 1안을 골랐다. 공식 문서와 맞고, 뜻이 뒤바뀌는 경로가 없으며, 범위가 가장 작다.

## 4. 이름 규칙

1. **전투 유형 값과 그 값으로 가른 것**은 공식 전투 유형 값을 따른다. `ranked` 는 트로피전, `soloRanked` 는 경쟁전 전투다. `BattleType`, `/brawler/solo-ranked`, `getRankedBrawlerStatistics`(트로피전), `getSoloRankedBrawlerStatistics` 가 여기에 든다. 바꾸지 않는다.
2. **그 밖의 경쟁전 개념**(등급, 시즌, 점수, 맵 풀, 등급 구간)은 `ranked` 를 쓴다. 공식 프로필 필드와 게임 데이터의 표기다.
3. 옛 표기 `solo rank`(끝에 `ed` 가 없는 형태)는 없앤다. 경쟁전 전투를 가리키던 `soloRankBattle` 류는 규칙 1 에 따라 `soloRankedBattle` 이 된다.

### 용어 사전 변경 (`docs/superglossary/glossary.md`)

| 한글 | 지금 | 바꾼 뒤 |
|---|---|---|
| 경쟁전 | `solo rank` — 경쟁전 모드·시즌·티어. 전투 유형 값은 SOLO_RANKED | `ranked` — 경쟁전의 등급·시즌·점수·맵 풀. 경쟁전 전투의 전투 유형 값은 `soloRanked`(BattleType.SOLO_RANKED). 금지: `solo rank` |
| 트로피전 | `ranked` — 트로피가 걸린 일반 전투(BattleType.RANKED) | `ranked` — 전투 유형 값과 그 값으로 가른 이름에만 쓴다(BattleType.RANKED). 그 밖의 `ranked` 는 경쟁전이다 |
| 순위 | `rank` — 등수… ranked는 트로피전 | `rank` — 등수(순위형 전투·랭킹). 설명 끝의 "ranked는 트로피전"은 위 두 행을 가리키도록 고친다 |
| 랭크 (새 행) | — | `rank` — 경쟁전 등급(RankedRank). 등수는 순위 |
| 티어 | `tier` — 통계 등급(S~D)·경쟁전 등급·트로피 구간 | `tier` — 통계 등급(S~D)·통계 필터의 구간(StatsTierRange). 경쟁전 등급은 랭크 |
| 시즌 | `season` — 브롤패스·경쟁전 시즌 | 그대로. 경쟁전 시즌의 식별자는 공식 시즌 ID(`ranked_season_id`)라고 덧붙인다 |

사전은 한글 열 코드포인트 순으로 정렬된 표다. 순서를 지킨다.

## 5. 이름 대응표

표에 없는 이름은 4장의 규칙으로 정한다.

### 5.1 `core-enum`

| 지금 | 바꾼 뒤 |
|---|---|
| `SoloRankTier` | `RankedRank` |
| `SoloRankTier.MASTER_1` ~ `MASTER_3` | `RankedRank.MASTERS_1` ~ `MASTERS_3` |
| `SoloRankSeason` | `RankedSeason` (6장) |
| `StatsTierRange.SOLO_RANK_MYTHIC_PLUS` | `StatsTierRange.RANKED_MYTHIC_PLUS` |
| `StatsTierRange.SOLO_RANK_LEGENDARY_PLUS` | `StatsTierRange.RANKED_LEGENDARY_PLUS` |
| `StatsTierRange.SOLO_RANK_MASTER_PLUS` | `StatsTierRange.RANKED_MASTERS_PLUS` |
| `StatsTierRange.MIN_SOLO_RANK_TIER` | `StatsTierRange.MIN_RANKED_RANK` |

`StatsTierRange` 라는 형 이름과 `TROPHY_*` 값은 그대로다.

### 5.2 DB

| 지금 | 바꾼 뒤 |
|---|---|
| 테이블 `battle_event_solo_rank_event` | `battle_event_ranked_event` |
| 컬럼 `battle_event_solo_rank_event_id` | `battle_event_ranked_event_id` |
| 컬럼 `solo_rank_season_key varchar(45)` | `ranked_season_id int` |
| 인덱스 `uk_battle_event_solo_rank_event__1` | `uk_battle_event_ranked_event__1` (`ranked_season_id, event_brawlstars_id`) |
| `tier_range` 값 `SOLO_RANK_MYTHIC_PLUS`, `SOLO_RANK_LEGENDARY_PLUS`, `SOLO_RANK_MASTER_PLUS` | `RANKED_MYTHIC_PLUS`, `RANKED_LEGENDARY_PLUS`, `RANKED_MASTERS_PLUS` |

엔티티·리포지토리 이름도 따라 바뀐다(`BattleEventRankedEventEntity`, `findAllByRankedSeasonId` 등).

### 5.3 `core-api` 의 공개 계약

| 지금 | 바꾼 뒤 |
|---|---|
| `GET /v1/events/solo-rank?seasonKey=5-4` (파라미터는 선택) | `GET /v1/events/ranked?seasonId=50` (파라미터는 선택) |
| `GET /v1/seasons/solo-rank` | `GET /v1/seasons/ranked` |
| 시즌 응답 `{key, number, month, startAt, endAt}` | `{id, startAt, endAt}` |
| `…/brawler/solo-ranked?seasonKey=5-4` | `…/brawler/solo-ranked?seasonId=50` (경로는 그대로) |
| `…/brawler-role/solo-ranked?seasonKey=5-4` | `…/brawler-role/solo-ranked?seasonId=50` (경로는 그대로) |
| 전적 참가자 필드 `soloRankTier` (값 `MASTER_1` 등) | `rankedRank` (값 `MASTERS_1` 등) |
| 통계 요청의 `tierRange=SOLO_RANK_*` | `tierRange=RANKED_*` |

### 5.4 `core-batch`, `core-worker`

`SoloRankSeasonCache` → `RankedSeasonCache`, `resolveSoloRankSeason` → `resolveRankedSeason`, `getSoloRankEvents`·`saveSoloRankEvent`·`createSoloRankEvents`·`existingSoloRankEventIds` → `…RankedEvent…`. 경쟁전 전투를 가리키는 `soloRankBattle(s)`, `soloRankResultBattle` 은 `soloRankedBattle(s)`, `soloRankedResultBattle` 이 된다.

### 5.5 `imstargg-frontend`

| 지금 | 바꾼 뒤 |
|---|---|
| 형 `SoloRankTier`, 필드 `soloRankTier` | `RankedRank`, `rankedRank` |
| 형 `SoloRankSeasonResponse`, 상태 `soloRankSeasonKey` | `RankedSeasonResponse`, `rankedSeasonId` (숫자) |
| 훅 `useSoloRankEvents`, `useSoloRankSeasons` | `useRankedEvents`, `useRankedSeasons` |
| 컴포넌트 `SoloRankSection`, `SoloRankCard`, `RankTierIcon` | `RankedEventSection`, `RankedEventCard`, `RankedRankIcon` |
| CSS 클래스 `.solorank-card*` | `.ranked-event-card*` |
| `domain/battle/tierLabels.ts` 의 경쟁전 등급 함수들 | `rankedRank` 로 시작하는 이름 |
| 구간 값 `SOLO_RANK_*`, 라벨·아이콘 표의 키 | `RANKED_*` |
| 시즌 표시 "시즌 {number}-{month}" | "시즌 {id}" |

`parseTierRange` 는 옛 값 세 개(`SOLO_RANK_MYTHIC_PLUS`, `SOLO_RANK_LEGENDARY_PLUS`, `SOLO_RANK_MASTER_PLUS`)를 새 값으로 바꿔 받는다(2.2-f).

`imstargg-admin-frontend` 와 `core-admin` 에는 옛 표기가 없다(2026-11-19 두 곳 모두 검색).

### 5.6 옛 표기가 남아도 되는 곳

- 전투 유형 값과 그 값으로 가른 이름: `soloRanked`, `SOLO_RANKED`, `isSoloRanked`, `/solo-ranked`, `getSoloRankedBrawler…`.
- 마이그레이션 SQL 과 릴리스 노트(옛 이름을 가리켜야 한다).
- 프론트의 옛 URL 값 대응표(2.2-f).
- 지난 설계·계획·릴리스 문서. 고치지 않는다.

### 5.7 문서

루트 `AGENTS.md` 의 "경쟁전(Solo Rank)"을 "경쟁전(Ranked)"으로 고친다. `docs/superdomain/DOMAIN.md` 는 한국어 개념만 적고 있어 바꿀 것이 없는지 계획 단계에서 확인한다.

## 6. 시즌 id

### 6.1 모양

```kotlin
sealed class RankedSeason {
    abstract val id: Int

    class V1 : RankedSeason()   // 경쟁전 2.0 이전. id 1~30. id 만 안다.
    class V2 : RankedSeason() { // 경쟁전 2.0. id 31 부터.
        val number: Int
        val month: Int
        val startAt: OffsetDateTime
        val endAt: OffsetDateTime
    }
}
```

- 정체성은 공식 시즌 id 하나다. `RankedSeason.ofId(id)` 는 id 범위로 `V1` 이나 `V2` 를 돌려준다. 1 보다 작은 값과 상한을 넘는 값은 거부한다.
- `V1` 은 id 만 가진다. 2.0 이전의 기간 규칙과 이름 규칙은 모르므로 지어내지 않는다.
- `V2` 의 첫 시즌(2025-02-25 18:00 ~ 2025-04-16 18:00 KST)의 id 는 31 이다. `V1` 의 범위는 이 값에서 유도한다(1 ~ 31-1). 6.3 의 확인이 어긋나면 이 상수 하나와 테스트 값, 7.1 의 복사식을 고친다.
- `V2` 의 번호·월은 id 에서 계산한다. 번호는 4개월 단위(프로 패스 한 회)이고 월은 그 안의 순서(1~4)다. `number = (id - 31) / 4 + 1`, `month = (id - 31) % 4 + 1`. 31 → 1-1, 50 → 5-4, 51 → 6-1.
- `V2.next()` 는 id 를 1 올리고, 날짜는 지금 규칙(매달 셋째 목요일 18:00 시작, 다음 시작 하루 전 18:00 종료)을 그대로 쓴다.
- 날짜로 찾는 `of(time)`, `current(clock)`, `all(clock)`, 그리고 `isLast(clock)` 은 `V2` 의 것이고 동작은 지금과 같다. `V2.ofId(id)` 는 2.0 시즌 id 만 받는다. 날짜가 필요한 호출부(통계, 맵 풀, 전투의 시즌 판정)는 `V2` 를 쓴다.
- `key`, `ofKey`, `"번호-월"` 문자열은 없앤다.
- 공식 API 는 경쟁전 기록이 없는 계정에 `rankedSeasonId = 0` 을 준다. 0 은 시즌이 아니므로 `ofId(0)` 은 거부한다. 프로필의 "시즌 없음" 표현은 다음 작업(프로필 필드 추가)에서 정한다.

### 6.2 대응 근거

| 우리 키 | 순번 | 기간 (KST) | id |
|---|---|---|---|
| 1-1 | 1 | 2025-02-25 18:00 ~ 2025-04-16 18:00 | 31 |
| 5-4 | 20 | 2026-10-15 18:00 ~ 2026-11-18 18:00 | 50 |
| 6-1 | 21 | 2026-11-19 18:00 ~ 2026-12-16 18:00 | 51 |

- 옛 키에서 id 로 바꾸는 식은 `id = 30 + (번호 - 1) × 4 + 월` 이다.
- 관측은 한 점이다. 2026-11-18 22시와 11-19 10시(KST)에 받은 프로필 181개(일부 중복) 가운데 경쟁전 기록이 있는 153개는 모두 `rankedSeasonId = 50` 이었다. 기록이 없는 28개는 0 이다. 1~49 는 관측되지 않았다.
- 공식 공지(2025-02-14, "사라졌던 경쟁전이 부활했습니다!!")는 "경쟁전 2.0 시즌"이 2월 25일 업데이트 직후 시작해 4월 16일까지이고, 두 번째 시즌이 4월의 셋째 목요일에 시작한다고 적었다. 같은 공지는 프로 패스를 4개월 단위로 소개한다. 번호-월 구조와 첫 시즌 날짜가 공지와 맞는다. 공지는 시즌 id 를 언급하지 않는다.
- 1~30 이 2.0 이전 시즌이라는 것은 사용자의 지식(2.1-3)과 50 한 점에서 거꾸로 센 추정이다. 확인된 사실은 아니다.

### 6.3 18시 확인

2026-11-19 18:00(KST) 뒤에 같은 계정들의 `rankedSeasonId` 를 다시 받는다. 이 문서를 쓴 세션이 실행하고, 결과를 아래 "확인 결과"에 적는다. 비교용 표본 17개와 호출 도구는 그 세션의 작업 폴더에 있고 저장소에는 없다. 구현은 51 가정으로 먼저 진행한다(2.1-4).

- 51 로 바뀌면 대응이 맞다.
- 51 이 아니면(그대로 50 이거나 다른 값이면) 사용자에게 알린다. 경기를 치러야 값이 바뀌는 경우일 수 있으므로, 그날 경쟁전을 한 계정으로 한 번 더 본다. 대응이 틀렸으면 6.1 의 상수와 테스트 값, 7.1 의 복사식을 고친다.

**확인 결과 (2026-11-19 18:42 KST, 표본 17개 모두 조회):** 51 로 바뀌었다. 대응이 맞다.

- 같은 날 09:57 에는 17개 모두 50 이었다. 18:42 에는 13개가 51, 4개가 0 이다. 50 이나 그 밖의 값은 없다.
- 51 인 13개는 `rankedRank` 가 2 내려갔고 `rankedElo` 는 그 랭크의 시작 값이 됐다(예: 17 → 15, 6923 → 5500). 전환 뒤 경기를 한 계정은 거기서 더 움직였다. `highestSeasonRanked*` 는 새 시즌 값으로 다시 시작했다.
- 0 인 4개는 `rankedRank`, `rankedElo`, `highestSeasonRanked*` 도 0 이고 두 랭크 이름이 응답에 없다. 새 시즌 값이 아직 매겨지지 않은 계정으로 보인다. 전환 뒤 접속하지 않아서인지는 확인하지 못했다. 6.2 의 "기록이 없는 28개"에도 이런 계정이 섞여 있을 수 있다.
- `highestAllTimeRanked*` 는 17개 모두 바뀌지 않았다.

### 6.4 시즌 사이 공백

시즌은 종료(수요일 18:00)와 다음 시작(목요일 18:00) 사이에 하루가 빈다. 지금 코드는 이 공백의 시각을 다음 시즌으로 본다(`SoloRankSeason.of`, `SoloRankSeasonCache.get`). 이 동작을 그대로 둔다.

- 공식 값은 공백 동안 끝난 시즌의 id 를 유지했다. 6.2 의 근거 시각 둘은 모두 공백 안이고, 공식 값은 50, 우리 계산은 51 이다.
- 표본의 경쟁전 전투 80판은 모두 11-18 15:36(KST) 이전이다. 공백 동안 치러진 경쟁전 전투는 없었다. 전투를 시즌에 붙이는 일은 이 차이의 영향을 받지 않는 것으로 보인다.
- 남는 차이는 `current()` 와 `all()` 이다. 공백 하루 동안 시즌 목록에 다음 시즌이 먼저 보인다. 지금도 그렇게 동작한다.
- 테스트는 지금 동작을 고정한다. 공백 시각을 끝난 시즌으로 바꾸는 일은 이 작업의 범위가 아니다.

## 7. 저장된 값과 스키마

마이그레이션 파일은 기존 규칙(`db/migration/V{yyMMdd}{순번}__{제목}.sql`, 멱등, 수동 적용)을 따른다. `schema.sql` 도 최종 모양으로 고친다. 엔티티의 `@Table` 인덱스 표기도 맞춘다.

### 7.1 맵 풀 테이블 (먼저 적용, 옛 앱과 호환)

1. `battle_event_ranked_event` 와 유니크 인덱스를 만든다(`if not exists`).
2. 옛 테이블의 줄을 복사한다. 시즌 키는 6.2 의 식으로 id 로 바꾼다. `on conflict do nothing` 으로 여러 번 실행해도 같다.
3. 운영에는 26줄이 있고 키는 모두 `5-4` 다(2026-11-19).

옛 테이블은 그대로 둔다. 옛 앱은 옛 테이블을, 새 앱은 새 테이블을 쓴다. 옛 테이블 삭제는 별도 마이그레이션 파일로 두고 8장의 마지막 단계에서 적용한다.

### 7.2 통계 구간 값 (배포 때 적용)

- 대상은 `tier_range` 컬럼이 있는 패치 통계 테이블 전부다. 2026-11-19 기준 다섯 개(`brawler_battle_result_stats`, `brawler_battle_rank_stats`, `brawler_enemy_battle_result_stats`, `brawler_pair_battle_result_stats`, `brawler_trio_battle_result_stats`)이고 합쳐 약 30만 줄이다. 계획 단계에서 `schema.sql` 로 목록을 다시 확정한다.
- 옛 값 세 개를 새 값으로 `update` 한다. `where tier_range = '옛 값'` 이라 여러 번 실행해도 같다.
- `brawler_battle_rank_stats` 에는 경쟁전 구간 줄이 없다(순위형 전투는 경쟁전이 아니다). `update` 가 0줄이어도 정상이다.
- `stats_checkpoint` 에는 구간 값이 없다. `brawler_gear_ownership_stats` 의 `trophy_range` 는 대상이 아니다.
- 패치 통계 배치는 줄에 수를 더해 간다(`PatchStatsWriter`). 새 배치가 `update` 전에 돌면 같은 키에 새 값 줄이 따로 생겨 숫자가 갈라진다. 그래서 배치를 멈춘 사이에 적용한다(8장).
- 되돌릴 때 쓸 역방향 `update` 문을 릴리스 노트에 적는다.
- 다섯 테이블을 읽는 리포지토리 조회는 모두 구간 값을 조건으로 건다(2026-11-19 `statistics/repository` 확인). 그래서 값이 바뀐 뒤 옛 API 는 옛 값으로 조회해 빈 결과를 받고, 모르는 enum 값을 읽어 오류가 나지는 않는다. 상속된 `findAll` 같은 조건 없는 조회를 부르는 곳이 없는지는 계획 단계에서 한 번 더 확인한다. 있으면 8장의 4→5 순서를 다시 정한다.

### 7.3 캐시

- Redis 통계 캐시는 값에 클래스 이름을 함께 저장하고 30분 뒤 지워진다. 읽기 오류는 `RedisFallbackCacheErrorHandler` 가 캐시 없음으로 처리한다.
- 계획 단계에서 캐시에 들어가는 형 가운데 이름이 바뀌는 것이 있는지 확인한다. 있으면 배포 직후 30분 동안 그 항목이 캐시 없이 조회된다는 점을 릴리스 노트에 적는다. 캐시 키에 구간 값이 들어가면 새 키로 다시 쌓인다.
- 앱 안의 Caffeine 캐시는 재기동으로 비워진다.
- 확인 결과(2026-11-19): 이름이 바뀐 `RankedRank`·`RankedSeason`·`StatsTierRange` 값은 캐시되는 반환 형(`STATISTICS`·`STATS_EVENT_MODE`·`BATTLE_EVENT`·`BRAWLER` 캐시) 안에 없다. 없음. `StatsTierRange` 는 `STATISTICS` 캐시 키 문자열에만 들어가며 새 키로 다시 쌓인다.

## 8. 배포 순서와 창

| 단계 | 하는 일 | 그 사이 상태 |
|---|---|---|
| 0 | 6.3 의 확인 결과가 51 인지 본다 | — |
| 1 | 7.1 적용 (새 맵 풀 테이블 생성·복사), `V261119d` 적용 (프로필 필드 컬럼 추가, [프로필 필드 저장 설계](2026-11-19-profile-fields-design.md) 6장), `V261119e`·`V261119f` 적용 (전적 컬럼 추가와 통계 전투 팀원 테이블, [전투 stats 저장 설계](2026-11-19-battle-stats-design.md) 7.1). `V261119f` 는 파일 머리말의 적용 방법대로 한다: 문장 단위로 적용하고(한 트랜잭션으로 묶지 않는다), 02:00 KST 의 파티션 잡과 패치 통계 잡이 도는 때를 피한다 | 옛 앱 그대로 동작 |
| 2 | main 병합. 프론트가 자동 배포된다 | **창 시작.** 새 프론트가 옛 백엔드를 부른다 |
| 3 | 패치 통계 잡 다섯 개가 방금 끝났고 돌고 있는 잡이 없는지 로그로 확인 | — |
| 4 | 7.2 적용 (구간 값 `update`) | 옛 API 는 경쟁전 구간을 빈 결과로 돌려준다 |
| 5 | `core-api`, `core-batch`, `core-worker` 배포. `core-batch` 의 새 이미지가 CronJob 에 반영된 것을 확인한 뒤 `core-worker` 를 올린다([전투 stats 저장 설계](2026-11-19-battle-stats-design.md) 7.2) | **창 끝** (`core-api` 가 뜨는 시점) |
| 6 | 7.1 의 복사를 한 번 더 실행 | 창 동안 옛 배치가 옛 테이블에 쓴 줄을 옮긴다 |
| 7 | 다음 패치 통계 잡이 새 이미지로 돌고 새 값으로 쓰는지 확인 | — |
| 8 | 확인 뒤 옛 맵 풀 테이블 삭제 | — |

패치 통계 잡은 3시간마다 0·10·20·30·40분에 돈다. CronJob 은 멈추지 않는다(2.2-j). 3~6 단계를 마지막 잡이 끝난 뒤부터 다음 0분 전까지의 간격(2시간 남짓) 안에 한다.

- 4단계(구간 값 `update`)는 5단계의 `core-batch` 배포를 바로 이어서 할 수 있을 때만 시작한다.
- 다음 0분의 20분 전까지 `core-batch` 새 이미지가 CronJob 에 반영되지 않았으면, 역방향 `update` 로 되돌리고 다음 간격에 다시 한다. 옛 이미지의 잡이 새 값 위에서 돌면 줄이 갈라진다.
- 1단계는 릴리스 때 병합 전에 적용한다. 계획 단계에서 하지 않는다(2.2-i).

### 창 동안 보여야 하는 모습

새 프론트가 옛 백엔드를 부르는 동안, 아래 화면은 오류 페이지가 아니라 빈 상태나 숨김이어야 한다.

| 화면 | 원인 | 보여야 하는 모습 |
|---|---|---|
| 프론트 빌드 (`/events/[id]` 의 `generateStaticParams`) | 옛 API 가 `/v1/events/ranked` 를 `/v1/events/{id}` 로 받아 400 을 준다 | 빌드가 성공한다. 로테이션 이벤트만 미리 만든다 |
| 이벤트 목록의 경쟁전 맵 풀 | 위와 같다 | 구역이 비거나 숨겨진다. 로테이션은 보인다 |
| 플레이어 통계의 경쟁전 시즌 선택 | `/v1/seasons/ranked` 가 404 또는 400 | 선택지가 비고 통계는 빈 상태 |
| 전적의 참가자 등급 아이콘 | `rankedRank` 필드가 없음 | 아이콘이 안 보인다 |
| 통계 화면의 경쟁전 구간(신화+ 등) | 옛 API 가 `tierRange=RANKED_*` 를 거부 | 빈 상태나 "통계를 준비하고 있습니다" 안내 |

트로피 구간 통계(기본 화면)는 영향이 없다. 위 두 줄(빌드, 이벤트 목록)은 지금 코드가 만족하지 않는다. 맵 풀 호출을 예외 처리 없이 기다리기 때문이다(`app/events/[id]/page.tsx`, `app/events/page.tsx`). 2.2-l 로 고친다. 나머지 화면은 구현 중에 확인하고, 만족하지 않는 것만 고친다.

### 롤백

- 8단계 전에는 옛 테이블이 남아 있어 앱만 되돌리면 맵 풀은 그대로 동작한다.
- 구간 값은 역방향 `update` 를 먼저 적용한 뒤 `core-api`·`core-batch` 를 되돌린다. 이때도 배치를 멈춘다(패치 통계 잡의 간격 안).
- `core-batch` 를 되돌릴 때는 그 앞에 통계 전투의 `teams` 문서를 되살린다([전투 stats 저장 설계](2026-11-19-battle-stats-design.md) 7.3). 이 순서를 건너뛰면 옛 배치가 새 전투를 읽다가 실패한다.
- 전체 순서: `core-worker` 롤백 → 새 `core-worker` 파드 0 확인 → 되살리기 SQL(날짜마다. 간격 밖이어도 되고 02:00 KST 는 피한다) → `teams` 가 `NULL` 인 행 0 확인 → [간격 안] 역방향 `update` → `core-api`·`core-batch` 롤백.
- 역방향 `update` 는 `teams` 가 `NULL` 인 행이 0 인 것을 확인한 뒤에만 한다. 역방향 `update` 와 `core-api`·`core-batch` 롤백은 한 간격 안에서 한다. 되살리기가 길어져도 역방향 `update` 를 늦출 뿐이다.
- 프론트는 Amplify 에서 이전 빌드로 되돌린다.

## 9. 검증

- **옛 표기 검색:** 1장의 다섯 표기를 저장소 전체에서 검색해, 남은 것이 5.6 의 허용 목록에만 있는지 확인한다.
- **용어 검사:** `superglossary:check` 로 바뀐 이름이 사전과 맞는지 본다.
- **시즌:** `RankedSeason` 테스트가 6.2 표의 세 줄(id 31, 50, 51 의 시작·종료 시각과 번호·월), `V1`·`V2` 의 경계(30, 31), `ofId`·`of(time)`·`next()` 를 고정한다.
- **구간 값 이전:** 로컬 PostgreSQL 에 옛 값 줄을 넣고 7.2 의 `update` 를 두 번 실행해, 줄 수가 같고 옛 값이 0줄인지 본다.
- **맵 풀 복사:** 로컬에서 7.1 을 두 번 실행해 줄 수가 같은지 본다.
- **백엔드:** `env -u SPRING_PROFILES_ACTIVE ./gradlew check` 와 ktlint.
- **프론트:** 타입 검사, 단위 테스트, 그리고 창의 모습(8장 표) 확인. 창 확인은 새 프론트를 옛 백엔드(운영 API)에 붙여 한다. `pnpm build` 가 성공하는지 보고, 네 화면을 연다.
- **배포 뒤:** 경쟁전 구간 통계의 표본 수가 배포 전과 같은지, 새 맵 풀 테이블의 줄 수가 옛 테이블과 같은지 본다.

## 10. 계획 단계에 맡기는 것

- 바꿀 파일의 전체 목록과 커밋을 나누는 방법. 더하기 → 옮기기 → 지우기 순서로, 태스크마다 빌드가 통과해야 한다.
- 표에 없는 지역 변수·테스트 이름. 4장의 규칙으로 정한다.
- 용어 사전 수정은 계획의 첫 태스크에서 `superglossary:glossary` 로 한다. 5장의 새 단어도 그때 사전과 대조한다.
- 마이그레이션 파일의 이름과 순번.
- 창 동안의 모습을 만족하지 않는 화면이 있을 때 고치는 방법.
- 릴리스 노트 문안. Breaking Changes, 마이그레이션, 롤백 절은 7·8장을 옮긴다.

## 11. 릴리스 노트에 옮길 내용

2.2-i 에서 계획에 넘긴 내용이다. 릴리스 노트에는 아래를 그대로 옮긴다. 이름 대응은 5장, 순서는 8장을 따른다.

### Breaking Changes (API)

- `/v1/seasons/solo-rank` 는 `/v1/seasons/ranked` 가 된다. 응답은 `{id, startAt, endAt}` 이고 `key`·`number`·`month` 는 없다.
- `/v1/events/solo-rank?seasonKey=` 는 `/v1/events/ranked?seasonId=` 가 된다. `seasonId` 를 주지 않으면 현재 시즌이다.
- 통계의 `/solo-ranked` 두 엔드포인트(`brawler`, `brawler-role`)는 `?seasonKey=` 대신 `?seasonId=` 를 받는다. 범위 밖 id 는 이제 400 이다(전에는 500).
- 통계 구간 값 `SOLO_RANK_MYTHIC_PLUS`·`SOLO_RANK_LEGENDARY_PLUS`·`SOLO_RANK_MASTER_PLUS` 는 `RANKED_MYTHIC_PLUS`·`RANKED_LEGENDARY_PLUS`·`RANKED_MASTERS_PLUS` 가 된다.
- 등급 값 `MASTER_1`~`MASTER_3` 은 `MASTERS_1`~`MASTERS_3` 이 된다.
- 전적의 참가자 필드 `soloRankTier` 는 `rankedRank` 가 된다.
- 전투 유형 이름(`SOLO_RANKED`, `soloRanked`, `/solo-ranked` 경로)은 그대로다.

### 마이그레이션

8장의 단계 그대로 수동 적용한다.

| 파일 | 때 |
|---|---|
| `V261119a` | 1단계, 병합 전. 6단계(백엔드 배포 뒤)에 한 번 더 실행한다 |
| `V261119d` | 1단계, 병합 전(`V261119a` 와 함께). 컬럼만 더하고 기본값이 있어 옛 앱에 안전하다. 파일 이름 순서와 달리 `V261119c` 보다 먼저 적용한다 |
| `V261119e` | 1단계, 병합 전. 전적에 컬럼만 더하고 기본값이 있어 옛 앱에 안전하다 |
| `V261119f` | 1단계, 병합 전. 파일 머리말의 적용 방법대로 한다: 문장 단위로 적용하고(한 트랜잭션으로 묶지 않는다), 02:00 KST 의 파티션 잡과 패치 통계 잡이 도는 때를 피한다. 옛 앱에 안전하다 |
| `V261119b` | 4단계, 패치 통계 잡이 돌지 않는 간격 안 |
| `V261119c` | 8단계, 새 앱이 새 테이블을 쓰는 것을 확인한 뒤 |

### 롤백

- 역방향 `update` 문은 `V261119b` 끝의 주석에 있다(새 값 → 옛 값, 다섯 테이블 × 세 값). 그대로 복사해 쓴다.
- 순서는 역방향 `update` 를 먼저 적용하고 그다음 `core-api`·`core-batch` 를 되돌린다(8장 롤백). `core-worker` 는 그보다 앞서 되돌린다.
- 8단계 전에는 옛 맵 풀 테이블이 남아 있어 앱만 되돌리면 맵 풀은 동작한다.
- `core-batch` 를 되돌릴 때는 다음 순서로 한다([전투 stats 저장 설계](2026-11-19-battle-stats-design.md) 7.3): `core-worker` 롤백 → 새 `core-worker` 파드 0 확인 → 되살리기 SQL(`V261119f` 끝의 주석, 날짜마다, 02:00 KST 는 피한다) → `teams` 가 `NULL` 인 행 0 확인 → [패치 통계 잡의 간격 안] 역방향 `update` → `core-api`·`core-batch` 롤백.

### 주의

- 패치 통계 다섯 테이블 모두 `(patch, tier_range, …)` 유니크 인덱스가 있다.
- 옛 이미지의 배치가 `V261119b` 뒤에 돌면 줄이 옛 값 줄과 새 값 줄로 갈라진다. 이러면 정방향 `update` 도 역방향 `update` 도 유니크 위반으로 실패한다.
- 다시 적용하기 전에 갈라진 줄을 한 줄로 합산하고 중복을 지워야 한다.
- 8장이 배치 중단 간격과 "다음 0분의 20분 전" 롤백 규칙을 요구하는 이유다.
- 5단계에서 `core-batch` 를 `core-worker` 보다 먼저 올린다. 새 배치는 옛 worker 가 쓴 문서를 그대로 읽는다. 반대로 하면 옛 배치가 새 worker 의 전투를 읽다가 실패한다([전투 stats 저장 설계](2026-11-19-battle-stats-design.md) 7.2).

### 배포 직후 확인

실제 창 동안 플레이어 통계의 경쟁전 탭을 한 번 눈으로 연다. 시즌 선택과 통계가 보이는지 확인한다.
