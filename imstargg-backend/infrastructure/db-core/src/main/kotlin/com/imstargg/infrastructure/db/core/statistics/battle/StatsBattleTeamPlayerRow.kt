package com.imstargg.infrastructure.db.core.statistics.battle

import java.time.LocalDate

data class StatsBattleTeamPlayerRow(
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
    val statsKills: Int = 0,
    val statsDeaths: Int = 0,
    val statsDamageDealt: Int = 0,
    val statsHealing: Int = 0,
    val statsDamageTaken: Int = 0,
    val statsModeStatType: String = "",
    val statsModeStatValue: Int = 0,
    val bannedBrawlerBrawlStarsId: Long = 0,
    val bannedBrawlerName: String = "",
)
