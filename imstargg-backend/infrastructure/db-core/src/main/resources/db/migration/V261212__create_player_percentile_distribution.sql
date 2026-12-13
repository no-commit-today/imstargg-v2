-- 백분위 분포의 세대 · 분포 · 경쟁전 시즌 처음 보인 때 테이블. 세대 줄과 그 분포 줄은 한 트랜잭션으로 쓴다.
-- 적용 시점: 백엔드 배포 전.
-- 영향: 빈 테이블 셋과 시퀀스 하나를 새로 만든다(쓰이고 있는 테이블을 잠그지 않는다). 옛 앱에 영향 없다.
-- 롤백: drop table if exists player_percentile_ranked_season; drop table if exists player_percentile_distribution; drop table if exists player_percentile_generation;
-- 멱등: 여러 번 실행해도 같다.
-- player_percentile_generation table
-- 백분위 분포의 세대. 한 번의 다시 세기가 낸 한 벌이다. 가장 새 세대는 기준 시각이 가장 늦은 것(같으면 번호가 큰 것)이다.
create table if not exists player_percentile_generation
(
    player_percentile_generation_id bigint generated always as identity primary key,
    reference_at                    timestamptz not null,
    trophy_window_hours             int         not null,
    ranked_season_id                int         null,
    ranked_window_hours             int         null,
    created_at                      timestamptz not null default now(),
    updated_at                      timestamptz not null default now()
);

-- player_percentile_distribution table
-- 세대마다 지표 · 브롤러 한 줄. counts 는 값 → 계정 수의 JSON 객체다. 외래 키를 걸지 않는다.
create sequence if not exists player_percentile_distribution_seq increment by 100;
create table if not exists player_percentile_distribution
(
    player_percentile_distribution_id bigint primary key default nextval('player_percentile_distribution_seq'),
    player_percentile_generation_id   bigint      not null,
    metric                            varchar(25) not null,
    brawler_brawlstars_id             bigint      not null,
    denominator                       bigint      not null,
    counts                            jsonb       not null,
    created_at                        timestamptz not null default now(),
    updated_at                        timestamptz not null default now()
);
create unique index if not exists uk_player_percentile_distribution__1
    on player_percentile_distribution (player_percentile_generation_id, metric, brawler_brawlstars_id);
alter sequence player_percentile_distribution_seq owned by player_percentile_distribution.player_percentile_distribution_id;

-- player_percentile_ranked_season table
-- 경쟁전 시즌이 처음 보인 때. 시즌마다 한 줄이고 고치지 않는다.
create table if not exists player_percentile_ranked_season
(
    ranked_season_id int primary key,
    first_seen_at    timestamptz null,
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now()
);
