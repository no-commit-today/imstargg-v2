package com.imstargg.api.statistics.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerRankStatistics
import com.imstargg.api.statistics.implement.BattleRankStatisticsRepositoryWithCache
import com.imstargg.core.enums.StatsTierRange
import org.springframework.stereotype.Service

@Service
class BattleRankStatisticsService(
    private val rankRepository: BattleRankStatisticsRepositoryWithCache,
) {
    fun getBrawlerRankStatistics(
        eventId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerRankStatistics =
        rankRepository.findBrawlerRankStatistics(
            eventId = eventId,
            tierRange = tierRange,
            patchId = patchId,
        )
}
