-- 풀의 통계 대상 표시. 기존 줄은 모두 참으로 시작한다(설계 2026-12-13 결정 21).
-- 기본값 참은 지우지 않는다: 계획 A 를 되돌렸을 때 옛 등록 잡이 넣는 줄이 표시된 줄이 된다(설계 6.1).
alter table stats_player add column if not exists statistics_target boolean not null default true;
