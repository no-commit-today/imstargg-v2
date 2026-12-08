package com.imstargg.api.statistics.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerRankStatistics
import com.imstargg.api.support.CacheNames
import com.imstargg.core.enums.StatsTierRange
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BattleRankStatisticsRepositoryWithCache(
    private val battleRankStatisticsRepository: BattleRankStatisticsRepository,
) {
    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v3:brawlerRankStats:' + #eventId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerRankStatistics(
        eventId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerRankStatistics =
        battleRankStatisticsRepository.findBrawlerRankStatistics(
            eventId = eventId,
            tierRange = tierRange,
            patchId = patchId,
        )
}
