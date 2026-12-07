package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.StatsRankBattleEntity

interface StatsRankBattleJpaRepositoryCustom {
    fun findAllBattleKeysByStatsRankBattles(statsRankBattles: Collection<StatsRankBattleEntity>): Set<String>
}
