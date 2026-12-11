-- 수집 대상 플레이어의 최신 프로필 테이블. 스냅샷 수집이 줄마다 덮어쓰고, 같은 수집이 받은 시각으로 갱신할 줄을 고른다.
-- 적용 시점: 백엔드 배포 전.
-- 영향: 빈 테이블 하나를 새로 만든다(쓰이고 있는 테이블을 잠그지 않는다). 옛 앱에 영향 없다.
-- 롤백: drop table if exists collection_player_snapshot;
-- 멱등: 여러 번 실행해도 같다.
create table if not exists collection_player_snapshot
(
    collection_player_id                  bigint primary key,
    received_at                           timestamptz  not null,
    result                                varchar(25)  not null,
    name                                  varchar(105) null,
    name_color                            varchar(45)  null,
    icon_brawlstars_id                    bigint       null,
    trophies                              int          null,
    highest_trophies                      int          null,
    exp_level                             int          null,
    exp_points                            int          null,
    qualified_from_championship_challenge boolean      null,
    victories_3vs3                        int          null,
    victories_solo                        int          null,
    victories_duo                         int          null,
    best_robo_rumble_time                 int          null,
    best_time_as_big_brawler              int          null,
    total_prestige_level                  int          null,
    fame                                  int          null,
    fame_tier_name                        varchar(45)  null,
    ranked_season_id                      int          null,
    ranked_rank                           int          null,
    ranked_rank_name                      varchar(45)  null,
    ranked_elo                            int          null,
    highest_season_ranked_rank            int          null,
    highest_season_ranked_rank_name       varchar(45)  null,
    highest_season_ranked_elo             int          null,
    highest_all_time_ranked_rank          int          null,
    highest_all_time_ranked_rank_name     varchar(45)  null,
    highest_all_time_ranked_elo           int          null,
    club_brawlstars_tag                   varchar(45)  null,
    club_name                             varchar(105) null,
    brawlers                              jsonb        null,
    created_at                            timestamptz  not null default now(),
    updated_at                            timestamptz  not null default now()
);
create index if not exists ix_collection_player_snapshot__received_at
    on collection_player_snapshot (received_at, collection_player_id);
