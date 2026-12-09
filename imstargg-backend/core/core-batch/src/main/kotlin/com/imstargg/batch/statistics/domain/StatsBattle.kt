package com.imstargg.batch.statistics.domain

import java.time.Instant
import java.time.LocalDate

sealed class StatsBattle {
    abstract val header: StatsBattleHeader
    abstract val teams: List<List<StatsBattleTeamPlayer>>

    val id: Long get() = header.id
    val battleKey: String get() = header.battleKey
    val battleAt: Instant get() = header.battleAt
    val battleDate: LocalDate get() = header.battleDate
    val eventBrawlStarsId: Long get() = header.eventBrawlStarsId
    val eventModeBrawlStarsId: Long get() = header.eventModeBrawlStarsId
    val eventMap: String get() = header.eventMap
    val eventMode: String get() = header.eventMode
    val mode: String get() = header.mode
    val type: String get() = header.type
    val playerBrawlStarsTag: String get() = header.playerBrawlStarsTag
    val trophyChange: Int get() = header.trophyChange

    /**
     * 일반적으로 player team 은 1개일 것.
     */
    fun playerTeams(): List<List<StatsBattleTeamPlayer>> = teams.filter { team -> team.any { it.brawlStarsTag == playerBrawlStarsTag } }

    fun enemyTeams(): List<List<StatsBattleTeamPlayer>> = teams.filter { team -> team.none { it.brawlStarsTag == playerBrawlStarsTag } }
}

data class StatsResultBattle(
    override val header: StatsBattleHeader,
    override val teams: List<List<StatsBattleTeamPlayer>>,
    val result: String,
    val starPlayerBrawlStarsTag: String?,
    val duration: Int,
) : StatsBattle()

data class StatsRankBattle(
    override val header: StatsBattleHeader,
    override val teams: List<List<StatsBattleTeamPlayer>>,
    val battleRank: Int,
) : StatsBattle() {
    /** 수집자 태그가 든 팀이 정확히 하나이고, 그 팀의 순번 + 1 이 [battleRank] 와 같다. */
    fun rankMatchesTeamIndex(): Boolean {
        val collectorTeamIndexes = teams.indices.filter { index -> teams[index].any { it.brawlStarsTag == playerBrawlStarsTag } }
        return collectorTeamIndexes.size == 1 && collectorTeamIndexes.single() + 1 == battleRank
    }
}

data class StatsBattleTeamPlayer(
    val brawlStarsTag: String,
    val name: String,
    val brawler: StatsBattleTeamPlayerBrawler,
    val stats: StatsBattleTeamPlayerStats? = null,
    val bannedBrawler: StatsBattleTeamPlayerBannedBrawler? = null,
)

data class StatsBattleTeamPlayerBrawler(
    val brawlStarsId: Long,
    val name: String,
    val power: Int,
    val trophies: Int,
    val trophyChange: Int = 0,
)

data class StatsBattleTeamPlayerStats(
    val kills: Int,
    val deaths: Int,
    val damageDealt: Int,
    val healing: Int,
    val damageTaken: Int,
    val modeStat: StatsBattleTeamPlayerModeStat? = null,
)

data class StatsBattleTeamPlayerModeStat(
    val type: String,
    val value: Int,
)

data class StatsBattleTeamPlayerBannedBrawler(
    val brawlStarsId: Long,
    val name: String,
)
