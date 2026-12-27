package com.imstargg.api.statistics.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerEnemyResultStats
import com.imstargg.api.statistics.domain.BrawlerEventResultStats
import com.imstargg.api.statistics.domain.BrawlerPairResultStats
import com.imstargg.api.statistics.domain.BrawlerResultStats
import com.imstargg.api.statistics.domain.BrawlerTrioResultStats
import com.imstargg.api.statistics.implement.BattleResultStatsRepositoryWithCache
import com.imstargg.core.enums.StatsTierRange
import org.springframework.stereotype.Service

@Service
class BattleResultStatsService(
    private val resultRepository: BattleResultStatsRepositoryWithCache,
) {
    fun getBrawlerResultStats(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerResultStats =
        resultRepository.findBrawlerResultStats(
            eventId = eventId,
            tierRange = tierRange,
            patchId = patchId,
        )

    fun getBrawlerEventResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEventResultStats =
        resultRepository.findBrawlerEventResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    fun getBrawlerPairResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerPairResultStats =
        resultRepository.findBrawlerPairResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    fun getBrawlerTrioResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerTrioResultStats =
        resultRepository.findBrawlerTrioResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )

    fun getEnemyResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchId: Long,
    ): BrawlerEnemyResultStats =
        resultRepository.findBrawlerEnemyResultStats(
            brawlerId = brawlerId,
            tierRange = tierRange,
            patchId = patchId,
        )
}
