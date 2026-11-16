package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleRankStatsEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerBattleRankStatsJpaRepository : JpaRepository<BrawlerBattleRankStatsEntity, Long> {
    fun findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
        eventBrawlStarsId: Long,
    ): List<BrawlerBattleRankStatsEntity>
}
