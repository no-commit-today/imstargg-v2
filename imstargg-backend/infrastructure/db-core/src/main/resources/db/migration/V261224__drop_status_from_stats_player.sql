-- 수집 대상 플레이어 풀의 상태 컬럼(status)을 없앤다.
-- 대상: stats_player
--
-- 배경: battlelog 404 한 번에 BATTLE_LOG_UNAVAILABLE 로 바꿔 전투 수집에서 다시 뽑지 않던 상태다(V261102b).
--   쉬는 계정에도 오는 응답이라, 돌아온 플레이어가 계속 빠졌다. 상태를 없애고 그대로 뽑는다.
--   이 컬럼을 읽고 쓰는 코드는 더 이상 없다. 값을 되돌리는 UPDATE 는 필요 없다.
--   쌓인 표시는 컬럼과 함께 사라지고 되살릴 수 없다. 쇼다운 봇의 새 이름 표기를 사람이 찾을 때 쓰던 표시인데,
--   이제 스냅샷의 빈 계정과 없는 태그로 찾는다(docs/stats-battle-data-strategy.md '쇼다운 전 슬롯 집계의 경고와 시작일 변경').
--
-- 배포 순서: 앱 배포 → (확인) → DDL.
--   DB 기본값('ACTIVE')이 있어, 앱 배포 뒤 DDL 전까지 새 코드의 INSERT 는 실패하지 않는다.
--   반대로 DDL 이 먼저면 구버전 앱의 조회와 등록이 실패한다.
--   - DDL 전에 core-worker · core-api(모든 파드)와 core-batch(CronJob 의 이미지 태그)가 새 이미지여야 한다.
--     Deploy 워크플로 성공은 이미지 태그 커밋일 뿐이므로, 실제로 동기화됐는지 확인한 뒤 적용한다.
--   - core-admin 은 로컬로 띄우므로 DDL 뒤에는 새 코드로 띄운다.
--
-- 적용: lock_timeout 3s 로 적용한다. 락을 못 잡아 실패하면 배치 시간대(02:00~09:00 KST 의 잡들, 09시 등록 잡)를 피해 다시 시도한다.
--   컬럼 삭제는 메타데이터 변경이라 테이블을 다시 쓰지 않지만 잠깐 ACCESS EXCLUSIVE 락을 잡는다.
--
-- 롤백: DDL 뒤에 구 이미지로 되돌리려면 V261102b 로 컬럼을 먼저 다시 만든다. 모든 줄이 ACTIVE 로 시작한다.
--
-- 멱등: drop column if exists.

set lock_timeout = '3s';

alter table stats_player drop column if exists status;
