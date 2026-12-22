# 수집 대상 플레이어 스냅샷 수집 운영

수집 대상 플레이어 풀(`stats_player`)의 최신 프로필을 `collection_player_snapshot` 에 받아 두는 core-worker 의 스케줄이다. 운영 프로필에서만 켜진다(`app.schedule.collection-player-snapshot-refresh`). 결정의 이유는 [결정 기록](../../docs/superdomain/adr/2026-12-11-player-snapshot-in-brawlstars-collection.md), 설계는 `docs/superpowers/specs/2026-12-03-player-percentile-design.md` 에 있다.

틱마다(`interval`) 풀의 가장 큰 ID 까지에서 ID 를 무작위로 골라 정확히 일치하는 줄을 읽고, 줄이 있는 것을 모두 후보로 둔다. 통계 대상 표시(`statistics_target`)와 상태(전투 기록을 볼 수 없음)는 가리지 않는다. 후보 가운데 스냅샷이 없는 것을 먼저 그다음 받은 시각이 이른 것부터 `player-count` 개 받는다. 같으면(배포 직후의 아직 받지 않은 것끼리 등) 후보를 섞은 차례를 따른다 — ID 차례로 풀지 않는다. 한 틱에서 점검(503)을 받으면 그 틱의 남은 후보는 보내지 않는다. 풀 테이블에는 쓰지 않는다.

**고르는 ID 의 수는 고른 ID 가운데 풀에 줄이 있던 몫을 따른다.** 줄이 없는 ID 가 늘어도 후보가 같은 수(44개)로 남게 한다.

- 고르는 ID 의 수 = `ceil(ceil(player-count × candidate-multiplier × 0.87) ÷ 비율)`. 지금 설정(5 × 10)이면 `ceil(44 ÷ 비율)` 이다.
- 비율은 고른 ID 가운데 풀에 줄이 있던 몫의 추정이다. 처음 값 0.87(2026-12-13 의 풀: 줄 1,227.8만 ÷ 가장 큰 ID 1,411.9만), 하한 0.05, 지수 평활 0.05. 파드가 뜨면 0.87 에서 다시 시작한다. 처음 값에서는 51개를, 평소 값 0.89(2026-12-22 의 풀: 줄 1,446만 ÷ 가장 큰 ID 1,630만)에서는 50개를 고른다.
- 상한은 `player-count × candidate-multiplier × 10`(지금 500), 하한은 후보 목표(44)다.
- 한 틱에 한 번만 읽고 다시 읽지 않는다. 모자라면 모자란 채 고르고, 비율이 다음 틱의 고르는 수를 늘린다.
- 후보 목표를 설정값 그대로 50개로 두는 안은 받지 않은 계정을 먼저 고르는 경쟁이 약 15% 달라져 고르지 않았다(설계 4.3).
- **표시 없는 줄도 같은 규칙으로 받는다.** 백분위의 모집단이 풀 전체다. 표시에 따라 받는 규칙이 다르면 표시가 켜진 계정이 백분위의 창에 몰려 등록 시기 가중으로도 풀리지 않는다([결정 기록](../../docs/superdomain/adr/2026-12-22-percentile-whole-pool-weighted-by-registration.md)). 표시의 뜻은 [통계 대상 표시](stats-battle-data-strategy.md#11-수집-대상-플레이어와-통계-대상-표시)에 있다.

## 1. 요약 로그

`summary-interval`(5분)마다 `[플레이어 스냅샷 수집] 요약` 한 줄을 남기고 센 값을 0 으로 되돌린다. 센 것이 없으면 남기지 않는다.

| 키 | 뜻 | 평소 |
|---|---|---|
| `fetched` | 프로필을 받아 쓴 수 | 5분에 약 750(파드당 초당 2.5회) |
| `notFound` | 공식 API 가 없는 태그(404)로 답해 그것을 쓴 수. 처음 받는 태그면 프로필 값 없이 결과와 받은 시각만 넣고, 이미 줄이 있던 태그는 앞서 받은 프로필과 브롤러 묶음을 남긴 채 결과와 받은 시각만 바꾼다. 이 쓰기도 `inserted` / `updated` / `rewrittenWithin7Days` 에 든다 | 적다 |
| `underMaintenance` | 점검(503)으로 받지 못한 수. 받으면 그 틱의 아직 보내지 않은 후보는 보내지도 세지도 않는다 | 0 |
| `failed` | 그 밖의 실패(통신, 키 거부, 응답을 해석하지 못함). 뒤에 다시 뽑히면 다시 받는다 | 0 에 가깝다 |
| `writeFailed` | 받기는 됐으나(404 포함) 쓰기에서 실패한 수. `failed` 와 따로 센다. 실패의 합은 `failed + writeFailed` 다 | 0 |
| `inserted` / `updated` | 스냅샷 줄을 새로 넣은 수 / 고쳐 쓴 수. `fetched + notFound = inserted + updated` 다 | 처음엔 `inserted` 가 크고 시간이 지나며 `updated` 로 넘어간다 |
| `rewrittenWithin7Days` | 고쳐 쓸 때 그 줄의 앞선 받은 시각이 7일 안이던 수 | 0 에 가깝다 |
| `candidateIds` | 고른 ID 의 수(한 틱 안의 중복은 뺀다). 풀에 줄이 없는 ID 도 든다 | 파드가 뜬 직후 5분에 약 7,650(51 × 150틱), 비율이 0.89 로 가면 약 7,500 |
| `candidates` / `unfetchedCandidates` | 그 가운데 풀에 줄이 있던 수(후보) / 후보 가운데 스냅샷이 없던 수 | `candidates ÷ candidateIds` 가 0.89 안팎(2026-12-22 의 풀) |
| `unfetchedShare` | `unfetchedCandidates ÷ candidates`. 풀에서 아직 받지 않은 계정의 몫의 어림. 후보가 없으면 `-` | 배포 직후 1 에 가깝고 한 달쯤에 걸쳐 내려간다. 신규 등록이 이어지는 동안 0 이 되지는 않는다(2절) |
| `skippedTicks` | 앞 틱의 일이 안 끝나 넘긴 틱 수 | 0 에 가깝다 |
| `maintenanceTicks` | API 점검 중이라 멈춘 틱 수 | 0 |

- `skippedTicks` 가 이어지면 받기가 느려진 것이다(제한기 대기, read-timeout). 전투 수집의 저장 수가 줄었는지 함께 본다.
  - 스케줄 스레드가 막혀도 오른다. 틱은 전투 수집과 한 스레드를 쓰고 `fixedRate` 라, 스레드가 2초 넘게 막혔다 풀리면 밀린 틱이 연달아 불려 첫 틱 말고는 넘겨진 것으로 세어진다. 받는 양은 줄지 않으므로 `fetched` 가 평소대로면 받기가 느려진 것이 아니다.
- `rewrittenWithin7Days` 가 늘면 한 바퀴가 7일보다 짧아진 것으로 본다(3절). 무작위로 고르므로 한 바퀴가 길어도 몇은 나온다.
- 모든 로그는 `[플레이어 스냅샷 수집]` 으로 시작한다.
  - warn: 계정마다의 받기 실패(`받기 실패 tag=…`)와 쓰기 실패(`쓰기 실패 tag=…`), 스케줄러가 틱을 넘기지 못한 것, 요약을 남기지 못한 것. API 장애는 여기에 보이므로 error 만 걸러 보면 놓친다.
  - error: 서비스가 잡은 뜻밖의 예외뿐이다 — 틱 처리 실패(점검 확인이나 후보 읽기가 던짐)와 `새로 받기 실패 tag=…`(새로 받기가 결과 대신 예외를 던짐).
  - 로그 없음: 앞 틱이 안 끝나 넘긴 틱과 점검 중이라 멈춘 틱은 틱마다 남기지 않는다. 요약의 `skippedTicks` · `maintenanceTicks` 로만 보인다.

## 2. 풀이 얼마나 찼는지

아래는 사람이 직접 돌리는 읽기 전용 SQL 이다. 스냅샷 테이블이 크므로 줄 수를 세는 것 말고 전체를 훑는 조회는 피한다.

```sql
-- 풀 대비 스냅샷의 몫
select (select count(*) from collection_player_snapshot)::numeric
       / (select count(*) from stats_player) as filled_share;

-- 받은 시각의 분포(가장 오래된 것, 가장 최근 것)
select min(received_at), max(received_at) from collection_player_snapshot;
```

한 바퀴의 길이(일) = 풀의 줄 수 ÷ (파드당 초당 수 × 파드 수) ÷ 86400. 풀 약 1,446만(2026-12-22), 파드당 초당 2.5회, 파드 2개면 약 33.5일이다. 풀이 자라면 길어진다(2026-12-22 에 하루 약 32만씩 는다). 새로 등록된 줄을 먼저 받으므로 이미 받은 줄을 다시 받기까지는 이보다 길다.

후보는 풀의 가장 큰 ID 까지에서 고르고 풀에 없는 ID 는 버린다. 2026-12-22 에 줄 수 ÷ 가장 큰 ID 가 0.89 다. 요약 로그의 `candidates ÷ candidateIds` 가 같은 값이다(고른 ID 가운데 풀에 줄이 있던 몫).

무작위로 고르므로 풀이 자라지 않으면 한 바퀴만큼 받았을 때 풀의 약 94% 가 찬다. 하루 32만씩 자라면 다 차지 않는다. 2027-03-01 에 표시된 플레이어의 92% 를 받은 상태다(둘 다 모의 실험, 운영 값이 아니다).

## 3. 속도나 파드 수를 바꾸기 전에

전체 속도는 파드당 속도(`player-count ÷ interval`) × 파드 수다. 바꾸기 전에 위 식으로 한 바퀴의 길이를 먼저 낸다.

- 한 바퀴가 7일보다 짧아지면 7일 창에 풀 전체가 든다. 백분위가 "최근에 받은 표본으로 추정한 풀에서의 위치"에서 "풀 전체의 최신 값 사이의 위치"로 바뀐다. 풀 1,446만에서 합계 초당 약 24회부터다. 바꾸기 전에 사용자가 정한다.
- 속도를 줄이거나 신규 등록이 하루 호출 수(지금 43.2만)에 가까워지면 옛 계정을 받지 못해 백분위의 가중이 무너진다. [표본이 적은 층의 경고](player-percentile.md#13-표본이-적은-층의-경고)를 본다.
- 속도를 올리면 DB 연결(파드당 5개, `concurrency` 2 가 이 가운데 쓴다)과 공용 제한기(파드당 초당 30회)를 갱신·전투 수집과 나눠 쓴다. 바꾼 뒤 `skippedTicks` 와 수집 전투 저장 수를 본다.
- `candidate-multiplier` 를 올리면 풀이 더 빨리 찬다(10 에서 20 으로 올려도 며칠 차이다). 후보 목표와 고르는 ID 의 상한이 함께 오른다.

## 4. 브롤러 묶음 형식을 바꿀 때

`brawlers` 열은 JSON(jsonb)이고, 읽는 쪽(core-batch)은 모르는 필드를 무시한다.

- 필드를 더하는 배포는 워커와 배치의 순서를 가리지 않는다. 옛 줄에는 그 필드가 없고 다음 바퀴에 채워진다.
- 필드의 뜻을 바꾸거나 지우는 배포는 읽는 쪽(core-batch)을 워커보다 먼저 올린다.
- 크기: 설계의 어림 줄당 4.2~5.9KB 는 본체 · 줄 밖 저장(TOAST) · 인덱스를 모두 합친 크기를 줄 수로 나눈 값이다. 그 값과 견주는 것은 아래 첫 문장이다. 크게 벗어나면 저장 예산(300GB)을 다시 본다. 묶음 한 열의 크기는 둘째 문장으로 따로 본다(표본 1% 만 읽는다).

```sql
-- 줄당 크기(본체 + 줄 밖 + 인덱스). 줄 수는 통계의 어림이다
select pg_size_pretty(pg_total_relation_size('collection_player_snapshot')) as total_size,
       pg_total_relation_size('collection_player_snapshot')
           / nullif((select reltuples::bigint from pg_class where relname = 'collection_player_snapshot'), 0) as bytes_per_row;

-- 브롤러 묶음 한 열의 크기(표본)
select avg(pg_column_size(brawlers)) as avg_brawlers_bytes
from collection_player_snapshot tablesample system (1)
where brawlers is not null;
```

## 5. 배포와 되돌리기

운영은 스키마를 자동으로 만들지 않는다(`ddl-auto: none`, Flyway 없음).

1. 운영 DB 에 `V261211__create_collection_player_snapshot.sql` 을 적용한다.
2. 테이블과 받은 시각의 인덱스가 생겼는지 본다(`select indexname from pg_indexes where tablename = 'collection_player_snapshot'`).
3. 그 뒤에 core-worker 를 배포한다.

- 테이블보다 워커가 먼저 뜨면 틱마다 `틱 처리 실패`(error)가 2초마다 남는다. 전투 수집 · 갱신은 다른 실행기라 늦어지지 않고, 테이블을 만들면 다음 틱부터 저절로 돈다.
- 끄기: 설정 `app.schedule.collection-player-snapshot-refresh.enabled` 를 `false` 로 둔다(배포 값의 환경 변수 `APP_SCHEDULE_COLLECTIONPLAYERSNAPSHOTREFRESH_ENABLED=false`).
- 테이블을 지우면 받아 둔 스냅샷이 모두 사라지고, 다시 채우는 데 한 바퀴(약 한 달)가 든다.
- 풀에 표시 열이 있어야 돈다. 그 열의 마이그레이션은 [통계 대상 표시의 배포](stats-battle-data-strategy.md#116-배포와-되돌리기)에 있다.
- 앱의 배포 차례와 함께 되돌릴 앱은 [백분위의 배포와 되돌리기](player-percentile.md#8-배포와-되돌리기)를 따른다.
