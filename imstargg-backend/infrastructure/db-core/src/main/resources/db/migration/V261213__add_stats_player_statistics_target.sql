-- 수집 대상 플레이어 풀에 통계 대상 표시 컬럼(statistics_target)을 추가한다.
-- 대상: stats_player
--
-- 배경: 풀의 줄 가운데 통계 수집이 뽑을 줄을 가른다. 기존 줄은 모두 참으로 시작한다(설계 2026-12-13 결정 21).
--   기본값 참은 지우지 않는다: 계획 A 를 되돌렸을 때 옛 등록 잡이 넣는 줄이 표시된 줄이 된다(설계 6.1).
--
-- 배포 순서: DDL 선적용 → 앱 배포(설계 6.1 차례 1). 옛 워커 · 배치가 그대로 도는 채로 먼저 적용한다.
--   옛 앱은 컬럼을 무시한다 — insert 에 값을 넣지 않아 DB 기본값 true 가 들어간다.
--   상수 기본값의 not null 컬럼 추가라 테이블을 다시 쓰지 않는다.
--   메타데이터 변경이지만 잠깐 ACCESS EXCLUSIVE 락을 잡는다.
--
-- 적용: lock_timeout 3s 로 적용한다. 락을 못 잡아 실패하면 배치 시간대(02:00~09:00 KST 의 잡들, 09시 등록 잡)를 피해 다시 시도한다.
--
-- 멱등: add column if not exists.

set lock_timeout = '3s';

alter table stats_player add column if not exists statistics_target boolean not null default true;
