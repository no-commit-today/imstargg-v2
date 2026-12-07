package com.imstargg.core.batch.domain.statistics

import com.imstargg.core.enums.CollectionEventModeType
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class StatsRankBattleTest {
    private val teams = showdown(CollectionEventModeType.SOLO_SHOWDOWN, List(10) { listOf(2100) }).teams

    @Test
    fun `수집자 팀의 순번 + 1 이 순위와 같으면 true 다`() {
        assertThat(statsRankBattle(teams = teams, battleRank = 1).rankMatchesTeamIndex()).isTrue()
        assertThat(statsRankBattle(teams = teams, battleRank = 3, playerBrawlStarsTag = "#TAG3").rankMatchesTeamIndex()).isTrue()
    }

    @Test
    fun `순위가 다르면 false 다`() {
        assertThat(statsRankBattle(teams = teams, battleRank = 2).rankMatchesTeamIndex()).isFalse()
    }

    @Test
    fun `수집자가 없거나 두 팀에 있으면 false 다`() {
        assertThat(statsRankBattle(teams = teams, playerBrawlStarsTag = "#NONE").rankMatchesTeamIndex()).isFalse()
        val twice = teams.toMutableList().also { it[1] = listOf(collectionPlayer(1, 2100)) }
        assertThat(statsRankBattle(teams = twice, battleRank = 1).rankMatchesTeamIndex()).isFalse()
    }
}
