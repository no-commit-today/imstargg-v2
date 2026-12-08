package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayer
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.patch.PatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchStatsCount
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerBannedBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import org.springframework.jdbc.core.JdbcTemplate
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalDate

class PatchStatsTestSupport(
    private val jdbcTemplate: JdbcTemplate,
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val rankBattleJpaRepository: CollectionRankBattleJpaRepository,
) {
    private val teamPlayerRepository = CollectionBattleTeamPlayerJdbcRepository(jdbcTemplate)

    fun saveResultBattle(
        battle: StatsResultBattle,
        createdAt: Instant,
    ): StatsResultBattle {
        val saved = saveResultHeader(battle, teams = null, createdAt = createdAt)
        teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RESULT, rowsOf(saved.id!!, saved.battleDate, battle.teams))
        return resultBattleOf(battle, saved)
    }

    fun saveResultBattleAsDocument(
        battle: StatsResultBattle,
        createdAt: Instant,
    ): StatsResultBattle {
        val saved = saveResultHeader(battle, teams = documentOf(battle.teams), createdAt = createdAt)
        return resultBattleOf(battle, saved)
    }

    fun saveResultBattleWithoutRows(
        battle: StatsResultBattle,
        createdAt: Instant,
    ): StatsResultBattle {
        val saved = saveResultHeader(battle, teams = null, createdAt = createdAt)
        return resultBattleOf(battle, saved)
    }

    fun saveRankBattle(
        battle: StatsRankBattle,
        createdAt: Instant,
    ): StatsRankBattle {
        val saved = saveRankHeader(battle, teams = null, createdAt = createdAt)
        teamPlayerRepository.saveAll(CollectionBattleTeamPlayerTable.RANK, rowsOf(saved.id!!, saved.battleDate, battle.teams))
        return rankBattleOf(battle, saved)
    }

    fun saveRankBattleAsDocument(
        battle: StatsRankBattle,
        createdAt: Instant,
    ): StatsRankBattle {
        val saved = saveRankHeader(battle, teams = documentOf(battle.teams), createdAt = createdAt)
        return rankBattleOf(battle, saved)
    }

    private fun saveResultHeader(
        battle: StatsResultBattle,
        teams: List<List<CollectionBattleEntityTeamPlayer>>?,
        createdAt: Instant,
    ): CollectionResultBattleEntity {
        val saved =
            resultBattleJpaRepository.saveAndFlush(
                CollectionResultBattleEntity(
                    battleKey = battle.battleKey,
                    battleAt = battle.battleAt,
                    eventBrawlStarsId = battle.eventBrawlStarsId,
                    eventModeBrawlStarsId = battle.eventModeBrawlStarsId,
                    eventMap = battle.eventMap,
                    mode = battle.mode,
                    type = battle.type,
                    playerBrawlStarsTag = battle.playerBrawlStarsTag,
                    teams = teams,
                    starPlayerBrawlStarsTag = battle.starPlayerBrawlStarsTag,
                    result = battle.result,
                    eventMode = battle.eventMode,
                    trophyChange = battle.trophyChange,
                    duration = battle.duration,
                ),
            )
        jdbcTemplate.update(
            "update stats_result_battle set created_at = ? where stats_result_battle_id = ?",
            Timestamp.from(createdAt),
            saved.id,
        )
        return saved
    }

    private fun saveRankHeader(
        battle: StatsRankBattle,
        teams: List<List<CollectionBattleEntityTeamPlayer>>?,
        createdAt: Instant,
    ): CollectionRankBattleEntity {
        val saved =
            rankBattleJpaRepository.saveAndFlush(
                CollectionRankBattleEntity(
                    battleKey = battle.battleKey,
                    battleAt = battle.battleAt,
                    eventBrawlStarsId = battle.eventBrawlStarsId,
                    eventModeBrawlStarsId = battle.eventModeBrawlStarsId,
                    eventMap = battle.eventMap,
                    mode = battle.mode,
                    type = battle.type,
                    playerBrawlStarsTag = battle.playerBrawlStarsTag,
                    teams = teams,
                    battleRank = battle.battleRank,
                    eventMode = battle.eventMode,
                    trophyChange = battle.trophyChange,
                ),
            )
        jdbcTemplate.update(
            "update stats_rank_battle set created_at = ? where stats_rank_battle_id = ?",
            Timestamp.from(createdAt),
            saved.id,
        )
        return saved
    }

    private fun resultBattleOf(
        battle: StatsResultBattle,
        saved: CollectionResultBattleEntity,
    ): StatsResultBattle =
        StatsResultBattle(
            id = saved.id!!,
            battleKey = battle.battleKey,
            battleAt = battle.battleAt,
            battleDate = saved.battleDate,
            eventBrawlStarsId = battle.eventBrawlStarsId,
            eventModeBrawlStarsId = battle.eventModeBrawlStarsId,
            eventMap = battle.eventMap,
            eventMode = battle.eventMode,
            mode = battle.mode,
            type = battle.type,
            playerBrawlStarsTag = battle.playerBrawlStarsTag,
            trophyChange = battle.trophyChange,
            teams = battle.teams,
            result = battle.result,
            starPlayerBrawlStarsTag = battle.starPlayerBrawlStarsTag,
            duration = battle.duration,
        )

    private fun rankBattleOf(
        battle: StatsRankBattle,
        saved: CollectionRankBattleEntity,
    ): StatsRankBattle =
        StatsRankBattle(
            id = saved.id!!,
            battleKey = battle.battleKey,
            battleAt = battle.battleAt,
            battleDate = saved.battleDate,
            eventBrawlStarsId = battle.eventBrawlStarsId,
            eventModeBrawlStarsId = battle.eventModeBrawlStarsId,
            eventMap = battle.eventMap,
            eventMode = battle.eventMode,
            mode = battle.mode,
            type = battle.type,
            playerBrawlStarsTag = battle.playerBrawlStarsTag,
            trophyChange = battle.trophyChange,
            teams = battle.teams,
            battleRank = battle.battleRank,
        )

    private fun rowsOf(
        battleId: Long,
        battleDate: LocalDate,
        teams: List<List<StatsBattleTeamPlayer>>,
    ): List<CollectionBattleTeamPlayerRow> =
        teams.flatMapIndexed { teamIdx, team ->
            team.mapIndexed { playerIdx, player ->
                CollectionBattleTeamPlayerRow(
                    battleDate = battleDate,
                    battleId = battleId,
                    teamIdx = teamIdx,
                    playerIdx = playerIdx,
                    brawlStarsTag = player.brawlStarsTag,
                    name = player.name,
                    brawlerBrawlStarsId = player.brawler.brawlStarsId,
                    brawlerName = player.brawler.name,
                    brawlerPower = player.brawler.power,
                    brawlerTrophies = player.brawler.trophies,
                    brawlerTrophyChange = player.brawler.trophyChange,
                    stats =
                        player.stats?.let { stats ->
                            CollectionBattleTeamPlayerStatsEmbeddable(
                                kills = stats.kills,
                                deaths = stats.deaths,
                                damageDealt = stats.damageDealt,
                                healing = stats.healing,
                                damageTaken = stats.damageTaken,
                                modeStat =
                                    stats.modeStat?.let {
                                        CollectionBattleTeamPlayerModeStatEmbeddable(
                                            type = it.type,
                                            value = it.value,
                                        )
                                    },
                            )
                        },
                    bannedBrawler =
                        player.bannedBrawler?.let {
                            CollectionBattleTeamPlayerBannedBrawlerEmbeddable(brawlStarsId = it.brawlStarsId, name = it.name)
                        },
                )
            }
        }

    private fun documentOf(teams: List<List<StatsBattleTeamPlayer>>): List<List<CollectionBattleEntityTeamPlayer>> =
        teams.map { team ->
            team.map { player ->
                check(player.stats == null && player.bannedBrawler == null) {
                    "문서에 담을 수 없는 값이 있다: $player"
                }
                check(player.brawler.trophyChange == 0) { "문서에 담을 수 없는 값이 있다: $player" }
                CollectionBattleEntityTeamPlayer(
                    brawlStarsTag = player.brawlStarsTag,
                    name = player.name,
                    brawler =
                        CollectionBattleEntityTeamPlayerBrawler(
                            brawlStarsId = player.brawler.brawlStarsId,
                            name = player.brawler.name,
                            power = player.brawler.power,
                            trophies = player.brawler.trophies,
                        ),
                )
            }
        }

    /** 통계 테이블에서 한 패치의 줄을 키(문자열로 바꾼 값) → 값으로 읽는다. 컬럼 순서는 이름 표를 따른다. */
    fun statsOf(
        tableName: String,
        keyColumns: List<String>,
        countColumns: List<String>,
        brawlStarsPatchId: Long,
    ): Map<List<String>, List<Long>> {
        val sql =
            "select ${(keyColumns + countColumns).joinToString()} from $tableName where brawlstars_patch_id = ?"
        val rows =
            jdbcTemplate.query(
                sql,
                { rs, _ ->
                    val keys = keyColumns.indices.map { rs.getObject(it + 1).toString() }
                    val counts = countColumns.indices.map { rs.getLong(keyColumns.size + it + 1) }
                    keys to counts
                },
                brawlStarsPatchId,
            )
        return rows.toMap()
    }

    /** 전투 묶음을 새 집계기로 처음부터 집계한 값. statsOf 와 같은 모양이다. */
    fun <TBattle> expectedOf(
        aggregator: PatchStatsAggregator<TBattle>,
        battles: List<TBattle>,
    ): Map<List<String>, List<Long>> {
        battles.forEach { aggregator.aggregate(it) }
        return aggregator.toCounts().associate { count: PatchStatsCount ->
            count.keys.map { it.toString() } to count.counts
        }
    }
}
