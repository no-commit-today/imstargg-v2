-- 적용 시점: 백엔드 배포 전. 여러 번 실행해도 같다.
alter table player
    add column if not exists fame int not null default 0,
    add column if not exists fame_tier_name varchar(45) not null default '',
    add column if not exists ranked_season_id int not null default 0,
    add column if not exists ranked_rank int not null default 0,
    add column if not exists ranked_rank_name varchar(45) not null default '',
    add column if not exists ranked_elo int not null default 0,
    add column if not exists highest_season_ranked_rank int not null default 0,
    add column if not exists highest_season_ranked_rank_name varchar(45) not null default '',
    add column if not exists highest_season_ranked_elo int not null default 0,
    add column if not exists highest_all_time_ranked_rank int not null default 0,
    add column if not exists highest_all_time_ranked_rank_name varchar(45) not null default '',
    add column if not exists highest_all_time_ranked_elo int not null default 0;

alter table player_brawler
    add column if not exists current_win_streak int not null default 0,
    add column if not exists max_win_streak int not null default 0,
    add column if not exists skin_brawlstars_id bigint not null default 0,
    add column if not exists skin_name varchar(105) not null default '';

alter table club
    add column if not exists family_friendly boolean not null default false;
