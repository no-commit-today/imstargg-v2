package com.imstargg.api.statistics.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerEnemyResultStatistics
import com.imstargg.api.statistics.domain.BrawlerPairResultStatistics
import com.imstargg.api.statistics.domain.BrawlerResultStatistics
import com.imstargg.api.statistics.domain.BrawlerTrioResultStatistics
import com.imstargg.api.support.CacheNames
import com.imstargg.core.enums.StatsTierRange
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BattleResultStatisticsRepositoryWithCache(
    private val battleResultStatisticsRepository: BattleResultStatisticsRepository,
) {
    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v7:brawlerResultStats:' + #eventId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerResultStatistics(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerResultStatistics =
        battleResultStatisticsRepository.findBrawlerResultStatistics(
            eventId = eventId,
            tierRange = tierRange,
            patchId = patchId,
        )

    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v5:brawlerPairResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerPairResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerPairResultStatistics =
        battleResultStatisticsRepository.findBrawlerPairResultStatistics(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v3:brawlerTrioResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerTrioResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerTrioResultStatistics =
        battleResultStatisticsRepository.findBrawlerTrioResultStatistics(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v5:brawlerEnemyResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerEnemyResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEnemyResultStatistics =
        battleResultStatisticsRepository.findBrawlerEnemyResultStatistics(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )
}
