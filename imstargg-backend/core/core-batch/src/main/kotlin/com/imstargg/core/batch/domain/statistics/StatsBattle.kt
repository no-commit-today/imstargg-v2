package com.imstargg.core.batch.domain.statistics

import java.time.Instant
import java.time.LocalDate

/**
 * 통계 배치가 집계하는 원본 전투의 읽기 모델.
 * 헤더의 teams 문서에서 만들든 팀원 행에서 만들든 같은 모양이다.
 */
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
    )

/** 문서에서 만든 팀원은 stats 와 밴 값이 기본값이다. 문서는 그 값을 가진 적이 없다. */
data class StatsBattleTeamPlayer(
    val brawlStarsTag: String,
    val name: String,
    val brawler: StatsBattleTeamPlayerBrawler,
    val stats: StatsBattleTeamPlayerStats = StatsBattleTeamPlayerStats(),
    val bannedBrawler: StatsBattleTeamPlayerBannedBrawler = StatsBattleTeamPlayerBannedBrawler(),
)

data class StatsBattleTeamPlayerBrawler(
    val brawlStarsId: Long,
    val name: String,
    val power: Int,
    val trophies: Int,
    val trophyChange: Int = 0,
)

data class StatsBattleTeamPlayerStats(
    val kills: Int = 0,
    val deaths: Int = 0,
    val damageDealt: Int = 0,
    val healing: Int = 0,
    val damageTaken: Int = 0,
    val modeStatType: String = "",
    val modeStatValue: Int = 0,
)

data class StatsBattleTeamPlayerBannedBrawler(
    val brawlStarsId: Long = 0,
    val name: String = "",
)
