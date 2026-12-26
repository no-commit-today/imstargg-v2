package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.battle.BattlePlayerStats

data class BattlePlayerStatsResponse(
    val kills: Int,
    val deaths: Int,
    val damageDealt: Int,
) {
    companion object {
        fun of(stats: BattlePlayerStats) =
            BattlePlayerStatsResponse(
                kills = stats.kills,
                deaths = stats.deaths,
                damageDealt = stats.damageDealt,
            )
    }
}
