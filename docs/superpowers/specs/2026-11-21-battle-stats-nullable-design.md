# 전투 stats·밴의 빈 값을 NULL 로 바꾸는 설계

- 작성일: 2026-11-21
- 대상: `infrastructure/db-core`, `core/core-worker`, `core/core-batch`
- 상태: 사용자 결정 반영 (2026-11-21)
- 바꾸는 설계: [전투 stats·밴된 브롤러 저장 설계](2026-11-19-battle-stats-design.md)의 2.1-1, 3.3, 5장의 기본값, 6장 2·6번, 9장 첫 항목
- 기준: 브랜치 `claude/battle-stats-nullable`(origin/develop `7450a4ef`), 운영 DB 조회(2026-11-21), 로컬 PostgreSQL 18.3 측정(2026-11-20~21)

## 1. 배경

2026-11-19 에는 응답에 없는 값을 숫자 0, 문자열 `''` 로 저장하기로 했다(옛 설계 2.1-1). stats 다섯 숫자는 0 이 실제 값이라(운영 처치 0 비율 16.1%) 한 행만 봐서는 "0" 과 "오지 않음" 을 가르지 못하고, 읽는 쪽이 전투 단위 규칙과 저장 시작 시각으로 추론해야 했다.

같은 사실을 NULL 로 저장해도 비용은 늘지 않는다(로컬 측정, 운영 행 크기와 1% 안팎으로 맞춘 데이터).

| 분모 | 기본값 | 묶음째 NULL |
|---|---|---|
| 결과형 전투당 저장(헤더 포함) | 1,612B | 1,584B (−1.8%) |
| 순위형 전투당 저장(헤더 포함) | 2,366B | 2,022B (−14.6%) |
| 전투 25건 한 트랜잭션 쓰기 | 9.01ms | 8.73ms (잡음 범위) |

별도 테이블(팀원 행과 1:0..1 인 자식 테이블)도 견줬으나 고르지 않았다. 묶음 불변식과 "세 테이블 같은 기준" 은 같은 행 NULL 로도 얻고, 결과형 전투당 저장이 +52%, 쓰기 WAL 이 +69% 다.

## 2. 결정 (사용자, 2026-11-21)

| # | 결정 |
|---|---|
| 1 | 세 묶음(`stats`, `stats.modeStat`, `bannedBrawler`)이 응답에 없으면 그 묶음의 컬럼을 모두 NULL 로 저장한다. 세 테이블(`battle_team_player`, `stats_result_battle_team_player`, `stats_rank_battle_team_player`)에 같게 적용한다. |
| 2 | 묶음은 도메인 객체로 따로 묶는다. JPA 에서도 임베디드를 쓴다. 임베디드 객체는 nullable 이고 객체의 필드는 non-null 이다. 실제 컬럼은 nullable 이다. |
| 3 | DB 의 CHECK 제약은 쓰지 않는다. 묶음이 모두 null 이거나 모두 값이 있음은 애플리케이션이 안다. |
| 4 | 이미 저장한 기본값은 마이그레이션으로 NULL 로 바꾼다. 전적은 stats 를 저장하기 시작한 때를 기준으로 그 전 행을 NULL 로 바꾼다. |

## 3. 저장 모양

- 묶음의 관계: `stats` 가 없으면 `modeStat` 도 없다. `stats` 가 있어도 `modeStat` 은 없을 수 있다. 밴은 `stats` 와 따로다.
- 묶음 안의 값은 지금처럼 응답 DTO 를 따른다. DTO 의 숫자는 빠지면 0 이고, 밴이 있는데 `bannedBrawler.name` 이 null 이면 `''` 로 둔다.
- 응답의 빈 밴 객체(id 0)와 유형이 없는 `modeStat` 은 그 묶음이 없는 것으로 본다. 4장의 규칙 3·4 와 같은 기준이다.
- `"stats": {}` 처럼 다섯 숫자가 모두 빠진 stats 는 다섯 값 0 인 묶음이 된다. 가를 방법이 없다.
- 위 세 경우는 표본과 운영에서 관측된 적이 없다.
- 아홉 컬럼의 이름과 타입은 그대로이고 `not null` 과 기본값만 뺀다.
- 애플리케이션이 묶음을 아는 곳(결정 3):
  - 쓰기: worker 도메인부터 묶음이 nullable 객체 하나라 일부만 비는 값을 만들 수 없다.
  - 통계 원본 읽기(JDBC): 묶음의 컬럼이 일부만 NULL 이면 실패한다.
  - 전적 읽기(JPA): 묶음의 컬럼이 모두 NULL 이면 Hibernate 가 임베디드를 null 로 읽는다.
- 옛 JSON 문서에서 온 통계 전투(45일 전환 동안)는 묶음이 null 이다. 문서에는 그 값이 없다.

## 4. 기존 값 바꾸기

`V261121b` 가 적용 순서대로 다음을 한다. 여러 번 실행해도 같다.

1. **전적만, 저장 시작 전 행:** `created_at < 2026-11-20 13:09:00+09` 인 행의 아홉 값을 NULL 로 바꾼다.
   - 이 시각은 core-worker 1.2.0 이 아홉 값을 쓰기 시작한 때다. 통계 원본 헤더에서 옛 모양의 마지막 행이 13:08:53, 새 모양의 첫 행이 13:09:18 KST 였다.
   - 운영 전적은 2026-11-16 22:20 부터 2026-11-20 16:21 KST 사이에 만든 행이 없어, 이 구간 안의 어느 시각을 기준으로 해도 결과가 같다(2026-11-21 조회에서 20,547행이 앞, 400행이 뒤).
2. **세 테이블, stats 가 오지 않은 전투:** 한 전투의 팀원이 모두 다섯 값 0 이고 modeStat 유형이 `''` 이면 그 전투의 stats·modeStat 일곱 컬럼을 NULL 로 바꾼다.
   - 운영 결과형 379,787전투와 API 표본 31,702전투에서 이 규칙이 어긋난 전투는 0건이다(관측된 상관이고 API 규칙은 아니다).
3. **세 테이블, modeStat 유형 `''`:** 유형과 값을 NULL 로 바꾼다. 운영에서 유형 없이 값만 있는 행은 0 이다.
4. **세 테이블, 밴 id 0:** id 와 이름을 NULL 로 바꾼다. 운영 밴 id 의 최솟값은 16,000,000 이고 id 0 인데 이름이 있는 행은 0 이다.

문장 하나가 statement_timeout 30초를 넘지 않도록 통계 원본은 전투 날짜로 나누고, 결과형은 헤더 id 를 4 로 나눈 나머지로도 나눴다. 로컬(결과형 360만 행 파티션)에서 가장 긴 문장이 3.9초였다. 날짜는 적용 당시 있던 팀원 파티션(2026-11-13~27)이고, 그 밖의 날짜는 테이블마다 마지막 두 문장이 맡는다.

로컬 확인(2026-11-21, 운영과 같은 파티션 모양):
- 기본값으로 실은 결과형 360만 행·순위형 60.8만 행이, 바꾼 뒤 같은 데이터를 처음부터 NULL 로 실은 테이블과 행 단위로 같았다.
- 남은 표시값(`''`, id 0)과 일부만 NULL 인 묶음이 세 테이블 모두 0 이었다.
- 두 번째 적용은 122문장 모두 0행이었다. 아래 7장의 되돌리기 SQL 은 원래 값으로 바이트까지 돌려놓았다.

## 5. 마이그레이션과 배포 순서

| 순서 | 할 일 | 까닭 |
|---|---|---|
| 1 | `V261121a` 적용: 세 테이블 아홉 컬럼의 not null·기본값을 뺀다. 메타데이터만 바꾼다. | 옛 앱(1.2.0)은 아홉 컬럼에 값을 늘 적어 넣으므로 영향이 없다. |
| 2 | core-api, core-batch 배포 | 1.2.0 의 배치는 NULL 문자열을 non-null 인자로 받아 실패하고(바이트코드로 확인), 1.2.0 의 core-api 는 일부만 NULL 인 임베디드에서 실패할 수 있다(추정). NULL 이 생기기 전에 읽는 쪽을 먼저 올린다. |
| 3 | core-worker 배포 | 이때부터 새 행에 NULL 을 쓴다. |
| 4 | `V261121b` 적용 | 옛 worker 가 기본값을 더 쓰지 않게 된 뒤에 기존 행을 바꾼다. |
| 5 | 아래 확인 쿼리 | |

- 2와 4 사이에 새 배치는 기본값이 든 행을 "값이 있는 묶음" 으로 읽는다. 지금 stats·밴을 쓰는 집계가 없어 결과는 바뀌지 않는다.
- `V261121a` 는 V261119f 와 같은 방법(lock_timeout 3s, 문장 단위, 02:00 KST 파티션 잡과 패치 통계 잡 피하기)으로 적용한다. `V261121b` 는 행 락만 잡으므로 한 트랜잭션으로 적용해도 된다.
- `V261121b` 의 날짜 문장은 2026-11-13~27 이다. 그 뒤에 적용하면 같은 꼴의 날짜 문장을 늘린다. 범위 밖 날짜를 맡는 마지막 두 문장은 날짜를 나누지 않아, 큰 파티션이 여럿 들어가면 30초를 넘을 수 있다.

적용 직전 확인 쿼리(세 테이블에 같게, 모두 0 이어야 한다). 규칙 3·4 는 유형과 값, id 와 이름을 함께 지우므로, 0 이 아니면 적용하지 않고 그 행을 먼저 본다. 2026-11-20 의 운영 조회에서는 0 이었다.

```sql
select count(*) filter (where stats_mode_stat_type = '' and stats_mode_stat_value <> 0)  as type_empty_value_nonzero,
       count(*) filter (where banned_brawler_brawlstars_id = 0 and banned_brawler_name <> '') as ban_id0_with_name
from stats_result_battle_team_player
where battle_date = :날짜;
```

적용 뒤 확인 쿼리(세 테이블에 같게, 모두 0 이어야 한다):

```sql
select count(*) filter (where stats_mode_stat_type = '')                                   as type_empty,
       count(*) filter (where banned_brawler_brawlstars_id = 0)                            as ban_id0,
       count(*) filter (where num_nulls(stats_kills, stats_deaths, stats_damage_dealt,
                                        stats_healing, stats_damage_taken) not in (0, 5)) as stats_partial,
       count(*) filter (where num_nulls(stats_mode_stat_type, stats_mode_stat_value) not in (0, 2)) as mode_stat_partial,
       count(*) filter (where stats_kills is null and stats_mode_stat_type is not null)   as mode_stat_without_stats,
       count(*) filter (where num_nulls(banned_brawler_brawlstars_id, banned_brawler_name) not in (0, 2)) as ban_partial
from stats_result_battle_team_player
where battle_date = :날짜;
```

## 6. 비용과 부작용

- `V261121b` 는 결과형 팀원 행의 약 55% 를 다시 쓴다(밴이 없는 행과 modeStat 이 없는 행). 2026-11-21 운영 기준 결과형 팀원은 약 600만 행이다. 다시 쓴 파티션은 파티션이 지워질 때(45일)까지 힙과 인덱스가 커진 채로 남는다(로컬 200만 행 갱신에서 힙 +57%, 인덱스 +100%).
- 정상 상태의 저장은 1장의 표대로 줄어든다.

## 7. 롤백

core-worker 를 새 버전으로 올린 뒤에는 NULL 행이 생긴다. core-batch·core-api 를 1.2.0 으로 되돌리려면:

1. core-worker 를 1.2.0 으로 되돌린다. 기본값을 다시 쓰고 NULL 은 더 생기지 않는다.
2. 아래 SQL 로 NULL 을 기본값으로 되돌린다. 통계 원본은 `V261121b` 처럼 전투 날짜마다(결과형은 `stats_result_battle_id % 4` 로도) 나눠 실행한다.
3. core-batch·core-api 를 1.2.0 으로 되돌린다.

`V261121a` 는 되돌리지 않아도 된다. 1.2.0 은 아홉 컬럼에 값을 늘 적어 넣는다.

```sql
update stats_result_battle_team_player
set stats_kills = coalesce(stats_kills, 0), stats_deaths = coalesce(stats_deaths, 0),
    stats_damage_dealt = coalesce(stats_damage_dealt, 0), stats_healing = coalesce(stats_healing, 0),
    stats_damage_taken = coalesce(stats_damage_taken, 0), stats_mode_stat_type = coalesce(stats_mode_stat_type, ''),
    stats_mode_stat_value = coalesce(stats_mode_stat_value, 0),
    banned_brawler_brawlstars_id = coalesce(banned_brawler_brawlstars_id, 0), banned_brawler_name = coalesce(banned_brawler_name, '')
where battle_date = :날짜 and stats_result_battle_id % 4 = :k
  and (stats_kills is null or stats_mode_stat_type is null or banned_brawler_brawlstars_id is null);
```

`stats_rank_battle_team_player` 는 날짜마다, `battle_team_player` 는 한 번에 같은 꼴로 실행한다.

## 8. 옛 설계에서 바뀌는 것

- 2.1-1: 이 설계의 2장으로 바뀐다.
- 3.3: 한 행만 봐서도 "값 없음" 이 갈린다.
- 5장: 아홉 컬럼은 nullable 이고 기본값이 없다.
- 6장 2번(worker 도메인)과 6번(문서에서 온 전투): 기본값 대신 null 이다.
- 9장 첫 항목(stats 없는 전투를 전투째로 빼는 규칙): 필요 없다. 새 통계는 NULL 을 건너뛴다. 이 규칙은 기존 행을 바꿀 때 한 번만 쓴다(4장 2번).
