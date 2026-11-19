package com.imstargg.infrastructure.db.core.statistics.battle.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.statistics.battle.StatsBattleTeamPlayerTable
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import java.time.LocalDate

class StatsBattleTeamPlayerJdbcRepositoryTest(
    jdbcTemplate: JdbcTemplate,
) : DbCoreContextTest() {
    private val repository = StatsBattleTeamPlayerJdbcRepository(jdbcTemplate)
    private val day = LocalDate.of(2026, 11, 18)
    private val nextDay = LocalDate.of(2026, 11, 19)

    @Test
    fun `넣은 행을 전투 날짜, 헤더 id, 팀 순번, 팀 안 순번 순으로 읽는다`() {
        // given: 스무 값이 모두 다른 행을 순서를 섞어 넣는다
        val full =
            StatsBattleTeamPlayerRow(
                battleDate = day,
                battleId = 12L,
                teamIdx = 1,
                playerIdx = 2,
                brawlStarsTag = "#AAA1",
                name = "alpha1",
                brawlerBrawlStarsId = 16000001L,
                brawlerName = "alphaBrawler",
                brawlerPower = 11,
                brawlerTrophies = 701,
                brawlerTrophyChange = -7,
                statsKills = 3,
                statsDeaths = 4,
                statsDamageDealt = 5,
                statsHealing = 6,
                statsDamageTaken = 8,
                statsModeStatType = "alphaStat",
                statsModeStatValue = 9,
                bannedBrawlerBrawlStarsId = 16000002L,
                bannedBrawlerName = "alphaBanned",
            )
        val rows =
            listOf(
                full,
                aRow(battleId = 12L, teamIdx = 1, playerIdx = 0),
                aRow(battleId = 12L, teamIdx = 0, playerIdx = 1),
                aRow(battleId = 11L, teamIdx = 1, playerIdx = 0),
                aRow(battleId = 12L, teamIdx = 0, playerIdx = 0),
                // 늦은 날짜의 작은 헤더 id: 헤더 id 부터 정렬하면 맨 앞에 온다
                aRow(battleId = 5L, battleDate = nextDay),
            )

        // when
        repository.saveAll(StatsBattleTeamPlayerTable.RESULT, rows.shuffled())
        val found = repository.findAll(StatsBattleTeamPlayerTable.RESULT, listOf(nextDay, day), 0L, 100L)

        // then
        assertThat(found.map { listOf(it.battleDate, it.battleId, it.teamIdx, it.playerIdx) })
            .containsExactly(
                listOf(day, 11L, 1, 0),
                listOf(day, 12L, 0, 0),
                listOf(day, 12L, 0, 1),
                listOf(day, 12L, 1, 0),
                listOf(day, 12L, 1, 2),
                listOf(nextDay, 5L, 0, 0),
            )
        assertThat(found.single { it.playerIdx == 2 }).isEqualTo(full)
    }

    @Test
    fun `전투 날짜와 헤더 id 범위로 거른다`() {
        // given
        repository.saveAll(
            StatsBattleTeamPlayerTable.RANK,
            listOf(
                aRow(battleId = 9L),
                aRow(battleId = 10L),
                aRow(battleId = 15L),
                aRow(battleId = 20L),
                aRow(battleId = 21L),
                aRow(battleId = 15L, battleDate = nextDay),
            ),
        )

        // when
        val found = repository.findAll(StatsBattleTeamPlayerTable.RANK, listOf(day), 10L, 20L)

        // then
        assertThat(found.map { it.battleId }).containsExactly(10L, 15L, 20L)
        assertThat(found).allMatch { it.battleDate == day }
    }

    @Test
    fun `순위형과 결과형 테이블은 따로다`() {
        // given
        repository.saveAll(StatsBattleTeamPlayerTable.RANK, listOf(aRow(battleId = 10L)))

        // when
        val result = repository.findAll(StatsBattleTeamPlayerTable.RESULT, listOf(day), 0L, 100L)
        val rank = repository.findAll(StatsBattleTeamPlayerTable.RANK, listOf(day), 0L, 100L)

        // then
        assertThat(result).isEmpty()
        assertThat(rank).hasSize(1)
    }

    @Test
    fun `필수 값만 준 행은 나머지가 0 과 빈 문자열로 저장된다`() {
        // given
        repository.saveAll(
            StatsBattleTeamPlayerTable.RESULT,
            listOf(
                StatsBattleTeamPlayerRow(
                    battleDate = day,
                    battleId = 10L,
                    teamIdx = 0,
                    playerIdx = 0,
                    brawlStarsTag = "#AAA1",
                    name = "alpha1",
                    brawlerBrawlStarsId = 16000001L,
                    brawlerPower = 11,
                    brawlerTrophies = 701,
                ),
            ),
        )

        // when
        val found = repository.findAll(StatsBattleTeamPlayerTable.RESULT, listOf(day), 0L, 100L).single()

        // then
        assertThat(found.brawlerName).isEqualTo("")
        assertThat(found.brawlerTrophyChange).isEqualTo(0)
        assertThat(found.statsKills).isEqualTo(0)
        assertThat(found.statsDeaths).isEqualTo(0)
        assertThat(found.statsDamageDealt).isEqualTo(0)
        assertThat(found.statsHealing).isEqualTo(0)
        assertThat(found.statsDamageTaken).isEqualTo(0)
        assertThat(found.statsModeStatType).isEqualTo("")
        assertThat(found.statsModeStatValue).isEqualTo(0)
        assertThat(found.bannedBrawlerBrawlStarsId).isEqualTo(0L)
        assertThat(found.bannedBrawlerName).isEqualTo("")
    }

    @Test
    fun `빈 목록을 넣거나 빈 날짜로 읽으면 아무 일도 없다`() {
        // given
        repository.saveAll(StatsBattleTeamPlayerTable.RANK, emptyList())
        repository.saveAll(StatsBattleTeamPlayerTable.RANK, listOf(aRow(battleId = 10L)))

        // when
        val found = repository.findAll(StatsBattleTeamPlayerTable.RANK, emptyList(), 0L, 100L)

        // then
        assertThat(found).isEmpty()
        assertThat(repository.findAll(StatsBattleTeamPlayerTable.RANK, listOf(day), 0L, 100L)).hasSize(1)
    }

    private fun aRow(
        battleId: Long,
        teamIdx: Int = 0,
        playerIdx: Int = 0,
        battleDate: LocalDate = day,
    ) = StatsBattleTeamPlayerRow(
        battleDate = battleDate,
        battleId = battleId,
        teamIdx = teamIdx,
        playerIdx = playerIdx,
        brawlStarsTag = "#AAA1",
        name = "alpha1",
        brawlerBrawlStarsId = 16000001L,
        brawlerPower = 11,
        brawlerTrophies = 701,
    )
}
