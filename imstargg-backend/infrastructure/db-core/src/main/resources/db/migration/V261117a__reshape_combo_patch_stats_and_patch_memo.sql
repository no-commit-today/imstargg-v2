-- 패치 통계 전환의 마이그레이션. 2인·3인 패치 통계 테이블을 지우고 브롤러 기준 줄 모양으로 다시 만든다.
-- 대상: brawler_pair_battle_result_stats, brawler_trio_battle_result_stats, brawlstars_patch(메모 not null)
--
-- 배경: 패치 통계 전환 설계(docs/superpowers/specs/2026-11-16-patch-statistics-switch-design.md 3.1, 결정 4·6·7).
--   - 지금(V261114a)은 조합당 한 줄이다. 2인 brawler1 < brawler2, 3인 brawler1 < brawler2 < brawler3 로 정렬하고,
--     티어 구간은 멤버 중 최저 trophies 로 정한다.
--   - 바뀐 뒤에는 브롤러(X) 기준 줄이다. 2인은 (X, 짝), 3인은 (X, 짝1 < 짝2) 이고 티어 구간은 X 본인 trophies 로 정한다.
--     한 줄 = "(패치, 티어 구간)에서 X 가 이 짝과 한 팀이었던 전투의 승·패·무". 2인 조합 하나는 두 줄, 3인 조합 하나는 세 줄이다.
--   - 유니크가 (패치, 티어 구간, X)로 시작해 X 의 줄 조회를 겸한다. 자리 인덱스(…__brawler2, …__brawler3)는 만들지 않는다.
--   - 테이블이 운영에 이미 있어 V261114a 를 고칠 수 없으므로 이 파일이 지우고 다시 만든다. 지금 두 테이블은 0줄이라 옮길 데이터가 없다.
--
--   - 패치 메모(brawlstars_patch.memo)를 not null default '' 로 바꾼다. 빈 메모와 메모 없음을 한 값('')으로 모은다.
--     null 줄은 ''로 채운 뒤 제약을 건다. 같은 트랜잭션 안에 둔다(스펙 3.5, 결정 13).
--
-- 적용 시점: 릴리스 날 앱 배포 전에 적용한다(스펙 4.2 의 2번). 이 파일을 적용한 뒤에는 1.0.0 의 2인·3인 패치 잡을 돌리지 않는다
--   (옛 컬럼 이름의 SQL 로 실패한다). V261114a 를 적용한 DB 에만 적용한다(두 테이블과 stats_checkpoint 가 있어야 한다).
--
-- 적용: psql -v ON_ERROR_STOP=1 -f V261117a__reshape_combo_patch_stats_and_patch_memo.sql
--   - 한 트랜잭션이다. 가드가 멈추거나 락을 못 잡으면 아무것도 바뀌지 않는다.
--   - lock_timeout 3s(트랜잭션 설정). 두 조합 테이블과 brawlstars_patch 에 ACCESS EXCLUSIVE 를 잡는다. 두 조합 테이블은 빈 테이블이고
--     brawlstars_patch 는 줄이 적어 잡는 시간은 짧다. 두 조합 테이블은 가드 앞에서 잡아, 가드와 drop 사이에 줄이 들어오지 못하게 한다.
--
-- 두 테이블은 0줄이어야 한다. 두 테이블에 줄이 있거나 stats_checkpoint 에 2인·3인 유형의 줄이 있으면 가드가 예외로 멈춘다.
--   집계 규칙이 바뀌는 유형은 빈 테이블에서 시작해야 한다(스펙 3.2). 줄이 생긴 뒤라면 줄과 체크포인트를 지우고 다시 채운다.
--
-- 멱등: 다시 적용해도 결과가 같다. 두 번째 적용은 새 모양의 빈 테이블을 다시 지우고 만들 뿐이다. 채워진 뒤에 다시 적용하면 가드가 막는다.

begin;

set local lock_timeout = '3s';

-- 가드와 drop 사이에 줄이 들어오지 못하게 두 조합 테이블을 먼저 잡는다.
-- stats_checkpoint 는 잠그지 않는다. 다른 유형의 잡이 같은 테이블을 쓰고, 가드는 2인·3인 유형의 줄만 본다.
lock table brawler_pair_battle_result_stats, brawler_trio_battle_result_stats in access exclusive mode;

-- -------------------------------------------------------------
-- 1. 가드: 두 테이블이 비어 있고 2인·3인 체크포인트가 없어야 한다.
-- -------------------------------------------------------------
do $$
begin
    if exists (select 1 from brawler_pair_battle_result_stats)
        or exists (select 1 from brawler_trio_battle_result_stats)
        or exists (
            select 1 from stats_checkpoint
            where stats_type in ('BRAWLER_PAIR_BATTLE_RESULT', 'BRAWLER_TRIO_BATTLE_RESULT')
        ) then
        raise exception '2인·3인 패치 통계에 줄이나 체크포인트가 있다. 지우고 다시 만들 수 없다';
    end if;
end $$;

-- -------------------------------------------------------------
-- 2. 2인·3인 패치 통계 테이블을 브롤러 기준 줄 모양으로 다시 만든다.
--    인덱스·CHECK·identity 시퀀스는 테이블과 함께 지워진다.
-- -------------------------------------------------------------
drop table if exists brawler_pair_battle_result_stats;
drop table if exists brawler_trio_battle_result_stats;

-- 패치별 브롤러 pair(같은 팀 2인 조합) 전투 결과 통계
create table if not exists brawler_pair_battle_result_stats
(
    brawler_pair_battle_result_stats_id bigint generated always as identity primary key,
    brawlstars_patch_id                 bigint      not null,
    tier_range                          varchar(45) not null,
    brawler_brawlstars_id               bigint      not null,
    pair_brawler_brawlstars_id          bigint      not null,
    victory_count                       bigint      not null,
    defeat_count                        bigint      not null,
    draw_count                          bigint      not null,
    total_count                         bigint      not null,
    created_at                          timestamptz not null default now(),
    updated_at                          timestamptz not null default now(),
    constraint ck_brawler_pair_battle_result_stats_distinct_brawler
        check (brawler_brawlstars_id <> pair_brawler_brawlstars_id)
);
create unique index if not exists uk_brawler_pair_battle_result_stats__1
    on brawler_pair_battle_result_stats (brawlstars_patch_id, tier_range, brawler_brawlstars_id, pair_brawler_brawlstars_id);

-- 패치별 브롤러 trio(같은 팀 3인 조합 = 3v3 한 팀 전체) 전투 결과 통계
create table if not exists brawler_trio_battle_result_stats
(
    brawler_trio_battle_result_stats_id bigint generated always as identity primary key,
    brawlstars_patch_id                 bigint      not null,
    tier_range                          varchar(45) not null,
    brawler_brawlstars_id               bigint      not null,
    pair_brawler1_brawlstars_id         bigint      not null,
    pair_brawler2_brawlstars_id         bigint      not null,
    victory_count                       bigint      not null,
    defeat_count                        bigint      not null,
    draw_count                          bigint      not null,
    total_count                         bigint      not null,
    created_at                          timestamptz not null default now(),
    updated_at                          timestamptz not null default now(),
    constraint ck_brawler_trio_battle_result_stats_distinct_brawler
        check (
            brawler_brawlstars_id <> pair_brawler1_brawlstars_id
                and brawler_brawlstars_id <> pair_brawler2_brawlstars_id
                and pair_brawler1_brawlstars_id < pair_brawler2_brawlstars_id
            )
);
create unique index if not exists uk_brawler_trio_battle_result_stats__1
    on brawler_trio_battle_result_stats (
        brawlstars_patch_id, tier_range, brawler_brawlstars_id, pair_brawler1_brawlstars_id, pair_brawler2_brawlstars_id
    );

-- -------------------------------------------------------------
-- 3. 패치 메모: null 을 빈 문자열로 채우고 not null default '' 로 바꾼다.
-- -------------------------------------------------------------
update brawlstars_patch set memo = '' where memo is null;
alter table brawlstars_patch alter column memo set default '';
alter table brawlstars_patch alter column memo set not null;

commit;
