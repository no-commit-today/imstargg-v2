-- 적용 시점: core-worker 배포 뒤. 옛 worker 가 기본값을 더는 쓰지 않게 된 뒤에 적용한다. 여러 번 실행해도 같다.
--
-- 응답에 없던 묶음(stats, modeStat, 밴)을 기본값에서 NULL 로 바꾼다(docs/superpowers/specs/2026-11-21-battle-stats-nullable-design.md 4장).
--   1. 전적만: stats 를 저장하기 시작한 때(2026-11-20 13:09:00+09, core-worker 1.2.0) 전에 만든 행은
--      아홉 값을 저장하기 전이다. 모두 NULL 로 바꾼다.
--   2. 한 전투의 팀원이 모두 다섯 값 0 이고 modeStat 유형이 '' 이면 그 전투에는 stats 가 오지 않았다.
--      그 전투의 stats·modeStat 일곱 컬럼을 NULL 로 바꾼다.
--   3. modeStat 유형이 '' 이면 modeStat 이 오지 않았다. 유형과 값을 NULL 로 바꾼다.
--   4. 밴 id 가 0 이면 밴이 오지 않았다. id 와 이름을 NULL 로 바꾼다.
--   2~4 는 세 테이블에 같게 적용한다.
--
-- 적용: 문장마다 statement_timeout 30초 안에 끝나도록 통계 원본은 전투 날짜로, 결과형은 헤더 id 로도 나눴다.
--   행 락만 잡고, 바꾸는 행은 worker 가 다시 건드리지 않으므로 한 트랜잭션으로 적용해도 된다.
--   날짜는 적용 당시 있던 팀원 파티션(2026-11-13~2026-11-27)이다. 그 밖의 날짜(default 파티션 포함)는 테이블마다 마지막 두 문장이 맡는다.
--   2026-11-27 뒤에 적용하면 같은 꼴의 날짜 문장을 늘린다. 마지막 두 문장은 날짜를 나누지 않아 큰 파티션이 여럿이면 30초를 넘을 수 있다.
--   적용 직전·직후 확인 쿼리는 같은 설계 5장에 있다. 직전 쿼리가 0 이 아니면 적용하지 않는다.

-- 전적

update battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null,
    banned_brawler_brawlstars_id = null, banned_brawler_name = null
where created_at < '2026-11-20 13:09:00+09'
  and (stats_kills is not null or stats_mode_stat_type is not null or banned_brawler_brawlstars_id is not null);

update battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where stats_kills is not null
  and battle_id in (
      select battle_id
      from battle_team_player
      group by battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

-- stats_result_battle_team_player

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-13'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-13'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-13' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-13' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-13' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-13' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-14'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-14'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-14' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-14' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-14' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-14' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-15'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-15'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-15' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-15' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-15' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-15' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-16'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-16'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-16' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-16' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-16' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-16' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-17'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-17'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-17' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-17' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-17' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-17' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-18'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-18'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-18' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-18' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-18' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-18' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-19'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-19'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-19' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-19' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-19' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-19' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-20'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-20'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-20' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-20' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-20' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-20' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-21'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-21'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-21' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-21' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-21' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-21' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-22'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-22'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-22' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-22' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-22' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-22' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-23'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-23'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-23' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-23' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-23' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-23' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-24'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-24'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-24' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-24' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-24' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-24' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-25'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-25'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-25' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-25' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-25' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-25' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-26'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-26'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-26' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-26' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-26' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-26' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-27'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date = '2026-11-27'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-27' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-27' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-27' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-27' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date < '2026-11-13'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date < '2026-11-13'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date < '2026-11-13' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date < '2026-11-13' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date < '2026-11-13' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date < '2026-11-13' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date > '2026-11-27'
  and stats_kills is not null
  and (battle_date, stats_result_battle_id) in (
      select battle_date, stats_result_battle_id
      from stats_result_battle_team_player
      where battle_date > '2026-11-27'
      group by battle_date, stats_result_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date > '2026-11-27' and stats_result_battle_id % 4 = 0
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date > '2026-11-27' and stats_result_battle_id % 4 = 1
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date > '2026-11-27' and stats_result_battle_id % 4 = 2
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_result_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date > '2026-11-27' and stats_result_battle_id % 4 = 3
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

-- stats_rank_battle_team_player

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-13'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-13'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-13'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-14'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-14'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-14'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-15'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-15'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-15'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-16'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-16'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-16'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-17'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-17'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-17'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-18'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-18'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-18'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-19'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-19'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-19'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-20'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-20'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-20'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-21'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-21'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-21'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-22'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-22'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-22'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-23'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-23'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-23'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-24'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-24'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-24'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-25'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-25'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-25'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-26'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-26'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-26'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date = '2026-11-27'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date = '2026-11-27'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date = '2026-11-27'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date < '2026-11-13'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date < '2026-11-13'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date < '2026-11-13'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);

update stats_rank_battle_team_player
set stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null,
    stats_damage_taken = null, stats_mode_stat_type = null, stats_mode_stat_value = null
where battle_date > '2026-11-27'
  and stats_kills is not null
  and (battle_date, stats_rank_battle_id) in (
      select battle_date, stats_rank_battle_id
      from stats_rank_battle_team_player
      where battle_date > '2026-11-27'
      group by battle_date, stats_rank_battle_id
      having bool_and(stats_kills = 0 and stats_deaths = 0 and stats_damage_dealt = 0 and stats_healing = 0 and stats_damage_taken = 0 and stats_mode_stat_type = ''));

update stats_rank_battle_team_player
set stats_mode_stat_type        = case when stats_mode_stat_type = '' then null else stats_mode_stat_type end,
    stats_mode_stat_value        = case when stats_mode_stat_type = '' then null else stats_mode_stat_value end,
    banned_brawler_brawlstars_id = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_brawlstars_id end,
    banned_brawler_name          = case when banned_brawler_brawlstars_id = 0 then null else banned_brawler_name end
where battle_date > '2026-11-27'
  and (stats_mode_stat_type = '' or banned_brawler_brawlstars_id = 0);
