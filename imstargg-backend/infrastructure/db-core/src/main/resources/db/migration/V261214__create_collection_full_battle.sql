-- 전체 수집 전투(필터 없이 받은 전투)의 헤더와 팀원 줄 테이블을 만든다.
-- 대상: collection_full_battle(헤더, 줄 하나가 전투 하나), collection_full_battle_team_player(팀원 줄, 줄 하나가 브롤러 하나)
--
-- 배경: 설계 2026-12-13-collection-battle-full-design.md 3.1 · 3.2. 응답에 없는 값은 NULL 로 둔다(기본값 없음).
--   두 테이블 모두 battle_date 로 범위 파티션을 나누고 기본 파티션을 둔다. 헤더 ID 는 시퀀스 하나에서 받아 날짜가 달라도 겹치지 않는다.
--
-- 적용 시점: 백엔드 배포 전.
-- 영향: 빈 테이블 둘과 시퀀스 하나를 새로 만든다(쓰이고 있는 테이블을 잠그지 않는다). 옛 앱에 영향 없다.
-- 롤백: drop table if exists collection_full_battle_team_player; drop table if exists collection_full_battle;
--   (시퀀스는 owned by 로 헤더 테이블과 함께 지워진다)
-- 멱등: 여러 번 실행해도 같다.
create sequence if not exists collection_full_battle_seq increment by 100;
create table if not exists collection_full_battle
(
    collection_full_battle_id  bigint        not null default nextval('collection_full_battle_seq'),
    battle_date                date          not null,
    battle_key                 varchar(255)  not null,
    battle_at                  timestamptz   not null,
    event_brawlstars_id        bigint        not null,
    event_mode_brawlstars_id   bigint        not null,
    event_mode                 varchar(65)   not null,
    event_map                  varchar(65)   null,
    mode                       varchar(65)   null,
    type                       varchar(65)   null,
    result                     varchar(25)   null,
    battle_rank                int           null,
    duration                   int           null,
    trophy_change              int           null,
    star_player_brawlstars_tag varchar(45)   null,
    level_brawlstars_id        int           null,
    level_name                 varchar(65)   null,
    has_brawler_list           boolean       not null,
    player_brawlstars_tag      varchar(45)   not null,
    created_at                 timestamptz   not null default now(),
    updated_at                 timestamptz   not null default now(),
    primary key (collection_full_battle_id, battle_date)
) partition by range (battle_date);
alter sequence collection_full_battle_seq owned by collection_full_battle.collection_full_battle_id;
create unique index if not exists uk_collection_full_battle__battle_date_battle_key
    on collection_full_battle (battle_date, battle_key);
create table if not exists collection_full_battle_default partition of collection_full_battle default;

create table if not exists collection_full_battle_team_player
(
    battle_date                  date         not null,
    collection_full_battle_id    bigint       not null,
    team_idx                     int          not null,
    player_idx                   int          not null,
    brawler_idx                  int          not null,
    brawlstars_tag               varchar(45)  not null,
    name                         varchar(105) not null,
    brawler_brawlstars_id        bigint       not null,
    brawler_name                 varchar(65)  null,
    brawler_power                int          not null,
    brawler_trophies             int          not null,
    brawler_trophy_change        int          null,
    stats_kills                  int          null,
    stats_deaths                 int          null,
    stats_damage_dealt           int          null,
    stats_healing                int          null,
    stats_damage_taken           int          null,
    stats_mode_stat_type         varchar(45)  null,
    stats_mode_stat_value        int          null,
    banned_brawler_brawlstars_id bigint       null,
    banned_brawler_name          varchar(65)  null,
    primary key (battle_date, collection_full_battle_id, team_idx, player_idx, brawler_idx)
) partition by range (battle_date);
create table if not exists collection_full_battle_team_player_default partition of collection_full_battle_team_player default;
