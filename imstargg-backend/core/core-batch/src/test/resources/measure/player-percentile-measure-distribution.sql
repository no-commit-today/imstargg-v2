-- 측정용 PostgreSQL 에만 두는 분포 대역 테이블. 운영과 schema.sql 에 두지 않는다.
-- 계획 Task 6 의 player_percentile_distribution 과 같은 열 · 유일 인덱스다. 세대 테이블은 두지 않고 세대 번호만 쓴다.
-- 적용: docker exec -i percentile-measure-pg psql -U postgres -d measure < core/core-batch/src/test/resources/measure/player-percentile-measure-distribution.sql
-- 멱등: 여러 번 실행해도 같다.
create sequence if not exists player_percentile_measure_distribution_seq increment by 100;
create table if not exists player_percentile_measure_distribution
(
    player_percentile_distribution_id bigint primary key default nextval('player_percentile_measure_distribution_seq'),
    player_percentile_generation_id   bigint      not null,
    metric                            varchar(25) not null,
    brawler_brawlstars_id             bigint      not null,
    denominator                       bigint      not null,
    counts                            jsonb       not null,
    created_at                        timestamptz not null default now(),
    updated_at                        timestamptz not null default now()
);
create unique index if not exists uk_player_percentile_measure_distribution__1
    on player_percentile_measure_distribution (player_percentile_generation_id, metric, brawler_brawlstars_id);
alter sequence player_percentile_measure_distribution_seq owned by player_percentile_measure_distribution.player_percentile_distribution_id;
