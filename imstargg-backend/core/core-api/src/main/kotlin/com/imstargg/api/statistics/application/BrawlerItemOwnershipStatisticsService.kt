package com.imstargg.api.statistics.application

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerBuffyOwnershipRate
import com.imstargg.api.statistics.domain.BrawlerItemOwnershipRate
import com.imstargg.api.statistics.implement.BrawlerItemOwnershipStatisticsRepository
import com.imstargg.core.enums.BrawlerTrophyRange
import org.springframework.stereotype.Service

@Service
class BrawlerItemOwnershipStatisticsService(
    private val repository: BrawlerItemOwnershipStatisticsRepository,
) {
    fun getGearOwnership(
        brawlerId: BrawlStarsId,
        trophyRange: BrawlerTrophyRange,
    ): List<BrawlerItemOwnershipRate> =
        repository.findGearOwnership(
            brawlerId = brawlerId,
            trophyRange = trophyRange,
        )

    fun getGadgetOwnership(
        brawlerId: BrawlStarsId,
        trophyRange: BrawlerTrophyRange,
    ): List<BrawlerItemOwnershipRate> =
        repository.findGadgetOwnership(
            brawlerId = brawlerId,
            trophyRange = trophyRange,
        )

    fun getStarPowerOwnership(
        brawlerId: BrawlStarsId,
        trophyRange: BrawlerTrophyRange,
    ): List<BrawlerItemOwnershipRate> =
        repository.findStarPowerOwnership(
            brawlerId = brawlerId,
            trophyRange = trophyRange,
        )

    fun getHyperChargeOwnership(
        brawlerId: BrawlStarsId,
        trophyRange: BrawlerTrophyRange,
    ): List<BrawlerItemOwnershipRate> =
        repository.findHyperChargeOwnership(
            brawlerId = brawlerId,
            trophyRange = trophyRange,
        )

    fun getBuffyOwnership(
        brawlerId: BrawlStarsId,
        trophyRange: BrawlerTrophyRange,
    ): List<BrawlerBuffyOwnershipRate> =
        repository.findBuffyOwnership(
            brawlerId = brawlerId,
            trophyRange = trophyRange,
        )
}
