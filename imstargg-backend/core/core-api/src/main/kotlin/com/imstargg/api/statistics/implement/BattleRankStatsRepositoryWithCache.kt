package com.imstargg.api.statistics.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerRankStats
import com.imstargg.api.support.CacheNames
import com.imstargg.core.enums.StatsTierRange
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BattleRankStatsRepositoryWithCache(
    private val battleRankStatsRepository: BattleRankStatsRepository,
) {
    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v4:brawlerRankStats:' + #eventId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerRankStats(
        eventId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerRankStats =
        battleRankStatsRepository.findBrawlerRankStats(
            eventId = eventId,
            tierRange = tierRange,
            patchId = patchId,
        )
}
