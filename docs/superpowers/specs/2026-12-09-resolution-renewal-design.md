# 해소 4번: 갱신 묶음 (2026-12-09)

도메인 중심 구조 설계([2026-11-13-domain-centric-structure-design.md](2026-11-13-domain-centric-structure-design.md)) §9.2 의 넷째 항목이다. 갱신(renewal)이 brawlstars 를 Service 로만 부르고, 공식 API 호출과 통계 캐시 삭제를 제자리로 옮긴다. 사용자는 2026-12-09 에 해소 전체를 마무리하라고 했고, 아래 판정은 조정자가 내렸다.

## 범위

고정 목록에서 지우는 줄(§7 의 일곱 줄과 쓰기 하나):
- §7-1 core-api 갱신 Service → brawlstars Repository 3개(삭제 여부·점검)
- §7-2 워커 갱신 Service 2개 → brawlstars 컴포넌트(점검 확인·등록·반영·삭제 표시) 8줄
- §7-3 워커 갱신 Service 2개 → 공식 API 클라이언트·응답 타입 3줄
- §7-5 워커 플레이어 갱신 Service → 수집 컴포넌트
- §7-6 워커 플레이어 반영 컴포넌트 → statistics 캐시(소스 규칙 1줄, 쓰기 1줄)
- §7-7 워커 플레이어 갱신 Service → 전투 생성 코드
- §7-8 워커 brawlstars Service 2개(새로고침, 전투 수집) → 공식 API 클라이언트·응답 타입 4줄

하지 않는 것: 갱신 상태 전이를 순수 모델 하나로 모으는 일, 수집 필터를 순수 정책으로 떼는 일(§9.2 의 다른 줄, 끝 조건 밖).

## 지켜야 할 동작 (스펙 §9.2)

- 캐시 삭제는 새 전적이 커밋된 뒤에 한다. 갱신 완료 전이의 성공과 묶지 않는다.
- 새 전적의 수집은 갱신 완료 전이가 성공한 뒤에 맡긴다.
- 맡긴 일(캐시 삭제, 수집 제출)이 실패해도 갱신 상태가 바뀌지 않는다.
- 갱신 접수(api): 삭제된 플레이어·클럽, 점검 중이면 거절(같은 오류 코드). PENDING 커밋 뒤 SQS 발행 순서 그대로.
- 워커 실행: PENDING 이 아니면 버림, 점검이면 FAILED, executing 낙관락 충돌이면 그냥 끝, 플레이어 404 → NOT_FOUND + 삭제 표시, battlelog 만 404 → 전투 0건으로 완료, 503 → 점검 자동 등록 + FAILED, 그 밖의 예외 → FAILED(프로필도 반영하지 않음).

## 설계

### core-api
- brawlstars 의 Service 에 연다: `PlayerService.isDeleted(tag)`, `ClubService.isDeleted(tag)`, 새 `BrawlStarsApiMaintenanceService.isUnderMaintenance()`(`api.brawlstars.application`).
- renewal 의 implement 에 `BrawlStarsRequester`(`api.renewal.implement`)를 두고 위 세 Service 를 부른다. `RenewalService` 는 이것만 쓴다(Service 는 다른 Service 를 주입받지 않는다).

### core-worker — brawlstars
- implement(공식 API 를 부르는 자리):
  - `implement.player.PlayerSyncer`: `sync(tag): List<Battle>` — 플레이어 정보와 battlelog 를 받아(battlelog 만 404 면 빈 목록) 전투를 만들고 `PlayerUpdater.update` 로 반영, 새로 저장된 전투를 돌려준다. `syncProfile(tag)` — 프로필만 반영(새로고침용, 지금의 `updatePlayer`).
  - `implement.club.ClubSyncer`: `sync(tag)` — 클럽을 받아 `ClubUpdater.update`.
  - `implement.collection.BattleLogReader`: `read(tag): List<Battle>` — battlelog 를 받아 `BattleBuilder` 로 만든다. 수집 축적과 `PlayerSyncer` 가 쓴다.
  - 공식 API 의 예외(`HttpClientErrorException.NotFound`, `HttpServerErrorException.ServiceUnavailable` 등)는 그대로 올린다.
  - `PlayerUpdater` 에서 통계 캐시 삭제를 뺀다.
- application(갱신이 부르는 창구, 모두 brawlstars 의 것):
  - `application.player.PlayerSyncService.sync(tag): PlayerSyncResult` — `PlayerSyncer.sync` 성공이면 `Synced(newBattles)`, 플레이어 404 면 삭제 표시 후 `NotFound`, 503 이면 점검 자동 등록 후 `UnderMaintenance`, 그 밖의 예외는 그대로 올린다.
  - `application.club.ClubSyncService.sync(tag): ClubSyncResult` — `Synced`, `NotFound`(삭제 표시), `UnderMaintenance`(자동 등록).
  - `application.maintenance.BrawlStarsApiMaintenanceService.isUnderMaintenance()`.
  - `application.collection.CollectionBattleService.submit(battles)` — 지금의 `asyncAggregate`.
  - 결과 타입 `PlayerSyncResult`·`ClubSyncResult` 는 순수하므로 `domain` 에 둔다(sealed interface).
- `PlayerRefreshService`·`CollectionBattleAccumulationService` 는 클라이언트 대신 `PlayerSyncer.syncProfile`·`BattleLogReader.read` 를 쓴다. 예외별 처리(404·503·그 밖)는 그대로다.

### core-worker — statistics (새 도메인 패키지)
- `statistics.implement.PlayerBrawlerStatsCache.evict(tag)`(redis-core 의 캐시 저장소를 감싼다. 워커의 redis-core 는 implement 만 쓴다).
- `statistics.application.PlayerBrawlerStatsService.evict(tag)`.

### core-worker — renewal
- implement 에 다른 도메인을 부르는 창구 둘: `BrawlStarsRequester`(점검 확인, 플레이어·클럽 동기화, 수집 제출), `StatisticsRequester`(플레이어 브롤러 통계 캐시 삭제).
- `PlayerRenewalService.renew`: 확인 → 점검이면 FAILED → executing → `syncPlayer` 결과로 분기.
  - `Synced`: 새 전투가 있으면 캐시 삭제(실패는 경고만) → 완료 전이 → 성공이면 수집 제출(실패는 경고만).
  - `NotFound`: NOT_FOUND. `UnderMaintenance`: FAILED. 예외: FAILED.
- `ClubRenewalService` 도 같은 모양(캐시·수집 없음).
- `RenewalProcessor.notFound(renewal)` 는 삭제 표시 람다를 받지 않는다.

## 판정

1. **삭제 표시와 NOT_FOUND 전이를 한 트랜잭션에서 떼어 낸다.** 삭제 표시는 brawlstars 가 공식 API 404 를 받았을 때 스스로 한다. 대상이 실제로 사라진 사실은 갱신 상태와 무관하게 참이라 묶을 까닭이 없다(스펙 §9.2 가 물은 것). 비용: 삭제 표시 뒤 NOT_FOUND 전이가 낙관락으로 충돌하면, 삭제 표시만 남는다. 다른 실행이 같은 갱신을 처리 중이라는 뜻이라 결과는 같다. 삭제 표시 커밋과 NOT_FOUND 전이 사이에 프로세스가 죽거나 DB 오류가 나면 대상은 삭제 상태인데 갱신은 EXECUTING 으로 남는다. core-api 가 재요청 전에 삭제 여부를 먼저 보므로 재요청은 PLAYER_DELETED 로 막힌다(드물다. 화면은 갱신 지연으로 보이고 다시 시도하면 삭제 안내가 뜬다).
2. **캐시 삭제 실패는 갱신 상태를 바꾸지 않는다.** 지금은 afterCommit 에서 캐시 삭제가 예외를 던지면 갱신이 FAILED 가 될 수 있다. 스펙의 "맡긴 일이 실패해도 갱신 상태가 바뀌면 안 된다"를 따른다. 비용: Redis 가 죽은 동안의 갱신이 COMPLETED 로 끝나고, 그 플레이어의 통계 캐시는 TTL 까지 낡는다.
3. **공식 API 를 부르는 코드는 brawlstars 의 implement 셋(PlayerSyncer, ClubSyncer, BattleLogReader)에만 둔다.** 워커의 Service 는 클라이언트도 응답 타입도 import 하지 않는다(스펙 §3). 비용: 컴포넌트가 셋 는다.
4. **이름**: 동기화(sync)는 사전의 "브롤스타즈 API 의 자원을 DB 와 맞추는 일"이라 `…Syncer`·`…SyncService`·`…SyncResult` 로 짓는다. 다른 도메인을 부르는 renewal 의 implement 는 `…Requester` 로 짓는다.

## 고려한 길

| 길 | 판단 |
|---|---|
| 갱신 Service 가 brawlstars Service 를 바로 주입받는다 | 버림. Service ↛ Service 규칙(SERVICE_TO_SERVICE) |
| brawlstars 가 결과 대신 예외를 올리고 갱신이 예외 타입으로 분기한다 | 버림. 갱신이 공식 API 의 예외 종류를 알아야 해서 §7-3 의 뜻이 남는다 |
| 캐시 삭제를 brawlstars 반영 컴포넌트에 남기고 statistics 에 '새 전적' 이벤트를 둔다 | 버림. 스펙 §13 이 이벤트를 고르지 않았다(갱신 실행이 맡긴다) |

## 확인

- 고정 목록: 도메인 사이 −13, 소스 규칙 −8, 쓰기 −1(0 이 된다).
- 기존 테스트(갱신 Service 둘, 새로고침, 전투 축적, 반영 컴포넌트 캐시 삭제)를 새 자리로 옮겨 같은 동작을 고정한다. 캐시 삭제 시점(새 전투가 있을 때만, 커밋 뒤), 캐시 삭제·수집 제출 실패에도 COMPLETED, 낙관락으로 완료 전이에 실패하면 수집 제출을 하지 않는 것을 테스트로 둔다.
