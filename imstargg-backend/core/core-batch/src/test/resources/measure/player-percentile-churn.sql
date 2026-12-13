-- 백분위 값 테이블을 순회가 한 바퀴 넘게 고쳐 쓴 것처럼 만든다(측정용 PostgreSQL 에서만 돌린다).
-- 4% 씩 32번 고쳐 쓴다. r번째(0~31)는 collection_player_id % 25 = r % 25 인 줄의 trophies 와 트로피 묶음을 고치고,
-- received_at 을 기준 시각(2026-12-10 00:00 UTC) - (31 - r)일에서 거슬러 하루 안의 고른 시각으로 적는다.
-- 묶음은 키 하나(16000000)의 값을 바꾸고(그 키가 없으면 더한다) 통째로 새로 적힌다. 측정 SQL 이라 DB 함수를 쓴다.
-- 끝나면 7일 창에 마지막 일곱 번의 줄(28%)이 들고, 본체 전체에 흩어져 있다. 스냅샷 두 시간치는 기준 시각 뒤다.
-- 빈 계정(트로피 0)과 없는 태그(값 없음)의 trophies 는 그대로 둔다(빈 계정이 빈 계정으로 남는다. 빈 계정의 판정은 묶음을 보지 않는다).
-- 문장마다 따로 커밋한다(psql 의 자동 커밋). 한 트랜잭션으로 묶으면 자동 정리가 죽은 줄을 거두지 못한다. 문장 사이에 정리 명령을 넣지 않는다.
-- 돌리기: docker exec -i percentile-measure-pg psql -U postgres -d measure < core/core-batch/src/test/resources/measure/player-percentile-churn.sql
\set ON_ERROR_STOP on
\timing on
select now() as started_at;

\echo r=0 residue=0 days=31
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 0),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '31 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 0;

\echo r=1 residue=1 days=30
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 1),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '30 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 1;

\echo r=2 residue=2 days=29
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 2),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '29 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 2;

\echo r=3 residue=3 days=28
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 3),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '28 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 3;

\echo r=4 residue=4 days=27
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 4),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '27 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 4;

\echo r=5 residue=5 days=26
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 5),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '26 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 5;

\echo r=6 residue=6 days=25
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 6),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '25 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 6;

\echo r=7 residue=7 days=24
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 7),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '24 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 7;

\echo r=8 residue=8 days=23
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 8),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '23 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 8;

\echo r=9 residue=9 days=22
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 9),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '22 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 9;

\echo r=10 residue=10 days=21
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 10),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '21 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 10;

\echo r=11 residue=11 days=20
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 11),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '20 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 11;

\echo r=12 residue=12 days=19
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 12),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '19 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 12;

\echo r=13 residue=13 days=18
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 13),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '18 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 13;

\echo r=14 residue=14 days=17
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 14),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '17 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 14;

\echo r=15 residue=15 days=16
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 15),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '16 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 15;

\echo r=16 residue=16 days=15
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 16),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '15 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 16;

\echo r=17 residue=17 days=14
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 17),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '14 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 17;

\echo r=18 residue=18 days=13
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 18),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '13 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 18;

\echo r=19 residue=19 days=12
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 19),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '12 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 19;

\echo r=20 residue=20 days=11
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 20),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '11 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 20;

\echo r=21 residue=21 days=10
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 21),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '10 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 21;

\echo r=22 residue=22 days=9
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 22),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '9 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 22;

\echo r=23 residue=23 days=8
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 23),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '8 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 23;

\echo r=24 residue=24 days=7
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 24),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '7 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 24;

\echo r=25 residue=0 days=6
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 25),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '6 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 0;

\echo r=26 residue=1 days=5
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 26),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '5 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 1;

\echo r=27 residue=2 days=4
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 27),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '4 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 2;

\echo r=28 residue=3 days=3
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 28),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '3 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 3;

\echo r=29 residue=4 days=2
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 29),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '2 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 4;

\echo r=30 residue=5 days=1
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 30),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '1 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 5;

\echo r=31 residue=6 days=0
update player_percentile_value
set trophies         = case when trophies > 0 then trophies % 150000 + 1 else trophies end,
    brawler_trophies = brawler_trophies || jsonb_build_object('16000000', 31),
    received_at      = timestamptz '2026-12-10 00:00:00+00' - interval '0 days' - random() * interval '1 day',
    updated_at       = now()
where collection_player_id % 25 = 6;

\echo 고쳐 쓰기 끝
select now() as finished_at;
select relname, n_live_tup, n_dead_tup, last_autovacuum, autovacuum_count, last_autoanalyze, autoanalyze_count
from pg_stat_user_tables
where relname in ('player_percentile_value', 'collection_player_snapshot')
order by relname;
select pg_size_pretty(pg_relation_size('player_percentile_value'))                                           as main,
       pg_size_pretty(pg_table_size('player_percentile_value') - pg_relation_size('player_percentile_value')) as toast_fsm_vm,
       pg_size_pretty(pg_indexes_size('player_percentile_value'))                                             as indexes,
       pg_size_pretty(pg_total_relation_size('player_percentile_value'))                                      as total;
