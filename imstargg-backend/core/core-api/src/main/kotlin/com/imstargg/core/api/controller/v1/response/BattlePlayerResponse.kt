package com.imstargg.core.api.controller.v1.response

import com.imstargg.core.domain.brawlstars.battle.BattlePlayer
import com.imstargg.core.enums.RankedRank

data class BattlePlayerResponse(
    val tag: String,
    val name: String,
    val rankedRank: RankedRank?,
    val brawler: BattlePlayerBrawlerResponse,
) {
    companion object {
        fun of(player: BattlePlayer) =
            BattlePlayerResponse(
                tag = player.tag.value,
                name = player.name,
                rankedRank = player.rankedRank,
                brawler = BattlePlayerBrawlerResponse.of(player.brawler),
            )
    }
}
