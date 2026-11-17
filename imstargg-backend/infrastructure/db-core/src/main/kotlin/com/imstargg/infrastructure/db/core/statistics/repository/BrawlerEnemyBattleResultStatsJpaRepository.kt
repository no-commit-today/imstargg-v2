package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerEnemyBattleResultStatsEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerEnemyBattleResultStatsJpaRepository : JpaRepository<BrawlerEnemyBattleResultStatsEntity, Long> {
    fun findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
        brawlerBrawlStarsId: Long,
    ): List<BrawlerEnemyBattleResultStatsEntity>
}
