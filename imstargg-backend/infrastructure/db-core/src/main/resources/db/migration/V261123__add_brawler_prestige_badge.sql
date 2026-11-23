create table if not exists brawler_prestige_badge
(
    brawler_prestige_badge_id bigint generated always as identity primary key,
    brawler_brawlstars_id     bigint       not null,
    badge_tier                integer      not null check (badge_tier between 0 and 13),
    stored_name               varchar(255) not null,
    created_at                timestamptz  not null default now(),
    updated_at                timestamptz  not null default now()
);
create unique index if not exists uk_brawler_prestige_badge__brawlstarsid_badgetier on brawler_prestige_badge (brawler_brawlstars_id, badge_tier);
