package com.imstargg.api.statistics.controller.query

import com.imstargg.api.brawlstars.application.BrawlerService
import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.statistics.application.player.PlayerBrawlerStatsService
import com.imstargg.api.statistics.controller.response.PlayerBrawlerRoleStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerRoleStatisticsResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerStatisticsItemResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerStatisticsResponse
import com.imstargg.api.statistics.domain.ResultCount
import com.imstargg.api.statistics.domain.player.PlayerBrawlerStatsItem
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.BrawlPassSeason
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.RankedSeason
import org.springframework.stereotype.Component
import java.time.Instant

@Component
class PlayerStatisticsQueryComposer(
    private val playerBrawlerStatsService: PlayerBrawlerStatsService,
    private val brawlerService: BrawlerService,
) {
    fun getRankedBrawlerStatistics(
        playerTag: BrawlStarsTag,
        season: BrawlPassSeason,
    ): PlayerBrawlerStatisticsResponse =
        buildBrawlerStatistics(
            playerTag = playerTag,
            battleType = BattleType.RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    fun getSoloRankedBrawlerStatistics(
        playerTag: BrawlStarsTag,
        season: RankedSeason.V2,
    ): PlayerBrawlerStatisticsResponse =
        buildBrawlerStatistics(
            playerTag = playerTag,
            battleType = BattleType.SOLO_RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    fun getRankedBrawlerRoleStatistics(
        playerTag: BrawlStarsTag,
        season: BrawlPassSeason,
    ): PlayerBrawlerRoleStatisticsResponse =
        buildBrawlerRoleStatistics(
            playerTag = playerTag,
            battleType = BattleType.RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    fun getSoloRankedBrawlerRoleStatistics(
        playerTag: BrawlStarsTag,
        season: RankedSeason.V2,
    ): PlayerBrawlerRoleStatisticsResponse =
        buildBrawlerRoleStatistics(
            playerTag = playerTag,
            battleType = BattleType.SOLO_RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    private fun buildBrawlerStatistics(
        playerTag: BrawlStarsTag,
        battleType: BattleType,
        startAt: Instant,
        endAt: Instant,
    ): PlayerBrawlerStatisticsResponse {
        val stats =
            playerBrawlerStatsService.get(
                playerTag = playerTag,
                battleType = battleType,
                startAt = startAt,
                endAt = endAt,
            )
        val items = stats.items
        val brawlers = Brawlers(brawlerService.getAll())
        val responseItems =
            items.map { item ->
                PlayerBrawlerStatisticsItemResponse(
                    brawler = brawlers.find(item.brawlerId)?.let { BrawlerResponse.of(it) },
                    totalBattleCount = item.resultCount.totalCount,
                    victoryCount = item.resultCount.victoryCount,
                    defeatCount = item.resultCount.defeatCount,
                    drawCount = item.resultCount.drawCount,
                    winRate = item.resultCount.winRate,
                )
            }
        return PlayerBrawlerStatisticsResponse(
            startBattleDate = stats.startBattleDate,
            endBattleDate = stats.endBattleDate,
            totalBattleCount = items.sumOf { it.resultCount.totalCount },
            items = responseItems,
        )
    }

    private fun buildBrawlerRoleStatistics(
        playerTag: BrawlStarsTag,
        battleType: BattleType,
        startAt: Instant,
        endAt: Instant,
    ): PlayerBrawlerRoleStatisticsResponse {
        val stats =
            playerBrawlerStatsService.get(
                playerTag = playerTag,
                battleType = battleType,
                startAt = startAt,
                endAt = endAt,
            )
        val items = stats.items
        val roleByBrawlerId = brawlerService.getAll().associate { it.id to it.role }
        val countsByRole: Map<BrawlerRole, ResultCount> =
            items
                .mapNotNull { item -> roleByBrawlerId[item.brawlerId]?.let { it to item } }
                .groupBy({ it.first }, { it.second })
                .mapValues { (_, sameRoleItems) -> sameRoleItems.sumResultCount() }
        val responseItems =
            BrawlerRole.entries.map { role ->
                val count = countsByRole[role] ?: ResultCount(0, 0, 0)
                PlayerBrawlerRoleStatisticsItemResponse(
                    role = role,
                    totalBattleCount = count.totalCount,
                    victoryCount = count.victoryCount,
                    defeatCount = count.defeatCount,
                    drawCount = count.drawCount,
                    winRate = count.winRate,
                )
            }
        return PlayerBrawlerRoleStatisticsResponse(
            startBattleDate = stats.startBattleDate,
            endBattleDate = stats.endBattleDate,
            totalBattleCount = items.sumOf { it.resultCount.totalCount },
            items = responseItems,
        )
    }

    private fun List<PlayerBrawlerStatsItem>.sumResultCount(): ResultCount =
        fold(ResultCount(0, 0, 0)) { acc, item -> acc.merge(item.resultCount) }
}
