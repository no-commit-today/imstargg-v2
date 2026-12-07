package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.StatsResultBattleEntity

interface StatsResultBattleJpaRepositoryCustom {
    fun findAllBattleKeysByStatsResultBattles(statsResultBattles: Collection<StatsResultBattleEntity>): Set<String>
}
