# 플레이어 백분위 — 한 실행의 비용 측정

시간마다 도는 백분위 잡의 한 실행(옮기기 → 읽기 · 세기 → 요약 → 세대 쓰기 · 앞 세대 정리)을 운영 풀 크기의 합성 자료로 잰 값이다. 설계 `docs/superpowers/specs/2026-12-03-player-percentile-design.md` 4장의 "먼저 잴 것"이고, 계획의 Task 5(관문)다. 세대 · 분포 · 요약 로그(Task 6~9)를 만들기 전에 잰다.

## 1. 요약

2026-12-12 에 값 테이블 11,897,197줄(운영 풀의 줄 수)을 한 바퀴 넘게 고쳐 쓰고 자동 정리가 돈 뒤 쟀다.

- **한 실행은 5분을 넘지 않았다.** 옮기기에서 세대 쓰기 · 정리 · 요약까지 289.3초(4분 49초)다. 다만 여유가 11초(4%)뿐이다. 94% 가 읽기 · 세기(271초)다. 7일 창의 330만 줄을 받은 시각 차례로 읽으며 줄마다 쪽 하나를 무작위로 읽었다(330만 쪽, 약 25GiB). 3.4 의 견줌으로 보면 그 가운데 읽는 차례와 상관없는 몫(풀기 · 세기 · GC)이 많아야 약 140초, 차례에 따른 읽기가 약 114초 이상이다. 운영의 디스크가 이 기계보다 느리면 뒤의 몫이, 노드의 코어가 느리면 앞의 몫이 늘어 넘을 수 있다. 측정 직전의 자동 정리가 운영 체제 캐시를 데워 이 값은 낙관적일 수 있다(5절).
- **힙은 모자라지 않았다.** OutOfMemoryError 가 없었다. GC 시간은 실행의 3.5%(10.2초)다. 다만 옮기기 동안은 빠듯한 편이다. 늙은 세대(SerialGC · `NewRatio` 2 라 358MB, 341MiB)를 거둔 뒤에도 230MB(약 64%)가 남았고, 1.8만 줄을 옮기는 동안 늙은 세대까지 17번 거뒀다(3.3).
- 개발 기계(Apple M4 Pro)의 한 코어는 운영 노드의 한 코어보다 빠를 수 있다. 운영 배치 파드는 CPU 요청이 200m 이라 노드가 바쁘면 한 코어를 다 받지 못한다.
- 잰 7일 창은 3,304,657줄이다(풀의 28%, 계획의 비율을 그대로 둔 값). 운영의 7일 창은 순회의 속도로 정해져 풀의 크기와 상관없이 약 302만 줄(시간당 1.8만 × 168)이다. 읽기 · 세기의 시간이 줄 수에 비례한다고 보면 운영 창에서는 약 248초, 한 실행은 약 266초다(계산값. 잰 것이 아니다). 운영의 옮기기는 여유(10분)만큼 약 3,000줄을 더 읽어 건너뛰므로 2~3초가 더 든다(계산값).
- 창에 풀 전체가 들면(한 바퀴가 7일보다 짧아지면) 한 실행이 21분이다(3.2).
- 같은 창을 ID 차례로 읽으면(받은 시각은 조건으로만) 읽기 · 세기가 254초에서 140초로 줄었다. 다만 합성 자료의 물리 차례가 ID 와 상관이 있어(0.53) 생긴 덕일 수 있고, 운영에서는 남지 않는다고 본다(3.4).
- 키셋 조회 둘 다 `Index Cond` 에 `received_at` 이 있고 `Sort` 가 없다(4절).

5분을 넘지 않았고 힙도 모자라지 않았으므로 설계 4장의 물러서는 차례(① 경쟁전만 매시간 세기, ② 랭킹 테이블에 창 안의 줄만 두기, ③ 분포를 증분으로 고치기)는 관문에 걸리지 않는다. 여유가 작다는 것과 읽는 차례의 견줌을 어떻게 볼지는 사용자가 정한다.

## 2. 잰 조건

### 2.1 때와 기계

| 항목 | 값 |
|---|---|
| 잰 때 | 2026-12-12 03:30~04:10 KST(2026-12-11 18:30~19:10 UTC). 시드 · 고쳐 쓰기 · 자동 정리는 02:08~03:29 KST |
| 기계 | Apple M4 Pro(코어 12: 성능 8 · 효율 4), 메모리 24GB, macOS 27.2.1 |
| Docker | 29.4.3. 가상 기계에 CPU 12 · 메모리 8GB. 측정 DB 의 디스크는 가상 기계의 이미지다 |
| PostgreSQL | 18.3(공식 이미지 `postgres:18.3`, 컨테이너 `percentile-measure-pg`, 포트 15432). 설정은 이미지의 기본값이다. `shared_buffers` 128MB, `effective_cache_size` 4GB, `work_mem` 4MB, `max_wal_size` 1GB, 자동 정리 켜짐(`autovacuum_vacuum_scale_factor` 0.2, `autovacuum_naptime` 60s, `autovacuum_vacuum_cost_delay` 2ms) |
| JVM | Temurin 25.0.4. `developTest` 태스크에 `-Xmx512m -XX:+UseSerialGC -XX:ActiveProcessorCount=1`(운영 core-batch 파드: 메모리 한도 2Gi 의 25%, SerialGC, CPU 한도 1000m). 테스트에서 읽은 최대 힙 518,979,584 바이트, 코어 1, GC 는 Copy + MarkSweepCompact |
| 연결 | 운영과 같게 `reWriteBatchedInserts=true`, Hibernate `jdbc.batch_size` 100 · `order_inserts` · `order_updates`(테스트 프로필에 같은 값이 있다). `socketTimeout` 600초 |

### 2.2 자료

| 테이블 | 줄 수 | 모양 |
|---|---|---|
| 값 테이블(`player_percentile_value`) | **11,897,197**(사용자가 2026-12-11 에 읽은 운영 풀의 줄 수. 계획의 1,099만 대신 이 값을 썼다) | 2% 없는 태그(값이 모두 없다), 3% 빈 계정, 나머지는 브롤러 60~109개(109종이라 계획의 110 은 109 로 둔다). 브롤러 트로피는 9% 가 0, 나머지는 난수² × 3300. 총 트로피 0~150,000. 30% 가 경쟁전 시즌 51 · 점수 0~12,000(랭크는 점수에 맞는 것), 나머지는 시즌 0 |
| 스냅샷 테이블(`collection_player_snapshot`) | 36,000(한 시간치 1.8만 × 2) | ID 는 풀 전체에서 고르게 뽑았다. 같은 ID 의 값 줄과 같은 계정이고, 브롤러 묶음은 아이템(가젯 2 · 스타 파워 2 · 하이퍼차지 1 · 기어 2 · 스킨 · 버피)까지 채웠다. 엔티티로 넣었다. 받은 시각은 기준 시각(2026-12-10 00:00 UTC)부터 200ms 간격이다 |
| 분포 대역(`player_percentile_measure_distribution`) | 앞 세대 111줄 | 총 트로피 15만 가지 값, 경쟁전 1.2만 가지, 브롤러마다 3,300 가지. 한 흐름의 정리가 지운다 |

- **값 줄은 테스트 안의 JDBC 묶음 넣기로 넣었다**(1,000줄씩 묶고 1만 줄마다 커밋). 엔티티의 `saveAll` 이 아니다. 트로피 묶음이 엔티티가 쓰는 것과 같은지 먼저 견줬다. 같은 계정을 엔티티와 JDBC 로 한 줄씩 넣어 `brawler_trophies` 가 jsonb 로 같고(`=` 와 `::text` 가 같다), `pg_column_size` 가 같고(브롤러 60개에 1,448 바이트), 나머지 값 열이 같음을 본 뒤 그 두 줄을 지웠다. 1,190만 줄에 433초가 걸렸다(스냅샷 3.6만 줄은 엔티티로 33초).
- **고쳐 쓰기**(`player-percentile-churn.sql`): 4% 씩 32번, 문장마다 따로 커밋했고 사이에 정리 명령을 넣지 않았다. 2026-12-11 17:17~18:04 UTC, 47분(문장마다 51~127초, 평균 88초). r번째 문장은 `collection_player_id % 25 = r % 25` 인 줄의 `trophies` 와 트로피 묶음(키 16000000 의 값. 그 키가 없으면 더한다)을 고치고 받은 시각을 기준 시각 − (31 − r)일에서 거슬러 하루 안의 고른 시각으로 적는다. 빈 계정의 트로피는 0 으로 둔다. 끝나면 7일 창에 마지막 일곱 번의 줄(28%)이 들고, 그 줄이 본체 전체에 흩어져 있다.

### 2.3 크기와 자동 정리

이 문서가 잰 크기의 MB · GB 는 10진(10^6 · 10^9 바이트), MiB · GiB 는 2진(2^20 · 2^30 바이트)이고, 값마다 단위로 가린다. `pg_size_pretty` 가 낸 크기는 2진이고, 힙(3절)은 10진이다. 기계 · 설정의 값과 설계 문서의 수는 그 표기 그대로다.

| 때 | 값 테이블 본체 | TOAST · FSM · VM | 인덱스(받은 시각 / 기본 키) | 죽은 줄 | 자동 정리 횟수 |
|---|---|---|---|---|---|
| 시드 직후 | 13GiB(1,199 바이트/줄) | 3.6MiB | 613MiB | 0 | 0 |
| 고쳐 쓰기 직후(18:04 UTC) | 20,954,087,424 바이트(19.5GiB, 1,761 바이트/줄) | 5.4MiB | 1,532,469,248 바이트(1.4GiB. 998MB / 534MB) | 10,223,883 | 4(모두 고쳐 쓰는 동안) |
| 잰 때(18:30 UTC) | 같다(정리는 본체를 줄이지 않는다) | 5.6MiB | 같다 | 816,217(산 줄의 6.9%. 문턱은 20% + 50) | 5 |

- **자동 정리는 실제로 돈 뒤에 쟀다.** 고쳐 쓰는 동안 네 번 돌았고, 고쳐 쓰기가 끝날 때 돌고 있던 다섯 번째가 18:28:57 UTC 에 끝났다. 그 뒤 90초 동안 새 정리가 시작되지 않고 죽은 줄이 문턱 아래임을 본 뒤 18:30:37 에 재기 시작했다. 재는 동안 VACUUM 이 돈 적은 없다(단계마다 `pg_stat_progress_vacuum` 을 읽었다).
- 스냅샷 테이블: 전체 238MB(본체 10.9MB, TOAST 225MB, 인덱스 2.3MB). 브롤러 묶음이 줄 밖(TOAST)에 놓인다.
- **한 줄의 크기**(모든 측정이 끝난 뒤 전체를 읽어 냈다):

| 테이블 | `pg_column_size(줄)` 평균 | 묶음 열의 평균 | 테이블 크기 ÷ 줄 수 |
|---|---|---|---|
| 값 테이블 | 1,141 바이트 | 트로피 묶음 1,050 바이트(JSON 글자로는 1,405 바이트. 브롤러 평균 82개. 58% 의 줄은 압축되어 본체에 남는다) | 본체 1,199 바이트(시드 직후) → 1,761 바이트(고쳐 쓰기와 정리 뒤, 47% 큼). 인덱스까지 1,890 바이트 |
| 스냅샷 테이블 | 5,601 바이트 | 브롤러 묶음 5,454 바이트(압축되어 줄 밖에 놓인다. JSON 글자로는 40,357 바이트) | 전체 6,617 바이트(본체 304 · TOAST 6,250 · 인덱스 63) |

- 설계 5장의 랭킹 테이블 어림(jsonb 로 한 줄 약 1KB, 고쳐 쓰기로 커지는 몫을 더해 10~16GB)보다 크다. 1,190만 줄에서 본체 19.5GiB 와 인덱스 1.4GiB 로 약 20.9GiB 다. 갓 넣은 때는 본체 13GiB · 인덱스 0.6GiB 였다.
- 커진 47% 는 위쪽 값으로 본다. 고쳐 쓰기가 운영의 한 달 남짓치(풀의 128%. 운영은 하루 약 43만 줄, 풀의 약 3.6%)를 47분에 몰아 해서 자동 정리가 따라가지 못했고 죽은 줄이 1,022만까지 쌓였다. 운영은 천천히 고쳐 쓰므로 죽은 줄이 정리 문턱(20%) 근처에 머문다고 보면 본체는 갓 넣은 때의 약 1.2배(약 16GiB)다(계산값). 설계 5장의 예산(합 217~272GB, 300GB 안)에는 랭킹 테이블이 10~16GB 로 들어 있어, 잰 값이면 몇 GB 가 더 든다.
- 스냅샷의 한 줄(5.6~6.6KB)은 설계의 4.2~5.9KB 의 위 끝에 가깝다. 합성 자료라 브롤러 수 · 아이템의 모양이 운영과 다르다.
- 참고: 위의 크기를 내려고 값 테이블 전체를 한 번 훑은 조회는 42.6초였다. 병렬 순차 읽기(작업자 2개, `max_parallel_workers_per_gather` 기본값)였고 JSON 을 앱으로 보내 풀지 않았다. 3.1 의 읽기(받은 시각 차례로 창의 28%, 271초)와 같은 일이 아니라 디스크를 순차로 읽는 빠르기의 눈금으로만 본다.

## 3. 잰 값

재는 차례는 3.1(한 흐름 - 7일 창) → 3.3(옮기기 둘) → 3.4(읽는 차례 견줌) → 3.2(한 흐름 - 창에 풀 전체) → 4절(실행 계획)이다. 한 흐름 두 개는 운영처럼 각자 새 JVM 에서 돌렸다(Gradle 실행 하나에 하나). 3.3 과 3.4 는 한 JVM 에서 차례로 돌렸다. 단계의 시간에는 DB 통계를 기다리는 시간(경계마다 11초)이 들지 않는다.

열의 뜻:

- **SQL**: Hibernate 의 `Statistics.prepareStatementCount`. 묶음 쓰기는 한 문장으로 센다. 세대 쓰기는 네이티브 JDBC 라 들지 않는다.
- **읽은 쪽**: `pg_stat_database.blks_read` 의 차이(8KB 쪽). 괄호 안은 그 가운데 값 테이블(본체 · 인덱스 · TOAST, `pg_statio_user_tables`)의 몫이다. PostgreSQL 버퍼 밖에서 읽은 것이고, 운영 체제의 캐시에서 왔을 수 있다.
- **버퍼 적중**: `blks_hit` 의 차이.
- **최대 힙**: 10ms 마다와 5,000줄마다 읽은 `Runtime` 의 사용 힙 가운데 가장 큰 값. 거두지 않은 쓰레기가 들어 있어 SerialGC 에서는 최대 힙(519MB) 가까이 오른다. 요약 · 분포 묶음 JSON · 세대 쓰기 단계는 앞에서 GC 를 돌린 뒤라(아래 "GC 를 돌린 뒤의 사용 힙") 최대 힙이 낮게 나온다. 운영에는 이 GC 가 없다.
- **GC**: 횟수 / 시간(괄호 안은 늙은 세대까지 거둔 수). **늙은 세대**: 그 단계에서 늙은 세대를 거둔 직후의 사용량 가운데 가장 큰 값. 살아 있는 것의 크기에 가깝다. 늙은 세대의 크기는 357,957,632 바이트(358MB, 341MiB. 최대 힙 512MiB 에서 젊은 세대 171MiB 를 뺀 것)다.

### 3.1 한 흐름 - 7일 창 (관문)

고쳐 쓰기와 자동 정리 직후의 상태에서 처음 잰 것이다. 옮기기는 가장 늦은 한 시간치 스냅샷 1.8만 줄을 모두 고쳐 썼다(그 값 줄은 고쳐 쓰기가 적은 받은 시각이라 스냅샷보다 이르다). 기준 시각은 옮긴 지점(2026-12-10 01:59:59.8 UTC)이고, 다시 세기는 그 7일 전부터 3,304,657줄을 읽었다.

| 단계 | 시간 | SQL | 읽은 쪽(값 테이블) | 버퍼 적중 | 최대 힙 | GC | 늙은 세대 |
|---|---|---|---|---|---|---|---|
| 옮기기(1.8만 줄 고쳐 쓰기) | 17.9초 | 59 | 53,509 (38,980) | 339,982 | 477MB | 86 / 3.9초 (17) | 230MB |
| 읽기 · 세기(330만 줄) | 270.9초 | 662 | 3,306,736 (3,306,385) | 171,433 | 506MB | 290 / 6.4초 (16) | 198MB |
| 요약(대역) | 0.18초 | 0 | 11 | 35 | 230MB | 0 | - |
| 분포 묶음 JSON(111줄, 5,672,071 바이트) | 0.10초 | 0 | 0 | 46 | 302MB | 0 | - |
| 세대 쓰기 · 정리(대역. 111줄 넣고 앞 세대 111줄을 ID 로 지움) | 0.20초 | 0 | 466 | 8,414 | 161MB | 0 | - |
| **합** | **289.3초(4분 49초)** | 721 | 3,360,722 | 519,910 | 506MB | 376 / 10.2초 (33) | 230MB |

- 단계 밖에서 GC 를 돌린 뒤의 사용 힙: 센 뒤 159MB, JSON 을 만든 뒤 152MB(스프링 문맥과 센 배열이 든다).
- 읽기 · 세기가 한 흐름의 94% 다. 읽은 줄 하나에 값 테이블의 쪽 하나를 읽었다(330만 줄에 330만 쪽, 약 25GiB). 창의 줄이 본체 전체에 흩어져 있어 받은 시각의 인덱스 차례로 읽으면 쪽마다 무작위로 읽는다. 읽기 · 세기의 시간으로 나누면 초당 약 1.2만 쪽(약 95MiB/s)이다. 다만 이 시간이 모두 읽기는 아니다. 3.4 로 보면 읽는 차례와 상관없는 몫(풀기 · 세기 · GC)이 많아야 약 140초, 차례에 따른 읽기가 약 114초 이상이다.
- 세대 한 벌의 분포 묶음은 JSON 으로 5.7MB, 값 가짓수의 합은 521,431 이다. 분모는 총 트로피 3,139,374, 경쟁전(시즌 51, 창 24시간) 129,178, 브롤러는 2,446,215~3,135,561 이다.

### 3.2 한 흐름 - 창에 풀 전체

읽는 쪽만 풀 전체(`reader.read(EPOCH)`)이고 세는 창은 7일 그대로다. 한 바퀴가 7일보다 짧아져 창에 풀 전체가 드는 때의 읽기다.

| 단계 | 시간 | SQL | 읽은 쪽(값 테이블) | 버퍼 적중 | 최대 힙 | GC | 늙은 세대 |
|---|---|---|---|---|---|---|---|
| 옮기기(1.8만 줄 고쳐 쓰기) | 13.5초 | 59 | 59,376 (44,712) | 379,280 | 478MB | 86 / 3.9초 (17) | 231MB |
| 읽기 · 세기(11,897,197줄) | 1,243.5초 | 2,381 | 12,589,701 (12,588,655) | 813,686 | 506MB | 1,087 / 21.4초 (47) | 170MB |
| 요약(대역) | 0.15초 | 0 | 16 | 103 | 172MB | 0 | - |
| 분포 묶음 JSON(111줄) | 0.11초 | 0 | 0 | 46 | 230MB | 1 / 0.02초 | - |
| 세대 쓰기 · 정리(대역) | 0.21초 | 0 | 802 | 8,299 | 116MB | 0 | - |
| **합** | **1,257.4초(20분 57초)** | 2,440 | 12,649,895 | 1,201,414 | 506MB | 1,174 / 25.4초 | 231MB |

- GC 를 돌린 뒤의 사용 힙: 센 뒤 102MB, JSON 뒤 107MB. 세는 배열은 읽는 줄 수에 따라 커지지 않는다.

### 3.3 옮기기만

앞 측정(3.1)이 옮긴 1.8만 줄을 준비에서 되돌린 뒤 잰다. 되돌리는 문장이 그 쪽을 캐시에 올린다.

| 측정 | 시간 | SQL | 읽은 쪽(값 테이블) | 버퍼 적중 | 최대 힙 | GC | 늙은 세대 |
|---|---|---|---|---|---|---|---|
| 1.8만 줄 - 모두 고쳐 쓰기(받은 시각을 하루 앞으로 되돌려 둠) | 13.2초 | 59 | 56,189 (40,250) | 356,319 | 486MB | 86 / 3.9초 (17) | 233MB |
| 1.8만 줄 - 모두 넣기(그 ID 의 값 줄을 지워 둠) | 12.2초 | 59 | 55,844 (41,321) | 245,141 | 480MB | 79 / 3.8초 (18) | 230MB |

- SQL 59 는 쪽(1,000줄) 18개마다 셋(스냅샷 읽기 · 값 줄 읽기(`findAllById`) · 묶음 쓰기)과, 빈 마지막 쪽 · 지점의 읽기와 쓰기다.
- 옮기기는 1.8만 줄에 12~18초이고 그 가운데 GC 가 약 3.9초다. 쪽마다 브롤러 묶음(아이템까지)이 든 스냅샷 엔티티 1,000개를 풀어, 젊은 세대에서 살아남은 것이 늙은 세대로 넘어가 늙은 세대까지 17번 거뒀다. 거둔 뒤에도 약 230MB(스프링 문맥 포함)가 남아 늙은 세대(358MB)의 약 64% 다. 모자라지는 않았지만 한 흐름에서 힙이 가장 빠듯한 단계다. 쪽의 크기(`sync-page-size` 1,000)를 키우면 이 몫이 는다.

### 3.4 읽는 차례 견줌 - ID 키셋에 받은 시각 조건

같은 7일 창(3,304,657줄, 3.1 의 옮기기가 든 뒤의 수)을 두 차례로 읽어 같은 카운터로 셌다. 지금의 리더를 먼저 읽었다. 뒤에 읽은 ID 차례가 캐시의 덕을 봤을 수 있다.

| 읽는 차례 | 시간 | SQL | 읽은 쪽(값 테이블) | 버퍼 적중 | 최대 힙 | GC |
|---|---|---|---|---|---|---|
| (받은 시각, ID) 키셋 — 지금의 리더 | 253.9초 | 662 | 3,366,019 (3,365,717) | 171,417 | 513MB | 290 / 6.5초 (17) |
| ID 키셋 + `received_at >= 창의 시작` 조건 | 139.8초 | 662 | 3,142,090 (3,141,974) | 4,171,701 | 507MB | 290 / 5.2초 (16) |

- 두 차례가 센 줄 수와 총 트로피의 분모는 같았다.
- 읽은 쪽 수는 비슷하지만 ID 차례가 1.8배 빨랐다. 버퍼 적중이 큰 것은 기본 키 인덱스를 끝까지 훑기 때문이다.
- **이 차이는 합성 자료의 덕일 수 있다.** 측정 DB 에서 물리 차례와의 상관(`pg_stats.correlation`)이 `collection_player_id` 는 0.53, `received_at` 은 −0.04 였다. 시드를 ID 차례로 넣었고, 고쳐 쓰기 SQL 이 줄을 순차로 훑으며 ID 차례대로 새 줄을 놓았기 때문이다. 운영의 순회는 계정을 무작위로 골라 고쳐 쓰므로 물리 차례가 ID 와도 상관이 없어질 것이다. 그때는 ID 차례도 쪽을 무작위로 읽는다. 여기 잰 차이가 운영에 남는다고 보지 않는다.

## 4. 키셋 조회의 실행 계획

Hibernate 가 실제로 낸 SQL 을 테스트의 `StatementInspector` 로 잡고, 같은 매개변수를 넣어 `EXPLAIN (ANALYZE, BUFFERS)` 로 돌렸다(머리의 주석만 뗐다). 키는 가운데 쪽의 것이다. 값 테이블은 7일 창 3,304,657줄의 가운데 줄, 스냅샷 테이블은 3.6만 줄의 가운데 줄(가장 늦은 한 시간의 첫 줄)이다. 두 조회 모두 **`Index Cond` 에 `received_at` 이 있고 `Sort` 가 없다.** 쪽을 읽은 바로 뒤에 돌려 버퍼 적중만 있다.

`findAllRowsAfter`(다시 세기, 쪽 5,000줄):

```sql
select ppve1_0.collection_player_id,ppve1_0.received_at,ppve1_0.result,ppve1_0.trophies,ppve1_0.highest_trophies,ppve1_0.exp_level,ppve1_0.brawler_count,ppve1_0.victories_3vs3,ppve1_0.victories_solo,ppve1_0.victories_duo,ppve1_0.ranked_season_id,ppve1_0.ranked_rank,ppve1_0.ranked_elo,ppve1_0.highest_season_ranked_elo,ppve1_0.brawler_trophies from player_percentile_value ppve1_0 where ppve1_0.received_at>=? and (ppve1_0.received_at>? or ppve1_0.collection_player_id>?) order by ppve1_0.received_at,ppve1_0.collection_player_id fetch first ? rows only
```

```text
Limit  (cost=0.43..17988.92 rows=5000 width=1120) (actual time=0.039..11.230 rows=5000.00 loops=1)
  Buffers: shared hit=5031
  ->  Index Scan using ix_player_percentile_value__received_at on player_percentile_value ppve1_0  (cost=0.43..5478127.90 rows=1522676 width=1120) (actual time=0.037..10.757 rows=5000.00 loops=1)
        Index Cond: (received_at >= '2026-12-06 22:28:08.453022+09'::timestamp with time zone)
        Filter: ((received_at > '2026-12-06 22:28:08.453022+09'::timestamp with time zone) OR (collection_player_id > '727428'::bigint))
        Rows Removed by Filter: 1
        Index Searches: 1
        Buffers: shared hit=5031
Planning Time: 0.288 ms
Execution Time: 11.556 ms
```

`findAllAfter`(옮기기, 쪽 1,000줄. 선택 열은 엔티티의 모든 열이라 줄였다):

```sql
select cpse1_0.collection_player_id,cpse1_0.brawlers,…,cpse1_0.received_at,cpse1_0.result,cpse1_0.updated_at from collection_player_snapshot cpse1_0 where cpse1_0.received_at>=? and (cpse1_0.received_at>? or cpse1_0.collection_player_id>?) order by cpse1_0.received_at,cpse1_0.collection_player_id fetch first ? rows only
```

```text
Limit  (cost=0.29..251.79 rows=1000 width=351) (actual time=0.007..0.225 rows=1000.00 loops=1)
  Buffers: shared hit=44
  ->  Index Scan using ix_collection_player_snapshot__received_at on collection_player_snapshot cpse1_0  (cost=0.29..3399.51 rows=13516 width=351) (actual time=0.007..0.191 rows=1000.00 loops=1)
        Index Cond: (received_at >= '2026-12-10 10:00:00+09'::timestamp with time zone)
        Filter: ((received_at > '2026-12-10 10:00:00+09'::timestamp with time zone) OR (collection_player_id > '5799702'::bigint))
        Rows Removed by Filter: 1
        Index Searches: 1
        Buffers: shared hit=44
Planning Time: 0.065 ms
Execution Time: 0.260 ms
```

- 스냅샷 테이블은 3.6만 줄뿐이라 운영 크기(풀 전체)의 계획은 아니다. `EXPLAIN` 은 줄 밖의 브롤러 묶음을 풀지 않으므로 그 비용은 3.3 의 옮기기 시간에 든다.

## 5. 재지 못한 것

- **운영 DB 의 디스크 속도와 설정.** 측정 DB 는 개발 기계의 Docker(가상 기계 메모리 8GB, 디스크는 그 가상 기계의 이미지)이고 PostgreSQL 설정은 이미지의 기본값(`shared_buffers` 128MB)이다. 운영 DB 의 디스크 · 메모리 · 설정과 다르다. 1단계의 확인 12 로 운영에서 다시 본다.
- **전투 수집이 함께 도는 조건.** 측정 동안 DB 에 다른 일이 없었다(자동 정리 말고는). 운영에서는 전투 수집 · 갱신 · 스냅샷 수집이 같은 DB 를 쓴다.
- **코어의 빠르기.** JVM 은 코어 하나만 보게 묶었지만(`-XX:ActiveProcessorCount=1`), 개발 기계(Apple M4 Pro)의 한 코어는 운영 노드의 한 코어보다 빠를 수 있다. 운영 배치 파드는 CPU 요청이 200m 이라 노드가 바쁘면 한 코어를 다 받지 못한다. 둘 다 재지 못했다. 이 인자는 JVM 이 보는 코어 수만 바꾸므로, JIT 컴파일 스레드(2개)와 측정의 힙 표본 스레드는 다른 코어에서 돌았다. 운영의 CPU 한도 1000m 에서는 이들이 앱 스레드와 한 코어를 나눈다. JVM 밖의 일(PostgreSQL)도 코어를 묶지 않았다.
- **세대 쓰기는 대역으로 쟀다.** 세대 · 분포의 엔티티(Task 6)가 아직 없어, 측정 DB 에만 둔 대역 테이블(`player_percentile_measure_distribution`, Task 6 의 분포 테이블과 같은 열 · 유일 인덱스)에 네이티브 SQL 로 썼다. Hibernate 를 거치지 않으므로 Task 8 의 쓰기와 시간이 같지 않다. 운영에서는 요약 로그의 `다시 세기` 줄의 `elapsedMs` 로 본다. 분포 묶음을 JSON 으로 만드는 시간은 따로 쟀다.
- **여유만큼 다시 읽는 줄.** 측정의 옮기기는 `syncFrom` 으로 가장 늦은 한 시간치 1.8만 줄만 읽었다. 운영의 옮기기는 지점에서 여유(10분)만큼 거슬러 읽으므로 약 3,000줄을 더 읽어 건너뛴다(계산값 +2~3초). 건너뛰는 줄도 브롤러 묶음을 푼 뒤에 견준다.
- **요약은 대역으로 쟀다.** 요약 로그(Task 9)도 아직 없어, 계획의 Task 9 가 낼 계산을 테스트 안에서 해 보고 문자열까지 만든 시간을 쟀다. 만든 줄은 측정 기록에 남겼고, 남기는 시간은 넣지 않았다.
- **캐시의 상태.** 첫 측정(한 흐름 - 7일 창)만 고쳐 쓰기와 자동 정리 직후의 상태에서 쟀다. 그래도 차가운 디스크의 값은 아니다. 측정 100초 전에 끝난 자동 정리가 본체를 처음부터 끝까지 읽었고, Docker 가상 기계(메모리 8GB)의 운영 체제 캐시에 테이블(20.9GiB)의 일부가 남아 있었을 것이다. 그만큼 3.1 은 낙관적일 수 있다. 뒤의 측정은 앞 측정과 준비(받은 시각을 되돌리는 문장)가 같은 쪽을 캐시에 올린 뒤다. 쪽 수의 `blks_read` 는 PostgreSQL 의 버퍼 밖에서 읽은 것이고, 운영 체제의 캐시에서 왔을 수 있다.
- **창의 줄이 본체에 놓인 모양.** 측정 DB 에서 받은 시각과 물리 차례의 상관은 −0.04 로, 7일 창의 줄이 본체 전체에 흩어져 있었다. 읽기 · 세기의 시간 가운데 차례에 따른 읽기(이 무작위 읽기)가 약 114초 이상이고, 읽는 차례와 상관없는 몫(풀기 · 세기 · GC)은 많아야 약 140초다(3.4). 운영에서 고쳐 쓴 줄이 어디에 놓일지(정리가 비운 자리에 흩어질지, 뒤에 모일지)는 자동 정리의 설정과 때에 달려 재지 못했다. 모이면 읽기가 빨라진다.
- **합성 자료의 모양.** 브롤러는 109종이라 계정마다 60~109개다(계획은 60~110). 고쳐 쓰기는 같은 키 하나(16000000)의 값만 바꾸고(그 키가 없으면 더한다) 다른 키는 그대로 둔다. 실제 묶음의 값 분포와 크기는 1단계의 확인 8 로 본다.

## 6. 다시 재는 방법

측정용 PostgreSQL 은 이름과 포트를 따로 둔다(다른 컨테이너를 건드리지 않는다). 명령은 `imstargg-backend` 에서 돌린다.

```bash
docker run -d --name percentile-measure-pg -e POSTGRES_PASSWORD=measure -e POSTGRES_DB=measure -p 15432:5432 postgres:18.3
for f in infrastructure/db-core/src/main/resources/db/migration/V261211__create_collection_player_snapshot.sql \
         infrastructure/db-core/src/main/resources/db/migration/V261211a__create_player_percentile_value.sql \
         core/core-batch/src/test/resources/measure/player-percentile-measure-distribution.sql; do
  docker exec -i percentile-measure-pg psql -v ON_ERROR_STOP=1 -U postgres -d measure < "$f"
done

# 시드(값 줄은 이미 넣은 줄 다음 ID 부터 이어 넣는다)
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureSeedDevelopTest*'
# 고쳐 쓰기(문장마다 커밋한다). 끝나면 자동 정리가 돌 때까지 기다린다
docker exec -i percentile-measure-pg psql -U postgres -d measure < core/core-batch/src/test/resources/measure/player-percentile-churn.sql
# 측정. 한 흐름은 운영처럼 JVM 하나에 하나씩 돌린다
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureDevelopTest.한 흐름 - 7일*'
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureDevelopTest.옮기기*' --tests '*PlayerPercentileMeasureDevelopTest.읽는 차례*'
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureDevelopTest.한 흐름 - 창에 풀 전체*'
env -u SPRING_PROFILES_ACTIVE ./gradlew :core:core-batch:developTest --tests '*PlayerPercentileMeasureDevelopTest.키셋 조회*'
```

- 잰 줄은 `core/core-batch/build/measure/player-percentile-measure.log` 에 덧붙는다(JVM 이 죽어도 앞 줄이 남는다).
- `MEASURE_DB` · `MEASURE_SEED_ROWS` 환경 변수로 다른 DB 와 작은 풀을 고른다. 테스트를 고칠 때는 같은 컨테이너의 연습용 DB(`create database measure_smoke`, 20만 줄)에서 먼저 돌린다. 측정 DB 에서 되풀이하면 캐시가 데워지고 죽은 줄이 는다.
- 테스트 프로필(test-db)은 `ddl-auto: create` 다. 두 테스트는 `ddl-auto=none` 으로 덮고, 시작에서 측정 DB 에 붙었는지와 테이블이 넷뿐인지(DDL 이 돌지 않았는지) 본다.
- 테스트는 시드한 줄을 통째로 지우지 않는다. 지우는 것은 "모두 넣기"의 1.8만 줄뿐이고 그 테스트가 다시 넣는다.
- 측정용 컨테이너는 사용자가 지우라고 할 때까지 둔다.
