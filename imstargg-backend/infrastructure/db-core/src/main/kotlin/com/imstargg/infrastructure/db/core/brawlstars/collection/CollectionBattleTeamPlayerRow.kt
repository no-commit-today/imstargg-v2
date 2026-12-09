package com.imstargg.infrastructure.db.core.brawlstars.collection

import java.time.LocalDate

data class CollectionBattleTeamPlayerRow(
    val battleDate: LocalDate,
    val battleId: Long,
    val teamIdx: Int,
    val playerIdx: Int,
    val brawlStarsTag: String,
    val name: String,
    val brawlerBrawlStarsId: Long,
    val brawlerName: String = "",
    val brawlerPower: Int,
    val brawlerTrophies: Int,
    val brawlerTrophyChange: Int = 0,
    val stats: CollectionBattleTeamPlayerStatsEmbeddable? = null,
    val bannedBrawler: CollectionBattleTeamPlayerBannedBrawlerEmbeddable? = null,
)
