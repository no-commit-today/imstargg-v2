-- 전체 수집 전투(필터 없이 받은 전투)의 헤더와 팀원 줄 테이블을 만든다.
-- 대상: collection_full_battle(헤더, 줄 하나가 전투 하나), collection_full_battle_team_player(팀원 줄, 줄 하나가 브롤러 하나)
--
-- 배경: 설계 2026-12-13-collection-battle-full-design.md 3.1 · 3.2. 응답에 없는 값은 NULL 로 둔다(기본값 없음).
--   두 테이블 모두 battle_date 로 범위 파티션을 나누고 기본 파티션을 둔다. 헤더 ID 는 시퀀스 하나에서 받아 날짜가 달라도 겹치지 않는다.
--
-- 적용 시점: 백엔드 배포 전.
-- 영향: 빈 테이블 둘과 시퀀스 하나, 파티션 함수 둘(3.4), 테이블마다 일 파티션 15개를 새로 만든다
--   (쓰이고 있는 테이블을 잠그지 않는다). 기존 파티션 함수(create_partitions, drop_old_partitions)는 고치지 않는다. 옛 앱에 영향 없다.
-- 롤백: drop table if exists collection_full_battle_team_player; drop table if exists collection_full_battle;
--   drop function if exists create_collection_full_battle_partitions(date, int);
--   drop function if exists drop_old_collection_full_battle_partitions(date, int);
--   (시퀀스는 owned by 로, 파티션은 부모 테이블과 함께 지워진다)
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

-- -------------------------------------------------------------
-- 전체 수집 전투의 파티션 생성 함수
-- create_partitions 의 사본이다. 다루는 테이블만 다르다(헤더 → 팀원 줄, 워커가 쓰는 차례).
-- 기존 함수를 고치지 않아 옛 배치 이미지의 호출이 통계 원본 네 테이블에 그대로 듣는다.
-- -------------------------------------------------------------
DROP FUNCTION IF EXISTS create_collection_full_battle_partitions(date, int);

CREATE OR REPLACE FUNCTION create_collection_full_battle_partitions(base_date date, days_ahead int)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    i int := 0;
    target_date date;
    bound_date date;
    part_name text;
    tbl_name text;
    tables_in_lock_order text[] := ARRAY['collection_full_battle', 'collection_full_battle_team_player'];
BEGIN
    WHILE i <= days_ahead LOOP
        target_date := base_date + i;
        bound_date := target_date + 1;
        FOREACH tbl_name IN ARRAY tables_in_lock_order LOOP
            part_name := tbl_name || '_p_' || to_char(target_date, 'YYYYMMDD');

            -- 파티션이 이미 존재하는지 확인
            IF NOT EXISTS (
                SELECT 1 FROM pg_class c
                JOIN pg_inherits i ON c.oid = i.inhrelid
                WHERE c.relname = part_name
            ) THEN
                -- default 파티션에서 데이터를 새 파티션으로 이동하기 위해
                -- default 파티션을 detach하고, 새 파티션을 생성한 후, default 파티션을 다시 attach
                EXECUTE format(
                    'ALTER TABLE %I DETACH PARTITION %I',
                    tbl_name, tbl_name || '_default'
                );
                EXECUTE format(
                    'CREATE TABLE %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
                    part_name, tbl_name, target_date, bound_date
                );
                -- default 파티션에서 새 파티션 범위에 해당하는 데이터 이동
                -- 헤더의 ID 컬럼이 GENERATED ALWAYS AS IDENTITY 이므로 OVERRIDING SYSTEM VALUE 로 기존 ID 보존
                -- 식별 컬럼이 없는 팀원 테이블에서는 이 절이 아무 일도 하지 않는다
                EXECUTE format(
                    'INSERT INTO %I OVERRIDING SYSTEM VALUE SELECT * FROM %I WHERE battle_date >= %L AND battle_date < %L',
                    part_name, tbl_name || '_default', target_date, bound_date
                );
                EXECUTE format(
                    'DELETE FROM %I WHERE battle_date >= %L AND battle_date < %L',
                    tbl_name || '_default', target_date, bound_date
                );
                EXECUTE format(
                    'ALTER TABLE %I ATTACH PARTITION %I DEFAULT',
                    tbl_name, tbl_name || '_default'
                );
            END IF;
        END LOOP;
        i := i + 1;
    END LOOP;
END;
$$;

-- -------------------------------------------------------------
-- 전체 수집 전투의 오래된 파티션 삭제 함수
-- drop_old_partitions 의 사본이다. 다루는 테이블만 다르다.
-- -------------------------------------------------------------
DROP FUNCTION IF EXISTS drop_old_collection_full_battle_partitions(date, int);

CREATE OR REPLACE FUNCTION drop_old_collection_full_battle_partitions(base_date date, retention_days int)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    cutoff_date date := base_date - retention_days;
    tables_in_lock_order text[] := ARRAY['collection_full_battle', 'collection_full_battle_team_player'];
    rec record;
BEGIN
    FOR rec IN
        SELECT c.relname AS partition_name, p.relname AS parent_name
        FROM pg_inherits i
        JOIN pg_class c ON c.oid = i.inhrelid
        JOIN pg_class p ON p.oid = i.inhparent
        WHERE p.relname = ANY (tables_in_lock_order)
          AND c.relname ~ '_p_\d{8}$'
          AND to_date(substring(c.relname from '_p_(\d{8})$'), 'YYYYMMDD') < cutoff_date
        ORDER BY array_position(tables_in_lock_order, p.relname::text), c.relname
    LOOP
        EXECUTE format('ALTER TABLE %I DETACH PARTITION %I', rec.parent_name, rec.partition_name);
        EXECUTE format('DROP TABLE %I', rec.partition_name);
    END LOOP;
END;
$$;

-- 켜는 날의 지난 7일과 앞 7일(15개). 기존 테이블은 지난 날짜의 파티션이 이미 있지만 새 테이블에는 없다.
-- 배포가 하루 넘게 밀리면 이 문장을 다시 돌린다(있는 파티션은 건너뛴다).
select create_collection_full_battle_partitions(((now() at time zone 'Asia/Seoul')::date - 7), 14);
