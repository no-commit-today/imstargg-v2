package com.imstargg.api.statistics.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerRankStats
import com.imstargg.api.statistics.implement.BattleRankStatsRepositoryWithCache
import com.imstargg.core.enums.StatsTierRange
import org.springframework.stereotype.Service

@Service
class BattleRankStatsService(
    private val rankRepository: BattleRankStatsRepositoryWithCache,
) {
    fun getBrawlerRankStats(
        eventId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerRankStats =
        rankRepository.findBrawlerRankStats(
            eventId = eventId,
            tierRange = tierRange,
            patchId = patchId,
        )
}
