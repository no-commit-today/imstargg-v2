# 수집 대상 플레이어 스냅샷 수집 운영

수집 대상 플레이어(`stats_player`)의 최신 프로필을 `collection_player_snapshot` 에 받아 두는 core-worker 의 스케줄이다. 운영 프로필에서만 켜진다(`app.schedule.collection-player-snapshot-refresh`). 결정의 이유는 [결정 기록](../../docs/superdomain/adr/2026-12-11-player-snapshot-in-brawlstars-collection.md), 설계는 `docs/superpowers/specs/2026-12-03-player-percentile-design.md` 에 있다.

틱마다(`interval`) 풀에서 무작위로 후보를 `player-count × candidate-multiplier` 개 뽑아, 스냅샷이 없는 것을 먼저 그다음 받은 시각이 이른 것부터 `player-count` 개 받는다. 같으면(배포 직후의 아직 받지 않은 것끼리 등) 후보를 섞은 차례를 따른다 — ID 차례로 풀지 않는다. 한 틱에서 점검(503)을 받으면 그 틱의 남은 후보는 보내지 않는다. 풀 테이블에는 쓰지 않는다.

## 1. 요약 로그

`summary-interval`(5분)마다 `[플레이어 스냅샷 수집] 요약` 한 줄을 남기고 센 값을 0 으로 되돌린다. 센 것이 없으면 남기지 않는다.

| 키 | 뜻 | 평소 |
|---|---|---|
| `fetched` | 프로필을 받아 쓴 수 | 5분에 약 750(파드당 초당 2.5회) |
| `notFound` | 공식 API 가 없는 태그(404)로 답한 수. 프로필 값 없이 결과와 받은 시각만 적는다. 이 쓰기도 `inserted` / `updated` / `rewrittenWithin7Days` 에 든다 | 적다 |
| `underMaintenance` | 점검(503)으로 받지 못한 수. 받으면 그 틱의 아직 보내지 않은 후보는 보내지도 세지도 않는다 | 0 |
| `failed` | 그 밖의 실패(통신, 키 거부, 응답을 해석하지 못함). 뒤에 다시 뽑히면 다시 받는다 | 0 에 가깝다 |
| `writeFailed` | 받기는 됐으나(404 포함) 쓰기에서 실패한 수. `failed` 와 따로 센다. 실패의 합은 `failed + writeFailed` 다 | 0 |
| `inserted` / `updated` | 스냅샷 줄을 새로 넣은 수 / 고쳐 쓴 수. `fetched + notFound = inserted + updated` 다 | 처음엔 `inserted` 가 크고 시간이 지나며 `updated` 로 넘어간다 |
| `rewrittenWithin7Days` | 고쳐 쓸 때 그 줄의 앞선 받은 시각이 7일 안이던 수 | 0 에 가깝다 |
| `candidates` / `unfetchedCandidates` | 뽑은 후보 수 / 그 가운데 스냅샷이 없던 수 | |
| `unfetchedShare` | `unfetchedCandidates ÷ candidates`. 풀에서 아직 받지 않은 계정의 몫의 어림. 후보가 없으면 `-` | 배포 직후 1 에 가깝고 한 달쯤에 걸쳐 0 으로 간다 |
| `skippedTicks` | 앞 틱의 일이 안 끝나 넘긴 틱 수 | 0 에 가깝다 |
| `maintenanceTicks` | API 점검 중이라 멈춘 틱 수 | 0 |

- `skippedTicks` 가 이어지면 받기가 느려진 것이다(제한기 대기, read-timeout). 전투 수집의 저장 수가 줄었는지 함께 본다.
- `rewrittenWithin7Days` 가 늘면 한 바퀴가 7일보다 짧아진 것이다(3절).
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

한 바퀴의 길이(일) = 풀의 줄 수 ÷ (파드당 초당 수 × 파드 수) ÷ 86400. 풀 약 1,099만, 파드당 초당 2.5회, 파드 2개면 약 25일이다. 풀이 자라면 길어진다.

무작위로 고르므로 한 바퀴만큼 받았을 때 풀의 약 94%, 약 30일에 99% 가 찬다(모의 실험, 운영 값이 아니다).

## 3. 속도나 파드 수를 바꾸기 전에

전체 속도는 파드당 속도(`player-count ÷ interval`) × 파드 수다. 바꾸기 전에 위 식으로 한 바퀴의 길이를 먼저 낸다.

- 한 바퀴가 7일보다 짧아지면 7일 창에 풀 전체가 든다. 백분위의 뜻이 "최근에 받은 계정들 사이의 위치"에서 "아는 모든 계정의 최신 값 사이의 위치"로 바뀐다. 풀 1,099만에서 합계 초당 약 18회부터다. 바꾸기 전에 사용자가 정한다.
- 속도를 올리면 DB 연결(파드당 5개, `concurrency` 2 가 이 가운데 쓴다)과 공용 제한기(파드당 초당 30회)를 갱신·전투 수집과 나눠 쓴다. 바꾼 뒤 `skippedTicks` 와 수집 전투 저장 수를 본다.
- `candidate-multiplier` 를 올리면 풀이 더 빨리 찬다(10 에서 20 으로 올려도 며칠 차이다).

## 4. 브롤러 묶음 형식을 바꿀 때

`brawlers` 열은 JSON(jsonb)이고, 읽는 쪽(core-batch)은 모르는 필드를 무시한다.

- 필드를 더하는 배포는 워커와 배치의 순서를 가리지 않는다. 옛 줄에는 그 필드가 없고 다음 바퀴에 채워진다.
- 필드의 뜻을 바꾸거나 지우는 배포는 읽는 쪽(core-batch)을 워커보다 먼저 올린다.
- 묶음의 크기:

```sql
select avg(pg_column_size(brawlers)) as avg_bytes
from collection_player_snapshot
where brawlers is not null;
```

설계의 어림은 줄당 4.2~5.9KB(압축된 크기)다. 크게 벗어나면 저장 예산(300GB)을 다시 본다.
