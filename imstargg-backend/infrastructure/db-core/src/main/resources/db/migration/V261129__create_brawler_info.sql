-- 브롤러 정보 문서 테이블. 수집 스킬이 만든 브롤러마다의 문서(설명, 체력, 공격, 아이템 설명)를 jsonb 로 통째 담는다.
-- 적용 시점: 백엔드 배포 전.
-- 영향: 새 테이블뿐이라 옛 앱에 영향 없다.
-- 롤백: drop table if exists brawler_info;
-- 멱등: 여러 번 실행해도 같다.
create table if not exists brawler_info
(
    brawler_info_id       bigint generated always as identity primary key,
    brawler_brawlstars_id bigint      not null,
    document              jsonb       not null,
    document_version      int         not null,
    game_version          varchar(45) not null,
    created_at            timestamptz not null default now(),
    updated_at            timestamptz not null default now()
);
create unique index if not exists uk_brawler_info__brawler_brawlstars_id on brawler_info (brawler_brawlstars_id);
