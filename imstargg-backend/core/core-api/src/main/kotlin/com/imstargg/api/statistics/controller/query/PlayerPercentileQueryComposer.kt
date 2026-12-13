package com.imstargg.api.statistics.controller.query

import com.imstargg.api.brawlstars.application.PlayerService
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.statistics.application.percentile.PlayerPercentileService
import com.imstargg.api.statistics.controller.response.PlayerPercentileResponse
import com.imstargg.api.statistics.domain.percentile.PlayerPercentileAccount
import org.springframework.stereotype.Component

@Component
class PlayerPercentileQueryComposer(
    private val playerService: PlayerService,
    private val playerPercentileService: PlayerPercentileService,
) {
    fun getPercentile(playerTag: BrawlStarsTag): PlayerPercentileResponse {
        val player = playerService.find(playerTag) ?: return PlayerPercentileResponse.EMPTY
        if (playerService.isDeleted(playerTag)) return PlayerPercentileResponse.EMPTY
        val brawlerTrophies = playerService.getPlayerBrawlerTrophies(playerTag)
        val account =
            PlayerPercentileAccount(
                trophies = player.trophies,
                highestTrophies = player.highestTrophies,
                expLevel = player.expLevel,
                victories3vs3 = player.victories3vs3,
                victoriesSolo = player.victoriesSolo,
                victoriesDuo = player.victoriesDuo,
                rankedSeasonId = player.rankedSeasonId,
                rankedRank = player.rankedRank?.value ?: 0,
                rankedElo = player.rankedElo,
                highestSeasonRankedElo = player.highestSeasonRankedElo,
                brawlerTrophies = brawlerTrophies.mapKeys { (brawlerId, _) -> brawlerId.value },
            )
        return PlayerPercentileResponse.of(playerPercentileService.get(account))
    }
}
