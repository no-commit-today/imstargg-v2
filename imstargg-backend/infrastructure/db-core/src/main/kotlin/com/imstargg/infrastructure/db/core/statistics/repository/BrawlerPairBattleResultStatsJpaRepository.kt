package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerPairBattleResultStatsEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerPairBattleResultStatsJpaRepository : JpaRepository<BrawlerPairBattleResultStatsEntity, Long> {
    fun findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
        brawlerBrawlStarsId: Long,
    ): List<BrawlerPairBattleResultStatsEntity>
}
