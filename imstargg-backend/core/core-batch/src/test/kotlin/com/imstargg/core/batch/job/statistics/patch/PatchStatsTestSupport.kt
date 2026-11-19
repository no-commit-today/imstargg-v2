package com.imstargg.core.batch.job.statistics.patch

import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayer
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerBannedBrawler
import com.imstargg.core.batch.domain.statistics.StatsBattleTeamPlayerStats
import com.imstargg.core.batch.domain.statistics.StatsRankBattle
import com.imstargg.core.batch.domain.statistics.StatsResultBattle
import com.imstargg.core.batch.domain.statistics.patch.PatchStatsAggregator
import com.imstargg.core.batch.domain.statistics.patch.PatchStatsCount
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleEntityTeamPlayer
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleEntityTeamPlayerBrawler
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.statistics.battle.StatsRankBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.StatsResultBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsResultBattleJpaRepository
import org.springframework.jdbc.core.JdbcTemplate
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalDate

/**
 * 컨텍스트 테스트에서 직접 만들어 쓴다.
 *
 * 저장 함수는 읽기 모델을 받아 헤더와 팀원을 저장하고, 저장된 id 를 넣은 읽기 모델을 돌려준다.
 * 돌려주는 읽기 모델은 받은 값으로 만든다(조립기를 거치지 않는다). 그래서 [expectedOf] 의 기대값이 조립과 따로 선다.
 * 기본은 새 모양(헤더 teams = null + 팀원 행)이고, `AsDocument` 가 붙은 함수는 옛 모양(헤더의 teams 문서)으로 저장한다.
 * 문서에는 stats·밴·브롤러 트로피 변동이 없으므로, 문서로 저장하는 전투의 팀원은 그 값이 기본값이어야 한다.
 */
class PatchStatsTestSupport(
    private val jdbcTemplate: JdbcTemplate,
    private val resultBattleJpaRepository: StatsResultBattleJpaRepository,
    private val rankBattleJpaRepository: StatsRankBattleJpaRepository,
) {
    private val teamPlayerRepository = StatsBattleTeamPlayerJdbcRepository(jdbcTemplate)

    /** 새 모양으로 저장한 뒤 created_at 을 createdAt 으로 고친다. 같은 날짜의 전투는 픽스처의 battleKey 인자로 키를 다르게 준다. */
    fun saveResultBattle(
        battle: StatsResultBattle,
        createdAt: Instant,
    ): StatsResultBattle {
        val saved = saveResultHeader(battle, teams = null, createdAt = createdAt)
        teamPlayerRepository.saveAll(StatsBattleTeamPlayerTable.RESULT, rowsOf(saved.id!!, saved.battleDate, battle.teams))
        return resultBattleOf(battle, saved)
    }

    /** 옛 모양(teams 문서)으로 저장한다. */
    fun saveResultBattleAsDocument(
        battle: StatsResultBattle,
        createdAt: Instant,
    ): StatsResultBattle {
        val saved = saveResultHeader(battle, teams = documentOf(battle.teams), createdAt = createdAt)
        return resultBattleOf(battle, saved)
    }

    /** teams = null 인 헤더만 저장하고 팀원 행은 넣지 않는다. 팀원 행이 빠진 전투를 만든다. */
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
        teamPlayerRepository.saveAll(StatsBattleTeamPlayerTable.RANK, rowsOf(saved.id!!, saved.battleDate, battle.teams))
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
        teams: List<List<StatsBattleEntityTeamPlayer>>?,
        createdAt: Instant,
    ): StatsResultBattleEntity {
        val saved =
            resultBattleJpaRepository.saveAndFlush(
                StatsResultBattleEntity(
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
        teams: List<List<StatsBattleEntityTeamPlayer>>?,
        createdAt: Instant,
    ): StatsRankBattleEntity {
        val saved =
            rankBattleJpaRepository.saveAndFlush(
                StatsRankBattleEntity(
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
        saved: StatsResultBattleEntity,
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
        saved: StatsRankBattleEntity,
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
    ): List<StatsBattleTeamPlayerRow> =
        teams.flatMapIndexed { teamIdx, team ->
            team.mapIndexed { playerIdx, player ->
                StatsBattleTeamPlayerRow(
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
                    statsKills = player.stats.kills,
                    statsDeaths = player.stats.deaths,
                    statsDamageDealt = player.stats.damageDealt,
                    statsHealing = player.stats.healing,
                    statsDamageTaken = player.stats.damageTaken,
                    statsModeStatType = player.stats.modeStatType,
                    statsModeStatValue = player.stats.modeStatValue,
                    bannedBrawlerBrawlStarsId = player.bannedBrawler.brawlStarsId,
                    bannedBrawlerName = player.bannedBrawler.name,
                )
            }
        }

    private fun documentOf(teams: List<List<StatsBattleTeamPlayer>>): List<List<StatsBattleEntityTeamPlayer>> =
        teams.map { team ->
            team.map { player ->
                check(player.stats == StatsBattleTeamPlayerStats() && player.bannedBrawler == StatsBattleTeamPlayerBannedBrawler()) {
                    "문서에 담을 수 없는 값이 있다: $player"
                }
                check(player.brawler.trophyChange == 0) { "문서에 담을 수 없는 값이 있다: $player" }
                StatsBattleEntityTeamPlayer(
                    brawlStarsTag = player.brawlStarsTag,
                    name = player.name,
                    brawler =
                        StatsBattleEntityTeamPlayerBrawler(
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
