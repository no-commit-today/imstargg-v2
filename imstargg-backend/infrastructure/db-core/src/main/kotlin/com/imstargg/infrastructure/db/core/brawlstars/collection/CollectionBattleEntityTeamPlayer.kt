package com.imstargg.infrastructure.db.core.brawlstars.collection

data class CollectionBattleEntityTeamPlayer(
    val brawlStarsTag: String,
    val name: String,
    val brawler: CollectionBattleEntityTeamPlayerBrawler,
)
