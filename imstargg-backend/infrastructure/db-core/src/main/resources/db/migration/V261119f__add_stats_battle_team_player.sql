-- 적용 시점: 백엔드 배포 전. 방법과 피할 시각은 아래 "적용"에 있다. 여러 번 실행해도 같다.
--
-- 통계 원본(stats_rank_battle, stats_result_battle)의 팀원을 teams 문서에서 팀원 테이블(한 자리 한 행)로 옮긴다.
--   - 헤더의 teams 는 nullable 이 된다. 새 전투는 teams = null 과 팀원 행으로 쓰고, 옛 전투는 보관 기간(45일) 동안 문서를 그대로 둔다.
--   - 헤더에 event_mode, trophy_change(결과형은 duration 도)를 더한다. 옛 앱의 insert 는 기본값으로 채워진다.
--   - 팀원 테이블은 헤더처럼 battle_date 로 일별 파티션을 둔다. 파티션 함수 둘이 네 테이블을 함께 다룬다.
--
-- 테이블을 건드리는 순서: 순위 헤더 → 순위 팀원 → 결과 헤더 → 결과 팀원.
--   worker 의 쓰기와 파티션 함수도 같은 순서로 락을 잡는다. 순서가 다르면 교착이 날 수 있다.
--
-- 적용: lock_timeout 3s 로, 문장 단위로 적용한다. 파일 전체를 한 트랜잭션으로 묶지 않는다(psql -1 금지).
--   묶으면 앞 문장의 배타 락이 끝까지 남아, 결과 헤더를 먼저 조회하는 옛 worker 와 교착이 날 수 있다.
--   교착이나 락 대기 제한으로 실패하면 그 문장부터 다시 실행한다. 모든 문장이 여러 번 실행해도 같다.
--   02:00 KST 의 파티션 잡과 겹치지 않게 한다. 같은 테이블에 DDL 을 건다.
--   패치 통계 잡(3시간마다 0·10·20·30·40분에 시작)이 헤더를 읽는 중이면 락을 못 잡는다. 잡이 끝난 뒤에 다시 한다.
--   alter column ... drop not null 과 기본값이 상수인 add column 은 테이블을 다시 쓰지 않는다(메타데이터 변경).

set lock_timeout = '3s';

-- -------------------------------------------------------------
-- 1. 순위 헤더
-- -------------------------------------------------------------
alter table stats_rank_battle alter column teams drop not null;
alter table stats_rank_battle
    add column if not exists event_mode varchar(65) not null default '',
    add column if not exists trophy_change int not null default 0;

-- -------------------------------------------------------------
-- 2. 순위 팀원
-- -------------------------------------------------------------
create table if not exists stats_rank_battle_team_player
(
    battle_date                  date         not null,
    stats_rank_battle_id         bigint       not null,
    team_idx                     int          not null,
    player_idx                   int          not null,
    brawlstars_tag               varchar(45)  not null,
    name                         varchar(105) not null,
    brawler_brawlstars_id        bigint       not null,
    brawler_name                 varchar(65)  not null default '',
    brawler_power                int          not null,
    brawler_trophies             int          not null,
    brawler_trophy_change        int          not null default 0,
    stats_kills                  int          not null default 0,
    stats_deaths                 int          not null default 0,
    stats_damage_dealt           int          not null default 0,
    stats_healing                int          not null default 0,
    stats_damage_taken           int          not null default 0,
    stats_mode_stat_type         varchar(45)  not null default '',
    stats_mode_stat_value        int          not null default 0,
    banned_brawler_brawlstars_id bigint       not null default 0,
    banned_brawler_name          varchar(65)  not null default '',
    primary key (battle_date, stats_rank_battle_id, team_idx, player_idx)
) partition by range (battle_date);
create table if not exists stats_rank_battle_team_player_default partition of stats_rank_battle_team_player default;

-- -------------------------------------------------------------
-- 3. 결과 헤더
-- -------------------------------------------------------------
alter table stats_result_battle alter column teams drop not null;
alter table stats_result_battle
    add column if not exists event_mode varchar(65) not null default '',
    add column if not exists trophy_change int not null default 0,
    add column if not exists duration int not null default 0;

-- -------------------------------------------------------------
-- 4. 결과 팀원
-- -------------------------------------------------------------
create table if not exists stats_result_battle_team_player
(
    battle_date                  date         not null,
    stats_result_battle_id       bigint       not null,
    team_idx                     int          not null,
    player_idx                   int          not null,
    brawlstars_tag               varchar(45)  not null,
    name                         varchar(105) not null,
    brawler_brawlstars_id        bigint       not null,
    brawler_name                 varchar(65)  not null default '',
    brawler_power                int          not null,
    brawler_trophies             int          not null,
    brawler_trophy_change        int          not null default 0,
    stats_kills                  int          not null default 0,
    stats_deaths                 int          not null default 0,
    stats_damage_dealt           int          not null default 0,
    stats_healing                int          not null default 0,
    stats_damage_taken           int          not null default 0,
    stats_mode_stat_type         varchar(45)  not null default '',
    stats_mode_stat_value        int          not null default 0,
    banned_brawler_brawlstars_id bigint       not null default 0,
    banned_brawler_name          varchar(65)  not null default '',
    primary key (battle_date, stats_result_battle_id, team_idx, player_idx)
) partition by range (battle_date);
create table if not exists stats_result_battle_team_player_default partition of stats_result_battle_team_player default;

-- -------------------------------------------------------------
-- 5. 파티션 함수 (partition-manage.sql 과 같은 내용)
-- -------------------------------------------------------------
-- >>> partition-manage.sql 과 같은 내용 시작
DROP FUNCTION IF EXISTS create_partitions(date, int);

CREATE OR REPLACE FUNCTION create_partitions(base_date date, days_ahead int)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    i int := 0;
    target_date date;
    bound_date date;
    part_name text;
    tbl_name text;
    -- 순서: 순위 헤더 → 순위 팀원 → 결과 헤더 → 결과 팀원 (worker 의 쓰기와 같은 순서로 락을 잡는다)
    tbl_names text[] := ARRAY['stats_rank_battle', 'stats_rank_battle_team_player', 'stats_result_battle', 'stats_result_battle_team_player'];
BEGIN
    WHILE i <= days_ahead LOOP
        target_date := base_date + i;
        bound_date := target_date + 1;
        FOREACH tbl_name IN ARRAY tbl_names LOOP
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
-- 오래된 파티션 삭제 함수
-- base_date 기준 retention_days일 이전 파티션 삭제
-- -------------------------------------------------------------
DROP FUNCTION IF EXISTS drop_old_partitions(date);
DROP FUNCTION IF EXISTS drop_old_partitions(date, int);

CREATE OR REPLACE FUNCTION drop_old_partitions(base_date date, retention_days int)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    cutoff_date date := base_date - retention_days;
    -- 순서: 순위 헤더 → 순위 팀원 → 결과 헤더 → 결과 팀원 (worker 의 쓰기와 같은 순서로 락을 잡는다)
    parent_names text[] := ARRAY['stats_rank_battle', 'stats_rank_battle_team_player', 'stats_result_battle', 'stats_result_battle_team_player'];
    rec record;
BEGIN
    FOR rec IN
        SELECT c.relname AS partition_name, p.relname AS parent_name
        FROM pg_inherits i
        JOIN pg_class c ON c.oid = i.inhrelid
        JOIN pg_class p ON p.oid = i.inhparent
        WHERE p.relname = ANY (parent_names)
          AND c.relname ~ '_p_\d{8}$'
          AND to_date(substring(c.relname from '_p_(\d{8})$'), 'YYYYMMDD') < cutoff_date
        ORDER BY array_position(parent_names, p.relname::text), c.relname
    LOOP
        EXECUTE format('ALTER TABLE %I DETACH PARTITION %I', rec.parent_name, rec.partition_name);
        EXECUTE format('DROP TABLE %I', rec.partition_name);
    END LOOP;
END;
$$;
-- <<< partition-manage.sql 과 같은 내용 끝

-- -------------------------------------------------------------
-- 6. 헤더 파티션이 있는 날짜마다 팀원 파티션을 만든다
--   팀원 default 파티션은 방금 만들어 비어 있으므로 옮길 행이 없다.
--   순서: 순위(헤더 → 팀원) → 결과(헤더 → 팀원).
-- -------------------------------------------------------------
do $$
declare
    rec record;
    part_name text;
begin
    for rec in
        select p.relname as header_name,
               p.relname || '_team_player' as team_player_name,
               to_date(substring(c.relname from '_p_(\d{8})$'), 'YYYYMMDD') as part_date
        from pg_inherits i
        join pg_class c on c.oid = i.inhrelid
        join pg_class p on p.oid = i.inhparent
        where p.relname in ('stats_rank_battle', 'stats_result_battle')
          and c.relname ~ '_p_\d{8}$'
        order by array_position(array['stats_rank_battle', 'stats_result_battle'], p.relname::text), c.relname
    loop
        part_name := rec.team_player_name || '_p_' || to_char(rec.part_date, 'YYYYMMDD');
        if not exists (
            select 1 from pg_class c
            join pg_inherits i on c.oid = i.inhrelid
            where c.relname = part_name
        ) then
            execute format(
                'create table %I partition of %I for values from (%L) to (%L)',
                part_name, rec.team_player_name, rec.part_date, rec.part_date + 1
            );
        end if;
    end loop;
end;
$$;

-- -------------------------------------------------------------
-- 되살리기 SQL (되돌릴 때만 쓴다)
-- teams 가 없는 헤더에 팀원 행으로 옛 모양의 문서를 다시 만들어 넣는다. 옛 배치는 teams 가 없는 헤더를 읽지 못한다.
--   문서 모양: [[{"brawlStarsTag", "name", "brawler": {"brawlStarsId", "name", "power", "trophies"}}]]
--   팀은 team_idx 순, 팀원은 player_idx 순이다.
--
-- 순서: core-worker 롤백 → 새 이미지의 core-worker 파드가 0 인지 확인 → 아래 1)~2) → 3) 이 0 인지 확인
--   → [패치 통계 잡의 간격 안] 구간 값 역방향 update(V261119b 끝의 주석) → core-api·core-batch 롤백.
--   자세한 것은 전투 stats 저장 설계 7.3 에 있다.
--   새 worker 파드가 하나라도 남아 있으면 teams 없는 헤더가 다시 생긴다.
--   3) 이 0 이 아니면 core-batch 를 되돌리지 않는다.
--   패치 통계 잡의 간격 밖에서 해도 된다(새 배치는 두 모양을 다 읽는다).
--   02:00 KST 의 파티션 잡과 겹치지 않게 한다. 잡의 DETACH 가 UPDATE 뒤에 줄을 서고, worker 의 insert 가 그 뒤에 선다.
-- -------------------------------------------------------------
-- 1) 대상 날짜를 뽑는다. 팀원 행은 새 모양 전투에만 있고 기본 키가 날짜로 시작한다.
--    헤더에서 teams is null 로 찾으면 문서로 찬 옛 파티션을 모두 읽는다.
-- select distinct battle_date from stats_rank_battle_team_player order by 1;
-- select distinct battle_date from stats_result_battle_team_player order by 1;
--
-- 2) 1) 의 날짜마다 그 테이블의 문장을 하나씩 실행한다. 문장 하나가 날짜 하나, 트랜잭션 하나다.
--    psql 에서 \set d 'YYYY-MM-DD' 로 날짜를 넣는다. teams is null 조건이라 끊기면 같은 날짜부터 다시 하면 된다.
-- update stats_rank_battle h
-- set teams = d.teams
-- from (
--     select t.stats_rank_battle_id,
--            jsonb_agg(t.team order by t.team_idx) as teams
--     from (
--         select tp.stats_rank_battle_id, tp.team_idx,
--                jsonb_agg(
--                    jsonb_build_object(
--                        'brawlStarsTag', tp.brawlstars_tag,
--                        'name', tp.name,
--                        'brawler', jsonb_build_object(
--                            'brawlStarsId', tp.brawler_brawlstars_id,
--                            'name', tp.brawler_name,
--                            'power', tp.brawler_power,
--                            'trophies', tp.brawler_trophies
--                        )
--                    ) order by tp.player_idx
--                ) as team
--         from stats_rank_battle_team_player tp
--         where tp.battle_date = :'d'
--         group by tp.stats_rank_battle_id, tp.team_idx
--     ) t
--     group by t.stats_rank_battle_id
-- ) d
-- where h.battle_date = :'d'
--   and h.teams is null
--   and h.stats_rank_battle_id = d.stats_rank_battle_id;
--
-- update stats_result_battle h
-- set teams = d.teams
-- from (
--     select t.stats_result_battle_id,
--            jsonb_agg(t.team order by t.team_idx) as teams
--     from (
--         select tp.stats_result_battle_id, tp.team_idx,
--                jsonb_agg(
--                    jsonb_build_object(
--                        'brawlStarsTag', tp.brawlstars_tag,
--                        'name', tp.name,
--                        'brawler', jsonb_build_object(
--                            'brawlStarsId', tp.brawler_brawlstars_id,
--                            'name', tp.brawler_name,
--                            'power', tp.brawler_power,
--                            'trophies', tp.brawler_trophies
--                        )
--                    ) order by tp.player_idx
--                ) as team
--         from stats_result_battle_team_player tp
--         where tp.battle_date = :'d'
--         group by tp.stats_result_battle_id, tp.team_idx
--     ) t
--     group by t.stats_result_battle_id
-- ) d
-- where h.battle_date = :'d'
--   and h.teams is null
--   and h.stats_result_battle_id = d.stats_result_battle_id;
--
-- 3) 끝나면 1) 의 가장 이른 날짜부터 teams 가 없는 헤더가 0 인지 본다. 0 이 아니면 배치를 되돌리지 않는다.
--    psql 에서 \set first_d 'YYYY-MM-DD' 로 1) 의 두 목록을 통틀어 가장 이른 날짜를 넣는다.
-- select count(*) from stats_rank_battle where battle_date >= :'first_d' and teams is null;    -- 0 이어야 한다
-- select count(*) from stats_result_battle where battle_date >= :'first_d' and teams is null;  -- 0 이어야 한다
