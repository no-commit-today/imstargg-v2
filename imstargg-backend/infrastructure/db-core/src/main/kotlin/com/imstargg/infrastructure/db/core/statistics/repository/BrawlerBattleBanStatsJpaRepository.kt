package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleBanStatsEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerBattleBanStatsJpaRepository : JpaRepository<BrawlerBattleBanStatsEntity, Long> {
    fun findAllByBrawlStarsPatchIdAndTierRange(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
    ): List<BrawlerBattleBanStatsEntity>

    fun findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
        eventBrawlStarsId: Long,
    ): List<BrawlerBattleBanStatsEntity>
}
