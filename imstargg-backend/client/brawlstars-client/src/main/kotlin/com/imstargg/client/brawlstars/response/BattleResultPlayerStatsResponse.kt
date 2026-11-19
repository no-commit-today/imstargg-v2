package com.imstargg.client.brawlstars.response

data class BattleResultPlayerStatsResponse(
    val kills: Int = 0,
    val deaths: Int = 0,
    val damageDealt: Int = 0,
    val healing: Int = 0,
    val damageTaken: Int = 0,
    val modeStat: BattleResultPlayerModeStatResponse? = null,
)
