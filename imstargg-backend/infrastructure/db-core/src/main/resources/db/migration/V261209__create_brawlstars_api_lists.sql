-- 공식 API 가 준 마지막 브롤러·브롤러 항목·이벤트 모드 목록 테이블 셋. 수집 잡이 수집마다 통째로 바꾸고, 배치의 감지가 읽는다.
-- 적용 시점: 백엔드 배포 전.
-- 영향: 새 테이블뿐이라 옛 앱에 영향 없다. 첫 수집 전에는 비어 있고, 그동안 감지는 쉰다.
-- 롤백: drop table if exists brawlstars_api_event_mode, brawlstars_api_brawler_item, brawlstars_api_brawler;
-- 멱등: 여러 번 실행해도 같다.
create table if not exists brawlstars_api_brawler
(
    brawlstars_api_brawler_id bigint generated always as identity primary key,
    brawlstars_id             bigint       not null,
    name                      varchar(255) not null,
    collected_at              timestamptz  not null,
    created_at                timestamptz  not null default now(),
    updated_at                timestamptz  not null default now()
);
create unique index if not exists uk_brawlstars_api_brawler__brawlstars_id on brawlstars_api_brawler (brawlstars_id);

create table if not exists brawlstars_api_brawler_item
(
    brawlstars_api_brawler_item_id bigint generated always as identity primary key,
    brawler_brawlstars_id          bigint       not null,
    type                           varchar(30)  not null,
    brawlstars_id                  bigint       not null,
    name                           varchar(255) not null,
    collected_at                   timestamptz  not null,
    created_at                     timestamptz  not null default now(),
    updated_at                     timestamptz  not null default now()
);
create unique index if not exists uk_brawlstars_api_brawler_item__brawler_type_id on brawlstars_api_brawler_item (brawler_brawlstars_id, type, brawlstars_id);

create table if not exists brawlstars_api_event_mode
(
    brawlstars_api_event_mode_id bigint generated always as identity primary key,
    brawlstars_id                bigint       not null,
    name                         varchar(255) null,
    collected_at                 timestamptz  not null,
    created_at                   timestamptz  not null default now(),
    updated_at                   timestamptz  not null default now()
);
create unique index if not exists uk_brawlstars_api_event_mode__brawlstars_id on brawlstars_api_event_mode (brawlstars_id);
