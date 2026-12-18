package com.imstargg.api.statistics.controller.query

import com.imstargg.api.brawlstars.application.BrawlerService
import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.application.player.PlayerBrawlerStatsService
import com.imstargg.api.statistics.controller.response.PlayerBrawlerRoleStatsItemResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerRoleStatsResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerStatsItemResponse
import com.imstargg.api.statistics.controller.response.PlayerBrawlerStatsResponse
import com.imstargg.api.statistics.domain.ResultCount
import com.imstargg.api.statistics.domain.player.PlayerBrawlerStatsItem
import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.BrawlPassSeason
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.RankedSeason
import org.springframework.stereotype.Component
import java.time.Instant

@Component
class PlayerStatsQueryComposer(
    private val playerBrawlerStatsService: PlayerBrawlerStatsService,
    private val brawlerService: BrawlerService,
) {
    fun getRankedBrawlerStats(
        playerTag: BrawlStarsTag,
        season: BrawlPassSeason,
    ): PlayerBrawlerStatsResponse =
        buildBrawlerStats(
            playerTag = playerTag,
            battleType = BattleType.RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    fun getSoloRankedBrawlerStats(
        playerTag: BrawlStarsTag,
        season: RankedSeason,
    ): PlayerBrawlerStatsResponse =
        buildBrawlerStats(
            playerTag = playerTag,
            battleType = BattleType.SOLO_RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    fun getRankedBrawlerRoleStats(
        playerTag: BrawlStarsTag,
        season: BrawlPassSeason,
    ): PlayerBrawlerRoleStatsResponse =
        buildBrawlerRoleStats(
            playerTag = playerTag,
            battleType = BattleType.RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    fun getSoloRankedBrawlerRoleStats(
        playerTag: BrawlStarsTag,
        season: RankedSeason,
    ): PlayerBrawlerRoleStatsResponse =
        buildBrawlerRoleStats(
            playerTag = playerTag,
            battleType = BattleType.SOLO_RANKED,
            startAt = season.startAt.toInstant(),
            endAt = season.endAt.toInstant(),
        )

    private fun buildBrawlerStats(
        playerTag: BrawlStarsTag,
        battleType: BattleType,
        startAt: Instant,
        endAt: Instant,
    ): PlayerBrawlerStatsResponse {
        val stats =
            playerBrawlerStatsService.get(
                playerTag = playerTag,
                battleType = battleType,
                startAt = startAt,
                endAt = endAt,
            )
        val items = stats.items
        val brawlers = brawlerService.getBrawlers()
        val responseItems =
            items.map { item ->
                PlayerBrawlerStatsItemResponse(
                    brawler = brawlers.find(item.brawlerId)?.let { BrawlerResponse.of(it) },
                    totalBattleCount = item.resultCount.totalCount,
                    victoryCount = item.resultCount.victoryCount,
                    defeatCount = item.resultCount.defeatCount,
                    drawCount = item.resultCount.drawCount,
                    winRate = item.resultCount.winRate,
                )
            }
        return PlayerBrawlerStatsResponse(
            startBattleDate = stats.startBattleDate,
            endBattleDate = stats.endBattleDate,
            totalBattleCount = items.sumOf { it.resultCount.totalCount },
            items = responseItems,
        )
    }

    private fun buildBrawlerRoleStats(
        playerTag: BrawlStarsTag,
        battleType: BattleType,
        startAt: Instant,
        endAt: Instant,
    ): PlayerBrawlerRoleStatsResponse {
        val stats =
            playerBrawlerStatsService.get(
                playerTag = playerTag,
                battleType = battleType,
                startAt = startAt,
                endAt = endAt,
            )
        val items = stats.items
        val brawlers = brawlerService.getBrawlers()
        val countsByRole: Map<BrawlerRole, ResultCount> =
            items
                .mapNotNull { item -> brawlers.find(item.brawlerId)?.let { it.role to item } }
                .groupBy({ it.first }, { it.second })
                .mapValues { (_, sameRoleItems) -> sameRoleItems.sumResultCount() }
        val responseItems =
            BrawlerRole.entries.map { role ->
                val count = countsByRole[role] ?: ResultCount(victoryCount = 0, defeatCount = 0, drawCount = 0)
                PlayerBrawlerRoleStatsItemResponse(
                    role = role,
                    totalBattleCount = count.totalCount,
                    victoryCount = count.victoryCount,
                    defeatCount = count.defeatCount,
                    drawCount = count.drawCount,
                    winRate = count.winRate,
                )
            }
        return PlayerBrawlerRoleStatsResponse(
            startBattleDate = stats.startBattleDate,
            endBattleDate = stats.endBattleDate,
            totalBattleCount = items.sumOf { it.resultCount.totalCount },
            items = responseItems,
        )
    }

    private fun List<PlayerBrawlerStatsItem>.sumResultCount(): ResultCount =
        fold(ResultCount(victoryCount = 0, defeatCount = 0, drawCount = 0)) { acc, item -> acc.merge(item.resultCount) }
}
