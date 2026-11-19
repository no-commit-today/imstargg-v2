package com.imstargg.core.batch.job.statistics

import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayer
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerBannedBrawler
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerBrawler
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerStats
import com.imstargg.core.batch.domain.statistics.StatsRankBattle
import com.imstargg.core.batch.domain.statistics.StatsResultBattle
import com.imstargg.infrastructure.db.core.statistics.battle.BaseStatsBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.statistics.battle.StatsRankBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsResultBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsBattleTeamPlayerJdbcRepository
import org.springframework.stereotype.Component
import java.time.LocalDate

/**
 * 헤더 엔티티 한 쪽을 읽기 모델로 조립한다.
 * teams 문서가 있는 헤더는 문서에서, 없는 헤더는 팀원 행에서 만든다.
 * 문서가 있으면 팀원 행이 함께 있어도(문서를 되살린 전투) 문서를 쓴다.
 */
@Component
class StatsBattleAssembler(
    private val teamPlayerRepository: StatsBattleTeamPlayerJdbcRepository,
) {
    fun assembleResult(battles: List<StatsResultBattleEntity>): List<StatsResultBattle> {
        val table = StatsBattleTeamPlayerTable.RESULT
        val rowTeamsById = findRowTeams(table, battles) { it.id!! }
        return battles.map { battle ->
            val id = battle.id!!
            StatsResultBattle(
                id = id,
                battleKey = battle.battleKey,
                battleAt = battle.battleAt,
                battleDate = battle.battleDate,
                eventBrawlStarsId = battle.eventBrawlStarsId,
                eventModeBrawlStarsId = battle.eventModeBrawlStarsId,
                eventMap = battle.eventMap,
                eventMode = battle.eventMode,
                mode = battle.mode,
                type = battle.type,
                playerBrawlStarsTag = battle.playerBrawlStarsTag,
                trophyChange = battle.trophyChange,
                teams = teamsOf(table, id, battle.teams, rowTeamsById),
                result = battle.result,
                starPlayerBrawlStarsTag = battle.starPlayerBrawlStarsTag,
                duration = battle.duration,
            )
        }
    }

    fun assembleRank(battles: List<StatsRankBattleEntity>): List<StatsRankBattle> {
        val table = StatsBattleTeamPlayerTable.RANK
        val rowTeamsById = findRowTeams(table, battles) { it.id!! }
        return battles.map { battle ->
            val id = battle.id!!
            StatsRankBattle(
                id = id,
                battleKey = battle.battleKey,
                battleAt = battle.battleAt,
                battleDate = battle.battleDate,
                eventBrawlStarsId = battle.eventBrawlStarsId,
                eventModeBrawlStarsId = battle.eventModeBrawlStarsId,
                eventMap = battle.eventMap,
                eventMode = battle.eventMode,
                mode = battle.mode,
                type = battle.type,
                playerBrawlStarsTag = battle.playerBrawlStarsTag,
                trophyChange = battle.trophyChange,
                teams = teamsOf(table, id, battle.teams, rowTeamsById),
                battleRank = battle.battleRank,
            )
        }
    }

    private fun teamsOf(
        table: StatsBattleTeamPlayerTable,
        id: Long,
        document: List<List<StatsBattleEntityTeamPlayer>>?,
        rowTeamsById: Map<Long, List<List<StatsBattleTeamPlayer>>>,
    ): List<List<StatsBattleTeamPlayer>> {
        if (document != null) return document.map { team -> team.map { playerOf(it) } }
        return checkNotNull(rowTeamsById[id]) {
            "teams 문서도 팀원 행도 없는 전투입니다. table=${table.tableName}, battleId=$id"
        }
    }

    /**
     * teams 가 없는 헤더들의 팀원 행을 한 번에 읽어 헤더 id 별 팀 목록으로 묶는다. 그런 헤더가 없으면 조회하지 않는다.
     * 행은 (battle_date, 헤더 id, team_idx, player_idx) 순으로 와서 전투 사이의 순서는 id 순이 아니지만,
     * 한 전투의 행은 날짜가 하나라 이어서 오고 그 안에서는 team_idx, player_idx 순이다.
     * 이 순서가 깨지면 한 팀이 둘로 갈라지므로 조용히 묶지 않고 실패한다.
     */
    private fun <T : BaseStatsBattleEntity> findRowTeams(
        table: StatsBattleTeamPlayerTable,
        battles: List<T>,
        idOf: (T) -> Long,
    ): Map<Long, List<List<StatsBattleTeamPlayer>>> {
        val targetIds = HashSet<Long>()
        val battleDates = HashSet<LocalDate>()
        var fromBattleId = Long.MAX_VALUE
        var toBattleId = Long.MIN_VALUE
        for (battle in battles) {
            if (battle.teams != null) continue
            val id = idOf(battle)
            targetIds.add(id)
            battleDates.add(battle.battleDate)
            if (id < fromBattleId) fromBattleId = id
            if (id > toBattleId) toBattleId = id
        }
        if (targetIds.isEmpty()) return emptyMap()

        val rows = teamPlayerRepository.findAll(table, battleDates, fromBattleId, toBattleId)
        val teamsById = HashMap<Long, MutableList<MutableList<StatsBattleTeamPlayer>>>(targetIds.size * 2)
        var currentBattleId: Long? = null
        var currentTeams: MutableList<MutableList<StatsBattleTeamPlayer>> = ArrayList()
        var currentTeam: MutableList<StatsBattleTeamPlayer> = ArrayList()
        var currentTeamIdx = -1
        for (row in rows) {
            // 범위 안에 든 다른 헤더(문서가 있는 헤더 등)의 행은 버린다.
            if (row.battleId !in targetIds) continue
            if (row.battleId != currentBattleId) {
                check(row.battleId !in teamsById) {
                    "한 전투의 팀원 행이 이어서 오지 않습니다. table=${table.tableName}, battleId=${row.battleId}"
                }
                currentBattleId = row.battleId
                currentTeams = teamsById.getOrPut(row.battleId) { ArrayList() }
                currentTeamIdx = -1
            }
            if (row.teamIdx != currentTeamIdx) {
                check(row.teamIdx > currentTeamIdx) {
                    "한 전투의 팀원 행이 team_idx 순으로 오지 않습니다. table=${table.tableName}, battleId=${row.battleId}"
                }
                currentTeamIdx = row.teamIdx
                currentTeam = ArrayList()
                currentTeams.add(currentTeam)
            }
            currentTeam.add(playerOf(row))
        }
        return teamsById
    }

    private fun playerOf(player: StatsBattleEntityTeamPlayer): StatsBattleTeamPlayer =
        StatsBattleTeamPlayer(
            brawlStarsTag = player.brawlStarsTag,
            name = player.name,
            brawler =
                StatsBattleTeamPlayerBrawler(
                    brawlStarsId = player.brawler.brawlStarsId,
                    name = player.brawler.name,
                    power = player.brawler.power,
                    trophies = player.brawler.trophies,
                ),
        )

    private fun playerOf(row: StatsBattleTeamPlayerRow): StatsBattleTeamPlayer =
        StatsBattleTeamPlayer(
            brawlStarsTag = row.brawlStarsTag,
            name = row.name,
            brawler =
                StatsBattleTeamPlayerBrawler(
                    brawlStarsId = row.brawlerBrawlStarsId,
                    name = row.brawlerName,
                    power = row.brawlerPower,
                    trophies = row.brawlerTrophies,
                    trophyChange = row.brawlerTrophyChange,
                ),
            stats =
                StatsBattleTeamPlayerStats(
                    kills = row.statsKills,
                    deaths = row.statsDeaths,
                    damageDealt = row.statsDamageDealt,
                    healing = row.statsHealing,
                    damageTaken = row.statsDamageTaken,
                    modeStatType = row.statsModeStatType,
                    modeStatValue = row.statsModeStatValue,
                ),
            bannedBrawler =
                StatsBattleTeamPlayerBannedBrawler(
                    brawlStarsId = row.bannedBrawlerBrawlStarsId,
                    name = row.bannedBrawlerName,
                ),
        )
}
