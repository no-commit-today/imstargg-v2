-- 플레이어 백분위 분포에 표본의 계정 수(sample_count)를 더한다.
-- 대상: player_percentile_distribution
--
-- 배경: 분모와 counts 가 가중한 수(추정한 풀의 계정 수)로 바뀌어, "1,000 미만이면 내지 않는다"를 표본의 수로 따로 따진다
--   (설계 2026-12-22 결정 D6). null 은 이 열이 생기기 전의 세대이고, 읽는 쪽이 분모를 대신 쓴다.
--
-- 적용 시점: core-api · core-batch 배포 전. 옛 앱은 열을 모르고 그대로 돈다.
-- 영향: 기본값 없는 null 열이라 테이블을 다시 쓰지 않는다. 잠깐 ACCESS EXCLUSIVE 락을 잡는다.
-- 롤백: 열을 남겨도 옛 앱에 해가 없다.
-- 멱등: add column if not exists.

set lock_timeout = '3s';

alter table player_percentile_distribution add column if not exists sample_count bigint null;
