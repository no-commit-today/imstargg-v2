-- 적용 시점: core-api·core-batch 배포 전. 방법과 피할 시각은 아래 "적용"에 있다. 여러 번 실행해도 같다.
--
-- 팀원의 stats·modeStat·밴 묶음이 응답에 없으면 그 묶음의 컬럼을 모두 NULL 로 저장한다(docs/superpowers/specs/2026-11-21-battle-stats-nullable-design.md).
-- 아홉 컬럼의 not null 과 기본값을 뺀다. 메타데이터만 바꾸고 테이블을 다시 쓰지 않는다.
-- 옛 앱(1.2.0)은 아홉 컬럼에 값을 늘 적어 넣으므로 이 변경 뒤에도 그대로 돈다.
--
-- 적용: lock_timeout 3s 로, 문장 단위로 적용한다. 파일 전체를 한 트랜잭션으로 묶지 않는다(psql -1 금지).
--   팀원 테이블 둘은 파티션 테이블이라 부모와 모든 파티션에 짧은 배타 락이 걸린다.
--   락 대기 제한으로 실패하면 그 문장부터 다시 실행한다.
--   02:00 KST 의 파티션 잡과 겹치지 않게 한다. 같은 테이블에 DDL 을 건다.
--   패치 통계 잡(3시간마다 0·10·20·30·40분에 시작)이 팀원 테이블을 읽는 중이면 락을 못 잡는다. 잡이 끝난 뒤에 다시 한다.

set lock_timeout = '3s';

alter table battle_team_player
    alter column stats_kills drop not null,
    alter column stats_kills drop default,
    alter column stats_deaths drop not null,
    alter column stats_deaths drop default,
    alter column stats_damage_dealt drop not null,
    alter column stats_damage_dealt drop default,
    alter column stats_healing drop not null,
    alter column stats_healing drop default,
    alter column stats_damage_taken drop not null,
    alter column stats_damage_taken drop default,
    alter column stats_mode_stat_type drop not null,
    alter column stats_mode_stat_type drop default,
    alter column stats_mode_stat_value drop not null,
    alter column stats_mode_stat_value drop default,
    alter column banned_brawler_brawlstars_id drop not null,
    alter column banned_brawler_brawlstars_id drop default,
    alter column banned_brawler_name drop not null,
    alter column banned_brawler_name drop default;

alter table stats_rank_battle_team_player
    alter column stats_kills drop not null,
    alter column stats_kills drop default,
    alter column stats_deaths drop not null,
    alter column stats_deaths drop default,
    alter column stats_damage_dealt drop not null,
    alter column stats_damage_dealt drop default,
    alter column stats_healing drop not null,
    alter column stats_healing drop default,
    alter column stats_damage_taken drop not null,
    alter column stats_damage_taken drop default,
    alter column stats_mode_stat_type drop not null,
    alter column stats_mode_stat_type drop default,
    alter column stats_mode_stat_value drop not null,
    alter column stats_mode_stat_value drop default,
    alter column banned_brawler_brawlstars_id drop not null,
    alter column banned_brawler_brawlstars_id drop default,
    alter column banned_brawler_name drop not null,
    alter column banned_brawler_name drop default;

alter table stats_result_battle_team_player
    alter column stats_kills drop not null,
    alter column stats_kills drop default,
    alter column stats_deaths drop not null,
    alter column stats_deaths drop default,
    alter column stats_damage_dealt drop not null,
    alter column stats_damage_dealt drop default,
    alter column stats_healing drop not null,
    alter column stats_healing drop default,
    alter column stats_damage_taken drop not null,
    alter column stats_damage_taken drop default,
    alter column stats_mode_stat_type drop not null,
    alter column stats_mode_stat_type drop default,
    alter column stats_mode_stat_value drop not null,
    alter column stats_mode_stat_value drop default,
    alter column banned_brawler_brawlstars_id drop not null,
    alter column banned_brawler_brawlstars_id drop default,
    alter column banned_brawler_name drop not null,
    alter column banned_brawler_name drop default;
