-- 적용 시점: 스펙 8장의 4단계. 패치 통계 잡이 돌지 않는 사이에 실행한다.
update brawler_battle_result_stats set tier_range = 'RANKED_MYTHIC_PLUS' where tier_range = 'SOLO_RANK_MYTHIC_PLUS';
update brawler_battle_result_stats set tier_range = 'RANKED_LEGENDARY_PLUS' where tier_range = 'SOLO_RANK_LEGENDARY_PLUS';
update brawler_battle_result_stats set tier_range = 'RANKED_MASTERS_PLUS' where tier_range = 'SOLO_RANK_MASTER_PLUS';
update brawler_battle_rank_stats set tier_range = 'RANKED_MYTHIC_PLUS' where tier_range = 'SOLO_RANK_MYTHIC_PLUS';
update brawler_battle_rank_stats set tier_range = 'RANKED_LEGENDARY_PLUS' where tier_range = 'SOLO_RANK_LEGENDARY_PLUS';
update brawler_battle_rank_stats set tier_range = 'RANKED_MASTERS_PLUS' where tier_range = 'SOLO_RANK_MASTER_PLUS';
update brawler_enemy_battle_result_stats set tier_range = 'RANKED_MYTHIC_PLUS' where tier_range = 'SOLO_RANK_MYTHIC_PLUS';
update brawler_enemy_battle_result_stats set tier_range = 'RANKED_LEGENDARY_PLUS' where tier_range = 'SOLO_RANK_LEGENDARY_PLUS';
update brawler_enemy_battle_result_stats set tier_range = 'RANKED_MASTERS_PLUS' where tier_range = 'SOLO_RANK_MASTER_PLUS';
update brawler_pair_battle_result_stats set tier_range = 'RANKED_MYTHIC_PLUS' where tier_range = 'SOLO_RANK_MYTHIC_PLUS';
update brawler_pair_battle_result_stats set tier_range = 'RANKED_LEGENDARY_PLUS' where tier_range = 'SOLO_RANK_LEGENDARY_PLUS';
update brawler_pair_battle_result_stats set tier_range = 'RANKED_MASTERS_PLUS' where tier_range = 'SOLO_RANK_MASTER_PLUS';
update brawler_trio_battle_result_stats set tier_range = 'RANKED_MYTHIC_PLUS' where tier_range = 'SOLO_RANK_MYTHIC_PLUS';
update brawler_trio_battle_result_stats set tier_range = 'RANKED_LEGENDARY_PLUS' where tier_range = 'SOLO_RANK_LEGENDARY_PLUS';
update brawler_trio_battle_result_stats set tier_range = 'RANKED_MASTERS_PLUS' where tier_range = 'SOLO_RANK_MASTER_PLUS';

-- 되돌리기 (새 값 -> 옛 값)
-- update brawler_battle_result_stats set tier_range = 'SOLO_RANK_MYTHIC_PLUS' where tier_range = 'RANKED_MYTHIC_PLUS';
-- update brawler_battle_result_stats set tier_range = 'SOLO_RANK_LEGENDARY_PLUS' where tier_range = 'RANKED_LEGENDARY_PLUS';
-- update brawler_battle_result_stats set tier_range = 'SOLO_RANK_MASTER_PLUS' where tier_range = 'RANKED_MASTERS_PLUS';
-- update brawler_battle_rank_stats set tier_range = 'SOLO_RANK_MYTHIC_PLUS' where tier_range = 'RANKED_MYTHIC_PLUS';
-- update brawler_battle_rank_stats set tier_range = 'SOLO_RANK_LEGENDARY_PLUS' where tier_range = 'RANKED_LEGENDARY_PLUS';
-- update brawler_battle_rank_stats set tier_range = 'SOLO_RANK_MASTER_PLUS' where tier_range = 'RANKED_MASTERS_PLUS';
-- update brawler_enemy_battle_result_stats set tier_range = 'SOLO_RANK_MYTHIC_PLUS' where tier_range = 'RANKED_MYTHIC_PLUS';
-- update brawler_enemy_battle_result_stats set tier_range = 'SOLO_RANK_LEGENDARY_PLUS' where tier_range = 'RANKED_LEGENDARY_PLUS';
-- update brawler_enemy_battle_result_stats set tier_range = 'SOLO_RANK_MASTER_PLUS' where tier_range = 'RANKED_MASTERS_PLUS';
-- update brawler_pair_battle_result_stats set tier_range = 'SOLO_RANK_MYTHIC_PLUS' where tier_range = 'RANKED_MYTHIC_PLUS';
-- update brawler_pair_battle_result_stats set tier_range = 'SOLO_RANK_LEGENDARY_PLUS' where tier_range = 'RANKED_LEGENDARY_PLUS';
-- update brawler_pair_battle_result_stats set tier_range = 'SOLO_RANK_MASTER_PLUS' where tier_range = 'RANKED_MASTERS_PLUS';
-- update brawler_trio_battle_result_stats set tier_range = 'SOLO_RANK_MYTHIC_PLUS' where tier_range = 'RANKED_MYTHIC_PLUS';
-- update brawler_trio_battle_result_stats set tier_range = 'SOLO_RANK_LEGENDARY_PLUS' where tier_range = 'RANKED_LEGENDARY_PLUS';
-- update brawler_trio_battle_result_stats set tier_range = 'SOLO_RANK_MASTER_PLUS' where tier_range = 'RANKED_MASTERS_PLUS';
