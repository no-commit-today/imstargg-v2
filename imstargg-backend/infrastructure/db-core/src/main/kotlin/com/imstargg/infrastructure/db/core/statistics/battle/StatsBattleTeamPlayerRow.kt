package com.imstargg.infrastructure.db.core.statistics.battle

import java.time.LocalDate

/** 팀원 테이블의 한 행. 엔티티가 아니라 JDBC 로만 읽고 쓴다. */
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
