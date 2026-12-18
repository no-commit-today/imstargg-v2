package com.imstargg.batch.statistics.domain.patch

import com.imstargg.batch.statistics.domain.StatsBattleTeamPlayer
import com.imstargg.batch.statistics.domain.collectionPlayer
import com.imstargg.batch.statistics.domain.statsResultBattle
import com.imstargg.batch.statistics.domain.statsResultBattleWithDuplicateBrawler
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.time.OffsetDateTime

class BrawlerTrioBattleResultPatchStatsAggregatorTest {
    @Test
    fun `3명 팀은 X 마다 줄 하나, 줄 3개를 만든다`() {
        val counts = aggregate(listOf(collectionPlayer(3), collectionPlayer(1), collectionPlayer(2)))

        assertThat(counts.map { it.keys }).containsExactlyInAnyOrder(
            listOf("TROPHY_1000_PLUS", 1L, 2L, 3L),
            listOf("TROPHY_1000_PLUS", 2L, 1L, 3L),
            listOf("TROPHY_1000_PLUS", 3L, 1L, 2L),
        )
    }

    @Test
    fun `티어 구간은 X 본인 trophies 로 정한다`() {
        val counts = aggregate(listOf(collectionPlayer(1, 3000), collectionPlayer(2, 1000), collectionPlayer(3, 2500)))

        assertThat(counts).hasSize(10)
        assertThat(
            counts.tiersOf(brawler = 1, pairBrawler1 = 2, pairBrawler2 = 3),
        ).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS", "TROPHY_2500_PLUS", "TROPHY_3000_PLUS")
        assertThat(counts.tiersOf(brawler = 2, pairBrawler1 = 1, pairBrawler2 = 3)).containsExactly("TROPHY_1000_PLUS")
        assertThat(
            counts.tiersOf(brawler = 3, pairBrawler1 = 1, pairBrawler2 = 2),
        ).containsExactlyInAnyOrder("TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS", "TROPHY_2500_PLUS")
    }

    @Test
    fun `적군 팀은 반대 결과로 집계한다`() {
        val sut = BrawlerTrioBattleResultPatchStatsAggregator()
        sut.aggregate(
            statsResultBattle(
                listOf(listOf(collectionPlayer(1)), listOf(collectionPlayer(11), collectionPlayer(12), collectionPlayer(13))),
            ),
        )

        assertThat(sut.toCounts().toList()).containsExactlyInAnyOrder(
            PatchStatsCount(listOf("TROPHY_1000_PLUS", 11L, 12L, 13L), listOf(0L, 1L, 0L, 1L)),
            PatchStatsCount(listOf("TROPHY_1000_PLUS", 12L, 11L, 13L), listOf(0L, 1L, 0L, 1L)),
            PatchStatsCount(listOf("TROPHY_1000_PLUS", 13L, 11L, 12L), listOf(0L, 1L, 0L, 1L)),
        )
    }

    @Test
    fun `아군 팀은 전투 결과 그대로 집계한다`() {
        val counts = aggregate(listOf(collectionPlayer(1), collectionPlayer(2), collectionPlayer(3)))

        assertThat(counts.map { it.counts }).containsExactly(
            listOf(1L, 0L, 0L, 1L),
            listOf(1L, 0L, 0L, 1L),
            listOf(1L, 0L, 0L, 1L),
        )
    }

    @Test
    fun `인원이 3이 아닌 팀은 건너뛴다`() {
        assertThat(aggregate(listOf(collectionPlayer(1), collectionPlayer(2)))).isEmpty()
        assertThat(aggregate((1..4).map { collectionPlayer(it) })).isEmpty()
    }

    @Test
    fun `여러 날짜의 전투가 한 키로 합쳐진다`() {
        val teams = listOf(listOf(collectionPlayer(1), collectionPlayer(2), collectionPlayer(3)))
        val sut = BrawlerTrioBattleResultPatchStatsAggregator()
        sut.aggregate(statsResultBattle(teams, battleAt = OffsetDateTime.parse("2026-11-01T12:00:00+09:00").toInstant()))
        sut.aggregate(
            statsResultBattle(teams = teams, battleKey = "other", battleAt = OffsetDateTime.parse("2026-11-09T12:00:00+09:00").toInstant()),
        )

        assertThat(sut.toCounts().toList().map { it.counts }).containsExactly(
            listOf(2L, 0L, 0L, 2L),
            listOf(2L, 0L, 0L, 2L),
            listOf(2L, 0L, 0L, 2L),
        )
    }

    @Test
    fun `같은 팀에 중복된 브롤러가 있으면 전투 id 를 담아 실패한다`() {
        val battle = statsResultBattleWithDuplicateBrawler(id = 7L, teamSize = 3)

        assertThatThrownBy { BrawlerTrioBattleResultPatchStatsAggregator().aggregate(battle) }
            .isInstanceOf(IllegalArgumentException::class.java)
            .hasMessageContaining("battleId=7")
    }

    private fun aggregate(players: List<StatsBattleTeamPlayer>): List<PatchStatsCount> =
        BrawlerTrioBattleResultPatchStatsAggregator()
            .also { it.aggregate(statsResultBattle(listOf(players))) }
            .toCounts()
            .toList()

    private fun List<PatchStatsCount>.tiersOf(
        brawler: Long,
        pairBrawler1: Long,
        pairBrawler2: Long,
    ): List<Any> = filter { it.keys.drop(1) == listOf(brawler, pairBrawler1, pairBrawler2) }.map { it.keys[0] }
}
