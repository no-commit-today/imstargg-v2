create table if not exists battle_event_ranked_event
(
    battle_event_ranked_event_id bigint generated always as identity primary key,
    ranked_season_id             int          not null,
    event_brawlstars_id          bigint       not null,
    created_at                   timestamptz  not null default now(),
    updated_at                   timestamptz  not null default now()
);
create unique index if not exists uk_battle_event_ranked_event__1 on battle_event_ranked_event (ranked_season_id, event_brawlstars_id);

-- 적용 시점: 스펙 8장의 1단계(병합 전)와 6단계(백엔드 배포 뒤). 여러 번 실행해도 같다.
-- 30 은 RankedSeason.V2.FIRST_ID - 1 (1-1 → 31, 5-4 → 50)
do $$
begin
    if to_regclass('battle_event_solo_rank_event') is not null then
        insert into battle_event_ranked_event (ranked_season_id, event_brawlstars_id, created_at, updated_at)
        select 30 + (split_part(solo_rank_season_key, '-', 1)::int - 1) * 4 + split_part(solo_rank_season_key, '-', 2)::int,
               event_brawlstars_id, created_at, updated_at
        from battle_event_solo_rank_event
        on conflict (ranked_season_id, event_brawlstars_id) do nothing;
    end if;
end $$;
