package com.imstargg.infrastructure.db.core.statistics.battle.repository

import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerTable
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.sql.Date
import java.time.LocalDate

/**
 * 팀원 행은 하루 수백만 건이라 EntityManager 에 넘기지 않고 JDBC 로 묶어 넣고 범위로 읽는다.
 */
@Repository
class StatsBattleTeamPlayerJdbcRepository(
    private val jdbcTemplate: JdbcTemplate,
) {
    /** 한 번의 묶음 insert 로 넣는다. 빈 목록이면 아무것도 하지 않는다. */
    fun saveAll(
        table: StatsBattleTeamPlayerTable,
        rows: List<StatsBattleTeamPlayerRow>,
    ) {
        if (rows.isEmpty()) return
        // 데이터베이스 기본값에 기대지 않도록 스무 컬럼을 모두 이름 붙여 넣는다.
        val sql =
            "insert into ${table.tableName} (battle_date, ${table.battleIdColumn}, $COLUMNS) " +
                "values ($PLACEHOLDERS)"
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
            ps.setInt(i++, row.statsKills)
            ps.setInt(i++, row.statsDeaths)
            ps.setInt(i++, row.statsDamageDealt)
            ps.setInt(i++, row.statsHealing)
            ps.setInt(i++, row.statsDamageTaken)
            ps.setString(i++, row.statsModeStatType)
            ps.setInt(i++, row.statsModeStatValue)
            ps.setLong(i++, row.bannedBrawlerBrawlStarsId)
            ps.setString(i, row.bannedBrawlerName)
        }
    }

    /**
     * battle_date 가 battleDates 안이고 fromBattleId <= 헤더 id <= toBattleId 인 행을
     * 기본 키 순서 (battle_date, 헤더 id, team_idx, player_idx) 로 준다. battleDates 가 비면 조회하지 않는다.
     * 정렬 없이 여러 날짜 파티션을 이어 읽으려고 기본 키 순서를 쓴다.
     */
    fun findAll(
        table: StatsBattleTeamPlayerTable,
        battleDates: Collection<LocalDate>,
        fromBattleId: Long,
        toBattleId: Long,
    ): List<StatsBattleTeamPlayerRow> {
        if (battleDates.isEmpty()) return emptyList()
        val datePlaceholders = battleDates.joinToString(", ") { "?" }
        val sql =
            "select battle_date, ${table.battleIdColumn}, $COLUMNS from ${table.tableName} " +
                "where battle_date in ($datePlaceholders) " +
                "and ${table.battleIdColumn} between ? and ? " +
                "order by battle_date, ${table.battleIdColumn}, team_idx, player_idx"
        val args = battleDates.map { Date.valueOf(it) } + fromBattleId + toBattleId
        return jdbcTemplate.query(sql, { rs, _ ->
            StatsBattleTeamPlayerRow(
                battleDate = rs.getDate("battle_date").toLocalDate(),
                battleId = rs.getLong(table.battleIdColumn),
                teamIdx = rs.getInt("team_idx"),
                playerIdx = rs.getInt("player_idx"),
                brawlStarsTag = rs.getString("brawlstars_tag"),
                name = rs.getString("name"),
                brawlerBrawlStarsId = rs.getLong("brawler_brawlstars_id"),
                brawlerName = rs.getString("brawler_name"),
                brawlerPower = rs.getInt("brawler_power"),
                brawlerTrophies = rs.getInt("brawler_trophies"),
                brawlerTrophyChange = rs.getInt("brawler_trophy_change"),
                statsKills = rs.getInt("stats_kills"),
                statsDeaths = rs.getInt("stats_deaths"),
                statsDamageDealt = rs.getInt("stats_damage_dealt"),
                statsHealing = rs.getInt("stats_healing"),
                statsDamageTaken = rs.getInt("stats_damage_taken"),
                statsModeStatType = rs.getString("stats_mode_stat_type"),
                statsModeStatValue = rs.getInt("stats_mode_stat_value"),
                bannedBrawlerBrawlStarsId = rs.getLong("banned_brawler_brawlstars_id"),
                bannedBrawlerName = rs.getString("banned_brawler_name"),
            )
        }, *args.toTypedArray())
    }

    private companion object {
        const val COLUMNS =
            "team_idx, player_idx, brawlstars_tag, name, brawler_brawlstars_id, brawler_name, " +
                "brawler_power, brawler_trophies, brawler_trophy_change, stats_kills, stats_deaths, " +
                "stats_damage_dealt, stats_healing, stats_damage_taken, stats_mode_stat_type, " +
                "stats_mode_stat_value, banned_brawler_brawlstars_id, banned_brawler_name"
        const val PLACEHOLDERS = "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?"
    }
}
