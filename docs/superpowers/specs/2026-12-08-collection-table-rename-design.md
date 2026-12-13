# 수집 테이블 이름 변경 설계

- 날짜: 2026-12-08
- 상태: 사용자 승인 대기
- 기준: `origin/develop` `a59df9e0`
- 앞선 문서: [도메인 중심 구조 설계](2026-11-13-domain-centric-structure-design.md) §9·§14.3. 그 문서가 "순서는 테이블 이름을 바꾸는 문서에서 정한다"고 남긴 일이 이 문서다
- 앞선 작업: 수집 쪽 코드 이름 변경(`docs/superpowers/plans/2026-12-07-collection-rename.md`). 클래스 이름은 `Collection…` 으로 바뀌었고 DB 와 잡 이름은 그대로 뒀다
- 함께 가는 작업: [플레이어 백분위 설계](2026-12-03-player-percentile-design.md). 서로 막지 않는다(결정 9)

## 1. 배경과 목표

brawlstars 의 수집 테이블 여섯이 `stats_` 로 시작하는 이름으로 남아 있다. statistics 의 체크포인트 테이블(`stats_checkpoint`)도 같은 머리글이라, 이름으로 테이블의 주인을 가릴 수 없다. 코드의 이름은 2026-12-07 에 `Collection` 으로 바뀌었다.

**목표**

- 수집 테이블 여섯과 그에 딸린 이름(ID 열, 인덱스, PK, 시퀀스), 잡 이름, CronJob 항목 이름을 `collection` 으로 바꾼다.
- 동작은 바뀌지 않는다. 줄과 ID 는 그대로다.

**하지 않는 것**

- 데이터를 옮기거나 열을 더하지 않는다.
- `stats_checkpoint` 를 바꾸지 않는다. statistics 의 테이블이다.

**이렇게 되면 실패다**

- 사이트의 화면이나 API 가 전환 중에 실패한다.
- 이름을 한꺼번에 치환해 전투 수치 열(`stats_kills` 등)이나 통계의 이름까지 바뀐다.
- 운영에 적용한 뒤 파티션 관리 잡이 실패한다.

## 2. 결정

### 2.1 사용자가 정한 것

| # | 결정 | 때 |
|---|---|---|
| 1 | 수집 테이블 **여섯을 모두** 이번에 바꾼다. (하나만, 다섯만 바꾸는 안과 견줘 고름) | 2026-12-08 |
| 2 | 머리글은 `Stats` → `Collection` 이다. 머리 뒤의 낱말은 그대로 둔다 | 2026-12-07 (코드 이름 변경) |

### 2.2 이 문서가 정한 것

| # | 결정 | 까닭 | 비용 |
|---|---|---|---|
| 3 | 이름은 3.1 의 표대로 한다. ID 열, `uk_`·`ix_` 인덱스, PK, 시퀀스도 함께 바꾼다 | 테이블만 바꾸면 `collection_player.stats_player_id` 처럼 반쪽이 남는다 | ID 열을 바꾸면 자식 파티션 216개가 모두 잠긴다(부록 A.4) |
| 4 | **한 트랜잭션**으로 바꾼다. `lock_timeout` 은 3초다 | 중간 상태가 남지 않는다. 락을 못 잡으면 아무것도 바뀌지 않는다(부록 A.6). 2026-11-14 의 통계 테이블 이름 변경(`V261114a`)과 같은 방식이다 | 락을 잡는 동안 여섯 테이블을 쓰는 문장이 기다린다 |
| 5 | 일 파티션은 **전부** 이름을 바꾼다 | 부모 이름만 바꾸면 파티션 관리 함수가 실패한다(부록 A.2). 오늘부터만 바꿔도 락 수가 같아 이점이 없다(부록 A.4) | 없음 |
| 6 | 옛 파드를 잇는 뷰는 **수집 유형 하나**에만 둔다. 이름은 옛 테이블 이름(`stats_event_mode`)이다. 전환이 끝나면 지운다 | core-api 가 읽는 수집 테이블은 이것뿐이다. 옛 코드는 이 테이블을 읽기만 한다. 뷰가 없으면 플레이어 전투 목록과 이벤트 목록·상세가 실패한다 | 뷰를 지우는 단계가 하나 더 있다. 뷰로 쓰기도 된다(부록 A.5) |
| 7 | 나머지 다섯은 전환 동안 옛 파드에서 실패하는 것을 받아들인다 | 쓰는 앱이 워커와 배치뿐이다. 워커는 전투 수집이 멈출 뿐 플레이어 갱신은 완료된다(4.4). 배치는 잡이 없는 시간대에 적용한다 | 새 워커 파드가 뜰 때까지 전투 수집이 멈춘다 |
| 8 | CronJob 을 멈추거나 워커를 0개로 줄이지 않는다. **시간대로 피한다** | 지금 배포 값은 CronJob 을 멈추는 항목을 쓰지 않는다. 차트는 이 리포에 없어, 그런 항목을 받는지는 보지 못했다. ArgoCD 는 손으로 바꾼 것을 되돌린다 | 적용 직전에 돌고 있는 배치 파드가 없는지 사람이 본다 |
| 9 | 백분위 작업과의 **순서를 고정하지 않는다** | 이름 바꾸기는 줄과 ID 를 건드리지 않고, 백분위는 테이블을 새로 더할 뿐 이 여섯 테이블을 고치지 않는다. 뒤에 가는 쪽이 그때의 이름을 쓰면 된다. 2026-12-11: 백분위 1단계의 계획 A 가 develop 에 먼저 들어갔다(운영 배포 전). 결정은 그대로다(2026-12-11 외부 검토로 고침) | 백분위 작업은 `stats_player` 를 읽기만 하고, 그 ID 를 키로 하는 스냅샷 테이블을 옆에 새로 만든다(그 문서의 결정 36. 2026-12-09 에 정해졌고, 2026-12-08 판은 `stats_player` 에 열을 더하는 모양이었다). 두 작업이 `schema.sql` 을 함께 고치므로 뒤에 합치는 쪽이 맞춘다. `CollectionPlayerEntity` 는 이 작업만 고친다. 백분위 작업이 만드는 테이블·열·인덱스의 이름에는 `stats_` 머리글을 쓰지 않기로 해서(그 문서의 4장), 어느 쪽이 먼저여도 이 문서의 이름 표(3.1)와 끝 조건(3.4)은 그대로다 |
| 10 | 잡 이름과 CronJob 항목 이름은 **이미지 배포 뒤의 따로 커밋**으로 바꾼다 | 배포 값이 먼저 반영되면 옛 이미지가 모르는 잡 이름으로 뜬다(`V261114a` 의 배포 순서 ③ 과 같다) | 두 변경 사이에 09:00 KST 가 끼면 그날의 등록 잡이 실패한다 |
| 11 | 옛 이름으로 **남기는 것**이 있다. NOT NULL 제약의 이름, 파티션의 인덱스와 PK 이름, 인덱스 안의 열 이름 표시다(3.2) | 코드도 SQL 도 이 이름을 쓰지 않는다. 일 파티션의 것은 45일 안에 사라진다. 바꾸려면 운영의 이름을 하나하나 알아야 하고, 하나라도 다르면 전체가 멈춘다 | 운영 DB 와 새 `schema.sql` 로 만든 DB 의 이 이름들이 다르다. 뒤의 마이그레이션은 이 이름들을 참조하지 않는다 |
| 12 | 적용 SQL 을 멱등하게 만들지 않는다 | 두 번 적용하면 첫 문장에서 멈추고 아무것도 바뀌지 않는다(부록 A.6) | 없음 |
| 13 | 이 변경을 **그 앞의 미배포 변경과 한 릴리스로 묶지 않는다.** 2026-12-08 에 운영은 12-01 의 이미지이고, develop 에는 백엔드 커밋 37개(도메인 중심 구조 이동, 수집 코드 이름 변경 등)가 아직 나가지 않았다. 그것이 먼저 운영에 나간 뒤에 이 변경을 낸다 | 되돌리기가 서로 묶이지 않는다. 묶으면 이름 변경을 되돌릴 때 구조 이동도 함께 되돌아가고, 구조 이동 때문에 이미지를 되돌릴 때 DDL 도 함께 되돌려야 한다 | 릴리스가 한 번 더 있다 |
| 14 | 뷰의 **소유자와 읽기 권한을 `collection_event_mode` 와 같게** 맞춘다. 같은 트랜잭션에서 한다 | 이름을 바꾼 테이블은 권한이 그대로지만, 뷰는 새 객체라 권한 없이 생긴다. 앱의 DB 계정이 적용하는 계정과 다르면 옛 core-api 가 권한 오류로 실패한다. 앱의 계정은 시크릿이라 리포에서 알 수 없다 | 로컬 확인은 계정 하나로 해서 이것을 보지 못했다(5장의 8) |

### 2.3 살펴본 방법

**어디까지 바꿀까**

- A. `stats_player` 하나 — 고르지 않았다. 이것만 바꿔도 워커와 배치가 전환에 들어가, 전투 테이블을 뒤로 미루면 전환을 두 번 한다.
- B. 다섯(전투 넷 + 플레이어) — 고르지 않았다. core-api 를 건드리지 않지만 `stats_event_mode` 가 옛 이름으로 남는다.
- **C. 여섯 모두** — 사용자가 고른 방법이다(결정 1). 구조 설계가 적은 범위와 같다.

**옛 파드를 어떻게 이을까**

- **A. 수집 유형에만 옛 이름의 뷰를 둔다** — 고른 방법이다(결정 6·7). 사이트에 보이는 실패가 없고, 확인할 것이 읽기 하나다.
- B. 여섯 모두에 뷰를 둔다 — 고르지 않았다. 전투 수집도 끊기지 않지만, 옛 워커가 뷰로 넣고 고치는 경로(ID 를 돌려받는 insert, 묶음 insert)를 확인하지 못했다. 전투 수집은 몇 분 멈춰도 되는 일이다.
- C. 뷰를 두지 않는다 — 고르지 않았다. 옛 core-api 파드가 캐시(5분)가 끝난 뒤부터 새 파드가 뜰 때까지 플레이어 전투 목록과 이벤트 목록·상세에서 실패한다.

**일 파티션을 어디까지 바꿀까**

- **A. 전부** — 고른 방법이다(결정 5).
- B. 오늘부터 7일 뒤까지만 — 고르지 않았다. 파티션 관리 함수는 그대로 돌지만 락 수가 A 와 같고, 45일 동안 두 이름이 섞인다.

**배치 잡을 어떻게 피할까**

- **A. 잡이 없는 시간대에 적용한다** — 고른 방법이다(결정 8). `V261114a` 도 이렇게 했다.
- B. CronJob 을 멈추고 워커를 내린다 — 고르지 않았다. 구조 설계 §9 가 든 방법이지만, 지금 배포 값은 멈추는 항목을 쓰지 않고 차트가 받는지도 보지 못했다.

## 3. 설계

### 3.1 바꾸는 이름

**테이블**

| 지금 | 새 이름 | ID 열 |
|---|---|---|
| `stats_player` | `collection_player` | `collection_player_id` |
| `stats_event_mode` | `collection_event_mode` | `collection_event_mode_id` |
| `stats_rank_battle` | `collection_rank_battle` | `collection_rank_battle_id` |
| `stats_rank_battle_team_player` | `collection_rank_battle_team_player` | `collection_rank_battle_id` |
| `stats_result_battle` | `collection_result_battle` | `collection_result_battle_id` |
| `stats_result_battle_team_player` | `collection_result_battle_team_player` | `collection_result_battle_id` |

**딸린 이름**

| 종류 | 규칙 | 수 |
|---|---|---|
| 기본 파티션 | `{새 부모}_default` | 4 |
| 일 파티션 | `{새 부모}_p_YYYYMMDD` | 로컬에서 212. 운영은 4.1 에서 센다 |
| 유일·보조 인덱스 | `uk_stats_…` → `uk_collection_…`, `ix_stats_…` → `ix_collection_…` | 6 |
| PK | `{옛 테이블}_pkey` → `{새 테이블}_pkey` | 6 |
| identity 시퀀스 | `{옛 테이블}_{옛 ID 열}_seq` → `{새 테이블}_{새 ID 열}_seq` | 4 |
| 파티션 관리 함수 | `create_partitions`, `drop_old_partitions` 안의 테이블 이름 배열. 함수 이름은 그대로다 | 2 |

**DB 밖**

| 지금 | 새 이름 | 자리 |
|---|---|---|
| 잡 `statsPlayerSyncJob` | `collectionPlayerSyncJob` | `CollectionPlayerSyncJobConfig.JOB_NAME` |
| CronJob 항목 `stats-player-sync` 와 그 `--job.name` | `collection-player-sync`, `collectionPlayerSyncJob` | `imstargg-deploy/apps/prod/core-batch/values.yaml` |

- CronJob 항목 이름이 바뀌면 파드 이름도 `core-batch-collection-player-sync-…` 로 바뀐다. 로그에서 파드 이름으로 실행을 찾는다.
- 실패 알림의 제목은 잡 이름에서 만들어지므로(`[잡 이름] 실패`) 함께 바뀐다.

### 3.2 바꾸지 않는 이름

| 이름 | 까닭 |
|---|---|
| `stats_checkpoint` 와 그 열·인덱스·시퀀스 | statistics 의 테이블이다 |
| 팀원 테이블의 `stats_kills`, `stats_deaths`, `stats_damage_dealt`, `stats_healing`, `stats_damage_taken`, `stats_mode_stat_type`, `stats_mode_stat_value` | 전투 수치라는 뜻이다. 머리글이 아니다 |
| 통계 테이블의 `…_stats`, `…_stats_id`, `…_stats_seq`, `uk_brawler_…_stats…` | 통계의 이름이다 |
| NOT NULL 제약의 이름(`stats_rank_battle_stats_rank_battle_id_not_null` 등) | 결정 11. 정의는 새 열 이름을 가리킨다 |
| 기본 파티션과 일 파티션의 인덱스·PK 이름(`stats_rank_battle_default_pkey` 등) | 결정 11. 이름을 바꾼 뒤에 만들어지는 파티션은 새 이름을 받는다 |
| 인덱스 안의 열 이름 표시(`\d` 의 Column) | 결정 11. 인덱스의 정의는 새 열 이름을 낸다 |

### 3.3 DDL

마이그레이션 파일 하나가 한 트랜잭션으로 아래를 차례로 한다. 로컬에서 적용해 본 문장이 부록 B 에 있다.

1. 테이블 여섯의 이름.
2. 기본 파티션 넷의 이름.
3. 일 파티션의 이름. 부모 넷의 자식 가운데 이름이 `stats_…_p_YYYYMMDD` 인 것을 돌며 머리글만 바꾼다.
4. ID 열의 이름. 부모에서 바꾸면 파티션이 따라온다.
5. `uk_`·`ix_` 인덱스 여섯의 이름.
6. PK 제약 여섯의 이름. 같은 이름의 PK 인덱스가 따라온다.
7. identity 시퀀스 넷의 이름.
8. 파티션 관리 함수 둘을 새 이름 배열로 다시 만든다.
9. 옛 이름의 뷰 `stats_event_mode` 를 만든다. `collection_event_mode` 의 다섯 열을 내고, ID 열만 옛 이름(`stats_event_mode_id`)으로 낸다. 뷰의 소유자를 테이블의 소유자로 맞추고, 테이블을 읽을 수 있는 역할에게 뷰의 읽기 권한을 준다(결정 14).

- 있어야 하는 이름이 없으면 그 문장에서 멈추고 전체가 되돌아간다. `if exists` 로 넘어가지 않는다.
- `schema.sql` 과 `partition-manage.sql` 도 새 이름으로 고친다. `schema.sql` 에 뷰는 넣지 않는다.
- 뷰를 지우는 문장과 되돌리는 문장은 따로 둔다(4.3, 4.5).

### 3.4 코드

| 자리 | 바꾸는 것 |
|---|---|
| db-core 의 수집 엔티티 여섯 | `@Table` 의 이름과 인덱스 이름, ID 열의 `@Column` 이름 |
| db-core `CollectionBattleTeamPlayerTable` | 팀원 테이블 이름 둘과 전투 ID 열 이름 둘 |
| db-core `schema.sql`, `partition-manage.sql`, 새 마이그레이션 파일 | 3.3 |
| core-batch `CollectionPlayerSyncJobConfig` | `JOB_NAME` 의 값 |
| 테스트 10개 파일 | 이름이 문자열로 박힌 곳(`PartitionFunctionSqlTest`, `CollectionBattleEntityMappingTest` 등). 열째는 계획 A 가 더한 `core/core-worker/src/test/kotlin/com/imstargg/worker/brawlstars/implement/collection/CollectionPlayerSnapshotCandidateReaderTest.kt` 의 `TRUNCATE TABLE stats_player RESTART IDENTITY` 두 곳이다 |
| 주석 | 옛 테이블 이름을 적은 주석(운영 코드 8개 파일). 여덟째는 계획 A 가 더한 db-core `CollectionPlayerSnapshotEntity` 의 KDoc 이다. `schema.sql` 의 `collection_player_snapshot` 블록 머리 주석("키는 stats_player 의 ID")도 바꾼다 |

- 문자열 SQL 이 수집 테이블 이름을 받는 곳은 `CollectionBattleTeamPlayerTable` 하나다. 배치와 워커의 운영 코드에는 테이블 이름을 직접 쓴 SQL 이 없다(`PatchStatsWriter` 의 문자열은 `stats_checkpoint` 다). 계획 A 가 들어간 뒤(2026-12-11)에도 같다. 스냅샷 수집은 풀 테이블을 엔티티의 저장소로 읽는다.
- **끝 조건**: db-core 운영 코드에서 큰따옴표 안의 `stats_`, `uk_stats_`, `ix_stats_` 로 시작하는 문자열은 지금 27종 48개다. 바꾸는 것이 16종 22개이고, 바꾼 뒤 **11종 26개**가 남아야 한다. 남는 것은 `stats_checkpoint` 쪽 4종 5개와 전투 수치 열 7종 21개다.
- 세는 명령(`imstargg-backend` 에서): `grep -rhoE '"(uk_|ix_)?stats_[a-z0-9_]*"' infrastructure/db-core/src/main/kotlin` 의 줄 수가 개수이고, `sort -u` 뒤의 줄 수가 종류다.
- 치환은 낱말째 하고, 정규식 하나로 한꺼번에 바꾸지 않는다.

### 3.5 문서

- 구조 설계 §9 의 바깥 이름 표와 §14.3 의 3번: 테이블 이름을 바꾸는 때가 정해졌다고 고친다.
- `imstargg-backend/docs/stats-battle-data-strategy.md`: 잡 이름과 수집 테이블 이름(20줄).
- `imstargg-backend/docs/collection-player-snapshot.md`(계획 A 가 더한 운영 문서): 머리 문단의 `stats_player` 와, 사람이 직접 돌리는 점검 SQL(2절 "풀 대비 스냅샷의 몫")의 `from stats_player`. 뒤의 것은 이름을 바꾼 뒤 그대로 돌리면 실패한다. 결정 기록(`docs/superdomain/adr/`)과 도메인 정의에는 `stats_player` 가 없다(2026-12-11 확인).
- 플레이어 백분위 설계: 고칠 것이 없다. 그 문서는 2026-12-08 부터 이 테이블을 이름 대신 "풀 테이블"이라 부른다. 측정 부록의 `stats_player` 와 4장의 `stats_player_id` 는 그때의 이름을 가리키는 말이라 그대로 둔다.
- 릴리스 노트: 적용 순서와 끊긴 구간.
- `docs/superdomain/DOMAIN.md`: '알려진 어긋남'의 "수집 전투·수집 대상 플레이어·수집 유형의 테이블과 잡 이름이 statistics 의 이름으로 남아 있다" 줄을 지운다. 구현자가 고치지 않고, 코드가 들어간 뒤 조정하는 쪽이 고친다(2026-12-07 의 코드 이름 변경과 같다).
- 지난 설계·계획 문서의 옛 이름은 그대로 둔다.

## 4. 배포와 운영

### 4.1 적용 전에 확인할 것

운영 DB 를 이 문서를 쓰며 읽지 못했다. 적용 SQL 은 `schema.sql` 로 만든 DB 의 이름을 그대로 적었으므로, 운영의 이름이 다르면 멈춘다. 적용 전에 사용자가 아래를 운영에서 돌려 대조한다.

```sql
-- ① 부모별 파티션 수와 이름 모양. 기대: 부모 넷, other 는 1(기본 파티션)
--    pg_inherits 는 파티션 인덱스의 부모도 담으므로 부모를 파티션 테이블(relkind 'p')로 거른다
select p.relname as parent, count(*) as children,
       count(*) filter (where c.relname ~ '_p_\d{8}$') as daily,
       count(*) filter (where c.relname !~ '_p_\d{8}$') as other,
       min(c.relname) as first_child, max(c.relname) as last_child
from pg_inherits i
join pg_class c on c.oid = i.inhrelid
join pg_class p on p.oid = i.inhparent
where p.relname like 'stats\_%'
  and p.relkind = 'p'
group by 1 order by 1;

-- ② 옛 머리글의 테이블·인덱스·시퀀스 (일 파티션 제외)
select c.relkind, c.relname
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname ~ '^(uk_|ix_)?stats_'
  and c.relname !~ '_p_\d{8}'
order by 1, 2;

-- ③ 옛 이름을 본문에 적은 함수와 뷰. 기대: create_partitions, drop_old_partitions 둘
select 'function' as kind, proname as name from pg_proc
where pronamespace = 'public'::regnamespace and prosrc like '%stats\_%'
union all
select 'view', viewname from pg_views
where schemaname = 'public' and definition like '%stats\_%';

-- ④ 락 설정. 로컬은 64, 100 이었고 락 253개를 잡았다
show max_locks_per_transaction;
show max_connections;

-- ⑤ 수집 유형 테이블의 소유자와 권한. 뷰가 같은 소유자와 읽기 권한을 받아야 한다
select c.relname, r.rolname as owner, c.relacl
from pg_class c join pg_roles r on r.oid = c.relowner
where c.relname = 'stats_event_mode';
```

- ② 에서 3.1 의 이름(테이블 6, 기본 파티션 4, `uk_`·`ix_` 6, PK 6, 시퀀스 4)이 모두 있어야 한다. 더 있는 것은 `stats_checkpoint` 쪽과 기본 파티션의 인덱스뿐이어야 한다. 다르면 마이그레이션 파일을 고친 뒤 적용한다.
- ⑤ 의 소유자가 앱의 DB 계정과 같으면 따로 줄 권한이 없다. 다르면 `relacl` 에 앱의 계정이 있어야 하고, 뷰에도 같은 권한이 붙어야 한다(결정 14). 앱의 계정 이름은 사용자가 안다.
- **알림 규칙과 대시보드**: 이 문서를 쓰며 읽지 못했다(다른 저장소). `stats-player-sync` 나 `statsPlayerSyncJob` 을 이름으로 건 규칙이 있는지 사용자가 본다. 지표에는 테이블 이름을 라벨로 가진 것이 없었고, CronJob 이름은 파드 이름으로만 나타난다(2026-12-08 확인).

### 4.2 시간대

수집 테이블을 읽거나 쓰는 배치 잡은 아래와 같다. 걸린 시간은 2026-12-05~08 의 컨테이너 수명 가운데 가장 긴 값이다.

| 잡 (CronJob 항목) | 시작 (KST) | 걸린 시간 |
|---|---|---|
| 미등록 로테이션 이벤트 알림 (`battle-event-rotation-alert`) | **매시 10분** | 0.7분 |
| 패치 통계 다섯 (`…-patch-stats`) | 3시간마다(00, 03, …, 21시) 00·10·20·30·40분 | 0.8~2.7분 |
| 파티션 관리 (`partition-manage`) | 02:00 | 1분 |
| 이벤트 동기화, 이벤트 등록 알림, 아이템 보유 통계 (`battle-event-sync`, `battle-event-registration-alert`, `brawler-item-ownership-stats`) | 08:00 | 2.2분, 2.3분, 7.2분 |
| 수집 대상 플레이어 등록 (`stats-player-sync`) | 09:00 | 27.4분 |

- 매시 10분에 전투 테이블을 읽는 잡이 있어, 빈 시간은 길어야 한 시간이다. **매시 12분쯤 시작해, 그 뒤에 뜨는 위 표의 잡 가운데 가장 이른 시작 전에 core-batch 의 새 이미지까지 올린다.** 보통은 다음 시의 10분(알림 잡)이지만, 다음 시가 패치 통계 시(00, 03, …, 21시)이면 그 정각이고, 다음 시가 02시 · 08시 · 09시이면 그 정각의 잡이다. 패치 통계가 도는 시에는 시작하지 않는다. 저녁이면 19시, 22시의 12분 뒤다(다음 시의 10분까지 58분). 20시와 23시의 12분 뒤는 다음 정각(21시 · 00시)의 패치 통계까지 48분밖에 없다.
- 백분위 계획 B 의 잡이 들어오면 이 시간대 안(매시 50분)에도 배치 파드가 뜬다. 이 잡은 `collection_player_snapshot` 과 새 값 테이블만 읽고 풀 테이블과 전투 테이블은 읽지 않으므로, 이 전환과 무관하다.
- Deploy 워크플로는 앱 하나에 4.6~6.7분이 걸렸다(최근 15회). 그 뒤의 ArgoCD 동기화와 파드 교체 시간은 재지 못했다.
- 이 끝을 넘기면 그때 뜬 잡이 한 번 실패한다. 알림 잡이면 실패 알림이 오고 그 시의 미등록 이벤트 확인을 한 번 거른다. 다음 실행에서 회복된다.
- 적용 직전에 돌고 있는 배치 파드가 없는지 본다.
- 수집 테이블을 쓰는 잡은 등록 잡과 파티션 관리 잡 둘이고, 나머지는 읽기만 한다.

### 4.3 순서

| # | 하는 일 | 누가 |
|---|---|---|
| 1 | 4.1 의 대조를 마친다. 앞의 미배포 변경이 이미 운영에 나가 있다(결정 13). 이 변경의 코드가 `main` 에 들어가 있다. 배포 값의 CronJob 항목은 아직 옛 이름이다 | 사용자 |
| 2 | 마이그레이션 파일을 운영 DB 에 적용한다. 락을 못 잡아 멈추면 바뀐 것이 없으니 다시 한다 | 사용자 |
| 3 | 곧바로 Deploy 워크플로를 core-worker, core-batch, core-api 에 돌린다. 2와 3을 붙여서 한다 | 사용자 |
| 4 | core-batch 의 새 이미지가 반영된 뒤, 배포 값의 CronJob 항목 이름과 `--job.name` 을 바꾸는 커밋을 `main` 에 따로 올린다. 3과 4가 모두 다음 09:00 KST 전에 끝나야 한다 | 사용자 |
| 5 | 4.6 을 확인한다 | 사용자 |
| 6 | 옛 core-api 파드가 모두 사라진 뒤 뷰를 지운다(`drop view stats_event_mode`) | 사용자 |

- 새 이미지를 2보다 먼저 올리지 않는다. 새 코드는 새 이름의 테이블을 찾는다.
- ArgoCD 는 `main` 의 배포 값을 본다(`docs/release/2026.12.2.md` 의 배포 기록: `main` 에 병합된 뒤 CronJob 이 지워졌다). 그래서 CronJob 항목의 변경을 develop → main 릴리스 PR 에 싣지 않는다. 실으면 병합되는 순간 옛 이미지에 새 잡 이름이 걸린다.
- 코드가 `main` 에 병합되는 것만으로는 운영이 바뀌지 않는다. 이미지는 Deploy 워크플로를 돌려야 바뀐다.
- core-admin 은 로컬에서 띄우므로, 적용 뒤에는 새 코드로 띄운다.

### 4.4 전환 동안 끊기는 것

2의 커밋부터 새 파드가 뜰 때까지다. 길이는 Deploy 한 번(4.6~6.7분)에 동기화와 파드 교체 시간을 더한 값이다.

| 앱 | 옛 파드에서 일어나는 일 |
|---|---|
| core-api | 없다. 수집 유형을 뷰로 읽는다. 전투 테이블과 수집 대상 플레이어는 조회하지 않는다 |
| core-worker | 전투 수집이 틱마다 실패한다. 플레이어 갱신은 완료되고, 그 전투의 수집 반영만 빠진다(갱신 뒤의 비동기 작업이고 실패는 로그로 남는다). 수집 유형 다시 읽기는 뷰로 된다. 백분위 계획 A 가 운영에 있으면 스냅샷 수집도 틱마다 후보 읽기에서 실패한다(풀 테이블을 옛 이름으로 읽는다). 전투 수집과 같은 실행기가 아니라 다른 일에는 번지지 않고, 새 파드가 뜨면 다음 틱부터 돈다. `collection_player_snapshot` 은 이름이 바뀌지 않고, 그 키(`collection_player_id`)는 풀의 ID 그대로라 이름을 바꿔도 맞다 |
| core-batch | 이 사이에 뜨는 잡 가운데 수집 테이블을 읽는 것은 실패하고 실패 알림이 온다. 4.2 의 시간대로 피한다 |

- 운영은 `ddl-auto: none` 이라 파드가 뜰 때 스키마를 검사하지 않는다. 그 사이 옛 파드가 다시 떠도 뜨기는 한다.
- 워커의 오류 로그가 그동안 늘어난다. 이 로그에 건 알림이 있는지는 4.1 의 확인에 든다.
- `lock_timeout`(3초)은 락 하나를 기다리는 한도다. 전환 전체가 API 를 막을 수 있는 시간의 한도가 아니다. 앞 문장에서 잡은 락은 커밋까지 쥐므로, 뒤의 락마다 기다림이 쌓이면 그 합만큼 앞의 테이블을 쓰는 문장이 기다린다.

### 4.5 되돌리기

언제든 되돌릴 수 있다. 줄과 ID 가 그대로이기 때문이다.

순서는 4.3 을 뒤집은 것이다.

1. 되돌리는 SQL 을 한 트랜잭션으로 적용한다(부록 B.2). **옛 이름의 뷰가 남아 있으면 먼저 지운다**(`drop view if exists`). 뷰가 남아 있으면 `stats_event_mode` 라는 이름이 이미 있어 테이블 이름을 되돌리지 못한다. `if exists` 라서 4.3 의 6 뒤에 뷰가 없어도 멈추지 않는다. 적용 직후 운영의 앱 계정으로 반대 방향의 뷰(`collection_event_mode`)를 읽어 본다.
2. 곧바로 세 앱을 앞 판의 이미지로 되돌린다.
3. core-batch 가 앞 판으로 돌아간 뒤, 배포 값의 CronJob 항목을 옛 이름으로 되돌린다. 다음 09:00 KST 전에 끝낸다.
4. 새 판의 core-api 파드가 모두 사라진 뒤 반대 방향의 뷰를 지운다(`drop view collection_event_mode`).

- 1과 2 사이에 4.4 와 같은 구간이 생긴다. 이번에는 새 판의 core-api 가 새 이름(`collection_event_mode`)을 찾으므로, 그대로 두면 캐시(5분)가 끝난 뒤부터 실패한다. 그래서 되돌리는 SQL 의 끝에서 반대 방향의 뷰(`collection_event_mode` 가 `stats_event_mode` 를 읽고 ID 열을 새 이름으로 낸다)를 만들고, 소유자와 읽기 권한을 `stats_event_mode` 와 맞춘다(결정 14 를 거꾸로). 반대 방향의 뷰는 로컬에서 해 보지 않았다.
- 앞 판은 이 변경 바로 앞의 릴리스다. 결정 13 덕에 이름만 다른 판이라, 되돌려도 다른 변경이 함께 되돌아가지 않는다.
- 앞 판의 이미지를 올리는 방법(앞 판의 커밋에서 Deploy 를 돌리기, 배포 값의 이미지 태그를 되돌리기)은 계획에서 정한다.
- 이름을 바꾼 뒤에 만들어진 파티션은 되돌린 뒤에도 인덱스와 PK 이름이 `collection_…` 으로 남는다. 동작에는 영향이 없다.

### 4.6 적용 뒤 확인

| # | 확인 | 본다 |
|---|---|---|
| 1 | 전투 수집이 다시 쌓이는가 | 새 워커 파드의 수집 로그, 수집 전투의 줄 수 증가 |
| 2 | 사이트 | 플레이어 전투 목록, 이벤트 목록·상세 |
| 3 | 다음 패치 통계 잡 | 다섯 모두 성공 |
| 4 | 다음 파티션 관리 잡(02:00 KST) | 성공. 새 이름의 파티션이 하루치 생기고 가장 오래된 하루치가 지워진다 |
| 5 | 다음 등록 잡(09:00 KST) | `collection-player-sync` 라는 이름의 파드가 뜨고 성공한다 |
| 6 | 뷰 | 6단계 뒤 `stats_event_mode` 가 없다 |
| 7 | 뷰의 읽기 권한 | **4.3 의 2 직후**, 운영의 앱 계정으로 `stats_event_mode` 를 읽어 본다. 읽히지 않으면 곧바로 뷰에 읽기 권한을 준다(결정 14). 뷰는 옛 core-api 파드가 있는 동안만 쓰이므로 4.3 의 5 까지 미루지 않는다 |
| 8 | 스냅샷 수집(백분위 계획 A 가 운영에 있을 때) | 새 워커 파드의 요약 로그(`[플레이어 스냅샷 수집] 요약`)가 다시 남고 `fetched` 가 0 보다 크다. 전환 동안은 센 것이 없어 요약이 남지 않는다 |

## 5. 테스트와 검증

**H2 테스트는 이름이 틀려도 통과한다.** 테스트 DB 를 엔티티에서 만들기 때문이다. 그래서 실제 PostgreSQL 에서 아래를 확인한다.

| # | 확인 | 방법 |
|---|---|---|
| 1 | 마이그레이션이 옛 스키마에 적용된다 | develop 의 `schema.sql` 과 `partition-manage.sql` 로 만든 로컬 PostgreSQL 18.3 에 파티션 53일치를 만들고 적용한다. 부록 A.3 의 확인을 다시 한다 |
| 2 | 두 번째 적용이 깨끗이 멈춘다 | 같은 파일을 다시 적용한다. 첫 문장에서 멈추고 이름 목록이 그대로다 |
| 3 | 되돌리기가 된다 | 되돌리는 SQL 을 적용하고 옛 이름의 함수로 파티션을 만들어 본다. 반대 방향의 뷰를 지운 뒤 다시 적용한다 |
| 4 | 새 `schema.sql` 이 빈 DB 에 적용된다 | 빈 DB 에 새 `schema.sql` 과 `partition-manage.sql` 을 적용하고 파티션을 만든다 |
| 5 | **엔티티가 두 DB 와 맞는다** | 1의 DB 와 4의 DB 각각에서, 수집 엔티티 여섯이 매핑한 열이 모두 실제 스키마에 있는지 본다. 방법은 맡긴다(8장) |
| 6 | 잡이 실제로 돈다 | 1의 DB 에서 `partitionManageJob`, `collectionPlayerSyncJob`, 패치 통계 잡 하나를 돌린다 |
| 7 | **옛 판의 core-api 가 바꾼 뒤의 DB 에서 실패하지 않는다** | 앞 판의 core-api 를 1의 DB 에 붙여 띄우고, 수집 유형을 읽는 화면의 API(플레이어 전투 목록, 이벤트 목록·상세)를 부른다. 1장의 첫 실패 조건을 직접 보는 확인이다. 로컬 확인은 psql 의 select 와 열 목록 대조까지만 했다 |
| 8 | 앱의 계정이 적용하는 계정과 달라도 뷰가 읽힌다 | 1의 DB 에 소유자가 아닌 역할을 만들어 `stats_event_mode` 의 권한을 주고, 다른 역할로 마이그레이션을 적용한 뒤, 그 역할로 뷰를 읽는다. 7을 그 역할로 붙여서 하면 함께 볼 수 있다 |

그 밖에:

- `PartitionFunctionSqlTest` 등 이름이 박힌 테스트를 새 이름으로 고치고 통과시킨다.
- `:architecture-test:test` 가 통과하고 고정 목록이 늘지 않는다.
- 3.4 의 끝 조건(11종 26개)을 센다.
- 백엔드 전체 테스트와 `ktlintCheck`.

## 6. 알려진 한계와 위험

| 위험 | 대응 |
|---|---|
| 운영의 이름이 `schema.sql` 과 다르다 | 4.1 의 대조. 다르면 적용이 그 문장에서 멈추고 바뀌는 것이 없다 |
| 락을 잡지 못한다 | 3초 뒤 멈추고 되돌아간다. 다시 한다. 오래 도는 트랜잭션이 있으면 끝난 뒤에 한다 |
| 락을 기다리는 동안 이미 잡은 테이블의 문장이 함께 기다린다 | 락마다 길어야 3초다(전체의 한도는 아니다, 4.4). 워커의 쓰기는 짧은 트랜잭션이다. 운영 부하에서의 시간은 재지 못했다 |
| 락 수(253)가 운영 설정에서 모자란다 | 4.1 의 ④. 로컬 기본값(64 × 100)에서는 넉넉했다 |
| 4와 3의 순서가 뒤바뀐다 | 옛 이미지가 모르는 잡 이름으로 뜬다. 등록 잡은 하루 한 번(09:00 KST)이라, 그 전에 맞추면 실패가 없다 |
| 뷰를 지우는 것을 잊는다 | 4.6 의 6, 4.5 의 4. 뷰가 남아 있어도 동작은 같다. 되돌리기는 옛 이름의 뷰를 먼저 지우므로 걸리지 않지만, 다음 이름 변경이 걸린다. 되돌린 뒤 반대 방향의 뷰가 남으면 다시 적용할 때 두 번째 문장에서 멈추고 바뀌는 것이 없다 |
| 뷰에 앱 계정의 권한이 없다 | 결정 14, 4.1 의 ⑤, 4.6 의 7, 5장의 8. 권한이 빠지면 옛 core-api 가 캐시(5분)가 끝난 뒤부터 실패한다 |
| 뷰로 쓰기가 된다 | 옛 코드에서 이 테이블에 쓰는 것은 관리자(로컬)뿐이다. 전환 동안 옛 관리자를 띄우지 않는다 |
| 새 이름이 길어 파티션의 인덱스 이름이 63자에서 잘린다 | 날짜가 잘리고 번호가 붙는다(`…_idx1`, `…_idx2`). 오류는 없고, 파티션 관리 함수는 인덱스 이름을 쓰지 않는다 |
| 다른 브랜치가 옛 이름을 쓰고 있다 | 이 변경이 먼저 들어가면 그 브랜치의 `schema.sql` 과 엔티티가 부딪힌다. 백분위 작업은 `schema.sql` 에 테이블을 더하고 수집 대상 플레이어를 읽기만 하므로, 그 파일과 읽는 코드의 이름만 맞추면 된다(결정 9) |
| 알림 규칙을 보지 못했다 | 4.1 |

## 7. 사용자가 확인할 것

이 문서가 정한 것 가운데 사용자의 뜻과 다를 수 있는 것이다.

- 뷰를 수집 유형 하나에만 두고, 전투 수집이 몇 분 멈추는 것을 받아들인다(결정 6·7).
- NOT NULL 제약과 파티션 인덱스의 이름을 옛 이름으로 남긴다(결정 11).
- 백분위 작업과의 순서를 고정하지 않는다(결정 9).
- develop 에 쌓인 미배포 변경을 먼저 내보내고, 이 변경은 따로 릴리스한다(결정 13).
- 새 잡 이름은 `collectionPlayerSyncJob`, CronJob 항목은 `collection-player-sync` 다.

사용자만 할 수 있는 일은 셋이다. 4.1 의 운영 대조, 알림 규칙 확인, 적용할 날과 시간대 정하기다.

## 8. 만드는 사람에게 맡기는 것

- 마이그레이션 파일의 이름과 머리 주석. `V261114a` 처럼 대상, 배포 순서, 끊기는 구간, 되돌리는 문장을 주석으로 적는다.
- 5장의 5를 어떻게 볼지. 로컬 PostgreSQL 에 `ddl-auto: validate` 로 띄우는 방법과, 여섯 엔티티를 저장하고 읽는 실행을 돌리는 방법이 있다. 다른 테이블의 기존 어긋남 때문에 `validate` 가 멈추면 뒤의 방법을 쓴다.
- 코드 커밋의 순서와 단위.
- 주석의 문구.
- 되돌릴 때의 반대 방향 뷰를 어떻게 확인할지(4.5), 앞 판의 이미지를 올리는 방법.

## 9. 범위 밖

- 수집 대상 플레이어의 스냅샷 테이블을 새로 두는 일(백분위 작업).
- `stats_checkpoint` 의 이름.
- NOT NULL 제약과 파티션 인덱스의 이름 정리.
- 앱의 패키지, 워커의 설정 키, 관리자 API 의 경로(2026-12-07 에 끝났다).

## 부록 A. 로컬 확인 (2026-12-08)

`postgres:18.3` 컨테이너에 develop 의 `schema.sql` 과 `partition-manage.sql` 을 적용하고, `create_partitions(current_date - 45, 52)` 로 53일치를 만든 뒤 줄을 조금 넣어 확인했다. 줄이 거의 없고 다른 세션이 없는 DB 라, 시간은 운영의 추정치가 아니다.

### A.1 바꾸기 전

- 자식 파티션은 부모 넷 모두 54개다(기본 1 + 일 53).
- identity 시퀀스는 `stats_player_stats_player_id_seq` 등 넷이다.
- NOT NULL 제약의 이름은 `{부모}_{열}_not_null` 이고 자식도 부모와 같은 이름이다.

### A.2 부모 이름만 바꾸면

| 한 일 | `create_partitions(current_date, 8)` 의 결과 |
|---|---|
| 부모 넷의 이름과 함수의 배열만 바꿈 | `ERROR: relation "collection_rank_battle_default" does not exist` |
| 기본 파티션 넷까지 바꿈 | `ERROR: partition "collection_rank_battle_p_20261208" would overlap partition "stats_rank_battle_p_20261208"` |

- 깨지는 것은 이미 있는 날을 이름으로 찾지 못하는 경우다. 없는 날 하루만 만들면 성공했다.
- `drop_old_partitions` 는 부모 이름과 자식 이름의 꼬리로 찾으므로 옛 이름의 파티션도 지웠다.

### A.3 전체 이름 바꾸기

부록 B.1 을 적용했다. 오류 없이 커밋됐다.

| 확인 | 결과 |
|---|---|
| 줄 수 | 바꾸기 전과 같다 |
| `create_partitions(current_date, 8)` | 오류 없음. 새 이름의 파티션이 하루치(넷)만 생겼다. 기본 파티션에 있던 그날의 줄이 ID 그대로 옮겨졌다 |
| `drop_old_partitions(current_date, 44)` | 오류 없음. 가장 오래된 하루치(넷)가 지워졌다 |
| 부모에 ID 없이 넣기 | ID 가 이어서 붙고 맞는 파티션으로 갔다 |
| 뷰 읽기 | 옛 열 이름으로 줄이 나왔다 |
| 그대로인 것 | `stats_checkpoint`, 팀원 테이블의 전투 수치 열 일곱 |

**무엇이 따라오나**

| 한 일 | 따라온 것 | 따라오지 않은 것 |
|---|---|---|
| 테이블 이름 바꾸기 | 없음 | 인덱스, PK, NOT NULL 제약, 시퀀스의 이름 |
| 부모의 ID 열 이름 바꾸기 | 자식 216개의 열 이름, PK 와 NOT NULL 정의 안의 열 이름, 시퀀스의 소유 관계 | 제약·인덱스·시퀀스의 이름, 인덱스 안의 열 이름 표시 |
| PK 제약 이름 바꾸기 | 같은 이름의 PK 인덱스 | 자식 파티션의 PK 이름 |

- 파티션에서 열 이름을 직접 바꿀 수는 없다(`cannot rename inherited column`).
- 새 이름으로 처음부터 만든 DB 와 견주면 테이블, 열, PK, `uk_`·`ix_`, 시퀀스의 이름이 같다. 다른 것은 NOT NULL 제약 이름, 파티션의 인덱스·PK 이름, 인덱스 안의 열 이름 표시다(결정 11).

### A.4 락과 시간

| 항목 | 값 |
|---|---|
| 커밋 직전에 잡고 있던 락 | 253 |
| 그 가운데 AccessExclusive | 파티션 테이블(부모) 4, 테이블 218(파티션 216 + 일반 2), 시퀀스 4, 뷰 1 |
| `max_locks_per_transaction` / `max_connections` | 64 / 100 (기본값) |
| 시작부터 커밋 직전까지 | 24~34ms |

- 일 파티션을 오늘부터만 바꿔도 락은 253개였다. 파티션 이름까지만 바꾼 때는 테이블 락이 38개였고, 부모의 ID 열 이름을 바꾸자 218개가 됐다.

### A.5 뷰

- `stats_event_mode` 뷰로 insert 와 update 가 됐다. 읽기 전용이 아니다.
- 뷰의 열은 `stats_event_mode_id`, `event_mode_brawlstars_id`, `type`, `created_at`, `updated_at` 다섯이고, 옛 엔티티가 매핑한 열과 같다.

### A.6 실패할 때

| 경우 | 결과 |
|---|---|
| 같은 SQL 을 두 번 적용 | 첫 문장에서 `relation "stats_player" does not exist` 로 멈춘다. 바뀐 것이 없다 |
| 다른 세션이 부모에 넣고 트랜잭션을 연 채로 적용 | 약 3초 뒤 `canceling statement due to lock timeout` 으로 멈춘다. 바뀐 것이 없다 |

### A.7 되돌리기

부록 B.2 를 적용했다. 이름 목록이 처음과 같아졌다. 다른 것은 그 사이 지워진 날과 새로 만들어진 날에 딸린 것뿐이다. 옛 이름의 함수로 파티션 만들기와 지우기가 다시 돌았다.

## 부록 B. 로컬에서 적용해 본 SQL

운영의 이름과 대조하기 전의 것이다. 마이그레이션 파일은 이것을 바탕으로 만들고 4.1 의 결과에 맞춘다.

### B.1 바꾸기

```sql
begin;
set local lock_timeout = '3s';

-- 1. 테이블 여섯
alter table stats_player rename to collection_player;
alter table stats_event_mode rename to collection_event_mode;
alter table stats_rank_battle rename to collection_rank_battle;
alter table stats_rank_battle_team_player rename to collection_rank_battle_team_player;
alter table stats_result_battle rename to collection_result_battle;
alter table stats_result_battle_team_player rename to collection_result_battle_team_player;

-- 2. 기본 파티션 넷
alter table stats_rank_battle_default rename to collection_rank_battle_default;
alter table stats_rank_battle_team_player_default rename to collection_rank_battle_team_player_default;
alter table stats_result_battle_default rename to collection_result_battle_default;
alter table stats_result_battle_team_player_default rename to collection_result_battle_team_player_default;

-- 3. 일 파티션
do $$
declare
    parents text[] := array['collection_rank_battle', 'collection_rank_battle_team_player',
                            'collection_result_battle', 'collection_result_battle_team_player'];
    rec record;
    renamed int := 0;
begin
    for rec in
        select c.relname as old_name, regexp_replace(c.relname, '^stats_', 'collection_') as new_name
        from pg_inherits i
        join pg_class c on c.oid = i.inhrelid
        join pg_class p on p.oid = i.inhparent
        where p.relnamespace = 'public'::regnamespace
          and p.relname = any (parents)
          and c.relname ~ '^stats_.*_p_\d{8}$'
        order by array_position(parents, p.relname::text), c.relname
    loop
        execute format('alter table %I rename to %I', rec.old_name, rec.new_name);
        renamed := renamed + 1;
    end loop;
    raise notice 'daily partitions renamed: %', renamed;
end;
$$;

-- 4. ID 열. 부모에서만 바꾼다
alter table collection_player rename column stats_player_id to collection_player_id;
alter table collection_event_mode rename column stats_event_mode_id to collection_event_mode_id;
alter table collection_rank_battle rename column stats_rank_battle_id to collection_rank_battle_id;
alter table collection_rank_battle_team_player rename column stats_rank_battle_id to collection_rank_battle_id;
alter table collection_result_battle rename column stats_result_battle_id to collection_result_battle_id;
alter table collection_result_battle_team_player rename column stats_result_battle_id to collection_result_battle_id;

-- 5. 인덱스
alter index uk_stats_player__brawlstars_tag rename to uk_collection_player__brawlstars_tag;
alter index uk_stats_event_mode__event_mode_brawlstars_id rename to uk_collection_event_mode__event_mode_brawlstars_id;
alter index uk_stats_rank_battle__battle_date_battle_key rename to uk_collection_rank_battle__battle_date_battle_key;
alter index ix_stats_rank_battle__battle_date_event rename to ix_collection_rank_battle__battle_date_event;
alter index uk_stats_result_battle__battle_date_battle_key rename to uk_collection_result_battle__battle_date_battle_key;
alter index ix_stats_result_battle__battle_date_event rename to ix_collection_result_battle__battle_date_event;

-- 6. PK. 제약 이름을 바꾸면 인덱스 이름이 따라온다
alter table collection_player rename constraint stats_player_pkey to collection_player_pkey;
alter table collection_event_mode rename constraint stats_event_mode_pkey to collection_event_mode_pkey;
alter table collection_rank_battle rename constraint stats_rank_battle_pkey to collection_rank_battle_pkey;
alter table collection_rank_battle_team_player rename constraint stats_rank_battle_team_player_pkey to collection_rank_battle_team_player_pkey;
alter table collection_result_battle rename constraint stats_result_battle_pkey to collection_result_battle_pkey;
alter table collection_result_battle_team_player rename constraint stats_result_battle_team_player_pkey to collection_result_battle_team_player_pkey;

-- 7. identity 시퀀스
alter sequence stats_player_stats_player_id_seq rename to collection_player_collection_player_id_seq;
alter sequence stats_event_mode_stats_event_mode_id_seq rename to collection_event_mode_collection_event_mode_id_seq;
alter sequence stats_rank_battle_stats_rank_battle_id_seq rename to collection_rank_battle_collection_rank_battle_id_seq;
alter sequence stats_result_battle_stats_result_battle_id_seq rename to collection_result_battle_collection_result_battle_id_seq;

-- 8. 파티션 관리 함수 둘: partition-manage.sql 의 배열 두 줄을 새 이름 넷으로 바꾼 본문을 여기에 넣는다

-- 9. 옛 이름의 뷰
create view stats_event_mode as
select collection_event_mode_id as stats_event_mode_id,
       event_mode_brawlstars_id,
       type,
       created_at,
       updated_at
from collection_event_mode;
-- 뷰의 소유자와 읽기 권한을 collection_event_mode 와 맞추는 문장이 여기에 든다(결정 14). 로컬에서 해 보지 않았다

commit;
```

- 로컬에서는 6의 `collection_event_mode` 한 줄만 `alter index stats_event_mode_pkey rename to collection_event_mode_pkey` 로 적용했다. 인덱스 이름을 바꾸면 제약 이름이 따라오는지 보려던 것이고, 따라왔다. 이 테이블에 `rename constraint` 를 쓰는 모양은 되돌리기(B.2 의 2)에서 적용해 확인했다.
- 8의 함수 본문은 `partition-manage.sql` 에서 테이블 이름 배열 두 줄만 다르다.

### B.2 되돌리기

```sql
begin;
set local lock_timeout = '3s';

-- 0. 옛 이름의 뷰가 남아 있으면 먼저 지운다. 4.3 의 6 뒤에는 없다
drop view if exists stats_event_mode;

-- 1. identity 시퀀스
alter sequence collection_player_collection_player_id_seq rename to stats_player_stats_player_id_seq;
alter sequence collection_event_mode_collection_event_mode_id_seq rename to stats_event_mode_stats_event_mode_id_seq;
alter sequence collection_rank_battle_collection_rank_battle_id_seq rename to stats_rank_battle_stats_rank_battle_id_seq;
alter sequence collection_result_battle_collection_result_battle_id_seq rename to stats_result_battle_stats_result_battle_id_seq;

-- 2. PK
alter table collection_player rename constraint collection_player_pkey to stats_player_pkey;
alter table collection_event_mode rename constraint collection_event_mode_pkey to stats_event_mode_pkey;
alter table collection_rank_battle rename constraint collection_rank_battle_pkey to stats_rank_battle_pkey;
alter table collection_rank_battle_team_player rename constraint collection_rank_battle_team_player_pkey to stats_rank_battle_team_player_pkey;
alter table collection_result_battle rename constraint collection_result_battle_pkey to stats_result_battle_pkey;
alter table collection_result_battle_team_player rename constraint collection_result_battle_team_player_pkey to stats_result_battle_team_player_pkey;

-- 3. 인덱스
alter index uk_collection_player__brawlstars_tag rename to uk_stats_player__brawlstars_tag;
alter index uk_collection_event_mode__event_mode_brawlstars_id rename to uk_stats_event_mode__event_mode_brawlstars_id;
alter index uk_collection_rank_battle__battle_date_battle_key rename to uk_stats_rank_battle__battle_date_battle_key;
alter index ix_collection_rank_battle__battle_date_event rename to ix_stats_rank_battle__battle_date_event;
alter index uk_collection_result_battle__battle_date_battle_key rename to uk_stats_result_battle__battle_date_battle_key;
alter index ix_collection_result_battle__battle_date_event rename to ix_stats_result_battle__battle_date_event;

-- 4. ID 열
alter table collection_player rename column collection_player_id to stats_player_id;
alter table collection_event_mode rename column collection_event_mode_id to stats_event_mode_id;
alter table collection_rank_battle rename column collection_rank_battle_id to stats_rank_battle_id;
alter table collection_rank_battle_team_player rename column collection_rank_battle_id to stats_rank_battle_id;
alter table collection_result_battle rename column collection_result_battle_id to stats_result_battle_id;
alter table collection_result_battle_team_player rename column collection_result_battle_id to stats_result_battle_id;

-- 5. 일 파티션. 새 이름으로 만들어진 것도 함께 돌린다
do $$
declare
    parents text[] := array['collection_rank_battle', 'collection_rank_battle_team_player',
                            'collection_result_battle', 'collection_result_battle_team_player'];
    rec record;
begin
    for rec in
        select c.relname as old_name, regexp_replace(c.relname, '^collection_', 'stats_') as new_name
        from pg_inherits i
        join pg_class c on c.oid = i.inhrelid
        join pg_class p on p.oid = i.inhparent
        where p.relnamespace = 'public'::regnamespace
          and p.relname = any (parents)
          and c.relname ~ '^collection_.*_p_\d{8}$'
        order by array_position(parents, p.relname::text), c.relname
    loop
        execute format('alter table %I rename to %I', rec.old_name, rec.new_name);
    end loop;
end;
$$;

-- 6. 기본 파티션 넷
alter table collection_rank_battle_default rename to stats_rank_battle_default;
alter table collection_rank_battle_team_player_default rename to stats_rank_battle_team_player_default;
alter table collection_result_battle_default rename to stats_result_battle_default;
alter table collection_result_battle_team_player_default rename to stats_result_battle_team_player_default;

-- 7. 테이블 여섯
alter table collection_player rename to stats_player;
alter table collection_event_mode rename to stats_event_mode;
alter table collection_rank_battle rename to stats_rank_battle;
alter table collection_rank_battle_team_player rename to stats_rank_battle_team_player;
alter table collection_result_battle rename to stats_result_battle;
alter table collection_result_battle_team_player rename to stats_result_battle_team_player;

-- 8. 파티션 관리 함수 둘을 옛 이름 배열로 다시 만든다

-- 9. 새 이름의 뷰. 새 판의 core-api 파드가 사라진 뒤 지운다(4.5 의 4)
create view collection_event_mode as
select stats_event_mode_id as collection_event_mode_id,
       event_mode_brawlstars_id,
       type,
       created_at,
       updated_at
from stats_event_mode;
-- 뷰의 소유자와 읽기 권한을 stats_event_mode 와 맞추는 문장이 여기에 든다(결정 14 를 거꾸로). 로컬에서 해 보지 않았다

commit;
```

- 로컬(A.7)에서는 0 을 `if exists` 없이 적용했고, 9 는 없었다. 0 의 `if exists` 와 9 의 뷰 · 권한은 해 보지 않았다.
