-- 적용 시점: 백엔드 배포 전. 여러 번 실행해도 같다.
alter table battle_team_player
    add column if not exists stats_kills int not null default 0,
    add column if not exists stats_deaths int not null default 0,
    add column if not exists stats_damage_dealt int not null default 0,
    add column if not exists stats_healing int not null default 0,
    add column if not exists stats_damage_taken int not null default 0,
    add column if not exists stats_mode_stat_type varchar(45) not null default '',
    add column if not exists stats_mode_stat_value int not null default 0,
    add column if not exists banned_brawler_brawlstars_id bigint not null default 0,
    add column if not exists banned_brawler_name varchar(65) not null default '';
