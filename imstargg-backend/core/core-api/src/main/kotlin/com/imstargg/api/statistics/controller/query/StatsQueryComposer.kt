package com.imstargg.api.statistics.controller.query

import com.imstargg.api.brawlstars.application.BrawlerService
import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.statistics.application.BattleRankStatsService
import com.imstargg.api.statistics.application.BattleResultStatsService
import com.imstargg.api.statistics.application.BrawlerItemOwnershipStatsService
import com.imstargg.api.statistics.application.StatsPatchService
import com.imstargg.api.statistics.controller.response.BrawlerBuffyOwnershipStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerEnemyResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerEventResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerItemOwnershipStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerItemOwnershipStatsResponse
import com.imstargg.api.statistics.controller.response.BrawlerPairResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.BrawlerRankStatsResponse
import com.imstargg.api.statistics.controller.response.BrawlerResultStatsResponse
import com.imstargg.api.statistics.controller.response.BrawlerTrioResultStatsItemResponse
import com.imstargg.api.statistics.controller.response.StatsPatchResponse
import com.imstargg.api.statistics.domain.StatsPatch
import com.imstargg.api.support.ListResponse
import com.imstargg.core.enums.BrawlerTrophyRange
import com.imstargg.core.enums.StatsTierRange
import org.springframework.stereotype.Component
import java.time.LocalDate

@Component
class StatsQueryComposer(
    private val brawlerService: BrawlerService,
    private val battleResultStatsService: BattleResultStatsService,
    private val battleRankStatsService: BattleRankStatsService,
    private val brawlerItemOwnershipStatsService: BrawlerItemOwnershipStatsService,
    private val statsPatchService: StatsPatchService,
) {
    fun getPatches(): ListResponse<StatsPatchResponse> =
        ListResponse(statsPatchService.getRecentPatches().map { StatsPatchResponse.of(it) })

    /** 패치일을 패치로 바꾼다. 선택할 수 없는 패치일이면 NOT_FOUND 다. */
    fun getPatch(patchDate: LocalDate): StatsPatch = statsPatchService.getPatch(patchDate)

    fun getBrawlerResultStats(
        eventId: BrawlStarsId?,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): BrawlerResultStatsResponse {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        return BrawlerResultStatsResponse.of(
            battleResultStatsService.getBrawlerResultStats(
                eventId = eventId,
                tierRange = tierRange,
                patchId = patch.id,
            ),
            brawlers,
        )
    }

    /** 이벤트는 번호로만 준다. 화면이 로테이션 · 경쟁전 맵 목록을 따로 받아 잇는다. */
    fun getBrawlerEventResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerEventResultStatsItemResponse> {
        val patch = getPatch(patchDate)
        return battleResultStatsService
            .getBrawlerEventResultStats(
                brawlerId = brawlerId,
                tierRange = tierRange,
                patchId = patch.id,
            ).items
            .map { BrawlerEventResultStatsItemResponse.of(it) }
    }

    fun getBrawlerPairResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerPairResultStatsItemResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        val stats =
            battleResultStatsService.getBrawlerPairResultStats(
                brawlerId = brawlerId,
                tierRange = tierRange,
                patchId = patch.id,
            )
        return stats.items.map { item ->
            BrawlerPairResultStatsItemResponse(
                brawler = brawlers.toBrawlerResponse(item.brawlerId),
                pairBrawler = brawlers.toBrawlerResponse(item.pairBrawlerId),
                battleCount = item.battleCount,
                pickRate = item.pickRate,
                winRate = item.winRate,
            )
        }
    }

    fun getBrawlerTrioResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerTrioResultStatsItemResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        val stats =
            battleResultStatsService.getBrawlerTrioResultStats(
                brawlerId = brawlerId,
                tierRange = tierRange,
                patchId = patch.id,
            )
        return stats.items.map { item ->
            BrawlerTrioResultStatsItemResponse(
                brawler = brawlers.toBrawlerResponse(item.brawlerId),
                pairBrawlers = item.pairBrawlerIds.map { pairBrawlerId -> brawlers.toBrawlerResponse(pairBrawlerId) },
                battleCount = item.battleCount,
                pickRate = item.pickRate,
                winRate = item.winRate,
            )
        }
    }

    fun getEnemyResultStats(
        brawlerId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerEnemyResultStatsItemResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        val stats =
            battleResultStatsService.getEnemyResultStats(
                brawlerId = brawlerId,
                tierRange = tierRange,
                patchId = patch.id,
            )
        return stats.items.map { item ->
            BrawlerEnemyResultStatsItemResponse(
                brawler = brawlers.toBrawlerResponse(item.brawlerId),
                enemyBrawler = brawlers.toBrawlerResponse(item.enemyBrawlerId),
                battleCount = item.battleCount,
                pickRate = item.pickRate,
                winRate = item.winRate,
            )
        }
    }

    fun getBrawlerRankStats(
        eventId: BrawlStarsId,
        tierRange: StatsTierRange,
        patchDate: LocalDate,
    ): List<BrawlerRankStatsResponse> {
        val patch = getPatch(patchDate)
        val brawlers = brawlers()
        return battleRankStatsService
            .getBrawlerRankStats(
                eventId = eventId,
                tierRange = tierRange,
                patchId = patch.id,
            ).items
            .map { BrawlerRankStatsResponse.of(it, brawlers.toBrawlerResponse(it.brawlerId)) }
    }

    fun getBrawlerItemOwnershipStats(
        brawlerId: BrawlStarsId,
        trophyRange: BrawlerTrophyRange,
    ): BrawlerItemOwnershipStatsResponse {
        val gears = brawlerItemOwnershipStatsService.getGearOwnership(brawlerId, trophyRange)
        val gadgets = brawlerItemOwnershipStatsService.getGadgetOwnership(brawlerId, trophyRange)
        val starPowers = brawlerItemOwnershipStatsService.getStarPowerOwnership(brawlerId, trophyRange)
        val hyperCharges = brawlerItemOwnershipStatsService.getHyperChargeOwnership(brawlerId, trophyRange)
        val buffies = brawlerItemOwnershipStatsService.getBuffyOwnership(brawlerId, trophyRange)

        return BrawlerItemOwnershipStatsResponse(
            gears = gears.map { BrawlerItemOwnershipStatsItemResponse.of(it) },
            gadgets = gadgets.map { BrawlerItemOwnershipStatsItemResponse.of(it) },
            starPowers = starPowers.map { BrawlerItemOwnershipStatsItemResponse.of(it) },
            hyperCharges = hyperCharges.map { BrawlerItemOwnershipStatsItemResponse.of(it) },
            buffies = buffies.map { BrawlerBuffyOwnershipStatsItemResponse.of(it) },
        )
    }

    private fun brawlers(): Brawlers = brawlerService.getBrawlers()

    private fun Brawlers.toBrawlerResponse(id: BrawlStarsId): BrawlerResponse? = find(id)?.let { BrawlerResponse.of(it) }
}
