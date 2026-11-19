package com.imstargg.infrastructure.db.core.statistics.battle

import com.imstargg.DbCoreContextTest
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.LocalDate

class StatsBattleEntityMappingTest(
    private val entityManager: EntityManager,
    private val jdbcTemplate: JdbcTemplate,
) : DbCoreContextTest() {
    @Test
    fun `teams 없이 저장한 헤더를 읽으면 teams 는 null 이고 새 값은 기본값이다`() {
        // given
        val result = aResultBattle(battleKey = "result-1")
        val rank = aRankBattle(battleKey = "rank-1")
        entityManager.persist(result)
        entityManager.persist(rank)
        entityManager.flush()
        entityManager.clear()

        // when
        val foundResult = entityManager.find(StatsResultBattleEntity::class.java, result.id)
        val foundRank = entityManager.find(StatsRankBattleEntity::class.java, rank.id)

        // then
        assertThat(foundResult.teams).isNull()
        assertThat(foundResult.eventMode).isEqualTo("")
        assertThat(foundResult.trophyChange).isEqualTo(0)
        assertThat(foundResult.duration).isEqualTo(0)
        assertThat(foundRank.teams).isNull()
        assertThat(foundRank.eventMode).isEqualTo("")
        assertThat(foundRank.trophyChange).isEqualTo(0)
    }

    @Test
    fun `헤더의 새 값을 저장하고 읽는다`() {
        // given
        val result =
            aResultBattle(
                battleKey = "result-2",
                eventMode = "megaShowdown",
                trophyChange = 8,
                duration = 95,
            )
        val rank = aRankBattle(battleKey = "rank-2", eventMode = "megaShowdown", trophyChange = 8)
        entityManager.persist(result)
        entityManager.persist(rank)
        entityManager.flush()
        entityManager.clear()

        // when
        val foundResult = entityManager.find(StatsResultBattleEntity::class.java, result.id)
        val foundRank = entityManager.find(StatsRankBattleEntity::class.java, rank.id)

        // then
        assertThat(foundResult.eventMode).isEqualTo("megaShowdown")
        assertThat(foundResult.trophyChange).isEqualTo(8)
        assertThat(foundResult.duration).isEqualTo(95)
        assertThat(foundRank.eventMode).isEqualTo("megaShowdown")
        assertThat(foundRank.trophyChange).isEqualTo(8)
    }

    @Test
    fun `teams 가 없는 헤더에 requireTeams 를 부르면 실패한다`() {
        // given
        val result = aResultBattle(battleKey = "result-3")
        val rank = aRankBattle(battleKey = "rank-3")

        // when & then
        assertThatThrownBy { result.requireTeams() }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("result-3")
        assertThatThrownBy { rank.requireTeams() }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("rank-3")
    }

    @Test
    fun `팀원 테이블은 (전투 날짜, 헤더 id, 팀 순번, 팀 안 순번)이 겹치면 넣을 수 없다`() {
        listOf(
            "stats_rank_battle_team_player" to "stats_rank_battle_id",
            "stats_result_battle_team_player" to "stats_result_battle_id",
        ).forEach { (table, headerIdColumn) ->
            // given
            insertTeamPlayer(table, headerIdColumn, playerIdx = 0)

            // when & then
            assertThatThrownBy { insertTeamPlayer(table, headerIdColumn, playerIdx = 0) }
                .isInstanceOf(DuplicateKeyException::class.java)
            insertTeamPlayer(table, headerIdColumn, playerIdx = 1)
            val count =
                jdbcTemplate.queryForObject("select count(*) from $table", Int::class.java)
            assertThat(count).isEqualTo(2)
        }
    }

    private fun insertTeamPlayer(
        table: String,
        headerIdColumn: String,
        playerIdx: Int,
    ) {
        jdbcTemplate.update(
            """
            insert into $table (
                battle_date, $headerIdColumn, team_idx, player_idx,
                brawlstars_tag, name,
                brawler_brawlstars_id, brawler_name, brawler_power, brawler_trophies, brawler_trophy_change,
                stats_kills, stats_deaths, stats_damage_dealt, stats_healing, stats_damage_taken,
                stats_mode_stat_type, stats_mode_stat_value,
                banned_brawler_brawlstars_id, banned_brawler_name
            ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """.trimIndent(),
            LocalDate.of(2026, 11, 19),
            1L,
            0,
            playerIdx,
            "#AAA$playerIdx",
            "alpha$playerIdx",
            16000000L + playerIdx,
            "",
            11,
            500,
            0,
            0,
            0,
            0,
            0,
            0,
            "",
            0,
            0L,
            "",
        )
    }

    private fun aResultBattle(
        battleKey: String,
        eventMode: String = "",
        trophyChange: Int = 0,
        duration: Int = 0,
    ) = StatsResultBattleEntity(
        battleKey = battleKey,
        battleAt = BATTLE_AT,
        eventBrawlStarsId = 15000001L,
        eventModeBrawlStarsId = 1L,
        eventMap = "map",
        mode = "gemGrab",
        type = "ranked",
        playerBrawlStarsTag = "#AAA1",
        teams = null,
        starPlayerBrawlStarsTag = null,
        result = "victory",
        eventMode = eventMode,
        trophyChange = trophyChange,
        duration = duration,
    )

    private fun aRankBattle(
        battleKey: String,
        eventMode: String = "",
        trophyChange: Int = 0,
    ) = StatsRankBattleEntity(
        battleKey = battleKey,
        battleAt = BATTLE_AT,
        eventBrawlStarsId = 15000002L,
        eventModeBrawlStarsId = 2L,
        eventMap = "map",
        mode = "soloShowdown",
        type = "ranked",
        playerBrawlStarsTag = "#AAA1",
        teams = null,
        battleRank = 1,
        eventMode = eventMode,
        trophyChange = trophyChange,
    )

    companion object {
        private val BATTLE_AT: Instant = Instant.parse("2026-11-19T03:00:00Z")
    }
}
