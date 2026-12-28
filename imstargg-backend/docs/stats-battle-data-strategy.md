# Stats Battle 데이터 수집 전략

이 문서는 Stats Battle 테이블들의 설계 의도, 파티셔닝 전략, 데이터 보관 정책을 설명합니다.

## 1. 개요

Stats Battle 시스템은 BrawlStars 게임의 배틀 데이터를 수집하고 통계 분석을 위한 데이터를 저장합니다. 대량의 배틀 데이터를 효율적으로 처리하기 위해 파티셔닝과 중복 방지 전략을 사용합니다.

### 핵심 목표
- **효율적인 데이터 수집**: 중복 없이 배틀 데이터 수집
- **빠른 통계 반영**: 체크포인트 뒤에 새로 들어온 전투만 패치 기준 통계에 더한다
- **저장 공간 최적화**: 파티션 기반 데이터 보관/삭제

### 날짜 기준
- 원본 두 테이블(`stats_result_battle`, `stats_rank_battle`)은 **`battle_date`**(전투일, 한국 시간 기준) 일별 파티션이다(섹션 4.1)
- `battleDate`는 `battleAt` (배틀 발생 시각, OffsetDateTime)을 한국 시간(Asia/Seoul)으로 변환한 날짜
- 패치 기준 통계 테이블에는 날짜 컬럼과 파티션이 없다. 전투의 `battle_date` 로 어느 패치에 넣을지 정한다(섹션 5.2)

## 2. 테이블 구조 및 역할

### 2.1 테이블 요약

| 테이블 | 역할 | 파티션 키 | 보관 기간 |
|--------|------|----------|----------|
| `stats_result_battle` | 배틀 결과 통계 데이터 (승/패/무) | `battle_date` | 45일 (`RETENTION_DAYS`) |
| `stats_rank_battle` | 배틀 랭크 통계 데이터 (순위) | `battle_date` | 45일 (`RETENTION_DAYS`) |

패치 기준 통계 테이블 여섯 개와 체크포인트는 섹션 5.1 참조.

### 2.2 Stats Battle 테이블

#### `stats_result_battle`
- **목적**: 승/패/무 결과가 있는 배틀 데이터 저장
- **파티션 키**: `battle_date` (battleAt의 한국시간 날짜)
- **중복 방지**: Unique Index `(battle_date, battle_key)` (같은 배틀은 한 번만 저장)
- **사용처**: 브롤러별 승률, 맵별 승률 등 결과 기반 통계

#### `stats_rank_battle`
- **목적**: 랭크(순위) 결과가 있는 배틀 데이터 저장
- **파티션 키**: `battle_date` (battleAt의 한국시간 날짜)
- **중복 방지**: Unique Index `(battle_date, battle_key)` (시작일 앞은 같은 배틀 = 같은 팀 관점 = 1 row, 시작일 이후는 같은 로비 = 1 row). 시작일은 `CollectionEventModeType.RANK_LOBBY_START_DATE` 이고 자세한 배틀 키 생성 규칙은 섹션 9 참조.
- **사용처**: 솔로 쇼다운 등 순위 기반 통계

## 3. 데이터 흐름

```
BrawlStars battlelog API 응답
    │
    ▼
BattleBuilder → Battle (core-worker 도메인 모델)
    │
    ▼
CollectionBattleAggregateApplier (core-worker)
    │
    ├── 조건 1: 최근 7일 이내 전투만 (CollectionEventModeType.MAX_BATTLE_AGE_DAYS)
    ├── 조건 2~8: 수집 대상 조건 (아래 표)
    ├── 조건 9: Unique Index 기반 중복 방지
    │
    ├─────────────────────────────────────────────────┐
    │                                                 │
    ▼                                                 ▼
CollectionResultBattleEntity               CollectionRankBattleEntity
(배틀 단위 통계)                             (플레이어별 랭크 통계)
```

### 수집 프로세스

원천은 DB 의 전투 테이블이 아니라 battlelog API 응답이다. 갱신 경로(`CollectionBattleAggregator.asyncAggregate`)와 축적 스케줄러(`CollectionBattleAggregator.aggregate`)가 `Battle` 목록을 `CollectionBattleAggregateApplier.apply` 에 넘긴다.

1. **수집 대상 판정**: 전투마다 아래 조건을 순서대로 검사하고, 하나라도 어기면 그 전투를 버린다.

   | 순서 | 조건 | 비고 |
   |------|------|------|
   | 1 | 7일 이내 | `CollectionEventModeType.MAX_BATTLE_AGE_DAYS` |
   | 2 | 이벤트·맵·mode·type 이 있어야 한다 | 이벤트 ID, 모드 ID, 맵이 모두 있어야 한다 |
   | 3 | 친선전 제외 | `BattleType.FRIENDLY` |
   | 4 | 브롤러 중복 없음 | 전투 전체에서 같은 브롤러가 두 번 나오면 버린다 |
   | 5 | 최저 트로피 | 일반 전투는 `CollectionEventModeType.MIN_TROPHY`(1000) 이상, 경쟁전(`soloRanked`)은 `MIN_RANKED_RANK`(신화 1) 이상. 통계 티어 구간의 가장 낮은 구간이 이 값에서 시작한다 |
   | 6 | `stats_event_mode` 테이블의 모드 | `modeBrawlStarsId` 로만 판정한다. 목록 밖 모드(와이프아웃 25, 태그팀/듀얼 24, 5v5 등)는 버린다 |
   | 7 | 팀 구성 일치 | 팀 수가 수집 유형의 `teamCount`, 모든 팀의 인원이 `teamSize` 와 같아야 한다 |
   | 8 | 유형과 경로 일치 | 순위형 테이블은 `battleRank` 가 있고 수집 유형의 `resultType == RANK` 인 모드, 결과형 테이블은 `result` 가 있고 수집 유형의 `resultType == RESULT` 인 모드만 받는다 |

   - 6번은 `battle.mode` 문자열을 쓰지 않는다. battlelog 가 하키(45)를 `brawlBall`, 아레나(48)를 `siege` 로 보내는 등 문자열을 믿을 수 없기 때문이다.
   - 듀얼은 `BattleBuilder` 가 같은 태그로 브롤러 3개씩 2×3 으로 펼치므로 7번은 통과한다. 6번에서 걸려 버려진다.
   - 플레이어 한 명이 브롤러 여러 개를 낸 전투(듀얼 펼침)는 유형과 관계없이 거른다. 관리자가 듀얼에 3대3 유형을 매겨도 6·7번을 통과하는데, 펼침은 전적 표시용이고 통계에서는 한 명의 브롤러들이 팀원·상대로 오해되기 때문이다. `BattleBuilder` 가 `Battle.brawlersExpanded` 로 표시한다.
   - 모드 → 수집 유형은 `stats_event_mode` 테이블, 유형별 팀 구성은 `CollectionEventModeType`(core-enum)이 단일 출처다.
   - core-batch `statsPlayerSyncJob`(통계 전투에서 수집 대상 플레이어 발굴, 섹션 11.5)은 인자 날짜와 그 7일 전 날짜를 읽는다. 모드를 거르지 않고 통계 전투 테이블을 그대로 읽는다. 그래서 허용 목록 적용 뒤 수집된 전투로는 허용 목록 모드에서 본 플레이어만 표시해서 발굴한다(미지원 모드에서만 보인 플레이어는 이 경로로 들어오지 않는다. 전체 수집 전투를 켜면 그 참가자는 표시 없이 들어온다. 섹션 11). 적용 전에 쌓인 행은 파티션 보존 기간 동안 그대로 발굴에 쓰인다.
2. **중복 체크**: Stats 테이블에서 이미 처리된 `battleKey` 인지 확인한다.
3. **Stats Battle 저장**: 중복이 아닌 경우 Stats 테이블에 저장한다 (`battleDate`는 `battleAt`에서 자동 계산).
4. **통계 반영**: 패치 기준 통계 잡이 원본을 읽어 통계에 더한다(섹션 5).

### 수집 필터와 집계 제외

전투를 빼는 곳이 두 군데이고 기준이 다르다.

| 구분 | 위치 | 기준 | 빠진 전투의 행방 |
|------|------|------|------------------|
| 수집 필터 | 워커 (`CollectionBattleAggregateApplier`) | 정의에 따른 제외. 위 표의 여덟 조건 | 저장하지 않는다 |
| 집계 제외 | 배치 (밴을 뺀 집계기 다섯 개) | 추정 규칙에 따른 제외. 봇 전투 | 원본에 저장되고 집계에서만 빠진다 |

- 봇 전투는 매치메이킹 봇이 상대인 전투이고, 트로피 분포로 추정하는 규칙(섹션 5.5)으로 판정한다.
- 원본에 남기는 까닭은 둘이다. 규칙을 고친 뒤 범위의 첫 날이 원본에 남은 패치를 재집계할 수 있다(섹션 5.6). 같은 전투로 감시 지표를 낼 수 있다.

## 4. 파티셔닝 전략

### 4.1 파티션 키

- 원본 배틀 테이블(`stats_result_battle`, `stats_rank_battle`)은 `battle_date` (전투일, 한국 시간 기준)를 파티션 키로 사용합니다.
- 패치 기준 통계 테이블(섹션 5.1)은 파티션이 없습니다.

### 4.2 Stats Battle 테이블 파티셔닝

```sql
-- 파티션 구조: battle_date 기준 일 범위 파티션 (PostgreSQL)
create table stats_result_battle ( ... ) partition by range (battle_date);
create table stats_result_battle_default partition of stats_result_battle default;
-- 일별 파티션 {table}_p_YYYYMMDD 는 create_partitions() 가 default 에서 떼어 내 만든다
```

- **파티션 키**: `battle_date` (배틀 일자, 한국 시간 기준)
- **보관 기간**: 45일 (`PartitionManageJobConfig.RETENTION_DAYS`). 패치일 등록 기한(30일)보다 길어야 한다. 범위 맞추기가 등록 기한 안의 날짜를 원본에서 다시 읽기 때문이다(가드: `PartitionRetentionLookbackTest`).
- **삭제 시점**: `partitionManageJob` (매일 02:00 KST) 이 `date - RETENTION_DAYS` 보다 이른 일 파티션을 DETACH 후 DROP (`drop_old_partitions`)

## 5. 통계 집계 배치 전략

통계를 날짜가 아니라 **패치**로 구분해 누적한다. 설계는 [패치 기준 통계 설계](../../docs/superpowers/specs/2026-11-13-patch-based-statistics-design.md)와 그 문서를 고친 [패치 통계 전환 설계](../../docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md)에 있다. API 와 화면은 이 테이블을 읽는다. 아래에서 **X** 는 한 줄의 기준 브롤러(`brawler_brawlstars_id`), **짝**은 X 와 같은 팀의 다른 브롤러다.

### 5.1 테이블

| 테이블 | 한 줄의 뜻 | 키 (유니크) |
|--------|-----------|-------------|
| `brawler_battle_result_stats` | 1인 승률 | `brawlstars_patch_id, tier_range, event_brawlstars_id, brawler_brawlstars_id` |
| `brawler_battle_rank_stats` | 1인 순위(`rank1_count` ~ `rank10_count`) | `brawlstars_patch_id, tier_range, event_brawlstars_id, brawler_brawlstars_id` |
| `brawler_enemy_battle_result_stats` | 상대(카운터). X 가 이 상대를 만난 전투 | `brawlstars_patch_id, tier_range, brawler_brawlstars_id, enemy_brawler_brawlstars_id` |
| `brawler_pair_battle_result_stats` | 2인 조합. X 가 이 짝과 한 팀이었던 전투 | `brawlstars_patch_id, tier_range, brawler_brawlstars_id, pair_brawler_brawlstars_id` |
| `brawler_trio_battle_result_stats` | 3인 조합. X 가 이 짝 둘과 한 팀이었던 전투 | `brawlstars_patch_id, tier_range, brawler_brawlstars_id, pair_brawler1_brawlstars_id, pair_brawler2_brawlstars_id` |
| `brawler_battle_ban_stats` | 밴. X 가 밴된 전투 수(`battle_count`, 전투당 1)와 X 를 밴한 슬롯 수(`total_count`) | `brawlstars_patch_id, tier_range, event_brawlstars_id, brawler_brawlstars_id` |
| `stats_checkpoint` | 통계 유형 × 패치마다 한 줄. 어디까지 읽었는지(`last_read_battle_id`), 어떤 날짜 범위로 만든 숫자인지(`applied_start_date`, `applied_end_date`), 반영된 가장 최근 전투 일시(`last_battle_at`), 수정 번호(`version`) | `stats_type, brawlstars_patch_id` |

- 통계 테이블 여섯의 유니크 이름은 `uk_{table}__1` 이다. 조회는 모두 유니크 키의 앞부분으로 찾으므로 조회 인덱스를 따로 두지 않는다.
- 날짜 컬럼과 파티션이 없다. 패치 하나에 키마다 한 줄이고, 새 전투가 들어오면 그 줄의 숫자를 더한다.
- 1인 승률·1인 순위·상대의 집계 규칙은 날짜 기준이던 때와 같다. 2인·3인은 2026-11-16 전환에서 브롤러 기준 줄로 바꿨다(섹션 5.4).
- 지난 패치의 통계는 지우지 않는다.
- **밴**: 결과형 원본을 읽되 경쟁전(`soloRanked`) 2×3 전투만, 여섯 슬롯이 모두 밴 값을 가진 전투만 센다. 티어 구간은 로비 최저 랭크로 정한다(최저가 마스터면 신화+·전설+·마스터+ 세 구간에 든다). 밴된 브롤러마다 `battle_count` 에 1, `total_count` 에 그 브롤러를 밴한 슬롯 수를 더하므로 한 전투의 `total_count` 합은 6 이다. 경쟁전이라 봇 전투 제외(섹션 5.5)는 해당 없다. 설계는 [브롤러 밴률 통계 설계](../../docs/superpowers/specs/2026-12-13-brawler-ban-rate-design.md) 5 ~ 7장.
  - **밴률** (core-api): 범위(패치 × 구간 × 이벤트 하나 또는 전체)의 밴 줄을 거르지 않고 모두 읽어, 밴 전투 수 = Σ`total_count` ÷ 6, 밴률(X) = X 줄의 Σ`battle_count` ÷ 밴 전투 수로 낸다. 1인 승률 응답(`GET /v1/statistics/brawler/result`) 항목의 `banRate` 이고, 경쟁전 구간일 때만 밴 줄을 읽는다. 트로피 구간이거나 밴 전투 수가 0 이면 null, 범위에 밴 전투가 있는데 X 의 줄이 없으면 0 이다.

### 5.2 패치의 범위

패치일 다음 날부터 다음 패치일 전날까지다. 다음 패치가 없으면 끝이 없다. 패치 당일의 전투와 가장 이른 패치보다 앞선 전투는 어느 패치에도 넣지 않는다.

**지키는 규칙**: 한 패치의 통계는 "전투 날짜가 체크포인트 줄의 적용한 범위 안이고 id 가 체크포인트 이하"인 원본 전투를 집계한 값과 같다. 쓰기 트랜잭션마다 통계 줄과 체크포인트 줄을 함께 바꾸므로, 잡이 어디서 죽어도 이 규칙이 성립하고 다음 실행이 이어서 한다.

### 5.3 잡과 한 번의 실행

잡은 통계 유형마다 하나이고 파라미터가 없다. 3시간마다 돌고 앞의 다섯은 10분씩 엇갈린다. 밴은 그 사이 5분에 뜬다.

| 잡 | CronJob | 스케줄 (UTC) |
|----|---------|--------------|
| `brawlerBattleResultPatchStatsJob` | `battle-result-patch-stats` | `0 */3 * * *` |
| `brawlerBattleRankPatchStatsJob` | `battle-rank-patch-stats` | `10 */3 * * *` |
| `brawlerEnemyBattleResultPatchStatsJob` | `enemy-battle-result-patch-stats` | `20 */3 * * *` |
| `brawlerPairBattleResultPatchStatsJob` | `pair-battle-result-patch-stats` | `30 */3 * * *` |
| `brawlerTrioBattleResultPatchStatsJob` | `trio-battle-result-patch-stats` | `40 */3 * * *` |
| `brawlerBattleBanPatchStatsJob` | `battle-ban-patch-stats` (배포 때 더한다) | `5 */3 * * *` |

- CronJob 은 배포 값(`imstargg-deploy`)에 둔다. 전환 릴리스에서는 앞의 셋을 릴리스 전에, 2인·3인을 새 core-batch 배포 뒤에 넣는다([패치 통계 전환 설계](../../docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md) 4장). 밴도 새 core-batch 이미지가 반영된 뒤에 따로 넣는다. 함께 내면 옛 이미지로 CronJob 이 먼저 생겨 모르는 잡 이름으로 한 번 실패한다([브롤러 밴률 통계 설계](../../docs/superpowers/specs/2026-12-13-brawler-ban-rate-design.md) 10장).

한 번의 실행은 다음 순서다.

1. 상한 id 를 잡는다. 실행 시작 10분 전까지 저장된 원본 중 가장 큰 id 이고, 한 실행 내내 같은 값을 쓴다.
2. 패치 목록으로 패치마다 범위를 구한다.
3. 어드민에서 지운 패치의 통계 줄과 체크포인트 줄을 지운다.
4. 적용한 범위가 지금의 범위와 다른 줄을 하루씩 맞춘다. 빠진 날은 그 날짜의 전투를 다시 읽어 빼고, 새로 든 날은 다시 읽어 더한다. 하루가 트랜잭션 하나이고 줄이기를 먼저 한다. 범위가 다 비면 체크포인트 줄도 지운다.
5. 체크포인트 뒤의 새 전투를 더한다. 전투 10만 건마다 저장하고, 다 읽으면 체크포인트를 상한 id 로 올린다. 체크포인트 줄이 없는 패치는 줄을 만들고 처음부터 읽는다(범위의 첫 날이 원본에 남아 있을 때만).

- 패치를 등록·수정·삭제하면 다음 실행의 4번이 원본을 다시 읽어 맞춘다. 패치일은 오늘에서 30일 안에서만 바뀌고 원본은 45일 남으므로(섹션 6) 다시 읽을 날짜가 늘 남아 있다.
- 단, 원본이 30일치 쌓이기 전(보관을 45일로 올린 직후)에는 패치일을 원본에 남은 가장 이른 날짜보다 앞으로 당기지 않는다. 범위 맞추기는 원본이 없는 날짜도 범위에 넣으므로, 앞부분이 빠진 통계가 온전한 범위로 적힌다.
- 봇 감시(섹션 5.5)는 1인 잡 둘이 한다. 5번에서 읽은 전투만 넣고 실행 끝에 한 번 판정한다.
- 같은 유형의 실행이 겹치면 저장할 때 체크포인트 줄의 수정 번호가 읽었을 때와 다른 쪽이 실패한다. 통계는 그대로다.
- 예외는 잡지 않는다. 잡이 그 자리에서 실패하고 다음 실행이 체크포인트에서 잇는다. 빼려는 줄이 없거나 빼면 음수가 되면 통계와 원본이 어긋난 것이라 실패시킨다. 맞춘 뒤에도 범위가 어긋나 있거나 범위의 마지막 날을 뺀 뒤에 줄이 남아 있어도 실패시킨다. 맞추기는 모든 패치의 읽기 앞에서 돌고 읽기는 패치일 순으로 돌며, 처음 실패에서 실행이 끝난다. 그래서 같은 자리에서 계속 실패하면 맞추기의 실패는 그 유형의 모든 패치를, 읽기의 실패는 그 패치와 그 뒤 패치를 멈춘다.
  - 맞추기의 빼기가 계속 실패하면 그 패치를 재집계한다(섹션 5.6). 첫 날이 원본에 없으면 재집계도 거절된다. 그때는 통계를 지우지 말고, 규칙이 바뀐 탓이면 옛 전투를 옛 규칙으로 세도록 날짜로 갈라 배포한다.
  - 읽기의 실패는 재집계로 풀리지 않는다. 재집계는 체크포인트까지만 다시 읽는다. 원인이 된 전투나 코드를 고치면 다음 실행이 체크포인트에서 잇는다.
- 필수 다섯 유형(밴 제외)의 체크포인트에 모두 최근 전투 일시가 있어야 화면에서 그 패치를 고를 수 있다. "최근 업데이트"도 그 다섯으로 낸다. core-api 는 패치 목록을 30분 캐시한다(`StatisticsPatchRepositoryWithCache`).

### 5.4 조합 통계 (2인·3인·카운터)

대상 테이블은 `brawler_pair_battle_result_stats`(같은 팀 두 브롤러), `brawler_trio_battle_result_stats`(같은 팀 세 브롤러), `brawler_enemy_battle_result_stats`(내 브롤러 대 상대 브롤러)다. 셋 다 X 기준 줄이라 유니크가 (패치, 티어 구간, X)로 시작하고, 이 앞부분이 "X 의 줄" 조회를 겸한다.

- **이벤트 키 없음**: 세 테이블 어디에도 이벤트(맵) 키가 없습니다. 맵에 따른 조합 승률 차이는 거의 다 개인 브롤러의 맵 효과이고 이벤트별 칸은 표본이 얇아 예측에 보탬이 없어 뺐습니다. 근거와 결정 이력은 [조합 통계 재구성 설계](../../docs/superpowers/specs/2026-11-04-combo-stats-redesign-design.md) 결정 1·부록 B.1.
- **키 (2인)**: `(X, 짝)`. 팀의 플레이어마다 X 로 두고, 같은 팀의 다른 플레이어마다 한 줄을 센다. 2인 조합 하나는 방향이 다른 두 줄 `(X, 짝)`·`(짝, X)` 로 쌓인다. CHECK 는 `brawler <> pair_brawler` 다.
- **키 (3인)**: `(X, 짝1, 짝2)` 이고 짝 둘은 id 오름차순이다. 팀 인원이 정확히 3명인 팀만 센다. 플레이어마다 X 로 두고 나머지 둘을 짝1·짝2 에 넣으므로 3인 조합 하나는 세 줄로 쌓인다. CHECK 는 `brawler <> pair_brawler1`, `brawler <> pair_brawler2`, `pair_brawler1 < pair_brawler2` 다.
- **키 (카운터)**: 방향이 있는 `(X, 상대)` 다. (X,Y)와 (Y,X) 두 줄이 승↔패로 보완된다. CHECK 는 `brawler <> enemy_brawler` 다.
- **티어**: 셋 다 X 본인의 trophies 로 티어 구간을 정한다. 짝과 상대의 trophies 는 보지 않는다. 한 전투는 X 의 trophies 가 드는 티어 구간마다 한 번씩 들어간다. 그래서 상위 티어에서는 같은 2인·3인 조합이라도 줄(X)마다 값이 다르다. 2026-11-16 전에는 2인·3인을 조합당 한 줄로 쌓고 멤버 중 가장 낮은 trophies 로 티어를 정했는데, 전체 조합 순위를 없애 조합은 브롤러 상세에서 그 브롤러의 것만 보이므로 "X 의 플레이어가 그 티어일 때"로 바꿨다.
- **한 줄의 뜻**: 2인은 "(패치, 티어 구간)에서 X 가 이 짝과 한 팀이었던 전투의 승·패·무", 3인은 "X 가 이 짝 둘과 한 팀이었던 전투의 승·패·무", 카운터는 "X 가 이 상대를 만난 전투의 승·패·무"다. 승·패는 X 의 팀 기준이다(적 팀은 결과를 뒤집어 센다).
- **줄 수**: 3대3 한 판은 티어 구간 하나에 2인 12줄, 3인 6줄, 카운터 18줄을 만든다. 패치 하나의 키 공간 상한(브롤러 111 × 티어 구간 8)은 카운터·2인 97,680(111 × 110 × 8), 3인 약 532만(111 × 5,995 × 8)이다.
- **픽률 분모** (core-api): X 자기 줄 전부에서 낸다. 표본 하한을 적용하기 전의 줄이고, 1인 통계 테이블에 기대지 않는다.

  | 통계 | 분모 | 픽률 |
  |------|------|------|
  | 2인 | X 의 팀 수 = Σn ÷ 2 (정수 나눗셈) | n ÷ X 의 팀 수. "X 를 쓴 팀 중 그 짝과 함께한 비율" |
  | 3인 | X 의 팀 수 = Σn | n ÷ X 의 팀 수 |
  | 카운터 | X 의 게임 수 = Σn ÷ 3 (정수 나눗셈) | n ÷ X 의 게임 수. "X 의 게임 중 그 상대를 만난 비율" |

  - n 은 한 줄의 승 + 패 + 무, Σn 은 같은 (패치, 티어 구간)의 X 줄 합이다. 분모가 0 이면 픽률은 0 이다.
  - "÷ 2" 는 3명 팀에서 X 의 짝이 둘, "÷ 3" 은 상대가 셋이라는 전제다. 결과형 수집 모드가 모두 2×3 이라서 성립한다. 2026-11-16 09:35 전에 수집한 전투에는 듀얼·5대5 처럼 2×3 이 아닌 전투가 섞여 있어, 11-11 패치의 2인 픽률과 3인 표는 근사다([패치 통계 전환 설계](../../docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md) 결정 14).
- **목록 순서** (core-api): 2인·3인은 n 이 30 이상인 줄만 수축 승률 `(n × 승률 + 300 × 기준 승률) ÷ (n + 300)` 내림차순으로 놓고 상위 200개를 낸다. 같으면 n 내림차순, 그다음 짝 id 오름차순(3인은 짝1, 짝2 순)이다. 기준 승률은 X 자기 줄 전부(하한 적용 전)의 `Σ승 ÷ Σ(승 + 패)` 이고 분모가 0 이면 0.5 다. 조합에는 티어 점수와 등급이 없다. 카운터는 n 이 30 이상인 줄을 승률 오름차순으로 상위 200개 낸다.

### 5.5 봇 전투 제외

매치메이킹 봇이 상대인 전투는 집계에서 뺀다. 트로피 분포로 추정하는 규칙이다. 근거와 결정 이력은 [봇 전투 제외 설계](../../docs/superpowers/specs/2026-11-06-stats-bot-battle-exclusion-design.md) 의 §3.1 과 부록 C.

**규칙**: `StatsBotBattlePolicy`(core-batch `batch.statistics.domain`)에 상수, 판정 함수 둘(`isBotBattle`, `isBotLobby`), 단계 함수를 둔다. 순수 함수이고 예외를 던지지 않는다. 조건을 하나라도 만족하지 않으면 `false` 다. 모드를 보지 않고 팀 구성(`CollectionEventModeType.find`)으로 유형을 정하며 `mode` 문자열도 보지 않는다. 트로피는 팀원의 `brawler.trophies` 다. 이름·태그·파워는 판정에 쓰지 않는다.

| 상수 | 값 | 뜻 |
|------|-----|-----|
| `BOT_TROPHY_LIMIT` | 2000 | 봇 슬롯의 트로피 상한(미만) |
| `TEAM_AVERAGE_WINDOW_LOWER` | −75 | 3대3 창의 하한(포함), 수집자 팀 평균 대비 |
| `TEAM_AVERAGE_WINDOW_UPPER` | +25 | 3대3 창의 상한(제외) |
| `CLUSTER_WIDTH` | 75 | 쇼다운 몰림 창의 폭 |
| `SOLO_SHOWDOWN_CLUSTER_THRESHOLD` | 5 | 솔로 쇼다운에서 몰린 팀 수가 이 값 이상이면 봇 로비 |
| `DUO_SHOWDOWN_CLUSTER_THRESHOLD` | 2 | 듀오 쇼다운의 같은 값 |
| `TRIO_SHOWDOWN_CLUSTER_THRESHOLD` | 2 | 트리오 쇼다운의 같은 값 |

**3대3 (`isBotBattle`)**: 아래를 모두 만족하면 봇 전투다. 1 ~ 2 가 적용 범위이고 3 ~ 4 가 판정이다.

1. 전투 유형이 트로피전(`BattleType.RANKED`)이다. 경쟁전, 챌린지, 토너먼트, 알 수 없는 코드는 `false`. 유형을 가장 먼저 본다. 경쟁전 행의 `trophies` 에는 트로피가 아니라 랭크 티어 값이 들어 있다.
2. 팀이 2개이고 각 팀이 3명이다(결과형 3대3 구성). 수집자가 여섯 슬롯 중 정확히 한 곳에 있다.
3. 상대 세 명의 트로피가 모두 2000 미만이다.
4. 수집자 팀 세 명의 트로피 합을 S 라 할 때 상대 세 명 각각의 트로피 t 가 `3·t ≥ S − 225` 이고 `3·t < S + 75` 다. t 가 수집자 팀 평균의 −75 이상 +25 미만이라는 뜻이다. 평균을 정수 나눗셈으로 내면 경계에서 측정과 달라지므로 정수 비교식으로 고정한다.

수집자 팀을 기준으로 상대 쪽만 본다. 양 팀에 대칭으로 적용하지 않는다.

**쇼다운 (`isBotLobby`)**: 아래를 모두 만족하면 봇 로비다. 1 ~ 3 이 적용 범위이고 4 ~ 6 이 판정이다.

1. 전투 유형이 트로피전이다.
2. 팀 구성이 순위형 수집 유형(`SOLO_SHOWDOWN` 10×1, `DUO_SHOWDOWN` 5×2, `TRIO_SHOWDOWN` 4×3) 중 하나와 맞는다.
3. 수집자 팀이 정확히 한 팀이고, 수집자가 전 슬롯 중 정확히 한 곳에 있다.
4. **자격 있는 팀** = 상대 팀 중 팀원 전원의 트로피가 2000 미만인 팀.
5. 자격 있는 팀 A 마다 창 `[min(A), min(A) + 75)` 를 놓는다. 자격 있는 팀 T 는 `min(T) ≥ min(A)` 이고 `max(T) < min(A) + 75` 일 때 그 창에 든다. A 자신에게도 같은 조건을 건다. 창마다 드는 팀 수를 세어 가장 큰 값을 **몰린 팀 수**로 한다. 자격 있는 팀이 없으면 0 이다.
6. 몰린 팀 수가 그 유형의 임계값 이상이다.

수집자 팀은 세지 않고, 수집자 본인의 트로피는 조건에 넣지 않는다. 판정은 행 단위라 같은 로비를 다른 팀의 수집자가 수집한 행은 판정이 다를 수 있다(경계에 걸린 로비에서만, 행 기준 0.2 ~ 0.4%). 로비 단위로 맞추지 않는다.

**쇼다운, 시작일 이후 (`hasDefaultNamePlayer`)**: 쇼다운 순위 집계는 전투 날짜가 시작일(`CollectionEventModeType.RANK_LOBBY_START_DATE`) 이상이면 수집자 팀이 아니라 로비의 전 슬롯을 센다. 이때 봇이 있는 로비는 `isBotLobby` 이거나 `hasDefaultNamePlayer` 가 참인 로비다. `hasDefaultNamePlayer` 는 `isBotLobby` 와 같은 적용 범위(1 ~ 3)에서, 수집자 본인의 슬롯을 뺀 슬롯 가운데 플레이어 이름(`name`)이 정확히 `Brawler`(`DEFAULT_PLAYER_NAME`)인 슬롯이 하나 이상이면 참이다. 트로피를 보지 않고 수집자의 팀원도 본다. 이 판정은 위 "이름·태그·파워는 판정에 쓰지 않는다"의 예외로, 시작일 이후의 쇼다운 순위 집계에서만 쓴다([쇼다운 전 슬롯 집계 설계](../../docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md) 결정 4·5).

순위 확인(`StatsRankBattle.rankMatchesTeamIndex()`): 수집자 팀의 순번 + 1 이 저장된 `battleRank` 와 같아야 한다. 다르면 그 로비는 세지 않는다. 순위는 팀의 순번 + 1 이다(나열 순서가 순위라는 관측에 기대므로 줄마다 수집자의 값으로 확인한다).

**적용 지점**: 집계기 다섯 개가 `aggregate()` 진입부에서 건너뛴다.

| 집계기 | 판정 |
|--------|------|
| `BrawlerBattleResultPatchStatsAggregator` (1인) | `isBotBattle` |
| `BrawlerEnemyBattleResultPatchStatsAggregator` (카운터) | `isBotBattle` |
| `BrawlerPairBattleResultPatchStatsAggregator` (2인) | `isBotBattle` |
| `BrawlerTrioBattleResultPatchStatsAggregator` (3인) | `isBotBattle` |
| `BrawlerBattleRankPatchStatsAggregator` (순위형) | 시작일 앞: `isBotLobby`, 수집자 팀만, `battleRank`. 시작일 이후: 적용 범위 밖이거나 `isBotLobby` 이거나 `hasDefaultNamePlayer` 이거나 순위가 맞지 않으면 건너뛰고, 아니면 모든 팀의 모든 슬롯을 팀의 순번 + 1 순위로 센다(티어 구간은 슬롯마다 그 슬롯의 트로피) |

- 전투 단위로 뺀다. 봇 전투에 있던 사람 슬롯도 모두 빠진다(2000 이상인 동료 슬롯 포함).
- 티어 범위와 무관하다. 집계기가 슬롯의 티어 범위를 정하기 전에 전투를 건너뛰므로 걸린 전투는 어느 티어 행에도 들지 않는다.
- 읽기·쓰기 흐름은 바꾸지 않는다. 실행 로그의 읽은 전투 수(`readBattleCount`)는 제외 전 값이다.
- 규칙 함수는 한 곳이고 호출 지점이 다섯 곳이다. 하나가 빠지면 화면 간 수치가 어긋나므로 테스트로 고정한다.
- 밴 집계기(`BrawlerBattleBanPatchStatsAggregator`)는 경쟁전만 세므로 봇 판정을 부르지 않는다.

**감시**: 1인 잡 두 개에서만 돈다. 집계하면서 같은 전투로 지표를 세므로 원본을 한 번 더 읽지 않는다. 상대·2인·3인 잡에는 감시가 없다. 밴 잡에도 감시가 없다.

| 잡 | 누적기 |
|----|--------|
| `brawlerBattleResultPatchStatsJob` | `StatsBotBattleMonitor` (3대3) |
| `brawlerBattleRankPatchStatsJob` | `StatsBotLobbyMonitor` (쇼다운) |

- 누적기는 `batch.statistics.domain` 의 순수 클래스다. 잡은 실행마다 누적기 하나를 만들어, 평소 읽기(섹션 5.3 의 5번)에서 읽은 전투마다 `monitor.record(battle)` 과 `aggregator.aggregate(battle)` 을 부른다. 범위 맞추기로 다시 읽는 전투는 넣지 않는다. 누적기는 정책의 판정 함수와 단계 함수만 부르고 범위·창 산식을 다시 쓰지 않는다. 적용 범위를 만족하지 않는 전투는 어느 지표에도 세지 않는다.
- 판정은 실행 끝에 한 번이고, 넣은 전투가 없으면 하지 않는다. 한 실행은 직전 실행 뒤에 저장된 전투(평소 약 3시간치)를 본다.
- 문턱과 최소 표본은 누적기의 상수이고 KDoc 에 기준선을 적는다. 기준선은 설계 문서 부록 C.4 의 아홉 날짜를 2026-11-06 에 파티션 전체로 잰 값이다. 지표와 문턱은 하루치로 판정하던 때의 값 그대로이고, 3시간치로 판정할 때 값이 움직이는 폭은 재지 않았다.
- 최소 표본에 못 미친 지표는 경고를 판정하지 않고, 요약 로그에 값과 표본 수를 "표본 부족" 으로 남긴다.

3대3 지표. 대상은 `isBotBattle` 의 1 ~ 2 를 만족하는 전투다. 승률은 수집자 기준 `승 / (승 + 패)` 이고 무승부는 뺀다. 결정전은 승패가 난 전투다.

| 지표 | 정의 | 기준선 | 경고 조건 | 뜻 |
|------|------|--------|-----------|-----|
| 걸린 전투 승률 | `isBotBattle` 인 전투의 수집자 팀 승률 | 92.7 ~ 95.0% | 90% 미만 (걸린 결정전 1,000건 이상일 때) | 실제 전투를 지우고 있다 |
| 남은 전투 승률 | 수집자 본인 트로피 1000~1999 이고 `isBotBattle` 이 아닌 전투의 수집자 팀 승률 | 51.8 ~ 52.5% (날짜 전체) | 55% 초과 (결정전 5,000건 이상일 때) | 봇을 놓치고 있다 |
| 2000 이상 구간 승률 | 4번(창)은 만족하지만 3번을 만족하지 않는(상대 중 2000 이상이 있는) 전투의 수집자 팀 승률 | 56 ~ 61% | 75% 초과 (결정전 300건 이상일 때) | 2000 위에 봇이 생겼다 |
| 걸리는 비중 | 수집자 본인 1000~1999 인 대상 전투(무승부 포함) 중 `isBotBattle` 인 비율 | 26.9 ~ 34.2% (청크별 25 ~ 43%) | 없음 (로그만) | 수집 시점에 따라 크게 움직인다 |
| 기본 이름 비율 | 걸린 전투의 상대 슬롯 중 팀원 `name`(플레이어 이름. `brawler.name` 이 아니다)이 `Brawler` 인 비율 | 약 72% (71.6 ~ 71.9%) | 없음 (로그만) | 떨어지면 봇 표기가 바뀐 것이다 |

쇼다운 지표. 대상은 `isBotLobby` 의 1 ~ 3 을 만족하는 전투다. 모드별로 센다. 시작일 앞뒤를 가르지 않고, 앞의 세 지표는 몰림 규칙 기준 그대로다. 아래 새 세 지표는 시작일 이후 규칙의 판정을 감시한다. 1위 비율은 `battleRank` 가 1 인 전투의 비율이다.

| 지표 | 기준선 (솔로 / 듀오 / 트리오) | 경고 조건 | 뜻 |
|------|------------------------------|-----------|-----|
| 걸린 전투의 1위 비율 | 56.5 ~ 61.8% / 76.3 ~ 81.2% / 76.0 ~ 85.8% | 50% / 70% / 70% 미만 (걸린 전투 1,000 / 500 / 300건 이상일 때) | 실제 로비를 지우고 있다 |
| 남은 전투의 1위 비율 | 9.4 ~ 10.8% / 18.7 ~ 21.6% / 23.5 ~ 28.0% | 12.5% / 24% / 31% 초과 (남은 전투 2,000 / 700 / 1,000건 이상일 때) | 봇을 놓치고 있다 |
| 걸리는 비중 | 50.5 ~ 68.7% / 42.1 ~ 62.7% / 38.3 ~ 60.2% | 없음 (로그만) | 날짜에 따라 솔로 18%p, 듀오 21%p, 트리오 22%p 까지 움직인다 |
| 기본 이름 비율 | 걸린 로비의 수집자 팀 밖 2000 미만 슬롯 중 이름이 `Brawler` 인 비율. 65 ~ 66% / 66% / 69% | 50% 미만 (분모 슬롯 1,000개 이상일 때) | 봇 표기가 바뀌었다. 기본 이름 판정이 봇을 놓치고 있다 |
| 기본 이름으로만 걸린 비중 | 걸리지 않은 로비 중 `hasDefaultNamePlayer` 가 참인 비율. 5.2% / 5.0% / 2.3% | 없음 (로그만) | 기본 이름 비율과 함께 본다 |
| 순위 불일치 비율 | 대상 로비 중 `rankMatchesTeamIndex()` 가 거짓인 비율. 0% | 1% 초과 (대상 300건 이상일 때) | 응답의 나열 순서가 순위가 아니게 됐다 |

**로그와 알림**

- 요약 로그는 실행마다 한 줄이다: `[잡 이름] 봇 감시 - 대상 …건, …`. 잡 이름은 위 표의 패치 기준 잡 이름이다. 3대3 의 "걸린 전투 수 ÷ 대상 전투 수" 는 기준선과 분모가 달라 비중으로 찍지 않는다.
- 경고 조건에 걸린 지표가 있으면 실행당 한 번 warn 알림을 보낸다. 제목은 `[잡 이름] 봇 전투 규칙 이상 감지` 이고, 본문은 걸린 지표만 한 줄씩(지표, 값, 문턱, 표본 수)이다.
- 요약과 알림을 만드는 구간에서 난 예외는 로그로만 남기고 집계 잡을 실패시키지 않는다.
- 재집계 잡(섹션 5.6)은 봇 감시를 돌리지 않는다.

### 5.6 집계 규칙 변경과 재집계

**범위의 첫 날(패치일 다음 날)이 원본에서 지워진 패치는 어떤 방법으로도 다시 만들 수 없다. 그 패치의 통계 줄과 체크포인트 줄은 건드리지 않는다.** 첫 날의 원본은 패치일 + 47일의 02:00(KST)에 지워진다(예: 패치일 2026-11-11 이면 2026-12-28 02:00).

| 언제 | 무엇을 쓰나 |
|------|-------------|
| 집계 규칙을 바꾼다 | 기본은 **전투 날짜로 가른다**. 시작일 앞의 전투는 옛 규칙, 시작일부터는 새 규칙으로 센다. 재집계하지 않는다 |
| 이미 쌓인 값이 틀렸다 | **재집계 잡**(`patchStatsRebuildJob`). 범위의 첫 날이 원본에 있을 때만 된다 |

두 경우 모두 통계 줄이나 체크포인트 줄을 손으로 지우지 않는다. 체크포인트 줄이 없고 첫 날도 원본에 없으면 평소 잡은 그 패치를 다시 채우지 않고 실행마다 warn 로그(`범위의 첫 날이 원본에 없어 체크포인트 줄을 만들지 않는다`)만 남긴다. 운영의 밴 유형은 패치일 2026-11-03 에 늘 이 로그를 남긴다. 밴 집계를 시작할 때 이미 첫 날이 없었다.

#### 전투 날짜로 가르기

범위 맞추기는 하루치 원본을 지금 코드로 다시 읽어 뺀다(섹션 5.3). 이미 더한 전투의 규칙이 바뀌면 빼기가 어긋나 그 유형의 잡이 멈춘다. 그래서 규칙은 아직 더하지 않은 날짜부터 바꾼다.

- **시작일은 배포 다음 날 이후**다. 시작일 0시(KST) 전에 새 core-batch 가 돌고 있어야 한다. 배포가 늦어지면 시작일도 미룬다.
- **옛 규칙의 분기는 45일 뒤 지운다.** 시작일 + 45일의 02:00(KST)에 시작일 앞의 원본이 모두 지워져, 옛 규칙으로 다시 읽을 전투가 없다.
- 예: 쇼다운 전 슬롯 집계(섹션 5.5)의 `RANK_LOBBY_START_DATE`. 시작일이 2026-12-10 이라 옛 분기는 2027-01-24 02:00 뒤에 지운다.

#### 재집계 잡

패치 하나의 통계를 원본에서 처음부터 다시 집계해 임시 줄에 쌓고, 다 쌓은 뒤 한 트랜잭션으로 진짜 줄과 바꾼다. 바꿀 때까지 화면에는 앞 값이 보인다. 평소 CronJob 은 멈추지 않는다. 밴도 이 잡으로 한다. 설계는 [패치 통계 재집계 잡 설계](../../docs/superpowers/specs/2026-11-28-patch-stats-rebuild-design.md).

1. **첫 날이 원본에 있는지 본다.** 결과가 `f` 면 여기서 멈춘다. 순위 유형(`BRAWLER_BATTLE_RANK`)은 `stats_rank_battle`, 나머지 유형은 `stats_result_battle` 이다.

   ```sql
   select exists (select 1 from stats_result_battle where battle_date = date '2026-11-11' + 1); -- 패치일 + 1
   ```

2. **시작 시각을 잡는다.** 아래에 걸리지 않게 한다. 걸려서 실패하면 진짜 통계는 그대로지만 처음부터 다시 쌓아야 한다.
   - 첫 날의 원본이 지워지는 시각. 그 전에 끝나야 한다.
   - DB 호스트 자동 업데이트(04:50 KST)와 노드 자동 업데이트(15:20 ~ 15:55 KST).
   - 걸리는 시간은 읽는 전투 수를 따른다. 2026-11-30 에는 약 2,600만 건에 1시간 19분(1인 승률) ~ 3시간 40분(3인)이었다([배포 기록](../../docs/release/2026.11.6.md)). 45일치가 다 찬 2026-12 말의 패치는 유형마다 4 ~ 10시간으로 어림한다(잰 값이 아니다).
3. **유형마다 잡 하나씩 띄운다.** 유형이 다르면 함께 돌려도 된다. `imstargg-deploy/apps/prod/core-batch/values.yaml` 의 `jobs` 에 한 번만 도는 CronJob 을 더해 `main` 에 올리면 ArgoCD 가 만든다. 노트북에서 돌리면 네트워크가 바뀔 때 끊긴다.

   ```yaml
   - name: patch-stats-rebuild-trio
     schedule: "0 7 24 12 *" # 한 번만 맞는 날짜와 시각(UTC). 2026-12-24 16:00 KST
     resources:
       requests:
         cpu: 10m # 공통 값 200m 그대로 두면 정규 잡이 뜰 자리가 없다
     env:
       - name: JAVA_TOOL_OPTIONS
         value: "-XX:MaxRAMPercentage=60" # 2026-11-30 에 이 힙으로 돌렸다
     args:
       - "java -jar /app/application.jar --job.name=patchStatsRebuildJob patchDate=2026-11-11 statsType=BRAWLER_TRIO_BATTLE_RESULT"
   ```

   - **CPU 요청은 10m 로 낮춘다.** 노드에는 200m 짜리 배치 파드가 셋까지만 뜬다. 2026-11-30 에 재집계 셋이 그 자리를 다 쥐어 정규 잡이 멈췄다.
   - `patchDate` 는 패치일이고 `statsType` 은 `StatsType` 의 이름이다. `statsType` 을 빼면 여섯 유형을 차례로 돌고, 하나가 실패하면 그 뒤 유형은 돌지 않는다. 두 인자 앞에는 `--` 를 붙이지 않는다.
4. **끝난 것을 본다.** 유형마다 `패치 통계를 재집계해 교체했다` 로그가 있고, `stats_checkpoint` 에 음수 `brawlstars_patch_id` 의 줄이 없어야 한다. `진짜 체크포인트가 없어 재집계를 건너뛴다` 로그면 바뀐 것이 없다. 다 끝난 뒤 더한 CronJob 을 지운다. 도는 중에 지우면 파드도 지워진다.

- **실패하면** 같은 인자로 다시 돌린다. 처음부터 다시 쌓는다. 연결이 끊겨 실패했으면 앞 시도의 트랜잭션이 DB 에 남아 있지 않은지(`pg_stat_activity`) 먼저 본다. 남아 있으면 그 잠금에 막힌다.
- **바꾼 직후** 값과 "최근 업데이트"가 재집계를 시작한 때로 물러났다가, 다음 평소 실행이 나머지를 더하면 돌아온다. 바꾸는 순간에 겹친 평소 실행은 한 번 실패할 수 있고 다음 실행이 잇는다. 화면은 통계 캐시(30분)가 지난 뒤에 본다.
- **봇 감시는 돌지 않는다.** 새 규칙이 맞는지는 평소 잡의 요약 로그로 본다(섹션 5.5).

#### 쌓인 값까지 새 규칙으로 고칠 때

1. 시작일을 고칠 패치의 범위 첫 날로 두고 가른다. 그 앞 패치의 전투는 옛 규칙으로 남아 빼기가 어긋나지 않는다.
2. 새 core-batch 를 배포한다. 수집 조건을 넓히는 변경이면 core-worker 보다 먼저 배포한다.
3. 곧바로 그 패치와 그 뒤 패치를 재집계한다. 바뀐 규칙을 쓰는 유형만 한다. 3대3 봇 판정이면 1인 승률·상대·2인·3인, 쇼다운 봇 판정이면 1인 순위, 밴 집계 규칙이면 밴이다.
4. 재집계가 끝난 것을 본 뒤 화면(프런트) 변경을 낸다.

2번부터 재집계가 끝날 때까지는 두 규칙의 값이 섞여 있다. 그동안 패치를 등록하거나 고치지 않는다. 범위 맞추기의 빼기가 실패한다.

## 6. 데이터 보관 정책

| 테이블 유형 | 파티션 | 보관 기간 | 삭제 조건 |
|-------------|--------|----------|----------|
| Stats Battle (`stats_result_battle`, `stats_rank_battle`) | 일 파티션 `{table}_p_YYYYMMDD` (`battle_date`) | 45일 (`RETENTION_DAYS`) | `date - 45일` 보다 이른 파티션 DROP (`drop_old_partitions`) |
| 패치 기준 통계 여섯과 `stats_checkpoint` | 없음 | 지우지 않는다 | 어드민에서 지운 패치의 줄만 다음 실행이 지운다(섹션 5.3 의 3번) |
| 전체 수집 전투 (`collection_full_battle`, `collection_full_battle_team_player`) | 일 파티션 `{table}_p_YYYYMMDD` (`battle_date`) | 14일 (`FULL_BATTLE_RETENTION_DAYS`) | `date - 14일` 보다 이른 파티션 DROP (`drop_old_collection_full_battle_partitions`) |

- 원본 배틀은 통계에 더한 뒤에도 보관 기간 동안 남는다. 범위 맞추기(패치를 등록·수정·삭제한 뒤)와 재집계(섹션 5.6)가 원본을 다시 읽는다. 패치일 등록 기한(30일)을 덮도록 45일 보관한다.
- 범위의 첫 날이 원본에서 지워진 패치는 통계를 지우면 다시 만들 수 없다. 재집계도 안 된다(섹션 5.6).
- 전체 수집 전투는 통계에 쓰지 않는 표본이다. 보관과 운영은 [collection-full-battle.md](collection-full-battle.md) 에 있다.

## 7. 파티션 관리 가이드

파티션 생성·삭제는 PostgreSQL 함수(`infrastructure/db-core/src/main/resources/partition-manage.sql`)가 맡고, `partitionManageJob` (02:00 KST, `date` = KST 오늘)이 매일 호출한다.

- **`partition-manage.sql` 은 앱이 적용하지 않는다.** 함수를 바꾸는 배포는 새 core-batch 이미지가 돌기 전에 운영자가 DB 에 직접 적용해야 한다(파일은 `DROP FUNCTION IF EXISTS` + `CREATE OR REPLACE` 라 여러 번 적용해도 같은 결과).
- 잡의 스텝은 넷이다. 통계 원본의 생성(`partitionCreateStep`) · 삭제(`partitionDropStep`) 뒤에 전체 수집 전투의 생성(`collectionFullBattlePartitionCreateStep`) · 삭제(`collectionFullBattlePartitionDropStep`)가 돈다. 뒤의 둘은 함수 `create_collection_full_battle_partitions` · `drop_old_collection_full_battle_partitions` 를 부른다. 이 함수는 `V261214a__create_collection_full_battle.sql` 이 만든다. 이 마이그레이션은 그 스텝이 든 core-batch 가 처음 도는 02:00 전에 적용한다. 늦으면 뒤의 스텝이 함수를 찾지 못해 잡이 실패한다(앞의 두 스텝은 이미 끝나 통계 원본은 그대로다). 차례는 [collection-full-battle.md](collection-full-battle.md) 의 배포 차례에 있다.

### 7.1 파티션 추가 (일별)

```sql
-- stats_result_battle, stats_rank_battle: 2025-01-24 부터 7일 뒤까지 일별 파티션 생성
-- (DAYS_AHEAD = 7. 이미 있는 파티션은 건너뛴다)
SELECT create_partitions('2025-01-24', 7);
```

### 7.2 파티션 삭제 (보관 기간 초과)

```sql
-- Stats Battle: 2025-01-24 기준 45일(RETENTION_DAYS) 이전, 즉 2024-12-10 보다 이른 파티션 삭제
SELECT drop_old_partitions('2025-01-24', 45);
```

### 7.3 운영 권장 사항

1. **자동화**: 파티션 추가/삭제는 `partitionManageJob` 으로 자동화
2. **미리 생성**: 일 파티션은 7일 앞(`DAYS_AHEAD`)까지 미리 생성
3. **모니터링**: 파티션 크기 및 개수 모니터링
4. **백업**: 파티션 삭제 전 필요시 백업 수행

## 8. 관련 코드

### 엔티티

- `CollectionResultBattleEntity`: 결과 기반 통계 배틀 엔티티
- `CollectionRankBattleEntity`: 랭크 기반 통계 배틀 엔티티
- `Brawler{BattleResult,BattleRank,EnemyBattleResult,PairBattleResult,TrioBattleResult,BattleBan}StatsEntity`: 패치 기준 통계 여섯 유형(섹션 5.1). 2인·3인은 DB 의 CHECK 와 같은 조건을 생성할 때 확인한다
- `StatsCheckpointEntity`: 패치 기준 통계의 체크포인트

### 집계 (core-batch)

- `Brawler{BattleResult,BattleRank,EnemyBattleResult,PairBattleResult,TrioBattleResult,BattleBan}PatchStatsAggregator`: 유형별 집계기(`batch.statistics.domain.patch`). 키와 티어 규칙은 섹션 5.4, 밴은 섹션 5.1
- `PatchDateRange`: 패치의 범위(섹션 5.2)
- `PatchStatsAggregations`: 여섯 유형의 테이블 이름·키 컬럼·집계기·봇 감시
- `PatchStatsTask`: 한 번의 실행(섹션 5.3). 범위 맞추기는 `PatchStatsRangeAligner`, 쓰기는 `PatchStatsWriter`
- `StatsTierRange.resolveAll`: 통계의 티어 구간 판정

### 조회 (core-api)

- `StatsRate`: 픽률과 그 분모(섹션 5.4), 밴률과 밴 전투 수(섹션 5.1)
- `ComboStatsPolicy`: 2인·3인·카운터의 표본 하한, 상위 N, 수축 승률

### 설정

- `CollectionEventModeType.MAX_BATTLE_AGE_DAYS = 7`: 수집이 받는 전투의 최대 나이(일). 아래 `LOOKBACK_DAYS` 와 `BATTLE_ID_CAP_BATTLE_DAYS` 가 이 값에서 나온다
- `app.schedule.collection-battle.*`(core-worker): 통계 수집의 `interval`(600ms), `player-count`(5), `concurrency`(3), 요약 주기 `summary-interval`(5m)(섹션 11.2 · 11.3)
- `CollectionPlayerSyncJobConfig.LOOKBACK_DAYS = 7`: 등록 잡이 인자 날짜에서 거슬러 다시 읽는 일수(섹션 11.5)
- `stats_event_mode` 테이블: 통계를 수집하는 모드의 허용 목록과 모드별 수집 유형. `CollectionEventModeType`: 유형별 팀 구성
- `StatsBotBattlePolicy`: 봇 전투 판정 규칙(섹션 5.5). 상수 일곱 개 `BOT_TROPHY_LIMIT = 2000`, `TEAM_AVERAGE_WINDOW_LOWER = -75`, `TEAM_AVERAGE_WINDOW_UPPER = 25`, `CLUSTER_WIDTH = 75`, `SOLO_SHOWDOWN_CLUSTER_THRESHOLD = 5`, `DUO_SHOWDOWN_CLUSTER_THRESHOLD = 2`, `TRIO_SHOWDOWN_CLUSTER_THRESHOLD = 2`
- `StatsBotBattleMonitor`(3대3), `StatsBotLobbyMonitor`(쇼다운): 봇 감시 누적기. 경고 문턱과 최소 표본은 클래스 상수
- `PartitionManageJobConfig`: `DAYS_AHEAD = 7`, `RETENTION_DAYS = 45`, `FULL_BATTLE_RETENTION_DAYS = 14`. 스텝은 넷이다. 통계 원본 일 파티션의 생성(`partitionCreateStep`)과 삭제(`partitionDropStep`), 전체 수집 전투 일 파티션의 생성(`collectionFullBattlePartitionCreateStep`)과 삭제(`collectionFullBattlePartitionDropStep`)
- `partition-manage.sql`: 일 파티션 함수 넷. 통계 원본 넷 테이블의 `create_partitions` · `drop_old_partitions`(보관 45일)와 전체 수집 전투 두 테이블의 `create_collection_full_battle_partitions` · `drop_old_collection_full_battle_partitions`(보관 14일). 뒤의 둘은 앞의 둘과 본문이 같고 테이블만 다르다. 앱이 적용하지 않는다(섹션 7)
- `app.schedule.collection-full-battle.*`(core-worker): 전체 수집 전투. 운영 프로필만 켠다([collection-full-battle.md](collection-full-battle.md))
- `BattleStatsConstants`: 리더 페이지 크기 `READ_PAGE_SIZE = 5000`, 쓰기 청크 `BATCH_SIZE = 1000`
- `PatchStatsConstants`: 저장 단위 `CHECKPOINT_BATTLE_COUNT = 100_000`(읽은 전투 수), 상한 id 의 여유 `BATTLE_ID_CAP_MARGIN = 10분`, 상한 id 를 찾는 날짜 폭 `BATTLE_ID_CAP_BATTLE_DAYS = 8`

### 잡 (core-batch)

- `brawler{BattleResult,BattleRank,EnemyBattleResult,PairBattleResult,TrioBattleResult,BattleBan}PatchStatsJob`: 패치 기준 통계, 3시간마다, 파라미터 없음(섹션 5.3)
  - 3인 조합 잡만 최대 힙이 컨테이너 한도의 60% 다(`imstargg-deploy/apps/prod/core-batch/values.yaml`). 나머지 잡은 기본값(25%)이다. 범위 맞추기가 하루치를 한 번에 쥐기 때문이다([설계](../../docs/superpowers/specs/2026-11-29-patch-stats-range-align-memory-design.md))
- `partitionManageJob` (02:00): 파티션 생성·삭제(통계 원본, 전체 수집 전투)
- `statsPlayerSyncJob` (09:00, `date` = 어제): 통계 원본의 팀원 태그는 표시해서, 전체 수집 전투의 태그는 표시 없이 수집 대상 플레이어 풀에 등록(섹션 11.5)

## 9. BattleKey 정의

### 생성 규칙
- `SHA-256(battleAt.toEpochSecond() || sorted(player tags).join(""))` 의 hex.
- **Result 전투**: 전체 플레이어 태그(모든 팀) 로 key 생성. 같은 배틀이면 어느 수집 주체가 들어와도 같은 key → DB unique `(battle_date, battle_key)` 로 1 row 로 수렴.
- **Rank 전투, 시작일 앞** (`battle_date` < `CollectionEventModeType.RANK_LOBBY_START_DATE`): 수집 주체 플레이어의 **자기 팀 태그만** 으로 key 생성. 같은 팀의 여러 플레이어가 수집 대상이어도 모두 같은 key → 팀 단위로 1 row 로 수렴.
- **Rank 전투, 시작일 이후**: 전체 플레이어 태그(모든 팀) 로 key 생성. 결과형과 같다. 같은 로비를 어느 팀의 수집 주체가 받아도 같은 key → 로비 단위로 1 row 로 수렴.
- **전적의 키는 그대로다.** 플레이어 전적의 `Battle.battleKey`(`BattleBuilder`)는 순위형이면 자기 팀 태그로 만들며 시작일과 무관하다. 시작일 이후에 바뀌는 것은 통계 전투의 순위형 줄(`CollectionBattleAggregateApplier`)의 키뿐이다. 시작일은 `RANK_LOBBY_START_DATE` 하나이고 설정값이 아니다.

### 구현 위치
- `infrastructure/db-core` 의 `BattleKeyEmbedded`
  - `BattleKeyEmbedded.create(battleTime, playerTags)` — 호출 측이 집계 의도에 맞는 태그 범위를 넘긴다. 결과형은 전체 플레이어 태그, 순위형은 시작일 앞은 자기 팀, 이후는 모든 팀의 태그.
- 호출부: `core-worker` 의 `BattleBuilder.createBattleKey()` (`battle.rank != null` 여부로 분기. 전적의 키). 통계 전투는 `CollectionBattleAggregateApplier` 가 순위형 줄에서 전투 날짜가 시작일 이상이면 모든 팀의 태그로 `BattleKeyEmbedded.create` 를 불러 키를 새로 만들고, 앞이면 `Battle.battleKey` 를 쓴다.

### Rank 전투 row 정책
- **시작일 앞**: 같은 팀 관점의 중복 수집은 merge 된다 (팀 단위 1 row). 서로 다른 팀의 관측은 서로 다른 key 를 가지므로 별도 row 로 저장될 수 있다. 추적 대상 분포상 흔치 않아 용인한다. `playerBrawlStarsTag` 컬럼은 "그 팀의 대표 1명"(먼저 적재되어 unique 에 살아남은 주체) 을 의미한다.
- **시작일 이후**: 같은 로비의 관측은 어느 팀의 수집 주체가 받아도 merge 된다 (로비 단위 1 row). `playerBrawlStarsTag` 컬럼은 먼저 저장된 수집자이고, `battleRank` 와 `trophyChange` 는 그 수집자의 값이다.

### 집계 시 함의
- `BrawlerBattleRankPatchStatsAggregator`: 시작일 앞은 row 당 수집자 팀을 `battleRank` 로 센다. 시작일 이후는 row 당 모든 팀의 모든 슬롯을 팀의 순번 + 1 순위로 센다. 어느 쪽이든 row 하나가 1 battle 이라 별도 dedup 장치는 불필요하다. 한 패치 안에서 시작일 앞뒤의 규칙이 다르지만, 시작일 앞 전투의 규칙은 바뀌지 않아 재집계가 필요 없다. 쇼다운 조합 순위 집계기(앞서 이 자리에 적혀 있던 `BrawlerTeamBattleRankStatsAggregator` 의 후속 `BrawlerPairBattleRankStatsAggregator`)는 기능과 함께 지웠다.

### Unique index 변경 이력 (2026-04-23)
- `stats_rank_battle`: `uk_...__battle_date_battle_key_player` (3 컬럼) → `uk_...__battle_date_battle_key` (2 컬럼). 마이그레이션 `V260423a__stats_rank_battle_unique_key.sql`.
- 5 개 집계 테이블: 자연키 unique 인덱스 신설. 마이그레이션 `V260423b__stats_natural_key_unique.sql`.

## 10. 잡 운영 Runbook

### 직접 실행

패치 기준 잡은 파라미터가 없어 잡 이름만 준다.

```bash
java -jar core-batch.jar --job.name=brawlerPairBattleResultPatchStatsJob
```

- 무엇을 읽을지는 체크포인트와 패치 목록이 정한다. 중간에 끊겨도 다시 돌리면 마지막 저장에서 잇는다.
- 같은 잡을 다시 돌려도 거부되지 않는다. 잡 저장소가 메모리 기반이라 실행마다 새로 시작한다.
- 돌고 있는 CronJob 과 같은 유형을 겹쳐 돌리면 저장에서 한쪽이 수정 번호 확인에 걸려 실패한다. 통계는 그대로지만, 겹치지 않게 그 유형의 CronJob 을 멈추고 돌린다.
- 원본을 많이 읽는 첫 채우기는 CronJob 대신 직접 실행하면 끝을 바로 알 수 있고 CronJob 의 시간 제한에 걸리지 않는다.

### 봇 감시 경고를 받았을 때

`[잡 이름] 봇 전투 규칙 이상 감지` 알림을 받으면 아래 순서로 본다.

1. 그 실행과 직전 실행들의 `봇 감시 -` 요약 로그에서 걸린 지표, 값, 표본 수를 본다.
2. 지표의 뜻으로 방향을 정한다.
   - 걸린 전투의 승률·1위 비율이 내려갔다: 실제 전투를 지우고 있다.
   - 남은 전투의 승률·1위 비율이 올라갔다: 봇을 놓치고 있다.
   - 2000 이상 구간 승률이 올라갔다: 봇 매치 상한이 바뀌었다.
   - 기본 이름 비율이 내려갔다: 봇 표기가 바뀌었다. 3대3 은 이름을 판정에 쓰지 않으므로(3대3 의 기본 이름 비율은 로그만 남는다) 그대로 두고, 걸린 전투의 승률과 함께 내려갔으면 실제 전투를 지우고 있는 쪽을 먼저 본다. 쇼다운의 기본 이름 비율 경고는 아래 "쇼다운 전 슬롯 집계의 경고와 시작일 변경" 의 경고 절차를 따른다.
3. 공식 릴리스 노트의 매치메이킹 변경과 시즌 전환·트로피 초기화 직후인지를 확인한다.
4. 규칙을 고쳐야 하면 `StatsBotBattlePolicy` 의 상수나 판정을 테스트와 함께 고치되, 전투 날짜로 갈라 배포한다(섹션 5.6). 이미 쌓인 값까지 고치는 것은 범위의 첫 날이 원본에 있는 패치만 된다. **통계 줄이나 체크포인트 줄을 지우지 않는다.**
5. 일시적인 현상이면 조치 없이 요약 로그를 며칠 더 본다.

### 쇼다운 전 슬롯 집계의 경고와 시작일 변경

설계는 [쇼다운 전 슬롯 집계 설계](../../docs/superpowers/specs/2026-11-29-showdown-all-slot-stats-design.md) 4장이다.

- **기본 이름 비율 경고를 받았을 때**: 봇 표기가 바뀐 것이다. 운영 DB 에서 빈 계정이거나 없는 태그인 슬롯의 이름으로 새 표기를 확인하고, `hasDefaultNamePlayer` 를 전투 날짜로 갈라 고쳐 배포한다(섹션 5.6). 슬롯의 태그를 `stats_player` 로 풀의 ID 에 잇고, `player_percentile_value` 의 `result` 가 `NOT_FOUND` 이거나 값이 빈 계정(`PlayerEmptyAccountPolicy`)인 것만 본다. 스냅샷을 아직 받지 않은 태그는 빠진다. 2026-12-23 쇼다운 슬롯의 2% 표본에서 스냅샷이 있는 기본 이름 슬롯 2,139개 가운데 2,129개가 여기에 걸렸고, 걸린 2,484개의 86% 가 기본 이름이었다. 시작일 앞의 값에는 2000 미만 슬롯에 봇이 조금 섞여 남는다. 그 값까지 고치려면 순위 유형(`BRAWLER_BATTLE_RANK`)을 재집계한다.
- **순위 불일치 경고를 받았을 때**: 불일치 로비는 이미 집계에서 빠져 있다. 응답을 직접 받아 나열 순서를 확인하고, 규칙(`rankMatchesTeamIndex`)을 전투 날짜로 갈라 고친다(섹션 5.6).
- **시작일을 옮기거나 되돌릴 때**: 시작일이 지난 뒤에 옮기면 겹치는 날짜에 팀 키 줄과 로비 키 줄이 섞여 같은 로비가 두 번 센다. 원본을 지우기 전에, 겹치는 날짜가 든 패치의 범위 첫 날이 원본에 있는지 본다(섹션 5.6 의 1번). 없으면 재집계할 수 없으므로 시작일을 옮기지 않는다.
  1. 겹치는 날짜(옛 시작일 이상 새 시작일 미만. 되돌릴 때는 시작일 이후)의 순위형 원본 중 새 규칙과 다른 키로 저장된 줄(헤더와 슬롯 줄)을 지운다. 운영 원본을 지우는 일이라 사람이 한다.
  2. 순위 유형을 재집계한다(섹션 5.6, `statsType=BRAWLER_BATTLE_RANK`). 시작일 앞뒤가 섞인 패치도 평소 잡과 같은 값이 나온다.
  - 지울 줄 찾기: 키가 해시라 키로는 못 찾고 저장된 시각으로 찾는다. 겹치는 날짜 범위의 `battle_date` 이면서, `created_at` 이 첫 버전의 core-worker 가 뜬 때부터 고친 core-worker 가 뜬 때 사이인 순위형 헤더(`stats_rank_battle`)와 그 슬롯 줄(`stats_rank_battle_team_player`, `stats_rank_battle_id` 로 잇는다)이다.
  - 배치만 늦었을 때(워커는 제때 바뀌었다): 원본은 온전하므로 아무것도 지우지 않고 시작일도 그대로 둔다. 새 배치가 돈 뒤 순위 유형만 재집계한다.
  - 지운 줄은 7일 안에 다시 수집된 것만 돌아온다.
  - 시작일 0시(KST) 전에 core-worker 와 core-batch 가 모두 새 이미지인지 확인하면 이 절차를 피한다. 시작일 전에는 두 코드 모두 옛 규칙과 같은 값을 낸다.

시작일 다음 날에는 같은 로비가 두 줄 이상 저장되지 않았는지 읽기 전용 쿼리로 확인한다. 결과는 0 이어야 한다.

```sql
select count(*) from (
    select battle_at, tags
    from (
        select h.stats_rank_battle_id, h.battle_at,
               string_agg(p.brawlstars_tag, ',' order by p.brawlstars_tag) as tags
        from stats_rank_battle h
        join stats_rank_battle_team_player p
          on p.battle_date = h.battle_date and p.stats_rank_battle_id = h.stats_rank_battle_id
        where h.battle_date = :start_date
        group by h.stats_rank_battle_id, h.battle_at
    ) lobby
    group by battle_at, tags
    having count(*) > 1
) duplicated;

```

## 11. 수집 대상 플레이어와 통계 대상 표시

통계 수집(core-worker)은 수집 대상 플레이어 풀(`stats_player`)에서 플레이어를 뽑아 전투 기록을 받는다. 풀은 등록 잡(`statsPlayerSyncJob`)이 통계 원본의 팀원 태그와 전체 수집 전투의 참가자 태그로 채운다.

전체 수집 전투는 풀 전체에서 뽑아 받은 전투를 수집 필터 없이 따로 저장한 표본이다(`collection_full_battle`, 운영에서만 켠다). 통계 배치는 읽지 않는다. 그 참가자 태그는 표시 없이 풀에 들어가 통계 수집이 뽑지 않는다. 스냅샷 수집은 표시를 가리지 않으므로 뽑는다. 읽는 법, 켜고 끄기, 켠 뒤 보는 값, 되돌리기는 [collection-full-battle.md](collection-full-battle.md) 에 있다.

설계는 [필터 없는 수집 전투 설계](../../docs/superpowers/specs/2026-12-13-collection-battle-full-design.md)의 3.3, 4.2 ~ 4.5, 5.2, 6.3 이다.

### 11.1 표시

- 풀의 열 `statistics_target`(불리언, 빈 값 없음, 기본값 참)이다. 마이그레이션 `V261213__add_stats_player_statistics_target.sql` 을 적용할 때 있던 줄은 모두 참으로 시작한다.
- 뜻: "표시를 더할 때 풀에 있었거나, 그 뒤 통계 원본에 든 전투에서 한 번이라도 본 플레이어"다. 지금의 실력이나 활동을 뜻하지 않는다. 표시를 더하기 전의 줄에는 지워진 잡(랭킹 기반 동기화)이 넣은 태그도 있다.
- **켜기만 한다.** 끄는 규칙은 없다. 브롤러마다 트로피가 따로고 경쟁전 등급은 시즌마다 초기화돼, 한두 번의 전투 기록으로 끄면 활동 중인 상위 플레이어가 빠진다. 오래 쉰 계정도 표시된 채 남는다.
- 전투 기록을 볼 수 없는(battlelog 404) 플레이어를 빼는 상태는 없다. 쉬는 계정에도 오는 응답이라 다시 보일 수 있다. core-worker 1.5.5 까지는 404 한 번에 상태(`status`)를 바꿔 다시 뽑지 않았다.
- 표시 없이 넣는 경로는 하나다. 등록 잡이 전체 수집 전투의 태그를 표시 없이 넣는다(11.5). 있는 줄은 건드리지 않는다. 전체 수집을 켜기 전에는 그 테이블이 비어 풀의 모든 줄이 표시돼 있다.

| 쓰는 곳 | 고르는 줄 |
|---|---|
| 통계 수집(core-worker) | 표시된 줄 |
| 전체 수집(core-worker, 운영에서만 켠다) | 풀의 모든 줄. 표시를 가리지 않는다([collection-full-battle.md](collection-full-battle.md)) |
| 스냅샷 수집(core-worker) | 풀의 모든 줄. 표시를 가리지 않는다([collection-player-snapshot.md](collection-player-snapshot.md)) |
| 백분위(core-batch `playerPercentileJob`) | 풀 전체의 유효 계정. 스냅샷 수집이 받은 표본을 등록 시기로 가중해 센다([player-percentile.md](player-percentile.md)) |
| 아이템 보유 통계(core-batch `brawlerItemOwnershipStatsJob`) | 등록된 플레이어(`player`, `ACTIVE`)에서 시작해 풀에 있고 표시된 태그만 남긴다. 모집단은 "표시된 풀 ∩ 등록된 플레이어" 그대로다. 풀(천만 줄 단위)을 다 돌지 않는다. 완료 로그의 `플레이어` 수는 배포 뒤 풀 줄 수가 아니라 표시된 풀의 등록 플레이어 수다(약 1,200만에서 약 100 으로 떨어진다) |

### 11.2 통계 수집의 뽑기

틱(`interval` 600ms)마다 `player-count`(5)명을 채우려 한다. 필터, 저장, 호출량(`interval`, `player-count`, `concurrency` 3)은 표시 앞과 같다.

- 풀의 가장 큰 ID 까지에서 ID 를 무작위로 골라 **정확히 일치하는 줄**만 읽고, 그 가운데 표시된 줄을 쓴다. 표시된 줄이 드문드문 있어도 줄마다 뽑힐 확률이 같다. 앞 판의 "무작위 ID 이상인 첫 줄"은 빈 구간 뒤의 줄이 더 자주 뽑혔다.
- 고르는 ID 의 수 = `ceil(모자란 수 ÷ 비율 × 2.0)` 이다. 상한은 필요한 수의 40배(200), 하한은 모자란 수다. 비율은 고른 ID 가운데 조건에 맞은 몫의 추정이다(처음 0.85, 하한 0.05, 지수 평활 0.05). 파드가 뜨면 0.85 에서 다시 시작한다.
- 모자라면 다시 읽는다. **한 틱의 읽기는 3번까지다**(처음 1 + 다시 2). 다시 읽을 때는 추정값과 이 틱에서 본 비율 가운데 작은 쪽을 쓴다. 그래도 모자라면 모자란 채 진행한다. 풀이 비었거나 맞는 줄이 없어도 틱은 끝난다. 통계 수집은 하나뿐인 스케줄 스레드에서 돌아, 끝없이 다시 읽으면 워커의 모든 스케줄이 멈추기 때문이다.
- DB 왕복: 읽기 한 번이 2번(가장 큰 ID, ID 목록)이라 틱마다 2 ~ 6번이다. 앞 판은 틱마다 6번이었다. 워커와 DB 사이는 인터넷이다.

### 11.3 통계 수집의 요약 로그

`app.schedule.collection-battle.summary-interval`(5m)마다 파드마다 한 줄을 남기고 센 값을 0 으로 되돌린다. 센 것이 없으면 남기지 않고 창도 되돌리지 않는다(그 구간은 다음 줄의 `elapsedMs` 에 든다). 요약도 같은 스케줄 스레드에서 돌아 한 줄의 창이 정확히 5분은 아니다. 창의 실제 길이는 `elapsedMs` 다. 여러 줄을 볼 때는 키마다 합해서 본다.

```
[배틀 통계 축적] 요약 ticks=<n> firstReadShortageTicks=<n> shortageTicks=<n> maintenanceTicks=<n> requests=<n> notFound=<n> tooManyRequests=<n> underMaintenance=<n> failed=<n> insertedBattles=<n> candidateIds=<n> candidatePlayers=<n> targetPlayers=<n> targetRate=<0.00|-> failedTicks=<n> elapsedMs=<n> targetRankBattles=<n> targetResultBattles=<n> filteredRankAge=<n> … filteredUnknownMissingResult=<n>
```

| 키 | 뜻 | 평소(파드 하나, 5분) |
|---|---|---|
| `ticks` | 뽑기를 한 틱. 점검으로 쉰 틱은 들지 않는다. 뽑았는데 0명인 틱은 든다. 점검 확인이나 뽑기(DB)가 던진 틱은 들지 않고 `failedTicks` 로 센다 | 500(300초 ÷ 600ms) |
| `firstReadShortageTicks` | 첫 읽기로 차지 않아 다시 읽은 틱. 관문이 아니다. 뽑기가 멀쩡해도 비율이 내려가면 는다(계산: 비율 0.5 에 0.59%, 0.2 에 1.85%) | 0 에 가깝다 |
| `shortageTicks` | 다시 읽고도 모자란 채 끝난 틱 | 0 |
| `maintenanceTicks` | 공식 API 점검 중이라 건너뛴 틱 | 0 |
| `requests` | 보낸 시도의 수. 플레이어마다 한 번이고 성공이 아니면 아래 넷(`notFound` · `tooManyRequests` · `underMaintenance` · `failed`) 가운데 하나에 든다. 제한기가 허가를 주지 않아 실제로 나가지 않은 호출도 `failed` 와 함께 든다(운영 제한기는 오래 기다린 뒤에야 거절해 드물다). 제한기가 오래 기다린 시간은 `elapsedMs` 에 들어가 관문에 드러난다 | 2,500 |
| `notFound` | battlelog 404. 세기만 하고 그 줄은 풀에 그대로 둔다. 다음에 다시 뽑힌다 | 60 안팎(`requests` 의 약 2.5%, 2026-12-24 의 풀 1% 표본으로 낸 계산값) |
| `tooManyRequests` | 429 | 0 |
| `underMaintenance` | 점검(503). 점검 등록이 실패해도 여기에 든다 | 0 |
| `failed` | 그 밖의 응답 오류, 통신 실패, 처리(저장) 중의 예외 | 0 에 가깝다 |
| `insertedBattles` | 수집 루프가 새로 넣은 통계 원본 전투. 갱신 경로가 넣은 전투는 들지 않는다 | |
| `candidateIds` | 고른 ID 의 수. 한 읽기 안의 중복은 뺀다. 다시 읽은 것도 더한다 | |
| `candidatePlayers` | 그 가운데 풀에 줄이 있던 수 | |
| `targetPlayers` | 그 가운데 표시된 수. 필요한 수로 자르기 전이다 | |
| `targetRate` | `targetPlayers ÷ candidateIds`, 소수 둘째 자리. `candidateIds` 가 0 이면 `-` | 0.85 안팎(2026-12-13 의 풀로 낸 계산값) |
| `failedTicks` | 틱 전체가 던졌다(점검 확인이나 뽑기의 DB 오류). `[배틀 통계 축적] 틱 처리 실패`(error)와 함께 남는다 | 0 |
| `elapsedMs` | 앞 요약을 남긴 때부터 이 요약까지의 실제 경과 시간(ms). 첫 줄은 워커가 셈을 시작한 때(뜬 때)부터다. 요약을 남기지 않은 구간도 다음 줄에 든다 | 300,000 안팎 |
| `targetRankBattles` · `targetResultBattles` | 수집 필터를 통과한 전투(순위형 · 결과형). 이미 있거나 같은 키인 것을 빼기 전이라 `insertedBattles` 보다 크다 | |
| `filtered<유형><이유>` | 수집 필터가 거른 전투. 유형 셋(`Rank` · `Result` · `Unknown`)과 아래 이유 아홉의 27개이고, 0 이어도 싣는다. `Unknown` 은 모드 ID 가 없거나 수집 모드 목록에 없는 전투다 | |

거른 이유는 이 차례로 판정하고, 전투 하나는 처음 걸린 이유 하나로만 센다(core-worker 1.5.1 부터).

| 이유 | 뜻 |
|---|---|
| `Age` | 7일보다 오래된 전투 |
| `Expanded` | 한 명이 브롤러 여러 개를 낸 전투(듀얼) |
| `MissingEvent` | 이벤트 · 모드 · 유형이 없거나, 모르는 유형이거나, 플레이어가 없다 |
| `Friendly` | 친선전 |
| `DuplicateBrawler` | 한 전투에 같은 브롤러가 둘 이상이다 |
| `MinTrophy` | 로비에서 가장 낮은 값이 하한(트로피 1,000, 경쟁전은 최소 랭크)보다 낮다 |
| `MissingMode` | 수집 모드 목록에 없는 모드 |
| `TeamMismatch` | 팀 구성이 모드와 맞지 않는다 |
| `MissingResult` | 순위나 결과가 없다 |

- 단위는 로비가 아니라 battlelog 에서 받은 전투다. 같은 플레이어를 다시 읽거나 같은 로비를 여러 명이 넘기면 여러 번 센다. 절대값보다 유형 안의 몫으로 본다. 예: 쇼다운의 트로피 하한 몫 = `filteredRankMinTrophy ÷ (targetRankBattles + Σ filteredRank*)`.
- `MinTrophy` 와 `TeamMismatch` 에 함께 걸린 전투는 `MinTrophy` 에만 든다.
- 저장에 실패한 요청과 갱신 경로의 전투는 들지 않는다.

키 이름과 차례는 바꾸지 않는다. 새 키는 끝에 더한다. 아래 관문이 이 키로 계산한다.

- 호출 수 = `requests`.
- 예정 호출 수 = (`elapsedMs` ÷ `interval` − `maintenanceTicks`) × `player-count`. 점검이 없으면 5분(`elapsedMs` 300,000)에 2,500 이다. 공식 API 점검 동안의 틱은 분모에서 뺀다(7일에 점검이 105분만 있어도 빼지 않으면 99% 아래로 내려간다). 실패한 틱(`failedTicks`)은 빼지 않는다. 여러 줄은 줄마다 내서 합한다. 실패한 틱도 세므로 요약이 없는 구간은 파드가 없던 구간뿐이다. 그 구간은 넣지 않는다.
- 첫 요약의 `elapsedMs` 에는 기동 시간이 조금 든다. 스케줄 스레드가 밀리면 요약 줄이 5분마다 나오지 않을 수 있다. 그래서 빠진 구간은 줄 수로 세지 않고, 파드마다 Σ`elapsedMs` 를 그 사이의 벽시계 시간과 견줘 본다.
- 모자란 틱의 몫 = `shortageTicks ÷ ticks`.
- 적중률 = `targetRate`. 여러 줄은 `Σ targetPlayers ÷ Σ candidateIds` 로 낸다(`targetRate` 는 반올림한 값이다).
- `firstReadShortageTicks ÷ ticks` 가 1% 를 넘고 읽기 시간이 함께 늘면, ID 대신 순번 열로 뽑는 것을 검토한다(설계 2.4). 1% 를 넘은 것만으로 바꾸지 않는다.

### 11.4 운영 반영 뒤 7일의 기준

설계 5.2 의 기준이다. 전체 수집을 끈 채 7일을 재기로 했는데, 2026-12-17 에 사용자가 7일을 채우지 않고 켜기로 정했다. 켠 뒤에도 같은 기준을 [켠 뒤 사흘 동안 보는 표](collection-full-battle.md#5-켠-뒤-사흘-동안-보는-표)와 함께 본다. 켜기 전까지의 요약 로그가 필터 없는 수집(계획 B)을 켠 뒤의 기준선이 된다.

| # | 기준 | 보는 곳 |
|---|---|---|
| 1 | 통계 수집의 호출 수가 예정 호출 수의 99% 이상이고, 모자란 틱의 몫이 0.1% 아래다 | 11.3 의 식 |
| 2 | 적중률이 통계 수집 85% 안팎, 스냅샷 수집 87% 안팎(표시를 가리지 않게 된 뒤에는 89% 안팎, 2026-12-22 의 풀)이다. 2026-12-13 의 풀은 1,227.8만 줄, 그 가운데 `ACTIVE` 가 1,195.7만, 가장 큰 ID 가 1,411.9만이다. 상태(`ACTIVE`)를 없앤 뒤에도 통계 수집은 85% 안팎이다(2026-12-24 의 풀에서 표시된 줄이 약 95%, 계산값). 전체 수집을 켜기 전에는 모든 줄이 표시돼 있어 표시로는 빠지지 않는다 | `targetRate`, 스냅샷 요약의 `candidates ÷ candidateIds` |
| 3 | 통계 원본의 하루 헤더 수가 기준선의 같은 요일 값에서 ±10% 안이다. 보조로만 본다. 다 찬 날의 하루치가 평소에도 평균에서 −10% ~ +8% 를 오간다(2026-12-02 ~ 12-09 에 4.0 ~ 4.8GB) | DB |
| 4 | 아이템 보유 통계의 결과가 같은 시점의 "등록된 플레이어 ∩ 풀" 로 낸 값과 같다 | DB |
| 5 | 쓰기가 끝난 날짜의 통계 원본 팀원 태그 가운데 풀에 없거나 표시가 꺼진 것이 0건이다 | 사람이 SQL 로 본다(아래) |
| 6 | 등록 잡이 40분 안에 끝난다(2026-12-13 설계 때 27.4분). 넘으면 요약의 `tagReadMs` · `existingReadMs` · `writeMs` 가운데 실제로 긴 것부터 고친다(넣기면 묶어 넣기를 전체 수집을 켜기 전에 한다) | 11.5 의 요약, 잡 시간 |
| 7 | 표시된 줄의 하루 순증을 적어 둔다. `d−7` 을 다시 읽어 앞 판(하루 약 18만, 2026-12-11)보다 는다. 통계 수집의 대상이 그만큼 빨리 자란다. 스냅샷과 백분위의 대상은 풀 전체라 표시 없는 줄의 순증까지 더해 자란다 | DB |

5번은 쓰기가 끝난 날짜(`d−7`)의 통계 원본 팀원 태그 가운데 풀에 없거나 표시가 꺼진 것이 0건인지 보는 것이다. 달력으로는 **09시 등록 잡이 끝난 뒤의 `오늘 − 8`** 이다(잡의 `d` 가 어제다). `오늘 − 7` 을 보면 그 날짜를 `d−7` 로 읽을 다음 날 잡이 아직 돌지 않아, 늦게 저장된 전투의 태그가 풀에 없어 거짓으로 실패한다. 결과형과 순위형 원본을 모두 본다.

```sql
-- 쓰기가 끝난 날짜의 통계 원본 팀원 태그 가운데 풀에 없는 것과 표시가 꺼진 것(둘 다 0 이어야 한다). :d 는 오늘 − 8
select count(*) filter (where p.stats_player_id is null) as missing_tags,
       count(*) filter (where not p.statistics_target) as unmarked_tags
from (
    select brawlstars_tag from stats_result_battle_team_player where battle_date = :d
    union
    select brawlstars_tag from stats_rank_battle_team_player where battle_date = :d
) t
left join stats_player p on p.brawlstars_tag = t.brawlstars_tag;
```

### 11.5 등록 잡 (`statsPlayerSyncJob`)

- CronJob `stats-player-sync` 가 매일 09:00 KST(`0 0 * * *` UTC)에 `date` = 어제(KST)로 돌린다. CronJob 은 겹쳐 돌지 않는다(`concurrencyPolicy: Forbid`).
- **`date=Y` 가 `Y` 와 `Y − 7` 을 읽는다.** 워커는 7일 안 전투를 받으므로 `Y − 7` 의 쓰기는 이 실행 때 끝나 있다. 2026-12-05 전투는 결과형의 37.2%, 순위형의 53.4% 가 그날의 잡이 돈 뒤에 저장됐다.
- 날짜와 테이블마다 스텝이 따로이고 이 차례로 돈다. 앞 스텝이 실패하면 뒤 스텝은 돌지 않는다.

  | 차례 | 스텝 | 읽는 것 | 넣을 때 표시 |
  |---|---|---|---|
  | 1 | `collectionPlayerSyncFromRankBattleStep` | 순위형 `Y` | 표시 |
  | 2 | `collectionPlayerSyncFromResultBattleStep` | 결과형 `Y` | 표시 |
  | 3 | `collectionPlayerSyncFromRankBattleLookbackStep` | 순위형 `Y − 7` | 표시 |
  | 4 | `collectionPlayerSyncFromResultBattleLookbackStep` | 결과형 `Y − 7` | 표시 |
  | 5 | `collectionPlayerSyncFromFullBattleStep` | 전체 수집 전투 `Y` | 표시 없음 |
  | 6 | `collectionPlayerSyncFromFullBattleLookbackStep` | 전체 수집 전투 `Y − 7` | 표시 없음 |

- 스텝마다 전투를 1,000개씩 읽어 팀원 태그를 모은다. 한 건씩 넣는다(풀의 ID 가 IDENTITY 다).
  - 통계 원본 스텝(1 ~ 4): 풀에 없는 태그는 표시해서 넣고, 있는데 표시가 꺼진 태그는 표시를 켠다.
  - 전체 수집 전투 스텝(5 · 6): 순번 0 팀원 줄(플레이어마다 한 줄)의 태그를 읽는다. 풀에 없는 태그만 표시 없이 넣고, 있는 줄은 표시가 켜졌든 꺼졌든 건드리지 않는다.
  - 통계 원본 스텝이 먼저라 같은 실행에서 두 쪽에 다 나온 태그는 표시된 채 들어간다.
- 전체 수집을 켜기 전에는 새 테이블이 비어 스텝 5 · 6 이 아무것도 읽지 않는다. 그래도 테이블은 있어야 한다. 없으면 스텝 5 에서 잡이 실패한다.

스텝마다 끝에 요약 한 줄을 남긴다. 줄에는 표시 여부가 없다. 스텝 이름으로 가른다(위 표).

```
[statsPlayerSyncJob] 요약 step=<스텝 이름> date=<읽은 전투 날짜> tags=<n> inserted=<n> marked=<n> tagReadMs=<n> existingReadMs=<n> writeMs=<n>
```

| 키 | 뜻 |
|---|---|
| `step` / `date` | 스텝 이름(위 표) / 그 스텝이 읽은 전투 날짜(`Y` 또는 `Y − 7`) |
| `tags` | 청크마다 중복을 뺀 태그 수의 합. 청크 사이에 같은 태그가 다시 나오면 겹쳐 센다 |
| `inserted` | 풀에 새로 넣은 줄. 스텝 1 ~ 4 는 표시된 줄, 스텝 5 · 6 은 표시 없는 줄이다 |
| `marked` | 표시를 켠 줄. 스텝 1 ~ 4 만 켠다. 스텝 5 · 6 은 늘 0 이다. 전체 수집을 켜기 전에는 모든 줄이 표시돼 있어 1 ~ 4 도 0 이다 |
| `tagReadMs` | 전투에서 팀원 태그를 읽는 데 든 시간(팀원 줄 읽기를 포함한다) |
| `existingReadMs` | 풀에서 이미 있는 태그를 찾는 데 든 시간 |
| `writeMs` | 넣기와 표시 켜기를 DB 에 보내는 데 든 시간 |

전투 헤더를 읽는 시간과 커밋은 셋에 들지 않는다. 스텝 시간에서 셋을 뺀 나머지다.

`inserted` · `marked` 는 flush 뒤 커밋 전에 센다. 실패한 스텝의 요약은 롤백된 줄까지 셀 수 있으니 순증 계산에 쓰지 않는다.

**다시 돌리기**

- 실패 알림을 받으면 **같은 `date` 로 잡 전체를 다시 돌린다.** 여러 번 돌려도 결과가 같다(있는 태그는 넣지 않고, 켜진 표시는 그대로다).
- 한 날짜만 읽는 인자와, 중복 등록 뒤 다시 읽기는 두지 않는다(설계 9장의 3).
- 실패한 날짜는 저절로 다시 읽히지 않는다. `Y − 7` 스텝이 실패한 채 지나가면 그 날짜의 늦은 태그를 놓친다. 그 날짜의 파티션이 지워지기 전에 다시 돌린다.
  - 통계 원본: `Y − 7` 의 파티션은 `Y + 39` 의 02시 파티션 잡에서 지워진다(섹션 4.2).
  - 전체 수집 전투: `Y − 7` 의 파티션은 `Y + 8` 의 02시 파티션 잡에서 지워진다(보관 14일). 정기 실행(`Y + 1` 의 09시)에서 **6일 17시간**이다.
- 앞 스텝이 되풀이해 실패하면 맨 뒤의 스텝 6(전체 수집 전투 `Y − 7`)이 돌지 못한다. 기한이 가장 짧은 날짜가 가장 늦게 읽힌다.

```bash
java -jar /app/application.jar --job.name=statsPlayerSyncJob date=2026-12-13
```

- 손으로 돌릴 때는 정기 실행(09:00 KST)과 겹치지 않게 한다. 겹쳐서 같은 태그를 함께 넣으면 한쪽 스텝이 유니크 충돌로 실패한다. 그때는 다시 돌리면 결과가 같다.
- 배치 파드는 한 번에 셋까지만 뜬다. 이 잡이 길어지면 패치 통계 잡(3시간마다 다섯이 10분 간격)과 매시의 백분위 잡과 자리를 다툰다.

### 11.6 배포와 되돌리기

표시(계획 A)와 전체 수집 전투(계획 B)는 한 릴리스로 낸다. 계획 A 만 따로 낸 판은 없다.

1. 운영 DB 에 `V261213__add_stats_player_statistics_target.sql` 을 적용한다. 옛 코드가 그대로 돈다. 워커가 그 순간 한 번 실패할 수 있다(캐시된 실행 계획). 로그를 본다. 잠금을 못 잡으면 배치 시간대를 피해 다시 시도한다.
2. `V261214a__create_collection_full_battle.sql` 도 적용한다. 차례와 확인은 [collection-full-battle.md 의 배포 차례](collection-full-battle.md#배포-차례)를 따른다.
3. core-worker 와 core-batch 를 릴리스한다(1.5.0 · 1.8.0). 전체 수집은 꺼져 있다.
4. 전체 수집은 core-worker 1.5.2 부터 운영에서 켜진다. 켜기 전에는 등록 잡의 전체 수집 스텝이 빈 테이블을 읽어 표시 없는 줄을 만들지 않는다.

- **표시를 모르는 판(core-worker 1.4.0 · core-batch 1.7.0 과 그 앞)으로는 되돌리지 않는다.** 스냅샷과 백분위 값에 표시 없는 플레이어가 있다.
- 그 뒤의 판 사이에서 앱을 배포하는 차례와 함께 되돌릴 앱은 [백분위의 배포와 되돌리기](player-percentile.md#8-배포와-되돌리기)를 따른다.
- 전체 수집만 끄는 차례는 [collection-full-battle.md 의 끄기](collection-full-battle.md#끄기)에 있다. 전체 수집을 끈 상태가 계획 A 판이다.
