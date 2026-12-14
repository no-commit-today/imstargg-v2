-- =============================================================
-- 파티션 관리 함수 (PostgreSQL)
-- =============================================================
-- 사용법:
--   SELECT create_partitions('2025-01-24', 7);  -- 2025-01-24부터 7일간 파티션 생성
--   SELECT drop_old_partitions('2025-01-24', 7); -- 2025-01-24 기준 7일 초과 파티션 삭제
--   전체 수집 전투(collection_full_battle*)는 같은 모양의 함수 create_collection_full_battle_partitions,
--   drop_old_collection_full_battle_partitions 로 따로 다룬다(파일 끝).
-- =============================================================

-- -------------------------------------------------------------
-- 파티션 생성 함수
-- base_date부터 days_ahead일 뒤까지 일별 파티션을 미리 생성
-- 이미 존재하는 파티션은 건너뜀
-- 파티션명: {table}_p_YYYYMMDD (해당 날짜 데이터 포함)
-- -------------------------------------------------------------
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
    tables_in_lock_order text[] := ARRAY['stats_rank_battle', 'stats_rank_battle_team_player', 'stats_result_battle', 'stats_result_battle_team_player'];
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
    tables_in_lock_order text[] := ARRAY['stats_rank_battle', 'stats_rank_battle_team_player', 'stats_result_battle', 'stats_result_battle_team_player'];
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
