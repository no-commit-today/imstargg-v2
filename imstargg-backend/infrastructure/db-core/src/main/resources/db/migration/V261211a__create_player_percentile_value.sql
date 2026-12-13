-- 백분위에 쓰는 값 테이블과 옮긴 지점(체크포인트) 테이블. 값 테이블은 스냅샷에서 받은 시각 순으로 옮겨 온 값을 줄마다 덮어쓴다.
-- 적용 시점: 백엔드 배포 전.
-- 영향: 빈 테이블 둘을 새로 만든다(쓰이고 있는 테이블을 잠그지 않는다). 옛 앱에 영향 없다.
-- 롤백: drop table if exists player_percentile_value; drop table if exists player_percentile_checkpoint;
-- 멱등: 여러 번 실행해도 같다.
create table if not exists player_percentile_value
(
    collection_player_id      bigint primary key,
    received_at               timestamptz not null,
    result                    varchar(25) not null,
    trophies                  int,
    highest_trophies          int,
    exp_level                 int,
    brawler_count             int,
    victories_3vs3            int,
    victories_solo            int,
    victories_duo             int,
    ranked_season_id          int,
    ranked_rank               int,
    ranked_elo                int,
    highest_season_ranked_elo int,
    brawler_trophies          jsonb,
    created_at                timestamptz not null default now(),
    updated_at                timestamptz not null default now()
);
create index if not exists ix_player_percentile_value__received_at
    on player_percentile_value (received_at, collection_player_id);

create table if not exists player_percentile_checkpoint
(
    player_percentile_checkpoint_id bigint primary key,
    synced_received_at              timestamptz,
    run_count                       bigint      not null,
    version                         bigint      not null,
    created_at                      timestamptz not null default now(),
    updated_at                      timestamptz not null default now()
);
