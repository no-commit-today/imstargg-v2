package com.imstargg.core.batch.job.statistics

import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayer
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerBannedBrawler
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerBrawler
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerModeStat
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerStats
import com.imstargg.core.batch.domain.statistics.StatsRankBattle
import com.imstargg.core.batch.domain.statistics.StatsResultBattle
import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerEntityBannedBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerEntityStats
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import org.springframework.stereotype.Component
import java.time.LocalDate

@Component
class StatsBattleAssembler(
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
) {
    fun assembleResult(battles: List<CollectionResultBattleEntity>): List<StatsResultBattle> {
        val table = CollectionBattleTeamPlayerTable.RESULT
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

    fun assembleRank(battles: List<CollectionRankBattleEntity>): List<StatsRankBattle> {
        val table = CollectionBattleTeamPlayerTable.RANK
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
        table: CollectionBattleTeamPlayerTable,
        id: Long,
        document: List<List<CollectionBattleEntityTeamPlayer>>?,
        rowTeamsById: Map<Long, List<List<StatsBattleTeamPlayer>>>,
    ): List<List<StatsBattleTeamPlayer>> {
        if (document != null) return document.map { team -> team.map { playerOf(it) } }
        return checkNotNull(rowTeamsById[id]) {
            "teams 문서도 팀원 행도 없는 전투입니다. table=${table.tableName}, battleId=$id"
        }
    }

    private fun <T : BaseCollectionBattleEntity> findRowTeams(
        table: CollectionBattleTeamPlayerTable,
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

    private fun playerOf(player: CollectionBattleEntityTeamPlayer): StatsBattleTeamPlayer =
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

    private fun playerOf(row: CollectionBattleTeamPlayerRow): StatsBattleTeamPlayer =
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
            stats = row.stats?.toStats(),
            bannedBrawler = row.bannedBrawler?.toBannedBrawler(),
        )

    private fun CollectionBattleTeamPlayerEntityStats.toStats(): StatsBattleTeamPlayerStats =
        StatsBattleTeamPlayerStats(
            kills = kills,
            deaths = deaths,
            damageDealt = damageDealt,
            healing = healing,
            damageTaken = damageTaken,
            modeStat = modeStat?.let { StatsBattleTeamPlayerModeStat(type = it.type, value = it.value) },
        )

    private fun CollectionBattleTeamPlayerEntityBannedBrawler.toBannedBrawler(): StatsBattleTeamPlayerBannedBrawler =
        StatsBattleTeamPlayerBannedBrawler(
            brawlStarsId = brawlStarsId,
            name = name,
        )
}
