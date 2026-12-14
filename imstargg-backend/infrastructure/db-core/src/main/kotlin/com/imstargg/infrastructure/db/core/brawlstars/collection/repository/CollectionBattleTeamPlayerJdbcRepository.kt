package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerBannedBrawlerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerModeStatEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerStatsEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleTeamPlayerRow
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.sql.Date
import java.sql.PreparedStatement
import java.sql.ResultSet
import java.sql.Types
import java.time.LocalDate

@Repository
class CollectionBattleTeamPlayerJdbcRepository(
    private val jdbcTemplate: JdbcTemplate,
) {
    fun saveAll(
        table: CollectionBattleTeamPlayerTable,
        rows: List<CollectionBattleTeamPlayerRow>,
    ) {
        if (rows.isEmpty()) return
        val columns = listOf("battle_date", table.battleIdColumn) + COLUMNS
        val sql =
            "insert into ${table.tableName} (${columns.joinToString(", ")}) " +
                "values (${columns.joinToString(", ") { "?" }})"
        jdbcTemplate.batchUpdate(sql, rows, rows.size) { ps, row ->
            var i = 1
            ps.setDate(i++, Date.valueOf(row.battleDate))
            ps.setLong(i++, row.battleId)
            ps.setInt(i++, row.teamIdx)
            ps.setInt(i++, row.playerIdx)
            ps.setString(i++, row.brawlStarsTag)
            ps.setString(i++, row.name)
            ps.setLong(i++, row.brawlerBrawlStarsId)
            ps.setString(i++, row.brawlerName)
            ps.setInt(i++, row.brawlerPower)
            ps.setInt(i++, row.brawlerTrophies)
            ps.setInt(i++, row.brawlerTrophyChange)
            val stats = row.stats
            ps.setIntOrNull(i++, stats?.kills)
            ps.setIntOrNull(i++, stats?.deaths)
            ps.setIntOrNull(i++, stats?.damageDealt)
            ps.setIntOrNull(i++, stats?.healing)
            ps.setIntOrNull(i++, stats?.damageTaken)
            ps.setStringOrNull(i++, stats?.modeStat?.type)
            ps.setIntOrNull(i++, stats?.modeStat?.value)
            ps.setLongOrNull(i++, row.bannedBrawler?.brawlStarsId)
            ps.setStringOrNull(i, row.bannedBrawler?.name)
        }
    }

    fun findAll(
        table: CollectionBattleTeamPlayerTable,
        battleDates: Collection<LocalDate>,
        fromBattleId: Long,
        toBattleId: Long,
    ): List<CollectionBattleTeamPlayerRow> {
        if (battleDates.isEmpty()) return emptyList()
        val datePlaceholders = battleDates.joinToString(", ") { "?" }
        val sql =
            "select battle_date, ${table.battleIdColumn}, ${COLUMNS.joinToString(", ")} from ${table.tableName} " +
                "where battle_date in ($datePlaceholders) " +
                "and ${table.battleIdColumn} between ? and ? " +
                "order by battle_date, ${table.battleIdColumn}, team_idx, player_idx"
        val args = battleDates.map { Date.valueOf(it) } + fromBattleId + toBattleId
        return jdbcTemplate.query(sql, { rs, _ ->
            val battleId = rs.getLong(table.battleIdColumn)
            val teamIdx = rs.getInt("team_idx")
            val playerIdx = rs.getInt("player_idx")
            val location = { "table=${table.tableName}, battleId=$battleId, teamIdx=$teamIdx, playerIdx=$playerIdx" }
            CollectionBattleTeamPlayerRow(
                battleDate = rs.getDate("battle_date").toLocalDate(),
                battleId = battleId,
                teamIdx = teamIdx,
                playerIdx = playerIdx,
                brawlStarsTag = rs.getString("brawlstars_tag"),
                name = rs.getString("name"),
                brawlerBrawlStarsId = rs.getLong("brawler_brawlstars_id"),
                brawlerName = rs.getString("brawler_name"),
                brawlerPower = rs.getInt("brawler_power"),
                brawlerTrophies = rs.getInt("brawler_trophies"),
                brawlerTrophyChange = rs.getInt("brawler_trophy_change"),
                stats = statsOf(rs, location),
                bannedBrawler = bannedBrawlerOf(rs, location),
            )
        }, *args.toTypedArray())
    }

    /** 전체 수집 전투의 팀원 줄을 넣는다. 응답에 없는 값은 NULL 로 넣는다(0 이나 빈 문자열로 바꾸지 않는다) */
    fun saveAllFullBattleTeamPlayers(rows: List<CollectionFullBattleTeamPlayerRow>) {
        if (rows.isEmpty()) return
        val sql =
            "insert into $FULL_BATTLE_TEAM_PLAYER_TABLE (${FULL_BATTLE_TEAM_PLAYER_COLUMNS.joinToString(", ")}) " +
                "values (${FULL_BATTLE_TEAM_PLAYER_COLUMNS.joinToString(", ") { "?" }})"
        jdbcTemplate.batchUpdate(sql, rows, rows.size) { ps, row ->
            var i = 1
            ps.setDate(i++, Date.valueOf(row.battleDate))
            ps.setLong(i++, row.battleId)
            ps.setInt(i++, row.teamIdx)
            ps.setInt(i++, row.playerIdx)
            ps.setInt(i++, row.brawlerIdx)
            ps.setString(i++, row.brawlStarsTag)
            ps.setString(i++, row.name)
            ps.setLong(i++, row.brawlerBrawlStarsId)
            ps.setStringOrNull(i++, row.brawlerName)
            ps.setInt(i++, row.brawlerPower)
            ps.setInt(i++, row.brawlerTrophies)
            ps.setIntOrNull(i++, row.brawlerTrophyChange)
            val stats = row.stats
            ps.setIntOrNull(i++, stats?.kills)
            ps.setIntOrNull(i++, stats?.deaths)
            ps.setIntOrNull(i++, stats?.damageDealt)
            ps.setIntOrNull(i++, stats?.healing)
            ps.setIntOrNull(i++, stats?.damageTaken)
            ps.setStringOrNull(i++, stats?.modeStat?.type)
            ps.setIntOrNull(i++, stats?.modeStat?.value)
            ps.setLongOrNull(i++, row.bannedBrawlerBrawlStarsId)
            ps.setStringOrNull(i, row.bannedBrawlerName)
        }
    }

    /** 순번 0 줄(플레이어마다 한 줄)의 태그. battleId 로 묶음에 든 전투를 가릴 수 있게 함께 준다 */
    fun findAllFullBattlePlayerTags(
        battleDates: Collection<LocalDate>,
        fromBattleId: Long,
        toBattleId: Long,
    ): List<CollectionFullBattlePlayerTag> {
        if (battleDates.isEmpty()) return emptyList()
        val datePlaceholders = battleDates.joinToString(", ") { "?" }
        val sql =
            "select $FULL_BATTLE_ID_COLUMN, brawlstars_tag from $FULL_BATTLE_TEAM_PLAYER_TABLE " +
                "where battle_date in ($datePlaceholders) " +
                "and $FULL_BATTLE_ID_COLUMN between ? and ? " +
                "and brawler_idx = 0 " +
                "order by battle_date, $FULL_BATTLE_ID_COLUMN, team_idx, player_idx"
        val args = battleDates.map { Date.valueOf(it) } + fromBattleId + toBattleId
        return jdbcTemplate.query(sql, { rs, _ ->
            CollectionFullBattlePlayerTag(
                battleId = rs.getLong(FULL_BATTLE_ID_COLUMN),
                brawlStarsTag = rs.getString("brawlstars_tag"),
            )
        }, *args.toTypedArray())
    }

    /**
     * 묶음의 컬럼은 모두 null 이거나 모두 값이 있어야 한다. DB 에 CHECK 제약을 두지 않으므로 읽을 때 확인한다.
     */
    private fun statsOf(
        rs: ResultSet,
        location: () -> String,
    ): CollectionBattleTeamPlayerStatsEmbeddable? {
        val kills = rs.getIntOrNull("stats_kills")
        val deaths = rs.getIntOrNull("stats_deaths")
        val damageDealt = rs.getIntOrNull("stats_damage_dealt")
        val healing = rs.getIntOrNull("stats_healing")
        val damageTaken = rs.getIntOrNull("stats_damage_taken")
        val modeStat = modeStatOf(rs, location)
        if (kills == null && deaths == null && damageDealt == null && healing == null && damageTaken == null) {
            check(modeStat == null) { "stats 없이 stats.modeStat 만 있습니다. ${location()}" }
            return null
        }
        if (kills == null || deaths == null || damageDealt == null || healing == null || damageTaken == null) {
            error("stats 컬럼이 일부만 null 입니다. ${location()}")
        }
        return CollectionBattleTeamPlayerStatsEmbeddable(
            kills = kills,
            deaths = deaths,
            damageDealt = damageDealt,
            healing = healing,
            damageTaken = damageTaken,
            modeStat = modeStat,
        )
    }

    private fun modeStatOf(
        rs: ResultSet,
        location: () -> String,
    ): CollectionBattleTeamPlayerModeStatEmbeddable? {
        val type = rs.getString("stats_mode_stat_type")
        val value = rs.getIntOrNull("stats_mode_stat_value")
        if (type == null && value == null) return null
        if (type == null || value == null) error("stats.modeStat 컬럼이 일부만 null 입니다. ${location()}")
        return CollectionBattleTeamPlayerModeStatEmbeddable(type = type, value = value)
    }

    private fun bannedBrawlerOf(
        rs: ResultSet,
        location: () -> String,
    ): CollectionBattleTeamPlayerBannedBrawlerEmbeddable? {
        val brawlStarsId = rs.getLongOrNull("banned_brawler_brawlstars_id")
        val name = rs.getString("banned_brawler_name")
        if (brawlStarsId == null && name == null) return null
        if (brawlStarsId == null || name == null) error("bannedBrawler 컬럼이 일부만 null 입니다. ${location()}")
        return CollectionBattleTeamPlayerBannedBrawlerEmbeddable(brawlStarsId = brawlStarsId, name = name)
    }

    private fun ResultSet.getIntOrNull(column: String): Int? = getInt(column).takeUnless { wasNull() }

    private fun ResultSet.getLongOrNull(column: String): Long? = getLong(column).takeUnless { wasNull() }

    private fun PreparedStatement.setIntOrNull(
        index: Int,
        value: Int?,
    ) = if (value == null) setNull(index, Types.INTEGER) else setInt(index, value)

    private fun PreparedStatement.setLongOrNull(
        index: Int,
        value: Long?,
    ) = if (value == null) setNull(index, Types.BIGINT) else setLong(index, value)

    private fun PreparedStatement.setStringOrNull(
        index: Int,
        value: String?,
    ) = if (value == null) setNull(index, Types.VARCHAR) else setString(index, value)

    private companion object {
        val COLUMNS =
            listOf(
                "team_idx",
                "player_idx",
                "brawlstars_tag",
                "name",
                "brawler_brawlstars_id",
                "brawler_name",
                "brawler_power",
                "brawler_trophies",
                "brawler_trophy_change",
                "stats_kills",
                "stats_deaths",
                "stats_damage_dealt",
                "stats_healing",
                "stats_damage_taken",
                "stats_mode_stat_type",
                "stats_mode_stat_value",
                "banned_brawler_brawlstars_id",
                "banned_brawler_name",
            )

        const val FULL_BATTLE_TEAM_PLAYER_TABLE = "collection_full_battle_team_player"
        const val FULL_BATTLE_ID_COLUMN = "collection_full_battle_id"
        val FULL_BATTLE_TEAM_PLAYER_COLUMNS =
            listOf(
                "battle_date",
                FULL_BATTLE_ID_COLUMN,
                "team_idx",
                "player_idx",
                "brawler_idx",
                "brawlstars_tag",
                "name",
                "brawler_brawlstars_id",
                "brawler_name",
                "brawler_power",
                "brawler_trophies",
                "brawler_trophy_change",
                "stats_kills",
                "stats_deaths",
                "stats_damage_dealt",
                "stats_healing",
                "stats_damage_taken",
                "stats_mode_stat_type",
                "stats_mode_stat_value",
                "banned_brawler_brawlstars_id",
                "banned_brawler_name",
            )
    }
}
