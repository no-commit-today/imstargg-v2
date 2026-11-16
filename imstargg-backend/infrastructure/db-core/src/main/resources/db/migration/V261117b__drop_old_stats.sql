-- 전환(core-api·프론트 배포)을 화면에서 확인한 뒤에만 적용한다. 되돌릴 수 없다. 다른 마이그레이션과 함께 적용하지 않는다.
-- 이 뒤로는 옛 통계로 돌아갈 수 없다.
-- `_legacy` 둘은 V261104b 가 지운다. 같은 날 이어서 적용한다.
-- 모두 if exists 라 여러 번 적용해도 안전하다.

-- 옛 통계 {table}_backup 다섯(월 파티션이 함께 지워진다)
drop table if exists brawler_battle_result_stats_backup cascade;
drop table if exists brawler_battle_rank_stats_backup cascade;
drop table if exists brawler_enemy_battle_result_stats_backup cascade;
drop table if exists brawler_pair_battle_result_stats_backup cascade;
drop table if exists brawler_trio_battle_result_stats_backup cascade;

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

-- 확인: 0줄이어야 한다.
-- select relname from pg_class where relkind in ('r', 'p') and relname ~ '_backup';
