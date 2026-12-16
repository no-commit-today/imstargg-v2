# 전체 수집 전투 운영

core-worker 의 스케줄(`app.schedule.collection-full-battle`)이 수집 대상 플레이어 풀(`stats_player`)에서 플레이어를 뽑아 전투 기록을 받고, 7일 안의 전투를 수집 필터 없이 저장한다. 헤더는 `collection_full_battle`(줄 하나가 전투 하나), 팀원 줄은 `collection_full_battle_team_player`(줄 하나가 브롤러 하나)다. **운영 프로필만 켠다**(core-worker 1.5.2 부터). 설계는 [필터 없는 수집 전투 설계](../../docs/superpowers/specs/2026-12-13-collection-battle-full-design.md)에 있다.

이 문서에서 판을 이렇게 부른다.

- **이 판**: 통계 대상 표시(계획 A)와 이 문서의 수집(계획 B)을 함께 넣은 core-worker · core-batch 판이다. 둘은 **한 릴리스로 나간다.** 계획 A 만 따로 낸 이미지는 없다. 등록 잡의 스텝이 여섯이고 파티션 잡의 스텝이 넷이다. 표시는 [통계 대상 표시](stats-battle-data-strategy.md#11-수집-대상-플레이어와-통계-대상-표시)에 있다.
- **계획 A 판**: 이 판에서 전체 수집을 끈 상태다. 따로 있는 이미지가 아니다. core-worker 1.5.0 · 1.5.1 은 기본이 꺼짐이라 이 상태였다.
- **이전 판**: 이 판 앞의 이미지(core-worker 1.4.0 · core-batch 1.6.0 등)다. 표시를 모른다.

## 1. 무엇이고 무엇이 아닌가

- **표본이다.** 모든 전투를 받는 전수가 아니다. 저장하는 양은 호출량 설정 하나로 정해진다. 시작값은 파드당 12초에 한 명, 파드 둘에 하루 14,400 호출이다(통계 수집의 1%).
- **통계 배치는 이 테이블을 읽지 않는다.** 통계 원본(`stats_result_battle`, `stats_rank_battle`)과 따로다. 같은 전투가 두 쪽에 함께 있을 수 있다. 이 수집으로 통계 원본에 쌓이는 전투는 늘지 않는다.
- 읽는 곳은 둘이다. 사람이 쓰는 분석 SQL(콘텐츠 분석)과 등록 잡(참가자 태그를 풀에 표시 없이 넣는다. 6절)이다.
- **게임 전체의 고른 표본이 아니다.** 풀에 있는 플레이어의 전투 기록에서 나온다. 풀 안의 참가자가 많은 전투(쇼다운 10명)와 전투 기록에 오래 남는 전투(적게 하는 사람의 전투)가 더 잘 잡힌다. 같은 모드 · 좁은 트로피 구간 안의 비율 비교에는 그대로 쓴다. 모드 사이의 비중을 말할 때는 이 기울기를 알고 쓴다.
- **봇 전투가 섞여 있다.** 트로피 0 ~ 1999 의 일반전에는 봇이 상대인 전투가 많다. 가리지 않고 저장한다. 통계의 봇 판정([봇 전투 제외](stats-battle-data-strategy.md#55-봇-전투-제외))은 1000 ~ 1999 의 3대3 과 쇼다운에서 맞춘 규칙이다. 1000 미만에 그대로 맞는지는 모른다.
- **봇 슬롯의 태그가 풀에 들어온다.** 빈 계정이거나 실제 계정이다. 그래서 첫 방문이 404 로 끝나는 호출이 는다. 요약 로그의 `notFound` 로 본다.
- **7일 넘은 전투는 받지 않는다.** 전투 시각이 정확히 7일 전이어도 받지 않는다(통계 수집과 같은 경계). 그 전투의 참가자 태그도 들어오지 않는다.

## 2. 읽는 법

### 줄의 단위

- 헤더 한 줄이 전투 하나다. 키는 `(battle_date, battle_key)` 다. `battle_key` 는 전투 시각과 응답의 모든 참가자 태그(플레이어마다 한 번)의 해시다. 어느 참가자의 기록에서 받아도 같은 키라 한 줄로 모인다. 순위형도 그렇다.
- 팀원 줄 한 줄이 브롤러 하나다. 좌표는 `team_idx`, `player_idx`, `brawler_idx` 다. 모두 0 부터이고 응답의 순서다.
  - **플레이어 단위**(참가자 수, 태그, 이름, 수치 `stats_*`, 밴 `banned_brawler_*`)는 `brawler_idx = 0` 인 줄로 센다.
  - **브롤러 단위**(픽, `brawler_trophy_change`)는 모든 줄로 센다.
  - 수치와 밴은 `brawler_idx = 0` 줄에만 적는다. 순번 1 이상에서는 NULL 이라 조건을 빠뜨려도 합과 평균은 맞다. 참가자 수만 는다.
- 팀 없이 플레이어 목록으로 온 응답(쇼다운 솔로 등)은 플레이어마다 한 명짜리 팀이다. `team_idx` 가 응답의 플레이어 순서이고 `player_idx` 는 0 이다.
- `has_brawler_list` 는 어느 플레이어든 브롤러를 배열로 받은 전투다. 길이 1 배열로 온 전투도 참이다. 표본에서는 듀얼(모드 24)뿐이었다. 다른 모드가 배열로 와도 그대로 저장된다.

### 수집자가 본 값

- `result`, `battle_rank`, `trophy_change` 는 수집자(`player_brawlstars_tag`)가 본 값이다. 다른 참가자의 기록에서 같은 전투를 다시 받아도 다시 넣지 않는다. 뒤에 본 사람의 값은 남지 않는다.
- 다른 팀의 결과 · 순위를 내는 규칙은 확인한 모드에만 쓴다.
  - 쇼다운 솔로 · 듀오 · 트리오: 팀의 순번 + 1 이 그 팀의 순위다.
  - 두 팀 결과형: 수집자가 든 팀의 반대가 상대 팀의 결과다.
  - 그 밖의 모드(친선의 여느 인원, `lastStand` 등)는 확인하지 않았다. 수집자의 팀 값만 쓴다.

### NULL 의 뜻

- NULL 은 응답에 그 값이 없었다는 뜻이다. 0 이나 빈 문자열로 바꾸지 않는다. 그래서 트로피 변화 0 과 트로피 변화 없음이 갈린다. 통계 원본은 트로피 변화 · 경기 시간이 없으면 0 을 넣으므로 두 테이블의 같은 열을 그대로 견주지 않는다.
- NULL 일 수 있는 헤더 열: `event_map`, `mode`, `type`, `result`, `battle_rank`, `duration`, `trophy_change`, `star_player_brawlstars_tag`, `level_brawlstars_id`, `level_name`. 난이도(`level_*`)는 `lastStand` 처럼 `type` 이 없는 전투에만 왔다.
- NULL 일 수 있는 팀원 줄 열: `brawler_name`, `brawler_trophy_change`(표본에서는 배열로 온 브롤러에만 왔다), 수치 다섯(묶음째), 모드 수치 둘(`stats_mode_stat_type` · `stats_mode_stat_value`, 묶음째), 밴 둘(`banned_brawler_brawlstars_id` · `banned_brawler_name`).
  - 모드 수치의 종류가 없거나 빈 문자열이면 종류와 값을 모두 NULL 로 둔다.
  - 번호가 0 인 밴(빈 객체)은 밴이 없는 것으로 보고 둘 다 NULL 로 둔다. 번호가 있고 이름이 없으면 이름만 NULL 이다. 밴을 셀 때는 번호로 센다.
  - 묶음 안의 값 하나만 빠진 응답은 그 값이 0 으로 들어간다. 응답 클래스가 그렇게 읽는다. 표본 142,911판에는 없었다.

### 통계 원본과 키로 잇기

- 결과형은 두 테이블의 키가 같은 방식이다.
- 순위형은 전투 날짜 **2026-12-10 부터**(`CollectionEventModeType.RANK_LOBBY_START_DATE`)만 잇는다. 통계 원본의 순위형 키는 그날부터 로비의 모든 태그로 만든다. 그 앞은 자기 팀의 태그로 만들어 키가 다르다.
- 단서: 순위형 전투에 브롤러 배열(길이 2 이상)이 오면 두 쪽의 태그 목록이 달라진다. 이 테이블은 플레이어마다 태그를 한 번 넣고, 통계 원본의 로비 키는 브롤러마다 펼친 태그로 만든다. 그런 전투는 관찰된 적이 없다. 지금의 수집 필터는 브롤러를 펼친 전투를 통계 원본에 넣지 않는다.

```sql
-- 모드별 플레이어 수(플레이어 단위는 brawler_idx = 0)
select h.event_mode_brawlstars_id, count(*) as players
from collection_full_battle h
join collection_full_battle_team_player p
  on p.battle_date = h.battle_date and p.collection_full_battle_id = h.collection_full_battle_id
where h.battle_date = :d and p.brawler_idx = 0
group by h.event_mode_brawlstars_id
order by players desc;
```

## 3. 수집과 요약 로그

- 틱(`interval` 12초)마다 풀 전체에서 `ACTIVE` 인 플레이어를 `player-count`(1)명 뽑는다. **표시를 가리지 않는다.** 뽑는 방법(정확히 일치하는 ID, 한 틱의 읽기 3번까지)은 [통계 수집의 뽑기](stats-battle-data-strategy.md#112-통계-수집의-뽑기)와 같다.
- 틱은 전용 실행기에서 돈다. 앞 틱이 돌고 있으면 그 틱은 넘긴다. 뽑은 플레이어는 한 명씩 차례로 부른다.
- 응답에서 바로 줄을 만든다. 만들 수 없는 전투(팀도 플레이어도 없거나 비었다, 브롤러가 없거나 빈 배열이다)는 **그 전투만** 건너뛰고 센다. 건너뛸 때마다 수집자 태그 · 전투 시각과 예외(메시지에 응답이 실린다)를 warn 로그로 남긴다. 같은 호출의 나머지 전투는 저장한다.
- 이미 있는 키는 넣지 않는다. 한 호출의 헤더와 팀원 줄은 한 트랜잭션이다. 두 파드가 같은 전투를 함께 넣어 유니크 키에 걸리거나 일시적인 DB 오류가 나면 100ms 뒤 다시 한다. 모두 3번 시도한다(다시 2번). 그래도 실패하면 그 호출의 전투는 버린다. 팀원 줄 없는 헤더는 남지 않는다.
- 404 는 그 줄의 상태를 전투 기록 없음으로 바꾼다. 503 은 점검을 등록해 모든 수집이 함께 멈춘다([점검](brawlstars-api-maintenance.md)). 등록이 실패해도 503 은 점검으로 센다. 등록은 다음 503 이 다시 한다. 429 를 받으면 그 틱의 남은 플레이어를 부르지 않는다. 지금은 한 틱에 한 명이라 남은 호출이 없다.

`summary-interval`(5분)마다 파드마다 한 줄을 남기고 센 값을 0 으로 되돌린다. 센 것이 없으면 남기지 않고 창도 되돌리지 않는다. 그 구간은 다음 줄의 `elapsedMs` 에 든다.

```
[전체 전투 수집] 요약 ticks=<n> skippedTicks=<n> maintenanceTicks=<n> firstReadShortageTicks=<n> shortageTicks=<n> failedTicks=<n> requests=<n> notFound=<n> tooManyRequests=<n> underMaintenance=<n> failed=<n> writeFailed=<n> receivedBattles=<n> unbuildableBattles=<n> insertedBattles=<n> retries=<n> candidateIds=<n> candidatePlayers=<n> targetPlayers=<n> targetRate=<0.00|-> elapsedMs=<n>
```

| 키 | 뜻 | 평소(파드 하나, 5분) |
|---|---|---|
| `ticks` | 뽑기를 한 틱. 넘긴 틱, 점검으로 쉰 틱, 던진 틱은 들지 않는다 | 25(300초 ÷ 12초) |
| `skippedTicks` | 앞 틱이 아직 돌고 있어 넘긴 틱 | 0 |
| `maintenanceTicks` | 공식 API 점검 중이라 쉰 틱 | 0 |
| `firstReadShortageTicks` | 첫 읽기로 차지 않아 다시 읽은 틱 | 0 에 가깝다 |
| `shortageTicks` | 다시 읽고도 모자란 채 끝난 틱 | 0 |
| `failedTicks` | 틱 전체가 던졌다(점검 확인이나 뽑기의 DB 오류). `틱 처리 실패`(error)와 함께 남는다. 실행기가 틱을 받지 못한 것(끄는 중의 거절 등, `틱을 넘기지 못했다` warn)도 든다 | 0 |
| `requests` | 보낸 시도. 플레이어마다 한 번이다. 성공이 아니면 아래 다섯(`notFound` · `tooManyRequests` · `underMaintenance` · `failed` · `writeFailed`) 가운데 하나에 든다. 제한기가 허가를 주지 않아 실제로 나가지 않은 호출도 `failed` 와 함께 든다(운영 제한기는 오래 기다린 뒤에야 거절해 드물다). 기다린 시간은 `elapsedMs` 에 든다 | 25 |
| `notFound` | battlelog 404. 그 줄의 상태를 전투 기록 없음으로 바꾼다 | 봇 슬롯 태그가 들어오며 는다 |
| `tooManyRequests` | 429. 그 틱의 남은 플레이어를 부르지 않는다 | 0 |
| `underMaintenance` | 503. 점검을 등록하고 그 틱의 남은 플레이어를 부르지 않는다. 등록이 실패해도 여기에 든다. 다음 틱부터 `maintenanceTicks` 로 센다 | 0 |
| `failed` | 그 밖의 응답 오류, 통신 실패, 응답을 읽지 못함, 404 를 받고 상태를 바꾸지 못함 | 0 에 가깝다 |
| `writeFailed` | 받았지만 저장하지 못했다. 재시도를 다 쓴 유니크 충돌 · 일시 오류와, 다시 하지 않는 DB 오류다. 그 호출의 전투는 버리고 **남은 플레이어는 계속 부른다** | 0 |
| `receivedBattles` | 응답에서 **만든** 전투 수(성공과 `writeFailed` 호출). 7일 넘은 전투와 이미 있는 전투도 든다 | `insertedBattles` 보다 큰 것이 정상 |
| `unbuildableBattles` | 만들 수 없어 건너뛴 전투. 응답의 전투 = `receivedBattles + unbuildableBattles` 다 | 0 |
| `insertedBattles` | 새로 넣은 헤더 수 | 0 이 아니다 |
| `retries` | 저장을 다시 한 수. 저장이 실패한 호출은 그때까지 다시 한 수로 든다(재시도를 다 썼으면 2, 다시 한 뒤 다시 하지 않는 오류가 나면 그때까지의 수) | 0 에 가깝다 |
| `candidateIds` | 고른 ID 의 수. 다시 읽은 것도 더한다 | |
| `candidatePlayers` | 그 가운데 풀에 줄이 있던 수 | |
| `targetPlayers` | 그 가운데 `ACTIVE` 인 수(표시는 가리지 않는다) | |
| `targetRate` | `targetPlayers ÷ candidateIds`, 소수 둘째 자리. `candidateIds` 가 0 이면 `-` | 0.85 안팎(2026-12-13 의 풀: `ACTIVE` 1,195.7만 ÷ 가장 큰 ID 1,411.9만) |
| `elapsedMs` | 앞 요약을 남긴 때부터 이 요약까지의 실제 경과 시간(ms). 첫 줄은 워커가 셈을 시작한 때(뜬 때)부터다. 요약을 남기지 않은 구간도 다음 줄에 든다 | 300,000 안팎 |

- 예정된 틱은 로그에 없다. `elapsedMs ÷ interval` 로 낸다(5분이면 25).
- 키 이름과 차례는 바꾸지 않는다. 새 키는 끝에 더한다. 5절의 표가 이 키로 계산한다.
- 모든 로그는 `[전체 전투 수집]` 으로 시작한다.
  - info: 요약, `battlelog 없음(404) — 수집 제외 tag=…`.
  - warn: `API 점검 중 감지 tag=…`, `점검 등록 실패 — 이 틱은 점검으로 멈춘다`, `인터럽트되어 남은 플레이어를 부르지 않는다`, `API 오류 status=… tag=…`, `API 통신 실패 tag=…`, `만들 수 없는 전투를 건너뛴다 tag=… battleTime=…`(예외 메시지에 응답이 실린다), `틱을 넘기지 못했다`, `요약을 남기지 못했다`.
  - error: `틱 처리 실패`, `저장 실패 tag=…`, `처리 실패 tag=…`.
  - 로그 없음: 넘긴 틱, 점검으로 쉰 틱. 요약의 수로만 보인다.

## 4. 켜기

### 켜기 전 확인

1. **이 판이 운영에 있다.** 처음에는 전체 수집을 끈 채 잰 7일의 기준이 통과한 뒤 켜기로 했는데, 2026-12-17 에 사용자가 7일을 채우지 않고 켜기로 정했다. 그래서 켜기 전의 값은 12-14 밤부터 켠 때까지의 요약 로그뿐이다. 기준은 [운영 반영 뒤 7일의 기준](stats-battle-data-strategy.md#114-운영-반영-뒤-7일의-기준)이다. 켜기 전에는 등록 잡의 전체 수집 스텝이 빈 테이블을 읽어 표시 없는 줄을 넣지 않는다.
2. **새 테이블 둘의 파티션이 `오늘 − 7` 부터 `오늘 + 7` 까지 있다.** 아래 첫 문장이 0줄이어야 한다. 줄이 나오면 마이그레이션 끝의 문장(`select create_collection_full_battle_partitions(…)`)을 다시 돌린다. 있는 파티션은 건너뛴다. 지난 날짜의 파티션이 없으면 그 날짜의 전투가 기본 파티션에 들어가고, 지우는 함수는 기본 파티션을 지우지 않는다.
3. **기본 파티션이 0줄이다.** 아래 둘째 문장이다.

```sql
-- 없는 일 파티션(0줄이어야 한다)
select d::date as missing_date, t.table_name
from generate_series((now() at time zone 'Asia/Seoul')::date - 7,
                     (now() at time zone 'Asia/Seoul')::date + 7, interval '1 day') d
cross join (values ('collection_full_battle'), ('collection_full_battle_team_player')) t(table_name)
where not exists (
    select 1
    from pg_inherits i
    join pg_class c on c.oid = i.inhrelid
    join pg_class p on p.oid = i.inhparent
    where p.relname = t.table_name
      and c.relname = t.table_name || '_p_' || to_char(d, 'YYYYMMDD')
)
order by 1, 2;

-- 기본 파티션의 줄(둘 다 0 이어야 한다)
select (select count(*) from collection_full_battle_default) as header_rows,
       (select count(*) from collection_full_battle_team_player_default) as team_player_rows;
```

### 배포 차례

1. 운영 DB 에 `V261213__add_stats_player_statistics_target.sql` 과 `V261214a__create_collection_full_battle.sql` 을 둘 다 적용한다. V261213 의 주의는 [배포와 되돌리기](stats-battle-data-strategy.md#116-배포와-되돌리기)에 있다. V261214 는 **이 판의 core-batch 가 처음 도는 02:00 파티션 잡보다 먼저** 한다. 늦으면 그 잡의 새 스텝(`collectionFullBattlePartitionCreateStep`)이 함수를 찾지 못해 잡이 실패한다. 앞의 두 스텝(통계 원본)은 이미 끝나 있어 통계 원본은 그대로다. 09:00 등록 잡도 새 테이블이 없으면 다섯째 스텝에서 실패한다.
2. 위의 켜기 전 확인 2 · 3 을 본다.
3. core-worker 와 core-batch 를 릴리스한다. 수집은 꺼져 있다. 다음 날 02:00 파티션 잡의 `전체 수집 전투 파티션 생성 완료` 로그를 본다.
4. 켜기 직전에 켜기 전 확인 2 · 3 을 다시 본다.
5. 켠다(아래).

### 켜고 끄기

- **켜기**: core-worker 1.5.2 부터 운영 프로필의 기본값이 켜짐이다. 배포하면 켜진다. 환경 변수로 꺼 둔 것을 다시 켤 때는 그 환경 변수를 뺀다. 스케줄러는 조건부 빈이라 파드가 바뀌어야 켜진다. 두 파드가 모두 바뀐 것을 본다.
- 켠 뒤 파드마다 5분 남짓 지나 첫 `[전체 전투 수집] 요약` 이 나오는지 본다. 첫 요약은 파드가 뜬 뒤 한 요약 주기가 지나야 나오므로 5분이 조금 넘어도 정상이다. 10분이 지나도 없으면 켜지지 않은 것이다.
- **끄기**: 배포 값(`imstargg-deploy/apps/prod/core-worker/values.yaml`)의 `deployment.env` 에 `APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED` 를 `"false"` 로 더해 워커를 다시 띄운다. 새 호출이 멈춘다. 테이블은 마지막 전투 날짜에서 15일 뒤 파티션 잡이 지워 빈다. 자세한 차례는 7절이다.
- 호출량(`interval`, `player-count`)을 올리는 것은 켠 날의 전투 날짜가 `d−7` 로 다시 읽힌 것(켠 뒤 8일째의 등록 잡)을 확인한 뒤 사용자가 정한다. 그때 보관, 압축, 파일 내보내기를 함께 본다.

## 5. 켠 뒤 사흘 동안 보는 표

사흘 뒤 이 표로 계속할지 정한다.

**먼저 "넣고 있다"를 본다.** `insertedBattles` 가 0 이면 넘긴 틱 0, 표시 없는 플레이어 0건, 기본 파티션 0줄은 아무 뜻이 없다. 요약 로그가 없는 구간은 0 으로 치지 않는다. 실패한 틱도 세므로 요약이 없는 구간은 파드가 없었거나 꺼져 있던 것이다.

- 첫 요약의 `elapsedMs` 에는 기동 시간이 조금 든다. 스케줄 스레드가 밀리면 요약 줄이 5분마다 나오지 않을 수 있다. 그래서 빠진 구간은 줄 수로 세지 않고, 파드마다 Σ`elapsedMs` 를 그 사이의 벽시계 시간과 견줘 본다.

| 재는 것 | 다음으로 가는 값 | 넘으면 | 보는 곳 |
|---|---|---|---|
| 전체 수집이 실제로 넣고 있는가 | `insertedBattles` 가 0 이 아니다. 요약이 빠진 구간이 없다 | 아래의 0건 · 0줄 기준을 믿지 않는다. 원인을 본다 | `[전체 전투 수집] 요약` |
| 통계 수집의 호출 수와 모자란 틱 | 예정 호출 수((`elapsedMs` ÷ `interval` − `maintenanceTicks`) × `player-count`)의 99% 이상. 모자란 틱 0.1% 아래 | 끈다 | `[배틀 통계 축적] 요약` 의 식([통계 수집의 요약 로그](stats-battle-data-strategy.md#113-통계-수집의-요약-로그)) |
| 통계 수집의 뽑기 적중률 | 적어 둔다. 날마다 내려간다 | 모자란 틱이 생기면 뽑기를 먼저 고친다 | `[배틀 통계 축적] 요약` 의 `Σ targetPlayers ÷ Σ candidateIds` |
| 429 와 갱신 지연 | 계획 A 의 7일 값과 같다 | 끈다 | 두 요약의 `tooManyRequests` 와, 429 를 따로 세지 않는 갱신 · 스냅샷 수집의 로그. 갱신의 429 는 갱신 실행기의 **error** 로그(`[플레이어 갱신] 실패 tag=…` · `[클럽 갱신] 실패 tag=…`)이고, 스냅샷 수집의 429 는 warn 로그(`[플레이어 스냅샷 수집] 받기 실패 tag=…`)다. 갱신 지연은 기준선을 잰 방법(갱신 테이블의 요청에서 실행까지의 대기, 워커의 소비 로그)으로 잰다 |
| 전체 수집의 넘긴 틱 | 예정 틱의 1% 미만 | 원인을 본다(DB 연결, 쓰기 시간) | `skippedTicks ÷ (elapsedMs ÷ interval)` |
| 스냅샷에 든 표시 없는 플레이어 | 0건 | **끄고 원인을 본다.** 실패 조건이다 | 아래 SQL |
| 새 테이블 둘의 기본 파티션 | 0줄 | 파티션을 만들고 줄을 옮긴다(아래) | 4절의 둘째 SQL |
| 만들 수 없던 전투 | 0건 | 새 응답 모양이다. warn 로그의 응답으로 그 전투를 읽는 규칙을 고친다 | `unbuildableBattles`, `만들 수 없는 전투를 건너뛴다 tag=… battleTime=…`(warn, 예외 메시지에 응답이 실린다) |
| 전체 수집의 실패 | `writeFailed` · `failed` · `failedTicks` 가 0 | error · warn 로그의 원인을 본다. `DataIntegrityViolationException` 은 유니크 충돌만이 아니다. 길이 · NOT NULL 같은 다시 해도 같은 위반도 재시도를 다 쓴 뒤 그 호출의 전투를 버리고 `writeFailed` 로 든다 | 요약의 세 키, `저장 실패 tag=…` · `처리 실패 tag=…` · `틱 처리 실패`(error)와 `API 오류` · `API 통신 실패`(warn) |
| 쓰기가 끝난 날짜의 새 테이블 태그(순번 0) 가운데 풀에 없는 것 | 0건. 켠 뒤 8일째부터 볼 수 있다 | 등록 잡을 그 날짜로 다시 돌린다(6절) | 아래 SQL |
| 등록 잡 시간 | 40분 안 | 묶어 넣기를 먼저 한다 | 잡 시간, `[statsPlayerSyncJob] 요약` 여섯 줄의 `tagReadMs` · `existingReadMs` · `writeMs` |
| 백분위 잡 시간 | 계획 A 의 7일 값과 같다 | 원인을 본다 | `[playerPercentileJob]` 의 `elapsedMs`([player-percentile.md](player-percentile.md)) |
| 통계 원본의 하루 헤더 수 | 같은 요일 값에서 ±10% 안(보조) | 위의 수들과 함께 원인을 본다 | DB |
| 새 테이블의 하루 크기 | 0.5 ~ 0.7GB 안팎(계산값) | 올릴 때의 용량을 다시 낸다 | 아래 SQL |
| 풀의 하루 순증(표시 · 표시 없음 따로) | 적어 둔다. 표시 없음은 처음에 하루 약 29만으로 계산했다 | 풀 크기의 어림을 다시 낸다 | `[statsPlayerSyncJob] 요약` 여섯 줄. 표시된 순증 = 스텝 1 ~ 4 의 `inserted` 합 + `marked` 합. 표시 없는 순증 = 스텝 5 · 6 의 `inserted` 합 − 스텝 1 ~ 4 의 `marked` 합(표시를 켠 줄은 표시 없는 줄에서 옮겨 간다). `inserted` · `marked` 는 flush 뒤 커밋 전에 센다. 실패한 스텝의 요약은 롤백된 줄까지 셀 수 있으니 순증 계산에 쓰지 않는다 |

- **스냅샷에 든 표시 없는 플레이어**: 스냅샷 테이블을 풀과 플레이어 ID 로 잇고 표시가 꺼진 줄을 센다. 0 이어야 한다. 백분위 값 테이블도 같은 방법으로 본다.
- **새 테이블 태그 가운데 풀에 없는 것**: 쓰기가 끝난 날짜(09시 등록 잡이 끝난 뒤의 `오늘 − 8`)의 순번 0 팀원 줄의 태그 가운데 풀에 줄이 없는 것을 센다. 0 이어야 한다. `오늘 − 7` 을 보면 그 날짜를 `d−7` 로 읽을 다음 날 잡이 아직 돌지 않아 거짓으로 실패한다.
- **기본 파티션에 줄이 있으면**: 그 날짜로 `select create_collection_full_battle_partitions('<날짜>', 0);` 을 돌린다. 파티션을 만들면서 기본 파티션의 그 날짜 줄을 새 파티션으로 옮긴다.
- **기본 파티션 0줄은 사흘 뒤에도 계속 본다.** 파티션 잡이 8일 넘게 멈췄다 되살아나면 그 사이 날짜의 줄이 기본 파티션에 남고, 지우는 함수는 기본 파티션을 지우지 않는다.

```sql
-- 스냅샷 · 백분위 값에 든 표시 없는 플레이어(둘 다 0 이어야 한다)
select (select count(*)
        from collection_player_snapshot s
        join stats_player p on p.stats_player_id = s.collection_player_id
        where not p.statistics_target) as snapshot_unmarked,
       (select count(*)
        from player_percentile_value v
        join stats_player p on p.stats_player_id = v.collection_player_id
        where not p.statistics_target) as percentile_value_unmarked;

-- 쓰기가 끝난 날짜의 새 테이블 태그 가운데 풀에 없는 것(0 이어야 한다). :d 는 오늘 − 8
select count(distinct tp.brawlstars_tag) as missing_tags
from collection_full_battle_team_player tp
where tp.battle_date = :d
  and tp.brawler_idx = 0
  and not exists (select 1 from stats_player p where p.brawlstars_tag = tp.brawlstars_tag);

-- 새 테이블의 날짜별 크기(본체 + 인덱스, 헤더와 팀원 줄의 합)
select substring(c.relname from '_p_(\d{8})$') as battle_date,
       pg_size_pretty(sum(pg_total_relation_size(c.oid))) as total_size
from pg_inherits i
join pg_class c on c.oid = i.inhrelid
join pg_class p on p.oid = i.inhparent
where p.relname in ('collection_full_battle', 'collection_full_battle_team_player')
  and c.relname ~ '_p_\d{8}$'
group by 1
order by 1;
```

## 6. 등록 잡

등록 잡(`statsPlayerSyncJob`, 09:00 KST, `date` = 어제)의 스텝 다섯 · 여섯이 이 테이블을 읽는다. 스텝 표는 [등록 잡](stats-battle-data-strategy.md#115-등록-잡-statsplayersyncjob)에 있다.

- 전체 수집 전투의 태그(`brawler_idx = 0` 줄)를 **표시 없이** 넣는다. 풀에 없는 태그만 넣고, 있는 줄은 표시가 켜졌든 꺼졌든 건드리지 않는다. 그래서 이 두 스텝의 `marked` 는 늘 0 이다.
- 통계 원본 스텝 넷이 먼저 돈다. 같은 실행에서 두 쪽에 다 나온 태그는 표시된 채 들어간다.
- 실패 알림을 받으면 **같은 `date` 로 잡 전체를 다시 돌린다.** 여러 번 돌려도 결과가 같다.
- **다시 돌릴 수 있는 시간은 6일 17시간이다.** 전투 날짜 `D` 의 늦은 태그는 `D + 8` 의 09시 잡(`date` = `D + 7`)이 `d−7` 로 읽는다. 그 파티션은 `D + 15` 의 02시 파티션 잡이 지운다. 그 사이에 `date` = `D + 7` 로 다시 돌린다.
- 앞 스텝이 되풀이해 실패하면 맨 뒤의 전체 수집 `d−7` 스텝이 돌지 못한다. 그 날짜의 늦은 태그는 위의 기한이 지나면 돌아오지 않는다.

## 7. 되돌리기

### 끄기

1. core-worker 의 배포 값에 `APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED` 를 `"false"` 로 더하고 워커를 다시 띄운다. 이미지를 1.5.1 로 되돌려도 꺼진다(그 판의 기본이 꺼짐이고, 표시를 안다).
2. 두 파드가 모두 바뀐 것을 본다. `[전체 전투 수집] 요약` 이 더 나오지 않는다.
3. **배치는 이 판 그대로 둔다.** 마지막으로 받은 전투 날짜를 `D` 라 하면, `D` 의 늦은 태그 등록은 `D + 8` 의 09시 잡까지 간다. 새 테이블의 파티션은 `D + 15` 에 지워진다.

- 끈 상태가 계획 A 판이다.
- 등록된 태그는 표시 없이 풀에 남는다. 통계 수집과 스냅샷 수집은 그 줄을 뽑지 않는다.
- 다시 켜기 전에 4절의 켜기 전 확인 2 · 3 을 다시 본다.

### 이전 판으로 되돌리기

먼저 한 번도 켜지 않았는지 본다. 풀의 표시 없는 줄(`select count(*) from stats_player where not statistics_target;`)이 0 이고 `collection_full_battle` 이 비었어야 한다(`select count(*) from collection_full_battle;`). 둘 중 하나라도 0 이 아니면 켠 적이 있는 것으로 보고 아래 "한 번이라도 켰다면"을 따른다.

**한 번도 켜지 않았다면** 여느 릴리스처럼 이전 판(core-worker 1.4.0 · core-batch 1.6.0 등)으로 되돌린다. 켜기 전에는 새 테이블이 비어 등록 잡이 표시 없는 줄을 넣지 않았다. 마이그레이션 둘(표시 열과 기본값 참, 새 테이블)은 남긴다. 이전 판의 파티션 잡은 새 테이블의 파티션을 만들지 않는다. 다시 올리기 전에 4절의 켜기 전 확인 2 · 3 을 다시 본다.

**한 번이라도 켰다면 이전 판으로 되돌리지 않는다.** 풀에 표시 없는 줄이 있다. 이전 판은 표시를 모른다. 옛 통계 수집은 그 줄을 뽑아 통계 수집이 준다. 옛 스냅샷 수집과 옛 보유 통계는 풀의 상태도 표시도 보지 않아 그 줄이 스냅샷과 백분위에 들어간다. 스냅샷과 값 테이블은 줄을 지우지 않는다.

꼭 내려야 하면 이 차례다.

1. 전체 수집을 끈다(위).
2. **등록 잡의 예약을 멈춘다.** CronJob `stats-player-sync` 를 중단한다. 멈추지 않으면 새 테이블에 남은 전투에서 표시 없는 줄이 다시 들어온다. 이름과 네임스페이스는 `kubectl get cronjob -A | grep stats-player-sync` 로 찾는다.

   ```bash
   kubectl -n <네임스페이스> patch cronjob <이름> -p '{"spec":{"suspend":true}}'
   ```

3. **예약이 멈췄는지와 돌고 있는 등록 잡이 없는지 본다.** 정기 실행, 손으로 띄운 실행, 실패 뒤 다시 돌린 실행이 모두 끝나야 한다. 아래 첫 명령이 `true` 이고, 둘째 명령에 도는 것이 없어야 한다. 돌고 있으면 끝날 때까지 기다린다. 손으로 띄운 잡의 이름이 다르면 그 이름으로도 본다.

   ```bash
   kubectl -n <네임스페이스> get cronjob <이름> -o jsonpath='{.spec.suspend}'
   kubectl -n <네임스페이스> get jobs,pods | grep stats-player-sync
   ```

   클러스터 밖에서 띄운 실행은 위 명령에 보이지 않는다. 배치는 잡 실행 이력을 DB 에 남기지 않는다(Spring Batch 메타 테이블이 없다). 그래서 DB 에 붙은 배치 연결로 본다. 아래가 0줄이어야 한다. 줄이 있으면 어느 잡인지 그 실행의 로그로 가른다(배치는 잡마다 따로 뜨는 같은 이름의 앱이다).

   ```sql
   select pid, backend_start, state, left(query, 80) as query
   from pg_stat_activity
   where application_name = 'imstargg-core-batch';
   ```

4. 표시 없는 줄이 스냅샷 · 백분위 값 테이블에 없음을 확인한다(5절의 첫 SQL). 있으면 여기서 멈춘다. 그 값과 그 뒤에 센 분포를 대조한다.
5. 표시 없는 줄을 다른 테이블로 옮기고 풀에서 지운다.
6. **옛 판을 띄우기 직전에** 다시 본다. 3의 첫 명령으로 `.spec.suspend` 가 여전히 `true` 인지, 풀의 표시 없는 줄이 0건인지(`select count(*) from stats_player where not statistics_target;`)다. 둘 중 하나라도 어긋나면 2 로 돌아간다.
7. 이전 판으로 내린다. 등록 잡의 예약은 배치가 이전 판으로 바뀐 뒤 다시 켠다.

- **ArgoCD 가 `suspend` 를 되돌리는지는 확인하지 못했다.** 배포 값은 ArgoCD 가 `main` 에서 읽어 자동 동기화(selfHeal)하므로, 손으로 바꾼 `suspend` 를 되돌릴 수 있다. 이 리포의 배포 값(`imstargg-deploy/apps/prod/core-batch/values.yaml`)은 `suspend` 를 적지 않고, 차트의 CronJob 틀과 ArgoCD 의 Application 설정은 이 리포 밖에 있다([player-percentile.md](player-percentile.md) 2절과 같다). 그래서 2 뒤부터 6 까지 `.spec.suspend` 가 `true` 로 남아 있는지 거듭 본다. 되돌려진 것을 보면 거기서 멈추고 사용자에게 알린다.
- 표시 없는 줄의 상태를 "전투 기록 없음"으로 한꺼번에 바꿔 막지 않는다. 옛 스냅샷 수집은 상태를 보지 않아 막지 못하고, 진짜 404 와 가를 수 없게 된다.

## 8. 설정과 코드

- `app.schedule.collection-full-battle.*`(core-worker): `enabled`(기본 `false`, 운영 프로필 `true`), `interval`(12s), `player-count`(1), `summary-interval`(5m).
- 호출은 공용 제한기(운영 파드당 초당 30회)를 통계 수집 · 스냅샷 수집 · 갱신과 나눠 쓴다. 지금 값이면 파드당 초당 약 0.08회다.
- 호출량을 올릴 때는 제한기와 함께 파드당 DB 연결 풀(최대 5개, core-worker `application.yml` 의 `storage.datasource.core.maximum-pool-size`)도 통계 수집 · 스냅샷 수집 · 갱신과 나눠 쓴다는 것을 본다.
- `PartitionManageJobConfig.FULL_BATTLE_RETENTION_DAYS = 14`: 끝난 전투 날짜 14일 치와 오늘을 둔다. 등록 잡이 7일 전을 다시 읽으므로 그보다 길어야 한다(가드: `PartitionRetentionLookbackTest`).
- 파티션 함수 둘(`create_collection_full_battle_partitions`, `drop_old_collection_full_battle_partitions`): `partition-manage.sql` 의 끝과 마이그레이션에 있다. 통계 원본의 함수 둘과 본문이 같고 다루는 테이블만 다르다. 파티션 잡의 스텝 `collectionFullBattlePartitionCreateStep` · `collectionFullBattlePartitionDropStep` 이 부른다.
- 헤더 ID 는 시퀀스 `collection_full_battle_seq`(증가 폭 100)에서 받는다.
