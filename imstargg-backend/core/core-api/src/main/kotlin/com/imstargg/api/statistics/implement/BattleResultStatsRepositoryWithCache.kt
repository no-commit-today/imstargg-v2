package com.imstargg.api.statistics.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerEnemyResultStats
import com.imstargg.api.statistics.domain.BrawlerEventResultStats
import com.imstargg.api.statistics.domain.BrawlerPairResultStats
import com.imstargg.api.statistics.domain.BrawlerResultStats
import com.imstargg.api.statistics.domain.BrawlerTrioResultStats
import com.imstargg.api.support.CacheNames
import com.imstargg.core.enums.StatsTierRange
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository

@Repository
class BattleResultStatsRepositoryWithCache(
    private val battleResultStatsRepository: BattleResultStatsRepository,
) {
    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v9:brawlerResultStats:' + #eventId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerResultStats(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerResultStats =
        battleResultStatsRepository.findBrawlerResultStats(
            eventId = eventId,
            tierRange = tierRange,
            patchId = patchId,
        )

    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v1:brawlerEventResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerEventResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEventResultStats =
        battleResultStatsRepository.findBrawlerEventResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v6:brawlerPairResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerPairResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerPairResultStats =
        battleResultStatsRepository.findBrawlerPairResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v4:brawlerTrioResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerTrioResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerTrioResultStats =
        battleResultStatsRepository.findBrawlerTrioResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    @Cacheable(
        cacheNames = [CacheNames.STATISTICS],
        key = "'v6:brawlerEnemyResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
        sync = true,
    )
    fun findBrawlerEnemyResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEnemyResultStats =
        battleResultStatsRepository.findBrawlerEnemyResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )
}
