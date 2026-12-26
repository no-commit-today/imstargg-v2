package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.battle.BattlePlayer
import com.imstargg.core.enums.RankedRank

data class BattlePlayerResponse(
    val tag: String,
    val name: String,
    val rankedRank: RankedRank?,
    val brawler: BattlePlayerBrawlerResponse,
    val stats: BattlePlayerStatsResponse?,
    val bannedBrawler: BrawlerResponse?,
) {
    companion object {
        fun of(player: BattlePlayer) =
            BattlePlayerResponse(
                tag = player.tag.value,
                name = player.name,
                rankedRank = player.rankedRank,
                brawler = BattlePlayerBrawlerResponse.of(player.brawler),
                stats = player.stats?.let { BattlePlayerStatsResponse.of(it) },
                bannedBrawler = player.bannedBrawler?.let { BrawlerResponse.of(it) },
            )
    }
}
