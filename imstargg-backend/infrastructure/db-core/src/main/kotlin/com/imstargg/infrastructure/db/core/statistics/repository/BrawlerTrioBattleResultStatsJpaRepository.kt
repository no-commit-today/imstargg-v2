package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerTrioBattleResultStatsEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BrawlerTrioBattleResultStatsJpaRepository : JpaRepository<BrawlerTrioBattleResultStatsEntity, Long> {
    fun findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
        brawlerBrawlStarsId: Long,
    ): List<BrawlerTrioBattleResultStatsEntity>
}
