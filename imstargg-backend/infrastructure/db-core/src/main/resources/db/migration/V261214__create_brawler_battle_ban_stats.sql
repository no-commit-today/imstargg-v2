-- 패치별 브롤러 밴 통계 테이블. 경쟁전 구간만 있고 잡이 SQL 로 직접 쓴다.
-- 적용 시점: core-api · core-batch 배포 전.
-- 영향: 빈 테이블 하나를 새로 만든다. 옛 앱에 영향 없다.
-- 롤백: 첫 집계 전(밴 체크포인트 줄이 없을 때)에만 drop table if exists brawler_battle_ban_stats;
--       그 뒤는 체크포인트 줄과 통계 줄을 한 트랜잭션에서 함께 지운다(계획의 되돌리기).
-- 멱등: 여러 번 실행해도 같다.
-- brawler_battle_ban_stats table
-- 패치별 브롤러 밴 통계. 경쟁전 구간만 있다. 한 줄의 키는 패치 × 티어 구간 × 이벤트 × 밴된 브롤러.
-- battle_count 는 그 브롤러가 밴된 밴 전투 수(전투당 1), total_count 는 그 브롤러를 밴한 슬롯 수다.
-- 범위의 밴 전투 수는 total_count 합 ÷ 6 이다.
create table if not exists brawler_battle_ban_stats
(
    brawler_battle_ban_stats_id bigint generated always as identity primary key,
    brawlstars_patch_id         bigint      not null,
    tier_range                  varchar(45) not null,
    event_brawlstars_id         bigint      not null,
    brawler_brawlstars_id       bigint      not null,
    battle_count                bigint      not null,
    total_count                 bigint      not null,
    created_at                  timestamptz not null default now(),
    updated_at                  timestamptz not null default now()
);
create unique index if not exists uk_brawler_battle_ban_stats__1
    on brawler_battle_ban_stats (brawlstars_patch_id, tier_range, event_brawlstars_id, brawler_brawlstars_id);
