package com.imstargg.infrastructure.db.core.brawlstars.collection

data class StatsBattleEntityTeamPlayer(
    val brawlStarsTag: String,
    val name: String,
    val brawler: StatsBattleEntityTeamPlayerBrawler,
)
