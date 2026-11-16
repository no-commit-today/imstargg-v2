-- 전환(core-api·프론트 배포)을 화면에서 확인한 뒤에만 적용한다. 되돌릴 수 없다. V261117a 와 함께 적용하지 않는다.
-- 이 뒤로는 옛 통계로 돌아갈 수 없다.
-- `_legacy` 둘은 V261104b 가 지운다. 이 파일에 이어 V261104b 를 같은 날 적용한다.
-- 모두 if exists 라 여러 번 적용해도 안전하다.
--
-- 적용: psql -v ON_ERROR_STOP=1 -f V261117b__drop_old_stats.sql
--   - 한 트랜잭션이다. 중간에 멈추면 아무것도 지워지지 않는다.
--   - lock_timeout 3s(트랜잭션 설정). 지우는 테이블에 ACCESS EXCLUSIVE 를 잡는다. 전환 뒤라 읽고 쓰는 곳이 없다.
--   - cascade 를 쓰지 않는다. 월 파티션은 부모와 함께, owned by 시퀀스는 테이블과 함께 지워진다.
--     모르는 의존 객체(뷰·외래 키)가 있으면 오류로 멈추고 아무것도 지우지 않는다. 그 객체를 보고 다시 정한다.

begin;

set local lock_timeout = '3s';

-- 옛 통계 {table}_backup 다섯(월 파티션이 함께 지워진다)
drop table if exists brawler_battle_result_stats_backup;
drop table if exists brawler_battle_rank_stats_backup;
drop table if exists brawler_enemy_battle_result_stats_backup;
drop table if exists brawler_pair_battle_result_stats_backup;
drop table if exists brawler_trio_battle_result_stats_backup;

-- owned by 라 위의 테이블 drop 에서 이미 지워진다. 남은 경우를 위해 한 번 더 지운다(첫 적용에서는 "does not exist, skipping" NOTICE 가 난다).
drop sequence if exists brawler_battle_result_stats_backup_seq;
drop sequence if exists brawler_battle_rank_stats_backup_seq;
drop sequence if exists brawler_enemy_battle_result_stats_backup_seq;
drop sequence if exists brawler_pair_battle_result_stats_backup_seq;
drop sequence if exists brawler_trio_battle_result_stats_backup_seq;

-- 월 파티션 관리 함수 둘
drop function if exists create_month_partitions(date, int);
drop function if exists drop_old_month_partitions(date);

-- 2026-11-16 에 과거 트로피 줄을 옮겨 둔 보관 테이블 넷(운영 DB 에만 있고 schema.sql 에 없다)
drop table if exists brawler_battle_result_stats_backup_261116;
drop table if exists brawler_battle_rank_stats_backup_261116;
drop table if exists brawler_enemy_battle_result_stats_backup_261116;
drop table if exists brawler_pair_battle_result_stats_backup_261116;

commit;

-- 확인: 셋 모두 0줄이어야 한다.
-- select relname from pg_class where relkind in ('r', 'p') and relname ~ '_backup';
-- select relname from pg_class where relkind in ('r', 'p') and relname ~ '_p_\d{6}$';
-- select proname from pg_proc where proname in ('create_month_partitions', 'drop_old_month_partitions');
