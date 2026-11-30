package com.imstargg.core.batch.domain.statistics

import java.time.Instant
import java.time.LocalDate

sealed class StatsBattle(
    val id: Long,
    val battleKey: String,
    val battleAt: Instant,
    val battleDate: LocalDate,
    val eventBrawlStarsId: Long,
    val eventModeBrawlStarsId: Long,
    val eventMap: String,
    val eventMode: String,
    val mode: String,
    val type: String,
    val playerBrawlStarsTag: String,
    val trophyChange: Int,
    val teams: List<List<StatsBattleTeamPlayer>>,
) {
    /**
     * 일반적으로 player team 은 1개일 것.
     */
    fun playerTeams(): List<List<StatsBattleTeamPlayer>> = teams.filter { team -> team.any { it.brawlStarsTag == playerBrawlStarsTag } }

    fun enemyTeams(): List<List<StatsBattleTeamPlayer>> = teams.filter { team -> team.none { it.brawlStarsTag == playerBrawlStarsTag } }
}

class StatsResultBattle(
    id: Long,
    battleKey: String,
    battleAt: Instant,
    battleDate: LocalDate,
    eventBrawlStarsId: Long,
    eventModeBrawlStarsId: Long,
    eventMap: String,
    eventMode: String,
    mode: String,
    type: String,
    playerBrawlStarsTag: String,
    trophyChange: Int,
    teams: List<List<StatsBattleTeamPlayer>>,
    val result: String,
    val starPlayerBrawlStarsTag: String?,
    val duration: Int,
) : StatsBattle(
        id = id,
        battleKey = battleKey,
        battleAt = battleAt,
        battleDate = battleDate,
        eventBrawlStarsId = eventBrawlStarsId,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        eventMap = eventMap,
        eventMode = eventMode,
        mode = mode,
        type = type,
        playerBrawlStarsTag = playerBrawlStarsTag,
        trophyChange = trophyChange,
        teams = teams,
    )

class StatsRankBattle(
    id: Long,
    battleKey: String,
    battleAt: Instant,
    battleDate: LocalDate,
    eventBrawlStarsId: Long,
    eventModeBrawlStarsId: Long,
    eventMap: String,
    eventMode: String,
    mode: String,
    type: String,
    playerBrawlStarsTag: String,
    trophyChange: Int,
    teams: List<List<StatsBattleTeamPlayer>>,
    val battleRank: Int,
) : StatsBattle(
        id = id,
        battleKey = battleKey,
        battleAt = battleAt,
        battleDate = battleDate,
        eventBrawlStarsId = eventBrawlStarsId,
        eventModeBrawlStarsId = eventModeBrawlStarsId,
        eventMap = eventMap,
        eventMode = eventMode,
        mode = mode,
        type = type,
        playerBrawlStarsTag = playerBrawlStarsTag,
        trophyChange = trophyChange,
        teams = teams,
    ) {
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
