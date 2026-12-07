package com.imstargg.api.statistics.controller.query

import com.imstargg.api.brawlstars.application.BrawlerService
import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.statistics.application.BattleRankStatisticsService
import com.imstargg.api.statistics.application.BattleResultStatisticsService
import com.imstargg.api.statistics.application.BrawlerItemOwnershipStatisticsService
import com.imstargg.api.statistics.application.StatisticsPatchService
import com.imstargg.api.statistics.controller.response.BrawlerBuffyOwnershipStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerEnemyResultStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerItemOwnershipStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerItemOwnershipStatisticsResponse
import com.imstargg.api.statistics.controller.response.BrawlerPairResultStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerRankStatisticsResponse
import com.imstargg.api.statistics.controller.response.BrawlerResultStatisticsResponse
import com.imstargg.api.statistics.controller.response.BrawlerTrioResultStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.StatisticsPatchResponse
import com.imstargg.api.statistics.domain.StatisticsPatch
import com.imstargg.api.support.ListResponse
import com.imstargg.core.enums.BrawlerTrophyRange
import com.imstargg.core.enums.StatsTierRange
import org.springframework.stereotype.Component
import java.time.LocalDate

@Component
class StatisticsQueryComposer(
    private val brawlerService: BrawlerService,
    private val battleResultStatisticsService: BattleResultStatisticsService,
    private val battleRankStatisticsService: BattleRankStatisticsService,
    private val brawlerItemOwnershipStatisticsService: BrawlerItemOwnershipStatisticsService,
    private val statisticsPatchService: StatisticsPatchService,
) {
    fun getPatches(): ListResponse<StatisticsPatchResponse> =
        ListResponse(statisticsPatchService.getRecentPatches().map { StatisticsPatchResponse.of(it) })

    /** 패치일을 패치로 바꾼다. 선택할 수 없는 패치일이면 NOT_FOUND 다. */
    fun getPatch(patchDate: LocalDate): StatisticsPatch = statisticsPatchService.getPatch(patchDate)

    fun getBrawlerResultStatistics(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): BrawlerResultStatisticsResponse {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        return BrawlerResultStatisticsResponse.of(
            battleResultStatisticsService.getBrawlerResultStatistics(
                eventId = eventId,
                tierRange = tierRange,
                patchId = patch.id,
            ),
            brawlers,
        )
    }

    fun getBrawlerPairResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerPairResultStatisticsItemResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        val statistics =
            battleResultStatisticsService.getBrawlerPairResultStatistics(
                brawlerId = brawlerId,
                tierRange = tierRange,
                patchId = patch.id,
            )
        return statistics.items.map { item ->
            BrawlerPairResultStatisticsItemResponse(
                brawler = brawlers.find(item.brawlerId)?.let { BrawlerResponse.of(it) },
                pairBrawler = brawlers.find(item.pairBrawlerId)?.let { BrawlerResponse.of(it) },
                battleCount = item.battleCount,
                pickRate = item.pickRate,
                winRate = item.winRate,
            )
        }
    }

    fun getBrawlerTrioResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerTrioResultStatisticsItemResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        val statistics =
            battleResultStatisticsService.getBrawlerTrioResultStatistics(
                brawlerId = brawlerId,
                tierRange = tierRange,
                patchId = patch.id,
            )
        return statistics.items.map { item ->
            BrawlerTrioResultStatisticsItemResponse(
                brawler = brawlers.toBrawlerResponse(item.brawlerId),
                pairBrawlers = item.pairBrawlerIds.map { pairBrawlerId -> brawlers.toBrawlerResponse(pairBrawlerId) },
                battleCount = item.battleCount,
                pickRate = item.pickRate,
                winRate = item.winRate,
            )
        }
    }

    fun getEnemyResultStatistics(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerEnemyResultStatisticsItemResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        val statistics =
            battleResultStatisticsService.getEnemyResultStatistics(
                brawlerId = brawlerId,
                tierRange = tierRange,
                patchId = patch.id,
            )
        return statistics.items.map { item ->
            BrawlerEnemyResultStatisticsItemResponse(
                brawler = brawlers.find(item.brawlerId)?.let { BrawlerResponse.of(it) },
                enemyBrawler = brawlers.find(item.enemyBrawlerId)?.let { BrawlerResponse.of(it) },
                battleCount = item.battleCount,
                pickRate = item.pickRate,
                winRate = item.winRate,
            )
        }
    }

    fun getBrawlerRankStatistics(
        eventId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerRankStatisticsResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        return battleRankStatisticsService
            .getBrawlerRankStatistics(
                eventId = eventId,
                tierRange = tierRange,
                patchId = patch.id,
            ).items
            .map { BrawlerRankStatisticsResponse.of(it, brawlers.toBrawlerResponse(it.brawlerId)) }
    }

    fun getBrawlerItemOwnershipStatistics(
        brawlerId: BrawlStarsId,
        trophyRange: BrawlerTrophyRange,
    ): BrawlerItemOwnershipStatisticsResponse {
        val gears = brawlerItemOwnershipStatisticsService.getGearOwnership(brawlerId, trophyRange)
        val gadgets = brawlerItemOwnershipStatisticsService.getGadgetOwnership(brawlerId, trophyRange)
        val starPowers = brawlerItemOwnershipStatisticsService.getStarPowerOwnership(brawlerId, trophyRange)
        val hyperCharges = brawlerItemOwnershipStatisticsService.getHyperChargeOwnership(brawlerId, trophyRange)
        val buffies = brawlerItemOwnershipStatisticsService.getBuffyOwnership(brawlerId, trophyRange)

        return BrawlerItemOwnershipStatisticsResponse(
            gears = gears.map { BrawlerItemOwnershipStatisticsItemResponse.of(it) },
            gadgets = gadgets.map { BrawlerItemOwnershipStatisticsItemResponse.of(it) },
            starPowers = starPowers.map { BrawlerItemOwnershipStatisticsItemResponse.of(it) },
            hyperCharges = hyperCharges.map { BrawlerItemOwnershipStatisticsItemResponse.of(it) },
            buffies = buffies.map { BrawlerBuffyOwnershipStatisticsItemResponse.of(it) },
        )
    }

    private fun brawlers(): Brawlers = Brawlers(brawlerService.getAll())

    private fun Brawlers.toBrawlerResponse(id: BrawlStarsId): BrawlerResponse? = find(id)?.let { BrawlerResponse.of(it) }
}
